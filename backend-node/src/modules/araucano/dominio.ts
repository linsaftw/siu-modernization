/**
 * Dominio puro del modulo araucano (Slot 14). Port de ArchivoAraucano.java, AraucanoPeriodo.java,
 * AraucanoException.java y las validaciones de AraucanoCatalogoService/AraucanoExportService.
 *
 * Sin acceso a base de datos ni HTTP. Las columnas y el separador de cada archivo son PROVISIONALES
 * (LAYOUT_VERSION = 'PROVISIONAL-V0'): el layout publicado por Araucano no es publico. Ver GAPS.
 * No se inventa layout real: exportar sin layout verificado debe responder ARAU-409-LAYOUT-NO-VERIFICADO.
 */

/** Version de layout que el backend Java declara hoy. Cualquier layout real requiere autorizacion. */
export const LAYOUT_VERSION = 'PROVISIONAL-V0' as const;

/** Codificaciones que el oraculo Java acepta (ver tests codificacionRechaza... / codificacionIso88591...). */
export const CODIFICACIONES = ['UTF-8', 'ISO-8859-1'] as const;
export type Codificacion = (typeof CODIFICACIONES)[number];

export interface DefinicionArchivo {
  readonly numero: 0 | 1 | 2 | 3 | 13;
  readonly nombre: string;
  /** Columnas provisionales (PROVISIONAL-V0). No son el layout publicado. */
  readonly columnas: readonly string[];
}

/** Espejo de ArchivoAraucano.java. Orden de declaracion conservado. */
export const ARCHIVOS: readonly DefinicionArchivo[] = [
  {
    numero: 0,
    nombre: 'Alumnos',
    columnas: ['alumno_id', 'anio_ingreso', 'calidad'],
  },
  {
    numero: 1,
    nombre: 'Oferta academica',
    columnas: [
      'alumno_id',
      'codigo_titulo',
      'anio_ingreso',
      'fecha_egreso',
      'forma_ingreso',
      'unidad_academica',
      'dependencia_ingreso',
      'dependencia_egreso',
    ],
  },
  {
    numero: 2,
    nombre: 'Actividades aprobadas o desaprobadas',
    columnas: ['alumno_id', 'tipo', 'fecha', 'codigo_actividad'],
  },
  {
    numero: 3,
    nombre: 'Actividades regularizadas',
    columnas: ['alumno_id', 'tipo', 'anio_cursada', 'dependencia_cursada'],
  },
  {
    numero: 13,
    nombre: 'Estudiantes internacionales de movilidad',
    columnas: ['alumno_id', 'tipo'],
  },
];

export const NUMEROS_ARCHIVO: readonly number[] = ARCHIVOS.map((a) => a.numero);

/** Codigos de error estables (mismos strings que el backend Java). */
export const CODIGOS_ERROR = {
  SOLICITUD_ARCHIVO: 'ARAU-400-ARCHIVO',
  SOLICITUD_ARCHIVOS: 'ARAU-400-ARCHIVOS',
  SOLICITUD_PERIODO: 'ARAU-400-PERIODO',
  SOLICITUD_CODIFICACION: 'ARAU-400-CODIFICACION',
  SOLICITUD_NOMBRE: 'ARAU-400-NOMBRE',
  SOLICITUD_CODIGO: 'ARAU-400-CODIGO',
  SOLICITUD_PAGINA: 'ARAU-400-PAGINA',
  SOLICITUD_CONFIRMACION: 'ARAU-400-CONFIRMACION',
  SESION_ROL: 'ARAU-403-ROL',
  SESION_INSTITUCION: 'ARAU-403-INSTITUCION',
  SINTETICO_DESHABILITADO: 'ARAU-403-SINTETICO-DESHABILITADO',
  EXPORTACION_NO_ENCONTRADA: 'ARAU-404-EXPORTACION',
  LAYOUT_NO_VERIFICADO: 'ARAU-409-LAYOUT-NO-VERIFICADO',
  VALIDACION: 'ARAU-422-VALIDACION',
} as const;

export type CodigoError = (typeof CODIGOS_ERROR)[keyof typeof CODIGOS_ERROR];

export const MAX_DETALLES_ERROR = 200;

export interface DetalleError {
  archivo: number | null;
  fila: number | null;
  campo: string | null;
  codigo: string;
  mensaje: string;
  accion: string;
}

/** Cuerpo de error, igual que AraucanoException.Respuesta (codigo, mensaje, accion, errores). */
export interface RespuestaError {
  codigo: string;
  mensaje: string;
  accion: string;
  errores: DetalleError[];
}

/** Error de dominio. El plugin HTTP (pendiente) lo traduce a status + RespuestaError. */
export class AraucanoError extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly accion: string;
  readonly errores: readonly DetalleError[];

  constructor(estado: number, codigo: string, mensaje: string, accion: string, errores: readonly DetalleError[] = []) {
    super(mensaje);
    this.name = 'AraucanoError';
    this.estado = estado;
    this.codigo = codigo;
    this.accion = accion;
    this.errores = errores.slice(0, MAX_DETALLES_ERROR);
  }

  respuesta(): RespuestaError {
    return { codigo: this.codigo, mensaje: this.message, accion: this.accion, errores: [...this.errores] };
  }
}

/** Solicitud invalida (400). */
export function solicitudInvalida(codigo: string, mensaje: string, accion: string): AraucanoError {
  return new AraucanoError(400, codigo, mensaje, accion);
}

/** Fuente con errores de validacion (422). La generacion es idempotente; nada se persiste. */
export function errorValidacion(errores: readonly DetalleError[]): AraucanoError {
  return new AraucanoError(
    422,
    CODIGOS_ERROR.VALIDACION,
    `La fuente tiene ${errores.length} error(es) de validación; no se generó ningún archivo (la transacción se revirtió).`,
    'Corregir los registros indicados en la fuente del período y reintentar. La generación es idempotente.',
    errores,
  );
}

/**
 * Periodo academico: va de abril del anio dado a marzo del anio siguiente
 * (test periodoVaDeAbrilAMarzoDelAnioSiguiente). Rango de anio aceptado: ver RANGO_PERIODO.
 */
export const RANGO_PERIODO = { minimo: 2000, maximo: 2100 } as const;

export interface VentanaPeriodo {
  readonly anio: number;
  readonly desde: string;
  readonly hasta: string;
}

export function validarPeriodo(anio: unknown): VentanaPeriodo {
  if (typeof anio !== 'number' || !Number.isInteger(anio) || anio < RANGO_PERIODO.minimo || anio > RANGO_PERIODO.maximo) {
    throw solicitudInvalida(
      CODIGOS_ERROR.SOLICITUD_PERIODO,
      `El período ${String(anio)} está fuera de rango.`,
      `Usar un año entre ${RANGO_PERIODO.minimo} y ${RANGO_PERIODO.maximo}.`,
    );
  }
  return {
    anio,
    desde: `${anio}-04-01`,
    hasta: `${anio + 1}-03-31`,
  };
}

export function buscarArchivo(numero: unknown): DefinicionArchivo {
  const hallado = ARCHIVOS.find((a) => a.numero === numero);
  if (hallado === undefined) {
    throw solicitudInvalida(
      CODIGOS_ERROR.SOLICITUD_ARCHIVO,
      `El archivo ${String(numero)} no está soportado.`,
      'Usar los archivos 0, 1, 2, 3 o 13.',
    );
  }
  return hallado;
}

export function validarCodificacion(valor: unknown): Codificacion {
  if (typeof valor === 'string' && (CODIFICACIONES as readonly string[]).includes(valor)) {
    return valor as Codificacion;
  }
  throw solicitudInvalida(
    CODIGOS_ERROR.SOLICITUD_CODIFICACION,
    `La codificación ${String(valor)} no es soportada.`,
    `Usar una de: ${CODIFICACIONES.join(', ')}.`,
  );
}

/**
 * Chequeo de representabilidad para ISO-8859-1 (test codificacionIso88591RechazaCaracteresFueraDeSuRepertorio).
 * Devuelve los caracteres fuera del repertorio; vacio = representable.
 */
export function caracteresNoRepresentables(texto: string, codificacion: Codificacion): string[] {
  if (codificacion === 'UTF-8') return [];
  const fuera: string[] = [];
  for (const ch of texto) {
    if (ch.codePointAt(0)! > 0xff) fuera.push(ch);
  }
  return fuera;
}

/** Ambito de exportacion: institucion de la sesion o la pasada, deben coincidir (403 si no). */
export function validarInstitucionSolicitada(sesion: string, solicitada: string | undefined): void {
  if (solicitada !== undefined && solicitada !== sesion) {
    throw new AraucanoError(
      403,
      CODIGOS_ERROR.SESION_INSTITUCION,
      'La institución solicitada no coincide con la sesión.',
      'Quitar el parámetro institución o usar la institución de la sesión.',
    );
  }
}

/**
 * Bloquea el export oficial mientras el layout no este autorizado (ARAU-409). `layoutAutorizado` es el
 * resultado de una verificacion externa; hoy ninguna version es autorizada, asi que siempre falla.
 */
export function exigirLayoutAutorizado(layoutAutorizado: boolean): void {
  if (!layoutAutorizado) {
    throw new AraucanoError(
      409,
      CODIGOS_ERROR.LAYOUT_NO_VERIFICADO,
      'El layout de los archivos 0, 1, 2, 3 y 13 no está verificado contra el manual vigente de SIU-Araucano',
      'Aportar el manual o una muestra autorizada de la versión vigente (ver docs/swarm/araucano-requests.md). ' +
        'Para demo sintética local, activar araucano.export.permitir-layout-provisional=true: ' +
        'la salida es PROVISIONAL-V0 y no es apta para Araucano real.',
    );
  }
}
