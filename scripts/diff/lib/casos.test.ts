// Test determinista del generador de casos: sin red, sin docker, sin oraculo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarCasos } from './casos.ts';
import { parsearRoutesTsv } from './routes.ts';

const CAB = ['id', 'verbo', 'ruta', 'controlador', 'metodo_java', 'dto_entrada', 'dto_salida', 'auth', 'rol', 'errores_conocidos', 'idempotencia', 'fuente'];
const fila = (n: number, verbo: string, ruta: string, rol = 'ALUMNO') =>
  [`R${n}`, verbo, ruta, 'C', 'm', 'd', 'd', 'Bearer', rol, '', '', 'f'].join('\t');
const tsv = [
  CAB.join('\t'),
  fila(1, 'POST', '/guarani/rest/v1/notificaciones-pagos'),
  fila(2, 'POST', '/guarani/rest/v2/notificaciones-pagos'),
  fila(3, 'GET', '/api/demo/v1/x/{id}'),
].join('\n');
const filas = parsearRoutesTsv(tsv);
const bodies = {
  'POST /guarani/rest/v1/notificaciones-pagos': {},
  'POST /guarani/rest/v2/notificaciones-pagos': {},
  'POST /guarani/rest/v1/notificaciones-pagos#a': {},
  'POST /guarani/rest/v1/notificaciones-pagos#b': {},
  'POST /guarani/rest/v1/notificaciones-pagos#c': {},
  'POST /guarani/rest/v2/notificaciones-pagos#a': {},
  'POST /guarani/rest/v2/notificaciones-pagos#b': {},
};

test('sin variantes: un caso por ruta concreta (inventario 445 no cambia por este generador)', () => {
  const casos = generarCasos(filas, { 'POST /guarani/rest/v1/notificaciones-pagos': {} });
  assert.equal(casos.length, 3);
  assert.ok(casos.every((c) => c.variante === undefined));
});

test('cada variante aparece una sola vez por ruta base', () => {
  const casos = generarCasos(filas, bodies);
  const cuenta = new Map<string, number>();
  for (const c of casos) {
    const k = `${c.verbo} ${c.plantilla}#${c.variante ?? ''}`;
    cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
  }
  for (const [k, n] of cuenta) assert.equal(n, 1, `duplicado: ${k}`);
  assert.equal(cuenta.get('POST /guarani/rest/v1/notificaciones-pagos#a'), 1);
});

test('total esperado: rutas base + variantes x rutas que coinciden', () => {
  // 3 base + 3 variantes para v1 + 2 variantes para v2 = 8
  assert.equal(generarCasos(filas, bodies).length, 3 + 3 + 2);
});

test('el filtro acota base y variantes por igual', () => {
  const casos = generarCasos(filas, bodies, /\/v2\//);
  assert.equal(casos.length, 1 + 2);
  assert.ok(casos.every((c) => c.plantilla.includes('/v2/')));
});
