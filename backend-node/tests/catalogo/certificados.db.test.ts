import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearCarreraSobre, crearMateriaSobre, crearPlanSobre } from '../../src/modules/catalogo/curricula.js';
import { emitirCertificadoSobre, verificarCertificadoSobre } from '../../src/modules/catalogo/certificados.js';
import { validarEmitirCertificado } from '../../src/modules/catalogo/certificados.js';
import { createPool } from '../../src/platform/db/pool.js';
import { testConfig } from '../helpers/config.js';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('Falta DATABASE_URL: certificados requiere PostgreSQL 17 y migraciones V2xx.');

describe('certificados contra PostgreSQL real', () => {
  let pool: pg.Pool;
  beforeAll(() => { pool = createPool({ ...testConfig().database, url, poolMax: 8 }); });
  afterAll(async () => { await pool.end(); });

  async function plan(): Promise<number> {
    const sufijo = String(Math.floor(100_000_000 + Math.random() * 899_999_999));
    const carrera = await crearCarreraSobre(pool, 'DEMO', { codigo: `CC${sufijo}`, nombre: 'Carrera cert', tituloOtorgado: 'Titulo', duracionAnios: 2 });
    const p = await crearPlanSobre(pool, carrera.id, { codigo: `PC${sufijo}`, descripcion: 'Plan cert', vigenteDesde: '2027-01-01', estado: 'VIGENTE', cargaHorariaTotal: 192 });
    await crearMateriaSobre(pool, p.id, { codigo: `MC1${sufijo}`, nombre: 'Materia uno', anio: 1, cuatrimestre: 'C1', tipo: 'OBLIGATORIA', cargaHoraria: 96 });
    await crearMateriaSobre(pool, p.id, { codigo: `MC2${sufijo}`, nombre: 'Materia dos', anio: 1, cuatrimestre: 'C2', tipo: 'OPTATIVA', cargaHoraria: 96 });
    return p.id;
  }

  it('emite y verifica hash integro, detectando alteracion', async () => {
    const planId = await plan();
    const certificado = await emitirCertificadoSobre(pool, 'Campus Abierto Demo', validarEmitirCertificado({ planId, tipo: 'PLAN_DE_ESTUDIOS', legajoSintetico: 'DEMO-0001' }));
    expect(certificado.contenido.materias).toHaveLength(2);
    expect(certificado.codigoVerificacion).toHaveLength(12);
    expect((await verificarCertificadoSobre(pool, certificado.codigoVerificacion)).valido).toBe(true);
    await pool.query("UPDATE catalogo_certificado SET contenido_json = replace(contenido_json, 'Materia uno', 'Materia alterada') WHERE codigo_verificacion = $1", [certificado.codigoVerificacion]);
    expect((await verificarCertificadoSobre(pool, certificado.codigoVerificacion)).valido).toBe(false);
  });

  it('solo acepta legajos sinteticos', () => {
    expect(() => validarEmitirCertificado({ planId: 1, tipo: 'PLAN_DE_ESTUDIOS', legajoSintetico: '12345678' })).toThrow();
  });

  it('codigo de verificacion inexistente da no encontrado', async () => {
    await expect(verificarCertificadoSobre(pool, 'NOEXISTE00000')).rejects.toMatchObject({ statusCode: 404 });
  });
});
