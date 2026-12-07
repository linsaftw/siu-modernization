/**
 * Persistencia atomica del estado de instalacion. Nunca guarda valores de
 * variables de entorno: solo nombres y mensajes sanitizados.
 */

import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import {
  ESTADOS_INSTALACION,
  normalizarVariables,
  sanitizarMensaje,
  type EstadoInstalacion,
  type RegistroInstalacion,
} from './estado.js';

export const RUTA_ESTADO_POR_DEFECTO = '.artifacts/install-state.json';
/** Variable opcional para ubicar el archivo fuera del directorio de trabajo. */
export const VARIABLE_RUTA_ESTADO = 'INSTALL_STATE_PATH';

export class EstadoCorruptoError extends Error {
  readonly id = 'ESTADO_CORRUPTO';

  constructor() {
    super('Archivo de estado de instalacion invalido; no se reescribio automaticamente');
    this.name = 'EstadoCorruptoError';
  }
}

export interface StoreInstalacion {
  readonly ruta: string;
  leer(): Promise<RegistroInstalacion | null>;
  escribir(registro: RegistroInstalacion): Promise<{ readonly escrito: boolean }>;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

export function validarRegistro(valor: unknown): RegistroInstalacion | null {
  if (!esObjeto(valor)) return null;
  const { estado, id, sha, timestamp, intentos, checkpoint, variables, mensaje } = valor;
  if (typeof estado !== 'string' || !ESTADOS_INSTALACION.includes(estado as EstadoInstalacion)) return null;
  if (id !== null && typeof id !== 'string') return null;
  if (sha !== null && typeof sha !== 'string') return null;
  if (typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))) return null;
  if (typeof intentos !== 'number' || !Number.isInteger(intentos) || intentos < 0) return null;
  if (checkpoint !== null && typeof checkpoint !== 'string') return null;
  if (!Array.isArray(variables) || !variables.every((nombre) => typeof nombre === 'string')) return null;
  if (mensaje !== null && typeof mensaje !== 'string') return null;

  return {
    estado: estado as EstadoInstalacion,
    id: id as string | null,
    sha: sha as string | null,
    timestamp,
    intentos,
    checkpoint: checkpoint as string | null,
    variables: normalizarVariables(variables as string[]),
    mensaje: sanitizarMensaje(mensaje as string | null),
  };
}

function mismoRegistro(a: RegistroInstalacion, b: RegistroInstalacion): boolean {
  return (
    a.estado === b.estado &&
    a.id === b.id &&
    a.sha === b.sha &&
    a.timestamp === b.timestamp &&
    a.intentos === b.intentos &&
    a.checkpoint === b.checkpoint &&
    a.mensaje === b.mensaje &&
    a.variables.length === b.variables.length &&
    a.variables.every((nombre, indice) => nombre === b.variables[indice])
  );
}

export function crearStore(opciones: { readonly ruta?: string | null; readonly cwd?: string } = {}): StoreInstalacion {
  const ruta = resolve(opciones.cwd ?? process.cwd(), opciones.ruta ?? RUTA_ESTADO_POR_DEFECTO);

  return {
    ruta,
    async leer(): Promise<RegistroInstalacion | null> {
      let texto: string;
      try {
        texto = await readFile(ruta, 'utf8');
      } catch (error) {
        const codigo = (error as NodeJS.ErrnoException).code;
        if (codigo === 'ENOENT') return null;
        throw error;
      }
      let crudo: unknown;
      try {
        crudo = JSON.parse(texto);
      } catch {
        throw new EstadoCorruptoError();
      }
      const registro = validarRegistro(crudo);
      if (registro === null) throw new EstadoCorruptoError();
      return registro;
    },
    async escribir(registro: RegistroInstalacion): Promise<{ readonly escrito: boolean }> {
      const valido = validarRegistro(registro);
      if (valido === null) throw new EstadoCorruptoError();
      const actual = await this.leer();
      if (actual !== null && mismoRegistro(actual, valido)) return { escrito: false };

      await mkdir(dirname(ruta), { recursive: true });
      const temporal = `${ruta}.tmp-${process.pid}-${randomUUID()}`;
      const contenido = `${JSON.stringify(valido, null, 2)}\n`;
      try {
        await writeFile(temporal, contenido, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
        await rename(temporal, ruta);
      } catch (error) {
        await unlink(temporal).catch(() => undefined);
        throw error;
      }
      return { escrito: true };
    },
  };
}
