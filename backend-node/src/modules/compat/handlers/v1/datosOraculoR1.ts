/**
 * Datos sinteticos portados del oraculo Java para el lote r1-1 de compat Guarani v1: docentes,
 * comisiones por docente (con su responsabilidad) y aspirantes de convocatoria.
 *
 * Fuentes (backend/src/main/java/ar/linsaftw/demo/adaptadores/): personas/DatosSinteticosPersonas.java
 * (PERSONAS con docente, COMISIONES), personas/ControladorGuaraniPersonas.java (docenteDe,
 * responsabilidadDe), convocatorias/DatosSinteticosConvocatorias.java (ASPIRANTES) y
 * convocatorias/ControladorConvocatoriasGuarani.java (aspiranteDe). Sintetico y deterministico.
 */
import { type Fila } from './datos.js';
import { registro } from './datosOraculoG12.js';

/** Docentes del oraculo: solo las personas con id de docente (DatosSinteticosPersonas.docentes()). */
export const DOCENTES_JAVA: readonly Fila[] = [
  { docente: 101, legajo: 'LEG-0001', pais_documento: 1, tipo_documento: 1, nro_documento: '30111222', apellido: 'Ferrer', nombres: 'Lucia', email: 'lferrer@example.test' },
  { docente: 102, legajo: 'LEG-0002', pais_documento: 1, tipo_documento: 1, nro_documento: '31222333', apellido: 'Rios', nombres: 'Martin', email: 'mrios@example.test' },
  { docente: 103, legajo: 'LEG-0003', pais_documento: 1, tipo_documento: 1, nro_documento: '28333444', apellido: 'Navarro', nombres: 'Carla', email: 'cnavarro@example.test' },
];

const CLAVES_RESPONSABILIDAD_JAVA = ['responsabilidad', 'comision'] as const;
const CLAVES_COMISION_DOCENTE_JAVA = ['comision', 'nombre', 'catedra', 'modalidades', 'instancias', 'turno', 'ubicacion', 'actividad', 'periodo_lectivo', 'horarios', 'docentes'] as const;

interface ComisionDocenteJava {
  readonly comision: number;
  readonly nombre: string;
  readonly catedra: string;
  readonly responsabilidad: string;
}

/** Comisiones por docente (DatosSinteticosPersonas.COMISIONES). Clave: id de docente. */
export const COMISIONES_DOCENTE_JAVA: Readonly<Record<number, readonly ComisionDocenteJava[]>> = {
  101: [{ comision: 1001, nombre: 'Analisis Matematico I - Comision A', catedra: 'Catedra 1', responsabilidad: 'TITULAR' }],
  102: [{ comision: 1002, nombre: 'Fisica I - Comision B', catedra: 'Catedra 2', responsabilidad: 'AUXILIAR' }],
  103: [{ comision: 1003, nombre: 'Programacion I - Comision C', catedra: 'Catedra 3', responsabilidad: 'TITULAR' }],
};

/** ControladorGuaraniPersonas.responsabilidadDe: comision con listas vacias y responsabilidad. */
export function responsabilidadDocenteJava(c: ComisionDocenteJava): Record<string, unknown> {
  const comision = registro(CLAVES_COMISION_DOCENTE_JAVA, {
    comision: c.comision,
    nombre: c.nombre,
    catedra: c.catedra,
    modalidades: [],
    instancias: [],
    horarios: [],
    docentes: [],
  });
  return registro(CLAVES_RESPONSABILIDAD_JAVA, { responsabilidad: c.responsabilidad, comision });
}

/** Aspirantes del oraculo por id de convocatoria (DatosSinteticosConvocatorias.ASPIRANTES). */
export const ASPIRANTES_JAVA: Readonly<Record<string, readonly Fila[]>> = {
  '1': [
    { pais_documento: 80, tipo_documento: 1, nro_documento: '39000001', apellido: 'Sintetica', nombres: 'Lucia', genero: 'F', identidad_genero: 1, identidad_genero_otro: null, fecha_nacimiento: '2008-05-14', nacionalidad: [{ valor: 'ARG', descripcion: 'Argentina (sintetica)' }], cuil: '20390000001', email: 'lucia.sintetica@example.test', datos_censales: [], datos_academicos: [], formulario: 1, hash: 'hash-sint-0001', fecha_respuesta: '2027-03-05 12:00:00' },
    { pais_documento: 80, tipo_documento: 1, nro_documento: '39000002', apellido: 'Ficticio', nombres: 'Tomas', genero: 'M', identidad_genero: 1, identidad_genero_otro: null, fecha_nacimiento: '2007-11-02', nacionalidad: [{ valor: 'ARG', descripcion: 'Argentina (sintetica)' }], cuil: '20390000002', email: 'tomas.ficticio@example.test', datos_censales: [], datos_academicos: [], formulario: 1, hash: 'hash-sint-0002', fecha_respuesta: '2027-03-05 12:00:00' },
  ],
  '2': [
    { pais_documento: 80, tipo_documento: 1, nro_documento: '39000003', apellido: 'Demo', nombres: 'Carla', genero: 'F', identidad_genero: 1, identidad_genero_otro: null, fecha_nacimiento: '2009-01-20', nacionalidad: [{ valor: 'ARG', descripcion: 'Argentina (sintetica)' }], cuil: '20390000003', email: 'carla.demo@example.test', datos_censales: [], datos_academicos: [], formulario: 2, hash: 'hash-sint-0003', fecha_respuesta: '2027-03-05 12:00:00' },
  ],
};
