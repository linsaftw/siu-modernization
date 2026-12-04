/**
 * Acceso a datos del tablero W02. Solo SELECT parametrizados sobre las tablas tab_* (V800) y
 * acc_institucion. Los filtros opcionales no se interpolan: la agregacion y los filtros se aplican
 * en memoria (agregacion.ts) para que la decision de supresion no dependa de la consulta SQL.
 * Limite: se leen las filas del universo (institucion, periodo). Con volumen real conviene empujar
 * la agregacion a SQL manteniendo la misma regla (pendiente, ver docs/node/test-map-tablero.md).
 */
import type { RegDedicacion, RegOferta, RegRetencion } from './agregacion.js';

/** Subconjunto de pg.Pool que usa el modulo (pg devuelve rows como any[]; se tipan en cada consulta). */
export interface ConsultaDb {
  query(text: string, values: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

async function filas<T>(db: ConsultaDb, text: string, valores: readonly unknown[]): Promise<T[]> {
  const resultado = await db.query(text, valores);
  return resultado.rows as T[];
}

export async function codigoInstitucion(db: ConsultaDb, institucionId: number): Promise<string | null> {
  const rows = await filas<{ codigo: string }>(db, 'SELECT codigo FROM acc_institucion WHERE id = $1', [
    institucionId,
  ]);
  return rows[0]?.codigo ?? null;
}

/** periodo null = sin filtro de periodo (solo para retencion, cuyo universo es toda la institucion). */
function condicionPeriodo(periodo: string | null, valores: unknown[]): string {
  if (periodo === null) {
    return '';
  }
  valores.push(periodo);
  return ` AND periodo = $${valores.length}`;
}

export async function filasOferta(db: ConsultaDb, institucion: string, periodo: string | null): Promise<RegOferta[]> {
  const valores: unknown[] = [institucion];
  const sql = `SELECT carrera, materia, comision, turno, cupo, inscriptos,
                      docentes_requeridos, docentes_asignados
               FROM tab_oferta_comision
               WHERE institucion = $1${condicionPeriodo(periodo, valores)}
               ORDER BY carrera, materia, comision`;
  return filas<RegOferta>(db, sql, valores);
}

export async function filasRetencion(db: ConsultaDb, institucion: string, periodo: string | null): Promise<RegRetencion[]> {
  const valores: unknown[] = [institucion];
  const sql = `SELECT carrera, cohorte, periodo, ingresantes, retenidos
               FROM tab_retencion
               WHERE institucion = $1${condicionPeriodo(periodo, valores)}
               ORDER BY carrera, cohorte, periodo`;
  return filas<RegRetencion>(db, sql, valores);
}

export async function filasDedicacion(db: ConsultaDb, institucion: string, periodo: string): Promise<RegDedicacion[]> {
  return filas<RegDedicacion>(
    db,
    `SELECT dedicacion, cargos, horas_contratadas, horas_reportadas
     FROM tab_dedicacion
     WHERE institucion = $1 AND periodo = $2
     ORDER BY dedicacion`,
    [institucion, periodo],
  );
}
