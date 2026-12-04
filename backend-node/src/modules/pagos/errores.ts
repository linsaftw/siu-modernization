/**
 * Errores del modulo pagos (port de PagosException.java). Se responden como ProblemDetail (RFC 9457):
 * title = codigo, detail = mensaje, y la propiedad "codigo" (PagosErrorHandler de Java).
 */
export class PagosError extends Error {
  readonly estado: number;
  readonly codigo: string;

  constructor(estado: number, codigo: string, mensaje: string) {
    super(mensaje);
    this.name = 'PagosError';
    this.estado = estado;
    this.codigo = codigo;
  }
}

export const pagosError = {
  idempotenciaReutilizada: (): PagosError => new PagosError(422, 'IDEMPOTENCY_KEY_REUSED',
    'La Idempotency-Key ya se uso con otro cuerpo de solicitud'),
  monedaNoPermitida: (): PagosError => new PagosError(422, 'MONEDA_NO_PERMITIDA', 'Moneda no habilitada en el sandbox'),
  montoFueraDeRango: (): PagosError => new PagosError(422, 'MONTO_FUERA_DE_RANGO',
    'El monto debe ser mayor a cero y no superar el tope del sandbox'),
  ordenNoEncontrada: (): PagosError => new PagosError(404, 'ORDEN_NO_ENCONTRADA', 'Orden no encontrada'),
  integridadDocumento: (): PagosError => new PagosError(500, 'DOCUMENTO_INTEGRIDAD',
    'El documento regenerado no coincide con el hash guardado'),
  webhookNoConfigurado: (): PagosError => new PagosError(503, 'WEBHOOK_NO_CONFIGURADO',
    'El webhook del sandbox no tiene secreto configurado'),
  firmaInvalida: (): PagosError => new PagosError(401, 'FIRMA_INVALIDA',
    'Firma o marca de tiempo del webhook invalida'),
  institucionAusente: (): PagosError => new PagosError(403, 'INSTITUCION_AUSENTE',
    'La sesion no tiene institucion asignada'),
  payloadInvalido: (detalle: string): PagosError => new PagosError(400, 'PAYLOAD_INVALIDO', detalle),
  cabeceraRequerida: (nombre: string): PagosError => new PagosError(400, 'CABECERA_REQUERIDA',
    `Falta la cabecera ${nombre}`),
};

export const CONTENT_TYPE_PROBLEM = 'application/problem+json';

export interface PagosProblem {
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly codigo: string;
  readonly instance: string;
}

/** ProblemDetail de Spring: sin type (about:blank se omite), con instance y la propiedad codigo. */
export function problemaDePagos(error: PagosError, instance: string): PagosProblem {
  return { title: error.codigo, status: error.estado, detail: error.message, codigo: error.codigo, instance };
}
