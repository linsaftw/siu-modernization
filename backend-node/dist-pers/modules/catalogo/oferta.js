/**
 * Servicio de oferta del catalogo (periodos, comisiones, cupos, docente). Portado de OfertaService.java.
 * Cada operacion corre dentro de una transaccion con el mismo client (withTransaction de la plataforma).
 */
import { withTransaction } from '../../platform/db/pool.js';
import { normalizarDias, validarFechasPeriodo, verificarCuatrimestreYHoras, } from './dominio.js';
import { conflicto, noEncontrado } from './problema.js';
import { comisionesDeDocente as comisionesDeDocenteRepo, consultaDesde, cuatrimestreDeMateria, cuatrimestreDePeriodo, existeComisionPorCodigo, existePeriodoPorCodigo, existePeriodoPorId, insertarComision, insertarPeriodo, liberarCupoAtomico, listarComisionesPorPeriodo, listarPeriodos as listarPeriodosRepo, nombresDeMaterias, obtenerComisionPorId, requeridasDe, reservarCupoAtomico, } from './repositorio.js';
/** Hora de comision: ComisionDto (LocalTime) serializa siempre HH:mm:ss en el oraculo Java ("08:00:00"). */
const horaApi = (hms) => (hms.length === 5 ? `${hms}:00` : hms);
function periodoDto(p) {
    return {
        id: Number(p.id),
        codigo: p.codigo,
        anio: p.anio,
        cuatrimestre: p.cuatrimestre,
        inicioInscripcion: p.inicio_inscripcion,
        finInscripcion: p.fin_inscripcion,
        inicioClases: p.inicio_clases,
        finClases: p.fin_clases,
        finExamenes: p.fin_examenes,
    };
}
function comisionDto(c) {
    const cupoTotal = Number(c.cupo_total);
    const cupoOcupado = Number(c.cupo_ocupado);
    return {
        id: Number(c.id),
        materiaId: Number(c.materia_id),
        periodoId: Number(c.periodo_id),
        codigo: c.codigo,
        turno: c.turno,
        sede: c.sede,
        dias: c.dias.split(','),
        horaInicio: horaApi(c.hora_inicio),
        horaFin: horaApi(c.hora_fin),
        docenteSintetico: c.docente_sintetico,
        cupoTotal,
        cupoOcupado,
        cupoDisponible: cupoTotal - cupoOcupado,
        estado: c.estado,
    };
}
async function obtenerOFallar(db, id) {
    const c = await obtenerComisionPorId(db, id);
    if (c === undefined)
        throw noEncontrado('Comision', id);
    return c;
}
export function crearPeriodoSobre(pool, r) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        if (await existePeriodoPorCodigo(db, r.codigo)) {
            throw conflicto(`Ya existe el periodo ${r.codigo}`);
        }
        validarFechasPeriodo(r);
        const id = await insertarPeriodo(db, r);
        return periodoDto({
            id,
            codigo: r.codigo,
            anio: r.anio,
            cuatrimestre: r.cuatrimestre,
            inicio_inscripcion: r.inicioInscripcion,
            fin_inscripcion: r.finInscripcion,
            inicio_clases: r.inicioClases,
            fin_clases: r.finClases,
            fin_examenes: r.finExamenes,
        });
    });
}
export function listarPeriodosSobre(pool) {
    return withTransaction(pool, async (tx) => (await listarPeriodosRepo(consultaDesde(tx))).map(periodoDto));
}
export function crearComisionSobre(pool, materiaId, periodoId, r) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        const materiaCuatri = await cuatrimestreDeMateria(db, materiaId);
        if (materiaCuatri === undefined)
            throw noEncontrado('Materia', materiaId);
        const periodoCuatri = await cuatrimestreDePeriodo(db, periodoId);
        if (periodoCuatri === undefined)
            throw noEncontrado('Periodo', periodoId);
        verificarCuatrimestreYHoras(materiaCuatri, periodoCuatri, r.horaInicio, r.horaFin);
        const dias = normalizarDias(r.dias);
        if (await existeComisionPorCodigo(db, materiaId, periodoId, r.codigo)) {
            throw conflicto(`Ya existe la comision ${r.codigo} para la materia y periodo`);
        }
        const id = await insertarComision(db, {
            materiaId,
            periodoId,
            codigo: r.codigo,
            turno: r.turno,
            sede: r.sede,
            dias,
            horaInicio: r.horaInicio,
            horaFin: r.horaFin,
            docenteSintetico: r.docenteSintetico,
            cupoTotal: r.cupoTotal,
        });
        return comisionDto(await obtenerOFallar(db, id));
    });
}
export function listarComisionesSobre(pool, periodoId, materiaId) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        if (!(await existePeriodoPorId(db, periodoId)))
            throw noEncontrado('Periodo', periodoId);
        return (await listarComisionesPorPeriodo(db, periodoId, materiaId)).map(comisionDto);
    });
}
export function obtenerComisionSobre(pool, id) {
    return withTransaction(pool, async (tx) => comisionDto(await obtenerOFallar(consultaDesde(tx), id)));
}
/**
 * Reserva un cupo. El UPDATE condicional es atomico: si compiten por el ultimo lugar, uno gana y el resto 409.
 */
export function reservarCupoSobre(pool, id) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        if ((await reservarCupoAtomico(db, id)) === 0) {
            const actual = await obtenerOFallar(db, id);
            if (actual.estado !== 'ABIERTA')
                throw conflicto(`La comision ${id} esta cerrada`);
            throw conflicto(`Sin cupo disponible en la comision ${id}`);
        }
        return comisionDto(await obtenerOFallar(db, id));
    });
}
/** Libera un cupo reservado. Nunca deja el contador negativo. */
export function liberarCupoSobre(pool, id) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        if ((await liberarCupoAtomico(db, id)) === 0) {
            await obtenerOFallar(db, id);
            throw conflicto(`No hay cupos ocupados para liberar en la comision ${id}`);
        }
        return comisionDto(await obtenerOFallar(db, id));
    });
}
/** Comisiones del docente titular de la sesion. El usuario sale del principal, nunca de la URL. */
export function comisionesDeDocenteSobre(pool, usuario) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        const mias = await comisionesDeDocenteRepo(db, usuario);
        if (mias.length === 0)
            return [];
        const requeridasPorMateria = new Map();
        for (const c of mias) {
            const materiaId = Number(c.materia_id);
            if (!requeridasPorMateria.has(materiaId)) {
                requeridasPorMateria.set(materiaId, await requeridasDe(db, materiaId));
            }
        }
        const ids = new Set(requeridasPorMateria.keys());
        for (const lista of requeridasPorMateria.values())
            for (const r of lista)
                ids.add(r);
        const nombres = await nombresDeMaterias(db, [...ids]);
        const etiqueta = (id) => nombres.get(id) ?? `Materia sintetica ${id}`;
        return mias.map((c) => {
            const materiaId = Number(c.materia_id);
            return {
                id: String(c.id),
                materia: etiqueta(materiaId),
                turno: c.turno,
                cupo: Number(c.cupo_total),
                inscriptos: Number(c.cupo_ocupado),
                correlativas: (requeridasPorMateria.get(materiaId) ?? []).map((r) => etiqueta(r)),
            };
        });
    });
}
//# sourceMappingURL=oferta.js.map