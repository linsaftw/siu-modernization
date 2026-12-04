import { createHash } from 'node:crypto';
export function claveEdicion(scope, scopeId, disciplina, versiones) {
    const cuerpo = [...versiones].sort().join(',');
    return `${scope}:${scopeId}:${disciplina}:${createHash('sha256').update(cuerpo, 'utf8').digest('hex').slice(0, 16)}`;
}
/** Hash de la entrada: versiones (doi+version) y fuentes ordenadas. Cambiar una fuente cambia el hash. */
export function hashEntradaEdicion(versiones) {
    return createHash('sha256').update([...versiones].sort().join('\n'), 'utf8').digest('hex');
}
export async function obtenerEdicionComun(almacen, input) {
    const edicion = {
        id: input.id,
        tenantId: input.tenantId,
        scope: input.scope,
        scopeId: input.scopeId,
        disciplina: input.disciplina,
        claveEdicion: claveEdicion(input.scope, input.scopeId, input.disciplina, input.versiones),
        hashEntrada: hashEntradaEdicion(input.versiones),
        generacion: 1,
    };
    return almacen.insertarSiNoExiste(edicion);
}
//# sourceMappingURL=edicion.js.map