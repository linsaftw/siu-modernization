import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfigError, type AppConfig } from '../../src/platform/config/index.js';
import { arrancar, type ArranqueDeps } from '../../src/main.js';
import { idErrorConfig } from '../../src/platform/instalacion/arranque.js';
import {
  crearEstadoInicial,
  transicion,
} from '../../src/platform/instalacion/estado.js';
import { crearStore, RUTA_ESTADO_POR_DEFECTO, type StoreInstalacion } from '../../src/platform/instalacion/store.js';
import { testConfig } from '../helpers/config.js';

const SECRETO = 'postgres://demo:clave-no-imprimir@127.0.0.1:5432/demo';
const ISSUES = ["(raiz): must have required property 'DATABASE_URL'"];

interface Eventos {
  readonly lineas: string[];
  readonly salidas: number[];
  pool: number;
  servidor: number;
  escuchas: number;
}

let directorio: string;
let store: StoreInstalacion;

beforeEach(async () => {
  directorio = await mkdtemp(join(tmpdir(), 'b3w04-arranque-'));
  store = crearStore({ cwd: directorio });
});

afterEach(async () => {
  await rm(directorio, { recursive: true, force: true });
});

function depsPara(cargarConfig: () => AppConfig): { deps: ArranqueDeps; eventos: Eventos } {
  const lineas: string[] = [];
  const salidas: number[] = [];
  const eventos: Eventos = { lineas, salidas, pool: 0, servidor: 0, escuchas: 0 };
  const deps: ArranqueDeps = {
    store,
    cargarConfig,
    ahora: () => '2026-12-07T00:00:00.000Z',
    escribir: (linea: string) => { lineas.push(linea); },
    salir: (codigo: number) => { salidas.push(codigo); },
    alRegistrarSenales: () => undefined,
    crearPool: () => {
      eventos.pool += 1;
      return {
        connect: async () => { throw new Error('sin base de datos en esta prueba'); },
        query: async () => ({ rows: [] }),
        end: async () => undefined,
      };
    },
    construirServidor: () => {
      eventos.servidor += 1;
      return {
        log: { info: () => undefined, error: () => undefined },
        listen: async () => { eventos.escuchas += 1; return undefined; },
        close: async () => undefined,
      };
    },
    crearCierre: () => async () => undefined,
  };
  return { deps, eventos };
}

describe('B3-W04: arranque con configuracion invalida', () => {
  it('valida antes de crear pool o servidor, persiste estado y sale con codigo 2', async () => {
    const { deps, eventos } = depsPara(() => { throw new ConfigError(ISSUES); });

    await arrancar(deps);

    expect(eventos.salidas).toEqual([2]);
    expect(eventos.pool).toBe(0);
    expect(eventos.servidor).toBe(0);
    expect(eventos.escuchas).toBe(0);

    const estado = JSON.parse(await readFile(join(directorio, RUTA_ESTADO_POR_DEFECTO), 'utf8'));
    expect(estado).toMatchObject({
      estado: 'NEEDS_CONFIG',
      id: idErrorConfig(ISSUES),
      intentos: 1,
      variables: ['DATABASE_URL'],
    });

    const diagnostico = eventos.lineas.join('');
    expect(diagnostico).toContain(idErrorConfig(ISSUES));
    expect(diagnostico).toContain('configuracion invalida');
    expect(diagnostico).not.toContain('stack');
    expect(diagnostico).not.toContain(SECRETO);
    expect(diagnostico).not.toContain('postgres://');
  });

  it('un segundo arranque con el mismo error no reescribe el archivo', async () => {
    const primero = depsPara(() => { throw new ConfigError(ISSUES); });
    await arrancar(primero.deps);
    const ruta = join(directorio, RUTA_ESTADO_POR_DEFECTO);
    const antes = await readFile(ruta, 'utf8');

    const segundo = depsPara(() => { throw new ConfigError(ISSUES); });
    await arrancar(segundo.deps);

    expect(segundo.eventos.salidas).toEqual([2]);
    expect(segundo.eventos.lineas.join('')).toContain('no se reintenta automaticamente');
    expect(JSON.parse(antes).intentos).toBe(JSON.parse(await readFile(ruta, 'utf8')).intentos);
    expect(await readFile(ruta, 'utf8')).toBe(antes);
  });

  it('un RECOVERABLE_ERROR previo con el mismo ID bloquea el reintento ciego', async () => {
    const id = idErrorConfig(ISSUES);
    const comprobando = transicion(crearEstadoInicial(() => '2026-12-07T00:00:00.000Z'), 'CHECKING').registro;
    await store.escribir(transicion(comprobando, 'RECOVERABLE_ERROR', {
      id,
      checkpoint: 'migracion-pendiente',
      mensaje: 'Migracion interrumpida; requiere reanudacion explicita',
      ahora: () => '2026-12-07T00:00:00.000Z',
    }).registro);
    const ruta = join(directorio, RUTA_ESTADO_POR_DEFECTO);
    const antes = await readFile(ruta, 'utf8');

    const { deps, eventos } = depsPara(() => { throw new ConfigError(ISSUES); });
    await arrancar(deps);

    expect(eventos.salidas).toEqual([2]);
    expect(eventos.pool).toBe(0);
    expect(eventos.lineas.join('')).toContain('no se reintenta automaticamente');
    expect(await readFile(ruta, 'utf8')).toBe(antes);
  });
});

describe('B3-W04: arranque normal', () => {
  it('con configuracion valida arranca sin tocar el archivo de estado', async () => {
    const { deps, eventos } = depsPara(() => testConfig());

    await arrancar(deps);

    expect(eventos.pool).toBe(1);
    expect(eventos.servidor).toBe(1);
    expect(eventos.escuchas).toBe(1);
    expect(eventos.salidas).toEqual([]);
    expect(eventos.lineas).toEqual([]);
    expect(await store.leer()).toBeNull();
  });
});
