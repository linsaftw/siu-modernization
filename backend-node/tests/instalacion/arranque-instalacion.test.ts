import { readFile, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esMismoArchivo } from '../../src/main.js';
import type { PoolPlataforma } from '../../src/platform/http/server.js';
import {
  buildServer,
  evaluarMigraciones,
  leerVersionesCanonicas,
  MANIFIESTO_MIGRACIONES,
  READY_PATH,
} from '../../src/platform/http/server.js';
import { testConfig } from '../helpers/config.js';

const compose = () => readFile(new URL('../../../docker-compose.yml', import.meta.url), 'utf8');
const demoScript = () => readFile(new URL('../../../scripts/dev.sh', import.meta.url), 'utf8');
const seedScript = () => readFile(new URL('../../../scripts/seed-demo.sh', import.meta.url), 'utf8');
const dockerfile = () => readFile(new URL('../../Dockerfile', import.meta.url), 'utf8');

const temporales: string[] = [];
afterEach(async () => {
  await Promise.all(temporales.splice(0).map((directorio) => rm(directorio, { recursive: true, force: true })));
});

function versionesCanonicas(): string[] {
  return MANIFIESTO_MIGRACIONES.ok ? MANIFIESTO_MIGRACIONES.versiones.map(String) : [];
}

function poolConHistorial(versiones: readonly string[]): PoolPlataforma {
  return {
    connect: async () => {
      throw new Error('pool falso: el test no abre conexiones');
    },
    query: async () => ({ rows: versiones.map((version) => ({ version })) }),
  };
}

describe('B3-W01C: /ready valida el conjunto de migraciones', () => {
  it('rechaza un historial con una sola version aunque el pool responda', async () => {
    expect(versionesCanonicas().length).toBeGreaterThan(1);
    const app = buildServer({ config: testConfig(), logging: false, pool: poolConHistorial(['100']) });
    try {
      const respuesta = await app.inject({ method: 'GET', url: READY_PATH });
      expect(respuesta.statusCode).toBe(503);
      expect(respuesta.json()).toMatchObject({ id: 'ERR_MIGRACIONES_INCOMPLETAS', estado: 'no-listo' });
      expect(respuesta.json().faltantes.length).toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });

  it('acepta el conjunto completo', async () => {
    const app = buildServer({
      config: testConfig(),
      logging: false,
      pool: poolConHistorial(versionesCanonicas()),
    });
    try {
      const respuesta = await app.inject({ method: 'GET', url: READY_PATH });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toMatchObject({
        estado: 'ok',
        migraciones: { total: versionesCanonicas().length },
      });
    } finally {
      await app.close();
    }
  });

  it('sin filas de historial no hay ready', () => {
    expect(evaluarMigraciones([])).toEqual({ listo: false, id: 'ERR_MIGRACIONES_AUSENTES', motivo: 'sin migraciones aplicadas' });
  });

  it('versiones faltantes se reportan aunque el conteo coincida', () => {
    const manifiesto = { ok: true as const, versiones: [100, 200, 300] };
    const decision = evaluarMigraciones(['100', '200', '200'], manifiesto);
    expect(decision.listo).toBe(false);
    expect(decision.id).toBe('ERR_MIGRACIONES_DUPLICADAS');
    expect(evaluarMigraciones(['100', '200'], manifiesto)).toMatchObject({
      id: 'ERR_MIGRACIONES_INCOMPLETAS',
      faltantes: [300],
    });
  });

  it('duplicados en el historial se rechazan', () => {
    const decision = evaluarMigraciones(['100', '100', '200'], { ok: true, versiones: [100, 200] });
    expect(decision).toMatchObject({ listo: false, id: 'ERR_MIGRACIONES_DUPLICADAS', duplicados: [100] });
  });
});

describe('B3-W01C: manifiesto ilegible cierra el ready', () => {
  it('ruta inexistente o JSON roto devuelve el ID accionable', async () => {
    expect(leerVersionesCanonicas('/no/existe/manifest.sha256.json')).toMatchObject({
      ok: false,
      id: 'ERR_MANIFIESTO_MIGRACIONES',
    });
    const directorio = await mkdtemp(join(tmpdir(), 'siu-manifiesto-'));
    temporales.push(directorio);
    const roto = join(directorio, 'manifest.sha256.json');
    await writeFile(roto, '{ no es json');
    const resultado = leerVersionesCanonicas(roto);
    expect(resultado).toMatchObject({ ok: false, id: 'ERR_MANIFIESTO_MIGRACIONES' });
    expect(evaluarMigraciones(['100'], resultado).listo).toBe(false);
  });

  it('versiones duplicadas en el manifiesto cierran el ready', async () => {
    const directorio = await mkdtemp(join(tmpdir(), 'siu-manifiesto-'));
    temporales.push(directorio);
    const ruta = join(directorio, 'manifest.sha256.json');
    await writeFile(ruta, JSON.stringify([{ file: 'V100__a.sql' }, { file: 'V100__b.sql' }]));
    expect(leerVersionesCanonicas(ruta)).toMatchObject({
      ok: false,
      id: 'ERR_MANIFIESTO_MIGRACIONES',
    });
  });
});

describe('B3-W01C: entrypoint del contenedor', () => {
  it('CMD usa la ruta absoluta del realpath y esMismoArchivo tolera symlinks', async () => {
    expect(await dockerfile()).toContain('CMD ["node", "/app/backend-node/dist/main.js"]');
    const directorio = await mkdtemp(join(tmpdir(), 'siu-entrypoint-'));
    temporales.push(directorio);
    const real = join(directorio, 'main.js');
    const enlace = join(directorio, 'dist-link.js');
    await writeFile(real, '// sintetico');
    await symlink(real, enlace);
    const importUrl = pathToFileURL(real).href;
    expect(esMismoArchivo(importUrl, enlace)).toBe(true);
    expect(esMismoArchivo(importUrl, '/app/dist/main.js')).toBe(false);
    expect(esMismoArchivo(importUrl, undefined)).toBe(false);
  });
});

describe('B3-W01C: orden de arranque declarado en compose y scripts', () => {
  it('el migrador one-shot termina con exito antes de que app pueda estar healthy', async () => {
    const texto = await compose();
    expect(texto).toMatch(/entrypoint:\s*\["node",\s*"scripts\/db\/migrar\.mjs"\]/);
    expect(texto).toMatch(/migracion:\s*\n\s+condition: service_completed_successfully/);
    const bloqueApp = texto.slice(texto.indexOf('  app:'), texto.indexOf('  oraculo:'));
    expect(bloqueApp).toContain(`fetch('http://127.0.0.1:8080${READY_PATH}')`);
    expect(bloqueApp).not.toContain(`fetch('http://127.0.0.1:8080/api/demo/v1/health')`);
  });

  it('demo comprueba /ready antes de sembrar y el seed valida el conjunto de versiones', async () => {
    const dev = await demoScript();
    const comprobacion = dev.indexOf('demo_ready || return 1');
    const siembra = dev.indexOf('scripts/seed-demo.sh');
    expect(comprobacion).toBeGreaterThan(-1);
    expect(siembra).toBeGreaterThan(comprobacion);

    const seed = await seedScript();
    const guardia = seed.indexOf('No se siembra');
    const historialSeed = seed.indexOf('CREATE TABLE IF NOT EXISTS public.demo_seed_history');
    expect(guardia).toBeGreaterThan(-1);
    expect(guardia).toBeLessThan(historialSeed);
    expect(seed).toContain('evaluarMigraciones');
    expect(seed).toContain('scripts/db/migrar.mjs');
  });

  it('healthcheck usa el cliente HTTP real con fetch simulado y falla si /ready no es 200', async () => {
    const texto = await compose();
    const expresion = texto.match(/test: \["CMD", "node", "-e", "(.+?)"\]/)?.[1];
    expect(expresion).toBeTypeOf('string');
    expect(expresion).toContain(READY_PATH);

    const fetchSimulado = vi.fn(async () => ({ ok: false, status: 503 }));
    vi.stubGlobal('fetch', fetchSimulado);
    const codigos: number[] = [];
    const salida = vi.spyOn(process, 'exit').mockImplementation(((codigo?: number) => {
      codigos.push(codigo ?? 0);
    }) as never);
    try {
      await import(`data:text/javascript,${encodeURIComponent(expresion as string)}`);
      expect(codigos).toEqual([1]);
      expect(fetchSimulado).toHaveBeenCalledWith(`http://127.0.0.1:8080${READY_PATH}`);
    } finally {
      salida.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
