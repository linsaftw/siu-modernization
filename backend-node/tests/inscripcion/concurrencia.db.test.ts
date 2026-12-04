/**
 * Port de InscripcionConcurrenciaTest.java (G03): cupos concurrentes sobre PostgreSQL real,
 * sin sobreventa y con lista de espera ordenada. Requiere DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Resultado } from '../../src/modules/inscripcion/servicio.js';
import {
  HAY_DB, abrirEntorno, alumno, contar, crearOferta, cupoOcupado, nuevaInstitucion, type Entorno,
} from './db.js';

const PETICIONES = 100;

/** Lanza n tareas que arrancan a la vez y devuelve sus resultados en orden de envio. */
async function concurrente<T>(n: number, tarea: (indice: number) => Promise<T>): Promise<T[]> {
  let liberar: () => void = () => undefined;
  const arranque = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  const tareas = Array.from({ length: n }, (_, i) => arranque.then(() => tarea(i)));
  liberar();
  return Promise.all(tareas);
}

describe.skipIf(!HAY_DB)('inscripcion G03 concurrencia (PostgreSQL real)', () => {
  let env: Entorno;

  beforeAll(() => {
    env = abrirEntorno(40);
  });

  afterAll(async () => {
    await env.cerrar();
  });

  it('cienPeticionesSobreUltimoCupoNuncaSobrevenden', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-ULT', 50, 49);
    await sembrarInscriptos(env, inst, 'OF-ULT', 49);

    const resultados: Resultado[] = await concurrente(PETICIONES, (i) => {
      const id = `SYN-A${String(i).padStart(3, '0')}`;
      return env.servicio.inscribir(alumno(inst, id), 'OF-ULT', undefined, `clave-${id}`);
    });

    const confirmadas = resultados.filter((r) => r.estado === 'CONFIRMADA').length;
    const enEspera = resultados.filter((r) => r.estado === 'EN_ESPERA').length;
    expect(confirmadas).toBe(1);
    expect(enEspera).toBe(PETICIONES - 1);
    expect(await cupoOcupado(env.pool, inst, 'OF-ULT')).toBe(50);
    expect(await contar(env.pool,
      "SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1 AND estado = 'CONFIRMADA'",
      inst)).toBe(50);
    const posiciones = resultados
      .map((r) => r.posicionEspera)
      .filter((p): p is number => p !== null)
      .sort((a, b) => a - b);
    const esperado = Array.from({ length: PETICIONES - 1 }, (_, i) => i + 1);
    expect(new Set(posiciones).size).toBe(posiciones.length);
    expect(posiciones).toEqual(esperado);
  });

  it('cienHilosConLaMismaClaveDevuelvenUnaSolaSolicitud', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-REP', 10, 0);

    const resultados = await concurrente(PETICIONES, () =>
      env.servicio.inscribir(alumno(inst, 'SYN-R001'), 'OF-REP', undefined, 'clave-unica-repetida'),
    );

    const primeraSolicitud = resultados[0]?.solicitudId;
    for (const r of resultados) {
      expect(r.estado).toBe('CONFIRMADA');
      expect(r.solicitudId).toBe(primeraSolicitud);
    }
    expect(resultados.filter((r) => !r.reproducido).length).toBe(1);
    expect(await contar(env.pool,
      'SELECT count(*) AS count FROM inscripcion_solicitud WHERE institucion_id = $1', inst)).toBe(1);
    expect(await cupoOcupado(env.pool, inst, 'OF-REP')).toBe(1);
  });

  it('liberarCupoPromueveAlPrimeroDeLaListaSinTocarElContador', async () => {
    const inst = nuevaInstitucion();
    await crearOferta(env.pool, inst, 'OF-PROM', 1, 0);
    await env.servicio.inscribir(alumno(inst, 'SYN-P1'), 'OF-PROM', undefined, 'k-p1');
    const espera = await concurrente(20, (i) =>
      env.servicio.inscribir(alumno(inst, `SYN-E${i}`), 'OF-PROM', undefined, `k-e${i}`),
    );
    expect(espera.every((r) => r.estado === 'EN_ESPERA')).toBe(true);

    const [primera] = await env.servicio.historial(alumno(inst, 'SYN-P1'), 0, 10);
    expect(primera).toBeDefined();
    await env.servicio.cancelar(alumno(inst, 'SYN-P1'), primera!.id);

    expect(await cupoOcupado(env.pool, inst, 'OF-PROM')).toBe(1);
    expect(await contar(env.pool, `SELECT count(*) AS count FROM inscripcion_solicitud
      WHERE institucion_id = $1 AND origen = 'PROMOCION' AND estado = 'CONFIRMADA'`, inst)).toBe(1);
    expect(await contar(env.pool, `SELECT count(*) AS count FROM inscripcion_lista_espera
      WHERE institucion_id = $1 AND estado = 'ESPERANDO'`, inst)).toBe(19);
  });
});

async function sembrarInscriptos(env: Entorno, inst: string, oferta: string, cantidad: number): Promise<void> {
  for (let i = 0; i < cantidad; i++) {
    await env.pool.query(
      `INSERT INTO inscripcion_solicitud (id, institucion_id, alumno_id, oferta_id, estado, origen)
       VALUES (gen_random_uuid(), $1, $2, $3, 'CONFIRMADA', 'DIRECTA')`,
      [inst, `SYN-S${String(i).padStart(3, '0')}`, oferta],
    );
  }
}
