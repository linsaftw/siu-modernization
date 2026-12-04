/**
 * Contratos Guarani: equivalences de GuaraniContratoCompatIntegracionTest y
 * GuaraniCertificadosContratoIntegracionTest sobre los specs sinteticos del repo.
 * Los specs son docs/inventory/specs/guarani_v1.json y guarani_v2.json (oraculo Java).
 */
import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compatPlugin } from '../../src/modules/compat/index.js';
import { OPERACIONES_GUARANI } from '../../src/modules/compat/operaciones.js';
import type { ConnectablePool } from '../../src/platform/db/pool.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const RUTA_CERTIFICADO = '/alumnos/{alumno}/certificados/{certificado}';
const VERBOS = ['get', 'post', 'put', 'delete'] as const;

type Spec = {
  paths: Record<string, Record<string, unknown>>;
  definitions?: Record<string, { properties?: Record<string, { type?: string }> }>;
};

function leerSpec(version: 'v1' | 'v2'): Spec {
  return JSON.parse(
    readFileSync(path.join(RAIZ, 'docs', 'inventory', 'specs', `guarani_${version}.json`), 'utf8'),
  ) as Spec;
}

/** Claves "version METODO /guarani/rest/<version><path>" derivadas del spec, igual que GuaraniPrueba. */
function operacionesDelSpec(version: 'v1' | 'v2'): Set<string> {
  const claves = new Set<string>();
  for (const [ruta, metodos] of Object.entries(leerSpec(version).paths)) {
    for (const verbo of VERBOS) {
      if (verbo in metodos) {
        claves.add(`${version} ${verbo.toUpperCase()} /guarani/rest/${version}${ruta}`);
      }
    }
  }
  return claves;
}

const poolSinFilas: ConnectablePool = {
  connect: async () => ({
    query: async () => ({ rows: [], rowCount: 0 }),
    release: () => undefined,
  }),
};

describe('compat contra los specs v1 y v2 (oraculo Java)', () => {
  it('laTablaGeneradaCoincideConLosDosSpecs', () => {
    const enSpec = new Set([...operacionesDelSpec('v1'), ...operacionesDelSpec('v2')]);
    const enTabla = new Set(
      OPERACIONES_GUARANI.map((o) => `${o.version} ${o.metodo} ${o.ruta}`),
    );
    expect(enSpec.size).toBe(83);
    expect(OPERACIONES_GUARANI).toHaveLength(83);
    expect([...enSpec].sort()).toEqual([...enTabla].sort());
  });

  it('elAdaptadorNoExponeRutasFueraDelSpec', async () => {
    const app = Fastify({ logger: false });
    await app.register(compatPlugin, {
      pool: poolSinFilas,
      credenciales: { usuario: 'demo-usuario', clave: 'demo-clave' },
      tenantId: 'demo',
    });
    try {
      const r = await app.inject({ method: 'GET', url: '/guarani/rest/v1/alumnos/x/y/z' });
      expect(r.statusCode).toBe(404);
      expect((r.json() as { codigo?: string }).codigo).toBe('COMPAT_RUTA_NO_EXISTE');
    } finally {
      await app.close();
    }
  });

  it('ambosSpecsDeclaranLaOperacionConEsquemaCumpleCondiciones', () => {
    for (const version of ['v1', 'v2'] as const) {
      const spec = leerSpec(version);
      const get = spec.paths[RUTA_CERTIFICADO]?.['get'] as
        | { responses?: Record<string, { schema?: { $ref?: string } }> }
        | undefined;
      expect(get?.responses?.['200']?.schema?.$ref, version).toBe('#/definitions/AlumnoCertificado');
      const propiedad = spec.definitions?.['AlumnoCertificado']?.properties?.['cumple_condiciones'];
      expect(propiedad?.type, version).toBe('boolean');
    }
  });
});
