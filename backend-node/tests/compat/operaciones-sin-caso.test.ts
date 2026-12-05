import { describe, expect, it } from 'vitest';
import { HANDLERS_V2, type ContextoV2, type SolicitudV2 } from '../../src/modules/compat/handlers/v2/index.js';
import type { PropuestasStore } from '../../src/modules/compat/store/propuestasStore.js';
import type { TxClient } from '../../src/platform/db/pool.js';

/**
 * Test dedicado para las 27 operaciones v2 de cobertura-operaciones.md marcadas "SIN CASO".
 * Cada operacion se invoca por su handler real con parametros sinteticos. Regla:
 * - gap: 501 COMPAT_NO_IMPLEMENTADO, nunca 2xx.
 * - real/parcial: responde un estado HTTP valido y, si es 200, cuerpo definido.
 */

const ESTADOS_VALIDOS = new Set([200, 201, 204, 400, 403, 404, 405, 409, 412, 422, 500, 501]);

const SIN_CASO: ReadonlyArray<readonly [string, string]> = [
  ['POST', '/guarani/rest/v2/reaperturas-convocatorias'],
  ['GET', '/guarani/rest/v2/convocatorias'],
  ['GET', '/guarani/rest/v2/inscripciones'],
  ['GET', '/guarani/rest/v2/inscripciones-mesas'],
  ['GET', '/guarani/rest/v2/preinscriptos'],
  ['GET', '/guarani/rest/v2/personas'],
  ['GET', '/guarani/rest/v2/personas/{persona}/agenda'],
  ['GET', '/guarani/rest/v2/personas/{persona}/datosanalitico'],
  ['GET', '/guarani/rest/v2/personas/{persona}/datospersonales'],
  ['GET', '/guarani/rest/v2/docentes'],
  ['GET', '/guarani/rest/v2/docentes/{id_docente}/comisiones'],
  ['GET', '/guarani/rest/v2/docentes/{id_docente}/mesas'],
  ['GET', '/guarani/rest/v2/alumnos'],
  ['PUT', '/guarani/rest/v2/cursos/{id_curso}'],
  ['DELETE', '/guarani/rest/v2/cursos/{id_curso}'],
  ['GET', '/guarani/rest/v2/cursos/{id_curso}/alumnos'],
  ['PUT', '/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}'],
  ['DELETE', '/guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}'],
  ['GET', '/guarani/rest/v2/comisiones'],
  ['GET', '/guarani/rest/v2/comisiones/{id_comision}'],
  ['GET', '/guarani/rest/v2/comisiones/{id_comision}/docentes'],
  ['GET', '/guarani/rest/v2/oferta-cursos'],
  ['PUT', '/guarani/rest/v2/convocatorias/{id_convocatoria}'],
  ['GET', '/guarani/rest/v2/convocatorias/{id_convocatoria}/definicion'],
  ['GET', '/guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes'],
  ['GET', '/guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda'],
  ['GET', '/guarani/rest/v2/inscripciones/{id_inscripcion}'],
];

const PARAMS: Readonly<Record<string, string>> = {
  persona: '1',
  id_docente: '1',
  id_curso: '1',
  id_comision: '1',
  id_convocatoria: '1',
  id_preinscripcion: '1',
  id_inscripcion: '1',
};

/** Tx sin base: consultas vacias. Valida forma y estado, no datos (eso lo cubren los *.db.test.ts). */
const TX = { query: async () => ({ rows: [], rowCount: 0 }) } as unknown as TxClient;
const STORE: PropuestasStore = {
  async listar() {
    return [];
  },
  async obtener() {
    return undefined;
  },
  async sembrar() {
    return false;
  },
};

function ctx(): ContextoV2 {
  return { tenantId: 'demo', tx: TX, propuestas: STORE };
}

function sol(ruta: string, body: unknown = null): SolicitudV2 {
  const params = Object.fromEntries(
    [...ruta.matchAll(/\{([^}]+)\}/g)].map((m) => [m[1]!, PARAMS[m[1]!] ?? '1']),
  );
  return { ruta, params, query: {}, body };
}

function handler(metodo: string, ruta: string) {
  const h = HANDLERS_V2.find((x) => x.op.metodo === metodo && x.op.ruta === ruta);
  if (h === undefined) throw new Error(`sin handler v2: ${metodo} ${ruta}`);
  return h;
}

describe('compat v2: operaciones sin caso explicito (cobertura-operaciones.md)', () => {
  it('son exactamente 27 y todas tienen handler', () => {
    expect(SIN_CASO).toHaveLength(27);
    for (const [m, r] of SIN_CASO) handler(m, r);
  });

  for (const [metodo, ruta] of SIN_CASO) {
    it(`${metodo} ${ruta} responde segun su estado declarado`, async () => {
      const h = handler(metodo, ruta);
      const body = metodo === 'POST' || metodo === 'PUT' ? { sintetico: true } : null;
      if (h.estado === 'gap') {
        const r = await h.ejecutar(ctx(), sol(ruta, body));
        expect(r.status).toBe(501);
        return;
      }
      expect(['real', 'parcial']).toContain(h.estado);
      const r = await h.ejecutar(ctx(), sol(ruta, body));
      expect(ESTADOS_VALIDOS.has(r.status)).toBe(true);
      expect(r.status).not.toBe(500);
      if (r.status === 200) expect(r.body).toBeDefined();
    });
  }
});
