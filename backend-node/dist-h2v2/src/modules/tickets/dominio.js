/**
 * Dominio del pipeline de tickets sinteticos (port de TicketStatus, TicketSource, Decision, Stage
 * y las reglas de TicketPipelineService.java, AI01). Sin acceso a datos ni HTTP.
 *
 * El pipeline ejecuta exactamente una etapa por avance. Termina en PR_DRAFTED (borrador, no
 * enviado) y luego espera decision humana. Ninguna etapa hace push, merge, cierre de ticket
 * externo ni deploy.
 */
export const TICKET_STATUS = [
    'NEW', 'TRIAGED', 'REPRODUCED', 'RED', 'PATCHED', 'GREEN', 'PR_DRAFTED', 'APPROVED', 'REJECTED', 'FAILED',
];
export const TICKET_SOURCE = ['SYNTHETIC', 'PUBLIC'];
export const DECISION = ['APPROVE', 'REJECT'];
export const STAGE = ['TRIAGE', 'REPRODUCE', 'RED_TEST', 'PATCH', 'GREEN_TEST', 'PR_DRAFT'];
/** Modulos del alcance de la demo (docs/CONTRACTS.md). Igual que MODULES en Java. */
export const MODULOS_TICKETS = new Set([
    'preinscripcion', 'inscripcion', 'catalogo', 'notas', 'acceso', 'araucano',
    'interop', 'tablero', 'simulador', 'pagos', 'tickets',
]);
/** Estado terminal: no admite mas etapas ni decisiones. */
export function esTerminal(estado) {
    return estado === 'APPROVED' || estado === 'REJECTED' || estado === 'FAILED';
}
/** Etapas en orden fijo. Cada etapa solo corre desde su estado de origen (Stage.java). */
export const ETAPAS = [
    { stage: 'TRIAGE', desde: 'NEW', exito: 'TRIAGED' },
    { stage: 'REPRODUCE', desde: 'TRIAGED', exito: 'REPRODUCED' },
    { stage: 'RED_TEST', desde: 'REPRODUCED', exito: 'RED' },
    { stage: 'PATCH', desde: 'RED', exito: 'PATCHED' },
    { stage: 'GREEN_TEST', desde: 'PATCHED', exito: 'GREEN' },
    { stage: 'PR_DRAFT', desde: 'GREEN', exito: 'PR_DRAFTED' },
];
export function etapaSiguiente(estado) {
    return ETAPAS.find((e) => e.desde === estado);
}
/** Patron de severidad ALTA del titulo (SEVERE en Java, case-insensitive). */
const SEVERE = /sobreventa|crash|p[ée]rdida|pierde/i;
export function severidadDe(titulo) {
    return SEVERE.test(titulo) ? 'HIGH' : 'MEDIUM';
}
export function etapaFallida(evidence) {
    return { passed: false, evidence, severity: null, prDraft: null };
}
/** Borrador de PR (buildDraft en Java). Nunca se envia a remoto. */
export function construirBorrador(run, previas) {
    const rojo = evidenciaDe(previas, 'RED_TEST');
    const verde = evidenciaDe(previas, 'GREEN_TEST');
    return [
        `## Borrador: ${run.title}`,
        `- Ticket sintetico: ${run.ticketKey} (origen ${run.source})`,
        `- Modulo: ${run.module}`,
        `- Chequeo: ${run.checkId}`,
        `- Test rojo: ${rojo}`,
        `- Test verde: ${verde}`,
        '- Estado: BORRADOR. No enviado a remoto, no fusionado, sin despliegue.',
        '- Requiere aprobacion del mantenedor antes de cualquier accion.',
        '',
    ].join('\n');
}
function evidenciaDe(eventos, stage) {
    return eventos.find((e) => e.stage === stage)?.evidence ?? '-';
}
//# sourceMappingURL=dominio.js.map