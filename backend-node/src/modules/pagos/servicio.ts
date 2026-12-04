/**
 * Reglas del sandbox de pago extranjero (port de PagosService.java): idempotencia de ordenes, webhook
 * idempotente por event_id con verificacion de monto/moneda, asiento de partida doble al acreditar,
 * documento verificable y conciliacion. Cada operacion transaccional usa un unico PoolClient.
 */
import { randomUUID } from 'node:crypto';
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';
import * as repo from './repositorio.js';
import type { OrdenPago, Sql, ResultadoSql, TotalMoneda } from './repositorio.js';
import { FIXTURE_PAGOS, type FixturePagos } from './fixture.js';
import { aCentavosBig, aDosDecimales } from './dinero.js';
import { construirDocumento, sha256Hex, type DocumentoPago } from './documento.js';
import { pagosError } from './errores.js';
import { PAGO_EXITOSO, type EventoWebhook } from './evento.js';

/** Pool que ademas ejecuta consultas sueltas (lecturas fuera de transaccion). */
export interface PoolPagos extends ConnectablePool {
  query(texto: string, valores?: readonly unknown[]): Promise<ResultadoSql>;
}

export type ResultadoWebhook =
  | 'APLICADO'
  | 'DUPLICADO'
  | 'IGNORADO_ESTADO'
  | 'RECHAZADO_MONTO'
  | 'REFERENCIA_DESCONOCIDA'
  | 'REQUIERE_REVISION';

export interface ResultadoCreacion {
  readonly orden: OrdenPago;
  readonly creada: boolean;
}

export interface ConciliacionResumen {
  readonly desde: string;
  readonly hasta: string;
  readonly cuadra: boolean;
  readonly porMoneda: TotalMoneda[];
  readonly asientosDesbalanceados: number;
  readonly acreditadasSinAsiento: number;
  readonly eventosPorResultado: [string, number][];
}

export interface OpcionesServicio {
  readonly fixture?: FixturePagos;
  readonly reloj?: () => Date;
}

/** Adaptador: el cliente de pg (pool o client) como Sql del repositorio. */
export function sqlDe(c: { query(texto: string, valores?: readonly unknown[]): Promise<unknown> }): Sql {
  return { query: async (texto, valores) => (await c.query(texto, valores)) as ResultadoSql };
}

/** Instante truncado a segundos, como clock.instant().truncatedTo(SECONDS) de Java. */
function truncarASegundos(d: Date): Date {
  return new Date(Math.floor(d.getTime() / 1000) * 1000);
}

export class ServicioPagos {
  private readonly pool: PoolPagos;
  private readonly fixture: FixturePagos;
  private readonly reloj: () => Date;

  constructor(pool: PoolPagos, opciones: OpcionesServicio = {}) {
    this.pool = pool;
    this.fixture = opciones.fixture ?? FIXTURE_PAGOS;
    this.reloj = opciones.reloj ?? (() => new Date());
  }

  /** Crea la orden o devuelve la existente para la misma Idempotency-Key. Misma clave, otro cuerpo: 422. */
  async crearOrden(pagadorRef: string, idempotencyKey: string, institucion: string, concepto: string,
    monto: string, moneda: string): Promise<ResultadoCreacion> {
    if (!this.fixture.monedas.includes(moneda)) {
      throw pagosError.monedaNoPermitida();
    }
    const centavos = aCentavosBig(monto);
    if (centavos <= 0n || centavos > aCentavosBig(this.fixture.montoMaximo)) {
      throw pagosError.montoFueraDeRango();
    }
    const montoNormalizado = aDosDecimales(monto);
    const huella = sha256Hex(`${institucion}|${concepto}|${montoNormalizado}|${moneda}`);

    return withTransaction(this.pool, async (tx) => {
      const sql = sqlDe(tx);
      const id = randomUUID();
      const referencia = `PAG-${id.replace(/-/g, '').substring(0, 20).toUpperCase()}`;
      const insertada = await repo.insertarOrden(sql, {
        id, pagadorRef, institucionCodigo: institucion, concepto, monto: montoNormalizado, moneda, referencia,
        idempotencyKey, huellaSolicitud: huella, ahora: truncarASegundos(this.reloj()),
      });
      if (insertada) {
        const creada = await repo.buscarOrden(sql, id);
        if (creada === undefined) {
          throw new Error('orden insertada no encontrada');
        }
        return { orden: creada, creada: true };
      }
      const previa = await repo.buscarPorIdempotencia(sql, pagadorRef, idempotencyKey);
      if (previa === undefined) {
        throw new Error('idempotencia sin orden previa');
      }
      if (previa.huellaSolicitud !== huella) {
        throw pagosError.idempotenciaReutilizada();
      }
      return { orden: previa, creada: false };
    });
  }

  async obtenerOrden(id: string): Promise<OrdenPago | undefined> {
    return repo.buscarOrden(sqlDe(this.pool), id);
  }

  /**
   * Documento de la orden. Si ya fue emitido, regenera el texto y compara el hash guardado:
   * una diferencia es error de integridad y no se devuelve el documento.
   */
  async documento(orden: OrdenPago): Promise<DocumentoPago> {
    return withTransaction(this.pool, async (tx) => {
      const sql = sqlDe(tx);
      const acreditadoEn = await repo.fechaAcreditacion(sql, orden.id);
      const regenerado = construirDocumento(orden, acreditadoEn);
      const guardado = await repo.sha256DocumentoGuardado(sql, orden.id);
      if (guardado !== undefined && guardado !== regenerado.sha256) {
        throw pagosError.integridadDocumento();
      }
      return regenerado;
    }, { isolation: 'REPEATABLE READ' });
  }

  /**
   * Procesa un evento ya autenticado por firma. Idempotente por event_id. Los resultados de negocio se
   * devuelven sin lanzar, para que la transaccion confirme el registro del evento.
   */
  async procesarWebhook(evento: EventoWebhook, payloadSha256: string): Promise<ResultadoWebhook> {
    return withTransaction(this.pool, async (tx) => {
      const sql = sqlDe(tx);
      const ahora = truncarASegundos(this.reloj());
      if (!(await repo.insertarEvento(sql, evento, payloadSha256, ahora))) {
        return 'DUPLICADO';
      }
      const orden = await repo.bloquearPorReferencia(sql, evento.referencia);
      if (orden === undefined) {
        await repo.resolverEvento(sql, evento.eventId, null, 'REFERENCIA_DESCONOCIDA');
        return 'REFERENCIA_DESCONOCIDA';
      }
      const coincide = aCentavosBig(orden.monto) === aCentavosBig(evento.monto) && orden.moneda === evento.moneda;
      if (!coincide) {
        await repo.resolverEvento(sql, evento.eventId, orden.id, 'RECHAZADO_MONTO');
        return 'RECHAZADO_MONTO';
      }

      if (evento.tipo === PAGO_EXITOSO) {
        switch (orden.estado) {
          case 'PENDIENTE':
            await this.acreditar(sql, orden, evento, ahora);
            return 'APLICADO';
          case 'ACREDITADA':
            await repo.resolverEvento(sql, evento.eventId, orden.id, 'IGNORADO_ESTADO');
            return 'IGNORADO_ESTADO';
          case 'RECHAZADA':
            await repo.resolverEvento(sql, evento.eventId, orden.id, 'REQUIERE_REVISION');
            return 'REQUIERE_REVISION';
        }
      }

      if (orden.estado === 'PENDIENTE') {
        await repo.cambiarEstado(sql, orden.id, 'RECHAZADA', ahora);
        await repo.resolverEvento(sql, evento.eventId, orden.id, 'APLICADO');
        return 'APLICADO';
      }
      await repo.resolverEvento(sql, evento.eventId, orden.id, 'IGNORADO_ESTADO');
      return 'IGNORADO_ESTADO';
    });
  }

  private async acreditar(sql: Sql, orden: OrdenPago, evento: EventoWebhook, ahora: Date): Promise<void> {
    await repo.cambiarEstado(sql, orden.id, 'ACREDITADA', ahora);
    await repo.resolverEvento(sql, evento.eventId, orden.id, 'APLICADO');
    await repo.insertarAsiento(sql, {
      id: randomUUID(),
      ordenId: orden.id,
      eventId: evento.eventId,
      fecha: ahora.toISOString().slice(0, 10),
      moneda: orden.moneda,
      monto: orden.monto,
      ahora,
      cuentaDebe: this.fixture.cuentas.bancoPuente,
      cuentaHaber: this.fixture.cuentas.ingresos,
    });
    const doc = construirDocumento({ ...orden, estado: 'ACREDITADA' }, repo.instanteIso(ahora));
    await repo.insertarDocumento(sql, orden.id, doc.numero, doc.sha256, ahora);
  }

  /** Operaciones fixture del sandbox de la institucion de la sesion. Sin codigo asociado: lista vacia. */
  async operacionesSandbox(institucionId: number): Promise<repo.OperacionSandbox[]> {
    return withTransaction(this.pool, async (tx) => {
      const sql = sqlDe(tx);
      const codigo = await repo.codigoInstitucion(sql, institucionId);
      return codigo === undefined ? [] : repo.listarOperaciones(sql, codigo);
    }, { isolation: 'REPEATABLE READ' });
  }

  async asientosSandbox(institucionId: number): Promise<repo.AsientoSandbox[]> {
    return withTransaction(this.pool, async (tx) => {
      const sql = sqlDe(tx);
      const codigo = await repo.codigoInstitucion(sql, institucionId);
      return codigo === undefined ? [] : repo.listarAsientos(sql, codigo);
    }, { isolation: 'REPEATABLE READ' });
  }

  async conciliacion(desde: string, hasta: string): Promise<ConciliacionResumen> {
    return withTransaction(this.pool, async (tx: TxClient) => {
      const sql = sqlDe(tx);
      const porMoneda = await repo.totalesPorMoneda(sql, desde, hasta);
      const desbalanceados = await repo.asientosDesbalanceados(sql);
      const sinAsiento = await repo.acreditadasSinAsiento(sql);
      const eventos = await repo.eventosPorResultado(sql);
      const cuadra = desbalanceados === 0 && sinAsiento === 0
        && porMoneda.every((t) => aCentavosBig(t.debe) === aCentavosBig(t.haber));
      return {
        desde, hasta, cuadra, porMoneda,
        asientosDesbalanceados: desbalanceados,
        acreditadasSinAsiento: sinAsiento,
        eventosPorResultado: eventos,
      };
    }, { isolation: 'REPEATABLE READ' });
  }

  /** Siembra idempotente de las ordenes demo del fixture (fecha fija para que el documento sea reproducible). */
  async sembrarDemo(): Promise<void> {
    const sembradoEn = new Date('2027-01-01T00:00:00Z');
    await withTransaction(this.pool, async (tx) => {
      const sql = sqlDe(tx);
      for (const demo of this.fixture.ordenesDemo) {
        const monto = aDosDecimales(demo.monto);
        const huella = sha256Hex(`${demo.institucionCodigo}|${demo.concepto}|${monto}|${demo.moneda}`);
        await repo.insertarOrden(sql, {
          id: demo.id, pagadorRef: demo.pagadorRef, institucionCodigo: demo.institucionCodigo,
          concepto: demo.concepto, monto, moneda: demo.moneda, referencia: demo.referencia,
          idempotencyKey: `seed-${demo.id}`, huellaSolicitud: huella, ahora: sembradoEn,
        });
      }
    });
  }
}
