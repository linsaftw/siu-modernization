import { createHash, timingSafeEqual } from 'node:crypto';
/** Igual al oraculo Java (curl -i). El hook global de platform/http tambien lo fija en todo 401. */
export const CABECERA_WWW_AUTHENTICATE = 'Basic realm="Realm"';
/** Compara digests SHA-256 de longitud fija para no filtrar longitud con timingSafeEqual. */
function igualSeguro(a, b) {
    const da = createHash('sha256').update(a, 'utf8').digest();
    const db = createHash('sha256').update(b, 'utf8').digest();
    return timingSafeEqual(da, db);
}
export function verificarBasic(cabeceraAutorizacion, configurada) {
    if (configurada === undefined || configurada.usuario.length === 0 || configurada.clave.length === 0) {
        return { ok: false, motivo: 'sin_configurar' };
    }
    if (cabeceraAutorizacion === undefined || cabeceraAutorizacion.length === 0) {
        return { ok: false, motivo: 'sin_cabecera' };
    }
    const partes = cabeceraAutorizacion.split(' ');
    if (partes.length !== 2 || partes[0] !== 'Basic' || partes[1] === undefined) {
        return { ok: false, motivo: 'esquema_invalido' };
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(partes[1])) {
        return { ok: false, motivo: 'base64_invalido' };
    }
    const decodificado = Buffer.from(partes[1], 'base64').toString('utf8');
    const separador = decodificado.indexOf(':');
    if (separador < 0) {
        return { ok: false, motivo: 'base64_invalido' };
    }
    const usuario = decodificado.slice(0, separador);
    const clave = decodificado.slice(separador + 1);
    const okUsuario = igualSeguro(usuario, configurada.usuario);
    const okClave = igualSeguro(clave, configurada.clave);
    return okUsuario && okClave ? { ok: true } : { ok: false, motivo: 'credenciales_invalidas' };
}
/** Lee COMPAT_BASIC_USUARIO/COMPAT_BASIC_CLAVE del entorno. Ausente => undefined (fail closed). */
export function credencialesDesdeEntorno(env) {
    const usuario = env['COMPAT_BASIC_USUARIO'];
    const clave = env['COMPAT_BASIC_CLAVE'];
    if (usuario === undefined || clave === undefined || usuario === '' || clave === '')
        return undefined;
    return { usuario, clave };
}
//# sourceMappingURL=basic.js.map