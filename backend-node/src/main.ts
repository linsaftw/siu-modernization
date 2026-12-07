import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ConfigError, loadConfig, type AppConfig } from './platform/config/index.js';
import { createPool } from './platform/db/pool.js';
import type { PoolPlataforma } from './platform/http/server.js';
import { buildServer, type BuildServerOptions } from './platform/http/server.js';
import { createShutdown, type ShutdownDeps } from './platform/http/shutdown.js';
import { credencialesDesdeEntorno } from './modules/compat/auth/basic.js';
import { registrarFalloConfig } from './platform/instalacion/arranque.js';
import {
  crearStore,
  EstadoCorruptoError,
  VARIABLE_RUTA_ESTADO,
  type StoreInstalacion,
} from './platform/instalacion/store.js';

export interface ServidorParaArranque {
  readonly log: ShutdownDeps['log'];
  listen(opciones: { readonly host: string; readonly port: number }): Promise<unknown>;
  close(): Promise<undefined>;
}

export interface ArranqueDeps {
  /** Inyectable para pruebas; por defecto loadConfig(process.env). */
  readonly cargarConfig?: () => AppConfig;
  readonly crearPool?: (database: AppConfig['database']) => PoolPlataforma & { end(): Promise<void> };
  readonly construirServidor?: (opciones: BuildServerOptions) => ServidorParaArranque;
  readonly crearCierre?: (deps: ShutdownDeps) => (signal: string) => Promise<void>;
  readonly alRegistrarSenales?: (registrar: (signal: string) => void) => void;
  readonly store?: StoreInstalacion;
  readonly ahora?: () => string;
  readonly escribir?: (linea: string) => void;
  readonly salir?: (codigo: number) => void;
}

function escribirDiag(linea: string): void {
  process.stderr.write(`${JSON.stringify(linea)}\n`);
}

/**
 * Valida la configuracion ANTES de crear el pool o el servidor. Un ConfigError
 * se persiste como estado recuperable y termina con codigo 2, sin stack ni DSN.
 */
export async function arrancar(deps: ArranqueDeps = {}): Promise<void> {
  const rutaEstado = process.env[VARIABLE_RUTA_ESTADO];
  const store = deps.store ?? crearStore(rutaEstado === undefined ? {} : { ruta: rutaEstado });
  const escribir = deps.escribir ?? escribirDiag;
  const salir = deps.salir ?? ((codigo: number): void => { process.exit(codigo); });
  const cargarConfig = deps.cargarConfig ?? ((): AppConfig => loadConfig());
  const ahora = deps.ahora;

  let config: AppConfig;
  try {
    config = cargarConfig();
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    const fallo = await registrarFalloConfig(error.issues, {
      store,
      ...(ahora === undefined ? {} : { ahora }),
    });
    const diagnostico = {
      level: 'fatal',
      msg: 'configuracion invalida; arranque detenido',
      id: fallo.id,
      estado: fallo.registro.estado,
      variables: fallo.registro.variables,
      mensaje: fallo.mensaje,
      accion: fallo.repetido
        ? 'Error ya registrado: no se reintenta automaticamente; corrija la configuracion y reinicie.'
        : 'Corrija las variables indicadas y reinicie el servicio.',
    };
    escribir(`${JSON.stringify(diagnostico)}\n`);
    salir(2);
    return;
  }

  const crearPoolDep = deps.crearPool ?? createPool;
  const pool = crearPoolDep(config.database);

  const construir = deps.construirServidor ?? ((opciones: BuildServerOptions): ServidorParaArranque => buildServer(opciones));
  const app = construir({
    config,
    pool,
    compat: {
      credenciales: credencialesDesdeEntorno(process.env),
      tenantId: process.env['COMPAT_TENANT_ID'] ?? 'DEMO-UNIV',
    },
  });

  const crearCierre = deps.crearCierre ?? ((opciones: ShutdownDeps) => createShutdown(opciones));
  const shutdown = crearCierre({
    // Fastify sobrecarga close(); el arranque solo usa la variante sin argumentos.
    app: app as unknown as ShutdownDeps['app'],
    pool,
    timeoutMs: config.shutdownTimeoutMs,
    log: app.log,
  });

  const registrarSenales =
    deps.alRegistrarSenales ??
    ((registrar: (signal: string) => void): void => {
      process.once('SIGTERM', () => registrar('SIGTERM'));
      process.once('SIGINT', () => registrar('SIGINT'));
    });
  registrarSenales((signal: string) => void shutdown(signal));

  await app.listen({ host: config.host, port: config.port });
}

/** Compara contra el realpath: un symlink en argv[1] no debe impedir el arranque. */
export function esMismoArchivo(importUrl: string, archivo: string | undefined): boolean {
  if (archivo === undefined || archivo === '') return false;
  let ruta = archivo;
  try {
    ruta = realpathSync(archivo);
  } catch {
    // Ruta inexistente: se compara tal cual; el caller decidira si falla cerrado.
  }
  return importUrl === pathToFileURL(ruta).href;
}

function esEntradaPrincipal(): boolean {
  return esMismoArchivo(import.meta.url, process.argv[1]);
}

if (esEntradaPrincipal()) {
  void arrancar().catch((error: unknown): void => {
    const corrupto = error instanceof EstadoCorruptoError;
    escribirDiag(`${JSON.stringify({
      level: 'fatal',
      msg: 'startup failed',
      id: corrupto ? error.id : 'ERR_ARRANQUE',
      errorName: error instanceof Error ? error.name : 'unknown',
      mensaje: corrupto
        ? 'El archivo de estado es invalido; no se sobrescribio. Corrijalo o retire la ruta configurada antes de reiniciar.'
        : 'No se pudo iniciar el servicio; revise permisos, rutas y archivo de estado.',
    })}\n`);
    process.exitCode = corrupto ? 2 : 1;
  });
}
