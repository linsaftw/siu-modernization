/**
 * Persistencia del pipeline de tickets. Dos piezas:
 *  - RepositorioTickets: puerto que usa el servicio (lo implementa PostgreSQL o una memoria en tests).
 *  - repositorioPg: adaptador sobre las tablas tk_ticket_run, tk_stage_event y tk_approval
 *    (migracion Java V1100__tickets_pipeline.sql, esquema compartido con el oraculo).
 *
 * Las consultas se arman con arreglos unidos por espacio para no depender de espacios finales
 * de text blocks (leccion 8c6d548 / 936675e del repo).
 */
import type {
  Aprobacion, Decision, EventoEtapa, RegistroTicket, Stage, TicketSource, TicketStatus,
} from './dominio.js';

export interface NuevoRegistro {
  readonly id: string;
  readonly ticketKey: string;
  readonly source: TicketSource;
  readonly module: string;
  readonly title: string;
  readonly checkId: string;
  readonly input: string;
  readonly expected: string;
}

export interface RepositorioTickets {
  /** Inserta si no existe la clave. Devuelve true si insertó. */
  insertarSiNoExiste(registro: NuevoRegistro): Promise<boolean>;
  buscarPorClave(ticketKey: string): Promise<RegistroTicket | undefined>;
  buscarPorId(id: string): Promise<RegistroTicket | undefined>;
  /** Igual que buscarPorId pero bloqueando la fila (SELECT ... FOR UPDATE). */
  bloquearPorId(id: string): Promise<RegistroTicket | undefined>;
  eventos(id: string): Promise<EventoEtapa[]>;
  insertarEvento(id: string, stage: Stage, passed: boolean, evidence: string): Promise<void>;
  /** Actualiza estado; severity y prDraft null conservan el valor previo (coalesce). */
  actualizarEstado(
    id: string,
    estado: TicketStatus,
    severidad: string | null,
    borrador: string | null,
  ): Promise<void>;
  aprobacion(id: string): Promise<Aprobacion | undefined>;
  insertarAprobacion(id: string, decision: Decision, actor: string, nota: string | null): Promise<void>;
}

/** Unidad de trabajo: ejecuta fn dentro de una transaccion (COMMIT o ROLLBACK). */
export interface UnidadTrabajoTickets {
  transaccion<T>(fn: (repo: RepositorioTickets) => Promise<T>): Promise<T>;
}

// ---------- adaptador PostgreSQL ----------

export interface ResultadoSql {
  readonly rows: readonly Record<string, unknown>[];
  readonly rowCount: number | null;
}

/** Subconjunto de pg que necesita el adaptador. pg.PoolClient lo cumple en el punto de composicion. */
export interface ClienteSql {
  query(texto: string, valores?: readonly unknown[]): Promise<ResultadoSql>;
  release(destruir?: Error | boolean): void;
}

export interface PoolSql {
  connect(): Promise<ClienteSql>;
}

function sql(lineas: readonly string[]): string {
  return lineas.join(' ');
}

const SELECT_RUN = sql([
  'select id, ticket_key, source, module, title, check_id, input_value, expected_value,',
  'severity, status, pr_draft, created_at, updated_at',
  'from tk_ticket_run',
]);

function fechaIso(valor: unknown): string {
  return valor instanceof Date ? valor.toISOString() : String(valor);
}

function texto(valor: unknown): string {
  return String(valor);
}

function textoONulo(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : String(valor);
}

function mapearRegistro(fila: Record<string, unknown>): RegistroTicket {
  return {
    id: texto(fila['id']),
    ticketKey: texto(fila['ticket_key']),
    source: texto(fila['source']) as TicketSource,
    module: texto(fila['module']),
    title: texto(fila['title']),
    checkId: texto(fila['check_id']),
    input: texto(fila['input_value']),
    expected: texto(fila['expected_value']),
    severity: textoONulo(fila['severity']),
    status: texto(fila['status']) as TicketStatus,
    prDraft: textoONulo(fila['pr_draft']),
    createdAt: fechaIso(fila['created_at']),
    updatedAt: fechaIso(fila['updated_at']),
  };
}

export class RepositorioTicketsPg implements RepositorioTickets {
  constructor(private readonly cliente: ClienteSql) {}

  private async unoOpcional(consulta: string, valores: readonly unknown[]): Promise<RegistroTicket | undefined> {
    const res = await this.cliente.query(consulta, valores);
    const fila = res.rows[0];
    return fila === undefined ? undefined : mapearRegistro(fila);
  }

  async insertarSiNoExiste(r: NuevoRegistro): Promise<boolean> {
    const res = await this.cliente.query(
      sql([
        'insert into tk_ticket_run (id, ticket_key, source, module, title, check_id, input_value, expected_value, status)',
        'values ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        'on conflict (ticket_key) do nothing',
      ]),
      [r.id, r.ticketKey, r.source, r.module, r.title, r.checkId, r.input, r.expected, 'NEW'],
    );
    return res.rowCount === 1;
  }

  buscarPorClave(ticketKey: string): Promise<RegistroTicket | undefined> {
    return this.unoOpcional(`${SELECT_RUN} where ticket_key = $1`, [ticketKey]);
  }

  buscarPorId(id: string): Promise<RegistroTicket | undefined> {
    return this.unoOpcional(`${SELECT_RUN} where id = $1`, [id]);
  }

  bloquearPorId(id: string): Promise<RegistroTicket | undefined> {
    return this.unoOpcional(`${SELECT_RUN} where id = $1 for update`, [id]);
  }

  async eventos(id: string): Promise<EventoEtapa[]> {
    const res = await this.cliente.query(
      sql([
        'select stage, passed, evidence, created_at from tk_stage_event',
        'where run_id = $1 order by id',
      ]),
      [id],
    );
    return res.rows.map((fila) => ({
      stage: texto(fila['stage']) as Stage,
      passed: fila['passed'] === true,
      evidence: texto(fila['evidence']),
      at: fechaIso(fila['created_at']),
    }));
  }

  async insertarEvento(id: string, stage: Stage, passed: boolean, evidence: string): Promise<void> {
    await this.cliente.query(
      'insert into tk_stage_event (run_id, stage, passed, evidence) values ($1, $2, $3, $4)',
      [id, stage, passed, evidence],
    );
  }

  async actualizarEstado(
    id: string,
    estado: TicketStatus,
    severidad: string | null,
    borrador: string | null,
  ): Promise<void> {
    await this.cliente.query(
      sql([
        'update tk_ticket_run',
        'set status = $1,',
        'severity = coalesce($2, severity),',
        'pr_draft = coalesce($3, pr_draft),',
        'version = version + 1,',
        'updated_at = now()',
        'where id = $4',
      ]),
      [estado, severidad, borrador, id],
    );
  }

  async aprobacion(id: string): Promise<Aprobacion | undefined> {
    const res = await this.cliente.query(
      'select decision, decided_by, note, decided_at from tk_approval where run_id = $1',
      [id],
    );
    const fila = res.rows[0];
    if (fila === undefined) {
      return undefined;
    }
    return {
      decision: texto(fila['decision']) as Decision,
      decidedBy: texto(fila['decided_by']),
      note: textoONulo(fila['note']),
      decidedAt: fechaIso(fila['decided_at']),
    };
  }

  async insertarAprobacion(id: string, decision: Decision, actor: string, nota: string | null): Promise<void> {
    await this.cliente.query(
      'insert into tk_approval (run_id, decision, decided_by, note) values ($1, $2, $3, $4)',
      [id, decision, actor, nota],
    );
  }
}

/** Unidad de trabajo sobre un pool pg: BEGIN, fn, COMMIT; ROLLBACK ante error. */
export class UnidadTrabajoTicketsPg implements UnidadTrabajoTickets {
  constructor(private readonly pool: PoolSql) {}

  async transaccion<T>(fn: (repo: RepositorioTickets) => Promise<T>): Promise<T> {
    const cliente = await this.pool.connect();
    let liberarCon: Error | boolean | undefined;
    try {
      await cliente.query('BEGIN');
      try {
        const resultado = await fn(new RepositorioTicketsPg(cliente));
        await cliente.query('COMMIT');
        return resultado;
      } catch (error) {
        try {
          await cliente.query('ROLLBACK');
        } catch (errorRollback) {
          liberarCon = errorRollback instanceof Error ? errorRollback : new Error('rollback fallido');
        }
        throw error;
      }
    } finally {
      cliente.release(liberarCon);
    }
  }
}
