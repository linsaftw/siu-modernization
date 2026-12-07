// Declaracion del script operativo scripts/db/migrar.mjs, importado por el test de guardia.
// El script es JS sin tipos y no se puede editar desde este paquete (ownership B3-W02).
declare module '*/migrar.mjs' {
  export interface ResumenRiesgo {
    enRiesgo: boolean;
    tablas: string[];
    sinTenant: string[];
  }

  export interface ConsultaConteos {
    sql: string;
    parametros: string[];
  }

  export interface BackupVerificado {
    ok: boolean;
    motivo?: string;
    ruta?: string;
    bytes?: number;
    formato?: 'custom' | 'plain';
    sha256?: string;
  }

  export interface Autorizacion {
    autorizado: boolean;
    motivo?: string;
    origen?: 'SIU_MIGRAR_CONFIRM' | 'CONFIRM';
    backup?: BackupVerificado;
  }

  export interface ClienteGuardado {
    query(sql: string, parametros?: unknown): Promise<unknown>;
    release?(): Promise<void> | void;
  }

  export interface MigracionGuardada {
    version: number;
    sql: string;
  }

  export const CODIGO_BLOQUEO: number;
  export const TOKEN_CONFIRMACION: string;
  export const TABLAS_PROTEGIDAS: readonly string[];

  export function evaluarRiesgo(
    conteos?: Readonly<Record<string, unknown>>,
    columnasPorTabla?: ReadonlyMap<string, boolean>,
  ): ResumenRiesgo;

  export function construirQueryConteos(tablas?: readonly string[]): ConsultaConteos;

  export function mensajeBloqueo(resumen: ResumenRiesgo): string;

  export function verificarBackup(ruta: string): Promise<BackupVerificado>;

  export function leerAutorizacion(entorno?: Readonly<Record<string, string | undefined>>): Promise<Autorizacion>;

  export function lineaAuditoria(resumen: ResumenRiesgo, autorizacion: Autorizacion, fecha?: string): string;

  export function clienteConGuardia(
    cliente: ClienteGuardado,
    migrations: readonly MigracionGuardada[],
    verificar: () => Promise<unknown> | unknown,
  ): ClienteGuardado;
}
