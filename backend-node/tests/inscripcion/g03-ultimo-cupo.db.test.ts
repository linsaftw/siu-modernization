/**
 * Gate G03: 100 solicitudes concurrentes al ultimo cupo contra PostgreSQL real.
 * Datos sinteticos; la base se crea aislada para esta ejecucion.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Resultado } from '../../src/modules/inscripcion/servicio.js';
import { prepararDbAislada, type DbAislada } from '../soporte/dbAislada.js';
import {
  abrirEntorno, alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion, type Entorno,
} from './db.js';

const PETICIONES = 100;
async function concurrente<T>(n: number, tarea: (indice: number) => Promise<T>): Promise<T[]> {
  let liberar: () => void = () => undefined;
  const arranque = new Promise<void>((resolve) => { liberar = resolve; });
  const tareas = Array.from({ length: n }, (_, i) => arranque.then(() => tarea(i)));
  liberar();
  return Promise.all(tareas);
}

describe('G03 ultimo cupo (PostgreSQL real)', () => {
  let db: DbAislada;
  let env: Entorno;
  beforeAll(async () => {
    db = await prepararDbAislada();
    env = abrirEntorno(40);
  });
  afterAll(async () => {
    await env.cerrar();
    await db.cerrar();
  });

  it('confirma exactamente una de 100 solicitudes y mantiene invariantes', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-G03-ULTIMO', PETICIONES, PETICIONES - 1);
    const resultados: Resultado[] = await concurrente(PETICIONES, (i) => {
      const id = `SYN-G03-${String(i).padStart(3, '0')}`;
      return env.servicio.inscribir(alumno(inst, id), 'OF-G03-ULTIMO', undefined, `g03-${id}`);
    });
    expect(resultados.filter((r) => r.estado === 'CONFIRMADA')).toHaveLength(1);
    expect(resultados.filter((r) => r.estado === 'EN_ESPERA')).toHaveLength(99);
    expect(await cupoOcupado(env.pool, inst, 'OF-G03-ULTIMO')).toBe(100);
    expect(await contar(env.pool, `SELECT count(*) AS count FROM inscripcion_solicitud
      WHERE institucion_id = $1 AND oferta_id = 'OF-G03-ULTIMO' AND estado = 'CONFIRMADA'`, inst)).toBe(1);
    expect(await contar(env.pool, `SELECT count(*) AS count FROM inscripcion_solicitud
      WHERE institucion_id = $1 AND oferta_id = 'OF-G03-ULTIMO' AND estado = 'CONFIRMADA'
      AND alumno_id LIKE 'SYN-G03-%'`, inst)).toBe(1);
    const posiciones = resultados.map((r) => r.posicionEspera)
      .filter((p): p is number => p !== null).sort((a, b) => a - b);
    expect(posiciones).toEqual(Array.from({ length: 99 }, (_, i) => i + 1));
  });

  it('reintentos concurrentes con la misma clave crean una solicitud', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-G03-IDEM', 1, 0);
    const resultados = await concurrente(PETICIONES, () =>
      env.servicio.inscribir(alumno(inst, 'SYN-G03-REINTENTO'), 'OF-G03-IDEM', undefined, 'g03-clave-unica'),
    );
    expect(new Set(resultados.map((r) => r.solicitudId)).size).toBe(1);
    expect(resultados.filter((r) => !r.reproducido)).toHaveLength(1);
    expect(await contar(env.pool, `SELECT count(*) AS count FROM inscripcion_solicitud
      WHERE institucion_id = $1 AND oferta_id = 'OF-G03-IDEM'`, inst)).toBe(1);
    expect(await cupoOcupado(env.pool, inst, 'OF-G03-IDEM')).toBe(1);
  });
});
