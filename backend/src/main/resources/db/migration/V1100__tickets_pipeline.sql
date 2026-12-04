-- AI01 tickets: pipeline de tickets sinteticos (triage -> reproduccion -> test rojo -> parche -> verde -> PR draft).
-- Datos sinteticos unicamente. Sin acciones externas: no push, no merge, no cierre de tickets, no deploy.

create table tk_ticket_run (
    id              uuid         primary key,
    ticket_key      varchar(64)  not null,
    source          varchar(16)  not null check (source in ('SYNTHETIC', 'PUBLIC')),
    module          varchar(32)  not null,
    title           varchar(200) not null,
    check_id        varchar(96)  not null,
    input_value     varchar(500) not null,
    expected_value  varchar(500) not null,
    severity        varchar(16)  check (severity in ('LOW', 'MEDIUM', 'HIGH')),
    status          varchar(24)  not null check (status in ('NEW', 'TRIAGED', 'REPRODUCED', 'RED', 'PATCHED',
                                                            'GREEN', 'PR_DRAFTED', 'APPROVED', 'REJECTED', 'FAILED')),
    pr_draft        text,
    version         bigint       not null default 0,
    created_at      timestamptz  not null default now(),
    updated_at      timestamptz  not null default now(),
    constraint uq_tk_ticket_run_key unique (ticket_key)
);

create table tk_stage_event (
    id          bigserial    primary key,
    run_id      uuid         not null references tk_ticket_run (id),
    stage       varchar(16)  not null check (stage in ('TRIAGE', 'REPRODUCE', 'RED_TEST', 'PATCH', 'GREEN_TEST', 'PR_DRAFT')),
    passed      boolean      not null,
    evidence    text         not null,
    created_at  timestamptz  not null default now(),
    constraint uq_tk_stage_event_run_stage unique (run_id, stage)
);

create table tk_approval (
    run_id      uuid         primary key references tk_ticket_run (id),
    decision    varchar(8)   not null check (decision in ('APPROVE', 'REJECT')),
    decided_by  varchar(64)  not null,
    note        varchar(500),
    decided_at  timestamptz  not null default now()
);

create index ix_tk_ticket_run_status on tk_ticket_run (status);
