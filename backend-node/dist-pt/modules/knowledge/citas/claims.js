/** Valida forma del JSON del proveedor. Devuelve null si no cumple el esquema. */
export function parsearClaims(crudo) {
    let obj;
    try {
        obj = JSON.parse(crudo);
    }
    catch {
        return null;
    }
    if (typeof obj !== 'object' || obj === null || !Array.isArray(obj.claims))
        return null;
    const out = [];
    for (const c of obj.claims) {
        if (typeof c !== 'object' || c === null)
            return null;
        const { texto, citas } = c;
        if (typeof texto !== 'string' || texto.trim().length === 0 || !Array.isArray(citas))
            return null;
        const citasValidas = [];
        for (const k of citas) {
            if (typeof k !== 'object' || k === null)
                return null;
            const { ref, doi } = k;
            if (typeof ref !== 'string' || typeof doi !== 'string')
                return null;
            citasValidas.push({ ref, doi });
        }
        out.push({ texto, citas: citasValidas });
    }
    return out;
}
/**
 * Un claim se conserva solo si TODAS sus citas resuelven a fragmentos recuperados (mismo ref y doi)
 * y ninguna fuente esta retractada. Claims sin cita resoluble se descartan.
 * Si no queda ninguno: ABSTAINED (no inventar respuesta).
 */
export function resolverClaims(claims, fragmentos) {
    if (fragmentos.length === 0)
        return { estado: 'ABSTAINED', motivo: 'SIN_FRAGMENTOS' };
    const indice = new Map(fragmentos.map((f) => [f.ref, f]));
    const ok = [];
    for (const c of claims) {
        if (c.citas.length === 0)
            continue;
        const resuelto = c.citas.every((k) => {
            const f = indice.get(k.ref);
            return f !== undefined && f.doi === k.doi && !f.retractada && f.texto.length > 0;
        });
        if (resuelto)
            ok.push(c);
    }
    if (ok.length === 0)
        return { estado: 'ABSTAINED', motivo: 'SIN_CLAIM_CITADO_RESOLVIBLE' };
    return { estado: 'SUPPORTED', claims: ok };
}
/** Pipeline de respuesta con timeout real (AbortSignal) y validacion de esquema. */
export async function responderConClaims(proveedor, consulta, fragmentos, timeoutMs) {
    if (fragmentos.length === 0)
        return { estado: 'ABSTAINED', motivo: 'SIN_FRAGMENTOS' };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const entrada = {
        consulta,
        fragmentos: fragmentos.map((f) => ({ ref: f.ref, texto: f.texto, doi: f.doi })),
        signal: ctrl.signal,
    };
    try {
        const crudo = await Promise.race([
            proveedor.responder(entrada),
            new Promise((_, rej) => ctrl.signal.addEventListener('abort', () => rej(new Error('timeout')), { once: true })),
        ]);
        const claims = parsearClaims(crudo);
        if (claims === null)
            return { estado: 'ERROR', motivo: 'SCHEMA_INVALIDO' };
        return resolverClaims(claims, fragmentos);
    }
    catch (e) {
        if (ctrl.signal.aborted)
            return { estado: 'ERROR', motivo: 'TIMEOUT' };
        void e;
        return { estado: 'ERROR', motivo: 'PROVEEDOR_CAIDO' };
    }
    finally {
        clearTimeout(timer);
    }
}
//# sourceMappingURL=claims.js.map