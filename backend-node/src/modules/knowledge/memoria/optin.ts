/**
 * Memoria privada opt-in (C04). Tabla kn_memoria_privada (V1301__knowledge_memoria_optin.sql).
 * Clave: (institucion_id, usuario_id). Sin opt-in no se guarda ni se recupera memoria; al desactivar se borra el contenido.
 * Solo la fila del propio usuario en su institucion es accesible. La memoria es dato: ningun camino la usa para decidir acciones.
 */
import { categoriasPii } from '../pii.js';

export const LARGO_MAXIMO_MEMORIA = 1000;

export interface SujetoMemoria {
  readonly institucionId: number;
  readonly usuarioId: number;
}

export interface ConsultorMemoria {
  query(text: string, values?: readonly unknown[]): Promise<{ readonly rows: Record<string, unknown>[] }>;
}

export type ErrorMemoria = 'SIN_OPT_IN' | 'PII_BLOQUEADA' | 'CONTENIDO_VACIO' | 'CONTENIDO_EXCEDE_LIMITE';
export type ResultadoMemoria = { readonly ok: true } | { readonly ok: false; readonly error: ErrorMemoria };

function unir(...partes: string[]): string {
  return partes.join(' ');
}

const SQL_FIJAR_OPT_IN = unir(
  'INSERT INTO kn_memoria_privada (institucion_id, usuario_id, opt_in, contenido, actualizada_at)',
  'VALUES ($1, $2, $3, NULL, now())',
  'ON CONFLICT (institucion_id, usuario_id) DO UPDATE SET',
  'opt_in = EXCLUDED.opt_in,',
  'contenido = CASE WHEN EXCLUDED.opt_in THEN kn_memoria_privada.contenido ELSE NULL END,',
  'actualizada_at = now()',
);

const SQL_GUARDAR = unir(
  'UPDATE kn_memoria_privada SET contenido = $3, actualizada_at = now()',
  'WHERE institucion_id = $1 AND usuario_id = $2 AND opt_in = true RETURNING usuario_id',
);

const SQL_RECUPERAR = unir(
  'SELECT contenido FROM kn_memoria_privada',
  'WHERE institucion_id = $1 AND usuario_id = $2 AND opt_in = true',
);

/** Activa o desactiva el opt-in. Desactivar borra el contenido guardado. */
export async function fijarOptIn(db: ConsultorMemoria, sujeto: SujetoMemoria, activo: boolean): Promise<void> {
  await db.query(SQL_FIJAR_OPT_IN, [sujeto.institucionId, sujeto.usuarioId, activo]);
}

/** Guarda memoria solo si el sujeto tiene opt-in activo. Bloquea PII antes de tocar la base. */
export async function guardarMemoria(
  db: ConsultorMemoria,
  sujeto: SujetoMemoria,
  contenido: string,
): Promise<ResultadoMemoria> {
  const texto = contenido.trim();
  if (texto.length === 0) return { ok: false, error: 'CONTENIDO_VACIO' };
  if (texto.length > LARGO_MAXIMO_MEMORIA) return { ok: false, error: 'CONTENIDO_EXCEDE_LIMITE' };
  if (categoriasPii(texto).length > 0) return { ok: false, error: 'PII_BLOQUEADA' };
  const r = await db.query(SQL_GUARDAR, [sujeto.institucionId, sujeto.usuarioId, texto]);
  return r.rows.length === 1 ? { ok: true } : { ok: false, error: 'SIN_OPT_IN' };
}

/** Recupera la memoria propia solo con opt-in activo. Sin opt-in o sin contenido devuelve undefined. */
export async function recuperarMemoria(db: ConsultorMemoria, sujeto: SujetoMemoria): Promise<string | undefined> {
  const r = await db.query(SQL_RECUPERAR, [sujeto.institucionId, sujeto.usuarioId]);
  const contenido = r.rows[0]?.['contenido'];
  return typeof contenido === 'string' ? contenido : undefined;
}
