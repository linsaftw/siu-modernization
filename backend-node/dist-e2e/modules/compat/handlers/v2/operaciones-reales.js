import { certificadoAlumno } from '../certificados.js';
import { crearHandlersInscripciones } from '../v1/inscripciones.js';
import { actividadesPlanVersion, listarPlanesVersiones, morosos, notificacionesPagos } from '../v1/propuestas.js';
import { actualizarCurso, alumnosDeCurso, asignarComision, borrarCurso, crearCurso, docentesDeComision, listarComisiones, listarCursos, obtenerComision, obtenerCurso, ofertaCursos, quitarComision, } from '../v1/cursos.js';
import { agendaPersona, comisionesDeDocente, datosAnalitico, datosPersonales, listarAlumnos, listarDocentes, listarPersonas, mesasDeDocente, obtenerDocente, } from '../v1/personas.js';
import { noEncontrado, parametro } from './compartido-v2.js';
import { conDetalleJava, desdeV1, escrituraV1, validacionV1 } from './adaptadorV1.js';
import { definicionesAlumnosV2 } from './alumnosV2.js';
import { aspirantesConvocatoriaV2, definicionConvocatoriaV2, modificarConvocatoriaV2, reaperturaConvocatoriaV2, } from './convocatoriasV2.js';
import { agendaPreinscriptoV2, convocatoriasV2, inscripcionesMesasV2, inscripcionesV2, preinscriptosV2, } from './inscripcionesV2.js';
/** Overlay de convocatorias compartido por las lecturas v2 (sin escrituras v2). Las escrituras v1 usan su propio overlay. */
const OVERLAY_V2 = new Map();
const insc = crearHandlersInscripciones(OVERLAY_V2);
const h = (nombre) => insc[nombre];
const NOTA_V1 = 'mismo controlador que v1 en Java; datos sinteticos compartidos; forma v2 no validada campo a campo';
const NOTA_INSC = `${NOTA_V1}; overlay de convocatorias separado de v1`;
const status = {
    estado: 'real',
    nota: 'spec status: 200 Void si la API esta activa',
    ejecutar: async () => ({ status: 200, body: null }),
};
const info = {
    estado: 'parcial',
    nota: 'schema info opcional; version Guarani no verificada, solo api_version y nombre demo',
    ejecutar: async () => ({
        status: 200,
        body: { nombre: 'Campus Abierto Demo (compat Guarani sintetica)', version: 'demo', api_version: '2', api_major: '2', api_minor: '0' },
    }),
};
const propuestasListar = {
    estado: 'parcial',
    nota: 'lista datos sembrados del tenant; forma Propuesta del spec no validada campo a campo',
    ejecutar: async (ctx) => {
        const filas = await ctx.propuestas.listar(ctx.tx, ctx.tenantId);
        return { status: 200, body: filas.map((f) => f.datos) };
    },
};
const propuestaPorId = {
    estado: 'parcial',
    nota: 'devuelve datos sembrados; forma Propuesta del spec no validada campo a campo',
    ejecutar: async (ctx, req) => {
        const id = parametro(req.params, 'id_propuesta');
        if (id === undefined)
            return noEncontrado(req);
        const fila = await ctx.propuestas.obtener(ctx.tx, ctx.tenantId, id);
        if (fila === undefined)
            return noEncontrado(req);
        return { status: 200, body: fila.datos };
    },
};
/** Lectura v1 reusada: nota fija del mismo controlador Java. */
const reusada = (handler, nota = NOTA_V1) => ({
    estado: 'parcial',
    nota,
    ejecutar: desdeV1(handler),
});
/** Detalle 404 de cursos v2 (ControladorCursosGuarani.noExiste con el id del path). */
const cursoNoExiste = (req) => `El curso ${req.params['id_curso']} no existe.`;
const DEFINICIONES = {
    'GET /guarani/rest/v2/status': status,
    'GET /guarani/rest/v2/info': info,
    'GET /guarani/rest/v2/propuestas-formativas': propuestasListar,
    'GET /guarani/rest/v2/propuestas-formativas/{id_propuesta}': propuestaPorId,
    'GET /guarani/rest/v2/alumnos': reusada(listarAlumnos),
    'GET /guarani/rest/v2/alumnos-cambios-calidades': { estado: 'parcial', nota: 'datos sinteticos del oraculo Java (DatosSinteticosAlumnos); forma verificada contra spec', ejecutar: definicionesAlumnosV2.cambiosCalidades },
    'GET /guarani/rest/v2/alumnos-no-regulares': { estado: 'parcial', nota: 'datos sinteticos del oraculo Java (DatosSinteticosAlumnos); forma verificada contra spec', ejecutar: definicionesAlumnosV2.noRegulares },
    'GET /guarani/rest/v2/alumnos-pasivos': { estado: 'parcial', nota: 'datos sinteticos del oraculo Java (DatosSinteticosAlumnos); fecha_desde/fecha_hasta obligatorios (400)', ejecutar: definicionesAlumnosV2.pasivos },
    'GET /guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}': { estado: 'parcial', nota: 'regla sintetica (certificado par = cumple), no la de Guarani; forma AlumnoCertificado verificada', ejecutar: desdeV1(certificadoAlumno) },
    'GET /guarani/rest/v2/licencias-estudiantiles': { estado: 'parcial', nota: 'licencias sinteticas del oraculo Java (2 filas, filtro persona)', ejecutar: definicionesAlumnosV2.licencias },
    'GET /guarani/rest/v2/comisiones': reusada(listarComisiones),
    'GET /guarani/rest/v2/comisiones/{id_comision}': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(obtenerComision), (req) => `La comision ${req.params['id_comision']} no existe.`) },
    'GET /guarani/rest/v2/comisiones/{id_comision}/docentes': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(docentesDeComision), (req) => `La comision ${req.params['id_comision']} no existe.`) },
    'GET /guarani/rest/v2/convocatorias': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: convocatoriasV2 },
    'GET /guarani/rest/v2/convocatorias/{id_convocatoria}/aspirantes': { estado: 'real', nota: 'aspirantes sinteticos Java v2 (con reaperturas)', ejecutar: aspirantesConvocatoriaV2 },
    'GET /guarani/rest/v2/convocatorias/{id_convocatoria}/definicion': { estado: 'real', nota: 'definicion sintetica Java v2 (21 claves del spec v2)', ejecutar: definicionConvocatoriaV2 },
    'GET /guarani/rest/v2/cursos': reusada(listarCursos),
    'GET /guarani/rest/v2/cursos/{id_curso}': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(obtenerCurso), cursoNoExiste) },
    'GET /guarani/rest/v2/cursos/{id_curso}/alumnos': { estado: 'parcial', nota: NOTA_V1, ejecutar: conDetalleJava(desdeV1(alumnosDeCurso), cursoNoExiste) },
    'GET /guarani/rest/v2/docentes': reusada(listarDocentes),
    'GET /guarani/rest/v2/docentes/{id_docente}': reusada(obtenerDocente),
    'GET /guarani/rest/v2/docentes/{id_docente}/comisiones': reusada(comisionesDeDocente),
    'GET /guarani/rest/v2/docentes/{id_docente}/mesas': reusada(mesasDeDocente),
    'GET /guarani/rest/v2/inscripciones': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: inscripcionesV2 },
    'GET /guarani/rest/v2/inscripciones-mesas': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: inscripcionesMesasV2 },
    'GET /guarani/rest/v2/inscripciones/{id_inscripcion}': reusada(h('inscripcionPorId'), NOTA_INSC),
    'GET /guarani/rest/v2/oferta-cursos': reusada(ofertaCursos),
    'GET /guarani/rest/v2/personas': reusada(listarPersonas),
    'GET /guarani/rest/v2/personas/{persona}/agenda': reusada(agendaPersona),
    'GET /guarani/rest/v2/personas/{persona}/datosanalitico': { estado: 'parcial', nota: `${NOTA_V1}; historial con claves v2 del oraculo (CLAVES_HISTORIA_V2) no portadas`, ejecutar: desdeV1(datosAnalitico) },
    'GET /guarani/rest/v2/personas/{persona}/datospersonales': { estado: 'parcial', nota: `${NOTA_V1}; historial con claves v2 del oraculo (CLAVES_HISTORIA_V2) no portadas`, ejecutar: desdeV1(datosPersonales) },
    'GET /guarani/rest/v2/planes-versiones': reusada(listarPlanesVersiones),
    'GET /guarani/rest/v2/planes-versiones/{id_plan_version}/actividades': reusada(actividadesPlanVersion),
    'GET /guarani/rest/v2/preinscriptos': { estado: 'real', nota: 'semilla exacta de ControladorInscripcionesGuarani (Java v2)', ejecutar: preinscriptosV2 },
    'GET /guarani/rest/v2/preinscriptos/{id_preinscripcion}/agenda': { estado: 'real', nota: 'agenda sintetica de ControladorConvocatoriasGuarani (ids 1 y 2)', ejecutar: agendaPreinscriptoV2 },
    // Escrituras: cursos y comisiones persisten en compat_cursos (mismo store que v1).
    'POST /guarani/rest/v2/cursos': { estado: 'parcial', nota: `${NOTA_V1}; alta persistida en compat_cursos`, ejecutar: escrituraV1(crearCurso) },
    'PUT /guarani/rest/v2/cursos/{id_curso}': { estado: 'parcial', nota: `${NOTA_V1}; actualizacion persistida en compat_cursos`, ejecutar: escrituraV1(actualizarCurso) },
    'DELETE /guarani/rest/v2/cursos/{id_curso}': { estado: 'parcial', nota: `${NOTA_V1}; baja persistida en compat_cursos`, ejecutar: conDetalleJava(escrituraV1(borrarCurso), cursoNoExiste) },
    'PUT /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}': { estado: 'parcial', nota: `${NOTA_V1}; asignacion persistida en compat_cursos`, ejecutar: escrituraV1(asignarComision) },
    'DELETE /guarani/rest/v2/cursos/{id_curso}/comisiones/{id_comision}': { estado: 'parcial', nota: `${NOTA_V1}; quita persistida en compat_cursos`, ejecutar: conDetalleJava(escrituraV1(quitarComision), (req) => `La comision ${req.params['id_comision']} no esta vinculada al curso ${req.params['id_curso']}.`) },
    // Escritura en overlay de convocatorias (proceso), igual que el v1 de Node.
    'PUT /guarani/rest/v2/convocatorias/{id_convocatoria}': { estado: 'parcial', nota: 'definicion mutable en almacen de proceso (semilla Java v2)', ejecutar: modificarConvocatoriaV2 },
    'POST /guarani/rest/v2/reaperturas-convocatorias': { estado: 'parcial', nota: 'reapertura en almacen de proceso; 422 si ya existe (semilla Java v2)', ejecutar: reaperturaConvocatoriaV2 },
    // Solo validacion: el v1 no persiste; un exito queda 501 (no 2xx sin efecto).
    'POST /guarani/rest/v2/notificaciones-pagos': { estado: 'gap', nota: 'validacion de notificaciones; sin persistencia idempotente', ejecutar: validacionV1(notificacionesPagos, 'notificaciones de pago sin persistencia idempotente') },
    'POST /guarani/rest/v2/morosos': { estado: 'gap', nota: 'validacion de morosos; sin fuente del proceso', ejecutar: validacionV1(morosos, 'morosos sin fuente del proceso') },
};
export function definicionReal(op) {
    return DEFINICIONES[`${op.metodo} ${op.ruta}`];
}
export function handlerReal(op, def) {
    return {
        op,
        estado: def.estado,
        nota: def.nota,
        ejecutar: (ctx, req) => def.ejecutar(ctx, req, op),
    };
}
//# sourceMappingURL=operaciones-reales.js.map