/**
 * Contrato contracts/demo-v1.yaml frente a respuestas reales (PostgreSQL aislado, buildServer, login real).
 * Cubre D4-D8 de docs/qa/AUDITORIA-CONTRATOS-PARIDAD.md (H4): acta, me/comisiones, tablero agregados,
 * pagos sandbox operaciones y asientos. Valida status declarado y cuerpo contra el JSON Schema del YAML.
 * No modifica el contrato ni el codigo de produccion. Sin dependencias nuevas: parser YAML minimo local
 * (subconjunto que usa demo-v1.yaml) y validacion con ajv, ya presente en backend-node.
 */
import { readFile } from 'node:fs/promises';
import AjvModulo from 'ajv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { ClaveHasher } from '../../src/modules/acceso/clave-hasher.js';
import { CLAVE_DEMO_POR_DEFECTO, sembrarAccesoDemo } from '../../src/modules/acceso/semilla.js';
import { sembrarCatalogoDocenteDemo } from '../../src/modules/catalogo/semilla.js';
import { createPool } from '../../src/platform/db/pool.js';
import { buildServer } from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const BASE = '/api/demo/v1';
const CLAVES_LOGIN = ['LOGIN_MAX_IP', 'LOGIN_MAX_USUARIO', 'RECUPERACION_MAX_IP', 'RECUPERACION_MAX_USUARIO'];

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

// ---------- Parser YAML minimo (subconjunto de demo-v1.yaml) ----------

interface Linea { indent: number; texto: string }

function escalar(v: string): Json {
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) return v.slice(1, -1).replace(/''/g, "'");
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) return v.slice(1, -1);
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null' || v === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

function quitarComillas(k: string): string {
  return k.startsWith("'") || k.startsWith('"') ? k.slice(1, -1) : k;
}

export function parseYamlMinimo(texto: string): Json {
  const lineas: Linea[] = [];
  for (const raw of texto.split('\n')) {
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue;
    lineas.push({ indent: raw.length - raw.trimStart().length, texto: raw.trim() });
  }
  let i = 0;

  function flow(s: string): Json {
    let p = 0;
    const ws = (): void => { while (p < s.length && s[p] === ' ') p++; };
    const cadena = (): string => {
      const q = s[p]!;
      const ini = ++p;
      while (p < s.length && s[p] !== q) p++;
      const out = s.slice(ini, p);
      p++;
      return q === "'" ? out.replace(/''/g, "'") : out;
    };
    const val = (): Json => {
      ws();
      const c = s[p];
      if (c === '{') {
        p++;
        const o: Obj = {};
        ws();
        if (s[p] === '}') { p++; return o; }
        for (;;) {
          ws();
          const k = c === undefined ? '' : (s[p] === "'" || s[p] === '"') ? cadena() : (() => { const st = p; while (s[p] !== ':') p++; return s.slice(st, p).trim(); })();
          ws();
          if (s[p] !== ':') throw new Error(`yaml minimo: se esperaba ':' en flow "${s}"`);
          p++;
          o[k] = val();
          ws();
          if (s[p] === ',') { p++; continue; }
          if (s[p] === '}') { p++; return o; }
          throw new Error(`yaml minimo: flow mal cerrado "${s}"`);
        }
      }
      if (c === '[') {
        p++;
        const a: Json[] = [];
        ws();
        if (s[p] === ']') { p++; return a; }
        for (;;) {
          a.push(val());
          ws();
          if (s[p] === ',') { p++; continue; }
          if (s[p] === ']') { p++; return a; }
          throw new Error(`yaml minimo: lista mal cerrada "${s}"`);
        }
      }
      if (c === "'" || c === '"') return cadena();
      const st = p;
      while (p < s.length && !',}]'.includes(s[p]!)) p++;
      return escalar(s.slice(st, p).trim());
    };
    const v = val();
    ws();
    if (p !== s.length) throw new Error(`yaml minimo: resto sin leer en flow "${s}"`);
    return v;
  }

  function valor(val: string | undefined, ind: number): Json {
    if (val === undefined || val === '') {
      const sig = lineas[i];
      if (sig !== undefined && sig.indent > ind) return bloque(sig.indent);
      if (sig !== undefined && sig.indent === ind && sig.texto.startsWith('-')) return seq(ind);
      return null;
    }
    if (val === '>') {
      const partes: string[] = [];
      while (i < lineas.length && lineas[i]!.indent > ind) partes.push(lineas[i++]!.texto);
      return partes.join(' ');
    }
    if (val.startsWith('{') || val.startsWith('[')) return flow(val);
    return escalar(val);
  }

  function mapa(ind: number): Json {
    const out: Obj = {};
    while (i < lineas.length && lineas[i]!.indent === ind && !lineas[i]!.texto.startsWith('-')) {
      const m = /^('[^']*'|"[^"]*"|[^:]+?):(?:\s+(.*))?$/.exec(lineas[i]!.texto);
      if (m === null) throw new Error(`yaml minimo: linea no soportada "${lineas[i]!.texto}"`);
      i++;
      out[quitarComillas(m[1]!)] = valor(m[2], ind);
    }
    return out;
  }

  function seq(ind: number): Json {
    const out: Json[] = [];
    while (i < lineas.length && lineas[i]!.indent === ind && lineas[i]!.texto.startsWith('-')) {
      const rest = lineas[i]!.texto.slice(1).trimStart();
      const esMapa = /^[^'"{[][^:]*:(\s|$)/.test(rest) || /^('[^']*'|"[^"]*"):(\s|$)/.test(rest);
      if (esMapa) {
        lineas[i] = { indent: ind + 2, texto: rest };
        out.push(mapa(ind + 2));
      } else {
        i++;
        out.push(valor(rest, ind));
      }
    }
    return out;
  }

  function bloque(ind: number): Json {
    const t = lineas[i]!.texto;
    return t.startsWith('-') ? seq(ind) : mapa(ind);
  }

  const raiz = bloque(lineas[0]!.indent);
  if (i !== lineas.length) throw new Error(`yaml minimo: lineas sin leer desde ${i}`);
  return raiz;
}

// ---------- Validacion contra el contrato ----------

const Ajv = AjvModulo.default;
const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });

interface Contrato { paths: Obj; components: Obj }

function nodo(j: Json | undefined, ...claves: string[]): Json {
  let cur: Json | undefined = j;
  for (const k of claves) {
    if (cur === null || cur === undefined || typeof cur !== 'object' || Array.isArray(cur)) return null;
    cur = (cur as Obj)[k];
  }
  return cur ?? null;
}

function respuestaDeclarada(c: Contrato, ruta: string, status: number): Obj {
  const r = nodo(c.paths, ruta, 'get', 'responses', String(status));
  if (r === null || typeof r !== 'object') throw new Error(`el contrato no declara ${status} para GET ${ruta}`);
  return r as Obj;
}

function erroresDeEsquema(c: Contrato, ruta: string, status: number, cuerpo: unknown): string[] {
  const schema = nodo(respuestaDeclarada(c, ruta, status), 'content', 'application/json', 'schema');
  if (schema === null) return [];
  const validar = ajv.compile({ ...(schema as Obj), components: c.components });
  if (validar(cuerpo)) return [];
  return (validar.errors ?? []).map((e: { instancePath: string; message?: string }) => `${e.instancePath || '/'} ${e.message ?? ''}`.trim());
}

// ---------- Pruebas ----------

describe('contracts/demo-v1.yaml: respuestas reales de las rutas D4-D8 (PostgreSQL aislado)', () => {
  let db: DbAislada;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let contrato: Contrato;
  const previo: Record<string, string | undefined> = {};

  async function login(usuario: string): Promise<string> {
    const c = await app.inject({ method: 'GET', url: `${BASE}/acceso/csrf` });
    const t = c.json() as { nombreCabecera: string; token: string };
    const cookies = c.cookies.map((k) => `${k.name}=${k.value}`).join('; ');
    const r = await app.inject({
      method: 'POST', url: `${BASE}/acceso/sesiones`,
      headers: { [t.nombreCabecera]: t.token, cookie: cookies, 'content-type': 'application/json' },
      payload: { usuario, clave: CLAVE_DEMO_POR_DEFECTO },
    });
    expect(r.statusCode, `login ${usuario}: ${r.body}`).toBe(200);
    const m = new Map(c.cookies.map((k) => [k.name, k.value]));
    for (const k of r.cookies) m.set(k.name, k.value);
    return [...m].map(([n, v]) => `${n}=${v}`).join('; ');
  }

  beforeAll(async () => {
    for (const k of CLAVES_LOGIN) { previo[k] = process.env[k]; process.env[k] = '100000'; }
    db = await prepararDbAislada();
    const config = testConfig({
      database: { url: db.url, poolMax: 5, idleTimeoutMs: 1_000, connectionTimeoutMs: 5_000, statementTimeoutMs: 20_000 },
    });
    pool = createPool(config.database);
    await sembrarAccesoDemo(pool, new ClaveHasher(), CLAVE_DEMO_POR_DEFECTO);
    await sembrarCatalogoDocenteDemo(pool);
    app = buildServer({ config, pool });
    await app.ready();
    const doc = await readFile(new URL('../../../contracts/demo-v1.yaml', import.meta.url), 'utf8');
    contrato = parseYamlMinimo(doc) as unknown as Contrato;
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await db?.cerrar();
    for (const k of CLAVES_LOGIN) {
      if (previo[k] === undefined) delete process.env[k];
      else process.env[k] = previo[k];
    }
  });

  it('el parser minimo lee los paths D4-D8 y sus esquemas', () => {
    expect(Object.keys(contrato.paths)).toEqual(expect.arrayContaining([
      '/notas/comisiones/{comisionId}/acta', '/catalogo/docentes/me/comisiones', '/tablero/agregados',
      '/pagos/sandbox/operaciones', '/pagos/sandbox/asientos',
    ]));
    expect(nodo(contrato.components, 'schemas', 'ActaComision', 'required')).toEqual(['actaId', 'estado', 'escala', 'alumnos']);
  });

  it('tablero/agregados (ANALISTA) responde 200 con filas agregadas', async () => {
    const cookie = await login('analista.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/tablero/agregados?periodo=2027-1`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(erroresDeEsquema(contrato, '/tablero/agregados', 200, res.json())).toEqual([]);
  });

  it('tablero/agregados sin periodo responde 400 declarado', async () => {
    const cookie = await login('analista.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/tablero/agregados`, headers: { cookie } });
    expect(res.statusCode).toBe(400);
    respuestaDeclarada(contrato, '/tablero/agregados', 400);
  });

  it('catalogo/docentes/me/comisiones (DOCENTE) responde 200 con comisiones', async () => {
    const cookie = await login('docente.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/catalogo/docentes/me/comisiones`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(erroresDeEsquema(contrato, '/catalogo/docentes/me/comisiones', 200, res.json())).toEqual([]);
  });

  it('catalogo/docentes/me/comisiones (ALUMNO) responde 403 declarado', async () => {
    const cookie = await login('alumno.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/catalogo/docentes/me/comisiones`, headers: { cookie } });
    expect(res.statusCode).toBe(403);
    respuestaDeclarada(contrato, '/catalogo/docentes/me/comisiones', 403);
  });

  it('pagos/sandbox/operaciones (ADMIN) responde 200 con operaciones', async () => {
    const cookie = await login('admin.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/pagos/sandbox/operaciones`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(erroresDeEsquema(contrato, '/pagos/sandbox/operaciones', 200, res.json())).toEqual([]);
  });

  it('pagos/sandbox/asientos (ADMIN) responde 200 con asientos', async () => {
    const cookie = await login('admin.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/pagos/sandbox/asientos`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(erroresDeEsquema(contrato, '/pagos/sandbox/asientos', 200, res.json())).toEqual([]);
  });

  it('pagos/sandbox/operaciones (DOCENTE) responde 403 declarado', async () => {
    const cookie = await login('docente.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/pagos/sandbox/operaciones`, headers: { cookie } });
    expect(res.statusCode).toBe(403);
    respuestaDeclarada(contrato, '/pagos/sandbox/operaciones', 403);
  });

  it('notas/comisiones/{id}/acta (ALUMNO) responde 403 con Error del contrato', async () => {
    const cookie = await login('alumno.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/notas/comisiones/COM-SINT-NO-EXISTE/acta`, headers: { cookie } });
    expect(res.statusCode).toBe(403);
    expect(erroresDeEsquema(contrato, '/notas/comisiones/{comisionId}/acta', 403, res.json()), res.body).toEqual([]);
  });

  it('notas/comisiones/{id}/acta sin acta responde 404 ACTA_NO_ENCONTRADA con Error del contrato', async () => {
    const cookie = await login('admin.a');
    const res = await app.inject({ method: 'GET', url: `${BASE}/notas/comisiones/COM-SINT-NO-EXISTE/acta`, headers: { cookie } });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ codigo: 'ACTA_NO_ENCONTRADA' });
    expect(erroresDeEsquema(contrato, '/notas/comisiones/{comisionId}/acta', 404, res.json()), res.body).toEqual([]);
  });
});
