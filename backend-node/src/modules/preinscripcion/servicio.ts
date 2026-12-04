/**
 * Casos de uso de la preinscripcion con borrador (port de PreinscripcionServicio.java, G01).
 *
 * Cada operacion corre en una transaccion PostgreSQL con un solo client (withTransaction). Las
 * escrituras toman FOR UPDATE sobre el borrador del titular: dos pestanas o dos reintentos no
 * pueden enviar dos veces ni pisar cambios ajenos.
 */
import { createHash, randomInt, timingSafeEqual, randomUUID } from 'node:crypto';
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';
import {
  BorradorNoEditable,
  actualizarPaso,
  buscar,
  buscarBorradorActivo,
  existeEnviada,
  insertarBorrador,
  listar,
  marcarEnviada,
  type BorradorRow,
  ESTADO_ENVIADA,
} from './repositorio.js';
import {
  conflicto,
  noEncontrada,
  versionDesactualizada,
  validacion,
} from './errores.js';
import {
  PASOS,
  ReglasCampos,
  ZONA_INSTITUCIONAL,
  compararClaves,
  fechaLocal,
  type Datos,
  type PasoDef,
} from './reglas.js';

export const ALGORITMO = 'SHA-256';
const ALFABETO_CODIGO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LARGO_CODIGO = 8;

export interface EstadoPaso {
  readonly clave: string;
  readonly orden: number;
  readonly completo: boolean;
  readonly pendientes: string[];
}

export interface BorradorVista {
  readonly id: string;
  readonly periodo: string;
  readonly programa: string;
  readonly estado: string;
  readonly version: number;
  readonly pasoActual: number;
  readonly creadoEn: string | null;
  readonly actualizadoEn: string | null;
  readonly enviadoEn: string | null;
  readonly campos: Datos;
  readonly pasos: EstadoPaso[];
  readonly listoParaEnviar: boolean;
}

export interface ResumenBorrador {
  readonly id: string;
  readonly periodo: string;
  readonly programa: string;
  readonly estado: string;
  readonly version: number;
  readonly pasoActual: number;
  readonly actualizadoEn: string | null;
  readonly enviadoEn: string | null;
}

export interface Verificacion {
  readonly algoritmo: string;
  readonly valor: string;
  readonly coincide: boolean;
}

export interface ConfirmacionVista {
  readonly id: string;
  readonly codigo: string;
  readonly periodo: string;
  readonly programa: string;
  readonly enviadoEn: string | null;
  readonly verificacion: Verificacion;
}

export interface EnvioRespuesta {
  readonly confirmacion: ConfirmacionVista;
  /** true cuando la preinscripcion ya estaba enviada y se devuelve la misma confirmacion. */
  readonly reenvio: boolean;
}

export interface Creacion {
  readonly borrador: BorradorVista;
  readonly creado: boolean;
}

export class ServicioPreinscripcion {
  constructor(
    private readonly pool: ConnectablePool,
    private readonly reglas: ReglasCampos,
    private readonly ahora: () => Date,
  ) {}

  crear(titular: string, periodo: string, programa: string): Promise<Creacion> {
    return withTransaction(this.pool, async (tx) => {
      if (await existeEnviada(tx, titular, periodo, programa)) {
        throw conflicto('Ya existe una preinscripción enviada para este período y programa.');
      }
      const insertados = await insertarBorrador(tx, randomUUID(), titular, periodo, programa, this.ahora());
      const borrador = await buscarBorradorActivo(tx, titular, periodo, programa);
      if (borrador === undefined) {
        throw conflicto('No fue posible abrir el borrador. Intente nuevamente.');
      }
      return { borrador: this.vista(borrador), creado: insertados === 1 };
    });
  }

  listar(titular: string): Promise<ResumenBorrador[]> {
    return withTransaction(this.pool, async (tx) => (await listar(tx, titular)).map(resumen));
  }

  obtener(titular: string, id: string): Promise<BorradorVista> {
    return withTransaction(this.pool, async (tx) => this.vista(await this.cargar(tx, titular, id, false)));
  }

  guardarPaso(
    titular: string, id: string, paso: PasoDef, version: number, campos: Datos,
  ): Promise<BorradorVista> {
    return withTransaction(this.pool, async (tx) => {
      const borrador = await this.cargar(tx, titular, id, true);
      exigirBorrador(borrador);
      exigirVersion(borrador, version);
      const cambios = this.reglas.normalizarCambios(paso, campos, borrador.datos);
      try {
        await actualizarPaso(tx, id, cambios, paso.orden, this.ahora());
      } catch (e) {
        throw e instanceof BorradorNoEditable ? conflicto(e.message) : e;
      }
      return this.vista(await this.cargar(tx, titular, id, false));
    });
  }

  /**
   * Envia el borrador. Si ya estaba enviado devuelve la misma confirmacion (reenvio idempotente)
   * sin importar la version informada.
   */
  enviar(titular: string, id: string, version: number): Promise<EnvioRespuesta> {
    return withTransaction(this.pool, async (tx) => {
      const borrador = await this.cargar(tx, titular, id, true);
      if (borrador.estado === ESTADO_ENVIADA) {
        return { confirmacion: this.confirmacion(borrador), reenvio: true };
      }
      exigirVersion(borrador, version);
      const errores = this.reglas.erroresEnvio(borrador.datos);
      if (Object.keys(errores).length > 0) {
        throw validacion(errores);
      }
      const ahora = this.ahora();
      const codigo = nuevoCodigo(fechaLocal(ahora, ZONA_INSTITUCIONAL).slice(0, 4));
      const huella = huellaDe(borrador.id, borrador.periodo, borrador.programa, codigo, borrador.datos);
      try {
        await marcarEnviada(tx, id, ahora, codigo, huella);
      } catch (e) {
        throw e instanceof BorradorNoEditable ? conflicto(e.message) : e;
      }
      return { confirmacion: this.confirmacion(await this.cargar(tx, titular, id, false)), reenvio: false };
    });
  }

  obtenerConfirmacion(titular: string, id: string): Promise<ConfirmacionVista> {
    return withTransaction(this.pool, async (tx) => {
      const borrador = await this.cargar(tx, titular, id, false);
      if (borrador.estado !== ESTADO_ENVIADA) {
        throw conflicto('La preinscripción todavía no fue enviada.');
      }
      return this.confirmacion(borrador);
    });
  }

  private async cargar(tx: TxClient, titular: string, id: string, bloquear: boolean): Promise<BorradorRow> {
    const borrador = await buscar(tx, titular, id, bloquear);
    if (borrador === undefined) {
      throw noEncontrada();
    }
    return borrador;
  }

  private confirmacion(borrador: BorradorRow): ConfirmacionVista {
    const recalculada = huellaDe(
      borrador.id, borrador.periodo, borrador.programa, borrador.codigo ?? '', borrador.datos);
    const guardada = borrador.huella ?? '';
    return {
      id: borrador.id,
      codigo: borrador.codigo ?? '',
      periodo: borrador.periodo,
      programa: borrador.programa,
      enviadoEn: borrador.enviadoEn,
      verificacion: {
        algoritmo: ALGORITMO,
        valor: guardada,
        coincide: igualesEnTiempoConstante(recalculada, guardada),
      },
    };
  }

  private vista(borrador: BorradorRow): BorradorVista {
    const pasos: EstadoPaso[] = [];
    let listo = true;
    for (const paso of PASOS) {
      const pendientes = this.reglas.pendientes(paso, borrador.datos);
      const completo = pendientes.length === 0 && Object.keys(this.reglas.erroresFormato(paso, borrador.datos)).length === 0;
      listo = listo && completo;
      pasos.push({ clave: paso.clave, orden: paso.orden, completo, pendientes });
    }
    return {
      id: borrador.id,
      periodo: borrador.periodo,
      programa: borrador.programa,
      estado: borrador.estado,
      version: borrador.version,
      pasoActual: borrador.pasoActual,
      creadoEn: borrador.creadoEn,
      actualizadoEn: borrador.actualizadoEn,
      enviadoEn: borrador.enviadoEn,
      campos: borrador.datos,
      pasos,
      listoParaEnviar: listo,
    };
  }
}

function resumen(borrador: BorradorRow): ResumenBorrador {
  return {
    id: borrador.id,
    periodo: borrador.periodo,
    programa: borrador.programa,
    estado: borrador.estado,
    version: borrador.version,
    pasoActual: borrador.pasoActual,
    actualizadoEn: borrador.actualizadoEn,
    enviadoEn: borrador.enviadoEn,
  };
}

function exigirBorrador(borrador: BorradorRow): void {
  if (borrador.estado === ESTADO_ENVIADA) {
    throw conflicto('La preinscripción ya fue enviada y no admite cambios.');
  }
}

function exigirVersion(borrador: BorradorRow, version: number): void {
  if (borrador.version !== version) {
    throw versionDesactualizada(borrador.version);
  }
}

function nuevoCodigo(anio: string): string {
  let codigo = `PRE-${anio}-`;
  for (let i = 0; i < LARGO_CODIGO; i++) {
    codigo += ALFABETO_CODIGO.charAt(randomInt(ALFABETO_CODIGO.length));
  }
  return codigo;
}

/**
 * Huella canonica: id, periodo, programa, codigo y datos en orden de clave, un renglon por campo.
 * Igual que PreinscripcionServicio.huella en Java (String.valueOf de cada valor).
 */
export function huellaDe(
  id: string, periodo: string, programa: string, codigo: string, datos: Datos,
): string {
  let canonico = `id=${id}\nperiodo=${periodo}\nprograma=${programa}\ncodigo=${codigo}\n`;
  const claves = Object.keys(datos).sort(compararClaves);
  for (const clave of claves) {
    canonico += `${clave}=${String(datos[clave])}\n`;
  }
  return createHash('sha256').update(canonico, 'utf8').digest('hex');
}

function igualesEnTiempoConstante(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
