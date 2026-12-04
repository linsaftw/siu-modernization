/**
 * Puerto de IA compartido. Ningun modulo de negocio conoce el proveedor concreto: reciben un AiProvider.
 * Contratos verificados contra ARK (ver docs/adr/0018-ark-ai-provider.md).
 */
/** Error del provider. El mensaje nunca contiene la clave: se redacta antes de construirlo. */
export class ErrorIA extends Error {
    codigo;
    status;
    reintentable;
    retryAfterMs;
    constructor(opciones) {
        super(opciones.mensaje);
        this.name = 'ErrorIA';
        this.codigo = opciones.codigo;
        this.status = opciones.status;
        this.reintentable = opciones.reintentable ?? false;
        this.retryAfterMs = opciones.retryAfterMs;
    }
}
//# sourceMappingURL=tipos.js.map