/**
 * Reglas de notas y actas (port de NotasService.java). Autorizacion por rol y tenant en servidor;
 * toda mutacion de una acta toma el bloqueo de su fila (FOR UPDATE) dentro de una transaccion
 * con el mismo client. Orden de chequeos igual al baseline Java.
 */
import { randomUUID } from 'node:crypto';
import { withTransaction } from '../../platform/db/pool.js';
import { Decimal } from './decimal.js';
import { ROL_ADMIN, ROL_DOCENTE } from './actor.js';
import { errorNotas, NotasError } from './errores.js';
import { formatearNota, parsearNota } from './valorNota.js';
import { generarCsv } from './exportadorCsv.js';
import * as repo from './repositorio.js';
const MAXIMO_NUMERIC = Decimal.parse('9999.99');
/** Representacion canonica de historial (Calificacion.etiqueta de Java): AUS o PENDIENTE. */
const AUSENTE = 'AUS';
const PENDIENTE = 'PENDIENTE';
function invalida(mensaje) {
    return errorNotas(400, 'ESCALA_INVALIDA', mensaje);
}
function noEncontrado(codigo, mensaje) {
    return errorNotas(404, codigo, mensaje);
}
function aEscala(e) {
    return {
        id: e.id,
        nombre: e.nombre,
        minimo: formatearNota(e.minimo, e.decimales, false),
        maximo: formatearNota(e.maximo, e.decimales, false),
        decimales: e.decimales,
        notaAprobacion: formatearNota(e.notaAprobacion, e.decimales, false),
    };
}
function aCalificacion(c, escala) {
    const decimales = escala.decimales;
    const valor = c.valor === null ? null : formatearNota(c.valor, decimales, false);
    const formateado = c.valor === null ? null : formatearNota(c.valor, decimales, true);
    const aprobado = c.valor === null ? null : c.valor.compareTo(escala.notaAprobacion) >= 0;
    return { inscripcionId: c.inscripcionId, valor, valorFormateado: formateado, ausente: c.ausente, aprobado };
}
function etiqueta(c, decimales) {
    if (c.ausente) {
        return AUSENTE;
    }
    if (c.valor === null) {
        return PENDIENTE;
    }
    return formatearNota(c.valor, decimales, false);
}
function canonico(entrada, decimales) {
    if (entrada.ausente) {
        return AUSENTE;
    }
    return formatearNota(entrada.valor, decimales, false);
}
/** Interpreta la solicitud de nota. Nulo: NOTA_VACIA. Ausente y valor a la vez: NOTA_AMBIGUA. */
function interpretar(solicitud, escala) {
    if (solicitud === null) {
        throw errorNotas(400, 'NOTA_VACIA', 'Indique una nota o ausente.');
    }
    if (solicitud.ausente === true) {
        if (solicitud.valor !== null && solicitud.valor.trim() !== '') {
            throw errorNotas(400, 'NOTA_AMBIGUA', 'Indique valor o ausente, no ambos.');
        }
        return { valor: null, ausente: true };
    }
    return { valor: parsearNota(solicitud.valor, escala), ausente: false };
}
export class ServicioNotas {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    tx(fn) {
        return withTransaction(this.pool, (tx) => fn(tx));
    }
    // ---- escalas ----
    crearEscala(actor, s) {
        return this.tx(async (db) => {
            actor.exigir(ROL_ADMIN);
            const nombre = s.nombre.trim();
            const { minimo, maximo, notaAprobacion: aprobacion, decimales } = s;
            if (minimo.signum() < 0 || minimo.compareTo(maximo) >= 0) {
                throw invalida('El minimo debe ser no negativo y menor que el maximo.');
            }
            if (aprobacion.compareTo(minimo) < 0 || aprobacion.compareTo(maximo) > 0) {
                throw invalida('La nota de aprobacion debe estar dentro del rango de la escala.');
            }
            for (const limite of [minimo, maximo, aprobacion]) {
                if (limite.escalaSinCeros() > 2 || limite.compareTo(MAXIMO_NUMERIC) > 0) {
                    throw invalida('Los limites admiten hasta 2 decimales y un valor maximo de 9999,99.');
                }
            }
            const inst = actor.institucionId();
            if (await repo.existeEscalaNombre(db, inst, nombre)) {
                throw errorNotas(409, 'ESCALA_DUPLICADA', 'Ya existe una escala con ese nombre.');
            }
            const escala = {
                id: randomUUID(),
                institucionId: inst,
                nombre,
                minimo: minimo.setScale(2),
                maximo: maximo.setScale(2),
                decimales,
                notaAprobacion: aprobacion.setScale(2),
                creadaEn: new Date().toISOString(),
            };
            await repo.insertarEscala(db, escala);
            return aEscala(escala);
        });
    }
    listarEscalas(actor) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            return (await repo.escalasDeInstitucion(db, actor.institucionId())).map(aEscala);
        });
    }
    // ---- actas ----
    crearActa(actor, s) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const inst = actor.institucionId();
            const escala = await repo.escalaPorId(db, inst, s.escalaId);
            if (escala === undefined) {
                throw noEncontrado('ESCALA_NO_ENCONTRADA', 'La escala no existe en la institucion.');
            }
            const comision = s.comisionId.trim();
            const periodo = s.periodo.trim();
            if (await repo.existeActa(db, inst, comision, periodo)) {
                throw errorNotas(409, 'ACTA_DUPLICADA', 'Ya existe un acta para esa comision y periodo.');
            }
            const inscripciones = new Set();
            for (const insc of s.inscripcionIds) {
                const recortada = insc.trim();
                if (inscripciones.has(recortada)) {
                    throw errorNotas(400, 'INSCRIPCION_DUPLICADA', 'La lista contiene inscripciones repetidas.');
                }
                inscripciones.add(recortada);
            }
            const ahora = new Date().toISOString();
            const acta = {
                id: randomUUID(),
                institucionId: inst,
                comisionId: comision,
                periodo,
                escalaId: escala.id,
                estado: 'ABIERTA',
                creadaEn: ahora,
                creadaPor: actor.id,
                cerradaEn: null,
                cerradaPor: null,
            };
            await repo.insertarActa(db, acta);
            for (const insc of inscripciones) {
                await repo.insertarCalificacion(db, {
                    id: randomUUID(),
                    actaId: acta.id,
                    institucionId: inst,
                    inscripcionId: insc,
                    valor: null,
                    ausente: false,
                    actualizadaEn: ahora,
                    actualizadaPor: actor.id,
                });
            }
            await this.registrar(db, acta, null, 'ACTA_CREADA', null, null, null, actor.id, ahora);
            return this.vista(db, await this.leerActa(db, inst, acta.id), escala);
        });
    }
    verActa(actor, actaId) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const acta = await this.obtenerActa(db, actor, actaId);
            return this.vista(db, acta, await this.escala(db, acta, actor));
        });
    }
    /**
     * Acta de una comision (la mas reciente, o la del periodo indicado). El docente solo ve comisiones
     * que dicta; el admin ve cualquiera. Los alumnos salen solo con seudonimos sinteticos.
     */
    actaDeComision(actor, comisionId, periodo) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const inst = actor.institucionId();
            if (!actor.tiene(ROL_ADMIN) && !(await repo.docenteAsignadoAComision(db, actor.id, actor.institucionCodigo(), comisionId))) {
                throw errorNotas(403, 'COMISION_NO_ASIGNADA', 'La comision no esta asignada al docente de la sesion.');
            }
            const acta = await repo.actaMasRecienteDeComision(db, inst, comisionId, periodo === null ? null : periodo.trim());
            if (acta === undefined) {
                throw noEncontrado('ACTA_NO_ENCONTRADA', 'La comision no tiene acta cargada.');
            }
            const escala = await this.escala(db, acta, actor);
            const decimales = escala.decimales;
            const filas = await repo.calificacionesDeActa(db, inst, acta.id);
            const alumnos = await repo.alumnosDeInscripciones(db, actor.institucionCodigo(), filas.map((c) => c.inscripcionId));
            return {
                actaId: acta.id,
                estado: acta.estado === 'CERRADA' ? 'cerrada' : 'abierta',
                escala: {
                    minimo: escala.minimo.setScale(decimales).aNumeroJson(),
                    maximo: escala.maximo.setScale(decimales).aNumeroJson(),
                    decimales,
                    notaAprobacion: escala.notaAprobacion.setScale(decimales).aNumeroJson(),
                },
                alumnos: filas.map((c) => {
                    const legajo = alumnos.get(c.inscripcionId) ?? c.inscripcionId;
                    return {
                        inscripcionId: c.inscripcionId,
                        legajoSintetico: legajo,
                        nombreSintetico: `Alumno sintetico ${legajo}`,
                        calificacion: c.valor === null ? null : formatearNota(c.valor, decimales, false),
                    };
                }),
            };
        });
    }
    cargarNota(actor, actaId, inscripcionId, solicitud) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const acta = await this.bloquearActa(db, actor, actaId);
            if (acta.estado === 'CERRADA') {
                throw errorNotas(409, 'ACTA_CERRADA', 'El acta esta cerrada. Use correccion auditada (administracion) o reapertura.');
            }
            const escala = await this.escala(db, acta, actor);
            const calificacion = await this.obtenerCalificacion(db, acta, actor, inscripcionId);
            const entrada = interpretar(solicitud, escala);
            const tipo = calificacion.valor === null && !calificacion.ausente
                ? 'NOTA_CARGADA' : 'NOTA_MODIFICADA';
            const actualizada = await this.aplicar(db, actor, acta, calificacion, entrada, escala.decimales, tipo, null);
            return aCalificacion(actualizada, escala);
        });
    }
    cerrarActa(actor, actaId) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const acta = await this.bloquearActa(db, actor, actaId);
            if (acta.estado === 'CERRADA') {
                throw errorNotas(409, 'ACTA_YA_CERRADA', 'El acta ya esta cerrada.');
            }
            const pendientes = await repo.contarPendientes(db, actor.institucionId(), acta.id);
            if (pendientes > 0) {
                throw errorNotas(409, 'ACTA_INCOMPLETA', `Faltan ${pendientes} calificaciones por cargar o marcar como ausente.`);
            }
            const ahora = new Date().toISOString();
            const cerrada = { ...acta, estado: 'CERRADA', cerradaEn: ahora, cerradaPor: actor.id };
            await repo.actualizarEstadoActa(db, cerrada);
            await this.registrar(db, cerrada, null, 'ACTA_CERRADA', null, null, null, actor.id, ahora);
            return this.vista(db, cerrada, await this.escala(db, cerrada, actor));
        });
    }
    reabrirActa(actor, actaId, motivo) {
        return this.tx(async (db) => {
            actor.exigir(ROL_ADMIN);
            const acta = await this.bloquearActa(db, actor, actaId);
            if (acta.estado !== 'CERRADA') {
                throw errorNotas(409, 'ACTA_YA_ABIERTA', 'El acta ya esta abierta.');
            }
            const abierta = { ...acta, estado: 'ABIERTA', cerradaEn: null, cerradaPor: null };
            await repo.actualizarEstadoActa(db, abierta);
            await this.registrar(db, abierta, null, 'ACTA_REABIERTA', null, null, motivo.trim(), actor.id, new Date().toISOString());
            return this.vista(db, abierta, await this.escala(db, abierta, actor));
        });
    }
    corregirNota(actor, actaId, inscripcionId, solicitud) {
        return this.tx(async (db) => {
            actor.exigir(ROL_ADMIN);
            const acta = await this.bloquearActa(db, actor, actaId);
            if (acta.estado !== 'CERRADA') {
                throw errorNotas(409, 'ACTA_ABIERTA', 'La correccion auditada aplica a actas cerradas; en actas abiertas cargue la nota directamente.');
            }
            const escala = await this.escala(db, acta, actor);
            const calificacion = await this.obtenerCalificacion(db, acta, actor, inscripcionId);
            const entrada = interpretar({ valor: solicitud.valor, ausente: solicitud.ausente }, escala);
            const { cambio, actualizada } = await this.aplicarConCambio(db, actor, acta, calificacion, entrada, escala.decimales, 'CORRECCION_AUDITADA', solicitud.motivo.trim());
            if (!cambio) {
                throw errorNotas(409, 'SIN_CAMBIOS', 'La correccion no modifica la calificacion actual.');
            }
            return aCalificacion(actualizada, escala);
        });
    }
    verHistorial(actor, actaId) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const acta = await this.obtenerActa(db, actor, actaId);
            return (await repo.historialDeActa(db, actor.institucionId(), acta.id)).map(aHistorial);
        });
    }
    /** CSV del acta. El decimal ya viene validado por el plugin (coma o punto). */
    exportarCsv(actor, actaId, decimalComa) {
        return this.tx(async (db) => {
            actor.exigir(ROL_DOCENTE, ROL_ADMIN);
            const acta = await this.obtenerActa(db, actor, actaId);
            const escala = await this.escala(db, acta, actor);
            const encabezado = ['inscripcion_id', 'valor', 'estado'];
            const filas = [];
            for (const c of await repo.calificacionesDeActa(db, actor.institucionId(), acta.id)) {
                const valor = c.valor === null ? '' : formatearNota(c.valor, escala.decimales, decimalComa);
                const estado = c.ausente ? 'AUSENTE' : c.valor === null ? 'PENDIENTE' : 'CALIFICADA';
                filas.push([c.inscripcionId, valor, estado]);
            }
            return generarCsv(encabezado, filas, decimalComa);
        });
    }
    // ---- internos ----
    async aplicar(db, actor, acta, calificacion, entrada, decimales, tipo, motivo) {
        return (await this.aplicarConCambio(db, actor, acta, calificacion, entrada, decimales, tipo, motivo))
            .actualizada;
    }
    /** Aplica la entrada si cambia el valor canonico; registra historial solo cuando hay cambio. */
    async aplicarConCambio(db, actor, acta, calificacion, entrada, decimales, tipo, motivo) {
        const antes = etiqueta(calificacion, decimales);
        const despues = canonico(entrada, decimales);
        if (antes === despues) {
            return { cambio: false, actualizada: calificacion };
        }
        const ahora = new Date().toISOString();
        const nuevo = entrada.valor === null ? null : entrada.valor.setScale(decimales);
        const actualizada = {
            ...calificacion,
            valor: nuevo,
            ausente: entrada.ausente,
            actualizadaEn: ahora,
            actualizadaPor: actor.id,
        };
        await repo.actualizarCalificacion(db, actualizada);
        await this.registrar(db, acta, calificacion.inscripcionId, tipo, antes, despues, motivo, actor.id, ahora);
        return { cambio: true, actualizada };
    }
    async registrar(db, acta, inscripcionId, tipo, antes, despues, motivo, actor, ahora) {
        await repo.insertarHistorial(db, {
            institucionId: acta.institucionId,
            actaId: acta.id,
            inscripcionId,
            tipo,
            antes,
            despues,
            motivo,
            actor,
            ocurridoEn: ahora,
        });
    }
    async obtenerActa(db, actor, actaId) {
        const acta = await repo.actaPorId(db, actor.institucionId(), actaId);
        if (acta === undefined) {
            throw noEncontrado('ACTA_NO_ENCONTRADA', 'El acta no existe.');
        }
        return acta;
    }
    async leerActa(db, inst, actaId) {
        const acta = await repo.actaPorId(db, inst, actaId);
        if (acta === undefined) {
            throw noEncontrado('ACTA_NO_ENCONTRADA', 'El acta no existe.');
        }
        return acta;
    }
    async bloquearActa(db, actor, actaId) {
        const acta = await repo.bloquearActa(db, actor.institucionId(), actaId);
        if (acta === undefined) {
            throw noEncontrado('ACTA_NO_ENCONTRADA', 'El acta no existe.');
        }
        return acta;
    }
    async escala(db, acta, actor) {
        const escala = await repo.escalaPorId(db, actor.institucionId(), acta.escalaId);
        if (escala === undefined) {
            throw noEncontrado('ESCALA_NO_ENCONTRADA', 'La escala del acta no existe.');
        }
        return escala;
    }
    async obtenerCalificacion(db, acta, actor, inscripcionId) {
        const c = await repo.calificacionEnActa(db, actor.institucionId(), acta.id, inscripcionId);
        if (c === undefined) {
            throw noEncontrado('INSCRIPCION_NO_EN_ACTA', 'La inscripcion no pertenece a esta acta.');
        }
        return c;
    }
    async vista(db, acta, escala) {
        const filas = await repo.calificacionesDeActa(db, acta.institucionId, acta.id);
        const pendientes = await repo.contarPendientes(db, acta.institucionId, acta.id);
        return {
            id: acta.id,
            comisionId: acta.comisionId,
            periodo: acta.periodo,
            estado: acta.estado,
            escala: aEscala(escala),
            creadaEn: acta.creadaEn,
            cerradaEn: acta.cerradaEn,
            pendientes,
            calificaciones: filas.map((c) => aCalificacion(c, escala)),
        };
    }
}
function aHistorial(h) {
    return {
        id: h.id,
        inscripcionId: h.inscripcionId,
        tipo: h.tipo,
        antes: h.antes,
        despues: h.despues,
        motivo: h.motivo,
        actor: h.actor,
        ocurridoEn: h.ocurridoEn,
    };
}
//# sourceMappingURL=servicio.js.map