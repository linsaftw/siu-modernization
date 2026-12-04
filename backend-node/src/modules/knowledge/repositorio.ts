/**
 * Repositorio PostgreSQL de las tablas kn_* (V1300__knowledge_esquema.sql).
 * Implementa los puertos de dominio: AlmacenAcl (membresias y epoch), AlmacenRecuperacion (aportes
 * aprobados del scope), AlmacenEdiciones (edicion comun con unique) y cuotas diarias (kn_usage).
 * Las consultas son arreglos unidos con espacio: evita perder espacios finales en text blocks.
 */
import { createHash } from 'node:crypto';
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';
import { revocarMembresia, type AlmacenAcl, type Membresia, type RolMembresia, type Scope } from './acl/alcance.js';
import type { AlmacenEdiciones, Edicion } from './ediciones/edicion.js';
import type { RegistroFuente, VersionCanonica } from './ingesta/doi.js';
import type { AlmacenRecuperacion, Fragmento } from './memoria/busqueda.js';
import { consumirCuota, type DecisionCuota, type LimitesCuota, type Uso } from './jobs/cuota.js';

export type Fila = Record<string, unknown>;

/** Pool con consulta directa. pg.Pool cumple esta forma; las pruebas usan un pool falso. */
export interface KnowledgeDb extends ConnectablePool {
  query(text: string, values?: readonly unknown[]): Promise<{ readonly rows: Fila[] }>;
}

export type EstadoAporte = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'OBJECTED' | 'RETRACTED';

export interface Aporte {
  readonly id: string;
  readonly tenantId: string;
  readonly scope: Scope;
  readonly scopeId: string;
  readonly authorId: string;
  readonly body: string;
  readonly license: string;
  readonly status: EstadoAporte;
  readonly revision: number;
}

const filas = (r: unknown): Fila[] => (r as { rows?: Fila[] } | undefined)?.rows ?? [];

function unir(...partes: string[]): string {
  return partes.join(' ');
}

const SQL_MEMBRESIA = unir(
  'SELECT tenant_id, scope, scope_id, member_id, role, revoked_at FROM kn_membership',
  'WHERE tenant_id = $1 AND scope = $2 AND scope_id = $3 AND member_id = $4',
);

const SQL_EPOCH = unir('SELECT epoch FROM kn_acl_epoch WHERE tenant_id = $1');

const SQL_INCREMENTAR_EPOCH = unir(
  'INSERT INTO kn_acl_epoch (tenant_id, epoch) VALUES ($1, 1)',
  'ON CONFLICT (tenant_id) DO UPDATE SET epoch = kn_acl_epoch.epoch + 1 RETURNING epoch',
);

const SQL_REVOCAR_MEMBRESIA = unir(
  'UPDATE kn_membership SET revoked_at = now()',
  'WHERE tenant_id = $1 AND scope = $2 AND scope_id = $3 AND member_id = $4 AND revoked_at IS NULL',
);

const SQL_APORTES_APROBADOS = unir(
  'SELECT id, body, scope, scope_id FROM kn_contribution',
  "WHERE tenant_id = $1 AND scope = $2 AND scope_id = $3 AND status = 'APPROVED'",
  'ORDER BY created_at DESC LIMIT 200',
);

const SQL_INSERTAR_APORTE = unir(
  'INSERT INTO kn_contribution (id, tenant_id, scope, scope_id, author_id, body, license, status, revision)',
  "VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING_REVIEW', 0)",
  'RETURNING id, tenant_id, scope, scope_id, author_id, body, license, status, revision',
);

const SQL_APORTE_POR_ID = unir(
  'SELECT id, tenant_id, scope, scope_id, author_id, body, license, status, revision FROM kn_contribution',
  'WHERE tenant_id = $1 AND id = $2',
);

const SQL_APORTE_BLOQUEADO = unir(
  'SELECT id, tenant_id, scope, scope_id, author_id, body, license, status, revision FROM kn_contribution',
  'WHERE tenant_id = $1 AND id = $2 FOR UPDATE',
);

const SQL_INSERTAR_REVISION = unir(
  'INSERT INTO kn_review (contribution_id, reviewer_id, decision) VALUES ($1, $2, $3)',
  'ON CONFLICT (contribution_id, reviewer_id) DO NOTHING RETURNING contribution_id',
);

const SQL_ACTUALIZAR_ESTADO = unir(
  'UPDATE kn_contribution SET status = $3, revision = revision + 1',
  'WHERE tenant_id = $1 AND id = $2 AND revision = $4 RETURNING revision',
);

const SQL_RETRACTAR = unir(
  'UPDATE kn_contribution SET status = $3, revision = revision + 1',
  "WHERE tenant_id = $1 AND id = $2 AND status IN ('PENDING_REVIEW', 'APPROVED') RETURNING revision",
);

const SQL_INSERTAR_EDICION = unir(
  'INSERT INTO kn_edition (id, tenant_id, scope, scope_id, discipline, edition_key, input_hash, generation)',
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
  'ON CONFLICT (tenant_id, scope, scope_id, edition_key) DO NOTHING RETURNING id',
);

const SQL_EDICION_EXISTENTE = unir(
  'SELECT id, discipline, edition_key, input_hash, generation FROM kn_edition',
  'WHERE tenant_id = $1 AND scope = $2 AND scope_id = $3 AND edition_key = $4',
);

const SQL_FUENTE_UPSERT = unir(
  'INSERT INTO kn_source (id, tenant_id, canonical_doi, discipline) VALUES ($1, $2, $3, $4)',
  'ON CONFLICT (tenant_id, canonical_doi) DO UPDATE SET discipline = EXCLUDED.discipline RETURNING id',
);

const SQL_VERSION_INSERTAR = unir(
  'INSERT INTO kn_source_version (id, tenant_id, source_id, version_label, title, origin, license,',
  'text_allowed, retraction_status, metadata_hash)',
  'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
  'ON CONFLICT (tenant_id, source_id, version_label) DO NOTHING RETURNING id',
);

const SQL_USO_CREAR = unir(
  'INSERT INTO kn_usage (tenant_id, day, calls, tokens) VALUES ($1, $2, 0, 0)',
  'ON CONFLICT (tenant_id, day) DO NOTHING',
);

const SQL_USO_BLOQUEADO = unir(
  'SELECT calls, tokens FROM kn_usage WHERE tenant_id = $1 AND day = $2 FOR UPDATE',
);

const SQL_USO_ACTUALIZAR = unir(
  'UPDATE kn_usage SET calls = $3, tokens = $4 WHERE tenant_id = $1 AND day = $2',
);

function aporteDesde(f: Fila): Aporte {
  return {
    id: String(f['id']),
    tenantId: String(f['tenant_id']),
    scope: f['scope'] as Scope,
    scopeId: String(f['scope_id']),
    authorId: String(f['author_id']),
    body: String(f['body'] ?? ''),
    license: String(f['license'] ?? ''),
    status: f['status'] as EstadoAporte,
    revision: Number(f['revision']),
  };
}

const TERMINOS_MINIMOS = 4;

/** Terminos de la consulta para filtrar aportes en memoria (mismo criterio que el proveedor offline). */
export function terminosDe(consulta: string): string[] {
  return consulta
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= TERMINOS_MINIMOS);
}

export class RepositorioKnowledge implements AlmacenAcl, AlmacenRecuperacion, AlmacenEdiciones {
  constructor(private readonly db: KnowledgeDb) {}

  // --- AlmacenAcl ---------------------------------------------------------

  async buscarMembresia(tenantId: string, scope: Scope, scopeId: string, memberId: string): Promise<Membresia | undefined> {
    const f = filas(await this.db.query(SQL_MEMBRESIA, [tenantId, scope, scopeId, memberId]))[0];
    if (!f) return undefined;
    return {
      tenantId: String(f['tenant_id']),
      scope: f['scope'] as Scope,
      scopeId: String(f['scope_id']),
      memberId: String(f['member_id']),
      rol: f['role'] as RolMembresia,
      revocada: f['revoked_at'] !== null && f['revoked_at'] !== undefined,
    };
  }

  async epoch(tenantId: string): Promise<number> {
    const f = filas(await this.db.query(SQL_EPOCH, [tenantId]))[0];
    return f ? Number(f['epoch']) : 0;
  }

  async incrementarEpoch(tenantId: string): Promise<number> {
    const f = filas(await this.db.query(SQL_INCREMENTAR_EPOCH, [tenantId]))[0];
    return Number(f?.['epoch'] ?? 0);
  }

  /** Revoca la membresia y sube el epoch del tenant (invalida cache anterior). */
  async revocarMembresia(tenantId: string, scope: Scope, scopeId: string, memberId: string): Promise<number> {
    return revocarMembresia(
      this,
      async (t, s, sid, m) => {
        await this.db.query(SQL_REVOCAR_MEMBRESIA, [t, s, sid, m]);
      },
      tenantId,
      scope,
      scopeId,
      memberId,
    );
  }

  // --- AlmacenRecuperacion ------------------------------------------------

  /**
   * Recuperacion: solo aportes APPROVED del mismo scope/scopeId, filtrados por termino.
   * Las fuentes externas solo aportan metadata (texto vacio salvo licencia abierta; V1300 no guarda chunks).
   */
  async buscarFragmentos(tenantId: string, scope: Scope, scopeId: string, consulta: string): Promise<readonly Fragmento[]> {
    const terminos = terminosDe(consulta);
    const rows = filas(await this.db.query(SQL_APORTES_APROBADOS, [tenantId, scope, scopeId]));
    const out: Fragmento[] = [];
    for (const f of rows) {
      const texto = String(f['body'] ?? '');
      const bajo = texto.toLowerCase();
      if (terminos.length > 0 && !terminos.some((t) => bajo.includes(t))) continue;
      out.push({
        ref: `aporte:${String(f['id'])}`,
        sourceVersionId: '',
        doi: '',
        tituloFuente: 'Aporte revisado',
        texto,
        retractada: false,
        scope: f['scope'] as Scope,
        scopeId: String(f['scope_id']),
      });
    }
    return out;
  }

  // --- AlmacenEdiciones ---------------------------------------------------

  async insertarSiNoExiste(edicion: Edicion): Promise<{ readonly edicion: Edicion; readonly creada: boolean }> {
    const ins = filas(
      await this.db.query(SQL_INSERTAR_EDICION, [
        edicion.id,
        edicion.tenantId,
        edicion.scope,
        edicion.scopeId,
        edicion.disciplina,
        edicion.claveEdicion,
        edicion.hashEntrada,
        edicion.generacion,
      ]),
    );
    if (ins.length === 1) return { edicion, creada: true };
    const f = filas(
      await this.db.query(SQL_EDICION_EXISTENTE, [edicion.tenantId, edicion.scope, edicion.scopeId, edicion.claveEdicion]),
    )[0];
    if (!f) throw new Error('edicion inconsistente: conflicto sin fila existente');
    return {
      edicion: {
        ...edicion,
        id: String(f['id']),
        disciplina: String(f['discipline']),
        hashEntrada: String(f['input_hash']),
        generacion: Number(f['generation']),
      },
      creada: false,
    };
  }

  // --- Fuentes ------------------------------------------------------------

  /** Persiste versiones canonicas de una ingesta en una transaccion. Devuelve cuantas filas nuevas entraron. */
  async insertarFuentes(
    tenantId: string,
    disciplina: string,
    versiones: readonly VersionCanonica[],
    registros: readonly RegistroFuente[],
    nuevoId: () => string,
  ): Promise<number> {
    return withTransaction(this.db, async (tx: TxClient) => {
      let nuevas = 0;
      const porDoi = new Map<string, string>();
      for (const v of versiones) {
        let sourceId = porDoi.get(v.doi);
        if (!sourceId) {
          const f = filas(await tx.query(SQL_FUENTE_UPSERT, [nuevoId(), tenantId, v.doi, disciplina]))[0];
          sourceId = String(f?.['id']);
          porDoi.set(v.doi, sourceId);
        }
        const hash = createHash('sha256').update(JSON.stringify({ ...v, registros: registros.length }), 'utf8').digest('hex');
        const ins = filas(
          await tx.query(SQL_VERSION_INSERTAR, [
            nuevoId(),
            tenantId,
            sourceId,
            v.version,
            v.titulo,
            v.origen,
            v.licencia,
            v.textoPermitido,
            v.retractacion,
            hash,
          ]),
        );
        if (ins.length === 1) nuevas += 1;
      }
      return nuevas;
    });
  }

  // --- Aportes ------------------------------------------------------------

  async insertarAporte(aporte: Omit<Aporte, 'status' | 'revision'>): Promise<Aporte> {
    const f = filas(
      await this.db.query(SQL_INSERTAR_APORTE, [
        aporte.id,
        aporte.tenantId,
        aporte.scope,
        aporte.scopeId,
        aporte.authorId,
        aporte.body,
        aporte.license,
      ]),
    )[0];
    if (!f) throw new Error('insercion de aporte sin fila devuelta');
    return aporteDesde(f);
  }

  async obtenerAporte(tenantId: string, id: string): Promise<Aporte | undefined> {
    const f = filas(await this.db.query(SQL_APORTE_POR_ID, [tenantId, id]))[0];
    return f ? aporteDesde(f) : undefined;
  }

  /**
   * Revision independiente en transaccion: bloquea la fila, exige revision esperada y estado PENDING_REVIEW,
   * registra la decision (un revisor una sola vez) y avanza el estado. Devuelve undefined si hay conflicto.
   */
  async revisar(
    tenantId: string,
    id: string,
    revisor: string,
    decision: 'APPROVE' | 'REJECT' | 'OBJECT',
    revisionEsperada: number,
  ): Promise<{ readonly estado: EstadoAporte; readonly revision: number } | undefined> {
    const nuevoEstado: EstadoAporte = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'OBJECTED';
    return withTransaction(this.db, async (tx: TxClient) => {
      const actual = filas(await tx.query(SQL_APORTE_BLOQUEADO, [tenantId, id]))[0];
      if (!actual) return undefined;
      const aporte = aporteDesde(actual);
      if (aporte.status !== 'PENDING_REVIEW' || aporte.revision !== revisionEsperada) return undefined;
      const reg = filas(await tx.query(SQL_INSERTAR_REVISION, [id, revisor, decision]));
      if (reg.length !== 1) return undefined;
      const act = filas(await tx.query(SQL_ACTUALIZAR_ESTADO, [tenantId, id, nuevoEstado, revisionEsperada]))[0];
      if (!act) return undefined;
      return { estado: nuevoEstado, revision: Number(act['revision']) };
    });
  }

  /** Retracta el aporte y sube el epoch (las entradas de cache con el epoch anterior dejan de coincidir). */
  async retractar(tenantId: string, id: string): Promise<{ readonly revision: number; readonly epoch: number } | undefined> {
    return withTransaction(this.db, async (tx: TxClient) => {
      const f = filas(await tx.query(SQL_RETRACTAR, [tenantId, id, 'RETRACTED']))[0];
      if (!f) return undefined;
      const e = filas(await tx.query(SQL_INCREMENTAR_EPOCH, [tenantId]))[0];
      return { revision: Number(f['revision']), epoch: Number(e?.['epoch'] ?? 0) };
    });
  }

  // --- Cuotas -------------------------------------------------------------

  /** Consume una llamada y sus tokens del dia UTC si entran en el limite (bloqueo de fila). */
  async consumirCuotaDiaria(tenantId: string, dia: string, tokens: number, limites: LimitesCuota): Promise<DecisionCuota> {
    return withTransaction(this.db, async (tx: TxClient) => {
      await tx.query(SQL_USO_CREAR, [tenantId, dia]);
      const f = filas(await tx.query(SQL_USO_BLOQUEADO, [tenantId, dia]))[0];
      const uso: Uso = { llamadas: Number(f?.['calls'] ?? 0), tokens: Number(f?.['tokens'] ?? 0) };
      const decision = consumirCuota(uso, limites, tokens);
      if (decision.ok) await tx.query(SQL_USO_ACTUALIZAR, [tenantId, dia, uso.llamadas, uso.tokens]);
      return decision;
    });
  }
}
