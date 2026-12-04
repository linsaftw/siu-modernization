// Shared helpers for the k6 benchmarks. Synthetic demo data only (seed 2027).
// Login happens once per account in setup(). Each login request uses a fresh cookie jar and an explicit
// Cookie header, so accounts never share a session through k6's default jar. VUs reuse the session cookie
// and the CSRF token read after login.
import http from 'k6/http';

export const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:18080';
export const API = `${BASE_URL}/api/demo/v1`;
export const PASSWORD = __ENV.BENCH_PASSWORD || 'Clave-Sintetica-2027!';
// Comma-separated synthetic accounts (see SemillaAccesoDemo). Only alumno.a and alumno.b exist today.
export const ACCOUNTS = (__ENV.BENCH_ACCOUNTS || 'alumno.a,alumno.b').split(',').map((s) => s.trim());

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

function isolated(extra) {
  return { jar: new http.CookieJar(), ...extra };
}

function sessionCookie(res) {
  const c = res.cookies.JSESSIONID;
  if (!c || c.length === 0) {
    throw new Error(`no JSESSIONID in response HTTP ${res.status}`);
  }
  return c[0].value;
}

// Returns { usuario, cookie, csrfHeader, csrf } or throws.
export function login(usuario) {
  const first = http.get(`${API}/acceso/csrf`, isolated({ tags: { name: 'csrf' } }));
  const tok0 = first.json();
  const cookie0 = sessionCookie(first);
  const res = http.post(`${API}/acceso/sesiones`, JSON.stringify({ usuario, clave: PASSWORD }), isolated({
    headers: { ...JSON_HEADERS, [tok0.nombreCabecera]: tok0.token, Cookie: `JSESSIONID=${cookie0}` },
    tags: { name: 'login' },
  }));
  if (res.status !== 200) {
    throw new Error(`login ${usuario} failed: HTTP ${res.status} ${res.body}`);
  }
  const cookie = sessionCookie(res);
  const after = http.get(`${API}/acceso/csrf`, isolated({
    headers: { Cookie: `JSESSIONID=${cookie}` },
    tags: { name: 'csrf' },
  }));
  const tok = after.json();
  return { usuario, cookie, csrfHeader: tok.nombreCabecera, csrf: tok.token };
}

export function sessionHeaders(sess, extra) {
  return { Cookie: `JSESSIONID=${sess.cookie}`, ...extra };
}
