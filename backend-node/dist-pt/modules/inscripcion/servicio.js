/**
 * Reglas de inscripcion (G02) y cupos concurrentes (G03). Port de InscripcionService.java.
 *
 * Cada operacion que cambia estado corre en una sola transaccion PostgreSQL (withTransaction de
 * plataforma, mismo client). El cupo se toma con SELECT ... FOR UPDATE sobre la oferta: dos
 * peticiones sobre el ultimo cupo se serializan en la base. Ante bloqueo o deadlock la
 * transaccion se reintenta de forma acotada; la idempotencia evita duplicados en el reintento.
 */
import { withTransaction } from '../../platform/db/pool.js';
import { InscripcionError } from './errores.js';
import { sha256Hex } from './recibo.js';
import * as repo from './repositorio.js';
export const MAX_INTENTOS = 3;
/** SQLSTATE de bloqueo: serialization_failure, deadlock_detected, lock_not_available. */
const ESTADOS_SQL_BLOQUEO = new Set(['40001', '40P01', '55P03']);
export class ServicioInscripcion {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    inscribir(quien, ofertaId, carreraId, clave) {
        const hashCuerpo = sha256Hex(`ofertaId=${ofertaId}|carreraId=${carreraId ?? ''}`);
        return this.reintentandoBloqueos(() => this.enTransaccion((db) => inscribirEnTransaccion(db, quien, ofertaId, carreraId, clave, hashCuerpo)));
    }
    cancelar(quien, solicitudId) {
        return this.reintentandoBloqueos(() => this.enTransaccion((db) => cancelarEnTransaccion(db, quien, solicitudId)));
    }
    reactivar(quien, solicitudId) {
        return this.reintentandoBloqueos(() => this.enTransaccion((db) => reactivarEnTransaccion(db, quien, solicitudId)));
    }
    bajaDeListaEspera(quien, esperaId) {
        return this.reintentandoBloqueos(() => this.enTransaccion((db) => bajaDeListaEsperaEnTransaccion(db, quien, esperaId)));
    }
    ofertas(quien, carreraId, pagina, tamano) {
        return withConexion(this.pool, (db) => repo.listarOfertas(db, quien.institucionId, carreraId, tamano, pagina * tamano));
    }
    historial(quien, pagina, tamano) {
        return withConexion(this.pool, (db) => repo.listarSolicitudes(db, quien.institucionId, quien.alumnoId, tamano, pagina * tamano));
    }
    async recibos(quien, solicitudId) {
        await withConexion(this.pool, (db) => solicitudDelAlumno(db, quien, solicitudId));
        return withConexion(this.pool, (db) => repo.recibos(db, quien.institucionId, solicitudId));
    }
    listaDeEspera(quien) {
        return withConexion(this.pool, async (db) => {
            const esperas = await repo.esperasActivas(db, quien.institucionId, quien.alumnoId);
            const vistas = [];
            for (const e of esperas) {
                vistas.push({
                    id: e.id,
                    ofertaId: e.ofertaId,
                    estado: e.estado,
                    posicion: await repo.posicionEspera(db, quien.institucionId, e.ofertaId, e.id),
                });
            }
            return vistas;
        });
    }
    enTransaccion(fn) {
        return withTransaction(this.pool, (tx) => fn(tx));
    }
    /** Reintenta solo ante bloqueo; cualquier otro error sale tal cual. */
    async reintentandoBloqueos(operacion) {
        for (let intento = 1;; intento++) {
            try {
                return await operacion();
            }
            catch (error) {
                if (!esBloqueo(error)) {
                    throw error;
                }
                if (intento >= MAX_INTENTOS) {
                    throw new InscripcionError(503, 'bloqueo_no_disponible', 'No se pudo tomar el cupo a tiempo. Reintente en unos segundos.');
                }
            }
        }
    }
}
/** Conexion corta para lecturas fuera de transaccion de escritura. */
async function withConexion(pool, fn) {
    const client = await pool.connect();
    try {
        return await fn(client);
    }
    finally {
        client.release();
    }
}
// ---- transacciones ----
async function inscribirEnTransaccion(db, quien, ofertaId, carreraId, clave, hashCuerpo) {
    const inst = quien.institucionId;
    const alumno = quien.alumnoId;
    await repo.fijarTiempos(db);
    if ((await repo.reclamarIdempotencia(db, inst, alumno, clave, hashCuerpo)) === 0) {
        return reproducir(db, inst, alumno, clave, hashCuerpo);
    }
    const ahora = await repo.ahora(db);
    const oferta = await repo.bloquearOferta(db, inst, ofertaId);
    if (oferta === undefined) {
        throw new InscripcionError(404, 'oferta_no_encontrada', 'La oferta no existe en la institucion.');
    }
    if (carreraId !== undefined && carreraId !== oferta.carreraId) {
        throw new InscripcionError(422, 'oferta_de_otra_carrera', 'La oferta no pertenece a la carrera indicada.');
    }
    if (!oferta.abierta) {
        throw new InscripcionError(422, 'oferta_cerrada', 'La oferta no admite inscripciones.');
    }
    if (!(await repo.cumpleRequisitos(db, inst, ofertaId, alumno))) {
        throw new InscripcionError(422, 'requisitos_no_cumplidos', 'Faltan materias requeridas para esta oferta.');
    }
    if ((await repo.solicitudActiva(db, inst, alumno, ofertaId)) !== undefined) {
        throw new InscripcionError(409, 'ya_inscripto', 'El alumno ya tiene una inscripcion activa en esta oferta.');
    }
    if ((await repo.esperaActiva(db, inst, ofertaId, alumno)) !== undefined) {
        throw new InscripcionError(409, 'ya_en_lista_espera', 'El alumno ya figura en la lista de espera de esta oferta.');
    }
    let resultado;
    if (oferta.cupoOcupado < oferta.cupoTotal) {
        await repo.ajustarOcupado(db, inst, ofertaId, 1);
        const solicitud = await repo.insertarSolicitud(db, inst, alumno, ofertaId, 'DIRECTA', ahora);
        const numero = await repo.insertarRecibo(db, inst, solicitud, alumno, ofertaId, 'INSCRIPCION', ahora);
        await repo.auditar(db, inst, alumno, 'INSCRIBIR', solicitud, ofertaId, 'cupo confirmado');
        resultado = {
            httpStatus: 201, estado: 'CONFIRMADA', ofertaId, solicitudId: solicitud, esperaId: null,
            posicionEspera: null, reproducido: false, numeroRecibo: numero,
        };
    }
    else {
        const espera = await repo.encolar(db, inst, ofertaId, alumno, ahora);
        const posicion = await repo.posicionEspera(db, inst, ofertaId, espera);
        await repo.auditar(db, inst, alumno, 'EN_ESPERA', null, ofertaId, `sin cupo; lista de espera ${espera}`);
        resultado = {
            httpStatus: 202, estado: 'EN_ESPERA', ofertaId, solicitudId: null, esperaId: espera,
            posicionEspera: posicion, reproducido: false, numeroRecibo: null,
        };
    }
    await repo.completarIdempotencia(db, inst, alumno, clave, {
        httpStatus: resultado.httpStatus,
        estado: resultado.estado,
        ofertaId: resultado.ofertaId,
        solicitudId: resultado.solicitudId,
        esperaId: resultado.esperaId,
        posicionEspera: resultado.posicionEspera,
        numeroRecibo: resultado.numeroRecibo,
    });
    return resultado;
}
async function reproducir(db, inst, alumno, clave, hashCuerpo) {
    const previo = await repo.leerIdempotencia(db, inst, alumno, clave);
    if (previo === undefined) {
        throw new InscripcionError(409, 'idempotencia_en_curso', 'La peticion con esta clave todavia se esta procesando.');
    }
    if (previo.hashCuerpo !== hashCuerpo) {
        throw new InscripcionError(422, 'clave_con_otro_cuerpo', 'La Idempotency-Key ya se uso con un cuerpo distinto.');
    }
    return {
        httpStatus: previo.httpStatus ?? 0,
        estado: previo.estado ?? '',
        ofertaId: previo.ofertaId ?? '',
        solicitudId: previo.solicitudId,
        esperaId: previo.esperaId,
        posicionEspera: previo.posicionEspera,
        reproducido: true,
        numeroRecibo: previo.numeroRecibo,
    };
}
async function cancelarEnTransaccion(db, quien, solicitudId) {
    const inst = quien.institucionId;
    const alumno = quien.alumnoId;
    await repo.fijarTiempos(db);
    const ahora = await repo.ahora(db);
    const lectura = await solicitudDelAlumno(db, quien, solicitudId);
    const oferta = await requerido(repo.bloquearOferta(db, inst, lectura.ofertaId));
    const bloqueada = await requerido(repo.bloquearSolicitud(db, inst, solicitudId));
    if (bloqueada.estado !== 'CONFIRMADA') {
        throw new InscripcionError(409, 'no_activa', 'La solicitud ya no esta confirmada.');
    }
    verificarPlazo(oferta, ahora);
    await repo.cancelarSolicitud(db, inst, solicitudId, ahora);
    await repo.insertarRecibo(db, inst, solicitudId, alumno, oferta.ofertaId, 'ANULACION', ahora);
    await repo.auditar(db, inst, alumno, 'CANCELAR', solicitudId, oferta.ofertaId, 'baja del alumno');
    const siguiente = await repo.primeraEspera(db, inst, oferta.ofertaId);
    if (siguiente !== undefined) {
        await repo.marcarEspera(db, inst, siguiente.id, 'PROMOVIDO');
        const nueva = await repo.insertarSolicitud(db, inst, siguiente.alumnoId, oferta.ofertaId, 'PROMOCION', ahora);
        await repo.insertarRecibo(db, inst, nueva, siguiente.alumnoId, oferta.ofertaId, 'INSCRIPCION', ahora);
        await repo.auditar(db, inst, alumno, 'PROMOVER', nueva, oferta.ofertaId, `cupo transferido desde lista de espera ${siguiente.id}`);
    }
    else {
        await repo.ajustarOcupado(db, inst, oferta.ofertaId, -1);
    }
    return requerido(repo.leerSolicitud(db, inst, solicitudId));
}
async function reactivarEnTransaccion(db, quien, solicitudId) {
    const inst = quien.institucionId;
    const alumno = quien.alumnoId;
    await repo.fijarTiempos(db);
    const ahora = await repo.ahora(db);
    const lectura = await solicitudDelAlumno(db, quien, solicitudId);
    if (lectura.estado !== 'CANCELADA') {
        throw new InscripcionError(409, 'no_cancelada', 'Solo se puede reactivar una inscripcion cancelada.');
    }
    const oferta = await requerido(repo.bloquearOferta(db, inst, lectura.ofertaId));
    const bloqueada = await requerido(repo.bloquearSolicitud(db, inst, solicitudId));
    if (bloqueada.estado !== 'CANCELADA') {
        throw new InscripcionError(409, 'no_cancelada', 'Solo se puede reactivar una inscripcion cancelada.');
    }
    verificarPlazo(oferta, ahora);
    if ((await repo.solicitudActiva(db, inst, alumno, oferta.ofertaId)) !== undefined) {
        throw new InscripcionError(409, 'ya_inscripto', 'El alumno ya tiene una inscripcion activa en esta oferta.');
    }
    if ((await repo.esperaActiva(db, inst, oferta.ofertaId, alumno)) !== undefined) {
        throw new InscripcionError(409, 'ya_en_lista_espera', 'El alumno figura en la lista de espera; no puede reactivar.');
    }
    if (oferta.cupoOcupado >= oferta.cupoTotal) {
        throw new InscripcionError(409, 'cupo_agotado', 'No hay cupo disponible para reactivar la inscripcion.');
    }
    await repo.ajustarOcupado(db, inst, oferta.ofertaId, 1);
    await repo.reactivarSolicitud(db, inst, solicitudId);
    await repo.insertarRecibo(db, inst, solicitudId, alumno, oferta.ofertaId, 'INSCRIPCION', ahora);
    await repo.auditar(db, inst, alumno, 'REACTIVAR', solicitudId, oferta.ofertaId, 'reactivacion del alumno');
    return requerido(repo.leerSolicitud(db, inst, solicitudId));
}
async function bajaDeListaEsperaEnTransaccion(db, quien, esperaId) {
    const inst = quien.institucionId;
    await repo.fijarTiempos(db);
    const lectura = await repo.leerEspera(db, inst, esperaId, false);
    if (lectura === undefined || lectura.alumnoId !== quien.alumnoId) {
        throw new InscripcionError(404, 'espera_no_encontrada', 'No existe ese registro en la lista de espera.');
    }
    await repo.bloquearOferta(db, inst, lectura.ofertaId);
    const bloqueada = await repo.leerEspera(db, inst, esperaId, true);
    if (bloqueada === undefined || bloqueada.estado !== 'ESPERANDO') {
        throw new InscripcionError(409, 'no_en_espera', 'El registro ya no esta en espera.');
    }
    await repo.marcarEspera(db, inst, bloqueada.id, 'BAJA');
    await repo.auditar(db, inst, quien.alumnoId, 'BAJA_ESPERA', null, bloqueada.ofertaId, `baja de lista de espera ${bloqueada.id}`);
}
// ---- auxiliares ----
async function solicitudDelAlumno(db, quien, solicitudId) {
    const s = await repo.leerSolicitud(db, quien.institucionId, solicitudId);
    if (s === undefined || s.alumnoId !== quien.alumnoId) {
        throw new InscripcionError(404, 'solicitud_no_encontrada', 'No existe esa solicitud para el alumno.');
    }
    return s;
}
/** Equivalente a Optional.orElseThrow() de Java: una fila faltante es un error interno (500). */
async function requerido(p) {
    const valor = await p;
    if (valor === undefined) {
        throw new Error('fila inesperadamente ausente');
    }
    return valor;
}
export function verificarPlazo(oferta, ahora) {
    if (oferta.bajaHasta !== null && ahora > oferta.bajaHasta) {
        throw new InscripcionError(422, 'fuera_de_plazo_baja', 'El plazo para dar de baja o reactivar la inscripcion ya vencio.');
    }
}
/** Recorre la cadena de causas buscando un SQLSTATE de bloqueo (pg DatabaseError.code). */
export function esBloqueo(error) {
    let actual = error;
    for (let profundidad = 0; actual !== null && actual !== undefined && profundidad < 10; profundidad++) {
        if (typeof actual === 'object') {
            const codigo = actual.code;
            if (typeof codigo === 'string' && ESTADOS_SQL_BLOQUEO.has(codigo)) {
                return true;
            }
            actual = actual.cause;
        }
        else {
            return false;
        }
    }
    return false;
}
//# sourceMappingURL=servicio.js.map