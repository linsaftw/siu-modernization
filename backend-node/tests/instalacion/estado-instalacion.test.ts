import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  crearEstadoInicial,
  ESTADOS_INSTALACION,
  normalizarVariables,
  sanitizarMensaje,
  transicion,
  TransicionInvalidaError,
  type RegistroInstalacion,
} from '../../src/platform/instalacion/estado.js';
import {
  crearStore,
  EstadoCorruptoError,
  RUTA_ESTADO_POR_DEFECTO,
  type StoreInstalacion,
} from '../../src/platform/instalacion/store.js';
import {
  idErrorConfig,
  registrarFalloConfig,
  variablesDeIssues,
} from '../../src/platform/instalacion/arranque.js';

const AHORA = (): string => '2026-12-07T00:00:00.000Z';
const SECRETO = 'postgres://demo:clave-super-secreta@127.0.0.1:5432/demo';

let directorio: string;
let store: StoreInstalacion;

beforeEach(async () => {
  directorio = await mkdtemp(join(tmpdir(), 'b3w04-estado-'));
  store = crearStore({ cwd: directorio });
});

afterEach(async () => {
  await rm(directorio, { recursive: true, force: true });
});

describe('B3-W04: maquina de estados', () => {
  it('contiene todos los estados exigidos por el mandato', () => {
    expect([...ESTADOS_INSTALACION]).toEqual([
      'BOOTSTRAP',
      'NEEDS_CONFIG',
      'CHECKING',
      'READY_TO_INSTALL',
      'READY_TO_UPGRADE',
      'APPLYING',
      'READY',
      'RECOVERABLE_ERROR',
      'INCOMPATIBLE',
      'SECURITY_BLOCKED',
    ]);
  });

  it('rechaza transiciones no declaradas con ID estable', () => {
    const comprobando = transicion(crearEstadoInicial(AHORA), 'CHECKING', { ahora: AHORA }).registro;
    const instalando = transicion(comprobando, 'READY_TO_INSTALL', { ahora: AHORA }).registro;
    const aplicando = transicion(instalando, 'APPLYING', { checkpoint: 'cp-1', ahora: AHORA }).registro;
    const listo = transicion(aplicando, 'READY', { ahora: AHORA }).registro;
    expect(() => transicion(listo, 'APPLYING')).toThrow(TransicionInvalidaError);
    try {
      transicion(listo, 'APPLYING');
    } catch (error) {
      expect((error as TransicionInvalidaError).id).toBe('ESTADO_TRANSICION_INVALIDA');
    }
  });

  it('una transicion repetida no cambia el registro ni incrementa intentos', () => {
    const inicial = crearEstadoInicial(AHORA);
    const primero = transicion(inicial, 'NEEDS_CONFIG', { id: 'CFG-abc', ahora: AHORA });
    expect(primero).toMatchObject({ cambio: true, efecto: false });
    expect(primero.registro.intentos).toBe(1);

    const repetido = transicion(primero.registro, 'NEEDS_CONFIG', { id: 'CFG-abc', ahora: AHORA });
    expect(repetido.cambio).toBe(false);
    expect(repetido.efecto).toBe(false);
    expect(repetido.registro).toBe(primero.registro);
    expect(repetido.registro.intentos).toBe(1);
  });

  it('un checkpoint solo produce efecto la primera vez', () => {
    const inicial = crearEstadoInicial(AHORA);
    const comprobando = transicion(inicial, 'CHECKING', { ahora: AHORA }).registro;
    const listo = transicion(comprobando, 'READY_TO_UPGRADE', { ahora: AHORA }).registro;
    const primero = transicion(listo, 'APPLYING', { checkpoint: 'cp-1', ahora: AHORA });
    expect(primero.efecto).toBe(true);

    const repetido = transicion(primero.registro, 'APPLYING', { checkpoint: 'cp-1', ahora: AHORA });
    expect(repetido.cambio).toBe(false);
    expect(repetido.efecto).toBe(false);

    const otro = transicion(primero.registro, 'APPLYING', { checkpoint: 'cp-2', ahora: AHORA });
    expect(otro.efecto).toBe(true);
    expect(otro.registro.intentos).toBe(primero.registro.intentos + 1);
  });

  it('sanitiza mensajes y conserva solo nombres de variables', () => {
    expect(sanitizarMensaje(`Conexion ${SECRETO} password=${'clave'} Bearer abc123`)).not.toContain(SECRETO);
    expect(sanitizarMensaje(`Conexion ${SECRETO} password=${'clave'} Bearer abc123`)).not.toContain('abc123');
    expect(normalizarVariables(['DATABASE_URL', 'port', 'DATABASE_URL', 'DB_POOL_MAX'])).toEqual([
      'DATABASE_URL',
      'DB_POOL_MAX',
    ]);
  });
});

describe('B3-W04: persistencia atomica', () => {
  it('escribe JSON con todos los campos y sin archivos temporales', async () => {
    const registro: RegistroInstalacion = transicion(crearEstadoInicial(AHORA), 'CHECKING', {
      sha: 'sha256-abc',
      checkpoint: 'cp-1',
      ahora: AHORA,
    }).registro;
    expect(await store.escribir(registro)).toEqual({ escrito: true });

    const ruta = join(directorio, RUTA_ESTADO_POR_DEFECTO);
    const texto = await readFile(ruta, 'utf8');
    expect(JSON.parse(texto)).toEqual({
      estado: 'CHECKING',
      id: null,
      sha: 'sha256-abc',
      timestamp: AHORA(),
      intentos: 1,
      checkpoint: 'cp-1',
      variables: [],
      mensaje: null,
    });
    expect((await readdir(directorio)).filter((nombre) => nombre.includes('.tmp-'))).toEqual([]);
    expect(await store.escribir(registro)).toEqual({ escrito: false });
  });

  it('falla cerrado ante un archivo corrupto sin revelar su contenido', async () => {
    await store.escribir(crearEstadoInicial(AHORA));
    await writeFile(join(directorio, RUTA_ESTADO_POR_DEFECTO), `${SECRETO}\n`, 'utf8');
    await expect(store.leer()).rejects.toMatchObject({ id: 'ESTADO_CORRUPTO' });
    await expect(store.leer()).rejects.toBeInstanceOf(EstadoCorruptoError);
  });
});

describe('B3-W04: error de configuracion y reintento', () => {
  const issues = ["(raiz): must have required property 'DATABASE_URL'"];

  it('guarda ID, nombres de variables y mensaje, sin secretos', async () => {
    const resultado = await registrarFalloConfig(issues, { store, ahora: AHORA });
    expect(resultado.estado).toBe('NEEDS_CONFIG');
    expect(resultado.id).toBe(idErrorConfig(issues));
    expect(resultado.escrito).toBe(true);
    expect(resultado.registro.variables).toEqual(['DATABASE_URL']);

    const texto = await readFile(join(directorio, RUTA_ESTADO_POR_DEFECTO), 'utf8');
    expect(texto).not.toContain(SECRETO);
    expect(texto).toContain(resultado.id);
  });

  it('con el mismo ID no reescribe ni incrementa intentos', async () => {
    const primero = await registrarFalloConfig(issues, { store, ahora: AHORA });
    const ruta = join(directorio, RUTA_ESTADO_POR_DEFECTO);
    const antes = await readFile(ruta, 'utf8');

    const segundo = await registrarFalloConfig(issues, { store, ahora: AHORA });
    expect(segundo.repetido).toBe(true);
    expect(segundo.escrito).toBe(false);
    expect(segundo.registro.intentos).toBe(primero.registro.intentos);
    expect(await readFile(ruta, 'utf8')).toBe(antes);
  });

  it('un error distinto produce otro ID y una nueva escritura', async () => {
    const primero = await registrarFalloConfig(issues, { store, ahora: AHORA });
    const otros = ["PORT: debe ser entero", "HOST: debe tener longitud minima 1"];
    const segundo = await registrarFalloConfig(otros, { store, ahora: AHORA });
    expect(segundo.id).not.toBe(primero.id);
    expect(segundo.estado).toBe('SECURITY_BLOCKED');
    expect(segundo.escrito).toBe(true);
    expect(variablesDeIssues(otros)).toEqual(['HOST', 'PORT']);
  });

  it('un RECOVERABLE_ERROR con el mismo ID no se reintenta', async () => {
    const id = idErrorConfig(issues);
    const comprobando = transicion(crearEstadoInicial(AHORA), 'CHECKING', { ahora: AHORA }).registro;
    const recuperable = transicion(comprobando, 'RECOVERABLE_ERROR', {
      id,
      checkpoint: 'migracion-1',
      mensaje: `Fallo previo con ${SECRETO}`,
      ahora: AHORA,
    }).registro;
    await store.escribir(recuperable);

    const resultado = await registrarFalloConfig(issues, { store, ahora: AHORA });
    expect(resultado.repetido).toBe(true);
    expect(resultado.escrito).toBe(false);
    expect(resultado.registro.estado).toBe('RECOVERABLE_ERROR');
    const texto = await readFile(join(directorio, RUTA_ESTADO_POR_DEFECTO), 'utf8');
    expect(texto).not.toContain(SECRETO);
  });
});
