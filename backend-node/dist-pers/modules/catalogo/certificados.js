/**
 * Certificados demo verificables (G07) bajo /api/demo/v1/catalogo/certificados.
 * Portado de CertificadoController.java y CertificadoService.java. El contenido se serializa una vez,
 * se guarda tal cual y se firma con SHA-256; la verificacion recalcula el hash sobre el texto almacenado.
 */
import { createHash, randomInt } from 'node:crypto';
import { withTransaction } from '../../platform/db/pool.js';
import { consultaDesde } from './repositorio.js';
import { noEncontrado, validacionBean } from './problema.js';
import { obtenerCarrera, obtenerPlan, listarMaterias } from './curricula-repositorio.js';
export const LEYENDA_CERTIFICADO = 'Documento demo con datos sinteticos. Sin validez academica ni administrativa.';
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LONGITUD_CODIGO = 12;
const TIPOS_CERTIFICADO = ['PLAN_DE_ESTUDIOS'];
/** Bean validation de EmitirCertificadoRequest: planId @NotNull, tipo enum, legajo DEMO-\d{4,8}. */
export function validarEmitirCertificado(body) {
    const b = (typeof body === 'object' && body !== null && !Array.isArray(body) ? body : {});
    const planId = b['planId'];
    const tipo = b['tipo'];
    const legajo = b['legajoSintetico'];
    if (typeof planId !== 'number' || !Number.isSafeInteger(planId)) {
        throw validacionBean('planId invalido');
    }
    if (typeof tipo !== 'string' || !TIPOS_CERTIFICADO.includes(tipo)) {
        throw validacionBean('tipo invalido');
    }
    if (typeof legajo !== 'string' || !/^DEMO-\d{4,8}$/.test(legajo)) {
        throw validacionBean('legajoSintetico invalido');
    }
    return { planId, tipo, legajoSintetico: legajo };
}
export function sha256Hex(texto) {
    return createHash('sha256').update(texto, 'utf8').digest('hex');
}
async function nuevoCodigoUnico(db) {
    for (;;) {
        let codigo = '';
        for (let i = 0; i < LONGITUD_CODIGO; i++) {
            codigo += ALFABETO.charAt(randomInt(ALFABETO.length));
        }
        const r = await db.query('SELECT 1 AS x FROM catalogo_certificado WHERE codigo_verificacion = $1', [codigo]);
        if (r.rows.length === 0)
            return codigo;
    }
}
export async function emitirCertificadoSobre(pool, institucion, r) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        const plan = await obtenerPlan(db, r.planId);
        if (plan === undefined)
            throw noEncontrado('Plan', r.planId);
        const carreraId = Number(plan.carrera_id);
        const carrera = await obtenerCarrera(db, carreraId);
        if (carrera === undefined)
            throw noEncontrado('Carrera', carreraId);
        const materias = (await listarMaterias(db, Number(plan.id)))
            .slice()
            .sort((a, b) => a.anio - b.anio || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0))
            .map((m) => ({
            codigo: m.codigo,
            nombre: m.nombre,
            anio: m.anio,
            cuatrimestre: m.cuatrimestre,
            tipo: m.tipo,
            cargaHoraria: m.carga_horaria,
        }));
        const contenido = {
            institucion,
            carrera: carrera.nombre,
            tituloOtorgado: carrera.titulo_otorgado,
            plan: `${plan.codigo} - ${plan.descripcion}`,
            vigenteDesde: plan.vigente_desde,
            materias,
            leyenda: LEYENDA_CERTIFICADO,
        };
        const json = JSON.stringify(contenido);
        const sha = sha256Hex(json);
        const codigo = await nuevoCodigoUnico(db);
        await db.query('INSERT INTO catalogo_certificado (codigo_verificacion, tipo, plan_id, legajo_sintetico, contenido_json, sha256) VALUES ($1, $2, $3, $4, $5, $6)', [codigo, r.tipo, Number(plan.id), r.legajoSintetico, json, sha]);
        return {
            codigoVerificacion: codigo,
            tipo: r.tipo,
            planId: Number(plan.id),
            legajoSintetico: r.legajoSintetico,
            sha256: sha,
            contenido,
        };
    });
}
export async function verificarCertificadoSobre(pool, codigo) {
    return withTransaction(pool, async (tx) => {
        const db = consultaDesde(tx);
        const r = await db.query('SELECT tipo, legajo_sintetico, contenido_json, sha256 FROM catalogo_certificado WHERE codigo_verificacion = $1', [codigo]);
        const c = r.rows[0];
        if (c === undefined)
            throw noEncontrado('Certificado', codigo);
        const recalculado = sha256Hex(c.contenido_json);
        return {
            codigoVerificacion: codigo,
            valido: recalculado === c.sha256,
            tipo: c.tipo,
            legajoSintetico: c.legajo_sintetico,
            sha256Almacenado: c.sha256,
            sha256Recalculado: recalculado,
        };
    });
}
//# sourceMappingURL=certificados.js.map