/**
 * Render HTML de indicadores. Todo texto que viene de datos (nombres de indicador, etiquetas)
 * pasa por `escaparHtml`: ningun valor del cliente o de la base puede abrir etiquetas.
 */

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escaparHtml(valor: string): string {
  return valor.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

export interface IndicadorParaRender {
  readonly nombre: string;
  readonly valor?: number | null;
  readonly unidad?: string | null;
}

export function renderizarIndicador(indicador: IndicadorParaRender): string {
  const nombre = escaparHtml(indicador.nombre);
  const valor = indicador.valor === undefined || indicador.valor === null
    ? '<span class="suprimido">Dato suprimido</span>'
    : `<span class="valor">${escaparHtml(String(indicador.valor))}</span>`;
  const unidad = indicador.unidad ? ` <span class="unidad">${escaparHtml(indicador.unidad)}</span>` : '';
  return `<section class="indicador"><h2>${nombre}</h2><p>${valor}${unidad}</p></section>`;
}
