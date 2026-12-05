/**
 * Pruebas dedicadas de criterio para B01-B06 (docs/qa/MATRIZ-BCD-B2.md).
 * Puras: sin base de datos. Cubren el criterio de cada fila, no solo el identificador.
 */
import { describe, expect, it, vi } from 'vitest';
import { calcularRetencion, formatearPorcentaje, hashEntrada, type FilaCohorte } from '../../src/modules/planning/calculo/retencion.js';
import { importarCohorte, MAX_BYTES_IMPORT } from '../../src/modules/planning/csv/importarCohorte.js';
import { renderizarIndicador } from '../../src/modules/planning/informes/render.js';
import { consultarIndicador, type CacheIndicador } from '../../src/modules/planning/informes/acceso.js';

const CAB = 'student_id,eligible,continues\n';

describe('B01 import CSV: preview, validacion y errores', () => {
  it('BOM y CRLF se aceptan y el resultado es identico a LF', () => {
    const lf = importarCohorte(`${CAB}A1,1,1\nA2,0,\n`);
    const crlf = importarCohorte(`﻿${CAB.replace(/\n/g, '\r\n')}A1,1,1\r\nA2,0,\r\n`);
    expect(crlf.ok).toBe(true);
    expect(crlf.filas).toEqual(lf.filas);
  });

  it('archivo vacio y cabecera con columna extra se rechazan con CABECERA_INVALIDA', () => {
    expect(importarCohorte('').errores[0]?.codigo).toBe('CABECERA_INVALIDA');
    expect(importarCohorte('student_id,eligible,continues,extra\nA1,1,1,x\n').errores[0]?.codigo).toBe('CABECERA_INVALIDA');
  });

  it('rechaza continues invalido indicando la linea exacta', () => {
    const r = importarCohorte(`${CAB}A1,1,1\nA2,1,2\n`);
    expect(r.ok).toBe(false);
    expect(r.errores).toEqual([{ linea: 3, codigo: 'FILA_INVALIDA', detalle: 'continues debe ser 1, 0 o vacio' }]);
  });

  it('rechaza comillas, columnas de mas y student_id con disparador de formula', () => {
    const r = importarCohorte(`${CAB}"A1",1,1\nA2,1,1,9\n=EVIL,1,1\n`);
    expect(r.ok).toBe(false);
    expect(r.errores.map((e) => e.linea)).toEqual([2, 3, 4]);
    expect(r.filas).toHaveLength(0);
  });

  it('los errores no devuelven el contenido crudo de la linea (sin PII en logs)', () => {
    const r = importarCohorte(`${CAB}=EVIL-PERSONA-123,1,1\n`);
    expect(r.errores).toHaveLength(1);
    expect(JSON.stringify(r.errores)).not.toContain('EVIL-PERSONA-123');
  });

  it('archivo mayor al limite de bytes se rechaza completo', () => {
    const grande = CAB + 'A1,1,1\n'.padEnd(MAX_BYTES_IMPORT + 10, ' ');
    const r = importarCohorte(grande);
    expect(r.ok).toBe(false);
    expect(r.filas).toHaveLength(0);
    expect(r.errores[0]?.codigo).toBe('LIMITE_EXCEDIDO');
  });

  it('filas validas siguen disponibles como preview aunque haya errores en otras', () => {
    const r = importarCohorte(`${CAB}A1,1,1\nA2,9,1\nA3,0,0\n`);
    expect(r.ok).toBe(false);
    expect(r.filas.map((f) => f.studentId)).toEqual(['A1', 'A3']);
  });
});

describe('B02 cohortes: denominadores explicitos y datos desconocidos', () => {
  const fila = (id: string, eligible: boolean, continues: boolean | null): FilaCohorte => ({ studentId: id, eligible, continues });

  it('continues UNKNOWN en no elegible no bloquea el indicador', () => {
    const r = calcularRetencion([fila('A', true, true), fila('B', true, false), fila('X', false, null)]);
    expect(r.estado).toBe('OK');
    expect(r.elegibles).toBe(2);
    expect(r.desconocidos).toBe(0);
    expect(r.porcentaje).toBe('50,00%');
  });

  it('3 de 4 elegibles da 75,00% y 1 de 3 da 33,33% (denominador = elegibles)', () => {
    expect(calcularRetencion([fila('A', true, true), fila('B', true, true), fila('C', true, true), fila('D', true, false), fila('N', false, true)]).porcentaje).toBe('75,00%');
    expect(formatearPorcentaje(1, 3)).toBe('33,33%');
  });

  it('desconocidos se cuentan aparte y nunca se tratan como no continuan', () => {
    const r = calcularRetencion([fila('A', true, null), fila('B', true, null), fila('C', true, false)]);
    expect(r.estado).toBe('NEEDS_DATA');
    expect(r.desconocidos).toBe(2);
    expect(r.noContinuan).toBe(1);
    expect(r.ratio).toBeNull();
  });
});

describe('B04 RBAC por ambito y prevencion XSS', () => {
  it('nombre y valor hostiles se escapan y no abren etiquetas', () => {
    const html = renderizarIndicador({ nombre: '<img src=x onerror=alert(1)>', valor: 1, unidad: '"><b>' });
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&quot;&gt;&lt;b&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('tenant sin ACL verificable no llama a retrieval ni a cache (fail-closed)', async () => {
    const retrieval = vi.fn(() => 'datos');
    const cache: CacheIndicador = { get: vi.fn(), set: vi.fn() };
    expect(await consultarIndicador({ tenantId: 't1', indicadorId: 'i1', retrieval, cache })).toBeNull();
    expect(retrieval).not.toHaveBeenCalled();
    expect(cache.get).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('ACL que deniega (otro tenant) corta antes de cache y retrieval', async () => {
    const retrieval = vi.fn(() => 'datos');
    const cache: CacheIndicador = { get: vi.fn(), set: vi.fn() };
    const acl = vi.fn(() => false);
    expect(await consultarIndicador({ tenantId: 'otro', indicadorId: 'i1', retrieval, cache, acl })).toBeNull();
    expect(acl).toHaveBeenCalledWith('otro', 'i1');
    expect(retrieval).not.toHaveBeenCalled();
    expect(cache.get).not.toHaveBeenCalled();
  });

  it('ACL permitida: retrieval se llama una vez y el cache de otro tenant no se reutiliza', async () => {
    const store = new Map<string, unknown>();
    const cache: CacheIndicador = { get: (k) => store.get(k), set: (k, v) => void store.set(k, v) };
    const retrieval = vi.fn(() => 'datos-t1');
    const acl = () => true;
    const a = await consultarIndicador({ tenantId: 't1', indicadorId: 'i1', retrieval, cache, acl });
    const b = await consultarIndicador({ tenantId: 't1', indicadorId: 'i1', retrieval, cache, acl });
    expect(a?.datos).toBe('datos-t1');
    expect(b?.datos).toBe('datos-t1');
    expect(retrieval).toHaveBeenCalledTimes(1);
    const otro = await consultarIndicador({ tenantId: 't2', indicadorId: 'i1', retrieval, cache, acl: () => true });
    expect(otro).not.toBeNull();
    expect(retrieval).toHaveBeenCalledTimes(2);
  });
});

describe('B05 hash reproducible', () => {
  const fila = (id: string, eligible: boolean, continues: boolean | null): FilaCohorte => ({ studentId: id, eligible, continues });

  it('hash es SHA-256 hex de 64 caracteres y estable entre importaciones con distinto orden', () => {
    const a = importarCohorte(`${CAB}B2,1,0\nA1,1,1\n`);
    const b = importarCohorte(`${CAB}A1,1,1\nB2,1,0\n`);
    const h = hashEntrada(a.filas);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEntrada(b.filas)).toBe(h);
  });

  it('distingue UNKNOWN de 0 y cambios de elegibilidad', () => {
    const base = hashEntrada([fila('A', true, null)]);
    expect(hashEntrada([fila('A', true, false)])).not.toBe(base);
    expect(hashEntrada([fila('A', false, null)])).not.toBe(base);
  });

  // Pendiente (no hay codigo de reinicio de operacion en modules/planning): reinicio con persistencia
  // no se prueba aqui. Ver MATRIZ-BCD-B2 y docs/qa/matriz-audit-B.md.
});
