/**
 * Consultas de acceso para el login y la auditoria (port de RepositorioAcceso.java, solo lo que usa
 * la parte de sesion). SQL parametrizado. Los ids llegan como bigint de pg (string) y se convierten.
 */
import type { TxClient } from '../../platform/db/pool.js';
import type { Rol } from '../../platform/auth/principal.js';

export interface FilaUsuarioLogin {
  readonly id: number;
  readonly institucionId: number;
  readonly usuario: string;
  readonly rol: Rol;
  readonly claveHash: string;
  readonly institucionCodigo: string;
}

interface Resultado {
  readonly rows: unknown[];
}

async function filas(db: TxClient, texto: string, valores: readonly unknown[]): Promise<unknown[]> {
  const resultado = (await db.query(texto, valores)) as Resultado;
  return resultado.rows;
}

export async function buscarActivoPorUsuario(db: TxClient, usuario: string): Promise<FilaUsuarioLogin | undefined> {
  // Espacios antes de WHERE y FROM: el SQL se arma con concatenacion de lineas (ver lecciones del repo).
  const rows = await filas(db,
    'SELECT u.id, u.institucion_id, u.usuario, u.rol, u.clave_hash, i.codigo AS institucion_codigo ' +
    'FROM acc_usuario u JOIN acc_institucion i ON i.id = u.institucion_id ' +
    'WHERE u.usuario = $1 AND u.activo',
    [usuario]);
  const fila = rows[0] as Record<string, unknown> | undefined;
  if (fila === undefined) {
    return undefined;
  }
  return {
    id: Number(fila['id']),
    institucionId: Number(fila['institucion_id']),
    usuario: String(fila['usuario']),
    rol: String(fila['rol']) as Rol,
    claveHash: String(fila['clave_hash']),
    institucionCodigo: String(fila['institucion_codigo']),
  };
}

/** Auditoria de solo insercion (acc_auditoria). Los triggers del esquema impiden UPDATE y DELETE. */
export async function auditar(
  db: TxClient,
  institucionId: number | null,
  usuarioId: number | null,
  evento: string,
  resultado: string,
): Promise<void> {
  await db.query(
    'INSERT INTO acc_auditoria (institucion_id, usuario_id, evento, resultado) VALUES ($1, $2, $3, $4)',
    [institucionId, usuarioId, evento, resultado],
  );
}
