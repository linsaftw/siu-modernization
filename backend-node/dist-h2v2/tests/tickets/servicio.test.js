import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/platform/http/errors.js';
import { ServicioTickets } from '../../src/modules/tickets/servicio.js';
import { UnidadTrabajoMemoria } from './memoria.js';
const REDONDEO = 'notas.redondeo.media-hacia-arriba';
const CUPOS = 'cupos.ultimo-cupo';
function servicioNuevo() {
    const uow = new UnidadTrabajoMemoria();
    let n = 0;
    const servicio = new ServicioTickets(uow, {
        nuevoId: () => {
            n += 1;
            return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
        },
    });
    return { servicio, uow };
}
function redondeo(clave) {
    return {
        ticketKey: clave,
        source: 'SYNTHETIC',
        module: 'notas',
        title: 'Nota 6,45 se redondea a 6,4 en vez de 6,5',
        checkId: REDONDEO,
        input: '6.45',
        expected: '6.5',
    };
}
function cupos(clave) {
    return {
        ticketKey: clave,
        source: 'SYNTHETIC',
        module: 'inscripcion',
        title: 'Ultimo cupo con sobreventa',
        checkId: CUPOS,
        input: '1;3',
        expected: '1',
    };
}
async function correrTodo(servicio, id) {
    return servicio.ejecutarHastaRevision(id);
}
async function codigoDe(promesa) {
    try {
        await promesa;
    }
    catch (error) {
        return error instanceof AppError ? error.statusCode : -1;
    }
    return undefined;
}
describe('pipeline AI01 (servicio)', () => {
    it('recorre las seis etapas y llega a PR_DRAFTED con evidencia roja y verde', async () => {
        const { servicio } = servicioNuevo();
        const creado = await servicio.crear(redondeo('syn-notas-001'));
        expect(creado.created).toBe(true);
        const vista = await correrTodo(servicio, creado.view.run.id);
        expect(vista.run.status).toBe('PR_DRAFTED');
        expect(vista.events.map((e) => e.stage)).toEqual([
            'TRIAGE', 'REPRODUCE', 'RED_TEST', 'PATCH', 'GREEN_TEST', 'PR_DRAFT',
        ]);
        expect(vista.events.every((e) => e.passed)).toBe(true);
        expect(vista.run.severity).toBe('MEDIUM');
        expect(vista.events[2]?.evidence).toContain('actual=6.4');
        expect(vista.events[2]?.evidence).toContain('result=RED');
        expect(vista.events[4]?.evidence).toContain('actual=6.5');
        expect(vista.events[4]?.evidence).toContain('result=GREEN');
        expect(vista.run.prDraft).toContain('BORRADOR');
        expect(vista.run.prDraft).toContain('sin despliegue');
        expect(vista.approval).toBeNull();
    });
    it('la evidencia de triage declara que no hubo acciones externas', async () => {
        const { servicio } = servicioNuevo();
        const creado = await servicio.crear(redondeo('syn-triage-1'));
        const vista = await servicio.avanzar(creado.view.run.id);
        expect(vista.run.status).toBe('TRIAGED');
        expect(vista.events[0]?.evidence).toContain('external_actions=none');
        expect(vista.events[0]?.evidence).toContain(`check=${REDONDEO}`);
    });
    it('crear es idempotente para la misma clave y rechaza otro contenido con 409', async () => {
        const { servicio } = servicioNuevo();
        const primero = await servicio.crear(redondeo('syn-idem-01'));
        const segundo = await servicio.crear(redondeo('syn-idem-01'));
        expect(segundo.created).toBe(false);
        expect(segundo.view.run.id).toBe(primero.view.run.id);
        const cambiado = { ...redondeo('syn-idem-01'), title: 'otro titulo' };
        expect(await codigoDe(servicio.crear(cambiado))).toBe(409);
    });
    it('rechaza modulo fuera de alcance y chequeo desconocido antes de crear nada', async () => {
        const { servicio, uow } = servicioNuevo();
        expect(await codigoDe(servicio.crear({ ...redondeo('syn-bad-mod'), module: 'fuera' }))).toBe(422);
        expect(await codigoDe(servicio.crear({ ...redondeo('syn-bad-check'), checkId: 'no.existe' }))).toBe(422);
        expect(uow.estado.runs).toHaveLength(0);
    });
    it('un sintoma que no se reproduce falla en REPRODUCE y corta el run', async () => {
        const { servicio } = servicioNuevo();
        const creado = await servicio.crear({ ...redondeo('syn-noreproduce'), expected: '6.4' });
        const vista = await correrTodo(servicio, creado.view.run.id);
        expect(vista.run.status).toBe('FAILED');
        expect(vista.events).toHaveLength(2);
        expect(vista.events[1]?.stage).toBe('REPRODUCE');
        expect(vista.events[1]?.passed).toBe(false);
        expect(vista.run.prDraft).toBeNull();
    });
    it('expectedStatus distinto del estado real responde 409 y no ejecuta etapa', async () => {
        const { servicio } = servicioNuevo();
        const creado = await servicio.crear(cupos('syn-expected-1'));
        const id = creado.view.run.id;
        expect(await codigoDe(servicio.avanzar(id, 'TRIAGED'))).toBe(409);
        expect((await servicio.ver(id)).events).toHaveLength(0);
    });
    it('avances concurrentes con expectedStatus NEW ejecutan la triage una sola vez', async () => {
        const { servicio } = servicioNuevo();
        const id = (await servicio.crear(cupos('syn-concurrent-1'))).view.run.id;
        const llamadas = [1, 2, 3, 4].map(() => servicio.avanzar(id, 'NEW').then(() => 'ok', () => 'conflict'));
        const resultados = await Promise.all(llamadas);
        expect(resultados.filter((r) => r === 'ok')).toHaveLength(1);
        const vista = await servicio.ver(id);
        expect(vista.run.status).toBe('TRIAGED');
        expect(vista.events).toHaveLength(1);
    });
    it('la decision solo se acepta en PR_DRAFTED y APPROVED es terminal', async () => {
        const { servicio } = servicioNuevo();
        const id = (await servicio.crear(cupos('syn-decision-1'))).view.run.id;
        expect(await codigoDe(servicio.decidir(id, 'APPROVE', 'mantenedor', null))).toBe(409);
        const borrador = await correrTodo(servicio, id);
        expect(borrador.run.status).toBe('PR_DRAFTED');
        expect(borrador.run.severity).toBe('HIGH');
        const aprobado = await servicio.decidir(id, 'APPROVE', 'mantenedor-demo', 'revisado');
        expect(aprobado.run.status).toBe('APPROVED');
        expect(aprobado.approval?.decidedBy).toBe('mantenedor-demo');
        expect(aprobado.approval?.decision).toBe('APPROVE');
        expect(aprobado.approval?.note).toBe('revisado');
        expect(await codigoDe(servicio.avanzar(id))).toBe(409);
        expect(await codigoDe(servicio.decidir(id, 'REJECT', 'otro', null))).toBe(409);
    });
    it('un ticket PUBLIC se triagea sin acciones externas y puede rechazarse', async () => {
        const { servicio } = servicioNuevo();
        const publico = {
            ticketKey: 'pub-ticket-7',
            source: 'PUBLIC',
            module: 'tickets',
            title: 'Reporte publico de cupos',
            checkId: CUPOS,
            input: '1;3',
            expected: '1',
        };
        const id = (await servicio.crear(publico)).view.run.id;
        const borrador = await correrTodo(servicio, id);
        expect(borrador.events[0]?.evidence).toContain('external_actions=none');
        expect(borrador.run.source).toBe('PUBLIC');
        const rechazado = await servicio.decidir(id, 'REJECT', 'mantenedor-demo', 'fuera de alcance');
        expect(rechazado.run.status).toBe('REJECTED');
    });
    it('un run inexistente responde 404', async () => {
        const { servicio } = servicioNuevo();
        const inexistente = '11111111-1111-4111-8111-111111111111';
        expect(await codigoDe(servicio.ver(inexistente))).toBe(404);
        expect(await codigoDe(servicio.avanzar(inexistente))).toBe(404);
    });
});
//# sourceMappingURL=servicio.test.js.map