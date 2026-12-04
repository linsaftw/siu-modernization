/**
 * Datos SINTETICOS y deterministicos para las operaciones Guarani v1 de lectura.
 * Todos los nombres, documentos y correos son ficticios (dominio example.invalid). Ninguna fila
 * proviene de datos reales ni de la base de un consumidor. Forma de cada campo: docs/inventory/specs/guarani_v1.json.
 */

export type Fila = Readonly<Record<string, unknown>>;

export const PERSONAS: readonly Fila[] = [
  { persona: 1001, usuario: 'demo.ana', apellido: 'SINTETICO', nombres: 'Ana Demo', genero: 'F', fecha_nacimiento: '2001-03-14', nacionalidad: 'ARGENTINA', legajo: 'L1001', pais_documento: 1, tipo_documento: 1, numero_documento: '30000001', documento: 'DNI 30000001', mail: 'ana.demo@example.invalid', telefono_celular: '+54 11 0000-0001' },
  { persona: 1002, usuario: 'demo.bruno', apellido: 'SINTETICO', nombres: 'Bruno Demo', genero: 'M', fecha_nacimiento: '1999-11-02', nacionalidad: 'ARGENTINA', legajo: 'L1002', pais_documento: 1, tipo_documento: 1, numero_documento: '30000002', documento: 'DNI 30000002', mail: 'bruno.demo@example.invalid', telefono_celular: '+54 11 0000-0002' },
  { persona: 1003, usuario: 'demo.carla', apellido: 'SINTETICO', nombres: 'Carla Demo', genero: 'F', fecha_nacimiento: '2003-07-21', nacionalidad: 'PARAGUAYA', legajo: 'L1003', pais_documento: 2, tipo_documento: 1, numero_documento: '30000003', documento: 'DNI 30000003', mail: 'carla.demo@example.invalid', telefono_celular: '+54 11 0000-0003' },
  { persona: 2001, usuario: 'docente.carlos', apellido: 'DOCENTE', nombres: 'Carlos Demo', genero: 'M', fecha_nacimiento: '1978-05-09', nacionalidad: 'ARGENTINA', legajo: 'D2001', pais_documento: 1, tipo_documento: 1, numero_documento: '25000001', documento: 'DNI 25000001', mail: 'carlos.demo@example.invalid', telefono_celular: '+54 11 0000-2001' },
];

export const DOCENTES: readonly Fila[] = [
  { docente: 2001, legajo: 'D2001', pais_documento: 1, tipo_documento: 1, nro_documento: '25000001', apellido: 'DOCENTE', nombres: 'Carlos Demo', email: 'carlos.demo@example.invalid' },
];

export const ALUMNOS: readonly Fila[] = [
  { persona: 1001, email: 'ana.demo@example.invalid', telefono: '+54 11 0000-0001', tipo_documento: 1, numero_documento: '30000001' },
  { persona: 1002, email: 'bruno.demo@example.invalid', telefono: '+54 11 0000-0002', tipo_documento: 1, numero_documento: '30000002' },
  { persona: 1003, email: 'carla.demo@example.invalid', telefono: '+54 11 0000-0003', tipo_documento: 1, numero_documento: '30000003' },
];

export const COMISIONES: readonly Fila[] = [
  {
    comision: 3001,
    nombre: 'Matematica I - Manana (sintetica)',
    catedra: 'Matematica',
    modalidades: [{ valor: 1, descripcion: 'Presencial' }],
    instancias: [{ periodo_lectivo: 2027, nombre: '2027 1C' }],
    turno: { turno: 1, nombre: 'Manana' },
    ubicacion: { ubicacion: 1, nombre: 'Sede Demo' },
    actividad: { codigo: 'MAT101', nombre: 'Matematica I' },
    periodo_lectivo: { periodo_lectivo: 2027, nombre: '2027 1C' },
    horarios: [{ dia: 'LUNES', inicio: '08:00', fin: '10:00', tipo: 'TEORIA', aula: 'A-1' }],
    docentes: [{ responsabilidad: 'TITULAR', docente: 2001, legajo: 'D2001', documento: '25000001', apellido: 'DOCENTE', nombres: 'Carlos Demo' }],
    cupo_maximo: 30,
    cupo_minimo: 5,
    estado: 'ACTIVA',
  },
  {
    comision: 3002,
    nombre: 'Matematica I - Tarde (sintetica)',
    catedra: 'Matematica',
    modalidades: [{ valor: 1, descripcion: 'Presencial' }],
    instancias: [{ periodo_lectivo: 2027, nombre: '2027 1C' }],
    turno: { turno: 2, nombre: 'Tarde' },
    ubicacion: { ubicacion: 1, nombre: 'Sede Demo' },
    actividad: { codigo: 'MAT101', nombre: 'Matematica I' },
    periodo_lectivo: { periodo_lectivo: 2027, nombre: '2027 1C' },
    horarios: [{ dia: 'MARTES', inicio: '14:00', fin: '16:00', tipo: 'TEORIA', aula: 'B-2' }],
    docentes: [{ responsabilidad: 'AUXILIAR', docente: 2001, legajo: 'D2001', documento: '25000001', apellido: 'DOCENTE', nombres: 'Carlos Demo' }],
    cupo_maximo: 25,
    cupo_minimo: 5,
    estado: 'ACTIVA',
  },
];

export const OFERTA_CURSOS: readonly Fila[] = COMISIONES.map((c) => ({
  propuesta: 1,
  propuesta_nombre: 'Licenciatura Sintetica en Sistemas',
  actividad: 101,
  actividad_nombre: 'Matematica I',
  comision: c['comision'],
  comision_nombre: c['nombre'],
  ubicacion_nombre: 'Sede Demo',
  periodo_lectivo_nombre: '2027 1C',
  es_inscripcion_cerrada: 'N',
  cupo_minimo: c['cupo_minimo'],
  cupo_maximo: c['cupo_maximo'],
  estado: 'ACTIVA',
  es_cobrable: 'N',
  costos: [],
  docentes: c['docentes'],
  horarios: c['horarios'],
}));

export const INSCRIPCIONES: readonly Fila[] = [
  { inscripcion: 5001, nro_transaccion: 9001, apellido: 'SINTETICO', nombres: 'Ana Demo', genero: 'F', nro_documento: '30000001', tipo_documento: 1, pais_documento: 1, email: 'ana.demo@example.invalid', telefono: '+54 11 0000-0001', fecha_inscripcion: '2027-02-10', estado: 'CONFIRMADA', propuesta: 1, id_actividad: 101, id_comision: 3001, sq_token: 'SYN-TOKEN-0001' },
  { inscripcion: 5002, nro_transaccion: 9002, apellido: 'SINTETICO', nombres: 'Bruno Demo', genero: 'M', nro_documento: '30000002', tipo_documento: 1, pais_documento: 1, email: 'bruno.demo@example.invalid', telefono: '+54 11 0000-0002', fecha_inscripcion: '2027-02-11', estado: 'EN_ESPERA', propuesta: 1, id_actividad: 101, id_comision: 3002, sq_token: 'SYN-TOKEN-0002' },
];

export const INSCRIPCIONES_MESAS: readonly Fila[] = [
  { inscripcion: 6001, nro_transaccion: 9101, apellido: 'SINTETICO', nombres: 'Ana Demo', genero: 'F', nro_documento: '30000001', tipo_documento: 1, pais_documento: 1, email: 'ana.demo@example.invalid', telefono: '+54 11 0000-0001', fecha_inscripcion: '2027-03-01', estado: 'INSCRIPTO', llamado_mesa: 7001 },
];

export const PREINSCRIPTOS: readonly Fila[] = [
  { usuario: 'demo.ana', id_preinscripcion: 'PRE-0001', tipo_documento: 1, numero_documento: '30000001', pais: 1 },
  { usuario: 'demo.carla', id_preinscripcion: 'PRE-0002', tipo_documento: 1, numero_documento: '30000003', pais: 2 },
];

// Semilla del oraculo Java (ControladorInscripcionesGuarani.CONVOCATORIAS): 101..104, listado v1.
export const CONVOCATORIAS: readonly Fila[] = [1, 2, 3, 4].map((i) => ({ convocatoria: 100 + i, titulo: `Convocatoria sintetica ${i}` }));

export const DEFINICIONES_CONVOCATORIA: Readonly<Record<string, Fila>> = {
  // Semilla del oraculo Java (DatosSinteticosConvocatorias.DEFINICIONES), respuesta v1 de definicion.
  '1': {
    fecha_evaluacion_ha_desde: '2027-04-01', kolla_id_habilitacion: 1001, edad_hasta: 30,
    titulo: 'Becas de ayuda economica 2027 (sintetica)', trabaja: 'N', activo: 'S',
    descripcion: 'Relevamiento socioeconomico sintetico', edad_desde: 17, tiene_hijos: 'N',
    tiene_cobertura_de_salud: 'N', fecha_hasta: '2027-03-31', alquila: 'S', vive_cursa_misma_localidad: 'S',
    datos_censales: [{ etiqueta: 'Cantidad de hijos' }], modalidades: [{ valor: 1, descripcion: 'Presencial' }],
    alcance: [{ valor: 1, descripcion: 'Grado', entidades: [] }], fecha_desde: '2027-02-01',
    kolla_unidad_gestion: 2001, ubicaciones: [{ ubicacion: 1, nombre: 'Sede Centro (sintetica)' }],
    fecha_evaluacion_ha: '2027-04-01',
  },
  '2': {
    fecha_evaluacion_ha_desde: '2027-04-01', kolla_id_habilitacion: 1001, edad_hasta: 30,
    titulo: 'Ingreso 2027 (sintetica)', trabaja: 'N', activo: 'S',
    descripcion: 'Relevamiento de ingreso sintetico', edad_desde: 17, tiene_hijos: 'N',
    tiene_cobertura_de_salud: 'N', fecha_hasta: '2027-02-28', alquila: 'S', vive_cursa_misma_localidad: 'S',
    datos_censales: [{ etiqueta: 'Cantidad de hijos' }], modalidades: [{ valor: 1, descripcion: 'Presencial' }],
    alcance: [{ valor: 1, descripcion: 'Grado', entidades: [] }], fecha_desde: '2027-01-15',
    kolla_unidad_gestion: 2001, ubicaciones: [{ ubicacion: 1, nombre: 'Sede Centro (sintetica)' }],
    fecha_evaluacion_ha: '2027-04-01',
  },
  '4001': {
    titulo: 'Convocatoria sintetica 2027',
    descripcion: 'Definicion sintetica de demo',
    fecha_desde: '2027-02-01',
    fecha_hasta: '2027-02-28',
    fecha_evaluacion_ha_desde: '2027-03-01',
    fecha_evaluacion_ha: '2027-03-15',
    activo: 'S',
    edad_desde: 17,
    edad_hasta: 80,
    trabaja: 'N',
    tiene_hijos: 'N',
    alquila: 'N',
    tiene_cobertura_de_salud: 'S',
    vive_cursa_misma_localidad: 'S',
    alcance: [{ valor: 1, descripcion: 'Institucional', entidades: [] }],
    modalidades: [{ valor: 1, descripcion: 'Presencial' }],
    ubicaciones: [{ ubicacion: 1, nombre: 'Sede Demo' }],
    datos_censales: [],
  },
};

export const ASPIRANTES: Readonly<Record<string, readonly Fila[]>> = {
  '4001': [
    { pais_documento: 1, tipo_documento: 1, nro_documento: '30000003', apellido: 'SINTETICO', nombres: 'Carla Demo', genero: 'F', fecha_nacimiento: '2003-07-21', email: 'carla.demo@example.invalid', fecha_respuesta: '2027-02-20', hash: 'SYN-HASH-0003', formulario: 1, nacionalidad: [], datos_censales: [], datos_academicos: [] },
  ],
};

export const AGENDA_PERSONA: Readonly<Record<string, readonly Fila[]>> = {
  '1001': [
    { tipo_actividad: 'CURSADA', tipo_persona: 'ALUMNO', legajo: 'L1001', actividad: 'Matematica I', horario: '08:00-10:00', ubicacion: 'Sede Demo A-1', modalidad: 'PRESENCIAL', fecha: '2027-03-02' },
  ],
  '2001': [
    { tipo_actividad: 'CURSADA', tipo_persona: 'DOCENTE', legajo: 'D2001', actividad: 'Matematica I', horario: '08:00-10:00', ubicacion: 'Sede Demo A-1', modalidad: 'PRESENCIAL', fecha: '2027-03-02' },
  ],
};

export const AGENDA_PREINSCRIPTO: Readonly<Record<string, readonly Fila[]>> = {
  'PRE-0001': [
    { tipo_actividad: 'ENTREVISTA', tipo_persona: 'ASPIRANTE', legajo: '', actividad: 'Orientacion sintetica', horario: '09:00-09:30', ubicacion: 'Virtual', modalidad: 'VIRTUAL', fecha: '2027-02-05' },
  ],
};

export const DATOS_ANALITICO: Readonly<Record<string, readonly Fila[]>> = {
  '1001': [
    { propuesta: 1, descripcion: 'Licenciatura Sintetica en Sistemas', promedio_con_aplazos: 7.5, promedio_sin_aplazos: 8, cantidad_actividades_aprobadas: 4 },
  ],
};

export const DATOS_PERSONALES: Readonly<Record<string, readonly Fila[]>> = {
  '1001': [
    { campo: 'apellido', etiqueta: 'Apellido', valor: 'SINTETICO' },
    { campo: 'nombres', etiqueta: 'Nombres', valor: 'Ana Demo' },
    { campo: 'mail', etiqueta: 'Correo', valor: 'ana.demo@example.invalid' },
  ],
};

export const MESAS_DOCENTE: Readonly<Record<string, readonly Fila[]>> = {
  '2001': [
    { mesa_examen: 4101, nombre: 'Mesa sintetica MAT101 marzo', catedra: 'Matematica', nombre_modalidades: 'Presencial', nombre_instancias: 'Llamado 1', ubicacion: [], actividad: [{ codigo: 'MAT101', nombre: 'Matematica I' }] },
  ],
};

export const PROPUESTAS: readonly Fila[] = [
  { propuesta: 1001, codigo: 'PF-SIN-01', nombre: 'Tecnicatura sintetica en Datos', nombre_abreviado: 'TecDatos', tipo: { tipo: 1, descripcion: 'Pregrado sintetico' }, responsables_academicas: [{ responsable_academica: 1, codigo: 'RA-SIN-1', nombre: 'Responsable sintetica 1' }] },
  { propuesta: 1002, codigo: 'PF-SIN-02', nombre: 'Curso sintetico de Redes', nombre_abreviado: 'Redes', tipo: { tipo: 2, descripcion: 'Curso sintetico' }, responsables_academicas: [] },
];

export const PLANES_VERSIONES: readonly Fila[] = [
  { plan_version: 7001, codigo: 'PV-1', nombre: 'Plan sintetico 2027 v1', estado: 'VIGENTE', fecha_entrada_vigencia: '2027-01-01', propuesta: { propuesta: 1, codigo: 'PROP-DEMO-1', nombre: 'Licenciatura Sintetica en Sistemas', tipo: 'Grado' }, plan: { plan: 8001, codigo: 'PL-1', nombre: 'Plan 1 sintetico', estado: 'VIGENTE' } },
];

export const ACTIVIDADES_PLAN: Readonly<Record<string, readonly Fila[]>> = {
  '7001': [
    { codigo: 'MAT101', nombre: 'Matematica I', optativa: false },
    { codigo: 'PRG101', nombre: 'Programacion I', optativa: false },
  ],
};
