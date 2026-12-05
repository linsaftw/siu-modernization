// D05 secretos: la salida de los tests redacta credenciales reales (cabeceras Bearer, claves AWS, pares clave=valor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrub } from '../runner.mts';

test('D05 secretos: par clave=valor se redacta', () => {
  const s = scrub('ok token=abc123 password: hunter2 fin');
  assert.ok(!s.includes('abc123'));
  assert.ok(!s.includes('hunter2'));
});

test('D05 secretos: cabecera Authorization Bearer redacta el token, no solo la palabra Bearer', () => {
  const s = scrub('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9xyz');
  assert.ok(!s.includes('eyJhbGciOiJIUzI1NiJ9xyz'), s);
});

test('D05 secretos: clave de acceso AWS con formato AKIA se redacta', () => {
  const s = scrub('id=AKIAABCDEFGHIJKLMNOP fin');
  assert.ok(!s.includes('AKIAABCDEFGHIJKLMNOP'), s);
});
