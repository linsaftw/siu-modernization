/**
 * Servicio del modulo araucano (port de AraucanoCatalogoService, AraucanoExportService y
 * AraucanoFuenteSintetica). Todo corre en transacciones pg con el mismo client (platform/db/pool).
 * Todas las consultas filtran por el codigo de institucion de la sesion: un tenant nunca lee otro.
 */
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';
import {
  AraucanoError,
  CODIGOS_ERROR,
  buscarArchivo,
  errorValidacion,
  exigirLayoutAutorizado,
  validarCodificacion,
  validarPeriodo,
  type Codificacion,
  type DetalleError,
  type VentanaPeriodo,
} from './dominio.js';
import type {
  BorradoAraucano,
  ExportacionAraucano,
  InstitucionAraucano,
  PaginaAraucano,
  SinteticoResultado,
  TituloAraucano,
} from './tipos.js';
import { codificarArchivo, sha256Hex, validarFuente } from './exportacion.js';
import {
  INSTITUCIONES,
  TITULOS,
  generarFuente,
  type FuenteRegistro,
} from './fuenteSintetica.js';
import { institucionIdDe, sinInstitucion, type SesionAraucano } from './sesion.js';
import type { CuerpoCatalogo, CuerpoExportacion } from './dtos.js';

const LIMITE_MAX = 200;
const NOMBRE_INSTITUCION_MAX = 160;
const NOMBRE_TITULO_MAX = 200;
const CODIGO_CATALOGO = /^[A-Za-z0-9]{1,16}$/;

export interface OpcionesServicio {
  /** Bandera explicita de demo: sin ella el export responde ARAU-409-LAYOUT-NO-VERIFICADO. */
  readonly layoutProvisionalPermitido: boolean;
  /** Bandera explicita de entorno demo local: sin ella la fuente sintetica responde 403. */
  readonly sinteticoHabilitado: boolean;
}

interface Filas<T> {
  rows: T[];
  rowCount: number | null;
}

async function consulta<T>(c: TxClient, sql: string, params: readonly unknown[] = []): Promise<T[]> {
  const r = (await c.query(sql, params)) as Filas<T>;
  return r.rows;
}

async function afectadas(c: TxClient, sql: string, params: readonly unknown[]): Promise<number> {
  const r = (await c.query(sql, params)) as Filas<unknown>;
  return r.rowCount ?? 0;
}

/** Columnas de fila de fuente. Las fechas salen como texto ISO para no depender de la zona horaria. */
function columnasFuente(prefijo: string): string {
  const p = prefijo;
  return [
    `${p}archivo`,
    `${p}alumno_id`,
    `${p}seq`,
    `${p}codigo_titulo`,
    `${p}anio_ingreso`,
    `to_char(${p}fecha_egreso, 'YYYY-MM-DD') AS fecha_egreso`,
    `${p}forma_ingreso`,
    `${p}unidad_academica`,
    `${p}dependencia_ingreso`,
    `${p}dependencia_egreso`,
    `${p}tipo`,
    `to_char(${p}fecha, 'YYYY-MM-DD') AS fecha`,
    `${p}codigo_actividad`,
    `${p}anio_cursada`,
    `${p}dependencia_cursada`,
  ].join(', ');
}

const SQL_FUENTE = [
  `SELECT ${columnasFuente('')} FROM araucano_fuente_registro`,
  'WHERE institucion = $1 AND periodo_anio = $2 AND archivo = $3 ORDER BY alumno_id, seq',
].join(' ');

/** Archivo 0: solo alumnos con al menos una oferta informada en el archivo 1 del mismo periodo. */
const SQL_FUENTE_ALUMNOS = [
  `SELECT ${columnasFuente('f.')}`,
  'FROM araucano_fuente_registro f',
  'WHERE f.institucion = $1 AND f.periodo_anio = $2 AND f.archivo = 0',
  'AND EXISTS (SELECT 1 FROM araucano_fuente_registro o WHERE o.institucion = f.institucion',
  'AND o.periodo_anio = f.periodo_anio AND o.archivo = 1 AND o.alumno_id = f.alumno_id)',
  'ORDER BY f.alumno_id, f.seq',
].join(' ');

interface FilaFuente {
  archivo: number;
  alumno_id: string;
  seq: number;
  codigo_titulo: string | null;
  anio_ingreso: number | null;
  fecha_egreso: string | null;
  forma_ingreso: string | null;
  unidad_academica: string | null;
  dependencia_ingreso: string | null;
  dependencia_egreso: string | null;
  tipo: string | null;
  fecha: string | null;
  codigo_actividad: string | null;
  anio_cursada: number | null;
  dependencia_cursada: string | null;
}

function desdeFila(f: FilaFuente): FuenteRegistro {
  return {
    archivo: f.archivo,
    alumnoId: f.alumno_id,
    seq: f.seq,
    codigoTitulo: f.codigo_titulo,
    anioIngreso: f.anio_ingreso,
    fechaEgreso: f.fecha_egreso,
    formaIngreso: f.forma_ingreso,
    unidadAcademica: f.unidad_academica,
    dependenciaIngreso: f.dependencia_ingreso,
    dependenciaEgreso: f.dependencia_egreso,
    tipo: f.tipo,
    fecha: f.fecha,
    codigoActividad: f.codigo_actividad,
    anioCursada: f.anio_cursada,
    dependenciaCursada: f.dependencia_cursada,
  };
}

function validarPaginacion(page: number, limit: number): void {
  if (page < 0 || limit < 1 || limit > LIMITE_MAX) {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_PAGINA,
      `Paginación inválida: page=${page}, limit=${limit}`,
      `Usar page >= 0 y 1 <= limit <= ${LIMITE_MAX}.`);
  }
}

function validarClaveCatalogo(codigo: string): void {
  if (!CODIGO_CATALOGO.test(codigo)) {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_CODIGO,
      `Código de catálogo inválido: '${codigo}'`,
      "Usar de 1 a 16 letras o dígitos, sin espacios, guiones ni separadores '|'. "
      + 'El código real de SIU-Araucano está pendiente de confirmar (ver docs/swarm/araucano-requests.md).');
  }
}

function nombreCatalogo(valor: string | null, max: number): string {
  if (valor === null || valor.trim() === '') {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_NOMBRE,
      'Falta el nombre del catálogo',
      "Enviar un JSON con el campo 'nombre' no vacío.");
  }
  const limpio = valor.trim();
  if (limpio.length > max) {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_NOMBRE,
      `El nombre supera ${max} caracteres`,
      `Acortar el nombre a ${max} caracteres como máximo.`);
  }
  return limpio;
}

/** Resuelve la codificacion del cuerpo: ausente o vacia es UTF-8 (default del oraculo). */
function codificacionDe(valor: string | null): Codificacion {
  const limpio = valor === null || valor.trim() === '' ? 'UTF-8' : valor.trim();
  return validarCodificacion(limpio);
}

/** Lista de archivos: no vacia, sin repetidos, solo 0, 1, 2, 3 o 13. */
function archivosDe(lista: readonly unknown[] | null): number[] {
  if (lista === null || lista.length === 0) {
    throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_ARCHIVOS,
      'Falta la lista de archivos a exportar',
      "Enviar un JSON con 'archivos' con valores 0, 1, 2, 3 o 13, sin repetir.");
  }
  const out: number[] = [];
  for (const n of lista) {
    const numero = typeof n === 'number' ? n : -1;
    const def = buscarArchivo(numero);
    if (out.includes(def.numero)) {
      throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_ARCHIVOS,
        `El archivo ${def.numero} aparece más de una vez`,
        "Quitar los duplicados de 'archivos'.");
    }
    out.push(def.numero);
  }
  return out;
}

export class ServicioAraucano {
  constructor(
    private readonly pool: ConnectablePool,
    private readonly opciones: OpcionesServicio,
  ) {}

  private tx<T>(fn: (c: TxClient) => Promise<T>): Promise<T> {
    return withTransaction(this.pool, fn);
  }

  /** Codigo de acc_institucion de la sesion. 403 si la sesion no tiene tenant valido o inexistente. */
  async codigoInstitucion(sesion: SesionAraucano): Promise<string> {
    const id = institucionIdDe(sesion);
    return this.tx(async (c) => {
      const filas = await consulta<{ codigo: string }>(c, 'SELECT codigo FROM acc_institucion WHERE id = $1', [id]);
      const codigo = filas[0]?.codigo;
      if (codigo === undefined) {
        throw sinInstitucion();
      }
      return codigo;
    });
  }

  // ---- catalogos ----

  async instituciones(codigo: string, page: number, limit: number): Promise<PaginaAraucano<InstitucionAraucano>> {
    validarPaginacion(page, limit);
    return this.tx(async (c) => {
      const conteo = await consulta<{ n: string }>(c,
        'SELECT count(*) AS n FROM araucano_institucion WHERE institucion = $1', [codigo]);
      const items = await consulta<{ codigo: string; nombre: string; activa: boolean }>(c, [
        'SELECT codigo, nombre, activa FROM araucano_institucion WHERE institucion = $1',
        'ORDER BY codigo LIMIT $2 OFFSET $3',
      ].join(' '), [codigo, limit, page * limit]);
      return {
        items: items.map((f) => ({ codigo: f.codigo, nombre: f.nombre, activa: f.activa })),
        total: Number(conteo[0]?.n ?? 0),
        page,
        limit,
      };
    });
  }

  async guardarInstitucion(codigo: string, clave: string, cuerpo: CuerpoCatalogo): Promise<InstitucionAraucano> {
    validarClaveCatalogo(clave);
    const nombre = nombreCatalogo(cuerpo.nombre, NOMBRE_INSTITUCION_MAX);
    const activa = cuerpo.activo ?? true;
    await this.tx((c) => afectadas(c, [
      'INSERT INTO araucano_institucion (institucion, codigo, nombre, activa)',
      'VALUES ($1, $2, $3, $4)',
      'ON CONFLICT (institucion, codigo) DO UPDATE SET nombre = EXCLUDED.nombre, activa = EXCLUDED.activa,',
      'actualizado_en = now()',
    ].join(' '), [codigo, clave, nombre, activa]));
    return { codigo: clave, nombre, activa };
  }

  async titulos(codigo: string, page: number, limit: number): Promise<PaginaAraucano<TituloAraucano>> {
    validarPaginacion(page, limit);
    return this.tx(async (c) => {
      const conteo = await consulta<{ n: string }>(c,
        'SELECT count(*) AS n FROM araucano_titulo WHERE institucion = $1', [codigo]);
      const items = await consulta<{ codigo: string; nombre: string; activo: boolean }>(c, [
        'SELECT codigo, nombre, activo FROM araucano_titulo WHERE institucion = $1',
        'ORDER BY codigo LIMIT $2 OFFSET $3',
      ].join(' '), [codigo, limit, page * limit]);
      return {
        items: items.map((f) => ({ codigo: f.codigo, nombre: f.nombre, activo: f.activo })),
        total: Number(conteo[0]?.n ?? 0),
        page,
        limit,
      };
    });
  }

  async guardarTitulo(codigo: string, clave: string, cuerpo: CuerpoCatalogo): Promise<TituloAraucano> {
    validarClaveCatalogo(clave);
    const nombre = nombreCatalogo(cuerpo.nombre, NOMBRE_TITULO_MAX);
    const activo = cuerpo.activo ?? true;
    await this.tx((c) => afectadas(c, [
      'INSERT INTO araucano_titulo (institucion, codigo, nombre, activo)',
      'VALUES ($1, $2, $3, $4)',
      'ON CONFLICT (institucion, codigo) DO UPDATE SET nombre = EXCLUDED.nombre, activo = EXCLUDED.activo,',
      'actualizado_en = now()',
    ].join(' '), [codigo, clave, nombre, activo]));
    return { codigo: clave, nombre, activo };
  }

  // ---- exportacion ----

  async exportar(codigo: string, anio: number, cuerpo: CuerpoExportacion): Promise<ExportacionAraucano[]> {
    const periodo = validarPeriodo(anio);
    exigirLayoutAutorizado(this.opciones.layoutProvisionalPermitido);
    const archivos = archivosDe(cuerpo.archivos);
    const cs = codificacionDe(cuerpo.codificacion);
    return this.tx(async (c) => {
      const out: ExportacionAraucano[] = [];
      for (const numero of archivos) {
        out.push(await this.exportarArchivo(c, codigo, periodo, numero, cs));
      }
      return out;
    });
  }

  private async exportarArchivo(
    c: TxClient,
    codigo: string,
    periodo: VentanaPeriodo,
    numero: number,
    cs: Codificacion,
  ): Promise<ExportacionAraucano> {
    const layout = 'PROVISIONAL-V0';
    await afectadas(c, [
      'INSERT INTO araucano_exportacion (institucion, periodo_anio, archivo, layout_version, codificacion)',
      'VALUES ($1, $2, $3, $4, $5)',
      'ON CONFLICT ON CONSTRAINT araucano_export_unica DO NOTHING',
    ].join(' '), [codigo, periodo.anio, numero, layout, cs]);
    const fila = (await consulta<{ id: string; registros: number | null; sha256: string | null;
      contenido: Buffer | null }>(c, [
      'SELECT id, registros, sha256, contenido FROM araucano_exportacion',
      'WHERE institucion = $1 AND periodo_anio = $2 AND archivo = $3 AND layout_version = $4 AND codificacion = $5',
      'FOR UPDATE',
    ].join(' '), [codigo, periodo.anio, numero, layout, cs]))[0];
    if (fila === undefined) {
      throw new Error('fila de exportacion ausente tras INSERT ... ON CONFLICT');
    }
    const id = Number(fila.id);
    if (fila.contenido !== null) {
      return { id, periodoAnio: periodo.anio, archivo: numero, layoutVersion: layout, codificacion: cs,
        registros: fila.registros ?? 0, sha256: fila.sha256 ?? '' };
    }

    const filas = await this.leerFuente(c, codigo, periodo, numero);
    const instituciones = await this.codigosActivos(c, 'araucano_institucion', 'activa', codigo);
    const titulos = await this.codigosActivos(c, 'araucano_titulo', 'activo', codigo);
    const errores: DetalleError[] = validarFuente(periodo, numero, filas, instituciones, titulos);
    if (errores.length > 0) {
      throw errorValidacion(errores);
    }
    const erroresCodificacion: DetalleError[] = [];
    const bytes = codificarArchivo(numero, filas, cs, erroresCodificacion);
    if (erroresCodificacion.length > 0) {
      throw errorValidacion(erroresCodificacion);
    }
    const sha = sha256Hex(bytes);
    await afectadas(c, [
      'UPDATE araucano_exportacion SET contenido = $1, sha256 = $2, registros = $3, completado_en = now()',
      'WHERE id = $4',
    ].join(' '), [bytes, sha, filas.length, fila.id]);
    return { id, periodoAnio: periodo.anio, archivo: numero, layoutVersion: layout, codificacion: cs,
      registros: filas.length, sha256: sha };
  }

  private async leerFuente(c: TxClient, codigo: string, periodo: VentanaPeriodo,
    numero: number): Promise<FuenteRegistro[]> {
    // SQL_FUENTE_ALUMNOS fija archivo = 0 en el texto y solo usa $1 y $2: pasar $3 rompe el bind (08P01).
    const filas = numero === 0
      ? await consulta<FilaFuente>(c, SQL_FUENTE_ALUMNOS, [codigo, periodo.anio])
      : await consulta<FilaFuente>(c, SQL_FUENTE, [codigo, periodo.anio, numero]);
    return filas.map(desdeFila);
  }

  private async codigosActivos(c: TxClient, tabla: string, columnaActiva: string,
    codigo: string): Promise<Set<string>> {
    const filas = await consulta<{ codigo: string }>(c,
      `SELECT codigo FROM ${tabla} WHERE institucion = $1 AND ${columnaActiva}`, [codigo]);
    return new Set(filas.map((f) => f.codigo));
  }

  async consultarExportacion(codigo: string, id: number): Promise<ExportacionAraucano> {
    const filas = await this.tx((c) => consulta<{ id: string; periodo_anio: number; archivo: number;
      layout_version: string; codificacion: string; registros: number; sha256: string }>(c, [
      'SELECT id, periodo_anio, archivo, layout_version, codificacion, registros, sha256',
      'FROM araucano_exportacion WHERE id = $1 AND institucion = $2 AND contenido IS NOT NULL',
    ].join(' '), [id, codigo]));
    const f = filas[0];
    if (f === undefined) {
      throw noExiste(id);
    }
    return {
      id: Number(f.id),
      periodoAnio: f.periodo_anio,
      archivo: f.archivo,
      layoutVersion: f.layout_version,
      codificacion: f.codificacion,
      registros: f.registros,
      sha256: f.sha256,
    };
  }

  async contenido(codigo: string, id: number): Promise<{ bytes: Buffer; codificacion: string; nombre: string }> {
    const filas = await this.tx((c) => consulta<{ periodo_anio: number; archivo: number; codificacion: string;
      contenido: Buffer }>(c, [
      'SELECT periodo_anio, archivo, codificacion, contenido',
      'FROM araucano_exportacion WHERE id = $1 AND institucion = $2 AND contenido IS NOT NULL',
    ].join(' '), [id, codigo]));
    const f = filas[0];
    if (f === undefined) {
      throw noExiste(id);
    }
    return {
      bytes: f.contenido,
      codificacion: f.codificacion,
      nombre: `araucano-${f.periodo_anio}-archivo${f.archivo}.txt`,
    };
  }

  // ---- fuente sintetica ----

  async sembrar(codigo: string, anio: number): Promise<SinteticoResultado> {
    const periodo = validarPeriodo(anio);
    this.exigirSintetico();
    return this.tx(async (c) => {
      const catalogo = await this.sembrarCatalogo(c, codigo);
      const generados = generarFuente(periodo);
      let insertados = 0;
      for (const r of generados) {
        insertados += await this.insertarRegistro(c, codigo, periodo.anio, r);
      }
      const porArchivo = await consulta<{ archivo: number; n: string }>(c, [
        'SELECT archivo, count(*) AS n FROM araucano_fuente_registro',
        'WHERE institucion = $1 AND periodo_anio = $2 GROUP BY archivo ORDER BY archivo',
      ].join(' '), [codigo, periodo.anio]);
      const registrosPorArchivo: Record<string, number> = {};
      for (const f of porArchivo) {
        registrosPorArchivo[String(f.archivo)] = Number(f.n);
      }
      return {
        periodoAnio: periodo.anio,
        catalogoInsertado: catalogo,
        registrosInsertados: insertados,
        registrosExistentes: generados.length - insertados,
        registrosPorArchivo,
      };
    });
  }

  async borrar(codigo: string, anio: number, confirmar: string | undefined): Promise<BorradoAraucano> {
    const periodo = validarPeriodo(anio);
    this.exigirSintetico();
    const esperado = `BORRAR-SINTETICO-${periodo.anio}`;
    if (confirmar !== esperado) {
      throw new AraucanoError(400, CODIGOS_ERROR.SOLICITUD_CONFIRMACION,
        `Falta la confirmación explícita para borrar datos sintéticos del período ${periodo.anio}`,
        `Repetir la llamada con ?confirmar=${esperado}. Solo borra filas sintéticas de ese período.`);
    }
    return this.tx(async (c) => {
      const exportaciones = await afectadas(c,
        'DELETE FROM araucano_exportacion WHERE institucion = $1 AND periodo_anio = $2', [codigo, periodo.anio]);
      const registros = await afectadas(c, [
        'DELETE FROM araucano_fuente_registro',
        "WHERE institucion = $1 AND periodo_anio = $2 AND origen = 'SINTETICO'",
      ].join(' '), [codigo, periodo.anio]);
      return { periodoAnio: periodo.anio, registrosBorrados: registros, exportacionesBorradas: exportaciones };
    });
  }

  private exigirSintetico(): void {
    if (!this.opciones.sinteticoHabilitado) {
      throw new AraucanoError(403, CODIGOS_ERROR.SINTETICO_DESHABILITADO,
        'Datos sintéticos de A01 deshabilitados en esta instancia',
        'Activar araucano.sintetico.habilitado=true solo en entornos demo locales.');
    }
  }

  private async sembrarCatalogo(c: TxClient, codigo: string): Promise<number> {
    let filas = 0;
    for (const [i, clave] of INSTITUCIONES.entries()) {
      filas += await afectadas(c, [
        'INSERT INTO araucano_institucion (institucion, codigo, nombre, activa) VALUES ($1, $2, $3, true)',
        'ON CONFLICT (institucion, codigo) DO NOTHING',
      ].join(' '), [codigo, clave, `Unidad académica sintética ${i + 1}`]);
    }
    for (const [i, clave] of TITULOS.entries()) {
      filas += await afectadas(c, [
        'INSERT INTO araucano_titulo (institucion, codigo, nombre, activo) VALUES ($1, $2, $3, true)',
        'ON CONFLICT (institucion, codigo) DO NOTHING',
      ].join(' '), [codigo, clave, `Título sintético ${i + 1}`]);
    }
    return filas;
  }

  private insertarRegistro(c: TxClient, codigo: string, anio: number, r: FuenteRegistro): Promise<number> {
    return afectadas(c, [
      'INSERT INTO araucano_fuente_registro (institucion, periodo_anio, archivo, alumno_id, seq, codigo_titulo,',
      'anio_ingreso, fecha_egreso, forma_ingreso, unidad_academica, dependencia_ingreso, dependencia_egreso,',
      'tipo, fecha, codigo_actividad, anio_cursada, dependencia_cursada)',
      'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)',
      'ON CONFLICT ON CONSTRAINT araucano_fuente_unica DO NOTHING',
    ].join(' '), [
      codigo, anio, r.archivo, r.alumnoId, r.seq, r.codigoTitulo, r.anioIngreso, r.fechaEgreso,
      r.formaIngreso, r.unidadAcademica, r.dependenciaIngreso, r.dependenciaEgreso, r.tipo, r.fecha,
      r.codigoActividad, r.anioCursada, r.dependenciaCursada,
    ]);
  }
}

function noExiste(id: number): AraucanoError {
  return new AraucanoError(404, CODIGOS_ERROR.EXPORTACION_NO_ENCONTRADA,
    `No existe la exportación ${id} o todavía no está completa`,
    'Generarla con POST /api/demo/v1/araucano/periodos/{anio}/exportaciones.');
}
