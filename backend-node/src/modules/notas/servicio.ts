/**
 * Reglas de notas y actas (port de NotasService.java). Autorizacion por rol y tenant en servidor;
 * toda mutacion de una acta toma el bloqueo de su fila (FOR UPDATE) dentro de una transaccion
 * con el mismo client. Orden de chequeos igual al baseline Java.
 */
import { randomUUID } from 'node:crypto';
import { withTransaction, type ConnectablePool } from '../../platform/db/pool.js';
import { Decimal } from './decimal.js';
import { ROL_ADMIN, ROL_DOCENTE, type NotasActor } from './actor.js';
import { errorNotas, NotasError } from './errores.js';
import { formatearNota, parsearNota } from './valorNota.js';
import { generarCsv } from './exportadorCsv.js';
import type { EscalaSolicitud, ActaSolicitud, NotaSolicitud, CorreccionSolicitud } from './dtos.js';
import * as repo from './repositorio.js';
import type {
  ActaDom, CalificacionDom, Db, EscalaDom, HistorialDom, TipoEvento,
} from './repositorio.js';

const MAXIMO_NUMERIC = Decimal.parse('9999.99');

/** Representacion canonica de historial (Calificacion.etiqueta de Java): AUS o PENDIENTE. */
const AUSENTE = 'AUS';
const PENDIENTE = 'PENDIENTE';

// ---- vistas JSON (mismos nombres que NotasDtos.java) ----

export interface EscalaRespuesta {
  readonly id: string;
  readonly nombre: string;
  readonly minimo: string;
  readonly maximo: string;
  readonly decimales: number;
  readonly notaAprobacion: string;
}

export interface CalificacionRespuesta {
  readonly inscripcionId: string;
  readonly valor: string | null;
  readonly valorFormateado: string | null;
  readonly ausente: boolean;
  readonly aprobado: boolean | null;
}

export interface ActaRespuesta {
  readonly id: string;
  readonly comisionId: string;
  readonly periodo: string;
  readonly estado: string;
  readonly escala: EscalaRespuesta;
  readonly creadaEn: string;
  readonly cerradaEn: string | null;
  readonly pendientes: number;
  readonly calificaciones: readonly CalificacionRespuesta[];
}

export interface HistorialRespuesta {
  readonly id: number;
  readonly inscripcionId: string | null;
  readonly tipo: string;
  readonly antes: string | null;
  readonly despues: string | null;
  readonly motivo: string | null;
  readonly actor: string;
  readonly ocurridoEn: string;
}

export interface AlumnoActaRespuesta {
  readonly inscripcionId: string;
  readonly legajoSintetico: string;
  readonly nombreSintetico: string;
  readonly calificacion: string | null;
}

export interface ActaComisionRespuesta {
  readonly actaId: string;
  readonly estado: 'abierta' | 'cerrada';
  readonly escala: {
    /** Numero JSON, como la consume la UI docente (ver nota de contrato en el informe). */
    readonly minimo: number;
    readonly maximo: number;
    readonly decimales: number;
    readonly notaAprobacion: number;
  };
  readonly alumnos: readonly AlumnoActaRespuesta[];
}

/** Entrada interna ya interpretada: valor canonico o ausente. */
interface Entrada {
  readonly valor: Decimal | null;
  readonly ausente: boolean;
}

function invalida(mensaje: string): NotasError {
  return errorNotas(400, 'ESCALA_INVALIDA', mensaje);
}

function noEncontrado(codigo: string, mensaje: string): NotasError {
  return errorNotas(404, codigo, mensaje);
}

function aEscala(e: EscalaDom): EscalaRespuesta {
  return {
    id: e.id,
    nombre: e.nombre,
    minimo: formatearNota(e.minimo, e.decimales, false),
    maximo: formatearNota(e.maximo, e.decimales, false),
    decimales: e.decimales,
    notaAprobacion: formatearNota(e.notaAprobacion, e.decimales, false),
  };
}

function aCalificacion(c: CalificacionDom, escala: EscalaDom): CalificacionRespuesta {
  const decimales = escala.decimales;
  const valor = c.valor === null ? null : formatearNota(c.valor, decimales, false);
  const formateado = c.valor === null ? null : formatearNota(c.valor, decimales, true);
  const aprobado = c.valor === null ? null : c.valor.compareTo(escala.notaAprobacion) >= 0;
  return { inscripcionId: c.inscripcionId, valor, valorFormateado: formateado, ausente: c.ausente, aprobado };
}

function etiqueta(c: CalificacionDom, decimales: number): string {
  if (c.ausente) {
    return AUSENTE;
  }
  if (c.valor === null) {
    return PENDIENTE;
  }
  return formatearNota(c.valor, decimales, false);
}

function canonico(entrada: Entrada, decimales: number): string {
  if (entrada.ausente) {
    return AUSENTE;
  }
  return formatearNota(entrada.valor as Decimal, decimales, false);
}

/** Interpreta la solicitud de nota. Nulo: NOTA_VACIA. Ausente y valor a la vez: NOTA_AMBIGUA. */
function interpretar(solicitud: NotaSolicitud | null, escala: EscalaDom): Entrada {
  if (solicitud === null) {
    throw errorNotas(400, 'NOTA_VACIA', 'Indique una nota o ausente.');
  }
  if (solicitud.ausente === true) {
    if (solicitud.valor !== null && solicitud.valor.trim() !== '') {
      throw errorNotas(400, 'NOTA_AMBIGUA', 'Indique valor o ausente, no ambos.');
    }
    return { valor: null, ausente: true };
  }
  return { valor: parsearNota(solicitud.valor, escala), ausente: false };
}

export class ServicioNotas {
  constructor(private readonly pool: ConnectablePool) {}

  private tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    return withTransaction(this.pool, (tx) => fn(tx as unknown as Db));
  }

  // ---- escalas ----

  crearEscala(actor: NotasActor, s: EscalaSolicitud): Promise<EscalaRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_ADMIN);
      const nombre = s.nombre.trim();
      const { minimo, maximo, notaAprobacion: aprobacion, decimales } = s;
      if (minimo.signum() < 0 || minimo.compareTo(maximo) >= 0) {
        throw invalida('El minimo debe ser no negativo y menor que el maximo.');
      }
      if (aprobacion.compareTo(minimo) < 0 || aprobacion.compareTo(maximo) > 0) {
        throw invalida('La nota de aprobacion debe estar dentro del rango de la escala.');
      }
      for (const limite of [minimo, maximo, aprobacion]) {
        if (limite.escalaSinCeros() > 2 || limite.compareTo(MAXIMO_NUMERIC) > 0) {
          throw invalida('Los limites admiten hasta 2 decimales y un valor maximo de 9999,99.');
        }
      }
      const inst = actor.institucionId();
      if (await repo.existeEscalaNombre(db, inst, nombre)) {
        throw errorNotas(409, 'ESCALA_DUPLICADA', 'Ya existe una escala con ese nombre.');
      }
      const escala: EscalaDom = {
        id: randomUUID(),
        institucionId: inst,
        nombre,
        minimo: minimo.setScale(2),
        maximo: maximo.setScale(2),
        decimales,
        notaAprobacion: aprobacion.setScale(2),
        creadaEn: new Date().toISOString(),
      };
      await repo.insertarEscala(db, escala);
      return aEscala(escala);
    });
  }

  listarEscalas(actor: NotasActor): Promise<EscalaRespuesta[]> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      return (await repo.escalasDeInstitucion(db, actor.institucionId())).map(aEscala);
    });
  }

  // ---- actas ----

  crearActa(actor: NotasActor, s: ActaSolicitud): Promise<ActaRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const inst = actor.institucionId();
      const escala = await repo.escalaPorId(db, inst, s.escalaId);
      if (escala === undefined) {
        throw noEncontrado('ESCALA_NO_ENCONTRADA', 'La escala no existe en la institucion.');
      }
      const comision = s.comisionId.trim();
      const periodo = s.periodo.trim();
      if (await repo.existeActa(db, inst, comision, periodo)) {
        throw errorNotas(409, 'ACTA_DUPLICADA', 'Ya existe un acta para esa comision y periodo.');
      }
      const inscripciones = new Set<string>();
      for (const insc of s.inscripcionIds) {
        const recortada = insc.trim();
        if (inscripciones.has(recortada)) {
          throw errorNotas(400, 'INSCRIPCION_DUPLICADA', 'La lista contiene inscripciones repetidas.');
        }
        inscripciones.add(recortada);
      }
      const ahora = new Date().toISOString();
      const acta: ActaDom = {
        id: randomUUID(),
        institucionId: inst,
        comisionId: comision,
        periodo,
        escalaId: escala.id,
        estado: 'ABIERTA',
        creadaEn: ahora,
        creadaPor: actor.id,
        cerradaEn: null,
        cerradaPor: null,
      };
      await repo.insertarActa(db, acta);
      for (const insc of inscripciones) {
        await repo.insertarCalificacion(db, {
          id: randomUUID(),
          actaId: acta.id,
          institucionId: inst,
          inscripcionId: insc,
          valor: null,
          ausente: false,
          actualizadaEn: ahora,
          actualizadaPor: actor.id,
        });
      }
      await this.registrar(db, acta, null, 'ACTA_CREADA', null, null, null, actor.id, ahora);
      return this.vista(db, await this.leerActa(db, inst, acta.id), escala);
    });
  }

  verActa(actor: NotasActor, actaId: string): Promise<ActaRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const acta = await this.obtenerActa(db, actor, actaId);
      return this.vista(db, acta, await this.escala(db, acta, actor));
    });
  }

  /**
   * Acta de una comision (la mas reciente, o la del periodo indicado). El docente solo ve comisiones
   * que dicta; el admin ve cualquiera. Los alumnos salen solo con seudonimos sinteticos.
   */
  actaDeComision(actor: NotasActor, comisionId: string, periodo: string | null): Promise<ActaComisionRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const inst = actor.institucionId();
      if (!actor.tiene(ROL_ADMIN) && !(await repo.docenteAsignadoAComision(db, actor.id, actor.institucionCodigo(),
        comisionId))) {
        throw errorNotas(403, 'COMISION_NO_ASIGNADA', 'La comision no esta asignada al docente de la sesion.');
      }
      const acta = await repo.actaMasRecienteDeComision(db, inst, comisionId, periodo === null ? null : periodo.trim());
      if (acta === undefined) {
        throw noEncontrado('ACTA_NO_ENCONTRADA', 'La comision no tiene acta cargada.');
      }
      const escala = await this.escala(db, acta, actor);
      const decimales = escala.decimales;
      const filas = await repo.calificacionesDeActa(db, inst, acta.id);
      const alumnos = await repo.alumnosDeInscripciones(db, actor.institucionCodigo(),
        filas.map((c) => c.inscripcionId));
      return {
        actaId: acta.id,
        estado: acta.estado === 'CERRADA' ? 'cerrada' : 'abierta',
        escala: {
          minimo: escala.minimo.setScale(decimales).aNumeroJson(),
          maximo: escala.maximo.setScale(decimales).aNumeroJson(),
          decimales,
          notaAprobacion: escala.notaAprobacion.setScale(decimales).aNumeroJson(),
        },
        alumnos: filas.map((c) => {
          const legajo = alumnos.get(c.inscripcionId) ?? c.inscripcionId;
          return {
            inscripcionId: c.inscripcionId,
            legajoSintetico: legajo,
            nombreSintetico: `Alumno sintetico ${legajo}`,
            calificacion: c.valor === null ? null : formatearNota(c.valor, decimales, false),
          };
        }),
      };
    });
  }

  cargarNota(actor: NotasActor, actaId: string, inscripcionId: string,
    solicitud: NotaSolicitud | null): Promise<CalificacionRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const acta = await this.bloquearActa(db, actor, actaId);
      if (acta.estado === 'CERRADA') {
        throw errorNotas(409, 'ACTA_CERRADA',
          'El acta esta cerrada. Use correccion auditada (administracion) o reapertura.');
      }
      const escala = await this.escala(db, acta, actor);
      const calificacion = await this.obtenerCalificacion(db, acta, actor, inscripcionId);
      const entrada = interpretar(solicitud, escala);
      const tipo: TipoEvento = calificacion.valor === null && !calificacion.ausente
        ? 'NOTA_CARGADA' : 'NOTA_MODIFICADA';
      const actualizada = await this.aplicar(db, actor, acta, calificacion, entrada, escala.decimales, tipo, null);
      return aCalificacion(actualizada, escala);
    });
  }

  cerrarActa(actor: NotasActor, actaId: string): Promise<ActaRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const acta = await this.bloquearActa(db, actor, actaId);
      if (acta.estado === 'CERRADA') {
        throw errorNotas(409, 'ACTA_YA_CERRADA', 'El acta ya esta cerrada.');
      }
      const pendientes = await repo.contarPendientes(db, actor.institucionId(), acta.id);
      if (pendientes > 0) {
        throw errorNotas(409, 'ACTA_INCOMPLETA',
          `Faltan ${pendientes} calificaciones por cargar o marcar como ausente.`);
      }
      const ahora = new Date().toISOString();
      const cerrada: ActaDom = { ...acta, estado: 'CERRADA', cerradaEn: ahora, cerradaPor: actor.id };
      await repo.actualizarEstadoActa(db, cerrada);
      await this.registrar(db, cerrada, null, 'ACTA_CERRADA', null, null, null, actor.id, ahora);
      return this.vista(db, cerrada, await this.escala(db, cerrada, actor));
    });
  }

  reabrirActa(actor: NotasActor, actaId: string, motivo: string): Promise<ActaRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_ADMIN);
      const acta = await this.bloquearActa(db, actor, actaId);
      if (acta.estado !== 'CERRADA') {
        throw errorNotas(409, 'ACTA_YA_ABIERTA', 'El acta ya esta abierta.');
      }
      const abierta: ActaDom = { ...acta, estado: 'ABIERTA', cerradaEn: null, cerradaPor: null };
      await repo.actualizarEstadoActa(db, abierta);
      await this.registrar(db, abierta, null, 'ACTA_REABIERTA', null, null, motivo.trim(), actor.id,
        new Date().toISOString());
      return this.vista(db, abierta, await this.escala(db, abierta, actor));
    });
  }

  corregirNota(actor: NotasActor, actaId: string, inscripcionId: string,
    solicitud: CorreccionSolicitud): Promise<CalificacionRespuesta> {
    return this.tx(async (db) => {
      actor.exigir(ROL_ADMIN);
      const acta = await this.bloquearActa(db, actor, actaId);
      if (acta.estado !== 'CERRADA') {
        throw errorNotas(409, 'ACTA_ABIERTA',
          'La correccion auditada aplica a actas cerradas; en actas abiertas cargue la nota directamente.');
      }
      const escala = await this.escala(db, acta, actor);
      const calificacion = await this.obtenerCalificacion(db, acta, actor, inscripcionId);
      const entrada = interpretar({ valor: solicitud.valor, ausente: solicitud.ausente }, escala);
      const { cambio, actualizada } = await this.aplicarConCambio(db, actor, acta, calificacion, entrada,
        escala.decimales, 'CORRECCION_AUDITADA', solicitud.motivo.trim());
      if (!cambio) {
        throw errorNotas(409, 'SIN_CAMBIOS', 'La correccion no modifica la calificacion actual.');
      }
      return aCalificacion(actualizada, escala);
    });
  }

  verHistorial(actor: NotasActor, actaId: string): Promise<HistorialRespuesta[]> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const acta = await this.obtenerActa(db, actor, actaId);
      return (await repo.historialDeActa(db, actor.institucionId(), acta.id)).map(aHistorial);
    });
  }

  /** CSV del acta. El decimal ya viene validado por el plugin (coma o punto). */
  exportarCsv(actor: NotasActor, actaId: string, decimalComa: boolean): Promise<string> {
    return this.tx(async (db) => {
      actor.exigir(ROL_DOCENTE, ROL_ADMIN);
      const acta = await this.obtenerActa(db, actor, actaId);
      const escala = await this.escala(db, acta, actor);
      const encabezado = ['inscripcion_id', 'valor', 'estado'];
      const filas: string[][] = [];
      for (const c of await repo.calificacionesDeActa(db, actor.institucionId(), acta.id)) {
        const valor = c.valor === null ? '' : formatearNota(c.valor, escala.decimales, decimalComa);
        const estado = c.ausente ? 'AUSENTE' : c.valor === null ? 'PENDIENTE' : 'CALIFICADA';
        filas.push([c.inscripcionId, valor, estado]);
      }
      return generarCsv(encabezado, filas, decimalComa);
    });
  }

  // ---- internos ----

  private async aplicar(
    db: Db,
    actor: NotasActor,
    acta: ActaDom,
    calificacion: CalificacionDom,
    entrada: Entrada,
    decimales: number,
    tipo: TipoEvento,
    motivo: string | null,
  ): Promise<CalificacionDom> {
    return (await this.aplicarConCambio(db, actor, acta, calificacion, entrada, decimales, tipo, motivo))
      .actualizada;
  }

  /** Aplica la entrada si cambia el valor canonico; registra historial solo cuando hay cambio. */
  private async aplicarConCambio(
    db: Db,
    actor: NotasActor,
    acta: ActaDom,
    calificacion: CalificacionDom,
    entrada: Entrada,
    decimales: number,
    tipo: TipoEvento,
    motivo: string | null,
  ): Promise<{ cambio: boolean; actualizada: CalificacionDom }> {
    const antes = etiqueta(calificacion, decimales);
    const despues = canonico(entrada, decimales);
    if (antes === despues) {
      return { cambio: false, actualizada: calificacion };
    }
    const ahora = new Date().toISOString();
    const nuevo = entrada.valor === null ? null : entrada.valor.setScale(decimales);
    const actualizada: CalificacionDom = {
      ...calificacion,
      valor: nuevo,
      ausente: entrada.ausente,
      actualizadaEn: ahora,
      actualizadaPor: actor.id,
    };
    await repo.actualizarCalificacion(db, actualizada);
    await this.registrar(db, acta, calificacion.inscripcionId, tipo, antes, despues, motivo, actor.id, ahora);
    return { cambio: true, actualizada };
  }

  private async registrar(
    db: Db,
    acta: ActaDom,
    inscripcionId: string | null,
    tipo: TipoEvento,
    antes: string | null,
    despues: string | null,
    motivo: string | null,
    actor: string,
    ahora: string,
  ): Promise<void> {
    await repo.insertarHistorial(db, {
      institucionId: acta.institucionId,
      actaId: acta.id,
      inscripcionId,
      tipo,
      antes,
      despues,
      motivo,
      actor,
      ocurridoEn: ahora,
    });
  }

  private async obtenerActa(db: Db, actor: NotasActor, actaId: string): Promise<ActaDom> {
    const acta = await repo.actaPorId(db, actor.institucionId(), actaId);
    if (acta === undefined) {
      throw noEncontrado('ACTA_NO_ENCONTRADA', 'El acta no existe.');
    }
    return acta;
  }

  private async leerActa(db: Db, inst: string, actaId: string): Promise<ActaDom> {
    const acta = await repo.actaPorId(db, inst, actaId);
    if (acta === undefined) {
      throw noEncontrado('ACTA_NO_ENCONTRADA', 'El acta no existe.');
    }
    return acta;
  }

  private async bloquearActa(db: Db, actor: NotasActor, actaId: string): Promise<ActaDom> {
    const acta = await repo.bloquearActa(db, actor.institucionId(), actaId);
    if (acta === undefined) {
      throw noEncontrado('ACTA_NO_ENCONTRADA', 'El acta no existe.');
    }
    return acta;
  }

  private async escala(db: Db, acta: ActaDom, actor: NotasActor): Promise<EscalaDom> {
    const escala = await repo.escalaPorId(db, actor.institucionId(), acta.escalaId);
    if (escala === undefined) {
      throw noEncontrado('ESCALA_NO_ENCONTRADA', 'La escala del acta no existe.');
    }
    return escala;
  }

  private async obtenerCalificacion(db: Db, acta: ActaDom, actor: NotasActor,
    inscripcionId: string): Promise<CalificacionDom> {
    const c = await repo.calificacionEnActa(db, actor.institucionId(), acta.id, inscripcionId);
    if (c === undefined) {
      throw noEncontrado('INSCRIPCION_NO_EN_ACTA', 'La inscripcion no pertenece a esta acta.');
    }
    return c;
  }

  private async vista(db: Db, acta: ActaDom, escala: EscalaDom): Promise<ActaRespuesta> {
    const filas = await repo.calificacionesDeActa(db, acta.institucionId, acta.id);
    const pendientes = await repo.contarPendientes(db, acta.institucionId, acta.id);
    return {
      id: acta.id,
      comisionId: acta.comisionId,
      periodo: acta.periodo,
      estado: acta.estado,
      escala: aEscala(escala),
      creadaEn: acta.creadaEn,
      cerradaEn: acta.cerradaEn,
      pendientes,
      calificaciones: filas.map((c) => aCalificacion(c, escala)),
    };
  }
}

function aHistorial(h: HistorialDom): HistorialRespuesta {
  return {
    id: h.id,
    inscripcionId: h.inscripcionId,
    tipo: h.tipo,
    antes: h.antes,
    despues: h.despues,
    motivo: h.motivo,
    actor: h.actor,
    ocurridoEn: h.ocurridoEn,
  };
}
