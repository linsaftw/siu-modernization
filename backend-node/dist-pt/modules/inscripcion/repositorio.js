/**
 * Acceso SQL del modulo inscripcion (port de InscripcionRepository.java). SQL explicito con
 * parametros $n de pg; todas las consultas filtran por institucion_id y se ejecutan con el
 * mismo client de la transaccion. Orden de bloqueo: idempotencia -> oferta -> solicitud/espera.
 *
 * Instantes: se leen como texto UTC con microsegundos (ISO_UTC) para no perder precision.
 */
import { randomUUID } from 'node:crypto';
import { numeroRecibo, contenidoRecibo, sha256Hex } from './recibo.js';
/** Expresion SQL: instante -> texto UTC con 6 decimales ("...SS.ffffffZ"). */
const ISO_UTC = (columna) => `to_char((${columna}) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const SELECT_SOLICITUD = `
SELECT id, institucion_id, alumno_id, oferta_id, estado, origen,
       ${ISO_UTC('creada_at')} AS creada_at, ${ISO_UTC('cancelada_at')} AS cancelada_at
FROM inscripcion_solicitud`;
const SELECT_ESPERA = `
SELECT id, institucion_id, oferta_id, alumno_id, estado
FROM inscripcion_lista_espera`;
const SELECT_OFERTA = `
SELECT oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta,
       ${ISO_UTC('baja_hasta')} AS baja_hasta, carrera_id
FROM inscripcion_oferta`;
function filas(resultado) {
    return resultado.rows;
}
function primera(resultado) {
    return resultado.rows[0];
}
/** Fija limites de la transaccion: fallo rapido ante bloqueos y consultas colgadas. */
export async function fijarTiempos(db) {
    await db.query("SET LOCAL lock_timeout = '5s'");
    await db.query("SET LOCAL statement_timeout = '15s'");
}
/** Instante de la transaccion (now() de PostgreSQL), como texto UTC con microsegundos. */
export async function ahora(db) {
    const r = await db.query(`SELECT ${ISO_UTC('now()')} AS ahora`);
    return primera(r).ahora;
}
// ---- idempotencia ----
/** 1 si la clave es nueva para (institucion, alumno); 0 si ya existe (se reproduce). */
export async function reclamarIdempotencia(db, inst, alumno, clave, hashCuerpo) {
    const r = await db.query(`INSERT INTO inscripcion_idempotencia (institucion_id, alumno_id, clave, hash_cuerpo)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (institucion_id, alumno_id, clave) DO NOTHING`, [inst, alumno, clave, hashCuerpo]);
    return r.rowCount ?? 0;
}
export async function leerIdempotencia(db, inst, alumno, clave) {
    const r = await db.query(`SELECT hash_cuerpo, http_status, estado_resultado, oferta_id, solicitud_id, espera_id,
            posicion_espera, numero_recibo
     FROM inscripcion_idempotencia
     WHERE institucion_id = $1 AND alumno_id = $2 AND clave = $3`, [inst, alumno, clave]);
    const fila = primera(r);
    if (fila === undefined) {
        return undefined;
    }
    return {
        hashCuerpo: String(fila['hash_cuerpo']).trim(),
        httpStatus: fila['http_status'] === null ? null : Number(fila['http_status']),
        estado: fila['estado_resultado'] ?? null,
        ofertaId: fila['oferta_id'] ?? null,
        solicitudId: fila['solicitud_id'] ?? null,
        esperaId: fila['espera_id'] === null ? null : Number(fila['espera_id']),
        posicionEspera: fila['posicion_espera'] === null ? null : Number(fila['posicion_espera']),
        numeroRecibo: fila['numero_recibo'] ?? null,
    };
}
export async function completarIdempotencia(db, inst, alumno, clave, res) {
    await db.query(`UPDATE inscripcion_idempotencia
     SET http_status = $1, estado_resultado = $2, oferta_id = $3,
         solicitud_id = $4, espera_id = $5, posicion_espera = $6, numero_recibo = $7
     WHERE institucion_id = $8 AND alumno_id = $9 AND clave = $10`, [res.httpStatus, res.estado, res.ofertaId, res.solicitudId, res.esperaId, res.posicionEspera,
        res.numeroRecibo, inst, alumno, clave]);
}
// ---- ofertas y cupos ----
/** Bloquea la fila de la oferta hasta el fin de la transaccion. */
export async function bloquearOferta(db, inst, ofertaId) {
    const r = await db.query(`${SELECT_OFERTA} WHERE institucion_id = $1 AND oferta_id = $2 FOR UPDATE`, [inst, ofertaId]);
    const fila = primera(r);
    return fila === undefined ? undefined : mapOferta(fila);
}
/** Ofertas de la institucion; carreraId undefined = todas las carreras. */
export async function listarOfertas(db, inst, carreraId, limite, desplazamiento) {
    const params = [inst];
    let sql = `${SELECT_OFERTA} WHERE institucion_id = $1`;
    if (carreraId !== undefined) {
        params.push(carreraId);
        sql += ` AND carrera_id = $${params.length}`;
    }
    params.push(limite, desplazamiento);
    sql += ` ORDER BY codigo, oferta_id LIMIT $${params.length - 1} OFFSET $${params.length}`;
    const r = await db.query(sql, params);
    return filas(r).map(mapOferta);
}
/** Cambia el cupo ocupado. El CHECK de la tabla impide superar cupo_total. */
export async function ajustarOcupado(db, inst, ofertaId, delta) {
    const r = await db.query(`UPDATE inscripcion_oferta SET cupo_ocupado = cupo_ocupado + $1
     WHERE institucion_id = $2 AND oferta_id = $3`, [delta, inst, ofertaId]);
    if (r.rowCount !== 1) {
        throw new Error(`oferta inexistente al ajustar cupo: ${ofertaId}`);
    }
}
/** true si el alumno aprobo todas las materias requeridas por la oferta. */
export async function cumpleRequisitos(db, inst, ofertaId, alumno) {
    const r = await db.query(`SELECT count(*)::int AS faltantes FROM inscripcion_requisito r
     WHERE r.institucion_id = $1 AND r.oferta_id = $2
       AND NOT EXISTS (
         SELECT 1 FROM inscripcion_materia_aprobada m
         WHERE m.institucion_id = r.institucion_id AND m.alumno_id = $3
           AND m.materia_codigo = r.materia_requerida)`, [inst, ofertaId, alumno]);
    return Number(primera(r).faltantes) === 0;
}
// ---- solicitudes ----
export async function leerSolicitud(db, inst, id) {
    const r = await db.query(`${SELECT_SOLICITUD} WHERE institucion_id = $1 AND id = $2`, [inst, id]);
    const fila = primera(r);
    return fila === undefined ? undefined : mapSolicitud(fila);
}
export async function bloquearSolicitud(db, inst, id) {
    const r = await db.query(`${SELECT_SOLICITUD} WHERE institucion_id = $1 AND id = $2 FOR UPDATE`, [inst, id]);
    const fila = primera(r);
    return fila === undefined ? undefined : mapSolicitud(fila);
}
export async function solicitudActiva(db, inst, alumno, ofertaId) {
    const r = await db.query(`SELECT id FROM inscripcion_solicitud
     WHERE institucion_id = $1 AND alumno_id = $2 AND oferta_id = $3 AND estado = 'CONFIRMADA'`, [inst, alumno, ofertaId]);
    return primera(r)?.id;
}
export async function insertarSolicitud(db, inst, alumno, ofertaId, origen, ahoraIso) {
    const id = randomUUID();
    await db.query(`INSERT INTO inscripcion_solicitud
       (id, institucion_id, alumno_id, oferta_id, estado, origen, creada_at)
     VALUES ($1, $2, $3, $4, 'CONFIRMADA', $5, $6::timestamptz)`, [id, inst, alumno, ofertaId, origen, ahoraIso]);
    return id;
}
export async function cancelarSolicitud(db, inst, id, ahoraIso) {
    const r = await db.query(`UPDATE inscripcion_solicitud SET estado = 'CANCELADA', cancelada_at = $1::timestamptz
     WHERE institucion_id = $2 AND id = $3 AND estado = 'CONFIRMADA'`, [ahoraIso, inst, id]);
    if (r.rowCount !== 1) {
        throw new Error(`solicitud no confirmada al cancelar: ${id}`);
    }
}
export async function reactivarSolicitud(db, inst, id) {
    const r = await db.query(`UPDATE inscripcion_solicitud SET estado = 'CONFIRMADA', cancelada_at = NULL
     WHERE institucion_id = $1 AND id = $2 AND estado = 'CANCELADA'`, [inst, id]);
    if (r.rowCount !== 1) {
        throw new Error(`solicitud no cancelada al reactivar: ${id}`);
    }
}
export async function listarSolicitudes(db, inst, alumno, limite, desplazamiento) {
    const r = await db.query(`${SELECT_SOLICITUD}
     WHERE institucion_id = $1 AND alumno_id = $2
     ORDER BY creada_at DESC, id LIMIT $3 OFFSET $4`, [inst, alumno, limite, desplazamiento]);
    return filas(r).map(mapSolicitud);
}
// ---- lista de espera ----
export async function esperaActiva(db, inst, ofertaId, alumno) {
    const r = await db.query(`${SELECT_ESPERA}
     WHERE institucion_id = $1 AND oferta_id = $2 AND alumno_id = $3 AND estado = 'ESPERANDO'`, [inst, ofertaId, alumno]);
    const fila = primera(r);
    return fila === undefined ? undefined : mapEspera(fila);
}
export async function encolar(db, inst, ofertaId, alumno, ahoraIso) {
    const r = await db.query(`INSERT INTO inscripcion_lista_espera (institucion_id, oferta_id, alumno_id, estado, creada_at)
     VALUES ($1, $2, $3, 'ESPERANDO', $4::timestamptz)
     RETURNING id`, [inst, ofertaId, alumno, ahoraIso]);
    return Number(primera(r).id);
}
/** Posicion 1-based entre los que siguen esperando. */
export async function posicionEspera(db, inst, ofertaId, esperaId) {
    const r = await db.query(`SELECT count(*)::int AS anteriores FROM inscripcion_lista_espera
     WHERE institucion_id = $1 AND oferta_id = $2 AND estado = 'ESPERANDO' AND id <= $3`, [inst, ofertaId, esperaId]);
    return Number(primera(r).anteriores);
}
export async function primeraEspera(db, inst, ofertaId) {
    const r = await db.query(`${SELECT_ESPERA}
     WHERE institucion_id = $1 AND oferta_id = $2 AND estado = 'ESPERANDO'
     ORDER BY id LIMIT 1 FOR UPDATE`, [inst, ofertaId]);
    const fila = primera(r);
    return fila === undefined ? undefined : mapEspera(fila);
}
export async function leerEspera(db, inst, id, bloquear) {
    const r = await db.query(`${SELECT_ESPERA} WHERE institucion_id = $1 AND id = $2${bloquear ? ' FOR UPDATE' : ''}`, [inst, id]);
    const fila = primera(r);
    return fila === undefined ? undefined : mapEspera(fila);
}
export async function esperasActivas(db, inst, alumno) {
    const r = await db.query(`${SELECT_ESPERA}
     WHERE institucion_id = $1 AND alumno_id = $2 AND estado = 'ESPERANDO'
     ORDER BY id`, [inst, alumno]);
    return filas(r).map(mapEspera);
}
export async function marcarEspera(db, inst, id, estado) {
    await db.query(`UPDATE inscripcion_lista_espera SET estado = $1 WHERE institucion_id = $2 AND id = $3`, [estado, inst, id]);
}
// ---- recibos y auditoria ----
/**
 * Emite recibo REC-anio-NNNNNN. La fila de secuencia queda bloqueada hasta el fin de la
 * transaccion: numeros consecutivos en orden de confirmacion, sin huecos tras rollback.
 */
export async function insertarRecibo(db, inst, solicitudId, alumno, ofertaId, tipo, eventoIso) {
    const anio = Number(eventoIso.slice(0, 4));
    const secuencia = await siguienteSecuenciaRecibo(db, inst, anio);
    const numero = numeroRecibo(anio, secuencia);
    const contenido = contenidoRecibo({
        numeroRecibo: numero, tipo, institucionId: inst, alumnoId: alumno, ofertaId,
        solicitudId, eventoIso,
    });
    await db.query(`INSERT INTO inscripcion_recibo
       (institucion_id, numero_recibo, solicitud_id, alumno_id, oferta_id, tipo, evento_at, contenido, sha256)
     VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8, $9)`, [inst, numero, solicitudId, alumno, ofertaId, tipo, eventoIso, contenido, sha256Hex(contenido)]);
    return numero;
}
async function siguienteSecuenciaRecibo(db, inst, anio) {
    const r = await db.query(`INSERT INTO inscripcion_secuencia_recibo (institucion_id, anio, ultimo)
     VALUES ($1, $2, 1)
     ON CONFLICT (institucion_id, anio)
     DO UPDATE SET ultimo = inscripcion_secuencia_recibo.ultimo + 1
     RETURNING ultimo`, [inst, anio]);
    return Number(primera(r).ultimo);
}
export async function recibos(db, inst, solicitudId) {
    const r = await db.query(`SELECT id, numero_recibo, solicitud_id, tipo, ${ISO_UTC('evento_at')} AS evento_at,
            contenido, sha256
     FROM inscripcion_recibo
     WHERE institucion_id = $1 AND solicitud_id = $2
     ORDER BY id`, [inst, solicitudId]);
    return filas(r).map((f) => ({
        id: Number(f['id']),
        numeroRecibo: String(f['numero_recibo']),
        solicitudId: String(f['solicitud_id']),
        tipo: String(f['tipo']),
        eventoAt: String(f['evento_at']),
        contenido: String(f['contenido']),
        sha256: String(f['sha256']).trim(),
    }));
}
export async function auditar(db, inst, actor, accion, solicitudId, ofertaId, detalle) {
    await db.query(`INSERT INTO inscripcion_auditoria
       (institucion_id, actor_id, accion, solicitud_id, oferta_id, detalle)
     VALUES ($1, $2, $3, $4, $5, $6)`, [inst, actor, accion, solicitudId, ofertaId, detalle]);
}
// ---- mapeo ----
function mapOferta(f) {
    return {
        ofertaId: String(f['oferta_id']),
        codigo: String(f['codigo']),
        nombre: String(f['nombre']),
        cupoTotal: Number(f['cupo_total']),
        cupoOcupado: Number(f['cupo_ocupado']),
        abierta: Boolean(f['abierta']),
        bajaHasta: f['baja_hasta'] ?? null,
        carreraId: String(f['carrera_id']),
    };
}
function mapSolicitud(f) {
    return {
        id: String(f['id']),
        institucionId: String(f['institucion_id']),
        alumnoId: String(f['alumno_id']),
        ofertaId: String(f['oferta_id']),
        estado: String(f['estado']),
        origen: String(f['origen']),
        creadaAt: String(f['creada_at']),
        canceladaAt: f['cancelada_at'] ?? null,
    };
}
function mapEspera(f) {
    return {
        id: Number(f['id']),
        institucionId: String(f['institucion_id']),
        ofertaId: String(f['oferta_id']),
        alumnoId: String(f['alumno_id']),
        estado: String(f['estado']),
    };
}
//# sourceMappingURL=repositorio.js.map