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
] as const;
export type TicketStatus = (typeof TICKET_STATUS)[number];

export const TICKET_SOURCE = ['SYNTHETIC', 'PUBLIC'] as const;
export type TicketSource = (typeof TICKET_SOURCE)[number];

export const DECISION = ['APPROVE', 'REJECT'] as const;
export type Decision = (typeof DECISION)[number];

export const STAGE = ['TRIAGE', 'REPRODUCE', 'RED_TEST', 'PATCH', 'GREEN_TEST', 'PR_DRAFT'] as const;
export type Stage = (typeof STAGE)[number];

/** Modulos del alcance de la demo (docs/CONTRACTS.md). Igual que MODULES en Java. */
export const MODULOS_TICKETS: ReadonlySet<string> = new Set([
  'preinscripcion', 'inscripcion', 'catalogo', 'notas', 'acceso', 'araucano',
  'interop', 'tablero', 'simulador', 'pagos', 'tickets',
]);

/** Estado terminal: no admite mas etapas ni decisiones. */
export function esTerminal(estado: TicketStatus): boolean {
  return estado === 'APPROVED' || estado === 'REJECTED' || estado === 'FAILED';
}

interface DefinicionEtapa {
  readonly stage: Stage;
  readonly desde: TicketStatus;
  readonly exito: TicketStatus;
}

/** Etapas en orden fijo. Cada etapa solo corre desde su estado de origen (Stage.java). */
export const ETAPAS: readonly DefinicionEtapa[] = [
  { stage: 'TRIAGE', desde: 'NEW', exito: 'TRIAGED' },
  { stage: 'REPRODUCE', desde: 'TRIAGED', exito: 'REPRODUCED' },
  { stage: 'RED_TEST', desde: 'REPRODUCED', exito: 'RED' },
  { stage: 'PATCH', desde: 'RED', exito: 'PATCHED' },
  { stage: 'GREEN_TEST', desde: 'PATCHED', exito: 'GREEN' },
  { stage: 'PR_DRAFT', desde: 'GREEN', exito: 'PR_DRAFTED' },
];

export function etapaSiguiente(estado: TicketStatus): DefinicionEtapa | undefined {
  return ETAPAS.find((e) => e.desde === estado);
}

/** Patron de severidad ALTA del titulo (SEVERE en Java, case-insensitive). */
const SEVERE = /sobreventa|crash|p[ée]rdida|pierde/i;

export function severidadDe(titulo: string): 'HIGH' | 'MEDIUM' {
  return SEVERE.test(titulo) ? 'HIGH' : 'MEDIUM';
}

export interface RegistroTicket {
  readonly id: string;
  readonly ticketKey: string;
  readonly source: TicketSource;
  readonly module: string;
  readonly title: string;
  readonly checkId: string;
  readonly input: string;
  readonly expected: string;
  readonly severity: string | null;
  readonly status: TicketStatus;
  readonly prDraft: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface EventoEtapa {
  readonly stage: Stage;
  readonly passed: boolean;
  readonly evidence: string;
  readonly at: string;
}

export interface Aprobacion {
  readonly decision: Decision;
  readonly decidedBy: string;
  readonly note: string | null;
  readonly decidedAt: string;
}

export interface VistaRun {
  readonly run: RegistroTicket;
  readonly events: readonly EventoEtapa[];
  readonly approval: Aprobacion | null;
}

export interface ResultadoEtapa {
  readonly passed: boolean;
  readonly evidence: string;
  readonly severity: string | null;
  readonly prDraft: string | null;
}

export function etapaFallida(evidence: string): ResultadoEtapa {
  return { passed: false, evidence, severity: null, prDraft: null };
}

/** Borrador de PR (buildDraft en Java). Nunca se envia a remoto. */
export function construirBorrador(run: RegistroTicket, previas: readonly EventoEtapa[]): string {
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

function evidenciaDe(eventos: readonly EventoEtapa[], stage: Stage): string {
  return eventos.find((e) => e.stage === stage)?.evidence ?? '-';
}
