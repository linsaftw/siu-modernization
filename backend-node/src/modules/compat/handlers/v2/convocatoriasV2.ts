import type { ContextoV2, RespuestaV2, SolicitudV2 } from './tipos.js';
import { noEncontrado, problemaV2 } from './compartido-v2.js';

/**
 * Convocatorias v2: definicion, aspirantes, PUT de definicion y POST de reapertura. Port de
 * ControladorConvocatoriasGuarani (forma v2) y DatosSinteticosConvocatorias (semilla 2027). El almacen es
 * de proceso, como el estatico de Java: un PUT se refleja en las lecturas siguientes.
 */

type Json = Record<string, unknown>;

interface Aspirante {
  readonly cuil: string;
  readonly nroDocumento: string;
  readonly tipoDocumento: number;
  readonly paisDocumento: number;
  readonly apellido: string;
  readonly nombres: string;
  readonly genero: string;
  readonly email: string;
  readonly fechaNacimiento: string;
  readonly formulario: number;
  readonly hash: string;
}

const CAMPOS_PUT: ReadonlySet<string> = new Set([
  'fecha_desde',
  'fecha_hasta',
  'fecha_evaluacion_ha_desde',
  'fecha_evaluacion_ha_hasta',
  'descripcion',
]);

const CAMPOS_DEFINICION_V2: readonly string[] = [
  'titulo',
  'descripcion',
  'fecha_desde',
  'fecha_hasta',
  'fecha_evaluacion_ha_desde',
  'activo',
  'kolla_id_habilitacion',
  'kolla_unidad_gestion',
  'edad_desde',
  'edad_hasta',
  'trabaja',
  'tiene_hijos',
  'alquila',
  'tiene_cobertura_de_salud',
  'vive_cursa_misma_localidad',
  'alcance',
  'modalidades',
  'ubicaciones',
  'datos_censales',
  'fecha_evaluacion_ha_hasta',
  'documentos',
];

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const CUIL = /^\d{11}$/;
const ENTERO = /^[+-]?\d+$/;

function definicionBase(titulo: string, descripcion: string, desde: string, hasta: string): Json {
  return {
    titulo,
    descripcion,
    fecha_desde: desde,
    fecha_hasta: hasta,
    fecha_evaluacion_ha_desde: '2027-04-01',
    fecha_evaluacion_ha_hasta: '2027-04-30',
    activo: 'S',
    kolla_id_habilitacion: 1001,
    kolla_unidad_gestion: 2001,
    edad_desde: 17,
    edad_hasta: 30,
    trabaja: 'N',
    tiene_hijos: 'N',
    alquila: 'S',
    tiene_cobertura_de_salud: 'N',
    vive_cursa_misma_localidad: 'S',
    alcance: [{ valor: 1, descripcion: 'Grado', entidades: [] }],
    modalidades: [{ valor: 1, descripcion: 'Presencial' }],
    ubicaciones: [{ ubicacion: 1, nombre: 'Sede Centro (sintetica)' }],
    datos_censales: [{ etiqueta: 'Cantidad de hijos' }],
    documentos: [
      { requisito: 501, nombre: 'Comprobante de Alquiler', obligatorio: 'N' },
      { requisito: 502, nombre: 'Recibo de Sueldo', obligatorio: 'S' },
    ],
  };
}

/** Almacen de proceso (equivalente al estatico de DatosSinteticosConvocatorias). */
const DEFINICIONES = new Map<number, Json>([
  [1, definicionBase('Becas de ayuda economica 2027 (sintetica)', 'Relevamiento socioeconomico sintetico', '2027-02-01', '2027-03-31')],
  [2, definicionBase('Ingreso 2027 (sintetica)', 'Relevamiento de ingreso sintetico', '2027-01-15', '2027-02-28')],
]);

const ASPIRANTES = new Map<number, readonly Aspirante[]>([
  [
    1,
    [
      {
        cuil: '20390000001',
        nroDocumento: '39000001',
        tipoDocumento: 1,
        paisDocumento: 80,
        apellido: 'Sintetica',
        nombres: 'Lucia',
        genero: 'F',
        email: 'lucia.sintetica@example.test',
        fechaNacimiento: '2008-05-14',
        formulario: 1,
        hash: 'hash-sint-0001',
      },
      {
        cuil: '20390000002',
        nroDocumento: '39000002',
        tipoDocumento: 1,
        paisDocumento: 80,
        apellido: 'Ficticio',
        nombres: 'Tomas',
        genero: 'M',
        email: 'tomas.ficticio@example.test',
        fechaNacimiento: '2007-11-02',
        formulario: 1,
        hash: 'hash-sint-0002',
      },
    ],
  ],
  [
    2,
    [
      {
        cuil: '20390000003',
        nroDocumento: '39000003',
        tipoDocumento: 1,
        paisDocumento: 80,
        apellido: 'Demo',
        nombres: 'Carla',
        genero: 'F',
        email: 'carla.demo@example.test',
        fechaNacimiento: '2009-01-20',
        formulario: 2,
        hash: 'hash-sint-0003',
      },
    ],
  ],
]);

/** Reaperturas registradas, clave `${idConvocatoria}:${cuil}`. */
const REAPERTURAS = new Map<string, Json>();

const claveReapertura = (id: number, cuil: string): string => `${id}:${cuil}`;

function parsearEntero(texto: string): number | undefined {
  const limpio = texto.trim();
  if (!ENTERO.test(limpio)) return undefined;
  const n = Number(limpio);
  return Number.isSafeInteger(n) && n >= -2147483648 && n <= 2147483647 ? n : undefined;
}

function parametroInvalido(req: SolicitudV2, detalle: string): RespuestaV2 {
  return { status: 400, body: problemaV2(400, 'COMPAT_PARAMETROS_INVALIDOS', detalle, req) };
}

function idConvocatoria(req: SolicitudV2): { id: number } | { error: RespuestaV2 } {
  const id = parsearEntero(req.params['id_convocatoria'] ?? '');
  if (id === undefined) return { error: parametroInvalido(req, 'id_convocatoria debe ser entero') };
  return { id };
}

function aspiranteDe(id: number, a: Aspirante): Json {
  const reapertura = REAPERTURAS.get(claveReapertura(id, a.cuil));
  return {
    pais_documento: a.paisDocumento,
    tipo_documento: a.tipoDocumento,
    nro_documento: a.nroDocumento,
    apellido: a.apellido,
    nombres: a.nombres,
    genero: a.genero,
    identidad_genero: 1,
    identidad_genero_otro: null,
    fecha_nacimiento: a.fechaNacimiento,
    nacionalidad: [{ valor: 'ARG', descripcion: 'Argentina (sintetica)' }],
    cuil: a.cuil,
    email: a.email,
    datos_censales: [],
    datos_academicos: [],
    formulario: a.formulario,
    hash: a.hash,
    fecha_respuesta: '2027-03-05 12:00:00',
    documentos: [{ requisito: 502, nombre: 'Recibo de Sueldo', extension: 'pdf', obligatorio: 'S', no_posee: 'N' }],
    reaperturas: reapertura === undefined ? [] : [reapertura],
  };
}

function aspirante(id: number, cuil: string): Aspirante | undefined {
  return (ASPIRANTES.get(id) ?? []).find((a) => a.cuil === cuil);
}

export async function definicionConvocatoriaV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const r = idConvocatoria(req);
  if ('error' in r) return r.error;
  const def = DEFINICIONES.get(r.id);
  if (def === undefined) return noEncontrado(req);
  const salida: Json = {};
  for (const clave of CAMPOS_DEFINICION_V2) salida[clave] = def[clave];
  return { status: 200, body: [salida] };
}

export async function aspirantesConvocatoriaV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const r = idConvocatoria(req);
  if ('error' in r) return r.error;
  if (!DEFINICIONES.has(r.id)) return noEncontrado(req);
  const cuil = req.query['cuil'];
  const conReaperturas = req.query['con_reaperturas'];
  if (cuil !== undefined && !CUIL.test(cuil)) return parametroInvalido(req, 'cuil debe tener 11 digitos');
  if (conReaperturas !== undefined && conReaperturas !== 'S' && conReaperturas !== 'N') {
    return parametroInvalido(req, 'con_reaperturas debe ser S o N');
  }
  const salida: Json[] = [];
  for (const a of ASPIRANTES.get(r.id) ?? []) {
    if (cuil !== undefined && a.cuil !== cuil) continue;
    const tiene = REAPERTURAS.has(claveReapertura(r.id, a.cuil));
    if (conReaperturas !== undefined && tiene !== (conReaperturas === 'S')) continue;
    salida.push(aspiranteDe(r.id, a));
  }
  return { status: 200, body: salida };
}

export async function modificarConvocatoriaV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const r = idConvocatoria(req);
  if ('error' in r) return r.error;
  const def = DEFINICIONES.get(r.id);
  if (def === undefined) return noEncontrado(req);
  const cuerpo = req.body;
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    return parametroInvalido(req, 'el cuerpo de la convocatoria es obligatorio');
  }
  const cambios: Json = {};
  for (const [clave, valor] of Object.entries(cuerpo as Json)) {
    if (!CAMPOS_PUT.has(clave)) continue;
    if (typeof valor !== 'string') return parametroInvalido(req, `${clave} debe ser texto`);
    if (clave.startsWith('fecha_') && !FECHA.test(valor)) {
      return parametroInvalido(req, `${clave} debe tener formato AAAA-MM-DD`);
    }
    cambios[clave] = valor;
  }
  Object.assign(def, cambios);
  return { status: 204 };
}

function enteroDeCuerpo(valor: unknown): number | undefined {
  if (typeof valor === 'number') return Number.isInteger(valor) && Math.abs(valor) <= 2147483647 ? valor : undefined;
  if (typeof valor === 'string') return parsearEntero(valor);
  return undefined;
}

export async function reaperturaConvocatoriaV2(_ctx: ContextoV2, req: SolicitudV2): Promise<RespuestaV2> {
  const cuerpo = req.body;
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    return parametroInvalido(req, 'el cuerpo de la reapertura es obligatorio');
  }
  const datos = cuerpo as Json;
  const id = enteroDeCuerpo(datos['id_convocatoria']);
  if (id === undefined) return parametroInvalido(req, 'id_convocatoria es obligatorio y debe ser entero');
  const cuil = datos['cuil'];
  if (typeof cuil !== 'string' || !CUIL.test(cuil)) {
    return parametroInvalido(req, 'cuil es obligatorio y debe tener 11 digitos');
  }
  if ('fecha_hasta' in datos && typeof datos['fecha_hasta'] !== 'string') {
    return parametroInvalido(req, 'fecha_hasta debe ser texto');
  }
  if ('observaciones' in datos && typeof datos['observaciones'] !== 'string') {
    return parametroInvalido(req, 'observaciones debe ser texto');
  }
  if (!DEFINICIONES.has(id) || aspirante(id, cuil) === undefined) {
    return {
      status: 404,
      body: problemaV2(404, 'COMPAT_NO_ENCONTRADO', 'No existe el id_convocatoria o el cuil en la demo sintetica.', req),
    };
  }
  const clave = claveReapertura(id, cuil);
  if (REAPERTURAS.has(clave)) {
    return {
      status: 422,
      body: problemaV2(422, 'COMPAT_REAPERTURA_DUPLICADA', 'Ya se llevo a cabo una reapertura para ese cuil y esa convocatoria.', req),
    };
  }
  REAPERTURAS.set(clave, { fecha_reapertura: '2027-03-10 09:00:00', datos_censales: [], documentos: [] });
  return { status: 201 };
}
