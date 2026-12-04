import { describe, expect, it } from 'vitest';
import { RUTAS_GAP_501, resolverRuta } from '../../src/modules/compat/rutas.js';
import { HANDLERS_V2, type ContextoV2, type SolicitudV2 } from '../../src/modules/compat/handlers/v2/index.js';
import { crearHandlersV1 } from '../../src/modules/compat/handlers/v1/index.js';
import type { PropuestasStore } from '../../src/modules/compat/store/propuestasStore.js';
import type { TxClient } from '../../src/platform/db/pool.js';

const propuestasVacias: PropuestasStore = {
  async listar() { return []; },
  async obtener() { return undefined; },
  async sembrar() { return false; },
};

const TX = {} as TxClient;
function ctx(): ContextoV2 {
  return { tenantId: 'demo', tx: TX, propuestas: propuestasVacias };
}
function sol(params: Record<string, string> = {}, query: Record<string, string | undefined> = {}): SolicitudV2 {
  return { ruta: '/guarani/rest/v2/test', params, query, body: null };
}
function v2(ruta: string) {
  const h = HANDLERS_V2.find((x) => x.op.ruta === ruta && x.op.metodo === 'GET');
  if (h === undefined) throw new Error(`sin handler v2 GET ${ruta}`);
  return h;
}

describe('certificados: sin GAP, regla sintetica del oraculo Java', () => {
  it('RUTAS_GAP_501 ya no lista certificados', () => {
    expect(RUTAS_GAP_501).toEqual([]);
    expect(resolverRuta('GET', '/guarani/rest/v1/alumnos/7/certificados/2')).toMatchObject({ tipo: 'operacion', gap: false });
  });

  it('v1 y v2: certificado par -> true, impar -> false, solo cumple_condiciones', async () => {
    const v1 = crearHandlersV1()[84];
    expect(v1).toBeDefined();
    const par = await v1!({ tenantId: 'demo', params: { alumno: '7', certificado: '2' }, query: {}, cuerpo: null, ifMatch: undefined, transaccion: (fn) => fn(TX) });
    expect(par).toEqual({ status: 200, cuerpo: { cumple_condiciones: true } });
    const h2 = v2('/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}');
    expect(h2.estado).toBe('parcial');
    expect(await h2.ejecutar(ctx(), sol({ alumno: '7', certificado: '3' }))).toEqual({ status: 200, body: { cumple_condiciones: false } });
  });

  it('ids no numericos, cero o negativos responden 404 (nunca 501 ni 500)', async () => {
    const h2 = v2('/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}');
    for (const [alumno, certificado] of [['x', '2'], ['7', 'abc'], ['0', '2'], ['7', '0'], ['-1', '2'], ['07', '2']] as const) {
      const r = await h2.ejecutar(ctx(), sol({ alumno, certificado }));
      expect(r.status, `${alumno}/${certificado}`).toBe(404);
    }
  });
});

describe('v2 lectura: alumnos, licencias y reusos v1', () => {
  it('alumnos-pasivos exige fecha_desde y fecha_hasta (400 COMPAT_PARAMETROS_INVALIDOS)', async () => {
    const r = await v2('/guarani/rest/v2/alumnos-pasivos').ejecutar(ctx(), sol());
    expect(r.status).toBe(400);
    expect((r as { body?: unknown }).body).toMatchObject({ codigo: 'COMPAT_PARAMETROS_INVALIDOS', status: 400 });
  });

  it('desde posterior a hasta es 400; fechas validas filtran y devuelven lista', async () => {
    const h = v2('/guarani/rest/v2/alumnos-pasivos');
    expect((await h.ejecutar(ctx(), sol({}, { fecha_desde: '2027-06-01', fecha_hasta: '2027-01-01' }))).status).toBe(400);
    const ok = await h.ejecutar(ctx(), sol({}, { fecha_desde: '2027-01-01', fecha_hasta: '2027-12-31' }));
    expect(ok.status).toBe(200);
    if (ok.status === 200) expect(Array.isArray(ok.body) && ok.body.length).toBeGreaterThan(0);
  });

  it('cambios de calidades y no regulares validan fechas y plan_cobrable', async () => {
    const cambios = v2('/guarani/rest/v2/alumnos-cambios-calidades');
    expect((await cambios.ejecutar(ctx(), sol({}, { fecha_desde: '2027-01-01', fecha_hasta: '2027-12-31', plan_cobrable: 'X' }))).status).toBe(400);
    const nr = v2('/guarani/rest/v2/alumnos-no-regulares');
    expect((await nr.ejecutar(ctx(), sol({}, { fecha_desde: '2027-01-01' }))).status).toBe(400);
  });

  it('licencias-estudiantiles filtra por persona con igualdad textual', async () => {
    const h = v2('/guarani/rest/v2/licencias-estudiantiles');
    const todas = await h.ejecutar(ctx(), sol());
    expect(todas.status === 200 && Array.isArray(todas.body) && todas.body.length).toBe(2);
    const una = await h.ejecutar(ctx(), sol({}, { persona: '3001' }));
    expect(una.status === 200 && Array.isArray(una.body) && una.body.length).toBe(1);
  });

  it('docente inexistente en v2 responde 404 via reuso v1', async () => {
    const r = await v2('/guarani/rest/v2/docentes/{id_docente}').ejecutar(ctx(), sol({ id_docente: '999999' }));
    expect(r.status).toBe(404);
  });
});
