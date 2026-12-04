/**
 * Tests Vitest del dominio araucano (port parcial de AraucanoUnitTest.java).
 * Datos 100% sinteticos. Ver docs/node/test-map-araucano.md para la cobertura y los gaps.
 */
import { describe, expect, it } from 'vitest';
import { ARCHIVOS, AraucanoError, CODIGOS_ERROR, LAYOUT_VERSION, NUMEROS_ARCHIVO, buscarArchivo, caracteresNoRepresentables, errorValidacion, exigirLayoutAutorizado, validarCodificacion, validarInstitucionSolicitada, validarPeriodo, } from '../../src/modules/araucano/index.js';
describe('periodo', () => {
    it('periodoVaDeAbrilAMarzoDelAnioSiguiente', () => {
        expect(validarPeriodo(2027)).toEqual({ anio: 2027, desde: '2027-04-01', hasta: '2028-03-31' });
    });
    it('periodoFueraDeRangoEsError400Accionable', () => {
        for (const anio of [1999, 2101, 2026.5, Number.NaN, '2027']) {
            try {
                validarPeriodo(anio);
                expect.fail('debia lanzar');
            }
            catch (e) {
                expect(e).toBeInstanceOf(AraucanoError);
                const err = e;
                expect(err.estado).toBe(400);
                expect(err.codigo).toBe(CODIGOS_ERROR.SOLICITUD_PERIODO);
                expect(err.accion.length).toBeGreaterThan(0);
            }
        }
    });
});
describe('archivos', () => {
    it('soporta exactamente los archivos 0, 1, 2, 3 y 13 (archivoNoSoportadoSeRechaza)', () => {
        expect(NUMEROS_ARCHIVO).toEqual([0, 1, 2, 3, 13]);
        for (const n of NUMEROS_ARCHIVO) {
            expect(buscarArchivo(n).numero).toBe(n);
        }
        for (const n of [4, 12, 14, -1]) {
            expect(() => buscarArchivo(n)).toThrow(AraucanoError);
        }
    });
    it('cada archivo tiene columnas provisionales no vacias y nombre', () => {
        for (const a of ARCHIVOS) {
            expect(a.nombre.length).toBeGreaterThan(0);
            expect(a.columnas.length).toBeGreaterThan(0);
        }
    });
});
describe('codificacion', () => {
    it('codificacionDesconocidaSeRechaza', () => {
        expect(validarCodificacion('UTF-8')).toBe('UTF-8');
        expect(validarCodificacion('ISO-8859-1')).toBe('ISO-8859-1');
        expect(() => validarCodificacion('EBCDIC')).toThrow(AraucanoError);
    });
    it('codificacionIso88591RechazaCaracteresFueraDeSuRepertorio (y UTF-8 los acepta)', () => {
        expect(caracteresNoRepresentables('Nuñez', 'ISO-8859-1')).toEqual([]);
        expect(caracteresNoRepresentables('Ω-test', 'ISO-8859-1')).toEqual(['Ω']);
        expect(caracteresNoRepresentables('Ω-test', 'UTF-8')).toEqual([]);
    });
});
describe('validacion y errores', () => {
    it('validacionDevuelveErroresAccionablesYNoPersisteNada (forma de respuesta)', () => {
        const err = errorValidacion([
            { archivo: 0, fila: 3, campo: 'calidad', codigo: 'X', mensaje: 'm', accion: 'a' },
        ]);
        expect(err.estado).toBe(422);
        const r = err.respuesta();
        expect(r.codigo).toBe('ARAU-422-VALIDACION');
        expect(r.errores).toHaveLength(1);
        expect(r.mensaje).toContain('1 error(es)');
    });
    it('limita el detalle a 200 registros', () => {
        const muchos = Array.from({ length: 250 }, (_, i) => ({
            archivo: 0,
            fila: i,
            campo: null,
            codigo: 'X',
            mensaje: 'm',
            accion: 'a',
        }));
        const err = errorValidacion(muchos);
        expect(err.errores).toHaveLength(200);
        expect(err.respuesta().mensaje).toContain('250 error(es)');
    });
    it('institucionSolicitadaQueNoCoincideConLaSesionEsProhibida (403)', () => {
        expect(() => validarInstitucionSolicitada('INST-A', undefined)).not.toThrow();
        expect(() => validarInstitucionSolicitada('INST-A', 'INST-A')).not.toThrow();
        try {
            validarInstitucionSolicitada('INST-A', 'INST-B');
            expect.fail('debia lanzar');
        }
        catch (e) {
            expect(e.estado).toBe(403);
            expect(e.codigo).toBe(CODIGOS_ERROR.SESION_INSTITUCION);
        }
    });
});
describe('layout no verificado', () => {
    it('sinLayoutVerificadoNoSeExporta: el layout provisional bloquea el export oficial (409)', () => {
        expect(LAYOUT_VERSION).toBe('PROVISIONAL-V0');
        try {
            exigirLayoutAutorizado(false);
            expect.fail('debia lanzar');
        }
        catch (e) {
            expect(e.estado).toBe(409);
            expect(e.codigo).toBe(CODIGOS_ERROR.LAYOUT_NO_VERIFICADO);
        }
        expect(() => exigirLayoutAutorizado(true)).not.toThrow();
    });
});
//# sourceMappingURL=dominio.test.js.map