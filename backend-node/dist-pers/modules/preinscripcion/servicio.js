/**
 * Casos de uso de la preinscripcion con borrador (port de PreinscripcionServicio.java, G01).
 *
 * Cada operacion corre en una transaccion PostgreSQL con un solo client (withTransaction). Las
 * escrituras toman FOR UPDATE sobre el borrador del titular: dos pestanas o dos reintentos no
 * pueden enviar dos veces ni pisar cambios ajenos.
 */
import { createHash, randomInt, timingSafeEqual, randomUUID } from 'node:crypto';
import { withTransaction } from '../../platform/db/pool.js';
import { BorradorNoEditable, actualizarPaso, buscar, buscarBorradorActivo, existeEnviada, insertarBorrador, listar, marcarEnviada, ESTADO_ENVIADA, } from './repositorio.js';
import { conflicto, noEncontrada, versionDesactualizada, validacion, } from './errores.js';
import { PASOS, ReglasCampos, ZONA_INSTITUCIONAL, compararClaves, fechaLocal, } from './reglas.js';
export const ALGORITMO = 'SHA-256';
const ALFABETO_CODIGO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LARGO_CODIGO = 8;
export class ServicioPreinscripcion {
    pool;
    reglas;
    ahora;
    constructor(pool, reglas, ahora) {
        this.pool = pool;
        this.reglas = reglas;
        this.ahora = ahora;
    }
    crear(titular, periodo, programa) {
        return withTransaction(this.pool, async (tx) => {
            if (await existeEnviada(tx, titular, periodo, programa)) {
                throw conflicto('Ya existe una preinscripción enviada para este período y programa.');
            }
            const insertados = await insertarBorrador(tx, randomUUID(), titular, periodo, programa, this.ahora());
            const borrador = await buscarBorradorActivo(tx, titular, periodo, programa);
            if (borrador === undefined) {
                throw conflicto('No fue posible abrir el borrador. Intente nuevamente.');
            }
            return { borrador: this.vista(borrador), creado: insertados === 1 };
        });
    }
    listar(titular) {
        return withTransaction(this.pool, async (tx) => (await listar(tx, titular)).map(resumen));
    }
    obtener(titular, id) {
        return withTransaction(this.pool, async (tx) => this.vista(await this.cargar(tx, titular, id, false)));
    }
    guardarPaso(titular, id, paso, version, campos) {
        return withTransaction(this.pool, async (tx) => {
            const borrador = await this.cargar(tx, titular, id, true);
            exigirBorrador(borrador);
            exigirVersion(borrador, version);
            const cambios = this.reglas.normalizarCambios(paso, campos, borrador.datos);
            try {
                await actualizarPaso(tx, id, cambios, paso.orden, this.ahora());
            }
            catch (e) {
                throw e instanceof BorradorNoEditable ? conflicto(e.message) : e;
            }
            return this.vista(await this.cargar(tx, titular, id, false));
        });
    }
    /**
     * Envia el borrador. Si ya estaba enviado devuelve la misma confirmacion (reenvio idempotente)
     * sin importar la version informada.
     */
    enviar(titular, id, version) {
        return withTransaction(this.pool, async (tx) => {
            const borrador = await this.cargar(tx, titular, id, true);
            if (borrador.estado === ESTADO_ENVIADA) {
                return { confirmacion: this.confirmacion(borrador), reenvio: true };
            }
            exigirVersion(borrador, version);
            const errores = this.reglas.erroresEnvio(borrador.datos);
            if (Object.keys(errores).length > 0) {
                throw validacion(errores);
            }
            const ahora = this.ahora();
            const codigo = nuevoCodigo(fechaLocal(ahora, ZONA_INSTITUCIONAL).slice(0, 4));
            const huella = huellaDe(borrador.id, borrador.periodo, borrador.programa, codigo, borrador.datos);
            try {
                await marcarEnviada(tx, id, ahora, codigo, huella);
            }
            catch (e) {
                throw e instanceof BorradorNoEditable ? conflicto(e.message) : e;
            }
            return { confirmacion: this.confirmacion(await this.cargar(tx, titular, id, false)), reenvio: false };
        });
    }
    obtenerConfirmacion(titular, id) {
        return withTransaction(this.pool, async (tx) => {
            const borrador = await this.cargar(tx, titular, id, false);
            if (borrador.estado !== ESTADO_ENVIADA) {
                throw conflicto('La preinscripción todavía no fue enviada.');
            }
            return this.confirmacion(borrador);
        });
    }
    async cargar(tx, titular, id, bloquear) {
        const borrador = await buscar(tx, titular, id, bloquear);
        if (borrador === undefined) {
            throw noEncontrada();
        }
        return borrador;
    }
    confirmacion(borrador) {
        const recalculada = huellaDe(borrador.id, borrador.periodo, borrador.programa, borrador.codigo ?? '', borrador.datos);
        const guardada = borrador.huella ?? '';
        return {
            id: borrador.id,
            codigo: borrador.codigo ?? '',
            periodo: borrador.periodo,
            programa: borrador.programa,
            enviadoEn: borrador.enviadoEn,
            verificacion: {
                algoritmo: ALGORITMO,
                valor: guardada,
                coincide: igualesEnTiempoConstante(recalculada, guardada),
            },
        };
    }
    vista(borrador) {
        const pasos = [];
        let listo = true;
        for (const paso of PASOS) {
            const pendientes = this.reglas.pendientes(paso, borrador.datos);
            const completo = pendientes.length === 0 && Object.keys(this.reglas.erroresFormato(paso, borrador.datos)).length === 0;
            listo = listo && completo;
            pasos.push({ clave: paso.clave, orden: paso.orden, completo, pendientes });
        }
        return {
            id: borrador.id,
            periodo: borrador.periodo,
            programa: borrador.programa,
            estado: borrador.estado,
            version: borrador.version,
            pasoActual: borrador.pasoActual,
            creadoEn: borrador.creadoEn,
            actualizadoEn: borrador.actualizadoEn,
            enviadoEn: borrador.enviadoEn,
            campos: borrador.datos,
            pasos,
            listoParaEnviar: listo,
        };
    }
}
function resumen(borrador) {
    return {
        id: borrador.id,
        periodo: borrador.periodo,
        programa: borrador.programa,
        estado: borrador.estado,
        version: borrador.version,
        pasoActual: borrador.pasoActual,
        actualizadoEn: borrador.actualizadoEn,
        enviadoEn: borrador.enviadoEn,
    };
}
function exigirBorrador(borrador) {
    if (borrador.estado === ESTADO_ENVIADA) {
        throw conflicto('La preinscripción ya fue enviada y no admite cambios.');
    }
}
function exigirVersion(borrador, version) {
    if (borrador.version !== version) {
        throw versionDesactualizada(borrador.version);
    }
}
function nuevoCodigo(anio) {
    let codigo = `PRE-${anio}-`;
    for (let i = 0; i < LARGO_CODIGO; i++) {
        codigo += ALFABETO_CODIGO.charAt(randomInt(ALFABETO_CODIGO.length));
    }
    return codigo;
}
/**
 * Huella canonica: id, periodo, programa, codigo y datos en orden de clave, un renglon por campo.
 * Igual que PreinscripcionServicio.huella en Java (String.valueOf de cada valor).
 */
export function huellaDe(id, periodo, programa, codigo, datos) {
    let canonico = `id=${id}\nperiodo=${periodo}\nprograma=${programa}\ncodigo=${codigo}\n`;
    const claves = Object.keys(datos).sort(compararClaves);
    for (const clave of claves) {
        canonico += `${clave}=${String(datos[clave])}\n`;
    }
    return createHash('sha256').update(canonico, 'utf8').digest('hex');
}
function igualesEnTiempoConstante(a, b) {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
//# sourceMappingURL=servicio.js.map