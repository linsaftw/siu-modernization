// Simulador de oferta (W03). Separa horas contratadas, actividad reportada y cobertura.
// No emite decisiones laborales: sólo muestra brechas e incertidumbre del escenario.

export type ComisionSimulada = {
  id: string
  materia: string
  horasSemana: number
  cupo: number
  alumnosMinimo: number
  alumnosMaximo: number
}

export type Escenario = {
  comisiones: ReadonlyArray<ComisionSimulada>
  horasNoDocentes: number
  horasContratadas: number
  horasActividadReportada: number
}

export type ResultadoSimulacion = {
  horasFrenteAlumnos: number
  horasRequeridas: number
  horasContratadas: number
  horasActividadReportada: number
  coberturaContratadaPct: string
  coberturaReportadaPct: string
  horasPorAlumno: { minimo: string; maximo: string }
  advertencias: string[]
}

function validarEscenario(e: Escenario): void {
  const numeros = [e.horasNoDocentes, e.horasContratadas, e.horasActividadReportada]
  for (const c of e.comisiones) numeros.push(c.horasSemana, c.cupo, c.alumnosMinimo, c.alumnosMaximo)
  if (numeros.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new RangeError('Todos los valores del escenario deben ser números no negativos.')
  }
  for (const c of e.comisiones) {
    if (c.alumnosMinimo > c.alumnosMaximo) {
      throw new RangeError(`En ${c.materia} el mínimo de alumnos supera al máximo.`)
    }
    if (c.alumnosMaximo > c.cupo) {
      throw new RangeError(`En ${c.materia} la estimación supera el cupo.`)
    }
  }
}

function porcentaje(numerador: number, denominador: number): string {
  if (denominador === 0) return 'sin horas requeridas'
  return `${Math.round((numerador * 1000) / denominador) / 10}`.replace('.', ',') + ' %'
}

export function simular(e: Escenario): ResultadoSimulacion {
  validarEscenario(e)
  const horasFrenteAlumnos = e.comisiones.reduce((acc, c) => acc + c.horasSemana, 0)
  const horasRequeridas = horasFrenteAlumnos + e.horasNoDocentes

  const advertencias: string[] = []
  if (horasRequeridas > e.horasContratadas) {
    advertencias.push('Las horas contratadas no cubren las horas requeridas del escenario.')
  }
  if (e.horasActividadReportada > e.horasContratadas) {
    advertencias.push('La actividad reportada supera las horas contratadas: revisar el registro.')
  }

  // Horas por alumno: rango de incertidumbre según la estimación mínima y máxima de matrícula.
  const porAlumno: number[] = []
  for (const c of e.comisiones) {
    if (c.alumnosMaximo > 0) porAlumno.push(c.horasSemana / c.alumnosMaximo)
    if (c.alumnosMinimo > 0) porAlumno.push(c.horasSemana / c.alumnosMinimo)
  }
  const porAlumnoMin = porAlumno.length ? Math.min(...porAlumno) : 0
  const porAlumnoMax = porAlumno.length ? Math.max(...porAlumno) : 0

  return {
    horasFrenteAlumnos,
    horasRequeridas,
    horasContratadas: e.horasContratadas,
    horasActividadReportada: e.horasActividadReportada,
    coberturaContratadaPct: porcentaje(e.horasContratadas, horasRequeridas),
    coberturaReportadaPct: porcentaje(e.horasActividadReportada, horasRequeridas),
    horasPorAlumno: {
      minimo: porAlumnoMin.toFixed(2).replace('.', ','),
      maximo: porAlumnoMax.toFixed(2).replace('.', ','),
    },
    advertencias,
  }
}
