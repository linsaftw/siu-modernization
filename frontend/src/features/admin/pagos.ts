// Pagos sandbox (E01): conciliación entre operaciones de la pasarela de prueba y asientos contables.
// Montos en centavos enteros. Nunca hay tarjetas ni cobros reales.

import type { AsientoContableDto, OperacionPagoDto } from '../docente/api'

export type ResultadoConciliacion = {
  conciliadas: string[]
  soloEnPasarela: string[]
  soloEnContabilidad: string[]
  diferenciasMonto: Array<{ referencia: string; pasarelaCentavos: number; contableCentavos: number }>
  referenciasDuplicadas: string[]
}

export function conciliar(
  operaciones: ReadonlyArray<OperacionPagoDto>,
  asientos: ReadonlyArray<AsientoContableDto>,
): ResultadoConciliacion {
  const pasarela = new Map<string, number>()
  const duplicadas: string[] = []
  for (const op of operaciones) {
    if (op.estado !== 'confirmado') continue
    if (pasarela.has(op.referencia)) duplicadas.push(op.referencia)
    pasarela.set(op.referencia, op.montoCentavos)
  }

  const contable = new Map<string, number>()
  for (const a of asientos) {
    if (contable.has(a.referencia)) duplicadas.push(a.referencia)
    contable.set(a.referencia, (contable.get(a.referencia) ?? 0) + a.montoCentavos)
  }

  const conciliadas: string[] = []
  const diferenciasMonto: ResultadoConciliacion['diferenciasMonto'] = []
  const soloEnPasarela: string[] = []
  for (const [ref, monto] of pasarela) {
    const c = contable.get(ref)
    if (c === undefined) soloEnPasarela.push(ref)
    else if (c !== monto) diferenciasMonto.push({ referencia: ref, pasarelaCentavos: monto, contableCentavos: c })
    else conciliadas.push(ref)
  }
  const soloEnContabilidad = [...contable.keys()].filter((ref) => !pasarela.has(ref))

  return {
    conciliadas,
    soloEnPasarela,
    soloEnContabilidad,
    diferenciasMonto,
    referenciasDuplicadas: [...new Set(duplicadas)],
  }
}

export function formatearMonto(centavos: number, moneda: string): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(centavos / 100)
}
