/**
 * Reglas puras de exportacion de A01 (port de AraucanoExportService.validar/valores/codificar).
 * Sin base de datos. El layout es PROVISIONAL-V0: separador '|', fin de linea CRLF, columnas de dominio.ts.
 */
import { createHash } from 'node:crypto';
import {
  ARCHIVOS,
  caracteresNoRepresentables,
  type Codificacion,
  type DetalleError,
  type VentanaPeriodo,
} from './dominio.js';
import type { FuenteRegistro } from './fuenteSintetica.js';

export const SEPARADOR = '|';
export const FIN_DE_LINEA = '\r\n';
const LIMITE_ERRORES = 1000;

const CALIDADES: readonly string[] = ['ACTIVO', 'PASIVO'];
const FORMAS_INGRESO: readonly string[] = ['INGRESO_DIRECTO', 'EQUIVALENCIA', 'RECONOCIMIENTO'];
const TIPOS_ACTIVIDAD: readonly string[] = [
  'PROMOCION', 'EXAMEN_APROBADO', 'EXAMEN_DESAPROBADO', 'EQUIVALENCIA_TOTAL', 'RECONOCIMIENTO',
];
const TIPOS_REGULARIDAD: readonly string[] = [
  'CURSADA_APROBADA', 'CURSADA_DESAPROBADA', 'AUSENTE', 'EQUIVALENCIA_REGULARIDAD',
];
const MOTIVOS_MOVILIDAD: readonly string[] = [
  'PROPUESTA_MOVILIDAD', 'CERTIFICADO_MOVILIDAD', 'EXTRANJERO', 'DOMICILIO_EXTERIOR', 'TITULO_EXTRANJERO',
];

const ANIO_INGRESO_MINIMO = 1900;

/** Columnas del archivo segun el espejo de ArchivoAraucano (dominio.ts). */
function columnasDe(archivo: number): readonly string[] {
  const def = ARCHIVOS.find((a) => a.numero === archivo);
  if (def === undefined) {
    throw new RangeError(`archivo no soportado: ${archivo}`);
  }
  return def.columnas;
}

/** Render de una fila segun el layout provisional. Null se publica como campo vacio. */
export function valoresFila(archivo: number, r: FuenteRegistro): string[] {
  const t = (v: string | number | null): string => (v === null ? '' : String(v));
  switch (archivo) {
    case 0:
      return [r.alumnoId, t(r.anioIngreso), t(r.tipo)];
    case 1:
      return [r.alumnoId, t(r.codigoTitulo), t(r.anioIngreso), t(r.fechaEgreso), t(r.formaIngreso),
        t(r.unidadAcademica), t(r.dependenciaIngreso), t(r.dependenciaEgreso)];
    case 2:
      return [r.alumnoId, t(r.tipo), t(r.fecha), t(r.codigoActividad)];
    case 3:
      return [r.alumnoId, t(r.tipo), t(r.anioCursada), t(r.dependenciaCursada)];
    case 13:
      return [r.alumnoId, t(r.tipo)];
    default:
      throw new RangeError(`archivo no soportado: ${archivo}`);
  }
}

/**
 * Validacion por archivo. Junta hasta LIMITE_ERRORES detalles como el oraculo; el 422 recorta a
 * MAX_DETALLES_ERROR al construirse (dominio.ts). 'campo' usa los nombres de columna del archivo.
 */
export function validarFuente(
  periodo: VentanaPeriodo,
  archivo: number,
  filas: readonly FuenteRegistro[],
  instituciones: ReadonlySet<string>,
  titulos: ReadonlySet<string>,
): DetalleError[] {
  const errs: DetalleError[] = [];
  const columnas = columnasDe(archivo);
  const error = (fila: number, campo: string, codigo: string, mensaje: string, accion: string): void => {
    if (errs.length < LIMITE_ERRORES) {
      errs.push({ archivo, fila, campo, codigo, mensaje, accion });
    }
  };

  const anioIngreso = (fila: number, anio: number | null): void => {
    if (anio === null || anio < ANIO_INGRESO_MINIMO || anio > periodo.anio) {
      error(fila, 'anio_ingreso', 'ANIO_INGRESO_INVALIDO',
        `Año de ingreso ausente o posterior al período informado (${anio ?? 'null'})`,
        `Corregir el año de ingreso: debe estar entre ${ANIO_INGRESO_MINIMO} y ${periodo.anio}.`);
    }
  };
  const enumerado = (fila: number, campo: string, valor: string | null, admitidos: readonly string[]): void => {
    if (valor === null || !admitidos.includes(valor)) {
      error(fila, campo, 'VALOR_NO_ADMITIDO',
        `Valor '${valor ?? 'null'}' no admitido en ${campo}`,
        `Usar uno de: ${[...admitidos].sort().join(', ')}.`);
    }
  };
  const catalogo = (fila: number, campo: string, valor: string | null, codigos: ReadonlySet<string>,
    descripcion: string): void => {
    if (valor === null || !codigos.has(valor)) {
      error(fila, campo, 'CATALOGO_INEXISTENTE',
        `Código '${valor ?? 'null'}' no existe como ${descripcion}`,
        'Cargar el código en el catálogo (PUT /api/demo/v1/araucano/instituciones|titulos/{codigo}) '
        + 'o corregir el dato de la fuente.');
    }
  };
  const requerido = (fila: number, campo: string, valor: string | null): void => {
    if (valor === null || valor.trim() === '') {
      error(fila, campo, 'CAMPO_REQUERIDO', `Falta ${campo}`, `Completar ${campo} en la fuente del período.`);
    }
  };
  const fechaEnPeriodo = (fila: number, fecha: string | null): void => {
    if (fecha === null || fecha < periodo.desde || fecha > periodo.hasta) {
      error(fila, 'fecha', 'FECHA_FUERA_DE_PERIODO',
        `Fecha ${fecha ?? 'null'} fuera del período ${periodo.desde} a ${periodo.hasta}`,
        'Corregir la fecha de la actividad dentro del período o informarla en el período que corresponda.');
    }
  };
  const anioCursada = (fila: number, anio: number | null): void => {
    if (anio === null || anio > periodo.anio) {
      error(fila, 'anio_cursada', 'ANIO_CURSADA_INVALIDO',
        `Año de cursada ausente o posterior al período informado (${anio ?? 'null'})`,
        `Informar el año de cursada igual o anterior a ${periodo.anio}.`);
    }
  };

  filas.forEach((r, i) => {
    const fila = i + 1;
    switch (archivo) {
      case 0:
        anioIngreso(fila, r.anioIngreso);
        enumerado(fila, 'calidad', r.tipo, CALIDADES);
        break;
      case 1:
        catalogo(fila, 'codigo_titulo', r.codigoTitulo, titulos, 'título activo del catálogo');
        anioIngreso(fila, r.anioIngreso);
        enumerado(fila, 'forma_ingreso', r.formaIngreso, FORMAS_INGRESO);
        catalogo(fila, 'unidad_academica', r.unidadAcademica, instituciones, 'institución activa');
        catalogo(fila, 'dependencia_ingreso', r.dependenciaIngreso, instituciones, 'institución activa');
        if (r.dependenciaEgreso !== null) {
          catalogo(fila, 'dependencia_egreso', r.dependenciaEgreso, instituciones, 'institución activa');
        }
        break;
      case 2:
        enumerado(fila, 'tipo', r.tipo, TIPOS_ACTIVIDAD);
        fechaEnPeriodo(fila, r.fecha);
        requerido(fila, 'codigo_actividad', r.codigoActividad);
        break;
      case 3:
        enumerado(fila, 'tipo', r.tipo, TIPOS_REGULARIDAD);
        if (r.tipo !== null && r.tipo.startsWith('CURSADA_')) {
          catalogo(fila, 'dependencia_cursada', r.dependenciaCursada, instituciones, 'institución activa');
          anioCursada(fila, r.anioCursada);
        }
        break;
      case 13:
        enumerado(fila, 'tipo', r.tipo, MOTIVOS_MOVILIDAD);
        break;
      default:
        throw new RangeError(`archivo no soportado: ${archivo}`);
    }
    valoresFila(archivo, r).forEach((valor, j) => {
      if (valor.includes(SEPARADOR) || valor.includes('\r') || valor.includes('\n')) {
        const campo = columnas[j] ?? `columna_${j}`;
        error(fila, campo, 'CAMPO_CON_SEPARADOR',
          `El valor de ${campo} contiene el separador o un fin de línea`,
          "Quitar '|', CR o LF del dato en la fuente.");
      }
    });
  });
  return errs;
}

/**
 * Codifica el archivo completo. Un caracter fuera del repertorio de la codificacion agrega un
 * detalle CARACTER_NO_CODIFICABLE; el llamador debe responder 422 si quedan errores.
 */
export function codificarArchivo(
  archivo: number,
  filas: readonly FuenteRegistro[],
  codificacion: Codificacion,
  errs: DetalleError[],
): Buffer {
  const columnas = columnasDe(archivo);
  const lineas: string[] = [];
  filas.forEach((r, i) => {
    const valores = valoresFila(archivo, r);
    valores.forEach((valor, j) => {
      if (caracteresNoRepresentables(valor, codificacion).length > 0 && errs.length < LIMITE_ERRORES) {
        const campo = columnas[j] ?? `columna_${j}`;
        errs.push({
          archivo,
          fila: i + 1,
          campo,
          codigo: 'CARACTER_NO_CODIFICABLE',
          mensaje: `El valor de ${campo} tiene caracteres que ${codificacion} no representa`,
          accion: 'Exportar con UTF-8 o normalizar el dato en la fuente.',
        });
      }
    });
    lineas.push(valores.join(SEPARADOR) + FIN_DE_LINEA);
  });
  return Buffer.from(lineas.join(''), codificacion === 'UTF-8' ? 'utf8' : 'latin1');
}

export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}
