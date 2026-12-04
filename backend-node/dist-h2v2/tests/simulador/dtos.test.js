/** Validacion de contratos HTTP del simulador (equivalente a Bean Validation del oraculo Java). */
import { describe, expect, it } from 'vitest';
import { leerSolicitudComision, leerSolicitudEscenario, leerSolicitudRestriccion, uuidDeRuta, } from '../../src/modules/simulador/dtos.js';
import { SimuladorError } from '../../src/modules/simulador/errores.js';
import { codigoOpcional } from '../../src/modules/simulador/servicio.js';
function campos(fn) {
    try {
        fn();
    }
    catch (err) {
        if (err instanceof SimuladorError && err.campos !== undefined) {
            return err.campos;
        }
        throw err;
    }
    throw new Error('se esperaba una validacion fallida');
}
describe('leerSolicitudEscenario', () => {
    it('acepta un cuerpo valido y deja incertidumbre null cuando falta', () => {
        const s = leerSolicitudEscenario({
            institucion: 'INST-1', periodo: '2027-1', nombre: 'Escenario A', semanasDictado: 10, costoHoraReferencia: '1500.5',
        });
        expect(s.costoHoraReferencia.toPlainString()).toBe('1500.5');
        expect(s.incertidumbre).toBeNull();
    });
    it('informa todos los campos faltantes en orden de declaracion', () => {
        expect(campos(() => leerSolicitudEscenario({}))).toEqual([
            'institucion', 'periodo', 'nombre', 'semanasDictado', 'costoHoraReferencia',
        ]);
    });
    it('rechaza incertidumbre fuera de 0..0.5000 y escala de mas', () => {
        const base = { institucion: 'I', periodo: 'P', nombre: 'N', semanasDictado: 5, costoHoraReferencia: 1 };
        expect(campos(() => leerSolicitudEscenario({ ...base, incertidumbre: 0.6 }))).toEqual(['incertidumbre']);
        expect(campos(() => leerSolicitudEscenario({ ...base, incertidumbre: '0.12345' }))).toEqual(['incertidumbre']);
    });
    it('rechaza un cuerpo que no es objeto como solicitud invalida (400 sin campos)', () => {
        expect(() => leerSolicitudEscenario(['x'])).toThrow(SimuladorError);
        try {
            leerSolicitudEscenario(null);
        }
        catch (err) {
            expect(err.estado).toBe(400);
            expect(err.campos).toBeUndefined();
        }
    });
});
describe('leerSolicitudComision', () => {
    it('trata un int ausente como 0 y falla el minimo de cupo', () => {
        const cuerpo = {
            materia: 'M1', comision: 'A', alumnosEsperados: 3,
            horasFrenteSemana: '2', horasNoDocentesSemana: '1',
        };
        expect(campos(() => leerSolicitudComision(cuerpo))).toEqual(['cupoMaximo']);
    });
    it('acepta docenteCodigo vacio como sin docente', () => {
        const s = leerSolicitudComision({
            materia: 'M1', comision: 'A', cupoMaximo: 30, alumnosEsperados: 20,
            horasFrenteSemana: '4', horasNoDocentesSemana: 1, docenteCodigo: '  ',
        });
        // El DTO conserva el valor crudo (como Java); el servicio lo normaliza con codigoOpcional.
        expect(codigoOpcional(s.docenteCodigo)).toBeNull();
    });
});
describe('leerSolicitudRestriccion', () => {
    it('rechaza un tipo desconocido', () => {
        expect(campos(() => leerSolicitudRestriccion({ tipo: 'OTRO', valor: 1 }))).toEqual(['tipo']);
    });
});
describe('uuidDeRuta', () => {
    it('acepta un UUID y rechaza texto libre con 400', () => {
        expect(uuidDeRuta('00000000-0000-0000-0000-000000000001')).toBe('00000000-0000-0000-0000-000000000001');
        expect(() => uuidDeRuta('no-es-uuid')).toThrow(SimuladorError);
    });
});
//# sourceMappingURL=dtos.test.js.map