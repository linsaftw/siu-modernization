// Tests offline del normalizador y del parser de routes.tsv. No requieren servidor ni base.
// Ejecucion (sin instalar nada): node --test scripts/diff/cases/normalize.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarCuerpo, compararRespuestas, normalizarCabecera } from '../normalize.ts';
import { parsearRoutesTsv, instanciarRuta, rutasConcretas } from '../lib/routes.ts';

test('normaliza solo ids e instantes con forma ISO; el monto string se conserva', () => {
  const n = normalizarCuerpo({ id: 912, creadoEn: '2027-03-01T10:00:00Z', monto: '1250.00' });
  assert.deepEqual(n, { id: '<ID>', creadoEn: '<INSTANTE>', monto: '1250.00' });
});

test('un monto number en un lado es diferencia de tipo, no se oculta', () => {
  const oraculo = { status: 200, contentType: 'application/json', cabeceras: {}, cuerpo: { monto: '1250.00' } };
  const node = { status: 200, contentType: 'application/json', cabeceras: {}, cuerpo: { monto: 1250 } };
  const dif = compararRespuestas(oraculo, node);
  assert.equal(dif.length, 1);
  assert.equal(dif[0]!.campo, 'cuerpo');
});

test('texto en campo timestamp que no es ISO sigue siendo diferencia', () => {
  const n = normalizarCuerpo({ timestamp: 'ayer' });
  assert.deepEqual(n, { timestamp: 'ayer' });
});

test('status distinto es diferencia aunque el cuerpo coincida', () => {
  const a = { status: 401, contentType: 'application/json', cabeceras: {}, cuerpo: {} };
  const b = { status: 403, contentType: 'application/json', cabeceras: {}, cuerpo: {} };
  assert.deepEqual(compararRespuestas(a, b).map((d) => d.campo), ['status']);
});

test('set-cookie compara nombre y atributos, enmascara el valor', () => {
  assert.equal(
    normalizarCabecera('Set-Cookie', 'SESSION=abc123; Path=/; HttpOnly; SameSite=Strict'),
    'SESSION=<TOKEN>; Path=/; HttpOnly; SameSite=Strict',
  );
});

test('parser rechaza encabezado desalineado', () => {
  assert.throws(() => parsearRoutesTsv('x\ty\n1\t2'), /encabezado inesperado/);
});

test('parser y instanciacion sobre el inventario real', async () => {
  const { readFile } = await import('node:fs/promises');
  const { resolve } = await import('node:path');
  const tsv = await readFile(resolve(import.meta.dirname, '..', '..', '..', 'docs', 'node', 'routes.tsv'), 'utf8');
  const filas = parsearRoutesTsv(tsv);
  const concretas = rutasConcretas(filas);
  assert.ok(concretas.length > 150, `inventario concreto ${concretas.length}`);
  assert.equal(instanciarRuta('/a/{id}/b/{paso}', { id: '7', paso: '2' }), '/a/7/b/2');
  assert.throws(() => instanciarRuta('/a/{id}', {}), /parametro sin valor/);
});
