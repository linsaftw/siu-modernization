/**
 * Motor de agregados del tablero W02: especificacion por indicador, decision de supresion sobre el
 * universo y vista filtrada. Funciones puras (sin SQL) para poder probarlas con mapas sinteticos.
 *
 * Invariante: la decision de ocultar un grupo depende solo de (institucion, periodo) y no de los
 * filtros de la consulta. Los filtros solo eligen que filas entran en la vista.
 */
import { compararClaves, decidirSupresion } from './supresion.js';
import { aCentavos, deCentavos, ratioDecimal } from './dominio.js';
const SEP = '\u001f';
function suma(filas) {
    return filas.reduce((acc, v) => acc + v, 0);
}
function sumaCentavos(filas) {
    return filas.reduce((acc, v) => acc + aCentavos(v), 0n);
}
function agrupar(filas, especificacion) {
    const mapa = new Map();
    for (const fila of filas) {
        const { clave, dimensiones } = especificacion.grupo(fila);
        const existente = mapa.get(clave);
        if (existente === undefined) {
            mapa.set(clave, { dimensiones, filas: [fila], poblacion: especificacion.poblacion(fila) });
        }
        else {
            existente.filas.push(fila);
            existente.poblacion += especificacion.poblacion(fila);
        }
    }
    return [...mapa.entries()]
        .map(([clave, valor]) => ({ clave, dimensiones: valor.dimensiones, poblacion: valor.poblacion, filas: valor.filas }))
        .sort((a, b) => compararDimensiones(a.dimensiones, b.dimensiones, especificacion.dimensiones));
}
function compararDimensiones(a, b, orden) {
    for (const dim of orden) {
        const c = compararClaves(a[dim] ?? '', b[dim] ?? '');
        if (c !== 0) {
            return c;
        }
    }
    return 0;
}
/**
 * Conjunto de grupos ocultos para (institucion, periodo). Se calcula sobre el universo completo:
 *  - primero decide supresion sobre subgrupos (primaria + complementaria);
 *  - hereda la ocultacion a cada grupo que contiene un subgrupo oculto;
 *  - luego aplica primaria + complementaria sobre los grupos, con las herencias ya contadas.
 */
export function gruposOcultos(universo, especificacion, k) {
    const poblacionSubgrupo = new Map();
    for (const fila of universo) {
        const sub = especificacion.subgrupo(fila);
        const grupo = especificacion.grupo(fila).clave;
        const previo = poblacionSubgrupo.get(sub);
        if (previo === undefined) {
            poblacionSubgrupo.set(sub, { grupo, poblacion: especificacion.poblacion(fila) });
        }
        else {
            previo.poblacion += especificacion.poblacion(fila);
        }
    }
    const celdasSubgrupo = [...poblacionSubgrupo.entries()].map(([clave, v]) => ({
        clave,
        poblacion: v.poblacion,
    }));
    const decisionSubgrupo = decidirSupresion(celdasSubgrupo, k);
    const heredadas = new Set();
    for (const sub of decisionSubgrupo.suprimidas) {
        const entrada = poblacionSubgrupo.get(sub);
        if (entrada !== undefined) {
            heredadas.add(entrada.grupo);
        }
    }
    const poblacionGrupo = new Map();
    for (const fila of universo) {
        const clave = especificacion.grupo(fila).clave;
        poblacionGrupo.set(clave, (poblacionGrupo.get(clave) ?? 0) + especificacion.poblacion(fila));
    }
    const celdasGrupo = [...poblacionGrupo.entries()].map(([clave, poblacion]) => ({ clave, poblacion }));
    return new Set(decidirSupresion(celdasGrupo, k, heredadas).suprimidas);
}
/** Vista publicable para un filtro: grupos presentes en el subconjunto filtrado, con supresion aplicada. */
export function construirVista(filasUniverso, especificacion, filtros, ocultos, k) {
    const visibles = filasUniverso.filter((fila) => especificacion.pasa(fila, filtros));
    return agrupar(visibles, especificacion).map((grupo) => {
        const suprimido = ocultos.has(grupo.clave) || grupo.poblacion < k;
        if (suprimido) {
            const nulas = {};
            for (const metrica of especificacion.metricas) {
                nulas[metrica] = null;
            }
            return { dimensiones: grupo.dimensiones, metricas: nulas, suprimido: true };
        }
        return { dimensiones: grupo.dimensiones, metricas: especificacion.metricasDe(grupo.filas), suprimido: false };
    });
}
export const ESPEC_OFERTA = {
    codigo: 'oferta',
    dimensiones: ['materia'],
    metricas: ['comisiones', 'cupo', 'inscriptos', 'ocupacion'],
    decimales: new Set(['ocupacion']),
    grupo: (r) => ({ clave: r.materia, dimensiones: { materia: r.materia } }),
    subgrupo: (r) => [r.carrera, r.materia, r.turno].join(SEP),
    poblacion: (r) => r.inscriptos,
    pasa: (r, f) => (f.carrera === null || r.carrera === f.carrera) && (f.turno === null || r.turno === f.turno),
    metricasDe: (filas) => {
        const cupo = suma(filas.map((r) => r.cupo));
        const inscriptos = suma(filas.map((r) => r.inscriptos));
        return {
            comisiones: filas.length,
            cupo,
            inscriptos,
            ocupacion: ratioDecimal(BigInt(inscriptos), BigInt(cupo)),
        };
    },
};
export const ESPEC_RETENCION = {
    codigo: 'retencion',
    dimensiones: ['carrera', 'cohorte', 'periodo'],
    metricas: ['ingresantes', 'retenidos', 'tasa_retencion'],
    decimales: new Set(['tasa_retencion']),
    grupo: (r) => {
        const clave = [r.carrera, r.cohorte, r.periodo].join(SEP);
        return { clave, dimensiones: { carrera: r.carrera, cohorte: r.cohorte, periodo: r.periodo } };
    },
    subgrupo: (r) => [r.carrera, r.cohorte, r.periodo].join(SEP),
    poblacion: (r) => r.ingresantes,
    pasa: (r, f) => (f.carrera === null || r.carrera === f.carrera) &&
        (f.cohorte === null || r.cohorte === f.cohorte) &&
        (f.periodo === null || r.periodo === f.periodo),
    metricasDe: (filas) => {
        const ingresantes = suma(filas.map((r) => r.ingresantes));
        const retenidos = suma(filas.map((r) => r.retenidos));
        return {
            ingresantes,
            retenidos,
            tasa_retencion: ratioDecimal(BigInt(retenidos), BigInt(ingresantes)),
        };
    },
};
/** Agregado de retencion por carrera (GET /tablero/agregados). Sin herencia por cohorte. */
export const ESPEC_AGREGADOS = {
    codigo: 'agregados',
    dimensiones: ['carrera'],
    metricas: ['poblacion', 'retenidos'],
    decimales: new Set(),
    grupo: (r) => ({ clave: r.carrera, dimensiones: { carrera: r.carrera } }),
    subgrupo: (r) => r.carrera,
    poblacion: (r) => r.ingresantes,
    pasa: (r, f) => f.carrera === null || r.carrera === f.carrera,
    metricasDe: (filas) => ({
        poblacion: suma(filas.map((r) => r.ingresantes)),
        retenidos: suma(filas.map((r) => r.retenidos)),
    }),
};
export const ESPEC_COBERTURA = {
    codigo: 'cobertura',
    dimensiones: ['carrera'],
    metricas: ['comisiones', 'docentes_requeridos', 'docentes_asignados', 'cobertura', 'comisiones_sin_cobertura'],
    decimales: new Set(['cobertura']),
    grupo: (r) => ({ clave: r.carrera, dimensiones: { carrera: r.carrera } }),
    subgrupo: (r) => r.carrera,
    poblacion: (r) => r.docentes_requeridos,
    pasa: (r, f) => f.carrera === null || r.carrera === f.carrera,
    metricasDe: (filas) => {
        const requeridos = suma(filas.map((r) => r.docentes_requeridos));
        const asignados = suma(filas.map((r) => r.docentes_asignados));
        return {
            comisiones: filas.length,
            docentes_requeridos: requeridos,
            docentes_asignados: asignados,
            cobertura: ratioDecimal(BigInt(asignados), BigInt(requeridos)),
            comisiones_sin_cobertura: filas.filter((r) => r.docentes_asignados < r.docentes_requeridos).length,
        };
    },
};
export const ESPEC_DEDICACIONES = {
    codigo: 'dedicaciones',
    dimensiones: ['dedicacion'],
    metricas: ['cargos', 'horas_contratadas', 'horas_reportadas', 'ejecucion'],
    decimales: new Set(['horas_contratadas', 'horas_reportadas', 'ejecucion']),
    grupo: (r) => ({ clave: r.dedicacion, dimensiones: { dedicacion: r.dedicacion } }),
    subgrupo: (r) => r.dedicacion,
    poblacion: (r) => r.cargos,
    pasa: () => true,
    metricasDe: (filas) => {
        const contratadas = sumaCentavos(filas.map((r) => r.horas_contratadas));
        const reportadas = sumaCentavos(filas.map((r) => r.horas_reportadas));
        return {
            cargos: suma(filas.map((r) => r.cargos)),
            horas_contratadas: deCentavos(contratadas),
            horas_reportadas: deCentavos(reportadas),
            ejecucion: ratioDecimal(reportadas, contratadas),
        };
    },
};
//# sourceMappingURL=agregacion.js.map