/**
 * Allowlist de salida para la ingesta de fuentes. Solo HTTPS, sin credenciales,
 * sin puertos distintos de 443 y solo hosts publicos declarados.
 * Rechaza por construccion localhost, IPs privadas, metadata cloud y file://.
 */
export const HOSTS_SALIDA_PERMITIDOS = new Set([
    'api.crossref.org',
    'api.openalex.org',
    'doi.org',
]);
export function validarUrlSaliente(raw, allowlist = HOSTS_SALIDA_PERMITIDOS) {
    let url;
    try {
        url = new URL(raw);
    }
    catch {
        throw new Error('URL saliente invalida');
    }
    if (url.protocol !== 'https:')
        throw new Error('protocolo no permitido en salida');
    if (url.username !== '' || url.password !== '')
        throw new Error('credenciales en URL no permitidas');
    if (url.port !== '' && url.port !== '443')
        throw new Error('puerto no permitido en salida');
    if (!allowlist.has(url.hostname.toLowerCase()))
        throw new Error(`host fuera de allowlist: ${url.hostname}`);
    return url;
}
//# sourceMappingURL=ssrf.js.map