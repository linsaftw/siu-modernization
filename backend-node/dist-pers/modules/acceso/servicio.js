/**
 * Reglas de login y logout (port de ServicioAcceso.autenticar y cerrarSesion).
 * Errores uniformes: no distingue usuario inexistente de clave incorrecta.
 * La auditoria se escribe en su propia transaccion para que sobreviva al error de credenciales
 * (en Java no es @Transactional y la fila FALLO persiste).
 */
import { AppError } from '../../platform/http/errors.js';
import { withTransaction } from '../../platform/db/pool.js';
import * as repo from './repositorio.js';
export const LIMITES_LOGIN_POR_DEFECTO = {
    loginPorIp: 30,
    loginPorUsuario: 20,
    ventanaLoginSegundos: 15 * 60,
};
/**
 * Limites de login configurables por entorno. Default = valores de Java (paridad).
 * LOGIN_MAX_IP y LOGIN_MAX_USUARIO deben ser enteros positivos; si no, se usa el default.
 */
export function limitesLoginDesdeEntorno(env = process.env) {
    const entero = (valor, defecto) => {
        if (valor === undefined || valor.trim() === '')
            return defecto;
        const n = Number(valor);
        return Number.isInteger(n) && n > 0 ? n : defecto;
    };
    return {
        loginPorIp: entero(env['LOGIN_MAX_IP'], LIMITES_LOGIN_POR_DEFECTO.loginPorIp),
        loginPorUsuario: entero(env['LOGIN_MAX_USUARIO'], LIMITES_LOGIN_POR_DEFECTO.loginPorUsuario),
        ventanaLoginSegundos: LIMITES_LOGIN_POR_DEFECTO.ventanaLoginSegundos,
    };
}
/** Normaliza igual que Java: recorte y minusculas en ingles. */
export function normalizarUsuario(usuario) {
    return usuario.trim().toLowerCase();
}
export class ServicioAcceso {
    pool;
    hasher;
    limitador;
    limites;
    constructor(pool, hasher, limitador, limites = LIMITES_LOGIN_POR_DEFECTO) {
        this.pool = pool;
        this.hasher = hasher;
        this.limitador = limitador;
        this.limites = limites;
    }
    async autenticar(usuarioCrudo, clave, ip) {
        const usuario = normalizarUsuario(usuarioCrudo);
        await this.limitar('login-ip', ip, this.limites.loginPorIp);
        await this.limitar('login-usuario', usuario, this.limites.loginPorUsuario);
        const fila = await withTransaction(this.pool, (tx) => repo.buscarActivoPorUsuario(tx, usuario));
        let ok;
        if (fila !== undefined) {
            ok = await this.hasher.coincide(clave, fila.claveHash);
        }
        else {
            await this.hasher.coincideFicticio(clave);
            ok = false;
        }
        if (!ok || fila === undefined) {
            await withTransaction(this.pool, (tx) => repo.auditar(tx, null, fila?.id ?? null, 'LOGIN', 'FALLO'));
            throw new AppError(401, 'CREDENCIALES_INVALIDAS', 'Usuario o clave incorrectos.');
        }
        await withTransaction(this.pool, (tx) => repo.auditar(tx, fila.institucionId, fila.id, 'LOGIN', 'OK'));
        return {
            id: fila.id,
            institucionId: fila.institucionId,
            usuario: fila.usuario,
            rol: fila.rol,
            institucionCodigo: fila.institucionCodigo,
        };
    }
    async cerrarSesion(principal) {
        await withTransaction(this.pool, (tx) => repo.auditar(tx, principal.institucionId, principal.id, 'LOGOUT', 'OK'));
    }
    async limitar(accion, valor, maximo) {
        const permitido = await this.limitador.permitir(accion, valor, maximo, this.limites.ventanaLoginSegundos * 1000);
        if (!permitido) {
            throw new AppError(429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos. Espere antes de volver a intentar.', { retryAfterSeconds: this.limites.ventanaLoginSegundos });
        }
    }
}
//# sourceMappingURL=servicio.js.map