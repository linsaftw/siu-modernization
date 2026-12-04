/**
 * Pipeline de ingesta y agregados del modulo interop (port de servicio/IngestaService.java y AgregadoService.java).
 *
 * Idempotencia por contenido del lote (hash). Validacion, cuarentena, deduplicacion explicita, linaje y reproceso.
 * Deduplicacion por clave canonica dentro de institucion y periodo:
 *   1. Clave nueva: entidad canonica nueva, registro ACEPTADO con linaje ORIGEN.
 *   2. Clave existente con la misma huella: registro DUPLICADO con linaje DUPLICADO_MISMO_HASH.
 *   3. Clave existente con otra huella: registro en QUARANTINE (CONFLICTO_DEDUP). La entidad conserva el primer valor.
 *
 * Todas las operaciones corren en una transaccion (withTransaction) y usan el MISMO client.
 * Los BIGINT de pg llegan como string: se convierten con aNumero antes de exponerlos en la API.
 */
import type { ConnectablePool, TxClient } from '../../platform/db/pool.js';
import { withTransaction } from '../../platform/db/pool.js';
import { type ConsultaOrigen, type PuertoFuenteOrigen, type RegistroOrigen } from './adaptadores.js';
import { fuenteAdmiteTipo, type EstadoRegistro, type FuenteOrigen, type TipoRegistro } from './dominio.js';
import { interopError, noEncontrado } from './errores.js';
import { claveCanonica, hashRegistro, sha256Hex, validar } from './reglas.js';

export const MAX_REGISTROS_POR_LOTE = 10_000;
export const MINIMO_GRUPO_POR_DEFECTO = 5;

export interface LoteResumen {
  readonly id: number;
  readonly fuente: string;
  readonly institucion: string;
  readonly periodo: number;
  readonly origenSintetico: boolean;
  readonly hashContenido: string;
  readonly totalRegistros: number;
  readonly aceptados: number;
  readonly duplicados: number;
  readonly quarantine: number;
  readonly reprocesos: number;
}

export interface ResultadoLote {
  readonly lote: LoteResumen;
  readonly yaRecibido: boolean;
}

export interface ResultadoReproceso {
  readonly loteId: number;
  readonly registrosReprocesados: number;
  readonly lote: LoteResumen;
}

export interface RegistroCuarentena {
  readonly id: number;
  readonly linea: number;
  readonly tipo: string;
  readonly motivo: string | null;
  readonly campos: Readonly<Record<string, string>>;
}

export interface LinajeItem {
  readonly registroId: number;
  readonly loteId: number;
  readonly fuente: string;
  readonly linea: number;
  readonly rol: string;
}

export interface EntidadResumen {
  readonly id: number;
  readonly tipo: string;
  readonly institucion: string;
  readonly periodo: number;
  readonly claveCanonica: string;
  readonly primerLoteId: number;
  readonly linaje: readonly LinajeItem[];
}

export interface Celda {
  readonly clave: string;
  readonly valor: number | null;
  readonly suprimido: boolean;
}

export interface CalidadFuente {
  readonly fuente: string;
  readonly totalRegistros: number;
  readonly aceptados: number;
  readonly duplicados: number;
  readonly quarantine: number;
}

export interface Agregado {
  readonly institucion: string;
  readonly periodo: number;
  readonly minimoGrupo: number;
  readonly entidadesPorTipo: readonly Celda[];
  readonly entidadesPorFuenteYTipo: readonly Celda[];
  readonly actividadesPorResultado: readonly Celda[];
  readonly calidadPorFuente: readonly CalidadFuente[];
}

interface Fila {
  readonly [columna: string]: unknown;
}

async function filas<T>(tx: TxClient, sql: string, valores: readonly unknown[] = []): Promise<T[]> {
  const res = (await tx.query(sql, valores)) as { rows: T[] };
  return res.rows;
}

function aNumero(valor: unknown): number {
  return Number(valor);
}

function primeroOrThrow<T>(valores: readonly T[], que: string): T {
  const primero = valores[0];
  if (primero === undefined) throw noEncontrado(que);
  return primero;
}

function aJson(campos: Readonly<Record<string, string>>): string {
  return JSON.stringify(campos);
}

function leerCampos(json: string): Record<string, string> {
  return JSON.parse(json) as Record<string, string>;
}

function validarEntrada(
  fuente: FuenteOrigen,
  institucion: string,
  periodo: number,
  registros: readonly RegistroOrigen[],
): void {
  if (!/^[0-9]{4,8}$/.test(institucion)) {
    throw interopError(400, 'entrada_invalida', 'institucion debe tener entre 4 y 8 digitos');
  }
  if (periodo < 2000 || periodo > 2100) {
    throw interopError(400, 'entrada_invalida', 'periodo fuera de rango 2000..2100');
  }
  if (registros.length === 0) {
    throw interopError(400, 'entrada_invalida', 'el lote no tiene registros');
  }
  if (registros.length > MAX_REGISTROS_POR_LOTE) {
    throw interopError(400, 'entrada_invalida', `el lote supera ${MAX_REGISTROS_POR_LOTE} registros`);
  }
  const lineas = new Set<number>();
  for (const r of registros) {
    if (r.fuente !== fuente) {
      throw interopError(400, 'entrada_invalida', `linea ${r.linea} pertenece a otra fuente`);
    }
    if (!fuenteAdmiteTipo(fuente, r.tipo)) {
      throw interopError(400, 'entrada_invalida', `la fuente ${fuente} no admite el tipo ${r.tipo}`);
    }
    if (lineas.has(r.linea)) {
      throw interopError(400, 'entrada_invalida', `linea duplicada en el lote: ${r.linea}`);
    }
    lineas.add(r.linea);
  }
}

function mapearLote(f: Fila): LoteResumen {
  return {
    id: aNumero(f.id),
    fuente: String(f.fuente),
    institucion: String(f.institucion),
    periodo: aNumero(f.periodo),
    origenSintetico: Boolean(f.origen_sintetico),
    hashContenido: String(f.hash_contenido),
    totalRegistros: aNumero(f.total_registros),
    aceptados: aNumero(f.aceptados),
    duplicados: aNumero(f.duplicados),
    quarantine: aNumero(f.quarantine),
    reprocesos: aNumero(f.reprocesos),
  };
}

async function leerLote(tx: TxClient, loteId: number): Promise<LoteResumen> {
  const rows = await filas<Fila>(
    tx,
    `SELECT id, fuente, institucion, periodo, origen_sintetico, hash_contenido,
            total_registros, aceptados, duplicados, quarantine, reprocesos
     FROM interop_lote WHERE id = $1`,
    [loteId],
  );
  return mapearLote(primeroOrThrow(rows, `lote ${loteId}`));
}

async function marcar(
  tx: TxClient,
  registroId: number,
  estado: EstadoRegistro,
  motivo: string | null,
  entidadId: number | null,
): Promise<void> {
  await tx.query('UPDATE interop_registro SET estado = $1, motivo = $2, entidad_id = $3 WHERE id = $4', [
    estado,
    motivo,
    entidadId,
    registroId,
  ]);
}

async function actualizarContadores(tx: TxClient, loteId: number): Promise<void> {
  await tx.query(
    `UPDATE interop_lote l SET
       total_registros = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id),
       aceptados = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id AND r.estado = 'ACEPTADO'),
       duplicados = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id AND r.estado = 'DUPLICADO'),
       quarantine = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id AND r.estado = 'QUARANTINE'),
       actualizado_en = now()
     WHERE l.id = $1`,
    [loteId],
  );
}

async function procesar(tx: TxClient, registroId: number, loteId: number, institucion: string, periodo: number): Promise<void> {
  const rows = await filas<Fila>(
    tx,
    'SELECT tipo, campos::text AS campos, hash_registro FROM interop_registro WHERE id = $1',
    [registroId],
  );
  const fila = primeroOrThrow(rows, `registro ${registroId}`);
  const tipo = String(fila.tipo) as TipoRegistro;
  const campos = leerCampos(String(fila.campos));
  const huella = String(fila.hash_registro);

  const motivo = validar(tipo, campos, periodo);
  if (motivo !== null) {
    await marcar(tx, registroId, 'QUARANTINE', motivo, null);
    return;
  }

  const clave = claveCanonica(tipo, institucion, periodo, campos);
  await tx.query('UPDATE interop_registro SET clave_canonica = $1 WHERE id = $2', [clave, registroId]);

  const insertada = await filas<Fila>(
    tx,
    `INSERT INTO interop_entidad (tipo, institucion, periodo, clave_canonica, hash_contenido, campos, primer_lote_id)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     ON CONFLICT (tipo, institucion, periodo, clave_canonica) DO NOTHING
     RETURNING id`,
    [tipo, institucion, periodo, clave, huella, aJson(campos), loteId],
  );
  const nueva = insertada[0];
  if (nueva !== undefined) {
    const entidadId = aNumero(nueva.id);
    await marcar(tx, registroId, 'ACEPTADO', null, entidadId);
    await tx.query("INSERT INTO interop_linaje (entidad_id, registro_id, rol) VALUES ($1, $2, 'ORIGEN')", [
      entidadId,
      registroId,
    ]);
    return;
  }

  const existentes = await filas<Fila>(
    tx,
    `SELECT id, hash_contenido FROM interop_entidad
     WHERE tipo = $1 AND institucion = $2 AND periodo = $3 AND clave_canonica = $4`,
    [tipo, institucion, periodo, clave],
  );
  const existente = primeroOrThrow(existentes, `entidad de clave ${clave}`);
  const entidadExistente = aNumero(existente.id);

  if (String(existente.hash_contenido) === huella) {
    await marcar(tx, registroId, 'DUPLICADO', 'DUPLICADO_MISMO_HASH', entidadExistente);
    await tx.query(
      `INSERT INTO interop_linaje (entidad_id, registro_id, rol)
       VALUES ($1, $2, 'DUPLICADO_MISMO_HASH') ON CONFLICT (entidad_id, registro_id) DO NOTHING`,
      [entidadExistente, registroId],
    );
  } else {
    await marcar(tx, registroId, 'QUARANTINE', `CONFLICTO_DEDUP:entidad=${entidadExistente}`, entidadExistente);
  }
}

async function ingerirEn(
  tx: TxClient,
  fuente: FuenteOrigen,
  institucion: string,
  periodo: number,
  origenSintetico: boolean,
  registros: readonly RegistroOrigen[],
): Promise<ResultadoLote> {
  validarEntrada(fuente, institucion, periodo, registros);

  const huellas = registros.map((r) => hashRegistro(r.tipo, r.campos));
  const hashLote = sha256Hex(huellas.join('\n'));

  const nuevo = await filas<Fila>(
    tx,
    `INSERT INTO interop_lote (fuente, institucion, periodo, origen_sintetico, hash_contenido)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (fuente, institucion, periodo, hash_contenido) DO NOTHING
     RETURNING id`,
    [fuente, institucion, periodo, origenSintetico, hashLote],
  );
  const primerNuevo = nuevo[0];
  if (primerNuevo === undefined) {
    const existentes = await filas<Fila>(
      tx,
      'SELECT id FROM interop_lote WHERE fuente = $1 AND institucion = $2 AND periodo = $3 AND hash_contenido = $4',
      [fuente, institucion, periodo, hashLote],
    );
    const existente = aNumero(primeroOrThrow(existentes, 'fila').id);
    return { lote: await leerLote(tx, existente), yaRecibido: true };
  }
  const loteId = aNumero(primerNuevo.id);

  const registroIds: number[] = [];
  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    const huella = huellas[i];
    if (r === undefined || huella === undefined) throw new Error('indice fuera de rango');
    const insertado = await filas<Fila>(
      tx,
      `INSERT INTO interop_registro (lote_id, linea, tipo, campos, hash_registro)
       VALUES ($1, $2, $3, $4::jsonb, $5) RETURNING id`,
      [loteId, r.linea, r.tipo, aJson(r.campos), huella],
    );
    registroIds.push(aNumero(primeroOrThrow(insertado, 'registro insertado').id));
  }
  for (const registroId of registroIds) {
    await procesar(tx, registroId, loteId, institucion, periodo);
  }
  await actualizarContadores(tx, loteId);
  return { lote: await leerLote(tx, loteId), yaRecibido: false };
}

export class IngestaService {
  private readonly puertos = new Map<FuenteOrigen, PuertoFuenteOrigen>();

  constructor(
    private readonly pool: ConnectablePool,
    puertosFuente: readonly PuertoFuenteOrigen[],
  ) {
    for (const p of puertosFuente) {
      this.puertos.set(p.fuente(), p);
    }
  }

  /** Genera datos sinteticos con el adaptador de la fuente y los ingiere como lote sintetico. */
  ingerirSintetico(fuente: FuenteOrigen, consulta: ConsultaOrigen): Promise<ResultadoLote> {
    const puerto = this.puertos.get(fuente);
    if (puerto === undefined) {
      throw interopError(400, 'entrada_invalida', `no hay adaptador sintetico para la fuente ${fuente}`);
    }
    return withTransaction(this.pool, async (tx) =>
      ingerirEn(tx, fuente, consulta.institucion, consulta.periodo, true, puerto.leer(consulta)),
    );
  }

  /** Idempotente: un lote con el mismo contenido para fuente, institucion y periodo devuelve el existente. */
  ingerir(
    fuente: FuenteOrigen,
    institucion: string,
    periodo: number,
    origenSintetico: boolean,
    registros: readonly RegistroOrigen[],
  ): Promise<ResultadoLote> {
    return withTransaction(this.pool, (tx) => ingerirEn(tx, fuente, institucion, periodo, origenSintetico, registros));
  }

  /**
   * Reprocesa los registros en cuarentena del lote con las reglas vigentes. ACEPTADO y DUPLICADO no se tocan,
   * por lo que repetir el reproceso sin cambios de reglas no altera el resultado.
   */
  reprocesar(loteId: number): Promise<ResultadoReproceso> {
    return withTransaction(this.pool, async (tx) => {
      const lote = await leerLote(tx, loteId);
      await tx.query('SELECT id FROM interop_lote WHERE id = $1 FOR UPDATE', [loteId]);
      const pendientes = await filas<Fila>(
        tx,
        "SELECT id FROM interop_registro WHERE lote_id = $1 AND estado = 'QUARANTINE' ORDER BY linea",
        [loteId],
      );
      for (const p of pendientes) {
        const registroId = aNumero(p.id);
        await tx.query(
          "UPDATE interop_registro SET estado = 'PENDIENTE', motivo = NULL, entidad_id = NULL WHERE id = $1",
          [registroId],
        );
        await procesar(tx, registroId, loteId, lote.institucion, lote.periodo);
      }
      await tx.query('UPDATE interop_lote SET reprocesos = reprocesos + 1, actualizado_en = now() WHERE id = $1', [loteId]);
      await actualizarContadores(tx, loteId);
      return {
        loteId,
        registrosReprocesados: pendientes.length,
        lote: await leerLote(tx, loteId),
      };
    });
  }

  leerLote(loteId: number): Promise<LoteResumen> {
    return withTransaction(this.pool, (tx) => leerLote(tx, loteId));
  }

  cuarentena(loteId: number): Promise<RegistroCuarentena[]> {
    return withTransaction(this.pool, async (tx) => {
      await leerLote(tx, loteId);
      const rows = await filas<Fila>(
        tx,
        `SELECT id, linea, tipo, motivo, campos::text AS campos
         FROM interop_registro WHERE lote_id = $1 AND estado = 'QUARANTINE' ORDER BY linea`,
        [loteId],
      );
      return rows.map((f) => ({
        id: aNumero(f.id),
        linea: aNumero(f.linea),
        tipo: String(f.tipo),
        motivo: f.motivo === null || f.motivo === undefined ? null : String(f.motivo),
        campos: leerCampos(String(f.campos)),
      }));
    });
  }

  leerEntidad(entidadId: number): Promise<EntidadResumen> {
    return withTransaction(this.pool, async (tx) => {
      const base = primeroOrThrow(
        await filas<Fila>(
          tx,
          `SELECT id, tipo, institucion, periodo, clave_canonica, primer_lote_id
           FROM interop_entidad WHERE id = $1`,
          [entidadId],
        ),
        `entidad ${entidadId}`,
      );
      const linajeRows = await filas<Fila>(
        tx,
        `SELECT r.id AS registro_id, r.lote_id, l.fuente, r.linea, lj.rol
         FROM interop_linaje lj
         JOIN interop_registro r ON r.id = lj.registro_id
         JOIN interop_lote l ON l.id = r.lote_id
         WHERE lj.entidad_id = $1 ORDER BY r.id`,
        [entidadId],
      );
      return {
        id: aNumero(base.id),
        tipo: String(base.tipo),
        institucion: String(base.institucion),
        periodo: aNumero(base.periodo),
        claveCanonica: String(base.clave_canonica),
        primerLoteId: aNumero(base.primer_lote_id),
        linaje: linajeRows.map((f) => ({
          registroId: aNumero(f.registro_id),
          loteId: aNumero(f.lote_id),
          fuente: String(f.fuente),
          linea: aNumero(f.linea),
          rol: String(f.rol),
        })),
      };
    });
  }
}

export class AgregadoService {
  constructor(
    private readonly pool: ConnectablePool,
    private readonly minimoGrupo: number = MINIMO_GRUPO_POR_DEFECTO,
  ) {}

  /** Grupos con menos de minimoGrupo registros se suprimen (valor null y suprimido=true). */
  resumen(institucion: string, periodo: number): Promise<Agregado> {
    return withTransaction(this.pool, async (tx) => {
      const celdas = async (sql: string): Promise<Celda[]> => {
        const rows = await filas<Fila>(tx, sql, [institucion, periodo]);
        return rows.map((f) => {
          const valor = aNumero(f.valor);
          const suprimido = valor < this.minimoGrupo;
          return { clave: String(f.clave), valor: suprimido ? null : valor, suprimido };
        });
      };
      const entidadesPorTipo = await celdas(`
        SELECT tipo AS clave, count(*) AS valor FROM interop_entidad
        WHERE institucion = $1 AND periodo = $2 GROUP BY tipo ORDER BY tipo`);
      const entidadesPorFuenteYTipo = await celdas(`
        SELECT l.fuente || '|' || e.tipo AS clave, count(*) AS valor
        FROM interop_entidad e JOIN interop_lote l ON l.id = e.primer_lote_id
        WHERE e.institucion = $1 AND e.periodo = $2
        GROUP BY l.fuente, e.tipo ORDER BY 1`);
      const actividadesPorResultado = await celdas(`
        SELECT COALESCE(campos->>'resultado', 'SIN_DATO') AS clave, count(*) AS valor
        FROM interop_entidad WHERE tipo = 'ACTIVIDAD' AND institucion = $1 AND periodo = $2
        GROUP BY 1 ORDER BY 1`);
      const calidadRows = await filas<Fila>(
        tx,
        `SELECT fuente, sum(total_registros)::bigint AS total, sum(aceptados)::bigint AS aceptados,
                sum(duplicados)::bigint AS duplicados, sum(quarantine)::bigint AS quarantine
         FROM interop_lote WHERE institucion = $1 AND periodo = $2
         GROUP BY fuente ORDER BY fuente`,
        [institucion, periodo],
      );
      return {
        institucion,
        periodo,
        minimoGrupo: this.minimoGrupo,
        entidadesPorTipo,
        entidadesPorFuenteYTipo,
        actividadesPorResultado,
        calidadPorFuente: calidadRows.map((f) => ({
          fuente: String(f.fuente),
          totalRegistros: aNumero(f.total),
          aceptados: aNumero(f.aceptados),
          duplicados: aNumero(f.duplicados),
          quarantine: aNumero(f.quarantine),
        })),
      };
    });
  }
}
