/**
 * Mapa operacion (id de docs/node/routes.tsv, ver ../../operaciones.ts) -> handler Guarani v1.
 * Una instancia por plugin: el overlay de convocatorias no se comparte entre instancias.
 * La operacion 84 (certificados) usa el handler sintetico de ../certificados.ts.
 */
import { certificadoAlumno } from '../certificados.js';
import type { HandlerCompat } from './tipos.js';
import { actualizarCurso, alumnosDeCurso, asignarComision, borrarCurso, crearCurso, docentesDeComision, listarComisiones, listarCursos, obtenerComision, obtenerCurso, ofertaCursos, quitarComision } from './cursos.js';
import { agendaPersona, comisionesDeDocente, datosAnalitico, datosPersonales, listarAlumnos, listarDocentes, listarPersonas, mesasDeDocente, obtenerDocente } from './personas.js';
import { crearHandlersInscripciones, type OverlayConvocatorias } from './inscripciones.js';
import { actividadesPlanVersion, listarPlanesVersiones, listarPropuestas, morosos, notificacionesPagos, obtenerPropuesta } from './propuestas.js';
import { OK } from './tipos.js';

/** Mismos valores que InfoGuarani.java para v1 (nombre demo, version "demo", API 1.0). */
export const INFO_GUARANI_V1 = {
  nombre: 'Campus Abierto Demo (compat Guarani sintetica)',
  version: 'demo',
  api_version: '1',
  api_major: '1',
  api_minor: '0',
} as const;

export function crearHandlersV1(): Readonly<Record<number, HandlerCompat>> {
  const overlay: OverlayConvocatorias = new Map();
  const insc = crearHandlersInscripciones(overlay);
  return {
    98: async () => ({ status: 200 }),
    99: async () => OK(INFO_GUARANI_V1),
    84: certificadoAlumno,
    85: insc['listarConvocatorias'] as HandlerCompat,
    86: insc['listarInscripciones'] as HandlerCompat,
    87: insc['listarInscripcionesMesas'] as HandlerCompat,
    88: insc['listarPreinscriptos'] as HandlerCompat,
    90: listarPropuestas,
    92: obtenerPropuesta,
    94: listarPlanesVersiones,
    95: actividadesPlanVersion,
    96: notificacionesPagos,
    97: morosos,
    101: insc['actualizarConvocatoria'] as HandlerCompat,
    102: insc['definicionConvocatoria'] as HandlerCompat,
    103: insc['aspirantesConvocatoria'] as HandlerCompat,
    105: insc['agendaPreinscripto'] as HandlerCompat,
    106: insc['inscripcionPorId'] as HandlerCompat,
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
