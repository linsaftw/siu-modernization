/**
 * Repositorio en memoria del pipeline de tickets para tests unitarios. Implementa el mismo puerto
 * RepositorioTickets que el adaptador PostgreSQL. Las transacciones se serializan con una cola y
 * se revierten con snapshot ante error, de forma parecida a BEGIN/ROLLBACK y FOR UPDATE.
 * Datos sinteticos unicamente.
 */
import type {
  Aprobacion, Decision, EventoEtapa, RegistroTicket, Stage, TicketStatus,
} from '../../src/modules/tickets/dominio.js';
import type {
  NuevoRegistro, RepositorioTickets, UnidadTrabajoTickets,
} from '../../src/modules/tickets/repositorio.js';

interface Estado {
  runs: RegistroTicket[];
  eventos: Map<string, EventoEtapa[]>;
  aprobaciones: Map<string, Aprobacion>;
}

export class UnidadTrabajoMemoria implements UnidadTrabajoTickets {
  readonly estado: Estado = { runs: [], eventos: new Map(), aprobaciones: new Map() };
  private cola: Promise<unknown> = Promise.resolve();
  private reloj = 0;

  transaccion<T>(fn: (repo: RepositorioTickets) => Promise<T>): Promise<T> {
    const ejecutar = async (): Promise<T> => {
      const copia = structuredClone(this.estado) as Estado;
      try {
        return await fn(new RepositorioMemoria(this));
      } catch (error) {
        this.estado.runs = copia.runs;
        this.estado.eventos = copia.eventos;
        this.estado.aprobaciones = copia.aprobaciones;
        throw error;
      }
    };
    const resultado = this.cola.then(ejecutar, ejecutar);
    this.cola = resultado.catch(() => undefined);
    return resultado;
  }

  ahora(): string {
    this.reloj += 1;
    return new Date(Date.UTC(2027, 0, 1) + this.reloj * 1000).toISOString();
  }
}

class RepositorioMemoria implements RepositorioTickets {
  constructor(private readonly uow: UnidadTrabajoMemoria) {}

  private get st(): Estado {
    return this.uow.estado;
  }

  async insertarSiNoExiste(r: NuevoRegistro): Promise<boolean> {
    if (this.st.runs.some((x) => x.ticketKey === r.ticketKey)) {
      return false;
    }
    const ahora = this.uow.ahora();
    this.st.runs.push({
      id: r.id,
      ticketKey: r.ticketKey,
      source: r.source,
      module: r.module,
      title: r.title,
      checkId: r.checkId,
      input: r.input,
      expected: r.expected,
      severity: null,
      status: 'NEW',
      prDraft: null,
      createdAt: ahora,
      updatedAt: ahora,
    });
    return true;
  }

  async buscarPorClave(ticketKey: string): Promise<RegistroTicket | undefined> {
    return this.st.runs.find((x) => x.ticketKey === ticketKey);
  }

  async buscarPorId(id: string): Promise<RegistroTicket | undefined> {
    return this.st.runs.find((x) => x.id === id);
  }

  async bloquearPorId(id: string): Promise<RegistroTicket | undefined> {
    return this.buscarPorId(id);
  }

  async eventos(id: string): Promise<EventoEtapa[]> {
    return [...(this.st.eventos.get(id) ?? [])];
  }

  async insertarEvento(id: string, stage: Stage, passed: boolean, evidence: string): Promise<void> {
    const lista = this.st.eventos.get(id) ?? [];
    if (lista.some((e) => e.stage === stage)) {
      throw new Error('uq_tk_stage_event_run_stage');
    }
    lista.push({ stage, passed, evidence, at: this.uow.ahora() });
    this.st.eventos.set(id, lista);
  }

  async actualizarEstado(
    id: string,
    estado: TicketStatus,
    severidad: string | null,
    borrador: string | null,
  ): Promise<void> {
    const run = this.st.runs.find((x) => x.id === id);
    if (run === undefined) {
      return;
    }
    const actualizado: RegistroTicket = {
      ...run,
      status: estado,
      severity: severidad ?? run.severity,
      prDraft: borrador ?? run.prDraft,
      updatedAt: this.uow.ahora(),
    };
    this.st.runs = this.st.runs.map((x) => (x.id === id ? actualizado : x));
  }

  async aprobacion(id: string): Promise<Aprobacion | undefined> {
    return this.st.aprobaciones.get(id);
  }

  async insertarAprobacion(id: string, decision: Decision, actor: string, nota: string | null): Promise<void> {
    if (this.st.aprobaciones.has(id)) {
      throw new Error('tk_approval_pkey');
    }
    this.st.aprobaciones.set(id, { decision, decidedBy: actor, note: nota, decidedAt: this.uow.ahora() });
  }
}
