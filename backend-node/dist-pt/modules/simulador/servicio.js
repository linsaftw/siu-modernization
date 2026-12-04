/**
 * Casos de uso del simulador W03 (port de SimuladorServicio.java). Cada caso corre en una transaccion
 * (withTransaction, un solo client). Las escrituras bloquean la fila del escenario (FOR UPDATE).
 */
import { randomUUID } from 'node:crypto';
import { withTransaction } from '../../platform/db/pool.js';
import { calcular } from './calculadora.js';
import { Dec } from './decimal.js';
import { noEncontrado, reglaInvalida } from './errores.js';
import * as repo from './repositorio.js';
const INCERTIDUMBRE_POR_DEFECTO = Dec.of('0.1000');
/** Codigo opcional: null o en blanco es null; si no, sin espacios de borde. */
export function codigoOpcional(valor) {
    if (valor === null || valor === undefined || valor.trim() === '') {
        return null;
    }
    return valor.trim();
}
function escala2(v) {
    return v.setScale(2, 'HALF_UP');
}
export class SimuladorServicio {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    tx(fn) {
        return withTransaction(this.pool, fn);
    }
    async escenarioExistente(tx, id) {
        const e = await repo.buscarEscenario(tx, id, false);
        if (e === null) {
            throw noEncontrado('escenario', id);
        }
        return e;
    }
    async bloquear(tx, id) {
        const e = await repo.buscarEscenario(tx, id, true);
        if (e === null) {
            throw noEncontrado('escenario', id);
        }
        return e;
    }
    async resolverDocente(tx, escenarioId, codigo) {
        if (codigo === null) {
            return null;
        }
        const id = await repo.buscarDocenteId(tx, escenarioId, codigo);
        if (id === null) {
            throw reglaInvalida(`docente inexistente en el escenario: ${codigo}`);
        }
        return id;
    }
    crearEscenario(s) {
        return this.tx(async (tx) => {
            const id = randomUUID();
            const u = s.incertidumbre === null ? INCERTIDUMBRE_POR_DEFECTO : s.incertidumbre.setScale(4, 'HALF_UP');
            await repo.insertarEscenario(tx, {
                id, institucion: s.institucion, periodo: s.periodo, nombre: s.nombre, semanas: s.semanasDictado,
                costo: escala2(s.costoHoraReferencia), incertidumbre: u,
            });
            return this.escenarioExistente(tx, id);
        });
    }
    listarEscenarios(institucion, periodo) {
        return this.tx((tx) => repo.listarEscenarios(tx, codigoOpcional(institucion), codigoOpcional(periodo)));
    }
    detalle(escenarioId) {
        return this.tx(async (tx) => {
            const escenario = await this.escenarioExistente(tx, escenarioId);
            return {
                escenario,
                docentes: await repo.listarDocentes(tx, escenarioId),
                comisiones: await repo.listarComisiones(tx, escenarioId),
                restricciones: await repo.listarRestricciones(tx, escenarioId),
            };
        });
    }
    agregarDocente(escenarioId, s) {
        return this.tx(async (tx) => {
            await this.bloquear(tx, escenarioId);
            const id = randomUUID();
            const contratadas = escala2(s.horasContratadas);
            const reportadas = s.horasReportadas === null ? null : escala2(s.horasReportadas);
            await repo.insertarDocente(tx, id, escenarioId, s.codigo, contratadas, reportadas);
            await repo.incrementarVersion(tx, escenarioId);
            return { id, codigo: s.codigo, horasContratadas: contratadas, horasReportadas: reportadas };
        });
    }
    agregarComision(escenarioId, s) {
        return this.tx(async (tx) => {
            await this.bloquear(tx, escenarioId);
            const docenteCodigo = codigoOpcional(s.docenteCodigo);
            const docenteId = await this.resolverDocente(tx, escenarioId, docenteCodigo);
            const id = randomUUID();
            const frente = escala2(s.horasFrenteSemana);
            const noDocentes = escala2(s.horasNoDocentesSemana);
            await repo.insertarComision(tx, id, escenarioId, {
                materia: s.materia, comision: s.comision, cupo: s.cupoMaximo, alumnos: s.alumnosEsperados,
                frente, noDocentes, docenteId,
            });
            await repo.incrementarVersion(tx, escenarioId);
            return {
                id, materia: s.materia, comision: s.comision, cupoMaximo: s.cupoMaximo,
                alumnosEsperados: s.alumnosEsperados, horasFrenteSemana: frente,
                horasNoDocentesSemana: noDocentes, docenteCodigo,
            };
        });
    }
    /** Cambia el docente de una comision (what-if). Codigo vacio la deja sin docente. */
    asignarDocente(escenarioId, comisionId, s) {
        return this.tx(async (tx) => {
            await this.bloquear(tx, escenarioId);
            const docenteId = await this.resolverDocente(tx, escenarioId, codigoOpcional(s.docenteCodigo));
            if ((await repo.reasignarComision(tx, escenarioId, comisionId, docenteId)) === 0) {
                throw noEncontrado('comision', comisionId);
            }
            await repo.incrementarVersion(tx, escenarioId);
            const c = await repo.buscarComision(tx, escenarioId, comisionId);
            if (c === null) {
                throw noEncontrado('comision', comisionId);
            }
            return c;
        });
    }
    agregarRestriccion(escenarioId, s) {
        return this.tx(async (tx) => {
            await this.bloquear(tx, escenarioId);
            const materia = codigoOpcional(s.materia);
            if (s.tipo === 'COMISIONES_MINIMAS_MATERIA' && materia === null) {
                throw reglaInvalida('COMISIONES_MINIMAS_MATERIA requiere materia');
            }
            const id = randomUUID();
            const valor = escala2(s.valor);
            await repo.insertarRestriccion(tx, id, escenarioId, s.tipo, materia, valor);
            await repo.incrementarVersion(tx, escenarioId);
            return { id, tipo: s.tipo, materia, valor };
        });
    }
    /** Resultado calculado en vivo desde las entradas actuales. No persiste nada. */
    resultadoVivo(escenarioId) {
        return this.tx(async (tx) => {
            const e = await this.escenarioExistente(tx, escenarioId);
            return calcular(await this.cargarEntrada(tx, e));
        });
    }
    /** Calcula y guarda una corrida reproducible (version del escenario + hash de entradas). */
    calcularYGuardar(escenarioId) {
        return this.tx(async (tx) => {
            const e = await this.bloquear(tx, escenarioId);
            const r = calcular(await this.cargarEntrada(tx, e));
            const id = randomUUID();
            await repo.insertarCorrida(tx, id, escenarioId, {
                version: e.version,
                hash: r.hashEntradas,
                contratadas: r.horasContratadasTotal,
                asignadasSemana: r.horasAsignadasSemana.base,
                costoBase: r.costoAsignado.base,
                violaciones: r.violaciones.length,
            });
            const corrida = await repo.buscarCorrida(tx, id);
            if (corrida === null) {
                throw new Error('corrida recien insertada no encontrada');
            }
            return { corrida, resultado: r };
        });
    }
    listarCorridas(escenarioId) {
        return this.tx(async (tx) => {
            await this.escenarioExistente(tx, escenarioId);
            return repo.listarCorridas(tx, escenarioId);
        });
    }
    async cargarEntrada(tx, e) {
        const docentes = (await repo.listarDocentes(tx, e.id)).map((d) => ({
            id: d.id, codigo: d.codigo, horasContratadas: d.horasContratadas, horasReportadas: d.horasReportadas,
        }));
        const comisiones = (await repo.listarComisiones(tx, e.id)).map((c) => ({
            id: c.id, materia: c.materia, comision: c.comision, cupoMaximo: c.cupoMaximo,
            alumnosEsperados: c.alumnosEsperados, horasFrente: c.horasFrenteSemana,
            horasNoDocentes: c.horasNoDocentesSemana, docenteCodigo: c.docenteCodigo,
        }));
        const restricciones = (await repo.listarRestricciones(tx, e.id)).map((r) => ({
            id: r.id, tipo: r.tipo, materia: r.materia, valor: r.valor,
        }));
        return {
            nombre: e.nombre,
            semanasDictado: e.semanasDictado,
            costoHoraReferencia: e.costoHoraReferencia,
            incertidumbre: e.incertidumbre,
            docentes,
            comisiones,
            restricciones,
        };
    }
}
//# sourceMappingURL=servicio.js.map