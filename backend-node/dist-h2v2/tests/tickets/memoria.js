export class UnidadTrabajoMemoria {
    estado = { runs: [], eventos: new Map(), aprobaciones: new Map() };
    cola = Promise.resolve();
    reloj = 0;
    transaccion(fn) {
        const ejecutar = async () => {
            const copia = structuredClone(this.estado);
            try {
                return await fn(new RepositorioMemoria(this));
            }
            catch (error) {
                this.estado.runs = copia.runs;
                this.estado.eventos = copia.eventos;
                this.estado.aprobaciones = copia.aprobaciones;
                throw error;
            }
        };
        const resultado = this.cola.then(ejecutar, ejecutar);
        this.cola = resultado.catch(() => undefined);
        return resultado;
    }
    ahora() {
        this.reloj += 1;
        return new Date(Date.UTC(2027, 0, 1) + this.reloj * 1000).toISOString();
    }
}
class RepositorioMemoria {
    uow;
    constructor(uow) {
        this.uow = uow;
    }
    get st() {
        return this.uow.estado;
    }
    async insertarSiNoExiste(r) {
        if (this.st.runs.some((x) => x.ticketKey === r.ticketKey)) {
            return false;
        }
        const ahora = this.uow.ahora();
        this.st.runs.push({
            id: r.id,
            ticketKey: r.ticketKey,
            source: r.source,
            module: r.module,
            title: r.title,
            checkId: r.checkId,
            input: r.input,
            expected: r.expected,
            severity: null,
            status: 'NEW',
            prDraft: null,
            createdAt: ahora,
            updatedAt: ahora,
        });
        return true;
    }
    async buscarPorClave(ticketKey) {
        return this.st.runs.find((x) => x.ticketKey === ticketKey);
    }
    async buscarPorId(id) {
        return this.st.runs.find((x) => x.id === id);
    }
    async bloquearPorId(id) {
        return this.buscarPorId(id);
    }
    async eventos(id) {
        return [...(this.st.eventos.get(id) ?? [])];
    }
    async insertarEvento(id, stage, passed, evidence) {
        const lista = this.st.eventos.get(id) ?? [];
        if (lista.some((e) => e.stage === stage)) {
            throw new Error('uq_tk_stage_event_run_stage');
        }
        lista.push({ stage, passed, evidence, at: this.uow.ahora() });
        this.st.eventos.set(id, lista);
    }
    async actualizarEstado(id, estado, severidad, borrador) {
        const run = this.st.runs.find((x) => x.id === id);
        if (run === undefined) {
            return;
        }
        const actualizado = {
            ...run,
            status: estado,
            severity: severidad ?? run.severity,
            prDraft: borrador ?? run.prDraft,
            updatedAt: this.uow.ahora(),
        };
        this.st.runs = this.st.runs.map((x) => (x.id === id ? actualizado : x));
    }
    async aprobacion(id) {
        return this.st.aprobaciones.get(id);
    }
    async insertarAprobacion(id, decision, actor, nota) {
        if (this.st.aprobaciones.has(id)) {
            throw new Error('tk_approval_pkey');
        }
        this.st.aprobaciones.set(id, { decision, decidedBy: actor, note: nota, decidedAt: this.uow.ahora() });
    }
}
//# sourceMappingURL=memoria.js.map