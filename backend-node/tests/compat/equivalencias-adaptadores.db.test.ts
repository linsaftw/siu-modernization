import Fastify, { type FastifyInstance } from 'fastify';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('adaptadores Guarani equivalentes al oraculo Java (PostgreSQL real)', () => {
  let base: DbAislada | undefined;
  let pool: pg.Pool;
  let app: FastifyInstance;

  beforeAll(async () => {
    base = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: base.url, max: 4 });
    app = Fastify();
    await app.register(compatPlugin, {
      pool,
      credenciales: { usuario: 'demo-usuario', clave: 'demo-clave-sintetica' },
      tenantId: 'tenant-sintetico',
    });
    await app.ready();
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (pool !== undefined) await pool.end();
    if (base !== undefined) await base.cerrar();
  });

  it('ambosSpecsDeclaranLaOperacionConEsquemaCumpleCondiciones', () => {
    const ruta = '/alumnos/{alumno}/certificados/{certificado}';
    for (const version of ['v1', 'v2'] as const) {
      const spec = JSON.parse(readFileSync(
        path.join(RAIZ, 'docs', 'inventory', 'specs', `guarani_${version}.json`), 'utf8',
      )) as {
        paths: Record<string, { get?: { responses?: Record<string, { schema?: { $ref?: string } }> } }>;
        definitions: Record<string, { properties: Record<string, { type?: string }> }>;
      };
      expect(spec.paths[ruta]?.get?.responses?.['200']?.schema?.$ref, version)
        .toBe('#/definitions/AlumnoCertificado');
      expect(spec.definitions['AlumnoCertificado']?.properties['cumple_condiciones']?.type, version)
        .toBe('boolean');
    }
  });

  it('v1YV2RespondenConLaMismaFormaSintetica', async () => {
    for (const version of ['v1', 'v2']) {
      const par = await app.inject({ method: 'GET', url: `/guarani/rest/${version}/alumnos/7/certificados/2`, headers: { authorization: 'Basic ZGVtby11c3VhcmlvOmRlbW8tY2xhdmUtc2ludGV0aWNh' } });
      const impar = await app.inject({ method: 'GET', url: `/guarani/rest/${version}/alumnos/7/certificados/3`, headers: { authorization: 'Basic ZGVtby11c3VhcmlvOmRlbW8tY2xhdmUtc2ludGV0aWNh' } });
      expect(par.statusCode, version).toBe(200);
      expect(par.json()).toEqual({ cumple_condiciones: true });
      expect(impar.statusCode, version).toBe(200);
      expect(impar.json()).toEqual({ cumple_condiciones: false });
    }
  });

  it('idsNoNumericosOCeroRespondenNotFoundNuncaGap501NiError500', async () => {
    const auth = { authorization: 'Basic ZGVtby11c3VhcmlvOmRlbW8tY2xhdmUtc2ludGV0aWNh' };
    for (const [alumno, certificado] of [['x', '2'], ['7', 'abc'], ['0', '2'], ['7', '0'], ['-1', '2'], ['07', '2']] as const) {
      const r = await app.inject({ method: 'GET', url: `/guarani/rest/v1/alumnos/${alumno}/certificados/${certificado}`, headers: auth });
      expect(r.statusCode, `${alumno}/${certificado}`).toBe(404);
    }
  });

  it('alumnosPasivosYaNoEsGapYExigeLosFiltrosDelSpec', async () => {
    const auth = { authorization: 'Basic ZGVtby11c3VhcmlvOmRlbW8tY2xhdmUtc2ludGV0aWNh' };
    const sinFiltros = await app.inject({ method: 'GET', url: '/guarani/rest/v2/alumnos-pasivos', headers: auth });
    expect(sinFiltros.statusCode).toBe(400);
    expect(sinFiltros.json()).toMatchObject({ codigo: 'COMPAT_PARAMETROS_INVALIDOS', status: 400 });
  });

  async function verificarGrupoCursos(version: 'v1' | 'v2') {
    const auth = { authorization: 'Basic ZGVtby11c3VhcmlvOmRlbW8tY2xhdmUtc2ludGV0aWNh' };
    const base = `/guarani/rest/${version}`;
    const request = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', route: string, payload?: Record<string, number>) => {
      const options = { method, url: `${base}${route}`, headers: auth };
      return payload === undefined ? app.inject(options) : app.inject({ ...options, payload });
    };
    const assertJson = (response: { statusCode: number; json: <T = unknown>() => T }, status: number) => {
      expect(response.statusCode).toBe(status);
      return response.json<unknown>();
    };

    const creado = await request('POST', '/cursos', { plataforma: 1, id_curso_externo: version === 'v1' ? 5601 : 5602 });
    expect(creado.statusCode).toBe(201);
    const ids = await app.inject({ method: 'GET', url: '/guarani/rest/v1/cursos', headers: auth });
    const cursoEncontrado = ids.json<Array<{ id_curso: number }>>().find((curso) => curso.id_curso > 0);
    const id = Number(creado.headers.location?.split('/').at(-1) ?? cursoEncontrado?.id_curso);
    expect(Number.isInteger(id)).toBe(true);
    await request('POST', '/cursos', { plataforma: 1, id_curso_externo: version === 'v1' ? 5601 : 5602 });
    expect((await request('POST', '/cursos', { plataforma: 99, id_curso_externo: 7 })).statusCode).not.toBe(500);
    expect((await request('POST', '/cursos')).statusCode).not.toBe(500);

    const cursos = assertJson(await request('GET', '/cursos?limit=2&order=-id_curso'), 200);
    expect(Array.isArray(cursos)).toBe(true);
    expect(Array.isArray(assertJson(await request('GET', '/cursos?plataforma=2'), 200))).toBe(true);
    const curso = assertJson(await request('GET', `/cursos/${id}`), 200);
    expect(curso).toEqual(expect.objectContaining({ id_curso: expect.any(Number) }));
    expect((await request('GET', '/cursos/999999')).statusCode).toBe(404);

    expect((await request('PUT', `/cursos/${id}`, { plataforma: 2, id_curso_externo: version === 'v1' ? 5701 : 5702 })).statusCode).toBe(204);
    expect((await request('PUT', '/cursos/999999', { plataforma: 2, id_curso_externo: 1 })).statusCode).toBe(404);
    expect((await request('PUT', `/cursos/${id}`)).statusCode).not.toBe(500);
    expect((await request('PUT', `/cursos/${id}/comisiones/3001`)).statusCode).toBe(204);
    expect((await request('PUT', `/cursos/${id}/comisiones/999`)).statusCode).toBe(404);
    expect(Array.isArray(assertJson(await request('GET', `/cursos/${id}/alumnos`), 200))).toBe(true);
    expect((await request('DELETE', `/cursos/${id}/comisiones/3001`)).statusCode).toBe(204);
    expect((await request('DELETE', `/cursos/${id}/comisiones/3001`)).statusCode).toBe(404);
    expect((await request('DELETE', `/cursos/${id}`)).statusCode).toBe(204);
    expect((await request('GET', `/cursos/${id}`)).statusCode).toBe(404);
    expect((await request('DELETE', `/cursos/${id}`)).statusCode).toBe(404);

    const comisiones = assertJson(await request('GET', '/comisiones?limit=2&con_docentes=1&con_horarios=1'), 200);
    expect(Array.isArray(comisiones)).toBe(true);
    expect((comisiones as unknown[])).toHaveLength(2);
    expect((await request('GET', '/comisiones?actividad=introduccion')).statusCode).toBe(200);
    expect(assertJson(await request('GET', '/comisiones/3001'), 200)).toEqual(expect.any(Object));
    expect((await request('GET', '/comisiones/101')).statusCode).toBe(404);
    expect((await request('GET', '/comisiones/999')).statusCode).toBe(404);
    expect(Array.isArray(assertJson(await request('GET', '/comisiones/3001/docentes'), 200))).toBe(true);
    expect((await request('GET', '/comisiones/101/docentes')).statusCode).toBe(404);
    expect((await request('GET', '/comisiones/999/docentes')).statusCode).toBe(404);
    expect((assertJson(await request('GET', '/oferta-cursos'), 200) as unknown[])).toHaveLength(3);
    expect((assertJson(await request('GET', '/oferta-cursos?inscripcion_vigente=0'), 200) as unknown[])).toHaveLength(version === 'v1' ? 1 : 3);
  }

  it('v1CubreElGrupoConEstadosYFormaDelSpec', async () => verificarGrupoCursos('v1'));

  it('v2CubreElGrupoConEstadosYFormaDelSpec', async () => verificarGrupoCursos('v2'));
});
