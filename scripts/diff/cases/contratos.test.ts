// Contratos transversales: CSRF, 401, decimales y zona horaria. Contra Node (SIU_QA_NODE),
// y contra el oraculo Java (SIU_QA_ORACLE) cuando esta definido para comparar status/cabeceras.
// Sin SIU_QA_NODE el archivo FALLA (no se declara verde por omision).
//
// Ejecucion: SIU_QA_NODE=... SIU_QA_CREDENCIALES=ruta.json [SIU_QA_ORACLE=...] node --test scripts/diff/cases/contratos.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const NODE = process.env['SIU_QA_NODE'];
const ORACLE = process.env['SIU_QA_ORACLE'];
const CRED_PATH = process.env['SIU_QA_CREDENCIALES'];
if (!NODE) throw new Error('SIU_QA_NODE requerido: sin destino no hay prueba');

interface Cred { perfil: string; usuario: string; clave: string }

async function sesionDe(base: string, cred: Cred): Promise<{ cookie: string; csrfNombre: string; csrfToken: string }> {
  const pre = await fetch(`${base}/api/demo/v1/acceso/csrf`);
  const csrf = (await pre.json()) as { nombreCabecera: string; token: string };
  const cookiePre = pre.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const login = await fetch(`${base}/api/demo/v1/acceso/sesiones`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookiePre, [csrf.nombreCabecera]: csrf.token },
    body: JSON.stringify({ usuario: cred.usuario, clave: cred.clave }),
  });
  assert.equal(login.status, 200, `login sintetico ${cred.perfil}`);
  const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  // CSRF de la sesion autenticada: el token anterior no sirve tras el login.
  const post = await fetch(`${base}/api/demo/v1/acceso/csrf`, { headers: { cookie } });
  const c2 = (await post.json()) as { nombreCabecera: string; token: string };
  return { cookie, csrfNombre: c2.nombreCabecera, csrfToken: c2.token };
}

async function cred(perfil: string): Promise<Cred> {
  if (!CRED_PATH) throw new Error('SIU_QA_CREDENCIALES requerido');
  const lista = JSON.parse(await readFile(CRED_PATH, 'utf8')) as Cred[];
  const c = lista.find((x) => x.perfil === perfil);
  if (!c) throw new Error(`no hay credencial sintetica para perfil ${perfil}`);
  return c;
}

// --- 401: sesion ausente o expirada debe responder 401, nunca 200 ---
test('401 sin sesion en ruta protegida, y coincide con el oraculo si esta configurado', async () => {
  const r = await fetch(`${NODE}/api/demo/v1/inscripcion/solicitudes`);
  assert.equal(r.status, 401);
  if (ORACLE) {
    const o = await fetch(`${ORACLE}/api/demo/v1/inscripcion/solicitudes`);
    assert.equal(r.status, o.status, 'status 401 distinto del oraculo');
    assert.equal(r.headers.get('www-authenticate'), o.headers.get('www-authenticate'));
  }
});

test('401 con cookie de sesion invalida o vencida', async () => {
  const r = await fetch(`${NODE}/api/demo/v1/acceso/sesion`, {
    headers: { cookie: 'SESSION=valor-inventado-no-existe' },
  });
  assert.equal(r.status, 401);
});

// --- CSRF ---
test('POST mutante sin token CSRF es rechazado (403)', async () => {
  const s = await sesionDe(NODE, await cred('alumno'));
  const r = await fetch(`${NODE}/api/demo/v1/inscripcion/solicitudes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: s.cookie, 'idempotency-key': 'qa-csrf-1' },
    body: JSON.stringify({ ofertaId: 'OF-QA-CSRF' }),
  });
  assert.equal(r.status, 403, 'sin CSRF no debe procesarse; no basta con que falle por otro motivo');
  if (ORACLE) {
    const o = await fetch(`${ORACLE}/api/demo/v1/inscripcion/solicitudes`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'qa-csrf-1' },
      body: JSON.stringify({ ofertaId: 'OF-QA-CSRF' }),
    });
    assert.equal(r.status, o.status, 'status sin CSRF distinto del oraculo');
  }
});

test('POST con token CSRF de otra sesion es rechazado (403)', async () => {
  const a = await sesionDe(NODE, await cred('alumno'));
  const b = await sesionDe(NODE, await cred('docente'));
  const r = await fetch(`${NODE}/api/demo/v1/inscripcion/solicitudes`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', cookie: a.cookie,
      [b.csrfNombre]: b.csrfToken, 'idempotency-key': 'qa-csrf-2',
    },
    body: JSON.stringify({ ofertaId: 'OF-QA-CSRF' }),
  });
  assert.equal(r.status, 403);
});

// --- Decimales: dinero y notas nunca como number de JS ---
test('montos de orden de pago se serializan como string decimal de escala fija', async () => {
  const s = await sesionDe(NODE, await cred('alumno'));
  const r = await fetch(`${NODE}/api/demo/v1/pagos/ordenes`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', cookie: s.cookie,
      [s.csrfNombre]: s.csrfToken, 'idempotency-key': 'qa-dec-1',
    },
    body: JSON.stringify({ concepto: 'SYN-CUOTA', monto: '1250.00' }),
  });
  assert.ok(r.status === 201 || r.status === 200, `orden sintetica status ${r.status}`);
  const j = (await r.json()) as Record<string, unknown>;
  for (const [k, v] of Object.entries(j)) {
    if (/monto|importe|total|precio/i.test(k) && v !== null) {
      assert.equal(typeof v, 'string', `${k} debe ser string, es ${typeof v}`);
      assert.match(v as string, /^-?\d+\.\d{2}$/, `${k} escala fija`);
    }
  }
});

// --- Zona horaria: instantes ISO UTC con sufijo Z; sin offset local implicito ---
test('fechas de respuesta son ISO UTC con Z (TZ America/Argentina/Buenos_Aires no cambia la salida)', async () => {
  const s = await sesionDe(NODE, await cred('alumno'));
  const r = await fetch(`${NODE}/api/demo/v1/inscripcion/solicitudes`, {
    headers: { cookie: s.cookie },
  });
  assert.equal(r.status, 200);
  const j = JSON.stringify(await r.json());
  const fechas = [...j.matchAll(/"(creadoEn|actualizadoEn|emitidoEn)":"([^"]+)"/g)].map((m) => m[2]!);
  for (const f of fechas) {
    assert.match(f, /Z$/, `instante sin UTC: ${f}`);
  }
});
