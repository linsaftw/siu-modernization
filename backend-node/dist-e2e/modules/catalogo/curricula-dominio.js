/**
 * Dominio puro de carreras, planes, materias, correlatividades y evaluacion de cursada (G07).
 * Portado de CatalogoDtos.java (validaciones @Valid), Tipos.java y las reglas de CurriculaService.java.
 * Sin I/O: el servicio (curricula.ts) hace las consultas y llama aca.
 */
import { solicitudInvalida } from './problema.js';
import { CUATRIMESTRES } from './dominio.js';
export const ESTADOS_CARRERA = ['ACTIVA', 'INACTIVA'];
export const ESTADOS_PLAN = ['BORRADOR', 'VIGENTE', 'HISTORICO'];
export const TIPOS_MATERIA = ['OBLIGATORIA', 'OPTATIVA'];
/** REGULAR: para cursar se exige regularidad o aprobacion. APROBADA: para cursar se exige aprobacion. */
export const TIPOS_CORRELATIVIDAD = ['REGULAR', 'APROBADA'];
export const MOTIVO_REGULAR_O_APROBADA = 'REQUIERE_REGULAR_O_APROBADA';
export const MOTIVO_APROBADA = 'REQUIERE_APROBADA';
function textoNoVacio(valor, max) {
    if (typeof valor !== 'string') {
        return undefined;
    }
    const t = valor.trim();
    return t.length === 0 || t.length > max ? undefined : t;
}
function entero(valor, min, max) {
    if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < min || valor > max) {
        return undefined;
    }
    return valor;
}
function enumDe(valor, valores) {
    return typeof valor === 'string' && valores.includes(valor) ? valor : undefined;
}
/** Id de cuerpo (Long @NotNull). Acepta enteros positivos dentro de rango seguro. */
function idPositivo(valor) {
    return entero(valor, 1, Number.MAX_SAFE_INTEGER);
}
function objeto(body) {
    return (typeof body === 'object' && body !== null && !Array.isArray(body) ? body : {});
}
/** Fecha YYYY-MM-DD valida (LocalDate), rechazando fechas inexistentes como 2027-02-30. */
function fechaIso(valor) {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
        return undefined;
    }
    const d = new Date(`${valor}T00:00:00Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor ? undefined : valor;
}
export function validarCrearCarrera(body) {
    const b = objeto(body);
    const codigo = textoNoVacio(b['codigo'], 32);
    const nombre = textoNoVacio(b['nombre'], 160);
    const titulo = textoNoVacio(b['tituloOtorgado'], 160);
    const duracion = entero(b['duracionAnios'], 1, 10);
    if (codigo === undefined || nombre === undefined || titulo === undefined || duracion === undefined) {
        throw solicitudInvalida('Datos de carrera invalidos');
    }
    return { codigo, nombre, tituloOtorgado: titulo, duracionAnios: duracion };
}
export function validarCrearPlan(body) {
    const b = objeto(body);
    const codigo = textoNoVacio(b['codigo'], 32);
    const descripcion = textoNoVacio(b['descripcion'], 200);
    const vigente = fechaIso(b['vigenteDesde']);
    const estado = enumDe(b['estado'], ESTADOS_PLAN);
    const carga = entero(b['cargaHorariaTotal'], 0, Number.MAX_SAFE_INTEGER);
    if (codigo === undefined || descripcion === undefined || vigente === undefined || estado === undefined ||
        carga === undefined) {
        throw solicitudInvalida('Datos de plan invalidos');
    }
    return { codigo, descripcion, vigenteDesde: vigente, estado, cargaHorariaTotal: carga };
}
export function validarCrearMateria(body) {
    const b = objeto(body);
    const codigo = textoNoVacio(b['codigo'], 32);
    const nombre = textoNoVacio(b['nombre'], 160);
    const anio = entero(b['anio'], 1, 10);
    const cuatrimestre = enumDe(b['cuatrimestre'], CUATRIMESTRES);
    const tipo = enumDe(b['tipo'], TIPOS_MATERIA);
    const carga = entero(b['cargaHoraria'], 1, Number.MAX_SAFE_INTEGER);
    if (codigo === undefined || nombre === undefined || anio === undefined || cuatrimestre === undefined ||
        tipo === undefined || carga === undefined) {
        throw solicitudInvalida('Datos de materia invalidos');
    }
    return { codigo, nombre, anio, cuatrimestre, tipo, cargaHoraria: carga };
}
export function validarAgregarCorrelatividad(body) {
    const b = objeto(body);
    const materiaId = idPositivo(b['materiaId']);
    const requiere = idPositivo(b['requiereMateriaId']);
    const tipo = enumDe(b['tipo'], TIPOS_CORRELATIVIDAD);
    if (materiaId === undefined || requiere === undefined || tipo === undefined) {
        throw solicitudInvalida('Datos de correlatividad invalidos');
    }
    return { materiaId, requiereMateriaId: requiere, tipo };
}
export function validarEvaluarCursada(body) {
    const b = objeto(body);
    const materiaId = idPositivo(b['materiaId']);
    if (materiaId === undefined) {
        throw solicitudInvalida('Datos de evaluacion invalidos');
    }
    return {
        materiaId,
        regulares: listaDeIds(b['regulares']),
        aprobadas: listaDeIds(b['aprobadas']),
    };
}
function listaDeIds(valor) {
    if (valor === undefined || valor === null) {
        return [];
    }
    if (!Array.isArray(valor)) {
        throw solicitudInvalida('Datos de evaluacion invalidos');
    }
    return valor.map((v) => {
        if (v === null) {
            return null;
        }
        const id = idPositivo(v);
        if (id === undefined) {
            throw solicitudInvalida('Datos de evaluacion invalidos');
        }
        return id;
    });
}
export function grafoDesdeAristas(aristas) {
    const grafo = new Map();
    for (const a of aristas) {
        const set = grafo.get(a.materiaId) ?? new Set();
        set.add(a.requiereMateriaId);
        grafo.set(a.materiaId, set);
    }
    return grafo;
}
/** True si desde origen, siguiendo prerrequisitos (DFS con pila), se llega a destino. Portado de CurriculaService.alcanza. */
export function alcanza(origen, destino, grafo) {
    const pila = [origen];
    const visitados = new Set();
    while (pila.length > 0) {
        const actual = pila.pop();
        if (actual === destino) {
            return true;
        }
        if (!visitados.has(actual)) {
            visitados.add(actual);
            for (const siguiente of grafo.get(actual) ?? []) {
                pila.push(siguiente);
            }
        }
    }
    return false;
}
/**
 * Evalua si el alumno (ids de materias regularizadas y aprobadas) puede cursar la materia objetivo.
 * REGULAR exige regularidad o aprobacion; APROBADA exige aprobacion. Portado de CurriculaService.evaluarCursada.
 */
export function evaluarCursada(objetivoId, aristas, materiasDelPlan, regulares, aprobadas) {
    const faltantes = [];
    for (const c of aristas) {
        if (c.materiaId !== objetivoId) {
            continue;
        }
        const requiere = materiasDelPlan.get(c.requiereMateriaId);
        if (requiere === undefined) {
            continue;
        }
        const cumple = c.tipo === 'REGULAR'
            ? aprobadas.has(requiere.id) || regulares.has(requiere.id)
            : aprobadas.has(requiere.id);
        if (!cumple) {
            faltantes.push({
                requiereMateriaId: requiere.id,
                codigo: requiere.codigo,
                nombre: requiere.nombre,
                motivo: c.tipo === 'REGULAR' ? MOTIVO_REGULAR_O_APROBADA : MOTIVO_APROBADA,
            });
        }
    }
    return { materiaId: objetivoId, puedeCursar: faltantes.length === 0, faltantes };
}
//# sourceMappingURL=curricula-dominio.js.map