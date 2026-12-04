/**
 * Servicio del pipeline AI01 (port de TicketPipelineService.java). Cada avance ejecuta exactamente
 * una etapa dentro de una transaccion que bloquea el run (FOR UPDATE en el adaptador PostgreSQL).
 * El run termina en PR_DRAFTED y espera decision humana. Ninguna etapa actua sobre el exterior.
 *
 * Errores: AppError de platform/http (mismo formato { codigo, mensaje } que el resto de Node).
 */
import { randomUUID } from 'node:crypto';
import { AppError } from '../../platform/http/errors.js';
import { buscarChequeo, ErrorChequeo, type ChequeoSintetico } from './catalogo.js';
import {
  construirBorrador, esTerminal, etapaFallida, etapaSiguiente, MODULOS_TICKETS, severidadDe,
  type Aprobacion, type Decision, type EventoEtapa, type RegistroTicket, type ResultadoEtapa,
  type Stage, type TicketSource, type TicketStatus, type VistaRun,
} from './dominio.js';
import type { RepositorioTickets, UnidadTrabajoTickets } from './repositorio.js';

/** Equivalente de TicketRequest (ya validado por dtos.ts). */
export interface SolicitudTicket {
  readonly ticketKey: string;
  readonly source: TicketSource;
  readonly module: string;
  readonly title: string;
  readonly checkId: string;
  readonly input: string;
  readonly expected: string;
}

export interface ResultadoCreacion {
  readonly view: VistaRun;
  readonly created: boolean;
}

export interface OpcionesServicioTickets {
  /** Generador de ids de run. Inyectable para tests. */
  readonly nuevoId?: () => string;
}

export class ServicioTickets {
  private readonly nuevoId: () => string;

  constructor(
    private readonly uow: UnidadTrabajoTickets,
    opciones: OpcionesServicioTickets = {},
  ) {
    this.nuevoId = opciones.nuevoId ?? randomUUID;
  }

  async crear(solicitud: SolicitudTicket): Promise<ResultadoCreacion> {
    if (!MODULOS_TICKETS.has(solicitud.module)) {
      throw new AppError(422, 'MODULO_FUERA_DE_ALCANCE', `modulo fuera de alcance: ${solicitud.module}`);
    }
    if (buscarChequeo(solicitud.checkId) === undefined) {
      throw new AppError(422, 'CHECK_DESCONOCIDO', `checkId desconocido: ${solicitud.checkId}`);
    }
    return this.uow.transaccion(async (repo) => {
      const insertado = await repo.insertarSiNoExiste({
        id: this.nuevoId(),
        ticketKey: solicitud.ticketKey,
        source: solicitud.source,
        module: solicitud.module,
        title: solicitud.title,
        checkId: solicitud.checkId,
        input: solicitud.input,
        expected: solicitud.expected,
      });
      const registro = await repo.buscarPorClave(solicitud.ticketKey);
      if (registro === undefined) {
        throw new Error('ticket recien insertado no encontrado por clave');
      }
      if (!insertado && !mismoContenido(registro, solicitud)) {
        throw new AppError(409, 'TICKET_KEY_CONFLICTO', 'ticketKey ya existe con otro contenido');
      }
      return { view: await vistaDe(repo, registro.id), created: insertado };
    });
  }

  /**
   * Ejecuta la siguiente etapa. Si expectedStatus viene, solo corre si el run esta en ese
   * estado (idempotencia frente a reintentos y peticiones concurrentes).
   */
  avanzar(id: string, expectedStatus?: TicketStatus): Promise<VistaRun> {
    return this.uow.transaccion(async (repo) => {
      const run = await bloqueado(repo, id);
      if (expectedStatus !== undefined && expectedStatus !== run.status) {
        throw new AppError(409, 'ESTADO_INESPERADO', `estado actual ${run.status} != esperado`);
      }
      const etapa = etapaSiguiente(run.status);
      if (etapa === undefined) {
        throw new AppError(409, 'SIN_ETAPA_SIGUIENTE', `sin etapa siguiente desde ${run.status}`);
      }
      const previas = await repo.eventos(id);
      const resultado = ejecutarEtapa(etapa.stage, run, previas);
      const siguiente: TicketStatus = resultado.passed ? etapa.exito : 'FAILED';
      await repo.insertarEvento(id, etapa.stage, resultado.passed, resultado.evidence);
      await repo.actualizarEstado(id, siguiente, resultado.severity, resultado.prDraft);
      return vistaDe(repo, id);
    });
  }

  /** Decision humana sobre el borrador. Solo cambia estado interno; no fusiona, no cierra, no despliega. */
  decidir(id: string, decision: Decision, actor: string, nota: string | null): Promise<VistaRun> {
    return this.uow.transaccion(async (repo) => {
      const run = await bloqueado(repo, id);
      if (run.status !== 'PR_DRAFTED') {
        throw new AppError(409, 'DECISION_FUERA_DE_ESTADO',
          `solo se decide un borrador PR_DRAFTED; estado ${run.status}`);
      }
      await repo.insertarAprobacion(id, decision, actor, nota);
      const siguiente: TicketStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      await repo.actualizarEstado(id, siguiente, null, null);
      return vistaDe(repo, id);
    });
  }

  ver(id: string): Promise<VistaRun> {
    return this.uow.transaccion((repo) => vistaDe(repo, id));
  }

  /** Ejecuta etapas hasta dejar el borrador listo (PR_DRAFTED) o un estado terminal. */
  async ejecutarHastaRevision(id: string): Promise<VistaRun> {
    let vista = await this.ver(id);
    while (!esTerminal(vista.run.status) && vista.run.status !== 'PR_DRAFTED') {
      vista = await this.avanzar(id);
    }
    return vista;
  }
}

async function bloqueado(repo: RepositorioTickets, id: string): Promise<RegistroTicket> {
  const run = await repo.bloquearPorId(id);
  if (run === undefined) {
    throw new AppError(404, 'RUN_NO_ENCONTRADO', 'run no encontrado');
  }
  return run;
}

async function vistaDe(repo: RepositorioTickets, id: string): Promise<VistaRun> {
  const run = await repo.buscarPorId(id);
  if (run === undefined) {
    throw new AppError(404, 'RUN_NO_ENCONTRADO', 'run no encontrado');
  }
  const aprobacion: Aprobacion | undefined = await repo.aprobacion(id);
  const eventos: EventoEtapa[] = await repo.eventos(id);
  return { run, events: eventos, approval: aprobacion ?? null };
}

function mismoContenido(run: RegistroTicket, req: SolicitudTicket): boolean {
  return run.source === req.source && run.module === req.module && run.title === req.title
    && run.checkId === req.checkId && run.input === req.input && run.expected === req.expected;
}

/** Ejecuta una etapa. Cualquier excepcion del chequeo se convierte en evidencia fallida (como en Java). */
function ejecutarEtapa(etapa: Stage, run: RegistroTicket, previas: readonly EventoEtapa[]): ResultadoEtapa {
  const chequeo = buscarChequeo(run.checkId);
  if (chequeo === undefined) {
    return etapaFallida(`check desconocido: ${run.checkId}`);
  }
  try {
    return ejecutarSobreChequeo(etapa, run, previas, chequeo);
  } catch (error) {
    const nombre = error instanceof ErrorChequeo || error instanceof Error ? error.name : 'Error';
    const mensaje = error instanceof Error ? error.message : String(error);
    return etapaFallida(`error en etapa ${etapa}: ${nombre} ${mensaje}`);
  }
}

function ejecutarSobreChequeo(
  etapa: Stage,
  run: RegistroTicket,
  previas: readonly EventoEtapa[],
  chequeo: ChequeoSintetico,
): ResultadoEtapa {
  switch (etapa) {
    case 'TRIAGE': {
      const severidad = severidadDe(run.title);
      return {
        passed: true,
        evidence: `source=${run.source} module=${run.module} check=${chequeo.id} severity=${severidad} external_actions=none`,
        severity: severidad,
        prDraft: null,
      };
    }
    case 'REPRODUCE': {
      const observado = chequeo.buggy(run.input);
      const reproducido = observado !== run.expected;
      return {
        passed: reproducido,
        evidence: `input=${run.input} observed=${observado} expected=${run.expected} reproduced=${reproducido}`,
        severity: null,
        prDraft: null,
      };
    }
    case 'RED_TEST': {
      const actual = chequeo.buggy(run.input);
      const rojo = actual !== run.expected;
      return {
        passed: rojo,
        evidence: `assert check=${chequeo.id} expected=${run.expected} actual=${actual} result=${rojo ? 'RED' : 'NOT_RED'}`,
        severity: null,
        prDraft: null,
      };
    }
    case 'PATCH':
      return {
        passed: true,
        evidence: `patch=catalog:${chequeo.id}:fixed diff_applied_to_source_tree=false`,
        severity: null,
        prDraft: null,
      };
    case 'GREEN_TEST': {
      const actual = chequeo.fixed(run.input);
      const verde = actual === run.expected;
      return {
        passed: verde,
        evidence: `assert check=${chequeo.id} expected=${run.expected} actual=${actual} result=${verde ? 'GREEN' : 'NOT_GREEN'}`,
        severity: null,
        prDraft: null,
      };
    }
    case 'PR_DRAFT':
      return {
        passed: true,
        evidence: 'pr_draft_generated=true pr_sent=false',
        severity: null,
        prDraft: construirBorrador(run, previas),
      };
  }
}
