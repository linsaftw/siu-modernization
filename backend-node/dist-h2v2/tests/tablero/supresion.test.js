import { describe, expect, it } from 'vitest';
import { ESPEC_OFERTA, construirVista, gruposOcultos, } from '../../src/modules/tablero/agregacion.js';
import { generarCsv, celdaTexto } from '../../src/modules/tablero/csv.js';
import { aCentavos, deCentavos, ratioDecimal, validarFiltros, } from '../../src/modules/tablero/dominio.js';
import { decidirSupresion, validarK } from '../../src/modules/tablero/supresion.js';
/**
 * Mapa sintetico de oferta (institucion X, periodo 2027-1). Cada fila es una comision.
 * Poblaciones por subgrupo (carrera|materia|turno), calculadas a mano:
 *   C1|M-A|MANANA = 30   C1|M-A|TARDE = 20   C1|M-B|MANANA = 3 (< k)   C2|M-B|TARDE = 25   C2|M-C|MANANA = 12
 * Grupos por materia: M-A = 50, M-B = 28, M-C = 12.
 */
const MAPA = [
    fila('C1', 'M-A', 'c1', 'MANANA', 40, 30),
    fila('C1', 'M-A', 'c2', 'TARDE', 40, 20),
    fila('C1', 'M-B', 'c1', 'MANANA', 30, 3),
    fila('C2', 'M-B', 'c1', 'TARDE', 30, 25),
    fila('C2', 'M-C', 'c1', 'MANANA', 20, 12),
];
function fila(carrera, materia, comision, turno, cupo, inscriptos) {
    return {
        carrera,
        materia,
        comision,
        turno,
        cupo,
        inscriptos,
        docentes_requeridos: 1,
        docentes_asignados: 1,
    };
}
function filtros(parcial = {}) {
    return { institucion: 'X', periodo: '2027-1', carrera: null, turno: null, cohorte: null, ...parcial };
}
describe('supresion primaria y complementaria', () => {
    it('suprime por poblacion menor que k y deja visible el resto', () => {
        const decision = decidirSupresion([
            { clave: 'a', poblacion: 4 },
            { clave: 'b', poblacion: 5 },
            { clave: 'c', poblacion: 20 },
        ], 5);
        expect([...decision.primarias]).toEqual(['a']);
        // Una sola primaria: se suma la complementaria, el visible de menor poblacion (b = 5).
        expect([...decision.complementarias]).toEqual(['b']);
        expect([...decision.suprimidas].sort()).toEqual(['a', 'b']);
    });
    it('con dos primarias no agrega complementaria', () => {
        const decision = decidirSupresion([
            { clave: 'a', poblacion: 1 },
            { clave: 'b', poblacion: 2 },
            { clave: 'c', poblacion: 30 },
        ], 5);
        expect([...decision.suprimidas].sort()).toEqual(['a', 'b']);
        expect(decision.complementarias.size).toBe(0);
    });
    it('sin primarias no oculta nada', () => {
        const decision = decidirSupresion([
            { clave: 'a', poblacion: 5 },
            { clave: 'b', poblacion: 9 },
        ], 5);
        expect(decision.suprimidas.size).toBe(0);
    });
    it('una sola celda con poblacion menor que k se oculta sin complementaria', () => {
        const decision = decidirSupresion([{ clave: 'unica', poblacion: 2 }], 5);
        expect([...decision.suprimidas]).toEqual(['unica']);
        expect(decision.complementarias.size).toBe(0);
    });
    it('rechaza k por debajo del minimo normativo y claves duplicadas', () => {
        expect(() => validarK(4)).toThrow(RangeError);
        expect(() => decidirSupresion([{ clave: 'a', poblacion: 1 }, { clave: 'a', poblacion: 9 }], 5)).toThrow(/duplicada/);
    });
});
describe('herencia de supresion sobre el mapa de oferta', () => {
    it('oculta materias que contienen un subgrupo oculto o complementario', () => {
        const ocultos = gruposOcultos(MAPA, ESPEC_OFERTA, 5);
        // M-B hereda C1|M-B|MANANA (primaria). M-C es la complementaria del subgrupo (12, el visible de menor poblacion).
        expect([...ocultos].sort()).toEqual(['M-B', 'M-C']);
    });
    it('vista sin filtros: M-A publica metricas y ratio; M-B y M-C van suprimidas sin cifras', () => {
        const ocultos = gruposOcultos(MAPA, ESPEC_OFERTA, 5);
        const vista = construirVista(MAPA, ESPEC_OFERTA, filtros(), ocultos, 5);
        const ma = vista.find((f) => f.dimensiones['materia'] === 'M-A');
        expect(ma?.suprimido).toBe(false);
        expect(ma?.metricas).toEqual({ comisiones: 2, cupo: 80, inscriptos: 50, ocupacion: '0.6250' });
        for (const materia of ['M-B', 'M-C']) {
            const f = vista.find((x) => x.dimensiones['materia'] === materia);
            expect(f?.suprimido).toBe(true);
            expect(Object.values(f?.metricas ?? {}).every((v) => v === null)).toBe(true);
        }
    });
    it('la decision es independiente del filtro: M-B sigue oculta en turno TARDE aunque su subgrupo TARDE tenga 25', () => {
        const ocultos = gruposOcultos(MAPA, ESPEC_OFERTA, 5);
        const tarde = construirVista(MAPA, ESPEC_OFERTA, filtros({ turno: 'TARDE' }), ocultos, 5);
        const mb = tarde.find((f) => f.dimensiones['materia'] === 'M-B');
        expect(mb?.suprimido).toBe(true);
        // Sin la herencia, M-B TARDE (25) se publicaria y la diferencia con M-A total revelaria el subgrupo MANANA oculto.
        const ma = tarde.find((f) => f.dimensiones['materia'] === 'M-A');
        expect(ma?.metricas['inscriptos']).toBe(20);
    });
    it('ningun filtro cambia el conjunto de grupos ocultos', () => {
        const ocultos = gruposOcultos(MAPA, ESPEC_OFERTA, 5);
        const combinaciones = [
            {},
            { carrera: 'C1' },
            { carrera: 'C2' },
            { turno: 'MANANA' },
            { turno: 'TARDE' },
            { carrera: 'C1', turno: 'MANANA' },
        ];
        for (const parcial of combinaciones) {
            const vista = construirVista(MAPA, ESPEC_OFERTA, filtros(parcial), ocultos, 5);
            for (const f of vista) {
                const materia = f.dimensiones['materia'] ?? '';
                if (ocultos.has(materia)) {
                    expect(f.suprimido).toBe(true);
                }
            }
        }
    });
    it('nunca publica cifra por debajo de k en la vista filtrada', () => {
        const ocultos = gruposOcultos(MAPA, ESPEC_OFERTA, 5);
        const vista = construirVista(MAPA, ESPEC_OFERTA, filtros({ carrera: 'C1', turno: 'MANANA' }), ocultos, 5);
        for (const f of vista) {
            if (!f.suprimido) {
                expect(Number(f.metricas['inscriptos'])).toBeGreaterThanOrEqual(5);
            }
        }
    });
});
describe('aritmetica decimal exacta', () => {
    it('ratio con 4 decimales HALF_EVEN como BigDecimal de Java', () => {
        expect(ratioDecimal(1n, 3n)).toBe('0.3333');
        expect(ratioDecimal(2n, 3n)).toBe('0.6667');
        expect(ratioDecimal(5n, 32n)).toBe('0.1562');
        expect(ratioDecimal(3n, 32n)).toBe('0.0938');
        expect(ratioDecimal(1n, 0n)).toBeNull();
    });
    it('NUMERIC(12,2) a centavos y de vuelta sin perdida', () => {
        expect(aCentavos('12.5')).toBe(1250n);
        expect(deCentavos(1250n)).toBe('12.50');
        expect(deCentavos(aCentavos('0.07'))).toBe('0.07');
    });
});
describe('validacion de filtros (paridad con TableroController.validar)', () => {
    it('oferta exige periodo', () => {
        expect(() => validarFiltros('oferta', 'X', { institucion: 'X', periodo: null, carrera: null, turno: null, cohorte: null })).toThrow();
    });
    it('rechaza filtros que no aplican al indicador', () => {
        expect(() => validarFiltros('cobertura', 'X', { institucion: 'X', periodo: '2027-1', carrera: null, turno: 'MANANA', cohorte: null })).toThrow(/no aplica/);
        expect(() => validarFiltros('dedicaciones', 'X', { institucion: 'X', periodo: '2027-1', carrera: 'C1', turno: null, cohorte: null })).toThrow(/no aplica/);
    });
    it('rechaza periodo mal formado e institucion invalida', () => {
        expect(() => validarFiltros('oferta', 'X', { institucion: 'X', periodo: '2027-3', carrera: null, turno: null, cohorte: null })).toThrow(/AAAA-N/);
        expect(() => validarFiltros('oferta', null, { institucion: null, periodo: '2027-1', carrera: null, turno: null, cohorte: null })).toThrow(/institucion/);
    });
});
describe('CSV del tablero', () => {
    it('neutraliza formulas en celdas de texto', () => {
        expect(celdaTexto('=SUM(A1)')).toBe("'=SUM(A1)");
        expect(celdaTexto('-1')).toBe("'-1");
        expect(celdaTexto('MANANA')).toBe('MANANA');
    });
    it('escribe suprimidos vacios, decimales con escala y entrecomilla comas', () => {
        const csv = generarCsv(['materia'], ['inscriptos', 'ocupacion'], [
            { dimensiones: { materia: 'a,b' }, metricas: { inscriptos: 50, ocupacion: '0.5000' }, suprimido: false },
            { dimensiones: { materia: 'M-B' }, metricas: { inscriptos: null, ocupacion: null }, suprimido: true },
        ]);
        expect(csv).toBe('materia,inscriptos,ocupacion,suprimido\r\n"a,b",50,0.5000,false\r\nM-B,,,true\r\n');
    });
});
//# sourceMappingURL=supresion.test.js.map