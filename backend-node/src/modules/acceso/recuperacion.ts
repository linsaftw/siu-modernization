/**
 * Recuperacion y reseteo de acceso (port de ServicioAcceso.solicitarRecuperacion/confirmarRecuperacion,
 * LimitadorTasa, PoliticaClave, Criptografia, ErroresAcceso y las rutas recuperaciones* de ControladorAcceso).
 *
 * Reglas preservadas del baseline Java:
 * - Token de 32 bytes aleatorios en base64url sin relleno (43 caracteres); en BD solo se guarda su SHA-256 hex.
 * - Un solo uso: consumo atomico (UPDATE ... RETURNING). Un fallo posterior revierte el consumo.
 * - Respuesta de solicitud uniforme (202 + mensaje fijo) exista o no la cuenta (I-02).
 * - Limites de tasa en ventana fija. El conteo va en su propia transaccion (como REQUIRES_NEW en Java):
 *   persiste aunque la operacion principal falle. Retry-After = ventana completa en segundos.
 * - Confirmar: limite por IP -> consumo de token -> politica de clave -> hash -> invalida tokens restantes
 *   -> cierra sesiones previas -> auditoria, todo en la misma transaccion.
 * - Todo SQL es parametrizado ($n).
 *
 * Pendiente de cableado (no es responsabilidad de este archivo):
 * - HasherClaves: implementacion bcrypt costo 12 (ver docs/swarm/deps-requests.md, seccion 6).
 * - CerrarSesiones: la sesion vive en el store de plataforma; debe expirar las sesiones del usuario.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';

export const BASE_ACCESO = '/api/demo/v1/acceso';

/** Textos exactos del baseline Java (ServicioAcceso.MENSAJE_RECUPERACION_UNIFORME). */
export const MENSAJE_RECUPERACION_UNIFORME =
  'Si la cuenta existe, se envio un enlace de recuperacion a su correo registrado.';

const ASUNTO_CORREO_RECUPERACION = 'Recuperacion de acceso (demo sintetica)';

export const CLAVE_MINIMA_CARACTERES = 12;
export const CLAVE_MAXIMA_BYTES_BCRYPT = 72;

/** Claves comunes locales (PoliticaClave.COMUNES). Comparacion en minusculas. */
const CLAVES_COMUNES: ReadonlySet<string> = new Set([
  '123456789012',
  'password1234',
  'contrasena1234',
  'contraseña1234',
  'claveclave1234',
  'qwertyuiop12',
  'administrador12',
  'bienvenido1234',
]);

// ---------------------------------------------------------------------------
// Errores (AccesoException + ErroresAcceso)
// ---------------------------------------------------------------------------

export class AccesoRecuperacionError extends Error {
  readonly estado: number;
  readonly codigo: string;
  /** Presente solo en 429: se emite como cabecera Retry-After. */
  readonly reintentarSegundos: number | undefined;

  constructor(estado: number, codigo: string, mensaje: string, reintentarSegundos?: number) {
    super(mensaje);
    this.name = 'AccesoRecuperacionError';
    this.estado = estado;
    this.codigo = codigo;
    this.reintentarSegundos = reintentarSegundos;
  }
}

export function tokenInvalido(): AccesoRecuperacionError {
  return new AccesoRecuperacionError(400, 'TOKEN_INVALIDO',
    'El enlace no es valido o ya no esta disponible.');
}

export function claveNoValida(motivo: string): AccesoRecuperacionError {
  return new AccesoRecuperacionError(400, 'CLAVE_NO_VALIDA', motivo);
}

export function limiteAlcanzado(reintentarSegundos: number): AccesoRecuperacionError {
  return new AccesoRecuperacionError(429, 'DEMASIADOS_INTENTOS',
    'Demasiados intentos. Espere antes de volver a intentar.', reintentarSegundos);
}

// ---------------------------------------------------------------------------
// Configuracion y puertos inyectados
// ---------------------------------------------------------------------------

/** Equivale a AccesoProperties (solo campos de recuperacion). Duraciones en segundos. */
export interface OpcionesRecuperacion {
  readonly urlBasePublica: string;
  readonly tokenVigenciaSegundos: number;
  readonly ventanaLoginSegundos: number;
  readonly ventanaRecuperacionSegundos: number;
  readonly confirmacionPorIp: number;
  readonly recuperacionPorIp: number;
  readonly recuperacionPorUsuario: number;
}

/** Valores por defecto de AccesoProperties.java. */
export const OPCIONES_RECUPERACION_POR_DEFECTO: OpcionesRecuperacion = {
  urlBasePublica: 'http://localhost:8765',
  tokenVigenciaSegundos: 900,
  ventanaLoginSegundos: 900,
  ventanaRecuperacionSegundos: 3600,
  confirmacionPorIp: 30,
  recuperacionPorIp: 20,
  recuperacionPorUsuario: 3,
};

/** Hash de claves bcrypt (costo 12). Solo se necesita hashear aqui. */
export interface HasherClaves {
  hashear(clave: string): Promise<string>;
}

/**
 * Expira todas las sesiones abiertas del usuario. Reemplaza a SessionRegistry.getAllSessions(...).expireNow().
 * Debe ser barato y no lanzar por usuarios sin sesiones.
 */
export type CerrarSesionesUsuario = (usuarioId: number, institucionId: number) => Promise<void>;

// ---------------------------------------------------------------------------
// Criptografia (Criptografia.java)
// ---------------------------------------------------------------------------

/** Token de recuperacion: 32 bytes aleatorios en base64url sin relleno (43 caracteres). */
export function generarToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex sobre UTF-8. */
export function sha256Hex(valor: string): string {
  return createHash('sha256').update(valor, 'utf8').digest('hex');
}

// ---------------------------------------------------------------------------
// Politica de clave (PoliticaClave.java)
// ---------------------------------------------------------------------------

/**
 * Minimo 12 code points, maximo 72 bytes UTF-8, sin claves comunes, sin el nombre de usuario.
 * Mismo orden de validacion que el Java.
 */
export function validarPoliticaClave(usuario: string | undefined, clave: string | null | undefined): void {
  if (clave === null || clave === undefined || [...clave].length < CLAVE_MINIMA_CARACTERES) {
    throw claveNoValida('La clave debe tener al menos 12 caracteres.');
  }
  if (Buffer.byteLength(clave, 'utf8') > CLAVE_MAXIMA_BYTES_BCRYPT) {
    throw claveNoValida('La clave no puede superar 72 bytes en UTF-8.');
  }
  const minuscula = clave.toLowerCase();
  if (CLAVES_COMUNES.has(minuscula)) {
    throw claveNoValida('La clave es demasiado comun.');
  }
  if (usuario !== undefined && usuario.trim() !== '' && minuscula.includes(usuario.toLowerCase())) {
    throw claveNoValida('La clave no puede contener el nombre de usuario.');
  }
}

// ---------------------------------------------------------------------------
// Acceso a datos
// ---------------------------------------------------------------------------

interface FilaUsuario {
  readonly id: number;
  readonly institucionId: number;
  readonly usuario: string;
  readonly correo: string;
  readonly nombreVisible: string;
  readonly rol: string;
  readonly claveHash: string;
  readonly activo: boolean;
}

interface FilaUsuarioSql {
  id: number | string;
  institucion_id: number | string;
  usuario: string;
  correo: string;
  nombre_visible: string;
  rol: string;
  clave_hash: string;
  activo: boolean;
}

/** pg devuelve bigint como string: se normaliza a number (ids por debajo de 2^53). */
function aFilaUsuario(r: FilaUsuarioSql): FilaUsuario {
  return {
    id: Number(r.id),
    institucionId: Number(r.institucion_id),
    usuario: r.usuario,
    correo: r.correo,
    nombreVisible: r.nombre_visible,
    rol: r.rol,
    claveHash: r.clave_hash,
    activo: r.activo,
  };
}

async function consultar<T>(tx: TxClient, sql: string, valores: readonly unknown[]): Promise<T[]> {
  const resultado = (await tx.query(sql, valores)) as { rows: T[] };
  return resultado.rows;
}

// Limitador de tasa: una sentencia atomica (INSERT ... ON CONFLICT). Clave = accion:sha256(valor normalizado).
const SQL_LIMITE_TASA = `
INSERT INTO acc_limite_tasa (clave, ventana_inicio, conteo)
VALUES ($1, now(), 1)
ON CONFLICT (clave) DO UPDATE SET
    ventana_inicio = CASE
        WHEN acc_limite_tasa.ventana_inicio <= now() - make_interval(secs => $2::float8)
        THEN now() ELSE acc_limite_tasa.ventana_inicio END,
    conteo = CASE
        WHEN acc_limite_tasa.ventana_inicio <= now() - make_interval(secs => $2::float8)
        THEN 1 ELSE acc_limite_tasa.conteo + 1 END
RETURNING conteo`;

const SQL_BUSCAR_ACTIVO = `
SELECT id, institucion_id, usuario, correo, nombre_visible, rol, clave_hash, activo
FROM acc_usuario
WHERE usuario = $1 AND activo`;

const SQL_BUSCAR_POR_ID = `
SELECT id, institucion_id, usuario, correo, nombre_visible, rol, clave_hash, activo
FROM acc_usuario
WHERE id = $1`;

const SQL_INVALIDAR_TOKENS = `
UPDATE acc_token_recuperacion SET usado_en = now()
WHERE usuario_id = $1 AND usado_en IS NULL`;

const SQL_INSERTAR_TOKEN = `
INSERT INTO acc_token_recuperacion (usuario_id, token_hash, expira_en)
VALUES ($1, $2, now() + make_interval(secs => $3::float8))`;

// Consumo atomico: solo si no fue usado, no vencio y el usuario esta activo.
const SQL_CONSUMIR_TOKEN = `
UPDATE acc_token_recuperacion SET usado_en = now()
WHERE token_hash = $1 AND usado_en IS NULL AND expira_en > now()
  AND usuario_id IN (SELECT id FROM acc_usuario WHERE activo)
RETURNING usuario_id`;

const SQL_ACTUALIZAR_CLAVE = `
UPDATE acc_usuario SET clave_hash = $2, actualizado_en = now() WHERE id = $1`;

const SQL_BUZON_SIMULADO = `
INSERT INTO acc_buzon_simulado (usuario_id, destinatario, asunto, cuerpo)
VALUES ($1, $2, $3, $4)`;

const SQL_AUDITORIA = `
INSERT INTO acc_auditoria (institucion_id, usuario_id, evento, resultado)
VALUES ($1, $2, $3, $4)`;

async function buscarActivoPorUsuario(tx: TxClient, usuario: string): Promise<FilaUsuario | undefined> {
  const filas = await consultar<FilaUsuarioSql>(tx, SQL_BUSCAR_ACTIVO, [usuario]);
  return filas[0] === undefined ? undefined : aFilaUsuario(filas[0]);
}

async function buscarPorId(tx: TxClient, id: number): Promise<FilaUsuario | undefined> {
  const filas = await consultar<FilaUsuarioSql>(tx, SQL_BUSCAR_POR_ID, [id]);
  return filas[0] === undefined ? undefined : aFilaUsuario(filas[0]);
}

async function invalidarTokensActivos(tx: TxClient, usuarioId: number): Promise<void> {
  await tx.query(SQL_INVALIDAR_TOKENS, [usuarioId]);
}

async function insertarToken(tx: TxClient, usuarioId: number, tokenHash: string, vigenciaSegundos: number): Promise<void> {
  await tx.query(SQL_INSERTAR_TOKEN, [usuarioId, tokenHash, vigenciaSegundos]);
}

/** Devuelve el usuario del token consumido, o undefined si no era valido (ya usado, vencido o usuario inactivo). */
async function consumirToken(tx: TxClient, tokenHash: string): Promise<number | undefined> {
  const filas = await consultar<{ usuario_id: number | string }>(tx, SQL_CONSUMIR_TOKEN, [tokenHash]);
  return filas[0] === undefined ? undefined : Number(filas[0].usuario_id);
}

async function actualizarClave(tx: TxClient, usuarioId: number, claveHash: string): Promise<void> {
  await tx.query(SQL_ACTUALIZAR_CLAVE, [usuarioId, claveHash]);
}

async function insertarCorreoSimulado(
  tx: TxClient,
  usuarioId: number,
  destinatario: string,
  asunto: string,
  cuerpo: string,
): Promise<void> {
  await tx.query(SQL_BUZON_SIMULADO, [usuarioId, destinatario, asunto, cuerpo]);
}

async function auditar(
  tx: TxClient,
  institucionId: number | null,
  usuarioId: number | null,
  evento: string,
  resultado: string,
): Promise<void> {
  await tx.query(SQL_AUDITORIA, [institucionId, usuarioId, evento, resultado]);
}

/**
 * LimitadorTasa.permitir: ventana fija persistida. Transaccion propia (equivale a REQUIRES_NEW):
 * el conteo queda registrado aunque la operacion que lo invoca falle y revierta.
 */
export async function permitirTasa(
  pool: ConnectablePool,
  accion: string,
  valor: string,
  maximo: number,
  ventanaSegundos: number,
): Promise<boolean> {
  const clave = `${accion}:${sha256Hex(valor.toLowerCase())}`;
  const conteo = await withTransaction(pool, async (tx) => {
    const filas = await consultar<{ conteo: number | string }>(tx, SQL_LIMITE_TASA, [clave, ventanaSegundos]);
    const fila = filas[0];
    if (fila === undefined) {
      throw new Error('LimitadorTasa: la sentencia no devolvio conteo');
    }
    return Number(fila.conteo);
  });
  return conteo <= maximo;
}

// ---------------------------------------------------------------------------
// Servicio (ServicioAcceso: solicitar/confirmar recuperacion)
// ---------------------------------------------------------------------------

function normalizarUsuario(usuario: string | null | undefined): string {
  return usuario === null || usuario === undefined ? '' : usuario.trim().toLowerCase();
}

export class ServicioRecuperacion {
  constructor(
    private readonly pool: ConnectablePool,
    private readonly hasher: HasherClaves,
    private readonly opciones: OpcionesRecuperacion,
    private readonly cerrarSesiones: CerrarSesionesUsuario,
  ) {}

  /**
   * Solicita recuperacion. El llamador responde siempre lo mismo; los limites cuentan por IP y por
   * usuario normalizado, exista o no la cuenta.
   */
  async solicitar(usuarioCrudo: string, ip: string): Promise<void> {
    const usuario = normalizarUsuario(usuarioCrudo);
    await this.limitar('rec-ip', ip, this.opciones.recuperacionPorIp, this.opciones.ventanaRecuperacionSegundos);
    await this.limitar('rec-usuario', usuario, this.opciones.recuperacionPorUsuario,
      this.opciones.ventanaRecuperacionSegundos);

    const token = generarToken();
    await withTransaction(this.pool, async (tx) => {
      const fila = await buscarActivoPorUsuario(tx, usuario);
      if (fila === undefined) {
        return;
      }
      await invalidarTokensActivos(tx, fila.id);
      await insertarToken(tx, fila.id, sha256Hex(token), this.opciones.tokenVigenciaSegundos);
      const enlace = `${this.opciones.urlBasePublica}/recuperar?token=${token}`;
      const minutos = Math.floor(this.opciones.tokenVigenciaSegundos / 60);
      await insertarCorreoSimulado(tx, fila.id, fila.correo, ASUNTO_CORREO_RECUPERACION,
        `Enlace de un solo uso, vence en ${minutos} minutos: ${enlace}`);
      await auditar(tx, fila.institucionId, fila.id, 'RECUPERACION_SOLICITADA', 'ENVIADA');
    });
  }

  /**
   * Confirma recuperacion: consume el token, fija la nueva clave, invalida tokens restantes y cierra
   * sesiones previas. Cualquier fallo revierte el consumo del token (misma transaccion).
   */
  async confirmar(token: string, clave: string, ip: string): Promise<void> {
    await this.limitar('conf-ip', ip, this.opciones.confirmacionPorIp, this.opciones.ventanaLoginSegundos);

    await withTransaction(this.pool, async (tx) => {
      const usuarioId = await consumirToken(tx, sha256Hex(token));
      if (usuarioId === undefined) {
        throw tokenInvalido();
      }
      const fila = await buscarPorId(tx, usuarioId);
      if (fila === undefined) {
        throw tokenInvalido();
      }
      validarPoliticaClave(fila.usuario, clave);

      await actualizarClave(tx, fila.id, await this.hasher.hashear(clave));
      await invalidarTokensActivos(tx, fila.id);
      await this.cerrarSesiones(fila.id, fila.institucionId);
      await auditar(tx, fila.institucionId, fila.id, 'RECUPERACION_CONFIRMADA', 'OK');
    });
  }

  private async limitar(accion: string, valor: string, maximo: number, ventanaSegundos: number): Promise<void> {
    if (!(await permitirTasa(this.pool, accion, valor, maximo, ventanaSegundos))) {
      throw limiteAlcanzado(ventanaSegundos);
    }
  }
}

// ---------------------------------------------------------------------------
// Validacion de cuerpos (@NotBlank / @Size de SolicitudRecuperacion y ConfirmacionRecuperacion)
// ---------------------------------------------------------------------------

export interface SolicitudRecuperacionDto {
  readonly usuario: string;
}

export interface ConfirmacionRecuperacionDto {
  readonly token: string;
  readonly clave: string;
}

/** 400 de validacion de cuerpo. Ver nota de verificacion en docs/node/test-map-acceso.md. */
export function errorValidacionRecuperacion(): AccesoRecuperacionError {
  return new AccesoRecuperacionError(400, 'Bad Request', 'Invalid request content.');
}

function textoObligatorio(valor: unknown, maximo: number): string {
  if (typeof valor !== 'string' || valor.trim() === '' || valor.length > maximo) {
    throw errorValidacionRecuperacion();
  }
  return valor;
}

export function validarSolicitudRecuperacion(cuerpo: unknown): SolicitudRecuperacionDto {
  if (typeof cuerpo !== 'object' || cuerpo === null) {
    throw errorValidacionRecuperacion();
  }
  const r = cuerpo as Record<string, unknown>;
  return { usuario: textoObligatorio(r['usuario'], 64) };
}

export function validarConfirmacionRecuperacion(cuerpo: unknown): ConfirmacionRecuperacionDto {
  if (typeof cuerpo !== 'object' || cuerpo === null) {
    throw errorValidacionRecuperacion();
  }
  const r = cuerpo as Record<string, unknown>;
  return {
    token: textoObligatorio(r['token'], 128),
    clave: textoObligatorio(r['clave'], 256),
  };
}

// ---------------------------------------------------------------------------
// Plugin Fastify: POST /recuperaciones y POST /recuperaciones/confirmaciones
// ---------------------------------------------------------------------------

export interface RecuperacionOpciones {
  readonly pool: ConnectablePool;
  readonly hasher: HasherClaves;
  readonly opciones?: OpcionesRecuperacion;
  readonly cerrarSesiones: CerrarSesionesUsuario;
}

/** IP de la conexion (equivale a HttpServletRequest.getRemoteAddr; no se usa X-Forwarded-For). */
function ipRemota(request: FastifyRequest): string {
  return request.socket.remoteAddress ?? 'desconocida';
}

/**
 * Plugin no encapsulado con fastify-plugin: su setErrorHandler solo afecta a estas rutas, igual que
 * ErroresAcceso (RestControllerAdvice assignableTypes = ControladorAcceso).
 */
export const recuperacionPlugin: FastifyPluginAsync<RecuperacionOpciones> = async (app: FastifyInstance, op) => {
  const servicio = new ServicioRecuperacion(
    op.pool,
    op.hasher,
    op.opciones ?? OPCIONES_RECUPERACION_POR_DEFECTO,
    op.cerrarSesiones,
  );

  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof AccesoRecuperacionError) {
      if (error.reintentarSegundos !== undefined) {
        void reply.header('retry-after', String(error.reintentarSegundos));
      }
      return reply.code(error.estado).type('application/json; charset=utf-8')
        .send({ codigo: error.codigo, mensaje: error.message });
    }
    const estado = (error as { statusCode?: unknown } | null)?.statusCode;
    if (typeof estado === 'number' && estado >= 400 && estado < 500) {
      const v = errorValidacionRecuperacion();
      return reply.code(v.estado).type('application/json; charset=utf-8')
        .send({ codigo: v.codigo, mensaje: v.message });
    }
    request.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'unhandled error');
    return reply.code(500).type('application/json; charset=utf-8')
      .send({ codigo: 'Internal Server Error', mensaje: 'An unexpected error occurred' });
  });

  app.post(`${BASE_ACCESO}/recuperaciones`, async (request, reply) => {
    const cuerpo = validarSolicitudRecuperacion(request.body);
    await servicio.solicitar(cuerpo.usuario, ipRemota(request));
    return reply.code(202).type('application/json; charset=utf-8').send({ mensaje: MENSAJE_RECUPERACION_UNIFORME });
  });

  app.post(`${BASE_ACCESO}/recuperaciones/confirmaciones`, async (request, reply) => {
    const cuerpo = validarConfirmacionRecuperacion(request.body);
    await servicio.confirmar(cuerpo.token, cuerpo.clave, ipRemota(request));
    return reply.code(204).send();
  });
};
