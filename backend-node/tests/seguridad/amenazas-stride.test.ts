import { describe, expect, it } from 'vitest';
import { verificarBasic, credencialesDesdeEntorno } from '../../src/modules/compat/auth/basic.js';
import { verificarCsrf } from '../../src/platform/auth/csrf.js';
import { firmarWebhook, verificarWebhook } from '../../src/modules/pagos/firma.js';
import { validarUrlSaliente } from '../../src/modules/knowledge/ingesta/ssrf.js';
import { redactar } from '../../src/platform/redaccion.js';
import { detectarPii } from '../../src/modules/knowledge/pii.js';
import { celdaTexto } from '../../src/modules/tablero/csv.js';
import { escaparCelda } from '../../src/modules/planning/csv/exportarCsv.js';

// Pruebas de seguridad por amenaza STRIDE (docs/STRIDE.md). Datos sinteticos unicamente.
// Cada bloque cita el ID de la amenaza que cubre.

const cred = { usuario: 'demo-usuario', clave: 'demo-clave-sintetica' };
const basic = (u: string, c: string) => `Basic ${Buffer.from(`${u}:${c}`, 'utf8').toString('base64')}`;

describe('S-03 / S-04: Basic de compat fail closed', () => {
  it('sin credenciales configuradas responde sin_configurar aun con cabecera valida', () => {
    expect(verificarBasic(basic(cred.usuario, cred.clave), undefined)).toEqual({ ok: false, motivo: 'sin_configurar' });
  });

  it('credencial correcta es aceptada y incorrecta rechazada', () => {
    expect(verificarBasic(basic(cred.usuario, cred.clave), cred)).toEqual({ ok: true });
    expect(verificarBasic(basic(cred.usuario, 'otra'), cred)).toEqual({ ok: false, motivo: 'credenciales_invalidas' });
    expect(verificarBasic(basic('otro', cred.clave), cred)).toEqual({ ok: false, motivo: 'credenciales_invalidas' });
  });

  it('sin cabecera o con esquema distinto a Basic no autentica', () => {
    expect(verificarBasic(undefined, cred).ok).toBe(false);
    expect(verificarBasic('Bearer abc', cred)).toEqual({ ok: false, motivo: 'esquema_invalido' });
  });

  it('no hay valor por defecto: entorno vacio devuelve undefined', () => {
    expect(credencialesDesdeEntorno({})).toBeUndefined();
    expect(credencialesDesdeEntorno({ COMPAT_BASIC_USUARIO: 'x', COMPAT_BASIC_CLAVE: '' })).toBeUndefined();
  });
});

describe('T-01: CSRF en mutaciones', () => {
  const registro = { csrfToken: 'token-sintetico-0001' } as unknown as Parameters<typeof verificarCsrf>[2];

  it('POST sin token o con token distinto lanza 403', () => {
    expect(() => verificarCsrf('POST', undefined, registro)).toThrow();
    expect(() => verificarCsrf('POST', 'otro-token', registro)).toThrow();
    expect(() => verificarCsrf('DELETE', undefined, undefined)).toThrow();
  });

  it('POST con token correcto pasa; GET no exige token', () => {
    expect(() => verificarCsrf('POST', 'token-sintetico-0001', registro)).not.toThrow();
    expect(() => verificarCsrf('GET', undefined, undefined)).not.toThrow();
  });
});

describe('R-01 / I-01 webhook de pagos: firma HMAC fail closed', () => {
  const secreto = 'secreto-sintetico-webhook';
  const cuerpo = Buffer.from('{"evento":"pago.aprobado","id":"E1"}', 'utf8');
  const ahora = 1_800_000_000;

  it('firma valida dentro de la ventana es aceptada', () => {
    const firma = firmarWebhook(secreto, ahora, cuerpo);
    expect(verificarWebhook(secreto, ahora, cuerpo, firma, ahora)).toBe(true);
  });

  it('cuerpo alterado, secreto distinto o firma ausente son rechazados', () => {
    const firma = firmarWebhook(secreto, ahora, cuerpo);
    const alterado = Buffer.from('{"evento":"pago.aprobado","id":"E2"}', 'utf8');
    expect(verificarWebhook(secreto, ahora, alterado, firma, ahora)).toBe(false);
    expect(verificarWebhook('otro-secreto', ahora, cuerpo, firma, ahora)).toBe(false);
    expect(verificarWebhook(secreto, ahora, cuerpo, undefined, ahora)).toBe(false);
  });

  it('secreto vacio o no configurado nunca valida (fail closed)', () => {
    const firma = firmarWebhook('', ahora, cuerpo);
    expect(verificarWebhook(undefined, ahora, cuerpo, firma, ahora)).toBe(false);
    expect(verificarWebhook('   ', ahora, cuerpo, firma, ahora)).toBe(false);
  });

  it('marca de tiempo fuera de la ventana de 300 s (replay) es rechazada', () => {
    const firma = firmarWebhook(secreto, ahora, cuerpo);
    expect(verificarWebhook(secreto, ahora, cuerpo, firma, ahora + 301)).toBe(false);
    expect(verificarWebhook(secreto, ahora, cuerpo, firma, ahora + 300)).toBe(true);
  });

  it('firma mal formada (sin prefijo o de otra longitud) no lanza y devuelve false', () => {
    expect(verificarWebhook(secreto, ahora, cuerpo, 'deadbeef', ahora)).toBe(false);
    expect(verificarWebhook(secreto, ahora, cuerpo, 'sha256=abc', ahora)).toBe(false);
  });
});

describe('S-05 / SSRF: allowlist de salida de knowledge/ARK', () => {
  const allowlist = new Set(['fuente-publica.example']);

  it('acepta https en puerto 443 con host de la allowlist', () => {
    expect(validarUrlSaliente('https://fuente-publica.example/doc', allowlist).hostname).toBe('fuente-publica.example');
  });

  it('rechaza metadata cloud, localhost, IP privada y host fuera de allowlist', () => {
    for (const url of [
      'http://169.254.169.254/latest/meta-data/',
      'https://127.0.0.1/',
      'https://10.0.0.5/',
      'https://localhost/',
      'https://otro-host.example/',
    ]) {
      expect(() => validarUrlSaliente(url, allowlist), url).toThrow();
    }
  });

  it('rechaza http, credenciales embebidas y puertos distintos de 443', () => {
    expect(() => validarUrlSaliente('http://fuente-publica.example/', allowlist)).toThrow(/protocolo/);
    expect(() => validarUrlSaliente('https://u:p@fuente-publica.example/', allowlist)).toThrow(/credenciales/);
    expect(() => validarUrlSaliente('https://fuente-publica.example:8443/', allowlist)).toThrow(/puerto/);
  });
});

describe('I-03: redaccion de secretos en mensajes de error', () => {
  it('censura Authorization Bearer, api_key y sk- sin perder el resto del mensaje', () => {
    const entrada = 'fallo HTTP 500 Authorization: Bearer sk-sintetico123456 api_key=valorSintetico999 fin';
    const salida = redactar(entrada);
    expect(salida).not.toContain('sk-sintetico123456');
    expect(salida).not.toContain('valorSintetico999');
    expect(salida).toContain('fallo HTTP 500');
    expect(salida).toContain('[REDACTED]');
  });
});

describe('I-04: deteccion de PII antes de publicar aportes', () => {
  it('detecta correo, CUIL y DNI sinteticos', () => {
    expect(detectarPii('contacto: alumno.sintetico@example.com')).toBe('correo');
    expect(detectarPii('CUIL 20-12345678-9 del aporte')).toBe('cuil');
    expect(detectarPii('documento 12345678 cargado')).toBe('dni');
  });

  it('texto sin datos personales no se marca', () => {
    expect(detectarPii('Consulta general sobre el calendario academico')).toBeNull();
  });
});

describe('T / E: CSV injection en exportaciones', () => {
  it('planning neutraliza celdas que empiezan por = + - @ TAB CR', () => {
    for (const peligrosa of ['=HYPERLINK("x")', '+1+1', '-2', '@SUM(A1)', '\tcmd', '\rcmd']) {
      expect(escaparCelda(peligrosa).startsWith("'")).toBe(true);
    }
  });

  it('tablero neutraliza = + - @', () => {
    for (const peligrosa of ['=HYPERLINK("x")', '+1+1', '-2', '@SUM(A1)']) {
      expect(celdaTexto(peligrosa).replace(/^"/, '').startsWith("'")).toBe(true);
    }
  });

  // H-1 (STRIDE T/E CSV) cerrado: tablero/csv.ts neutraliza tambien TAB y CR (OWASP).
  it('tablero neutraliza TAB y CR al inicio de celda (OWASP)', () => {
    for (const peligrosa of ['\tcmd', '\rcmd']) {
      expect(celdaTexto(peligrosa).replace(/^"/, '').startsWith("'")).toBe(true);
    }
  });

  it('valores normales no se alteran', () => {
    expect(escaparCelda('Pérez')).toBe('Pérez');
    expect(celdaTexto('Matematica')).toBe('Matematica');
  });
});
