import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  fijarOptIn,
  guardarMemoria,
  recuperarMemoria,
  type SujetoMemoria,
} from '../../src/modules/knowledge/memoria/optin.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';

// C04 Memoria privada opt-in sobre PostgreSQL real (V1301__knowledge_memoria_optin.sql).
// Datos sinteticos: institucion 1/2 y usuarios 101/102/201 son ids inventados.

const NOTA = 'Sintetico: prefiere resumenes de cursada en formato lista.';
const INST_A = 1;
const INST_B = 2;

describe('C04 memoria privada opt-in', () => {
  let db: DbAislada | undefined;
  let pool: pg.Pool;

  beforeAll(async () => {
    db = await prepararDbAislada();
    pool = new pg.Pool({ connectionString: db.url, max: 4 });
  });

  afterAll(async () => {
    await pool?.end();
    await db?.cerrar();
  });

  it('sin opt-in del usuario no se guarda memoria de la conversacion', async () => {
    const sujeto: SujetoMemoria = { institucionId: INST_A, usuarioId: 201 };

    const resultado = await guardarMemoria(pool, sujeto, NOTA);
    expect(resultado).toEqual({ ok: false, error: 'SIN_OPT_IN' });

    const filas = await pool.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM kn_memoria_privada WHERE institucion_id = $1 AND usuario_id = $2',
      [INST_A, 201],
    );
    expect(filas.rows[0]?.n).toBe('0');
  });

  it('sin opt-in no se recupera memoria en una nueva conversacion', async () => {
    const sujeto: SujetoMemoria = { institucionId: INST_A, usuarioId: 202 };

    await fijarOptIn(pool, sujeto, true);
    expect(await guardarMemoria(pool, sujeto, NOTA)).toEqual({ ok: true });
    expect(await recuperarMemoria(pool, sujeto)).toBe(NOTA);

    // Al desactivar, la memoria se borra: reactivar no la devuelve.
    await fijarOptIn(pool, sujeto, false);
    expect(await recuperarMemoria(pool, sujeto)).toBeUndefined();
    await fijarOptIn(pool, sujeto, true);
    expect(await recuperarMemoria(pool, sujeto)).toBeUndefined();
  });

  it('con opt-in activado, solo el propietario ve su memoria', async () => {
    const propietario: SujetoMemoria = { institucionId: INST_A, usuarioId: 203 };
    const otroDeMismaInstitucion: SujetoMemoria = { institucionId: INST_A, usuarioId: 204 };

    await fijarOptIn(pool, propietario, true);
    expect(await guardarMemoria(pool, propietario, NOTA)).toEqual({ ok: true });

    expect(await recuperarMemoria(pool, propietario)).toBe(NOTA);
    expect(await recuperarMemoria(pool, otroDeMismaInstitucion)).toBeUndefined();
  });

  it('otro usuario de la misma institucion no ve la memoria privada', async () => {
    const propietario: SujetoMemoria = { institucionId: INST_A, usuarioId: 205 };
    const otro: SujetoMemoria = { institucionId: INST_A, usuarioId: 206 };
    const notaOtro = 'Sintetico: otra nota propia del usuario 206.';

    await fijarOptIn(pool, propietario, true);
    await guardarMemoria(pool, propietario, NOTA);
    // El otro usuario sin opt-in no ve nada, y con opt-in solo ve su propio contenido.
    expect(await recuperarMemoria(pool, otro)).toBeUndefined();
    await fijarOptIn(pool, otro, true);
    await guardarMemoria(pool, otro, notaOtro);
    expect(await recuperarMemoria(pool, otro)).toBe(notaOtro);
    expect(await recuperarMemoria(pool, propietario)).toBe(NOTA);
  });

  it('usuario de otra institucion/tenant no ve la memoria privada', async () => {
    const propietario: SujetoMemoria = { institucionId: INST_A, usuarioId: 207 };
    // Mismo usuarioId en otra institucion: la clave compuesta lo separa.
    const cruzado: SujetoMemoria = { institucionId: INST_B, usuarioId: 207 };

    await fijarOptIn(pool, propietario, true);
    await guardarMemoria(pool, propietario, NOTA);

    expect(await recuperarMemoria(pool, cruzado)).toBeUndefined();
    expect(await guardarMemoria(pool, cruzado, NOTA)).toEqual({ ok: false, error: 'SIN_OPT_IN' });
    expect(await recuperarMemoria(pool, propietario)).toBe(NOTA);
  });

  it('PII_BLOQUEADA: correo, DNI o telefono no se guardan y la memoria previa queda intacta', async () => {
    const sujeto: SujetoMemoria = { institucionId: INST_A, usuarioId: 208 };

    await fijarOptIn(pool, sujeto, true);
    expect(await guardarMemoria(pool, sujeto, NOTA)).toEqual({ ok: true });

    const aportes = [
      'Sintetico: escribir a alumno.prueba@ejemplo.test para avisos.',
      'Sintetico: el DNI de referencia es 30123456.',
      'Sintetico: llamar al +54 11 5555 1234 por la tarde.',
    ];
    for (const aporte of aportes) {
      expect(await guardarMemoria(pool, sujeto, aporte)).toEqual({ ok: false, error: 'PII_BLOQUEADA' });
    }
    expect(await recuperarMemoria(pool, sujeto)).toBe(NOTA);
  });

  it('PII_BLOQUEADA se resuelve antes de tocar la base de datos', async () => {
    const llamadas: string[] = [];
    const consultorEspia = {
      query: async (text: string) => {
        llamadas.push(text);
        return { rows: [] as Record<string, unknown>[] };
      },
    };
    const sujeto: SujetoMemoria = { institucionId: INST_A, usuarioId: 209 };

    expect(
      await guardarMemoria(consultorEspia, sujeto, 'Sintetico: correo de prueba alumno@ejemplo.test'),
    ).toEqual({ ok: false, error: 'PII_BLOQUEADA' });
    expect(llamadas).toEqual([]);
  });
});
