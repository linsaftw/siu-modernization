import { describe, expect, it } from 'vitest';
import { fuenteAdmiteTipo } from '../../src/modules/interop/dominio.js';
import { claveCanonica, hashRegistro, validar, validarCampo } from '../../src/modules/interop/reglas.js';
// Mapa Java -> Vitest: docs/node/test-map-interop.md (ReglasCalidadTest.java).
const ALUMNO_VALIDO = { documento: '30123456', anio_ingreso: '2020', calidad: 'activo' };
describe('interop reglas de calidad', () => {
    it('alumnoValidoNoTieneMotivo', () => {
        expect(validar('ALUMNO', ALUMNO_VALIDO, 2027)).toBeNull();
    });
    it('campoRequeridoFaltanteSeMarca', () => {
        const sinCalidad = { documento: '30123456', anio_ingreso: '2020' };
        expect(validar('ALUMNO', sinCalidad, 2027)).toBe('CAMPO_REQUERIDO_FALTANTE:calidad');
    });
    it('campoRequeridoEnBlancoCuentaComoFaltante', () => {
        expect(validar('ALUMNO', { ...ALUMNO_VALIDO, calidad: '   ' }, 2027)).toBe('CAMPO_REQUERIDO_FALTANTE:calidad');
    });
    it('formatoYRangoSeValidan', () => {
        expect(validarCampo('documento', '123', 2027)).toBe('FORMATO_INVALIDO:documento');
        expect(validarCampo('anio_ingreso', '1800', 2027)).toBe('VALOR_FUERA_DE_RANGO:anio_ingreso');
        expect(validarCampo('anio_ingreso', '2029', 2027)).toBe('VALOR_FUERA_DE_RANGO:anio_ingreso');
        expect(validarCampo('calidad', 'otro', 2027)).toBe('FORMATO_INVALIDO:calidad');
        expect(validarCampo('nota', '10.00', 2027)).toBeNull();
        expect(validarCampo('nota', '10.01', 2027)).toBe('VALOR_FUERA_DE_RANGO:nota');
        expect(validarCampo('nota', '-0.01', 2027)).toBe('VALOR_FUERA_DE_RANGO:nota');
        expect(validarCampo('nota', '7,5', 2027)).toBe('FORMATO_INVALIDO:nota');
        expect(validarCampo('horas', '744.00', 2027)).toBeNull();
        expect(validarCampo('horas', '744.01', 2027)).toBe('VALOR_FUERA_DE_RANGO:horas');
        // DECIMAL_2 (Java y TS) admite hasta 12 digitos enteros: -1e12 exacto es FORMATO_INVALIDO, no fuera de rango.
        expect(validarCampo('monto', '-999999999999.99', 2027)).toBeNull();
        expect(validarCampo('monto', '-1000000000000.00', 2027)).toBe('FORMATO_INVALIDO:monto');
        expect(validarCampo('valor', '6', 2027)).toBe('VALOR_FUERA_DE_RANGO:valor');
    });
    it('fechaRechazaDiaInexistenteYAnioFueraDeVentana', () => {
        expect(validarCampo('fecha', '2027-02-30', 2027)).toBe('FORMATO_INVALIDO:fecha');
        expect(validarCampo('fecha', '2027-02-28', 2027)).toBeNull();
        expect(validarCampo('fecha', '2029-01-01', 2027)).toBe('VALOR_FUERA_DE_RANGO:fecha');
    });
    it('periodoMesAceptaSoloMesesValidos', () => {
        expect(validarCampo('periodo_mes', '2027-12', 2027)).toBeNull();
        expect(validarCampo('periodo_mes', '2027-13', 2027)).toBe('FORMATO_INVALIDO:periodo_mes');
    });
    it('claveCanonicaNormalizaDocumentoYDependeDeInstitucion', () => {
        const a = claveCanonica('ALUMNO', '1001', 2027, { documento: '30.123-456', anio_ingreso: '2020', calidad: 'activo' });
        const b = claveCanonica('ALUMNO', '1001', 2027, { documento: ' 30123456 ', anio_ingreso: '2019', calidad: 'pasivo' });
        expect(a).toBe(b);
        const otraInstitucion = claveCanonica('ALUMNO', '2002', 2027, ALUMNO_VALIDO);
        expect(otraInstitucion).not.toBe(a);
    });
    it('huellaDeRegistroCambiaConElContenido', () => {
        const base = hashRegistro('ALUMNO', ALUMNO_VALIDO);
        expect(hashRegistro('ALUMNO', { ...ALUMNO_VALIDO })).toBe(base);
        expect(hashRegistro('ALUMNO', { ...ALUMNO_VALIDO, calidad: 'pasivo' })).not.toBe(base);
        expect(hashRegistro('OFERTA', ALUMNO_VALIDO)).not.toBe(base);
    });
    it('fuentesSoloAdmitenSusTipos', () => {
        expect(fuenteAdmiteTipo('ARAUCANO', 'ALUMNO')).toBe(true);
        expect(fuenteAdmiteTipo('ARAUCANO', 'OFERTA')).toBe(false);
        expect(fuenteAdmiteTipo('MAPUCHE', 'CARGO')).toBe(true);
        expect(fuenteAdmiteTipo('KOLLA', 'MOVIMIENTO_FINANCIERO')).toBe(false);
    });
});
//# sourceMappingURL=reglas.test.js.map