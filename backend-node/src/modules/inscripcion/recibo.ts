import { createHash } from 'node:crypto';

/**
 * Contenido determinista de un recibo (port de ReciboInscripcion.java). Se calcula una vez,
 * se persiste junto con su SHA-256 y nunca se regenera.
 *
 * Los instantes llegan como texto UTC con microsegundos ("YYYY-MM-DDTHH:MM:SS.ffffffZ"),
 * producido por SQL con to_char, para no perder precision en Date (solo milisegundos).
 */

export function contenidoRecibo(args: {
  numeroRecibo: string;
  tipo: string;
  institucionId: string;
  alumnoId: string;
  ofertaId: string;
  solicitudId: string;
  eventoIso: string;
}): string {
  return (
    'RECIBO DE INSCRIPCION (DEMO, DATOS SINTETICOS)\n' +
    `numero: ${args.numeroRecibo}\n` +
    `tipo: ${args.tipo}\n` +
    `institucion: ${args.institucionId}\n` +
    `alumno: ${args.alumnoId}\n` +
    `oferta: ${args.ofertaId}\n` +
    `solicitud: ${args.solicitudId}\n` +
    `evento: ${formatoIsoInstant(args.eventoIso)}\n`
  );
}

/**
 * Replica DateTimeFormatter.ISO_INSTANT sobre un instante truncado a microsegundos:
 * la fraccion se imprime con 0, 3 o 6 digitos segun corresponda (como Java).
 */
export function formatoIsoInstant(eventoIso: string): string {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{6}))?Z$/.exec(eventoIso);
  if (match === null) {
    throw new Error('instante UTC con microsegundos esperado');
  }
  const base = match[1] ?? '';
  const micros = match[2] ?? '000000';
  if (micros === '000000') {
    return `${base}Z`;
  }
  if (micros.endsWith('000')) {
    return `${base}.${micros.slice(0, 3)}Z`;
  }
  return `${base}.${micros}Z`;
}

export function sha256Hex(texto: string): string {
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}

/** Numero de recibo REC-AAAA-NNNNNN (anio UTC del evento). */
export function numeroRecibo(anio: number, secuencia: number): string {
  return `REC-${anio}-${String(secuencia).padStart(6, '0')}`;
}
