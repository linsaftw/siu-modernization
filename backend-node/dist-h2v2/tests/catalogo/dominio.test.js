import { describe, expect, it } from 'vitest';
import { admiteEn, horaJson, listarTurnos, normalizarDias, validarCrearComision, validarCrearPeriodo, validarFechasPeriodo, verificarCuatrimestreYHoras, } from '../../src/modules/catalogo/dominio.js';
import { CatalogoError } from '../../src/modules/catalogo/problema.js';
import { parseId } from '../../src/modules/catalogo/dominio.js';
/** Devuelve el statusCode del CatalogoError lanzado por fn, o undefined si no lanza. */
function estadoDe(fn) {
    try {
        fn();
    }
    catch (e) {
        return e instanceof CatalogoError ? e.statusCode : undefined;
    }
    return undefined;
}
/** Mapeo: OfertaIntegrationTest.rechazaPeriodoConFechasInvertidas (parte sin base de datos). */
describe('periodo: fechas invertidas (OfertaIntegrationTest.rechazaPeriodoConFechasInvertidas)', () => {
    it('finInscripcion anterior a inicioInscripcion responde 400', () => {
        try {
            validarFechasPeriodo({
                inicioInscripcion: '2027-03-01',
                finInscripcion: '2027-02-01',
                inicioClases: '2027-03-08',
                finClases: '2027-06-30',
                finExamenes: '2027-07-31',
            });
            expect.unreachable('debia lanzar');
        }
        catch (e) {
            expect(e).toBeInstanceOf(CatalogoError);
            expect(e.statusCode).toBe(400);
        }
    });
});
/** Mapeo: OfertaIntegrationTest.validaComisionContraCuatrimestreHorasYDias (reglas puras). */
describe('comision: cuatrimestre, horas y dias (OfertaIntegrationTest.validaComisionContraCuatrimestreHorasYDias)', () => {
    it('materia C1 en periodo C2 responde 422', () => {
        expect(admiteEn('C1', 'C2')).toBe(false);
        try {
            verificarCuatrimestreYHoras('C1', 'C2', '08:00:00', '10:00:00');
            expect.unreachable('debia lanzar');
        }
        catch (e) {
            expect(e.statusCode).toBe(422);
        }
    });
    it('materia ANUAL solo se admite en C1', () => {
        expect(admiteEn('ANUAL', 'C1')).toBe(true);
        expect(admiteEn('ANUAL', 'C2')).toBe(false);
    });
    it('horaFin igual a horaInicio responde 400', () => {
        try {
            verificarCuatrimestreYHoras('C1', 'C1', '10:00:00', '10:00:00');
            expect.unreachable('debia lanzar');
        }
        catch (e) {
            expect(e.statusCode).toBe(400);
        }
    });
    it('dia XX responde 400', () => {
        expect(estadoDe(() => normalizarDias(['XX']))).toBe(400);
    });
    it('dias LU y MI se normalizan y se conservan en orden (ok.dias containsExactly LU, MI)', () => {
        expect(normalizarDias(['lu', ' MI ', 'LU'])).toBe('LU,MI');
        expect(normalizarDias(['LU', 'MI']).split(',')).toEqual(['LU', 'MI']);
    });
    it('lista vacia de dias responde 400', () => {
        expect(estadoDe(() => normalizarDias([]))).toBe(400);
    });
});
describe('turnos y franjas (OfertaService.listarTurnos)', () => {
    it('lista MANANA, TARDE, NOCHE con franjas fijas y etiquetas', () => {
        expect(listarTurnos()).toEqual([
            { codigo: 'MANANA', etiqueta: 'Manana', horaInicio: '08:00', horaFin: '10:30' },
            { codigo: 'TARDE', etiqueta: 'Tarde', horaInicio: '14:00', horaFin: '16:30' },
            { codigo: 'NOCHE', etiqueta: 'Noche', horaInicio: '18:30', horaFin: '21:00' },
        ]);
    });
    it('horaJson omite segundos solo cuando son cero', () => {
        expect(horaJson('08:00:00')).toBe('08:00');
        expect(horaJson('08:00:30')).toBe('08:00:30');
    });
});
describe('validacion de entrada de periodo y comision', () => {
    it('periodo valido se acepta', () => {
        const r = validarCrearPeriodo({
            codigo: 'P2027C1',
            anio: 2027,
            cuatrimestre: 'C1',
            inicioInscripcion: '2027-02-01',
            finInscripcion: '2027-02-20',
            inicioClases: '2027-03-01',
            finClases: '2027-06-30',
            finExamenes: '2027-07-31',
        });
        expect(r.anio).toBe(2027);
    });
    it('anio fuera de 2000..2100 o fecha imposible responde 400', () => {
        expect(estadoDe(() => validarCrearPeriodo({ codigo: 'X', anio: 1999, cuatrimestre: 'C1' }))).toBe(400);
        expect(estadoDe(() => validarCrearPeriodo({
            codigo: 'X',
            anio: 2027,
            cuatrimestre: 'C1',
            inicioInscripcion: '2027-02-30',
            finInscripcion: '2027-02-20',
            inicioClases: '2027-03-01',
            finClases: '2027-06-30',
            finExamenes: '2027-07-31',
        }))).toBe(400);
    });
    it('comision con horas HH:mm y cupo entero no negativo', () => {
        const r = validarCrearComision({
            codigo: 'A',
            turno: 'MANANA',
            sede: 'Sede Central Demo',
            dias: ['LU', 'MI'],
            horaInicio: '08:00',
            horaFin: '10:30:00',
            docenteSintetico: 'Docente sintetico 99',
            cupoTotal: 10,
        });
        expect(r.horaInicio).toBe('08:00:00');
        expect(r.horaFin).toBe('10:30:00');
        expect(estadoDe(() => validarCrearComision({ ...r, cupoTotal: -1 }))).toBe(400);
    });
    it('id de ruta no numerico responde 400', () => {
        expect(parseId('42')).toBe(42);
        expect(estadoDe(() => parseId('abc'))).toBe(400);
    });
});
//# sourceMappingURL=dominio.test.js.map