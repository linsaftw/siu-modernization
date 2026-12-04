function sql(lineas) {
    return lineas.join(' ');
}
const SELECT_RUN = sql([
    'select id, ticket_key, source, module, title, check_id, input_value, expected_value,',
    'severity, status, pr_draft, created_at, updated_at',
    'from tk_ticket_run',
]);
function fechaIso(valor) {
    return valor instanceof Date ? valor.toISOString() : String(valor);
}
function texto(valor) {
    return String(valor);
}
function textoONulo(valor) {
    return valor === null || valor === undefined ? null : String(valor);
}
function mapearRegistro(fila) {
    return {
        id: texto(fila['id']),
        ticketKey: texto(fila['ticket_key']),
        source: texto(fila['source']),
        module: texto(fila['module']),
        title: texto(fila['title']),
        checkId: texto(fila['check_id']),
        input: texto(fila['input_value']),
        expected: texto(fila['expected_value']),
        severity: textoONulo(fila['severity']),
        status: texto(fila['status']),
        prDraft: textoONulo(fila['pr_draft']),
        createdAt: fechaIso(fila['created_at']),
        updatedAt: fechaIso(fila['updated_at']),
    };
}
export class RepositorioTicketsPg {
    cliente;
    constructor(cliente) {
        this.cliente = cliente;
    }
    async unoOpcional(consulta, valores) {
        const res = await this.cliente.query(consulta, valores);
        const fila = res.rows[0];
        return fila === undefined ? undefined : mapearRegistro(fila);
    }
    async insertarSiNoExiste(r) {
        const res = await this.cliente.query(sql([
            'insert into tk_ticket_run (id, ticket_key, source, module, title, check_id, input_value, expected_value, status)',
            'values ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
            'on conflict (ticket_key) do nothing',
        ]), [r.id, r.ticketKey, r.source, r.module, r.title, r.checkId, r.input, r.expected, 'NEW']);
        return res.rowCount === 1;
    }
    buscarPorClave(ticketKey) {
        return this.unoOpcional(`${SELECT_RUN} where ticket_key = $1`, [ticketKey]);
    }
    buscarPorId(id) {
        return this.unoOpcional(`${SELECT_RUN} where id = $1`, [id]);
    }
    bloquearPorId(id) {
        return this.unoOpcional(`${SELECT_RUN} where id = $1 for update`, [id]);
    }
    async eventos(id) {
        const res = await this.cliente.query(sql([
            'select stage, passed, evidence, created_at from tk_stage_event',
            'where run_id = $1 order by id',
        ]), [id]);
        return res.rows.map((fila) => ({
            stage: texto(fila['stage']),
            passed: fila['passed'] === true,
            evidence: texto(fila['evidence']),
            at: fechaIso(fila['created_at']),
        }));
    }
    async insertarEvento(id, stage, passed, evidence) {
        await this.cliente.query('insert into tk_stage_event (run_id, stage, passed, evidence) values ($1, $2, $3, $4)', [id, stage, passed, evidence]);
    }
    async actualizarEstado(id, estado, severidad, borrador) {
        await this.cliente.query(sql([
            'update tk_ticket_run',
            'set status = $1,',
            'severity = coalesce($2, severity),',
            'pr_draft = coalesce($3, pr_draft),',
            'version = version + 1,',
            'updated_at = now()',
            'where id = $4',
        ]), [estado, severidad, borrador, id]);
    }
    async aprobacion(id) {
        const res = await this.cliente.query('select decision, decided_by, note, decided_at from tk_approval where run_id = $1', [id]);
        const fila = res.rows[0];
        if (fila === undefined) {
            return undefined;
        }
        return {
            decision: texto(fila['decision']),
            decidedBy: texto(fila['decided_by']),
            note: textoONulo(fila['note']),
            decidedAt: fechaIso(fila['decided_at']),
        };
    }
    async insertarAprobacion(id, decision, actor, nota) {
        await this.cliente.query('insert into tk_approval (run_id, decision, decided_by, note) values ($1, $2, $3, $4)', [id, decision, actor, nota]);
    }
}
/** Unidad de trabajo sobre un pool pg: BEGIN, fn, COMMIT; ROLLBACK ante error. */
export class UnidadTrabajoTicketsPg {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    async transaccion(fn) {
        const cliente = await this.pool.connect();
        let liberarCon;
        try {
            await cliente.query('BEGIN');
            try {
                const resultado = await fn(new RepositorioTicketsPg(cliente));
                await cliente.query('COMMIT');
                return resultado;
            }
            catch (error) {
                try {
                    await cliente.query('ROLLBACK');
                }
                catch (errorRollback) {
                    liberarCon = errorRollback instanceof Error ? errorRollback : new Error('rollback fallido');
                }
                throw error;
            }
        }
        finally {
            cliente.release(liberarCon);
        }
    }
}
//# sourceMappingURL=repositorio.js.map