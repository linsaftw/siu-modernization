import { describe, expect, it } from 'vitest';
import { errorToResponse } from '../../src/platform/http/errors.js';
import { validarMorosoV2, validarPagoV2 } from '../../src/modules/compat/handlers/v2/notificacionesV2.js';
import type { SolicitudV2 } from '../../src/modules/compat/handlers/v2/tipos.js';

const RUTA_PAGOS = '/guarani/rest/v2/notificaciones-pagos';
const RUTA_MOROSOS = '/guarani/rest/v2/morosos';

function solicitud(ruta: string, body: unknown): SolicitudV2 {
  return { ruta, params: {}, query: {}, body } as unknown as SolicitudV2;
}

/** Forma de error por defecto de Spring: solo timestamp, status, error y path (sin message). */
function esSpringDefault(cuerpo: unknown, status: number, ruta: string): boolean {
  if (typeof cuerpo !== 'object' || cuerpo === null) return false;
  const claves = Object.keys(cuerpo).sort();
  const c = cuerpo as Record<string, unknown>;
  return JSON.stringify(claves) === JSON.stringify(['error', 'path', 'status', 'timestamp'])
    && c['status'] === status && c['path'] === ruta && typeof c['timestamp'] === 'string';
}

describe('compat guarani: cuerpo invalido con formato Spring por defecto', () => {
  it('JSON malformado en /guarani/rest responde Spring default, no problem+json', () => {
    const err = Object.assign(new Error('Malformed JSON'), { statusCode: 400, code: 'FST_ERR_CTP_INVALID_JSON_BODY' });
    const r = errorToResponse(err, { ruta: RUTA_PAGOS });
    expect(r.statusCode).toBe(400);
    expect(r.headers['content-type']).toBeUndefined();
    expect(esSpringDefault(r.body, 400, RUTA_PAGOS)).toBe(true);
  });

  it('JSON malformado fuera de guarani conserva el formato del modulo', () => {
    const err = Object.assign(new Error('Malformed JSON'), { statusCode: 400, code: 'FST_ERR_CTP_INVALID_JSON_BODY' });
    const r = errorToResponse(err, { ruta: '/api/demo/v1/notas/actas' });
    expect(r.headers['content-type']).toBe('application/problem+json; charset=utf-8');
  });

  it('transaccion texto no numerico, booleano, objeto o arreglo: Spring default', () => {
    for (const transaccion of ['QA-DIFF-TXT', true, { valor: 1 }, [1]]) {
      const r = validarPagoV2(solicitud(RUTA_PAGOS, { transaccion, estado: 'V', concepto: 'C' }));
      expect(r?.status).toBe(400);
      expect(r && 'tipo' in r && r.tipo).toBe('spring');
      expect(r && 'body' in r && esSpringDefault(r.body, 400, RUTA_PAGOS)).toBe(true);
    }
  });

  it('cuerpo arreglo o escalar en pagos: Spring default', () => {
    for (const body of [[1, 2, 3], 'texto', 5]) {
      const r = validarPagoV2(solicitud(RUTA_PAGOS, body));
      expect(r && 'tipo' in r && r.tipo).toBe('spring');
    }
  });

  it('transacciones con elemento no mapeable en morosos: Spring default', () => {
    const r = validarMorosoV2(solicitud(RUTA_MOROSOS, { fecha: '2027-03-01', transacciones: ['uno'] }));
    expect(r && 'tipo' in r && r.tipo).toBe('spring');
    const noLista = validarMorosoV2(solicitud(RUTA_MOROSOS, { fecha: '2027-03-01', transacciones: '1' }));
    expect(noLista && 'tipo' in noLista && noLista.tipo).toBe('spring');
  });

  it('errores semanticos siguen como ProblemDetail con codigo', () => {
    const falta = validarPagoV2(solicitud(RUTA_PAGOS, { estado: 'V', concepto: 'C' }));
    expect(falta?.status).toBe(400);
    expect(falta && 'tipo' in falta).toBe(false);
    expect(falta && 'body' in falta && (falta.body as { codigo?: string }).codigo).toBe('COMPAT_SOLICITUD_INVALIDA');
    const fecha = validarMorosoV2(solicitud(RUTA_MOROSOS, { fecha: 20270301, transacciones: [1] }));
    expect(fecha && 'tipo' in fecha).toBe(false);
  });

  it('cuerpo valido no produce error', () => {
    expect(validarPagoV2(solicitud(RUTA_PAGOS, { transaccion: 9001, estado: 'V', concepto: 'C' }))).toBeUndefined();
    expect(validarMorosoV2(solicitud(RUTA_MOROSOS, { fecha: '2027-03-01', transacciones: [9001] }))).toBeUndefined();
  });
});
