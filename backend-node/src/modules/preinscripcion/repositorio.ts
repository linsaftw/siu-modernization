/**
 * Acceso a preinscripcion_borrador (port de BorradorRepositorio.java). Todas las consultas van
 * parametrizadas y reciben el client de la transaccion: el servicio las llama dentro de
 * withTransaction, con el mismo client.
 *
 * Los instantes salen de SQL como texto UTC con microsegundos (to_char), igual que el modulo
 * inscripcion, para no perder precision en Date.
 */
import type { TxClient } from '../../platform/db/pool.js';
import type { Datos } from './reglas.js';

export const ESTADO_BORRADOR = 'BORRADOR';
export const ESTADO_ENVIADA = 'ENVIADA';

export interface BorradorRow {
  readonly id: string;
  readonly titular: string;
  readonly periodo: string;
  readonly programa: string;
  readonly estado: string;
  readonly pasoActual: number;
  readonly datos: Datos;
  readonly version: number;
  /** Instantes UTC "YYYY-MM-DDTHH:MM:SS[.ffffff]Z" o null. */
  readonly creadoEn: string | null;
  readonly actualizadoEn: string | null;
  readonly enviadoEn: string | null;
  readonly codigo: string | null;
  readonly huella: string | null;
}

interface FilaSql {
  id: string;
  titular: string;
  periodo_codigo: string;
  programa_codigo: string;
  estado: string;
  paso_actual: number;
  datos: Datos;
  version: string | number;
  creado_en: string | null;
  actualizado_en: string | null;
  enviado_en: string | null;
  confirmacion_codigo: string | null;
  verificacion_sha256: string | null;
}

const instante = (columna: string): string =>
  `to_char(${columna} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ${columna}`;

const SELECCION = `
  SELECT id, titular, periodo_codigo, programa_codigo, estado, paso_actual, datos, version,
         ${instante('creado_en')}, ${instante('actualizado_en')}, ${instante('enviado_en')},
         confirmacion_codigo, verificacion_sha256
    FROM preinscripcion_borrador`;

type Query = (texto: string, valores: readonly unknown[]) => Promise<{ rows: FilaSql[]; rowCount: number | null }>;

function consultar(tx: TxClient): Query {
  return async (texto, valores) => (await tx.query(texto, valores)) as { rows: FilaSql[]; rowCount: number | null };
}

function mapear(fila: FilaSql): BorradorRow {
  return {
    id: fila.id,
    titular: fila.titular,
    periodo: fila.periodo_codigo,
    programa: fila.programa_codigo,
    estado: fila.estado,
    pasoActual: Number(fila.paso_actual),
    datos: fila.datos,
    version: Number(fila.version),
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en,
    enviadoEn: fila.enviado_en,
    codigo: fila.confirmacion_codigo,
    huella: fila.verificacion_sha256,
  };
}

/** Busca por id dentro de los borradores del titular. Con bloquear, toma FOR UPDATE. */
export async function buscar(tx: TxClient, titular: string, id: string, bloquear: boolean): Promise<BorradorRow | undefined> {
  const q = consultar(tx);
  const r = await q(`${SELECCION} WHERE id = $1 AND titular = $2${bloquear ? ' FOR UPDATE' : ''}`, [id, titular]);
  const fila = r.rows[0];
  return fila === undefined ? undefined : mapear(fila);
}

export async function buscarBorradorActivo(
  tx: TxClient, titular: string, periodo: string, programa: string,
): Promise<BorradorRow | undefined> {
  const r = await consultar(tx)(
    `${SELECCION} WHERE titular = $1 AND periodo_codigo = $2 AND programa_codigo = $3 AND estado = 'BORRADOR'`,
    [titular, periodo, programa],
  );
  const fila = r.rows[0];
  return fila === undefined ? undefined : mapear(fila);
}

export async function existeEnviada(tx: TxClient, titular: string, periodo: string, programa: string): Promise<boolean> {
  const r = await consultar(tx)(
    `SELECT count(*) AS cantidad FROM preinscripcion_borrador
      WHERE titular = $1 AND periodo_codigo = $2 AND programa_codigo = $3 AND estado = 'ENVIADA'`,
    [titular, periodo, programa],
  );
  return Number((r.rows[0] as unknown as { cantidad: string | number } | undefined)?.cantidad ?? 0) > 0;
}

/**
 * Inserta un borrador nuevo. Devuelve 0 filas si ya habia un borrador activo para la combinacion
 * (indice parcial unico, ON CONFLICT DO NOTHING): el servicio devuelve ese borrador.
 */
export async function insertarBorrador(
  tx: TxClient, id: string, titular: string, periodo: string, programa: string, ahora: Date,
): Promise<number> {
  const r = await consultar(tx)(
    `INSERT INTO preinscripcion_borrador
       (id, titular, periodo_codigo, programa_codigo, estado, paso_actual, datos, version, creado_en, actualizado_en)
     VALUES ($1, $2, $3, $4, 'BORRADOR', 1, CAST('{}' AS jsonb), 0, $5, $5)
     ON CONFLICT (titular, periodo_codigo, programa_codigo) WHERE estado = 'BORRADOR'
     DO NOTHING`,
    [id, titular, periodo, programa, ahora],
  );
  return r.rowCount ?? 0;
}

/** Fusiona los cambios de un paso en datos (sin borrar campos de otros pasos) y sube la version. */
export async function actualizarPaso(
  tx: TxClient, id: string, cambios: Datos, paso: number, ahora: Date,
): Promise<void> {
  const r = await consultar(tx)(
    `UPDATE preinscripcion_borrador
        SET datos = datos || CAST($1 AS jsonb),
            paso_actual = $2,
            version = version + 1,
            actualizado_en = $3
      WHERE id = $4 AND estado = 'BORRADOR'`,
    [JSON.stringify(cambios), paso, ahora, id],
  );
  if ((r.rowCount ?? 0) !== 1) {
    throw new BorradorNoEditable();
  }
}

export async function marcarEnviada(
  tx: TxClient, id: string, ahora: Date, codigo: string, huella: string,
): Promise<void> {
  const r = await consultar(tx)(
    `UPDATE preinscripcion_borrador
        SET estado = 'ENVIADA',
            enviado_en = $1,
            confirmacion_codigo = $2,
            verificacion_sha256 = $3,
            version = version + 1,
            actualizado_en = $1
      WHERE id = $4 AND estado = 'BORRADOR'`,
    [ahora, codigo, huella, id],
  );
  if ((r.rowCount ?? 0) !== 1) {
    throw new BorradorNoEditable();
  }
}

export async function listar(tx: TxClient, titular: string): Promise<BorradorRow[]> {
  const r = await consultar(tx)(
    `${SELECCION} WHERE titular = $1 ORDER BY actualizado_en DESC, id`,
    [titular],
  );
  return r.rows.map(mapear);
}

/** Lo lanza el repositorio cuando el UPDATE no alcanza una fila en estado BORRADOR (Java: Conflicto). */
export class BorradorNoEditable extends Error {
  constructor() {
    super('El borrador ya no admite cambios.');
    this.name = 'BorradorNoEditable';
  }
}
