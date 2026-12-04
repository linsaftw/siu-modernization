/**
 * Adaptador sintetico determinista (port de FuenteSinteticaAdapter.java y de java.util.Random).
 *
 * Datos ficticios a partir de una semilla. Defectos controlados a proposito para ejercitar calidad,
 * cuarentena y deduplicacion:
 *   - i mod 13 = 12: duplicado exacto del ultimo registro del mismo tipo (DUPLICADO).
 *   - i mod 31 = 30: mismo key con un campo distinto (CONFLICTO_DEDUP).
 *   - i mod 17 = 16: falta el ultimo campo requerido (CAMPO_REQUERIDO_FALTANTE).
 * Documentos sinteticos (rango 90000000..90000499), no corresponden a personas reales.
 *
 * JavaRandom replica el LCG de java.util.Random para que la misma semilla produzca exactamente
 * la misma salida que el oraculo Java (verificable con tests/interop/sintetico.test.ts).
 */
import type { PuertoFuenteOrigen, RegistroOrigen, ConsultaOrigen } from './adaptadores.js';
import { DEFINICION_TIPO, TIPOS_POR_FUENTE, FUENTES, type FuenteOrigen, type TipoRegistro } from './dominio.js';

const MULTIPLICADOR = 0x5deece66dn;
const MASCARA_48 = (1n << 48n) - 1n;

/** Equivalente a java.util.Random (legacy): nextInt(bound) con el mismo rechazo y misma secuencia. */
export class JavaRandom {
  private semilla: bigint;

  constructor(semillaLarga: bigint) {
    this.semilla = (BigInt.asIntN(64, semillaLarga) ^ MULTIPLICADOR) & MASCARA_48;
  }

  private siguiente(bits: number): number {
    this.semilla = (this.semilla * MULTIPLICADOR + 0xbn) & MASCARA_48;
    return Number(BigInt.asIntN(32, this.semilla >> BigInt(48 - bits)));
  }

  /** Equivalente a Random.nextInt() sin argumento (next(32)). */
  nextInt32(): number {
    return this.siguiente(32);
  }

  nextInt(bound: number): number {
    if (!Number.isInteger(bound) || bound <= 0) {
      throw new RangeError('bound debe ser entero positivo');
    }
    const m = bound - 1;
    if ((bound & m) === 0) {
      const r = this.siguiente(31);
      return Number((BigInt(bound) * BigInt(r)) >> 31n);
    }
    let u = this.siguiente(31);
    let r = u % bound;
    // Rechazo: u - r + m desborda int32 (negativo en Java).
    while (((u - r + m) | 0) < 0) {
      u = this.siguiente(31);
      r = u % bound;
    }
    return r;
  }
}

const CARRERAS = ['CARR-SIST', 'CARR-ADMI', 'CARR-HIST'];
const TIPOS_ACTIVIDAD = ['PROMOCION', 'FINAL', 'REGULARIDAD'];
const RESULTADOS = ['APROBADO', 'DESAPROBADO', 'AUSENTE'];
const CONCEPTOS = ['DEDICACION', 'CARGO', 'ACTIVIDAD_NO_DOCENTE'];
const MOVIMIENTOS = ['MV-01', 'MV-02', 'MV-03'];

type Campos = Record<string, string>;

function ordenado(campos: Campos): Campos {
  const salida: Campos = {};
  for (const clave of Object.keys(campos).sort()) {
    salida[clave] = campos[clave] ?? '';
  }
  return salida;
}

function dos(n: number): string {
  return String(n).padStart(2, '0');
}

/** BigDecimal("x.yy").add(ONE).toPlainString() para valores con 2 decimales. */
function sumarUno(valor: string): string {
  const negativo = valor.startsWith('-');
  const sinSigno = negativo ? valor.slice(1) : valor;
  const [entera = '0', decimal = '00'] = sinSigno.split('.');
  const centavos = BigInt(entera) * 100n + BigInt(decimal.padEnd(2, '0'));
  const nuevo = (negativo ? -centavos : centavos) + 100n;
  const signo = nuevo < 0n ? '-' : '';
  const abs = nuevo < 0n ? -nuevo : nuevo;
  return `${signo}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}

function generar(tipo: TipoRegistro, i: number, periodo: number, r: JavaRandom): Campos {
  const m: Campos = {};
  const documento = String(90_000_000 + ((i * 7) % 500)).padStart(8, '0');
  switch (tipo) {
    case 'ALUMNO': {
      m.documento = documento;
      m.anio_ingreso = String(periodo - r.nextInt(6));
      m.calidad = r.nextInt(10) < 8 ? 'activo' : 'pasivo';
      break;
    }
    case 'OFERTA': {
      m.codigo_oferta = `OF-${String(i).padStart(4, '0')}`;
      m.carrera_codigo = CARRERAS[r.nextInt(CARRERAS.length)] ?? CARRERAS[0] ?? '';
      m.cupo = String(20 + r.nextInt(80));
      break;
    }
    case 'ACTIVIDAD': {
      m.documento = documento;
      m.codigo_oferta = `OF-${String(i % 40).padStart(4, '0')}`;
      m.tipo_actividad = TIPOS_ACTIVIDAD[r.nextInt(TIPOS_ACTIVIDAD.length)] ?? '';
      m.resultado = RESULTADOS[r.nextInt(RESULTADOS.length)] ?? '';
      m.fecha = `${periodo}-${dos(4 + r.nextInt(9))}-${dos(1 + r.nextInt(28))}`;
      m.nota = `${r.nextInt(10)}.${dos(r.nextInt(100))}`;
      break;
    }
    case 'CARGO': {
      m.legajo = `L${String(i % 300).padStart(5, '0')}`;
      m.periodo_mes = `${periodo}-${dos(1 + r.nextInt(12))}`;
      m.concepto = CONCEPTOS[r.nextInt(CONCEPTOS.length)] ?? '';
      m.horas = `${r.nextInt(41)}.${dos(r.nextInt(100))}`;
      break;
    }
    case 'MOVIMIENTO_FINANCIERO': {
      m.legajo = `L${String(i % 300).padStart(5, '0')}`;
      m.periodo_mes = `${periodo}-${dos(1 + r.nextInt(12))}`;
      m.codigo_movimiento = MOVIMIENTOS[r.nextInt(MOVIMIENTOS.length)] ?? '';
      m.monto = `${r.nextInt(5000)}.${dos(r.nextInt(100))}`;
      break;
    }
    case 'ENCUESTA_RESPUESTA': {
      m.id_encuesta = `ENC-${periodo}-01`;
      m.id_respuesta = `R${String(i).padStart(6, '0')}`;
      m.pregunta_codigo = `P${dos(1 + r.nextInt(5))}`;
      m.valor = String(1 + r.nextInt(5));
      break;
    }
  }
  return m;
}

/** Cambia un campo no clave por un valor igualmente valido, para producir un conflicto de deduplicacion. */
function alterarNoClave(tipo: TipoRegistro, campos: Campos): void {
  switch (tipo) {
    case 'ALUMNO':
      campos.anio_ingreso = String(Number(campos.anio_ingreso) - 1);
      break;
    case 'OFERTA':
      campos.cupo = String(Number(campos.cupo) + 1);
      break;
    case 'ACTIVIDAD':
      campos.resultado = campos.resultado === 'APROBADO' ? 'DESAPROBADO' : 'APROBADO';
      break;
    case 'CARGO':
      campos.horas = sumarUno(campos.horas ?? '0.00');
      break;
    case 'MOVIMIENTO_FINANCIERO':
      campos.monto = sumarUno(campos.monto ?? '0.00');
      break;
    case 'ENCUESTA_RESPUESTA':
      campos.valor = String((Number(campos.valor) % 5) + 1);
      break;
  }
}

export function leerSintetico(fuente: FuenteOrigen, consulta: ConsultaOrigen): RegistroOrigen[] {
  // Semilla Java: new Random(semilla * 31L + ordinal), aritmetica de 64 bits con desborde.
  const semilla = BigInt(consulta.semilla) * 31n + BigInt(FUENTES.indexOf(fuente));
  const r = new JavaRandom(semilla);
  const tipos = TIPOS_POR_FUENTE[fuente];
  const ultimo = new Map<TipoRegistro, Campos>();
  const salida: RegistroOrigen[] = [];

  for (let i = 0; i < consulta.cantidad; i++) {
    const tipo = tipos[i % tipos.length];
    if (tipo === undefined) throw new Error('fuente sin tipos');
    const completo = generar(tipo, i, consulta.periodo, r);
    const previo = ultimo.get(tipo);
    let campos: Campos;
    if (previo !== undefined && i % 13 === 12) {
      campos = { ...previo };
    } else if (previo !== undefined && i % 31 === 30) {
      campos = { ...previo };
      alterarNoClave(tipo, campos);
    } else if (i % 17 === 16) {
      campos = { ...completo };
      const requeridos = DEFINICION_TIPO[tipo].camposRequeridos;
      const ultimoCampo = requeridos[requeridos.length - 1];
      if (ultimoCampo !== undefined) delete campos[ultimoCampo];
    } else {
      campos = { ...completo };
    }
    ultimo.set(tipo, completo);
    salida.push({ fuente, tipo, linea: i + 1, campos: ordenado(campos) });
  }
  return salida;
}

export function crearAdaptadorSintetico(fuente: FuenteOrigen): PuertoFuenteOrigen {
  return {
    fuente: () => fuente,
    leer: (consulta) => leerSintetico(fuente, consulta),
  };
}
