-- C06 auditoria inmutable y borrado (derecho de supresion) de conocimiento.
-- kn_audit guarda quien (hash, nunca el member_id en claro), que, cuando, tokens y costo.
-- Es append-only: UPDATE/DELETE se rechazan salvo la anonimizacion controlada del borrado
-- (set_config('siu.anonimizar','on', true) dentro de la transaccion), que solo puede poner 'ANON' en hashes.
-- Datos sinteticos unicamente. Rango 1300-1399.

create table kn_audit (
    id              bigint       generated always as identity primary key,
    tenant_id       varchar(64)  not null,
    occurred_at     timestamptz  not null default now(),
    operation       varchar(32)  not null
                    check (operation in ('CONSULTA', 'APORTE_CREAR', 'APORTE_REVISAR', 'APORTE_RETRACTAR', 'BORRADO_SUJETO')),
    scope           varchar(16)  check (scope in ('NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE')),
    actor_hash      varchar(64)  not null,
    subject_hash    varchar(64),
    tokens          bigint       not null default 0 check (tokens >= 0),
    cost_micros     bigint       not null default 0 check (cost_micros >= 0),
    outcome         varchar(16)  not null check (outcome in ('OK', 'DENEGADA', 'ERROR'))
);

create index ix_kn_audit_tenant_time on kn_audit (tenant_id, occurred_at);
create index ix_kn_audit_actor on kn_audit (actor_hash);

create function kn_audit_guardia() returns trigger
language plpgsql as $$
begin
    if tg_op = 'DELETE' then
        raise exception 'kn_audit: el registro de auditoria no se borra';
    end if;
    if coalesce(current_setting('siu.anonimizar', true), '') <> 'on' then
        raise exception 'kn_audit: append-only';
    end if;
    if new.id is distinct from old.id
        or new.tenant_id is distinct from old.tenant_id
        or new.occurred_at is distinct from old.occurred_at
        or new.operation is distinct from old.operation
        or new.scope is distinct from old.scope
        or new.tokens is distinct from old.tokens
        or new.cost_micros is distinct from old.cost_micros
        or new.outcome is distinct from old.outcome
        or (new.actor_hash is distinct from old.actor_hash and new.actor_hash <> 'ANON')
        or (new.subject_hash is distinct from old.subject_hash and new.subject_hash <> 'ANON') then
        raise exception 'kn_audit: la anonimizacion solo puede poner ANON en hashes';
    end if;
    return new;
end
$$;

create trigger tr_kn_audit_guardia
    before update or delete on kn_audit
    for each row execute function kn_audit_guardia();
