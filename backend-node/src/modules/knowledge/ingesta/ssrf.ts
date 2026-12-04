/**
 * Allowlist de salida para la ingesta de fuentes. Solo HTTPS, sin credenciales,
 * sin puertos distintos de 443 y solo hosts publicos declarados.
 * Rechaza por construccion localhost, IPs privadas, metadata cloud y file://.
 */
export const HOSTS_SALIDA_PERMITIDOS: ReadonlySet<string> = new Set([
  'api.crossref.org',
  'api.openalex.org',
  'doi.org',
]);

export function validarUrlSaliente(
  raw: string,
  allowlist: ReadonlySet<string> = HOSTS_SALIDA_PERMITIDOS,
): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('URL saliente invalida');
  }
  if (url.protocol !== 'https:') throw new Error('protocolo no permitido en salida');
  if (url.username !== '' || url.password !== '') throw new Error('credenciales en URL no permitidas');
  if (url.port !== '' && url.port !== '443') throw new Error('puerto no permitido en salida');
  if (!allowlist.has(url.hostname.toLowerCase())) throw new Error(`host fuera de allowlist: ${url.hostname}`);
  return url;
}
