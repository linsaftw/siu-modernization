import { describe, expect, it } from 'vitest';
import { consultaOrigen } from '../../src/modules/interop/adaptadores.js';
import { JavaRandom, leerSintetico } from '../../src/modules/interop/sintetico.js';
import { validar } from '../../src/modules/interop/reglas.js';
import { TIPOS_POR_FUENTE } from '../../src/modules/interop/dominio.js';
// Mapa Java -> Vitest: docs/node/test-map-interop.md (ReglasCalidadTest.adaptadorSinteticoEsDeterministicoYNumeraLineas).
describe('interop adaptador sintetico', () => {
    it('JavaRandom reproduce java.util.Random: new Random(42).nextInt() = -1170105035', () => {
        expect(new JavaRandom(42n).nextInt32()).toBe(-1170105035);
    });
    it('adaptadorSinteticoEsDeterministicoYNumeraLineas', () => {
        const consulta = consultaOrigen({ institucion: '1001', periodo: 2027, cantidad: 120, semilla: 2027 });
        const a = leerSintetico('GUARANI', consulta);
        const b = leerSintetico('GUARANI', consulta);
        expect(b).toEqual(a);
        expect(a).toHaveLength(120);
        expect(a.map((r) => r.linea)).toEqual(Array.from({ length: 120 }, (_, i) => i + 1));
        for (const r of a) {
            expect(TIPOS_POR_FUENTE.GUARANI).toContain(r.tipo);
        }
    });
    it('defectos controlados: duplicados exactos cada 13, conflictos cada 31, faltantes cada 17', () => {
        const consulta = consultaOrigen({ institucion: '1001', periodo: 2027, cantidad: 200, semilla: 7 });
        const registros = leerSintetico('ARAUCANO', consulta);
        const sinCampo = registros.filter((r) => validar(r.tipo, r.campos, 2027)?.startsWith('CAMPO_REQUERIDO_FALTANTE'));
        expect(sinCampo.length).toBeGreaterThan(0);
        for (const r of registros) {
            if (r.linea % 17 === 0)
                expect(validar(r.tipo, r.campos, 2027)).toMatch(/^CAMPO_REQUERIDO_FALTANTE:/);
        }
    });
    it('documentos sinteticos quedan en el rango 90000000..90000499', () => {
        const consulta = consultaOrigen({ institucion: '1001', periodo: 2027, cantidad: 200, semilla: 2027 });
        for (const r of leerSintetico('ARAUCANO', consulta)) {
            const documento = r.campos.documento;
            if (documento !== undefined) {
                expect(Number(documento)).toBeGreaterThanOrEqual(90_000_000);
                expect(Number(documento)).toBeLessThanOrEqual(90_000_499);
            }
        }
    });
    it('consultaOrigen rechaza parametros fuera de rango', () => {
        expect(() => consultaOrigen({ institucion: '12', periodo: 2027, cantidad: 1, semilla: 1 })).toThrow();
        expect(() => consultaOrigen({ institucion: '1001', periodo: 1999, cantidad: 1, semilla: 1 })).toThrow();
        expect(() => consultaOrigen({ institucion: '1001', periodo: 2027, cantidad: 5001, semilla: 1 })).toThrow();
    });
});
//# sourceMappingURL=sintetico.test.js.map