/**
 * Plugin Fastify del modulo knowledge (IAC, Pilar C). Rutas bajo /api/demo/v1/knowledge (contracts/knowledge-v1.yaml).
 *
 * Registro: `app.register(knowledgePlugin, { pool, resolverPrincipal })`. `resolverPrincipal` lo provee la plataforma
 * (sesion de acceso); sin principal la ruta responde 401. Las pruebas inyectan uno propio.
 *
 * Orden en cada ruta: 1) principal (401), 2) forma del cuerpo (400), 3) ACL del scope (403), 4) reglas de dominio
 * (422/409/429). La ACL se evalua antes de recuperacion y de cache (acl/alcance.ts, memoria/busqueda.ts).
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { SCOPES, esScope, type Principal, type RolMembresia, type Scope } from './acl/alcance.js';
import { obtenerEdicionComun } from './ediciones/edicion.js';
import { LICENCIAS_TEXTO_ABIERTO, ingerirRegistros, type RegistroFuente } from './ingesta/doi.js';
import { detectarPii } from './pii.js';
import { RepositorioKnowledge, type KnowledgeDb, type EstadoAporte } from './repositorio.js';
import { buscarConocimiento, crearCache, type Fragmento } from './memoria/busqueda.js';
import { responderConClaims } from './citas/claims.js';
import { proveedorOffline, type ProveedorIA } from './provider/proveedor.js';
import type { LimitesCuota } from './jobs/cuota.js';
import { registrarOperacion, type OperacionAuditada, type ResultadoAuditado } from './auditoria/registro.js';
import { RepositorioAuditoria } from './auditoria/repositorio-auditoria.js';
import { estimarCostoMicros } from './auditoria/costo.js';

export const BASE_KNOWLEDGE = '/api/demo/v1/knowledge';

export interface OpcionesKnowledge {
  readonly pool: KnowledgeDb;
  /** Principal de la sesion (tenant + miembro). undefined => 401. */
  readonly resolverPrincipal: (request: FastifyRequest) => Principal | undefined;
  readonly proveedor?: ProveedorIA;
  readonly limites?: LimitesCuota;
  readonly timeoutMs?: number;
  readonly cacheMaximo?: number;
  readonly ahora?: () => Date;
}

const LIMITES_POR_DEFECTO: LimitesCuota = { llamadasDia: 200, tokensDia: 500_000 };
const ROLES_LECTURA: readonly RolMembresia[] = ['READER', 'CONTRIBUTOR', 'REVIEWER', 'OWNER'];
const ROLES_APORTE: readonly RolMembresia[] = ['CONTRIBUTOR', 'REVIEWER', 'OWNER'];
const ROLES_REVISION: readonly RolMembresia[] = ['REVIEWER', 'OWNER'];
const ROLES_ADMIN: readonly RolMembresia[] = ['OWNER'];
const VERSIONES_VALIDAS = ['PREPRINT', 'ACCEPTED', 'PUBLISHED'] as const;
const ORIGENES_VALIDOS = ['CROSSREF', 'OPENALEX', 'FIXTURE'] as const;
const RETRACTACIONES_VALIDAS = ['NONE', 'RETRACTED', 'CORRECTION', 'EXPRESSION_OF_CONCERN'] as const;
const DECISIONES_VALIDAS = ['APPROVE', 'REJECT', 'OBJECT'] as const;
const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_REGISTROS = 100;
const MAX_VERSIONES_EDICION = 200;

type Cuerpo = Record<string, unknown>;

function err(codigo: string, mensaje?: string): { codigo: string; mensaje: string } {
  return { codigo, mensaje: mensaje ?? codigo };
}

function cuerpoObjeto(body: unknown): Cuerpo | undefined {
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Cuerpo) : undefined;
}

function texto(v: unknown, max: number, minimo = 1): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (t.length < minimo || t.length > max) return undefined;
  return t;
}

function scopeYId(b: Cuerpo): { scope: Scope; scopeId: string } | undefined {
  const scope = b['scope'];
  const scopeId = texto(b['scopeId'], 64);
  if (typeof scope !== 'string' || !esScope(scope) || scopeId === undefined) return undefined;
  return { scope, scopeId };
}

function diaUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function esRolPermitido(rol: RolMembresia | undefined, permitidos: readonly RolMembresia[]): boolean {
  return rol !== undefined && permitidos.includes(rol);
}

const plugin: FastifyPluginAsync<OpcionesKnowledge> = async (app: FastifyInstance, opts) => {
  const repo = new RepositorioKnowledge(opts.pool);
  const cache = crearCache(opts.cacheMaximo ?? 500);
  const proveedor = opts.proveedor ?? proveedorOffline;
  const limites = opts.limites ?? LIMITES_POR_DEFECTO;
  const timeoutMs = opts.timeoutMs ?? 5_000;
  const ahora = opts.ahora ?? (() => new Date());
  const auditoria = new RepositorioAuditoria(opts.pool);

  /** C06: registra la operacion (actor hasheado, tokens, costo; sin contenido ni PII). Se espera: sin auditoria no hay respuesta. */
  async function auditar(
    p: Principal,
    operation: OperacionAuditada,
    outcome: ResultadoAuditado,
    extra: { scope?: Scope; tokens?: number; subjectMemberId?: string } = {},
  ): Promise<void> {
    const tokens = extra.tokens ?? 0;
    await registrarOperacion(auditoria, {
      tenantId: p.tenantId,
      operation,
      memberId: p.memberId,
      tokens,
      costMicros: estimarCostoMicros(tokens),
      outcome,
      ...(extra.scope !== undefined ? { scope: extra.scope } : {}),
      ...(extra.subjectMemberId !== undefined ? { subjectMemberId: extra.subjectMemberId } : {}),
    });
  }

  /** Devuelve el principal o responde 401 (la ruta debe cortar si el resultado es undefined). */
  function principalDe(request: FastifyRequest, reply: FastifyReply): Principal | undefined {
    const p = opts.resolverPrincipal(request);
    if (!p) {
      void reply.code(401).send(err('NO_AUTENTICADO', 'sesion requerida'));
      return undefined;
    }
    return p;
  }

  /** Rol del miembro en el scope (undefined si no tiene membresia vigente). */
  async function rolEn(tenantId: string, scope: Scope, scopeId: string, memberId: string): Promise<RolMembresia | undefined> {
    const m = await repo.buscarMembresia(tenantId, scope, scopeId, memberId);
    if (!m || m.revocada || m.tenantId !== tenantId) return undefined;
    return m.rol;
  }

  // --- Busqueda y respuestas ---------------------------------------------

  app.post(`${BASE_KNOWLEDGE}/search`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const b = cuerpoObjeto(request.body);
    const sid = b ? scopeYId(b) : undefined;
    const consulta = b ? texto(b['consulta'], 500) : undefined;
    if (!b || !sid || consulta === undefined) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'scope, scopeId y consulta son obligatorios'));
    }
    const res = await buscarConocimiento(
      { acl: repo, recuperacion: repo, cache },
      p,
      sid.scope,
      sid.scopeId,
      consulta,
    );
    if (!res.ok) {
      if (res.motivo === 'SCOPE_INVALIDO') return reply.code(400).send(err('SCOPE_INVALIDO'));
      await auditar(p, 'CONSULTA', 'DENEGADA', { scope: sid.scope, tokens: Math.ceil(consulta.length / 4) });
      return reply.code(403).send(err(res.motivo, 'sin membresia activa en el scope'));
    }
    await auditar(p, 'CONSULTA', 'OK', { scope: sid.scope, tokens: Math.ceil(consulta.length / 4) });
    return reply.code(200).send({
      fragmentos: res.fragmentos.map((f) => ({ ref: f.ref, tituloFuente: f.tituloFuente, doi: f.doi, texto: f.texto })),
      desdeCache: res.desdeCache,
    });
  });

  app.post(`${BASE_KNOWLEDGE}/answers`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const b = cuerpoObjeto(request.body);
    const sid = b ? scopeYId(b) : undefined;
    const consulta = b ? texto(b['consulta'], 500) : undefined;
    if (!b || !sid || consulta === undefined) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'scope, scopeId y consulta son obligatorios'));
    }
    const res = await buscarConocimiento({ acl: repo, recuperacion: repo, cache }, p, sid.scope, sid.scopeId, consulta);
    if (!res.ok) {
      await auditar(p, 'CONSULTA', 'DENEGADA', { scope: sid.scope, tokens: Math.ceil(consulta.length / 4) });
      return reply.code(403).send(err(res.motivo, 'sin membresia activa en el scope'));
    }
    const fragmentos: readonly Fragmento[] = res.fragmentos;
    // Tokens estimados: ~4 caracteres por token. Costo: el proveedor aun no reporta precio (0).
    const tokens = Math.ceil((consulta.length + fragmentos.reduce((s, f) => s + f.texto.length, 0)) / 4);
    if (fragmentos.length > 0) {
      // Cuota antes de llamar al proveedor.
      const cuota = await repo.consumirCuotaDiaria(p.tenantId, diaUtc(ahora()), tokens, limites);
      if (!cuota.ok) {
        await auditar(p, 'CONSULTA', 'DENEGADA', { scope: sid.scope, tokens: 0 });
        return reply.code(429).send(err(cuota.motivo, 'cuota diaria agotada'));
      }
    }
    const resultado = await responderConClaims(proveedor, consulta, fragmentos, timeoutMs);
    await auditar(p, 'CONSULTA', 'OK', { scope: sid.scope, tokens });
    return reply.code(200).send(resultado);
  });

  // --- Fuentes e ediciones comunes ---------------------------------------

  app.post(`${BASE_KNOWLEDGE}/sources`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const b = cuerpoObjeto(request.body);
    const sid = b ? scopeYId(b) : undefined;
    const disciplina = b ? texto(b['disciplina'], 64) : undefined;
    const regs = b?.['registros'];
    if (!b || !sid || disciplina === undefined || !Array.isArray(regs) || regs.length === 0 || regs.length > MAX_REGISTROS) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'scope, scopeId, disciplina y registros (1-100) son obligatorios'));
    }
    const registros: RegistroFuente[] = [];
    for (const r of regs as unknown[]) {
      const o = cuerpoObjeto(r);
      const doiCrudo = o ? texto(o['doiCrudo'], 255) : undefined;
      const titulo = o ? texto(o['titulo'], 300) : undefined;
      const licencia = o ? texto(o['licencia'], 40) : undefined;
      const version = o?.['version'];
      const origen = o?.['origen'];
      const retractacion = o?.['retractacion'];
      if (
        !o || doiCrudo === undefined || titulo === undefined || licencia === undefined ||
        !(VERSIONES_VALIDAS as readonly unknown[]).includes(version) ||
        !(ORIGENES_VALIDOS as readonly unknown[]).includes(origen) ||
        !(RETRACTACIONES_VALIDAS as readonly unknown[]).includes(retractacion)
      ) {
        return reply.code(400).send(err('SOLICITUD_INVALIDA', 'registro de fuente invalido'));
      }
      registros.push({
        doiCrudo,
        titulo,
        licencia,
        version: version as RegistroFuente['version'],
        origen: origen as RegistroFuente['origen'],
        retractacion: retractacion as RegistroFuente['retractacion'],
      });
    }
    const rol = await rolEn(p.tenantId, sid.scope, sid.scopeId, p.memberId);
    if (!esRolPermitido(rol, ROLES_ADMIN)) {
      await auditar(p, 'FUENTE_REGISTRAR', 'DENEGADA', { scope: sid.scope });
      return reply.code(403).send(err('SIN_MEMBRESIA', 'requiere OWNER del scope'));
    }
    const ingesta = ingerirRegistros(registros);
    if (!ingesta.ok) {
      await auditar(p, 'FUENTE_REGISTRAR', 'ERROR', { scope: sid.scope });
      return reply.code(422).send(err(ingesta.motivo, ingesta.doi ? `doi ${ingesta.doi}` : undefined));
    }
    const nuevas = await repo.insertarFuentes(p.tenantId, disciplina, ingesta.versiones, registros, () => randomUUID());
    await auditar(p, 'FUENTE_REGISTRAR', 'OK', { scope: sid.scope });
    return reply.code(201).send({ versionesNuevas: nuevas, descartados: ingesta.descartados });
  });

  app.post(`${BASE_KNOWLEDGE}/editions`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const b = cuerpoObjeto(request.body);
    const sid = b ? scopeYId(b) : undefined;
    const disciplina = b ? texto(b['disciplina'], 64) : undefined;
    const versiones = b?.['versiones'];
    if (
      !b || !sid || disciplina === undefined || !Array.isArray(versiones) || versiones.length === 0 ||
      versiones.length > MAX_VERSIONES_EDICION || !versiones.every((v) => typeof v === 'string' && v.length > 0 && v.length <= 200)
    ) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'scope, scopeId, disciplina y versiones (1-200) son obligatorios'));
    }
    const rol = await rolEn(p.tenantId, sid.scope, sid.scopeId, p.memberId);
    if (!esRolPermitido(rol, ROLES_LECTURA)) {
      await auditar(p, 'EDICION_REGISTRAR', 'DENEGADA', { scope: sid.scope });
      return reply.code(403).send(err('SIN_MEMBRESIA'));
    }
    const { edicion, creada } = await obtenerEdicionComun(repo, {
      id: randomUUID(),
      tenantId: p.tenantId,
      scope: sid.scope,
      scopeId: sid.scopeId,
      disciplina,
      versiones: versiones as string[],
    });
    await auditar(p, 'EDICION_REGISTRAR', 'OK', { scope: sid.scope });
    return reply.code(creada ? 201 : 200).send({
      id: edicion.id,
      claveEdicion: edicion.claveEdicion,
      generacion: edicion.generacion,
      creada,
    });
  });

  // --- Aportes, revision y retractacion ----------------------------------

  app.post(`${BASE_KNOWLEDGE}/contributions`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const b = cuerpoObjeto(request.body);
    const sid = b ? scopeYId(b) : undefined;
    const cuerpo = b ? texto(b['body'], 4000) : undefined;
    const licencia = b ? texto(b['license'], 40) : undefined;
    if (!b || !sid || cuerpo === undefined || licencia === undefined) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'scope, scopeId, body y license son obligatorios'));
    }
    const rol = await rolEn(p.tenantId, sid.scope, sid.scopeId, p.memberId);
    if (!esRolPermitido(rol, ROLES_APORTE)) {
      await auditar(p, 'APORTE_CREAR', 'DENEGADA', { scope: sid.scope });
      return reply.code(403).send(err('SIN_MEMBRESIA', 'requiere CONTRIBUTOR'));
    }
    if (!(LICENCIAS_TEXTO_ABIERTO as readonly string[]).includes(licencia)) {
      await auditar(p, 'APORTE_CREAR', 'DENEGADA', { scope: sid.scope });
      return reply.code(422).send(err('LICENCIA_NO_PERMITIDA', 'licencia abierta obligatoria'));
    }
    const pii = detectarPii(cuerpo);
    if (pii !== null) {
      await auditar(p, 'APORTE_CREAR', 'DENEGADA', { scope: sid.scope });
      return reply.code(422).send(err('PII_BLOQUEADA', `se detecto ${pii}`));
    }
    const aporte = await repo.insertarAporte({
      id: randomUUID(),
      tenantId: p.tenantId,
      scope: sid.scope,
      scopeId: sid.scopeId,
      authorId: p.memberId,
      body: cuerpo,
      license: licencia,
    });
    await auditar(p, 'APORTE_CREAR', 'OK', { scope: sid.scope });
    return reply.code(201).send({ id: aporte.id, status: aporte.status, revision: aporte.revision });
  });

  app.post(`${BASE_KNOWLEDGE}/contributions/:id/reviews`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const { id } = request.params as { id: string };
    if (!PATRON_UUID.test(id)) return reply.code(404).send(err('NO_ENCONTRADO'));
    const b = cuerpoObjeto(request.body);
    const decision = b?.['decision'];
    const revision = b?.['expectedRevision'];
    if (
      !(DECISIONES_VALIDAS as readonly unknown[]).includes(decision) ||
      typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0
    ) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'decision y expectedRevision son obligatorios'));
    }
    const aporte = await repo.obtenerAporte(p.tenantId, id);
    if (!aporte) return reply.code(404).send(err('NO_ENCONTRADO'));
    const rol = await rolEn(p.tenantId, aporte.scope, aporte.scopeId, p.memberId);
    if (!esRolPermitido(rol, ROLES_REVISION)) {
      await auditar(p, 'APORTE_REVISAR', 'DENEGADA', { scope: aporte.scope });
      return reply.code(403).send(err('SIN_MEMBRESIA', 'requiere REVIEWER'));
    }
    if (aporte.authorId === p.memberId) {
      await auditar(p, 'APORTE_REVISAR', 'DENEGADA', { scope: aporte.scope });
      return reply.code(422).send(err('REVISOR_ES_AUTOR', 'el revisor debe ser distinto del autor'));
    }
    const r = await repo.revisar(p.tenantId, id, p.memberId, decision as 'APPROVE' | 'REJECT' | 'OBJECT', revision);
    if (!r) {
      await auditar(p, 'APORTE_REVISAR', 'DENEGADA', { scope: aporte.scope });
      return reply.code(409).send(err('CONFLICTO_REVISION', 'revision o estado no coincide, o ya reviso'));
    }
    if (r.estado === 'APPROVED') {
      // Un aporte aprobado entra a recuperacion: sube el epoch para no servir cache previa del scope.
      await repo.incrementarEpoch(p.tenantId);
    }
    await auditar(p, 'APORTE_REVISAR', 'OK', { scope: aporte.scope });
    return reply.code(200).send({ estado: r.estado as EstadoAporte, revision: r.revision });
  });

  app.post(`${BASE_KNOWLEDGE}/contributions/:id/retraction`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const { id } = request.params as { id: string };
    if (!PATRON_UUID.test(id)) return reply.code(404).send(err('NO_ENCONTRADO'));
    const aporte = await repo.obtenerAporte(p.tenantId, id);
    if (!aporte) return reply.code(404).send(err('NO_ENCONTRADO'));
    const rol = await rolEn(p.tenantId, aporte.scope, aporte.scopeId, p.memberId);
    if (aporte.authorId !== p.memberId && !esRolPermitido(rol, ROLES_ADMIN)) {
      await auditar(p, 'APORTE_RETRACTAR', 'DENEGADA', { scope: aporte.scope });
      return reply.code(403).send(err('SIN_MEMBRESIA', 'solo el autor u OWNER retracta'));
    }
    const r = await repo.retractar(p.tenantId, id);
    if (!r) {
      await auditar(p, 'APORTE_RETRACTAR', 'DENEGADA', { scope: aporte.scope });
      return reply.code(409).send(err('CONFLICTO_REVISION', 'el aporte ya no es retractable'));
    }
    await auditar(p, 'APORTE_RETRACTAR', 'OK', { scope: aporte.scope });
    return reply.code(200).send({ estado: 'RETRACTED', revision: r.revision, epoch: r.epoch });
  });

  // --- Membresias ---------------------------------------------------------

  app.post(`${BASE_KNOWLEDGE}/memberships/revoke`, async (request, reply) => {
    const p = principalDe(request, reply);
    if (!p) return reply;
    const b = cuerpoObjeto(request.body);
    const sid = b ? scopeYId(b) : undefined;
    const memberId = b ? texto(b['memberId'], 64) : undefined;
    if (!b || !sid || memberId === undefined) {
      return reply.code(400).send(err('SOLICITUD_INVALIDA', 'scope, scopeId y memberId son obligatorios'));
    }
    const rol = await rolEn(p.tenantId, sid.scope, sid.scopeId, p.memberId);
    if (!esRolPermitido(rol, ROLES_ADMIN)) {
      await auditar(p, 'MEMBRESIA_REVOCAR', 'DENEGADA', { scope: sid.scope, subjectMemberId: memberId });
      return reply.code(403).send(err('SIN_MEMBRESIA', 'requiere OWNER del scope'));
    }
    const epoch = await repo.revocarMembresia(p.tenantId, sid.scope, sid.scopeId, memberId);
    await auditar(p, 'MEMBRESIA_REVOCAR', 'OK', { scope: sid.scope, subjectMemberId: memberId });
    return reply.code(200).send({ epoch });
  });
};

export default plugin;
export { SCOPES };
