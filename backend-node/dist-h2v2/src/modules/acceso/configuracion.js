export const BASE_ACCESO = '/api/demo/v1/acceso';
export const BASE_INSCRIPCION = '/api/demo/v1/inscripcion';
const PUBLICA = { tipo: 'publica' };
const AUTENTICADA = { tipo: 'autenticada' };
/** Orden identico a accesoSecurityFilterChain de Java. */
export const REGLAS_ACCESO = [
    { metodo: 'GET', ruta: `${BASE_ACCESO}/csrf`, requisito: PUBLICA },
    { metodo: 'POST', ruta: `${BASE_ACCESO}/sesiones`, requisito: PUBLICA },
    { metodo: 'POST', ruta: `${BASE_ACCESO}/recuperaciones`, requisito: PUBLICA },
    { metodo: 'POST', ruta: `${BASE_ACCESO}/recuperaciones/confirmaciones`, requisito: PUBLICA },
    { metodo: '*', ruta: `${BASE_ACCESO}/sesion`, requisito: AUTENTICADA },
    { metodo: '*', ruta: `${BASE_ACCESO}/sesiones`, requisito: AUTENTICADA },
    { metodo: '*', ruta: `${BASE_ACCESO}/usuarios`, requisito: { tipo: 'roles', roles: ['ADMIN'] } },
    { metodo: '*', ruta: `${BASE_ACCESO}/analisis`, requisito: { tipo: 'roles', roles: ['ANALISTA', 'ADMIN'] } },
    // Inscripcion: sin sesion 401; rol no alumno lo resuelve el controlador con 403.
    { metodo: '*', ruta: BASE_INSCRIPCION, requisito: AUTENTICADA },
];
export function estaEnCadenaAcceso(ruta) {
    return ruta === BASE_ACCESO || ruta.startsWith(`${BASE_ACCESO}/`)
        || ruta === BASE_INSCRIPCION || ruta.startsWith(`${BASE_INSCRIPCION}/`);
}
function coincide(regla, metodo, ruta) {
    if (regla.metodo !== '*' && regla.metodo !== metodo) {
        return false;
    }
    return ruta === regla.ruta || ruta.startsWith(`${regla.ruta}/`);
}
/**
 * Decide el acceso de una peticion. `principal` es undefined si no hay sesion valida.
 * CSRF se verifica aparte (en el plugin HTTP) y su fallo responde 403.
 */
export function decidirAcceso(metodo, ruta, principal) {
    if (!estaEnCadenaAcceso(ruta)) {
        return { tipo: 'fuera_de_cadena' };
    }
    const regla = REGLAS_ACCESO.find((r) => coincide(r, metodo, ruta));
    if (regla === undefined) {
        // denyAll: anonimo 401, autenticado 403.
        return principal === undefined ? { tipo: 'no_autenticado', status: 401 } : { tipo: 'prohibido', status: 403 };
    }
    const req = regla.requisito;
    if (req.tipo === 'publica') {
        return { tipo: 'permitida' };
    }
    if (principal === undefined) {
        return { tipo: 'no_autenticado', status: 401 };
    }
    if (req.tipo === 'autenticada') {
        return { tipo: 'permitida' };
    }
    return req.roles.includes(principal.rol) ? { tipo: 'permitida' } : { tipo: 'prohibido', status: 403 };
}
/** Cookie de sesion: HttpOnly, SameSite=Strict, Secure segun configuracion (cookieSegura). */
export function cookieDeSesion(props) {
    return { httpOnly: true, secure: props.cookieSegura, sameSite: 'Strict', path: '/' };
}
//# sourceMappingURL=configuracion.js.map