// Diferencial Java-oraculo vs Node por ruta (inventario docs/node/routes.tsv).
//
// Uso (lo invoca scripts/diff/diff-routes.sh; no ejecutar sin base sintetica):
//   SIU_QA_ORACLE=http://127.0.0.1:8081 SIU_QA_NODE=http://127.0.0.1:8080 \
//   SIU_QA_CREDENCIALES=<ruta a JSON sintetico> \
//   node scripts/diff/diff-routes.ts --salida <dir>
//
// Entradas:
//   - docs/node/routes.tsv (inventario ruta+verbo).
//   - scripts/diff/fixtures/params.json: valores sinteticos para {parametros}.
//   - scripts/diff/fixtures/bodies.json: cuerpos por "VERBO plantilla" (derivados de las pruebas Java).
//   - SIU_QA_CREDENCIALES: JSON sintetico [{perfil, usuario, clave}] (nunca versionado).
//
// Salidas: <dir>/report.json con contadores pass/diff/gap/sin_fixture y detalle por ruta.
// Exit: 0 solo si diff=0, gap=0 y sin_fixture=0. Cualquier otro caso es rojo.
// 501 o COMPAT_NO_IMPLEMENTADO en cualquiera de los dos lados es GAP, nunca PASS.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parsearRoutesTsv, rutasConcretas, instanciarRuta, type RutaInventario } from './lib/routes.ts';
import {
  normalizarCabecera,
  normalizarCuerpo,
  compararRespuestas,
  type RespuestaComparable,
  type Diferencia,
} from './normalize.ts';

const CABECERAS_COMPARADAS = [
  'location', 'www-authenticate', 'cache-control', 'idempotent-replayed', 'set-cookie',
] as const;

interface Credencial { perfil: string; usuario: string; clave: string }

interface Caso {
  id: string;
  verbo: string;
  plantilla: string;
  perfil: string; // 'anonimo' o perfil de SIU_QA_CREDENCIALES
  variante?: string; // nombre de la variante de cuerpo invalido (clave "VERBO plantilla#nombre")
}

type Resultado =
  | { estado: 'pass'; caso: Caso }
  | { estado: 'diff'; caso: Caso; diferencias: Diferencia[] }
  | { estado: 'gap'; caso: Caso; motivo: string }
  | { estado: 'sin_fixture'; caso: Caso };

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function requerirEnv(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`falta variable ${nombre}`);
  return v;
}

/** Cliente con cookie jar propio: cada destino (oraculo, Node) mantiene sus sesiones. */
class Cliente {
  private cookies = new Map<string, string>();
  readonly base: string;
  constructor(base: string) { this.base = base; }

  async enviar(
    verbo: string,
    ruta: string,
    opciones: { cuerpo?: unknown; crudo?: string; cabeceras?: Record<string, string>; sesion?: boolean } = {},
  ): Promise<RespuestaComparable> {
    const cabeceras: Record<string, string> = { accept: 'application/json', ...(opciones.cabeceras ?? {}) };
    if (opciones.cuerpo !== undefined || opciones.crudo !== undefined) cabeceras['content-type'] = 'application/json';
    if (opciones.sesion !== false && this.cookies.size > 0) {
      cabeceras['cookie'] = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const res = await fetch(this.base + ruta, {
      method: verbo,
      headers: cabeceras,
      body: opciones.crudo !== undefined ? opciones.crudo : opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    for (const sc of res.headers.getSetCookie()) {
      const par = sc.split(';')[0]!;
      const i = par.indexOf('=');
      if (i > 0) this.cookies.set(par.slice(0, i), par.slice(i + 1));
    }
    const texto = await res.text();
    let cuerpo: unknown = texto;
    const ct = res.headers.get('content-type');
    if (ct?.includes('json') && texto.length > 0) {
      try { cuerpo = JSON.parse(texto); } catch { cuerpo = texto; }
    }
    const cabecerasNorm: Record<string, string | null> = {};
    for (const h of CABECERAS_COMPARADAS) {
      cabecerasNorm[h] = normalizarCabecera(h, res.headers.get(h));
    }
    return { status: res.status, contentType: ct, cabeceras: cabecerasNorm, cuerpo: normalizarCuerpo(cuerpo) };
  }

  /** Inicia sesion y guarda la cookie. Obtiene CSRF antes del POST de login. */
  async iniciarSesion(cred: Credencial): Promise<void> {
    await this.enviar('GET', '/api/demo/v1/acceso/csrf');
    await this.enviar('POST', '/api/demo/v1/acceso/sesiones', {
      cuerpo: { usuario: cred.usuario, clave: cred.clave },
      cabeceras: await this.cabecerasCsrf(),
    });
  }

  async cabecerasCsrf(): Promise<Record<string, string>> {
    const res = await fetch(this.base + '/api/demo/v1/acceso/csrf', {
      headers: { accept: 'application/json', cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
    });
    for (const sc of res.headers.getSetCookie()) {
      const par = sc.split(';')[0]!;
      const i = par.indexOf('=');
      if (i > 0) this.cookies.set(par.slice(0, i), par.slice(i + 1));
    }
    const datos = (await res.json()) as { nombreCabecera: string; token: string };
    return { [datos.nombreCabecera]: datos.token };
  }
}

/** Perfil de prueba segun el rol y la autenticacion declarados en docs/node/routes.tsv. */
function perfilPara(f: RutaInventario): string {
  if (f.auth.includes('Basic')) return 'compat';
  if (f.auth.includes('publica') || /\/(status|info)$/.test(f.ruta)) return 'anonimo';
  if (f.rol.includes('ADMIN') || f.rol.includes('MAINTAINER')) return 'admin';
  if (f.rol.includes('ANALISTA')) return 'analista';
  if (f.rol.includes('DOCENTE')) return 'docente';
  return 'alumno';
}

/** Sesiones cacheadas por destino y perfil: un login por perfil, no uno por ruta. */
const sesiones = new Map<string, Cliente>();

async function sesionPara(base: string, cred: Credencial): Promise<Cliente> {
  const clave = `${base}|${cred.perfil}`;
  const existente = sesiones.get(clave);
  if (existente) return existente;
  const nueva = new Cliente(base);
  await nueva.iniciarSesion(cred);
  sesiones.set(clave, nueva);
  return nueva;
}

async function main(): Promise<void> {
  const raiz = resolve(import.meta.dirname, '..', '..');
  const salida = resolve(argumento('--salida') ?? join(raiz, '.artifacts', 'diff-sin-nombre'));
  const routesPath = join(raiz, 'docs', 'node', 'routes.tsv');
  const filas = parsearRoutesTsv(await readFile(routesPath, 'utf8'));
  const params = JSON.parse(await readFile(join(import.meta.dirname, 'fixtures', 'params.json'), 'utf8')) as Record<string, string>;
  const bodies = JSON.parse(await readFile(join(import.meta.dirname, 'fixtures', 'bodies.json'), 'utf8')) as Record<string, unknown>;
  const credenciales = JSON.parse(await readFile(requerirEnv('SIU_QA_CREDENCIALES'), 'utf8')) as Credencial[];

  const oraculo = new Cliente(requerirEnv('SIU_QA_ORACLE'));
  const node = new Cliente(requerirEnv('SIU_QA_NODE'));
  const perfiles = new Map(credenciales.map((c) => [c.perfil, c]));

  // --filtro <regex>: solo rutas cuya "VERBO plantilla" cumpla la expresion (p.ej. 'v2/' o 'GET /guarani/rest/v2/cursos').
  const filtro = argumento('--filtro');
  const reFiltro = filtro === undefined ? undefined : new RegExp(filtro);
  const casos: Caso[] = rutasConcretas(filas)
    .filter((f: RutaInventario) => reFiltro === undefined || reFiltro.test(`${f.verbo} ${f.ruta}`))
    .map((f: RutaInventario) => ({ id: f.id, verbo: f.verbo, plantilla: f.ruta, perfil: perfilPara(f) }));
  // Variantes de cuerpo invalido: clave "VERBO plantilla#nombre" en bodies.json. Valor {"__crudo": "..."} envia texto literal.
  for (const clave of Object.keys(bodies)) {
    const i = clave.indexOf('#');
    if (i < 0) continue;
    const base = clave.slice(0, i);
    const variante = clave.slice(i + 1);
    for (const caso of casos.filter((c) => `${c.verbo} ${c.plantilla}` === base)) {
      casos.push({ ...caso, variante });
    }
  }
  const filtradas = casos.filter((c) => reFiltro === undefined || reFiltro.test(`${c.verbo} ${c.plantilla}`));
  casos.length = 0;
  casos.push(...filtradas);

  const resultados: Resultado[] = [];
  for (const caso of casos) {
    let ruta: string;
    try {
      ruta = instanciarRuta(caso.plantilla, params);
    } catch {
      resultados.push({ estado: 'sin_fixture', caso });
      continue;
    }
    const clave = caso.variante === undefined ? `${caso.verbo} ${caso.plantilla}` : `${caso.verbo} ${caso.plantilla}#${caso.variante}`;
    const esMutacion = caso.verbo !== 'GET';
    if (esMutacion && bodies[clave] === undefined && caso.verbo !== 'DELETE') {
      resultados.push({ estado: 'sin_fixture', caso });
      continue;
    }
    const valor = bodies[clave];
    const crudo = typeof valor === 'object' && valor !== null && typeof (valor as { __crudo?: unknown }).__crudo === 'string'
      ? (valor as { __crudo: string }).__crudo
      : undefined;
    const cuerpo = crudo === undefined ? valor : undefined;
    const cred = caso.perfil === 'anonimo' ? undefined : perfiles.get(caso.perfil);
    if (caso.perfil !== 'anonimo' && !cred) {
      resultados.push({ estado: 'sin_fixture', caso });
      continue;
    }
    const ejecutar = (): Promise<[RespuestaComparable, RespuestaComparable]> => Promise.all([oraculo, node].map(async (cli) => {
      // Compat Guarani: Basic sin sesion. Resto: sesion cacheada por destino y perfil (evita 429 del limitador).
      const compat = caso.perfil === 'compat' && cred !== undefined;
      const sesion = compat || !cred ? new Cliente(cli.base) : await sesionPara(cli.base, cred);
      const cabeceras: Record<string, string> = esMutacion ? await sesion.cabecerasCsrf() : {};
      if (compat && cred) {
        cabeceras['authorization'] = 'Basic ' + Buffer.from(`${cred.usuario}:${cred.clave}`).toString('base64');
      }
      if (esMutacion && caso.verbo === 'POST') {
        cabeceras['idempotency-key'] = `qa-${caso.id}-${caso.verbo}${caso.variante === undefined ? '' : `-${caso.variante}`}`;
      }
      return sesion.enviar(caso.verbo, ruta, { cuerpo: esMutacion ? cuerpo : undefined, crudo: esMutacion ? crudo : undefined, cabeceras, sesion: !compat });
    })) as Promise<[RespuestaComparable, RespuestaComparable]>;
    let [a, b] = await ejecutar();
    // Sesion caducada o invalidada por un caso previo: se renueva una vez y se reintenta.
    if (cred && caso.perfil !== 'compat' && (a.status === 401 || b.status === 401)) {
      sesiones.clear();
      [a, b] = await ejecutar();
    }
    // Un DELETE de sesion cierra la sesion cacheada: el siguiente caso vuelve a iniciarla.
    if (caso.verbo === 'DELETE' && caso.plantilla.endsWith('/acceso/sesiones')) sesiones.clear();
    if (a.status === 501 || b.status === 501) {
      resultados.push({ estado: 'gap', caso, motivo: `501 oraculo=${a.status} node=${b.status}` });
      continue;
    }
    if (a.status === 429 || b.status === 429) {
      resultados.push({ estado: 'gap', caso, motivo: `429 limitador de tasa oraculo=${a.status} node=${b.status}` });
      continue;
    }
    const dif = compararRespuestas(a, b);
    resultados.push(dif.length === 0 ? { estado: 'pass', caso } : { estado: 'diff', caso, diferencias: dif });
  }
  void oraculo; void node;

  const cont = { pass: 0, diff: 0, gap: 0, sin_fixture: 0 };
  for (const r of resultados) cont[r.estado]++;
  await mkdir(salida, { recursive: true });
  await writeFile(join(salida, 'report.json'), JSON.stringify({
    rutas_inventario: casos.length,
    contadores: cont,
    resultados,
  }, null, 2));
  console.log(JSON.stringify({ salida, contadores: cont }));
  process.exitCode = cont.pass === casos.length ? 0 : 1;
}

await main();
