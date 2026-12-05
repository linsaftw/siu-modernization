import { describe, expect, it } from 'vitest';
import { OPERACIONES_GUARANI } from '../../src/modules/compat/operaciones.js';
import { HANDLERS_V2, type ContextoV2, type SolicitudV2 } from '../../src/modules/compat/handlers/v2/index.js';
import type { PropuestaCompat, PropuestasStore } from '../../src/modules/compat/store/propuestasStore.js';
import type { TxClient } from '../../src/platform/db/pool.js';

/** Store en memoria solo para tests: el handler no toca SQL directamente. */
function storeFalso(filas: readonly PropuestaCompat[]): PropuestasStore {
  return {
    async listar() {
      return filas;
    },
    async obtener(_tx, _tenant, id) {
      return filas.find((f) => f.id === id);
    },
    async sembrar() {
      return false;
    },
  };
}

const TX = {} as TxClient;
const SEMILLA: readonly PropuestaCompat[] = [
  { id: 'P-001', datos: { id_propuesta: 'P-001', nombre: 'Propuesta sintetica' } },
];

function ctx(filas: readonly PropuestaCompat[] = SEMILLA): ContextoV2 {
  return { tenantId: 'demo', tx: TX, propuestas: storeFalso(filas) };
}

function sol(params: Record<string, string> = {}, body: unknown = null): SolicitudV2 {
  return { ruta: '/guarani/rest/v2/test', params, query: {}, body };
}

function handler(ruta: string, metodo: string) {
  const h = HANDLERS_V2.find((x) => x.op.ruta === ruta && x.op.metodo === metodo);
  if (h === undefined) throw new Error(`sin handler v2: ${metodo} ${ruta}`);
  return h;
}

describe('compat v2: cobertura del registro', () => {
  const v2 = OPERACIONES_GUARANI.filter((op) => op.version === 'v2');

  it('hay exactamente 44 operaciones v2 en operaciones.ts y un handler por cada una', () => {
    expect(v2).toHaveLength(44);
    expect(HANDLERS_V2).toHaveLength(44);
    const claves = new Set(HANDLERS_V2.map((h) => `${h.op.metodo} ${h.op.ruta}`));
    expect(claves.size).toBe(44);
    for (const op of v2) {
      expect(claves.has(`${op.metodo} ${op.ruta}`)).toBe(true);
    }
  });

  it('cada handler declara estado y nota no vacia; los conteos suman 44', () => {
    for (const h of HANDLERS_V2) {
      expect(['real', 'parcial', 'gap']).toContain(h.estado);
      expect(h.nota.trim().length).toBeGreaterThan(0);
    }
    const gap = HANDLERS_V2.filter((h) => h.estado === 'gap').length;
    const resto = HANDLERS_V2.length - gap;
    expect(gap + resto).toBe(44);
  });
});

describe('compat v2: GAP explicito, nunca 2xx', () => {
  it('toda operacion gap responde 501 COMPAT_NO_IMPLEMENTADO, incluidas escrituras', async () => {
    const gaps = HANDLERS_V2.filter((h) => h.estado === 'gap');
    // Sin GAP abiertos: notificaciones-pagos y morosos pasaron a parcial (persistencia en compat_notificaciones, V1520).
    expect(gaps.map((h) => `${h.op.metodo} ${h.op.ruta}`)).toEqual([]);
    for (const h of gaps) {
      const r = await h.ejecutar(ctx(), sol({ alumno: 'x', id_curso: 'x', id_comision: 'x', id_convocatoria: 'x', id_inscripcion: 'x', id_preinscripcion: 'x', persona: 'x', id_docente: 'x', id_plan_version: 'x', certificado: 'x' }, {}));
      // Validacion-only (notificaciones, morosos): con cuerpo invalido responde 400 de v1; nunca 2xx.
      const validacion = h.op.ruta.endsWith('/notificaciones-pagos') || h.op.ruta.endsWith('/morosos');
      if (validacion) {
        expect(r.status, `${h.op.metodo} ${h.op.ruta}`).toBe(400);
        expect((r as { body?: unknown }).body).toMatchObject({ status: 400 });
      } else {
        expect(r.status, `${h.op.metodo} ${h.op.ruta}`).toBe(501);
        expect((r as { body?: unknown }).body).toMatchObject({ codigo: 'COMPAT_NO_IMPLEMENTADO', status: 501 });
      }
    }
  });

  it('las escrituras v2 no gap ni simuladas: solo las que persisten en compat_cursos, overlay v1 o compat_notificaciones son parcial', () => {
    // Lista explicita: cualquier escritura nueva debe agregarse aqui con su persistencia verificada.
    const PERSISTIDAS = new Set([
      'POST /guarani/rest/v2/notificaciones-pagos',
      'POST /guarani/rest/v2/morosos',
      'POST /guarani/rest/v2/cursos',
      'PUT /guarani/rest/v2/cursos/{id_curso}',
      'DELETE /guarani/rest/v2/cursos/{id_curso}',
      'PUT /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}',
      'DELETE /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}',
      'PUT /guarani/rest/v2/convocatorias/{id_convocatoria}',
      'POST /guarani/rest/v2/reaperturas-convocatorias',
    ]);
    const escrituras = HANDLERS_V2.filter((h) => h.op.metodo !== 'GET');
    for (const h of escrituras) {
      const clave = `${h.op.metodo} ${h.op.ruta}`;
      expect(h.estado, clave).toBe(PERSISTIDAS.has(clave) ? 'parcial' : 'gap');
    }
  });

  it('certificados v2 ya no es GAP: handler parcial con regla sintetica', () => {
    expect(handler('/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}', 'GET').estado).toBe('parcial');
  });
});

describe('compat v2: operaciones reales', () => {
  it('status responde 200 sin cuerpo', async () => {
    const r = await handler('/guarani/rest/v2/status', 'GET').ejecutar(ctx(), sol());
    expect(r).toEqual({ status: 200, body: null });
  });

  it('info responde solo propiedades definidas en el schema info del spec v2', async () => {
    const r = await handler('/guarani/rest/v2/info', 'GET').ejecutar(ctx(), sol());
    const permitidas = ['nombre', 'version', 'api_version', 'api_major', 'api_minor'];
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    for (const k of Object.keys(r.body as Record<string, unknown>)) {
      expect(permitidas).toContain(k);
    }
  });

  it('propuestas-formativas v2 lista la forma PropuestaV2 del oraculo ordenada por nombre', async () => {
    const r = await handler('/guarani/rest/v2/propuestas-formativas', 'GET').ejecutar(ctx(), sol());
    expect(r).toEqual({
      status: 200,
      body: [
        { propuesta: 1002, propuesta_nombre_abreviado: 'Redes', plan: 3002, plan_cobrable: 'N', nro_transaccion: 9002 },
        { propuesta: 1001, propuesta_nombre_abreviado: 'TecDatos', plan: 3001, plan_cobrable: 'S', nro_transaccion: 9001 },
      ],
    });
  });

  it('propuesta por id devuelve la forma comoV2 del oraculo; id inexistente da 404 con mensaje Java', async () => {
    const h = handler('/guarani/rest/v2/propuestas-formativas/{id_propuesta}', 'GET');
    const ok = await h.ejecutar(ctx(), sol({ id_propuesta: '1001' }));
    expect(ok).toEqual({ status: 200, body: { propuesta: 1001, propuesta_nombre_abreviado: 'TecDatos', plan: 3001, plan_cobrable: 'S', nro_transaccion: 9001 } });
    const no = await h.ejecutar(ctx(), sol({ id_propuesta: 'P-999' }));
    expect(no.status).toBe(404);
    expect((no as { body?: unknown }).body).toMatchObject({ codigo: 'COMPAT_RECURSO_NO_EXISTE', detail: 'La propuesta formativa P-999 no existe.', status: 404 });
  });
});
