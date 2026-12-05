/**
 * B06 escenarios de planificacion: supuestos explicitos, sin doble conteo, sin extrapolacion.
 * - Cada supuesto lleva clave, valor decimal (texto, [0,1], <=6 decimales), fuente y nota: sin supuesto documentado no hay cifra.
 * - La poblacion se guarda por persona: una persona cuenta una sola vez por escenario aunque llegue por varias fuentes.
 * - El proyectado es base_n x tasa_continuidad (aritmetica NUMERIC en PostgreSQL, salida como texto). Tasa <= 1: nunca supera la base.
 * - Supresion: con base_n < K_MINIMO no se publica la cifra (mismo criterio k=5 del tablero).
 * - Aislamiento: toda consulta filtra por institucion_id de la sesion.
 */
import { randomUUID } from 'node:crypto';
import { AppError } from '../../../platform/http/errors.js';
import type { ConnectablePool, ReleasableClient, TxClient } from '../../../platform/db/pool.js';

export const K_MINIMO = 5;
export const MAX_PERSONAS_POR_LOTE = 5000;
export const CLAVE_TASA = 'tasa_continuidad';

const TASA = /^(0(\.[0-9]{1,6})?|1(\.0{1,6})?)$/;
const PERSONA_REF = /^[A-Za-z0-9_-]{1,64}$/;
const CODIGO = /^[A-Za-z0-9_-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validarTasa(valor: unknown): string {
  if (typeof valor !== 'string' || !TASA.test(valor)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'valor debe ser decimal entre 0 y 1 (max 6 decimales)');
  }
  return valor;
}

export function validarPersonaRef(valor: unknown): string {
  if (typeof valor !== 'string' || !PERSONA_REF.test(valor)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'persona_ref invalida');
  }
  return valor;
}

export function validarId(valor: string): string {
  if (!UUID.test(valor)) throw new AppError(400, 'SOLICITUD_INVALIDA', 'id invalido');
  return valor;
}

export function validarCodigo(valor: unknown): string {
  if (typeof valor !== 'string' || !CODIGO.test(valor)) {
    throw new AppError(400, 'SOLICITUD_INVALIDA', 'codigo invalido');
  }
  return valor;
}

async function conCliente<T>(pool: ConnectablePool, fn: (c: ReleasableClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    return await fn(c);
  } finally {
    c.release();
  }
}

async function filas<T>(c: TxClient, sql: string, valores: readonly unknown[]): Promise<T[]> {
  const r = (await c.query(sql, valores)) as { rows: T[] };
  return r.rows;
}

export interface EscenarioCreado {
  readonly id: string;
  readonly codigo: string;
  readonly nombre: string;
}

export async function crearEscenario(
  pool: ConnectablePool,
  institucionId: number,
  datos: { codigo: string; nombre: string },
): Promise<EscenarioCreado> {
  const id = randomUUID();
  return conCliente(pool, async (c) => {
    const insertadas = await filas<{ id: string }>(
      c,
      `INSERT INTO plan_escenario (id, institucion_id, codigo, nombre)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (institucion_id, codigo) DO NOTHING
       RETURNING id::text AS id`,
      [id, institucionId, datos.codigo, datos.nombre],
    );
    if (insertadas.length === 0) {
      throw new AppError(409, 'ESCENARIO_DUPLICADO', 'Ya existe un escenario con ese codigo');
    }
    return { id, codigo: datos.codigo, nombre: datos.nombre };
  });
}

async function exigirEscenario(c: TxClient, institucionId: number, escenarioId: string): Promise<void> {
  const r = await filas<{ id: string }>(
    c,
    'SELECT id::text AS id FROM plan_escenario WHERE id = $1 AND institucion_id = $2',
    [escenarioId, institucionId],
  );
  if (r.length === 0) throw new AppError(404, 'NO_ENCONTRADO', 'Escenario no encontrado');
}

export interface SupuestoEntrada {
  readonly clave: string;
  readonly valor: string;
  readonly fuente: string;
  readonly nota: string;
}

/**
 * Idempotente: repetir el mismo supuesto (mismo valor) devuelve creado=false.
 * Cambiar el valor de una clave ya fijada es un conflicto (409): no se reescriben supuestos en silencio.
 */
export async function registrarSupuesto(
  pool: ConnectablePool,
  institucionId: number,
  escenarioId: string,
  s: SupuestoEntrada,
): Promise<{ creado: boolean }> {
  return conCliente(pool, async (c) => {
    await exigirEscenario(c, institucionId, escenarioId);
    const insertados = await filas<{ clave: string }>(
      c,
      `INSERT INTO plan_escenario_supuesto (escenario_id, institucion_id, clave, valor, fuente, nota)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (escenario_id, clave) DO NOTHING
       RETURNING clave`,
      [escenarioId, institucionId, s.clave, s.valor, s.fuente, s.nota],
    );
    if (insertados.length === 1) return { creado: true };
    const previo = await filas<{ valor: string; fuente: string; nota: string }>(
      c,
      `SELECT valor, fuente, nota FROM plan_escenario_supuesto
       WHERE escenario_id = $1 AND institucion_id = $2 AND clave = $3`,
      [escenarioId, institucionId, s.clave],
    );
    const p = previo[0];
    if (p === undefined) throw new AppError(409, 'SUPUESTO_CONFLICTO', 'Supuesto no disponible');
    if (p.valor !== s.valor || p.fuente !== s.fuente || p.nota !== s.nota) {
      throw new AppError(409, 'SUPUESTO_CONFLICTO', 'El supuesto ya existe con otro valor');
    }
    return { creado: false };
  });
}

/**
 * Idempotente y sin doble conteo: una persona ya presente en el escenario no se vuelve a sumar.
 * Devuelve cuantas personas nuevas entraron y cuantas ya estaban.
 */
export async function registrarPoblacion(
  pool: ConnectablePool,
  institucionId: number,
  escenarioId: string,
  fuente: string,
  personas: readonly string[],
): Promise<{ insertadas: number; existentes: number }> {
  if (personas.length > MAX_PERSONAS_POR_LOTE) {
    throw new AppError(400, 'LIMITE_EXCEDIDO', `Maximo ${MAX_PERSONAS_POR_LOTE} personas por lote`);
  }
  const unicas = [...new Set(personas)];
  return conCliente(pool, async (c) => {
    await exigirEscenario(c, institucionId, escenarioId);
    const nuevas = await filas<{ persona_ref: string }>(
      c,
      `INSERT INTO plan_escenario_poblacion (escenario_id, institucion_id, persona_ref, fuente)
       SELECT $1, $2, p, $3 FROM unnest($4::text[]) AS p
       ON CONFLICT (escenario_id, persona_ref) DO NOTHING
       RETURNING persona_ref`,
      [escenarioId, institucionId, fuente, unicas],
    );
    return { insertadas: nuevas.length, existentes: unicas.length - nuevas.length };
  });
}

export interface ResultadoEscenario {
  readonly escenarioId: string;
  readonly baseN: number | null;
  readonly tasaContinuidad: string;
  readonly proyectado: string | null;
  readonly suprimido: boolean;
  readonly supuestos: readonly { clave: string; valor: string; fuente: string; nota: string }[];
}

export async function resultadoEscenario(
  pool: ConnectablePool,
  institucionId: number,
  escenarioId: string,
): Promise<ResultadoEscenario> {
  return conCliente(pool, async (c) => {
    await exigirEscenario(c, institucionId, escenarioId);
    const supuestos = await filas<{ clave: string; valor: string; fuente: string; nota: string }>(
      c,
      `SELECT clave, valor, fuente, nota FROM plan_escenario_supuesto
       WHERE escenario_id = $1 AND institucion_id = $2 ORDER BY clave`,
      [escenarioId, institucionId],
    );
    const tasa = supuestos.find((s) => s.clave === CLAVE_TASA);
    if (tasa === undefined) {
      throw new AppError(422, 'SUPUESTO_FALTANTE', `Falta el supuesto ${CLAVE_TASA}`);
    }
    const [base] = await filas<{ n: string }>(
      c,
      `SELECT count(*)::text AS n FROM plan_escenario_poblacion
       WHERE escenario_id = $1 AND institucion_id = $2`,
      [escenarioId, institucionId],
    );
    const baseN = Number(base?.n ?? '0');
    if (baseN < K_MINIMO) {
      return { escenarioId, baseN: null, tasaContinuidad: tasa.valor, proyectado: null, suprimido: true, supuestos };
    }
    const [cifra] = await filas<{ proyectado: string }>(
      c,
      `SELECT round(($1::numeric) * ($2::numeric), 2)::text AS proyectado`,
      [baseN, tasa.valor],
    );
    return {
      escenarioId,
      baseN,
      tasaContinuidad: tasa.valor,
      proyectado: cifra?.proyectado ?? null,
      suprimido: false,
      supuestos,
    };
  });
}
