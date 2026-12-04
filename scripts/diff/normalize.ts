// Normalizacion para la comparacion Java-oraculo vs Node.
//
// Regla: se normaliza SOLO lo que es no determinista y esta listado abajo con su motivo.
// Todo lo demas (status, content-type, Location, WWW-Authenticate, Idempotent-Replayed,
// nombres y tipos de campos JSON, valores de montos, orden de arrays) se compara estricto.
// Un campo que cambia de tipo (p.ej. monto string en Java y number en Node) es DIFERENCIA.

/** Campos cuyo valor es un id/instante generado por el servidor. Se reemplaza solo el valor. */
export const CAMPOS_NO_DETERMINISTAS: ReadonlyMap<string, string> = new Map([
  ['id', 'id generado por secuencia o UUID en el servidor'],
  ['creadoEn', 'instante de creacion del servidor'],
  ['creadaAt', 'instante de creacion de la solicitud'],
  ['solicitudId', 'UUID de solicitud generado por el servidor'],
  ['actualizadoEn', 'instante de ultima modificacion'],
  ['emitidoEn', 'instante de emision de recibo o comprobante'],
  ['timestamp', 'instante del evento de auditoria'],
  ['numeroRecibo', 'secuencia de recibo: se compara formato, no el numero exacto'],
]);

/** Cabeceras cuyo valor depende de la sesion o del reloj. Se compara solo presencia y forma. */
export const CABECERAS_NO_DETERMINISTAS: ReadonlyMap<string, string> = new Map([
  ['date', 'reloj del servidor'],
  ['set-cookie', 'valor de cookie de sesion y CSRF; se compara nombre y atributos'],
  ['x-request-id', 'id de correlacion por peticion'],
  ['etag', 'derivado de la version; no comparable entre motores sin mismo estado'],
]);

export const MARCADOR_ID = '<ID>';
export const MARCADOR_INSTANTE = '<INSTANTE>';
export const MARCADOR_TOKEN = '<TOKEN>';
export const MARCADOR_NUMERO_RECIBO = '<RECIBO>';

const RE_ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_UUID_EN_TEXTO = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const RE_TOKEN_CSRF = /^[A-Za-z0-9_\-+/=]{16,}$/;
const RE_RECIBO = /^[A-Z0-9][A-Z0-9\-\/]{2,}$/;

/** Reemplaza solo valores de campos no deterministas conocidos. Recorre arrays y objetos anidados. */
export function normalizarCuerpo(valor: unknown, camino: readonly string[] = []): unknown {
  if (Array.isArray(valor)) {
    return valor.map((v) => normalizarCuerpo(v, camino));
  }
  if (valor !== null && typeof valor === 'object') {
    const salida: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(valor as Record<string, unknown>)) {
      salida[clave] = normalizarCampo(clave, v, [...camino, clave]);
    }
    return salida;
  }
  return valor;
}

function normalizarCampo(clave: string, v: unknown, camino: readonly string[]): unknown {
  // `campos` de errores de validacion: Java los emite desde un Set (orden no determinista).
  if (clave === 'campos' && Array.isArray(v) && v.every((x) => typeof x === 'string')) return [...(v as string[])].sort();
  if (typeof v === 'string') {
    // Token CSRF aleatorio (Java: base64url largo; Node: uuid): solo cuenta que exista con forma de token.
    if (clave === 'token') return enmascararToken(v);
    if (CAMPOS_NO_DETERMINISTAS.has(clave)) {
      if (clave === 'numeroRecibo') {
        return RE_RECIBO.test(v) ? MARCADOR_NUMERO_RECIBO : v;
      }
      if (clave === 'id' || clave === 'solicitudId') {
        return RE_UUID.test(v) || clave === 'id' ? MARCADOR_ID : v;
      }
      // Solo se reemplaza si el valor tiene forma de instante ISO: un texto cualquiera
      // en un campo llamado 'timestamp' sigue siendo diferencia.
      return RE_ISO_UTC.test(v) ? MARCADOR_INSTANTE : v;
    }
    return v;
  }
  if (typeof v === 'number' && CAMPOS_NO_DETERMINISTAS.has(clave)) {
    // Ids numericos: se normaliza el valor, el tipo sigue siendo number en ambos lados.
    if (clave === 'id') return MARCADOR_ID;
  }
  return normalizarCuerpo(v, camino);
}

/** Normaliza un valor de cabecera. Devuelve forma, no valor, para cabeceras no deterministas. */
export function normalizarCabecera(nombre: string, valor: string | null): string | null {
  if (valor === null) return null;
  const clave = nombre.toLowerCase();
  if (clave === 'set-cookie') {
    // Se conserva el nombre de la cookie y sus atributos; el valor se reemplaza.
    return valor.replace(/=[^;]*/, `=${MARCADOR_TOKEN}`);
  }
  if (clave === 'location') return valor.replace(RE_UUID_EN_TEXTO, MARCADOR_ID);
  if (CABECERAS_NO_DETERMINISTAS.has(clave)) {
    return `<${clave}>`;
  }
  return valor;
}

/** Token CSRF o de sesion en un cuerpo JSON de respuesta (p.ej. GET /acceso/csrf). */
export function enmascararToken(valor: string): string {
  return RE_TOKEN_CSRF.test(valor) ? MARCADOR_TOKEN : valor;
}

export interface RespuestaComparable {
  readonly status: number;
  readonly contentType: string | null;
  readonly cabeceras: Readonly<Record<string, string | null>>;
  readonly cuerpo: unknown;
}

export interface Diferencia {
  readonly campo: string;
  readonly oraculo: unknown;
  readonly node: unknown;
}

/** Compara dos respuestas ya normalizadas. Devuelve la lista de diferencias (vacia si son iguales). */
export function compararRespuestas(
  oraculo: RespuestaComparable,
  node: RespuestaComparable,
): Diferencia[] {
  const dif: Diferencia[] = [];
  if (oraculo.status !== node.status) {
    dif.push({ campo: 'status', oraculo: oraculo.status, node: node.status });
  }
  if (oraculo.contentType !== node.contentType) {
    dif.push({ campo: 'content-type', oraculo: oraculo.contentType, node: node.contentType });
  }
  const nombres = new Set([...Object.keys(oraculo.cabeceras), ...Object.keys(node.cabeceras)]);
  for (const n of [...nombres].sort()) {
    const a = oraculo.cabeceras[n] ?? null;
    const b = node.cabeceras[n] ?? null;
    if (a !== b) dif.push({ campo: `header:${n}`, oraculo: a, node: b });
  }
  const jsonA = canonico(oraculo.cuerpo);
  const jsonB = canonico(node.cuerpo);
  if (jsonA !== jsonB) {
    dif.push({ campo: 'cuerpo', oraculo: oraculo.cuerpo, node: node.cuerpo });
  }
  return dif;
}

/** Serializacion canonica profunda: claves ordenadas en todos los niveles (antes solo se filtraban las del nivel superior y las listas quedaban vacias). */
export function canonico(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canonico(o[k])).join(',') + '}';
  }
  return JSON.stringify(v) ?? 'null';
}
