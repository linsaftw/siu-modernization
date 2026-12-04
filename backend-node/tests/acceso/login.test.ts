/**
 * Flujo HTTP de login, logout, csrf y sesion (sin base de datos: pool y hasher falsos).
 * Equivalente en Vitest de partes de AccesoIntegracionTest.java. Las pruebas con PostgreSQL real
 * quedan pendientes en docs/node/test-map-acceso.md.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it, beforeEach } from 'vitest';
import type { ConnectablePool, ReleasableClient } from '../../src/platform/db/pool.js';
import type { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import type { LimitadorTasa } from '../../src/modules/acceso/limitador-tasa.js';
import { errorToResponse } from '../../src/platform/http/errors.js';
import { registrarCabecerasOraculo } from '../../src/platform/http/cabeceras.js';
import { AlmacenSesiones, NOMBRE_COOKIE_SESION } from '../../src/platform/auth/sesion.js';
import { accesoPlugin, BASE_ACCESO } from '../../src/modules/acceso/index.js';

const CLAVE = 'Clave-Sintetica-2027!';

interface FilaFixture {
  id: number;
  institucion_id: number;
  usuario: string;
  rol: string;
  clave_hash: string;
  activo: boolean;
  institucion_codigo: string;
}

const FIXTURE: FilaFixture[] = [
  { id: 1, institucion_id: 10, usuario: 'alumno.a', rol: 'ALUMNO', clave_hash: `hash:${CLAVE}`, activo: true, institucion_codigo: 'INST-SINT-A' },
  { id: 2, institucion_id: 10, usuario: 'admin.a', rol: 'ADMIN', clave_hash: `hash:${CLAVE}`, activo: true, institucion_codigo: 'INST-SINT-A' },
];

function poolFalso(auditoria: unknown[][]): ConnectablePool {
  const cliente: ReleasableClient = {
    async query(texto: string, valores: readonly unknown[] = []) {
      if (texto.includes('FROM acc_usuario')) {
        const fila = FIXTURE.find((f) => f.usuario === valores[0] && f.activo);
        return { rows: fila === undefined ? [] : [{ ...fila, institucion_id: fila.institucion_id, institucion_codigo: fila.institucion_codigo }] };
      }
      if (texto.includes('INSERT INTO acc_auditoria')) {
        auditoria.push([...valores]);
      }
      return { rows: [] };
    },
    release() {
      /* no-op */
    },
  };
  return { connect: async () => cliente };
}

const hasherFalso: ClaveHasher = {
  async coincide(clave: string, hash: string) {
    return hash === `hash:${clave}`;
  },
  async coincideFicticio() {
    /* tiempo constante simulado */
  },
  async hashear(clave: string) {
    return `hash:${clave}`;
  },
} as unknown as ClaveHasher;

const limitadorAbierto: LimitadorTasa = { permitir: () => true } as unknown as LimitadorTasa;

async function construir(opciones: { almacen?: AlmacenSesiones; limitador?: LimitadorTasa; auditoria?: unknown[][] } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  // Mismas cabeceras que buildServer (Content-Type sin charset, seguridad del oraculo).
  registrarCabecerasOraculo(app);
  app.setErrorHandler((error: unknown, _request, reply) => {
    const r = errorToResponse(error);
    for (const [nombre, valor] of Object.entries(r.headers)) {
      void reply.header(nombre, valor);
    }
    return reply.code(r.statusCode).type('application/json; charset=utf-8').send(r.body);
  });
  await app.register(accesoPlugin, {
    pool: poolFalso(opciones.auditoria ?? []),
    hasher: hasherFalso,
    limitador: opciones.limitador ?? limitadorAbierto,
    almacen: opciones.almacen ?? new AlmacenSesiones(),
    cookieSegura: true,
  });
  await app.ready();
  return app;
}

function cookieDe(setCookie: string | string[] | undefined): string {
  const texto = Array.isArray(setCookie) ? setCookie.join(';') : (setCookie ?? '');
  const m = new RegExp(`${NOMBRE_COOKIE_SESION}=([^;]+)`).exec(texto);
  if (m === null || m[1] === undefined || m[1] === '') {
    throw new Error('sin cookie de sesion');
  }
  return `${NOMBRE_COOKIE_SESION}=${m[1]}`;
}

describe('acceso: sesion, csrf, logout', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await construir();
  });

  async function csrf(cookie?: string): Promise<{ cookie: string; token: string }> {
    const r = await app.inject({ method: 'GET', url: `${BASE_ACCESO}/csrf`, headers: cookie ? { cookie } : {} });
    expect(r.statusCode).toBe(200);
    const cuerpo = r.json() as { token: string };
    return { cookie: cookie ?? cookieDe(r.headers['set-cookie']), token: cuerpo.token };
  }

  it('login emite cookie endurecida, rota el identificador y /sesion responde con el rol', async () => {
    const previa = await csrf();
    const r = await app.inject({
      method: 'POST',
      url: `${BASE_ACCESO}/sesiones`,
      headers: { cookie: previa.cookie, 'x-csrf-token': previa.token },
      payload: { usuario: 'alumno.a', clave: CLAVE },
    });
    expect(r.statusCode).toBe(200);
    const setCookie = String(r.headers['set-cookie']);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Strict');
    const nueva = cookieDe(r.headers['set-cookie']);
    expect(nueva).not.toBe(previa.cookie);

    const yo = await app.inject({ method: 'GET', url: `${BASE_ACCESO}/sesion`, headers: { cookie: nueva } });
    expect(yo.statusCode).toBe(200);
    expect(yo.body).toContain('"rol":"ALUMNO"');

    const anterior = await app.inject({ method: 'GET', url: `${BASE_ACCESO}/sesion`, headers: { cookie: previa.cookie } });
    expect(anterior.statusCode).toBe(401);
  });

  it('credenciales incorrectas y usuario inexistente dan la misma respuesta', async () => {
    const c = await csrf();
    const headers = { cookie: c.cookie, 'x-csrf-token': c.token };
    const claveMala = await app.inject({ method: 'POST', url: `${BASE_ACCESO}/sesiones`, headers, payload: { usuario: 'alumno.a', clave: 'Clave-Incorrecta-2027' } });
    const inexistente = await app.inject({ method: 'POST', url: `${BASE_ACCESO}/sesiones`, headers, payload: { usuario: 'no.existe.sintetico', clave: 'Clave-Incorrecta-2027' } });
    // Oraculo Java (curl con CSRF valido): 401, application/json, cuerpo exacto.
    expect(claveMala.statusCode).toBe(401);
    expect(claveMala.headers['content-type']).toBe('application/json');
    expect(claveMala.body).toBe('{"codigo":"CREDENCIALES_INVALIDAS","mensaje":"Usuario o clave incorrectos."}');
    expect(inexistente.statusCode).toBe(claveMala.statusCode);
    expect(inexistente.headers['content-type']).toBe('application/json');
    expect(inexistente.body).toBe(claveMala.body);
  });

  it('mutacion sin token CSRF es 403 aunque la ruta sea publica', async () => {
    const anonima = await csrf();
    const r = await app.inject({ method: 'POST', url: `${BASE_ACCESO}/sesiones`, headers: { cookie: anonima.cookie }, payload: { usuario: 'alumno.a', clave: CLAVE } });
    expect(r.statusCode).toBe(403);
  });

  it('un campo rol en el cuerpo no asigna privilegios', async () => {
    const c = await csrf();
    const r = await app.inject({
      method: 'POST',
      url: `${BASE_ACCESO}/sesiones`,
      headers: { cookie: c.cookie, 'x-csrf-token': c.token },
      payload: { usuario: 'alumno.a', clave: CLAVE, rol: 'ADMIN' },
    });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('"rol":"ALUMNO"');
    expect(r.body).not.toContain('"rol":"ADMIN"');
  });

  it('rutas protegidas sin sesion responden 401', async () => {
    expect((await app.inject({ method: 'GET', url: `${BASE_ACCESO}/sesion` })).statusCode).toBe(401);
  });

  it('logout invalida la sesion en servidor', async () => {
    const c = await csrf();
    const login = await app.inject({
      method: 'POST',
      url: `${BASE_ACCESO}/sesiones`,
      headers: { cookie: c.cookie, 'x-csrf-token': c.token },
      payload: { usuario: 'admin.a', clave: CLAVE },
    });
    const cookie = cookieDe(login.headers['set-cookie']);
    const salida = await app.inject({
      method: 'DELETE',
      url: `${BASE_ACCESO}/sesiones`,
      headers: { cookie, 'x-csrf-token': c.token },
    });
    expect(salida.statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: `${BASE_ACCESO}/sesion`, headers: { cookie } })).statusCode).toBe(401);
  });

  it('sesion vencida responde 401 y no 200', async () => {
    let ahora = 0;
    const almacen = new AlmacenSesiones({ vigenciaMs: 1_000, ahora: () => ahora });
    await app.close();
    app = await construir({ almacen });
    const r0 = await app.inject({ method: 'GET', url: `${BASE_ACCESO}/csrf` });
    const c = cookieDe(r0.headers['set-cookie']);
    const token = (r0.json() as { token: string }).token;
    const login = await app.inject({ method: 'POST', url: `${BASE_ACCESO}/sesiones`, headers: { cookie: c, 'x-csrf-token': token }, payload: { usuario: 'alumno.a', clave: CLAVE } });
    const cookie = cookieDe(login.headers['set-cookie']);
    ahora = 5_000;
    expect((await app.inject({ method: 'GET', url: `${BASE_ACCESO}/sesion`, headers: { cookie } })).statusCode).toBe(401);
  });

  it('limite de tasa responde 429 con Retry-After', async () => {
    await app.close();
    const bloqueado: LimitadorTasa = { permitir: () => false } as unknown as LimitadorTasa;
    app = await construir({ limitador: bloqueado });
    const c = await csrf();
    const r = await app.inject({ method: 'POST', url: `${BASE_ACCESO}/sesiones`, headers: { cookie: c.cookie, 'x-csrf-token': c.token }, payload: { usuario: 'alumno.a', clave: CLAVE } });
    expect(r.statusCode).toBe(429);
    expect(r.headers['retry-after']).toBeDefined();
    expect(r.body).toContain('DEMASIADOS_INTENTOS');
  });
});
