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

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/** Devuelve las direcciones IP a las que resuelve un host. Inyectable en tests. */
export type ResolutorDns = (hostname: string) => Promise<readonly string[]>;

const resolverDnsReal: ResolutorDns = async (hostname) => {
  const registros = await lookup(hostname, { all: true, verbatim: true });
  return registros.map((r) => r.address);
};

function ipv4Privada(ip: string): boolean {
  const partes = ip.split('.').map(Number);
  const a = partes[0] ?? -1;
  const b = partes[1] ?? -1;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** true si la IP es loopback, privada, link-local, CGNAT, multicast/reservada o no parseable (fail closed). */
export function ipEsPrivada(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return ipv4Privada(ip);
  if (version === 6) {
    const bajo = ip.toLowerCase();
    const mapeada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(bajo);
    if (mapeada?.[1] !== undefined) return ipv4Privada(mapeada[1]);
    return (
      bajo === '::' ||
      bajo === '::1' ||
      /^f[cd]/.test(bajo) ||
      /^fe[89ab]/.test(bajo) ||
      bajo.startsWith('ff')
    );
  }
  return true;
}

/**
 * Anti DNS rebinding: resuelve el host de la URL saliente y rechaza si CUALQUIER direccion es privada.
 * Llamar despues de validarUrlSaliente y antes de fetch.
 */
export async function verificarDestinoResuelto(url: URL, resolver: ResolutorDns = resolverDnsReal): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) !== 0 ? [host] : await resolver(host);
  if (ips.length === 0) throw new Error('host sin resolucion DNS');
  for (const ip of ips) {
    if (ipEsPrivada(ip)) throw new Error('destino resuelve a direccion privada o reservada');
  }
}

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
