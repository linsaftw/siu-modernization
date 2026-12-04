import { LimitadorTasa } from '../../acceso/limitador-tasa.js';
export const LIMITE_BASIC_DEFECTO = { maximoFallos: 10, ventanaMs: 900_000 };
/** COMPAT_BASIC_MAX_FALLOS (entero > 0, default 10) y COMPAT_BASIC_VENTANA_S (segundos, default 900). */
export function configLimiteBasicDesdeEntorno(env) {
    const maximo = Number(env['COMPAT_BASIC_MAX_FALLOS']);
    const ventanaS = Number(env['COMPAT_BASIC_VENTANA_S']);
    return {
        maximoFallos: Number.isInteger(maximo) && maximo > 0 ? maximo : LIMITE_BASIC_DEFECTO.maximoFallos,
        ventanaMs: Number.isInteger(ventanaS) && ventanaS > 0 ? ventanaS * 1000 : LIMITE_BASIC_DEFECTO.ventanaMs,
    };
}
export function permitirIntentoDesde(pool) {
    const limitador = new LimitadorTasa(pool);
    return (accion, valor, maximo, ventanaMs) => limitador.permitir(accion, valor, maximo, ventanaMs);
}
/** Registra un fallo Basic para la IP. false => ya excedido: responder 429 en lugar de 401. */
export function registrarFalloBasic(permitir, ip, cfg) {
    return permitir('compat-basic-fallo', ip, cfg.maximoFallos, cfg.ventanaMs);
}
//# sourceMappingURL=limite-basic.js.map