/**
 * Mapa operacion (id de docs/node/routes.tsv, ver ../../operaciones.ts) -> handler Guarani v1.
 * Una instancia por plugin: el overlay de convocatorias no se comparte entre instancias.
 * La operacion 84 (certificados) usa el handler sintetico de ../certificados.ts.
 */
import { certificadoAlumno } from '../certificados.js';
import { actualizarCurso, alumnosDeCurso, asignarComision, borrarCurso, crearCurso, docentesDeComision, listarComisiones, listarCursos, obtenerComision, obtenerCurso, ofertaCursos, quitarComision } from './cursos.js';
import { agendaPersona, comisionesDeDocente, datosAnalitico, datosPersonales, listarAlumnos, listarDocentes, listarPersonas, mesasDeDocente, obtenerDocente } from './personas.js';
import { crearHandlersInscripciones } from './inscripciones.js';
import { actividadesPlanVersion, listarPlanesVersiones, listarPropuestas, morosos, notificacionesPagos, obtenerPropuesta } from './propuestas.js';
import { OK } from './tipos.js';
/** Mismos valores que InfoGuarani.java para v1 (nombre demo, version "demo", API 1.0). */
export const INFO_GUARANI_V1 = {
    nombre: 'Campus Abierto Demo (compat Guarani sintetica)',
    version: 'demo',
    api_version: '1',
    api_major: '1',
    api_minor: '0',
};
export function crearHandlersV1() {
    const overlay = new Map();
    const insc = crearHandlersInscripciones(overlay);
    return {
        98: async () => ({ status: 200 }),
        99: async () => OK(INFO_GUARANI_V1),
        84: certificadoAlumno,
        85: insc['listarConvocatorias'],
        86: insc['listarInscripciones'],
        87: insc['listarInscripcionesMesas'],
        88: insc['listarPreinscriptos'],
        90: listarPropuestas,
        92: obtenerPropuesta,
        94: listarPlanesVersiones,
        95: actividadesPlanVersion,
        96: notificacionesPagos,
        97: morosos,
        101: insc['actualizarConvocatoria'],
        102: insc['definicionConvocatoria'],
        103: insc['aspirantesConvocatoria'],
        105: insc['agendaPreinscripto'],
        106: insc['inscripcionPorId'],
        107: listarPersonas,
        108: agendaPersona,
        109: datosAnalitico,
        110: datosPersonales,
        111: listarDocentes,
        112: obtenerDocente,
        113: comisionesDeDocente,
        114: mesasDeDocente,
        115: listarAlumnos,
        125: listarCursos,
        126: crearCurso,
        127: obtenerCurso,
        128: actualizarCurso,
        129: borrarCurso,
        130: alumnosDeCurso,
        131: asignarComision,
        132: quitarComision,
        133: listarComisiones,
        134: obtenerComision,
        135: docentesDeComision,
        136: ofertaCursos,
    };
}
//# sourceMappingURL=index.js.map