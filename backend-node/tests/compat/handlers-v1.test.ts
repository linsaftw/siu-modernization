/**
 * Contrato Guarani v1 (sin PostgreSQL real): status, forma y errores derivados de
 * docs/inventory/specs/guarani_v1.json. El pool es falso y solo sirve para handlers sin filas.
 * Cobertura de stores (cursos/propuestas) contra PostgreSQL real: pendiente, ver docs/swarm.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it } from 'vitest';
import { compatPlugin, type CompatOpciones } from '../../src/modules/compat/index.js';
import type { ConnectablePool } from '../../src/platform/db/pool.js';

const CREDENCIALES = { usuario: 'demo', clave: 'demo-clave-sintetica' } as const;
const AUTH = { authorization: `Basic ${Buffer.from('demo:demo-clave-sintetica').toString('base64')}` };

/** Pool falso sin estado: SELECT vacio; INSERT en compat_cursos devuelve la fila insertada. */
function poolFalso(): ConnectablePool {
  return {
    connect: async () => ({
      query: async (texto: string, valores?: readonly unknown[]) => {
        if (/^INSERT INTO compat_cursos/.test(texto) && valores !== undefined) {
          const [, id, datos] = valores as [string, string, string];
          return { rows: [{ id, version: 1, datos: JSON.parse(datos) as unknown }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
      release: () => undefined,
    }),
  };
}

async function crearApp(opciones: Partial<CompatOpciones> = {}): Promise<FastifyInstance> {
  const app = Fastify();
  await app.register(compatPlugin, {
    pool: poolFalso(),
    credenciales: CREDENCIALES,
    tenantId: 'tenant-sintetico',
    ...opciones,
  });
  await app.ready();
  return app;
}

describe('compat Guarani v1: publicas y errores de ruta', () => {
  it('status responde 200 sin credenciales', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/status' });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('info responde los campos del spec sin credenciales', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/info' });
    expect(res.statusCode).toBe(200);
    const cuerpo = res.json() as Record<string, string>;
    expect(Object.keys(cuerpo).sort()).toEqual(['api_major', 'api_minor', 'api_version', 'nombre', 'version']);
    expect(cuerpo['api_version']).toBe('1');
    await app.close();
  });

  it('ruta fuera del spec responde 404 COMPAT_RUTA_NO_EXISTE', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/no-existe', headers: AUTH });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ codigo: 'COMPAT_RUTA_NO_EXISTE' });
    await app.close();
  });

  it('verbo no declarado responde 405 con Allow', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'DELETE', url: '/guarani/rest/v1/convocatorias', headers: AUTH });
    expect(res.statusCode).toBe(405);
    expect(res.headers['allow']).toBe('GET');
    await app.close();
  });
});

describe('compat Guarani v1: Basic auth', () => {
  it('operacion protegida sin cabecera responde 401 con WWW-Authenticate', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/personas' });
    expect(res.statusCode).toBe(401);
    expect(String(res.headers['www-authenticate'])).toContain('Basic');
    await app.close();
  });

  it('sin credencial configurada todo lo protegido responde 401 (fail closed)', async () => {
    const app = await crearApp({ credenciales: undefined });
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/personas', headers: AUTH });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('clave incorrecta responde 401', async () => {
    const app = await crearApp();
    const malo = { authorization: `Basic ${Buffer.from('demo:otra').toString('base64')}` };
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/personas', headers: malo });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

describe('compat Guarani v1: certificados y escrituras v2 sin GAP de lectura', () => {
  it('certificado v1 responde 200 con la regla sintetica (impar -> false)', async () => {
    const app = await crearApp();
    const res = await app.inject({
      method: 'GET',
      url: '/guarani/rest/v1/alumnos/1001/certificados/1',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ cumple_condiciones: false });
    await app.close();
  });

  it('certificado v1 con id no numerico responde 404 (no 501)', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/alumnos/x/certificados/1', headers: AUTH });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('lectura v2 licencias-estudiantiles responde 200 desde el handler v2 cableado', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v2/licencias-estudiantiles', headers: AUTH });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveLength(2);
    await app.close();
  });

  it('morosos v2 sin fecha responde 400 (como Java) y nunca 2xx', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'POST', url: '/guarani/rest/v2/morosos', headers: AUTH, payload: { transacciones: [] } });
    expect(res.statusCode).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    await app.close();
  });
});

describe('compat Guarani v1: contrato de operaciones de lectura (datos sinteticos)', () => {
  const casos: ReadonlyArray<{ url: string; estado: number; longitud?: number }> = [
    { url: '/guarani/rest/v1/alumnos', estado: 400 },
    { url: '/guarani/rest/v1/alumnos?numero_documento=30000002', estado: 400 },
    { url: '/guarani/rest/v1/alumnos?tipo_documento=1&numero_documento=30000002', estado: 200 },
    { url: '/guarani/rest/v1/alumnos?tipo_documento=1&numero_documento=99999999', estado: 404 },
    { url: '/guarani/rest/v1/personas?usuario=demo.bruno', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/personas/1/agenda', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/personas/1001/agenda', estado: 404 },
    { url: '/guarani/rest/v1/personas/9999/agenda', estado: 404 },
    { url: '/guarani/rest/v1/personas/1/datosanalitico', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/personas/1/datospersonales', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/docentes', estado: 200, longitud: 3 },
    { url: '/guarani/rest/v1/docentes/101', estado: 200 },
    { url: '/guarani/rest/v1/docentes/2001', estado: 404 },
    { url: '/guarani/rest/v1/docentes/9999', estado: 404 },
    { url: '/guarani/rest/v1/docentes/101/comisiones', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/docentes/2001/comisiones', estado: 404 },
    { url: '/guarani/rest/v1/docentes/2001/mesas', estado: 404 },
    { url: '/guarani/rest/v1/comisiones', estado: 200, longitud: 4 },
    { url: '/guarani/rest/v1/comisiones?actividad_codigo=IP01&con_horarios=1', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/comisiones?actividad_codigo=MAT101&con_horarios=1', estado: 200, longitud: 0 },
    { url: '/guarani/rest/v1/comisiones/3001', estado: 200 },
    { url: '/guarani/rest/v1/comisiones/3001/docentes', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/comisiones/9999', estado: 404 },
    { url: '/guarani/rest/v1/oferta-cursos', estado: 200, longitud: 3 },
    { url: '/guarani/rest/v1/convocatorias', estado: 200, longitud: 4 },
    { url: '/guarani/rest/v1/convocatorias/4001/definicion', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/convocatorias/9999/definicion', estado: 404 },
    { url: '/guarani/rest/v1/convocatorias/1/aspirantes', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/convocatorias/4001/aspirantes', estado: 404 },
    { url: '/guarani/rest/v1/inscripciones?comision=301', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/inscripciones/5001', estado: 200 },
    { url: '/guarani/rest/v1/inscripciones/5999', estado: 404 },
    { url: '/guarani/rest/v1/inscripciones-mesas', estado: 200, longitud: 3 },
    { url: '/guarani/rest/v1/preinscriptos?usuario=usuario-sintetico-1', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/preinscriptos/1/agenda?fecha=2027-03-10', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/planes-versiones?propuesta_codigo=PF-SIN-01', estado: 200, longitud: 1 },
    { url: '/guarani/rest/v1/planes-versiones/2001/actividades', estado: 200, longitud: 2 },
    { url: '/guarani/rest/v1/planes-versiones/9/actividades', estado: 404 },
    { url: '/guarani/rest/v1/cursos', estado: 200, longitud: 0 },
    { url: '/guarani/rest/v1/cursos/1', estado: 404 },
    { url: '/guarani/rest/v1/cursos/1/alumnos', estado: 404 },
  ];

  for (const caso of casos) {
    it(`GET ${caso.url} -> ${caso.estado}`, async () => {
      const app = await crearApp();
      const res = await app.inject({ method: 'GET', url: caso.url, headers: AUTH });
      expect(res.statusCode).toBe(caso.estado);
      if (caso.longitud !== undefined) {
        expect((res.json() as unknown[]).length).toBe(caso.longitud);
      }
      await app.close();
    });
  }

  it('GET comisiones/3001 incluye campos de Comision del spec', async () => {
    const app = await crearApp();
    const res = await app.inject({ method: 'GET', url: '/guarani/rest/v1/comisiones/3001', headers: AUTH });
    const cuerpo = res.json() as Record<string, unknown>;
    for (const campo of ['comision', 'nombre', 'catedra', 'turno', 'ubicacion', 'actividad', 'periodo_lectivo', 'horarios', 'docentes']) {
      expect(cuerpo).toHaveProperty(campo);
    }
    await app.close();
  });
});

describe('compat Guarani v1: escrituras con validacion', () => {
  it('PUT convocatoria 204 y la definicion refleja el cambio (overlay de la instancia)', async () => {
    const app = await crearApp();
    const put = await app.inject({
      method: 'PUT',
      url: '/guarani/rest/v1/convocatorias/4001',
      headers: AUTH,
      payload: { fecha_desde: '2027-02-02' },
    });
    expect(put.statusCode).toBe(204);
    const def = await app.inject({ method: 'GET', url: '/guarani/rest/v1/convocatorias/4001/definicion', headers: AUTH });
    expect((def.json() as Record<string, unknown>[])[0]?.['fecha_desde']).toBe('2027-02-02');
    await app.close();
  });

  it('PUT convocatoria con tipo invalido responde 400', async () => {
    const app = await crearApp();
    const res = await app.inject({
      method: 'PUT',
      url: '/guarani/rest/v1/convocatorias/4001',
      headers: AUTH,
      payload: { fecha_desde: 20270202 },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('POST notificaciones-pagos 201 con cuerpo valido, 400 sin transaccion entera', async () => {
    const app = await crearApp();
    const ok = await app.inject({
      method: 'POST',
      url: '/guarani/rest/v1/notificaciones-pagos',
      headers: AUTH,
      payload: { transaccion: 9001, estado: 'P', concepto: 'C' },
    });
    expect(ok.statusCode).toBe(201);
    const mal = await app.inject({
      method: 'POST',
      url: '/guarani/rest/v1/notificaciones-pagos',
      headers: AUTH,
      payload: { transaccion: 'x', estado: 'PAGADO' },
    });
    expect(mal.statusCode).toBe(400);
    await app.close();
  });

  it('POST morosos 201 con lista de transacciones', async () => {
    const app = await crearApp();
    const res = await app.inject({
      method: 'POST',
      url: '/guarani/rest/v1/morosos',
      headers: AUTH,
      payload: { fecha: '2027-03-01', transacciones: [9001] },
    });
    expect(res.statusCode).toBe(201);
    await app.close();
  });

  it('POST cursos con datos validos responde 201 y Location (pool falso, sin persistencia real)', async () => {
    const app = await crearApp();
    const res = await app.inject({
      method: 'POST',
      url: '/guarani/rest/v1/cursos',
      headers: AUTH,
      payload: { plataforma: 1, id_curso_externo: 77 },
    });
    expect(res.statusCode).toBe(201);
    expect(res.headers['location']).toBe('/guarani/rest/v1/cursos/1');
    await app.close();
  });

  it('PUT comision a curso inexistente en el comision catalogo responde 404', async () => {
    const app = await crearApp();
    const res = await app.inject({
      method: 'PUT',
      url: '/guarani/rest/v1/cursos/1/comisiones/9999',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });
});
