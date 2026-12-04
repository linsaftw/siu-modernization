/** Ingesta de metadata: DOI canonico, licencia, retractacion, dedupe y allowlist de hosts. Sin scraping ni texto sin licencia abierta. */
export const LICENCIAS_TEXTO_ABIERTO = ['CC-BY-4.0', 'CC-BY-SA-4.0', 'CC0-1.0'];
/** Hosts permitidos para ingesta (SSRF allowlist). Cualquier otro host se rechaza antes de fetch. */
export const HOSTS_INGESTA_PERMITIDOS = new Set(['api.crossref.org', 'api.openalex.org']);
const PATRON_DOI = /^10\.\d{4,9}\/[^\s]+$/;
/** Canonicaliza un DOI: quita prefijos de resolver, pasa a minuscula, valida forma. */
export function canonicalDoi(entrada) {
    let s = entrada.trim();
    s = s.replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '');
    s = s.replace(/^doi:\s*/i, '');
    s = s.toLowerCase();
    return PATRON_DOI.test(s) ? { ok: true, doi: s } : { ok: false, motivo: 'DOI_INVALIDO' };
}
/** Valida que una URL de ingesta use https y host permitido. Devuelve null si es valida, o el motivo. */
export function validarUrlIngesta(url) {
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return 'SCHEME_NO_PERMITIDO';
    }
    if (parsed.protocol !== 'https:')
        return 'SCHEME_NO_PERMITIDO';
    if (!HOSTS_INGESTA_PERMITIDOS.has(parsed.hostname))
        return 'SSRF_HOST_NO_PERMITIDO';
    return null;
}
/** El texto completo solo puede guardarse con licencia abierta conocida. */
export function textoPermitido(licencia) {
    return LICENCIAS_TEXTO_ABIERTO.includes(licencia);
}
/**
 * Normaliza y deduplica registros por (DOI canonico, version). Registros identicos se colapsan.
 * Registros con metadata distinta para la misma clave son conflicto: no se elige uno en silencio.
 */
export function ingerirRegistros(registros) {
    const porClave = new Map();
    let descartados = 0;
    for (const r of registros) {
        const c = canonicalDoi(r.doiCrudo);
        if (!c.ok)
            return { ok: false, motivo: 'DOI_INVALIDO' };
        const v = {
            doi: c.doi,
            version: r.version,
            titulo: r.titulo.trim(),
            origen: r.origen,
            licencia: r.licencia,
            textoPermitido: textoPermitido(r.licencia),
            retractacion: r.retractacion,
            retractada: r.retractacion === 'RETRACTED',
        };
        const clave = `${c.doi}|${r.version}`;
        const previo = porClave.get(clave);
        if (!previo) {
            porClave.set(clave, v);
            continue;
        }
        if (previo.titulo !== v.titulo || previo.licencia !== v.licencia || previo.retractacion !== v.retractacion) {
            return { ok: false, motivo: 'CONFLICTO_METADATA', doi: c.doi };
        }
        descartados += 1;
    }
    return { ok: true, versiones: [...porClave.values()].sort((a, b) => (a.doi + a.version < b.doi + b.version ? -1 : 1)), descartados };
}
/** Reintento acotado con backoff exponencial y timeout por intento (AbortSignal). */
export async function conReintentos(operacion, opciones) {
    let ultimo;
    for (let i = 1; i <= opciones.intentos; i += 1) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), opciones.timeoutMs);
        try {
            return await operacion(ctrl.signal);
        }
        catch (e) {
            ultimo = e;
            if (i === opciones.intentos || !opciones.esReintentable(e))
                break;
            await new Promise((r) => setTimeout(r, opciones.backoffMs * 2 ** (i - 1)));
        }
        finally {
            clearTimeout(timer);
        }
    }
    throw ultimo;
}
//# sourceMappingURL=doi.js.map