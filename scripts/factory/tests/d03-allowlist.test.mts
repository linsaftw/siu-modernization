// D03 allowlist: solo acciones aprobadas se ejecutan; lo demas se rechaza con el nombre denegado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkActions } from '../allowlist.mts';

const APPROVED = ['test.run', 'patch.apply', 'review.request'];

test('D03 allowlist: acciones aprobadas pasan', () => {
  const r = checkActions(['test.run', 'patch.apply'], APPROVED);
  assert.equal(r.ok, true);
});

test('D03 allowlist: accion no aprobada se rechaza y se nombra', () => {
  const r = checkActions(['test.run', 'deploy.prod'], APPROVED);
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.deepEqual(r.denied, ['deploy.prod']);
    assert.ok(r.errors.some((e) => e.includes('deploy.prod')));
  }
});

test('D03 allowlist: lista vacia de aprobadas deniega todo', () => {
  assert.equal(checkActions(['test.run'], []).ok, false);
});

test('D03 allowlist: nombres mal formados o con inyeccion se rechazan', () => {
  for (const bad of ['test.run; rm -rf /', 'TEST.RUN', '../test', 'test run', '']) {
    assert.equal(checkActions([bad], [...APPROVED, bad]).ok, false, bad);
  }
});

test('D03 allowlist: una accion aprobada mal formada invalida la lista', () => {
  assert.equal(checkActions(['test.run'], ['test.run', 'x y']).ok, false);
});
