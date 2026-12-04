import type { FilaCohorte } from '../calculo/retencion.js';

export const CABECERA_COHORTE = ['student_id', 'eligible', 'continues'] as const;
export const MAX_FILAS_IMPORT = 50_000;
export const MAX_BYTES_IMPORT = 2 * 1024 * 1024;

export interface ErrorImport {
  readonly linea: number;
  readonly codigo: 'CABECERA_INVALIDA' | 'FILA_INVALIDA' | 'DUPLICADO_CONFLICTIVO' | 'LIMITE_EXCEDIDO';
  readonly detalle: string;
}

export interface ResultadoImport {
  readonly ok: boolean;
  readonly filas: readonly FilaCohorte[];
  readonly duplicadosIdenticos: number;
  readonly errores: readonly ErrorImport[];
}

/**
 * Parser estricto del CSV de cohorte: student_id,eligible,continues.
 * - eligible: "1" o "0" (obligatorio).
 * - continues: "1", "0" o vacio (vacio = UNKNOWN, se guarda null).
 * - Duplicado identico: se descarta (idempotente). Duplicado conflictivo: error y bloquea.
 * - Sin separador de comillas: campos con comillas o comas internas se rechazan.
 * El resultado nunca incluye el contenido crudo de la linea en los errores (sin PII en logs).
 */
export function importarCohorte(texto: string): ResultadoImport {
  const errores: ErrorImport[] = [];
  if (Buffer.byteLength(texto, 'utf8') > MAX_BYTES_IMPORT) {
    return { ok: false, filas: [], duplicadosIdenticos: 0, errores: [{ linea: 0, codigo: 'LIMITE_EXCEDIDO', detalle: 'archivo mayor al limite' }] };
  }
  const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l, i, arr) => !(l === '' && i === arr.length - 1));
  const cabecera = (lineas[0] ?? '').split(',').map((c) => c.trim());
  if (cabecera.length !== CABECERA_COHORTE.length || CABECERA_COHORTE.some((c, i) => cabecera[i] !== c)) {
    return { ok: false, filas: [], duplicadosIdenticos: 0, errores: [{ linea: 1, codigo: 'CABECERA_INVALIDA', detalle: 'se esperaba student_id,eligible,continues' }] };
  }
  const vistos = new Map<string, FilaCohorte>();
  const filas: FilaCohorte[] = [];
  let duplicadosIdenticos = 0;
  for (let i = 1; i < lineas.length; i++) {
    const numero = i + 1;
    const crudo = lineas[i] ?? '';
    if (crudo.trim() === '') continue;
    if (filas.length >= MAX_FILAS_IMPORT) {
      errores.push({ linea: numero, codigo: 'LIMITE_EXCEDIDO', detalle: 'demasiadas filas' });
      break;
    }
    if (/["]/.test(crudo)) {
      errores.push({ linea: numero, codigo: 'FILA_INVALIDA', detalle: 'comillas no soportadas' });
      continue;
    }
    const campos = crudo.split(',').map((c) => c.trim());
    if (campos.length !== 3) {
      errores.push({ linea: numero, codigo: 'FILA_INVALIDA', detalle: 'se esperaban 3 columnas' });
      continue;
    }
    const [studentId, eligibleRaw, continuesRaw] = campos as [string, string, string];
    // Primer caracter alfanumerico o "_": nunca un disparador de formula (=, +, -, @).
    if (!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(studentId)) {
      errores.push({ linea: numero, codigo: 'FILA_INVALIDA', detalle: 'student_id invalido' });
      continue;
    }
    if (eligibleRaw !== '0' && eligibleRaw !== '1') {
      errores.push({ linea: numero, codigo: 'FILA_INVALIDA', detalle: 'eligible debe ser 1 o 0' });
      continue;
    }
    if (continuesRaw !== '' && continuesRaw !== '0' && continuesRaw !== '1') {
      errores.push({ linea: numero, codigo: 'FILA_INVALIDA', detalle: 'continues debe ser 1, 0 o vacio' });
      continue;
    }
    const fila: FilaCohorte = {
      studentId,
      eligible: eligibleRaw === '1',
      continues: continuesRaw === '' ? null : continuesRaw === '1',
    };
    const previa = vistos.get(studentId);
    if (previa) {
      if (previa.eligible === fila.eligible && previa.continues === fila.continues) {
        duplicadosIdenticos += 1;
      } else {
        errores.push({ linea: numero, codigo: 'DUPLICADO_CONFLICTIVO', detalle: 'student_id repetido con valores distintos' });
      }
      continue;
    }
    vistos.set(studentId, fila);
    filas.push(fila);
  }
  return { ok: errores.length === 0, filas, duplicadosIdenticos, errores };
}
