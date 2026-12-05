-- B Planeamiento institucional: fuentes, definiciones PDI, importaciones, metricas, informes, revisiones y mediciones.
-- Datos sinteticos unicamente. Rango reservado 1200-1299 (docs/CONTRACTS.md). Rollback: U1200.
-- Toda tabla tiene tenant_id. Entidades versionadas llevan version/revision para optimistic locking (ETag).

create table b_source (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    code            varchar(64)  not null,
    kind            varchar(16)  not null check (kind in ('CSV', 'EXPORT', 'API')),
    description     varchar(300) not null,
    last_loaded_at  timestamptz,
    stale_after_days integer     not null default 30 check (stale_after_days > 0),
    version         integer      not null default 1 check (version > 0),
    created_at      timestamptz  not null default now(),
    constraint uq_b_source_code unique (tenant_id, code)
);

create table b_definition (
    id              uuid          primary key,
    tenant_id       varchar(64)   not null,
    code            varchar(64)   not null,
    version         integer       not null default 1 check (version > 0),
    name            varchar(200)  not null,
    description     varchar(1000) not null,
    source_id       uuid          not null references b_source (id),
    lineage         varchar(500)  not null,
    -- Objetivo/meta: NULL cuando la institucion aun no la cargo (no se inventan targets).
    target_value    numeric(12,4),
    target_unit     varchar(32),
    due_date        date,
    owner_role      varchar(64),
    status          varchar(16)  not null default 'DRAFT'
                    check (status in ('DRAFT', 'ACTIVE', 'RETIRED')),
    revision        integer       not null default 1 check (revision > 0),
    created_at      timestamptz   not null default now(),
    constraint uq_b_definition_code_version unique (tenant_id, code, version)
);

create table b_import (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    source_id       uuid         not null references b_source (id),
    input_hash      varchar(64)  not null,
    as_of_date      date         not null,
    row_count       integer      not null check (row_count >= 0),
    duplicates_identical integer  not null default 0 check (duplicates_identical >= 0),
    status          varchar(16)  not null check (status in ('ACCEPTED', 'REJECTED')),
    idempotency_key varchar(128) not null,
    created_at      timestamptz  not null default now(),
    constraint uq_b_import_idem unique (tenant_id, idempotency_key)
);

create table b_metric (
    id              uuid          primary key,
    tenant_id       varchar(64)   not null,
    definition_id   uuid          not null references b_definition (id),
    import_id       uuid          not null references b_import (id),
    as_of_date      date          not null,
    -- Estados validos: OK, NEEDS_DATA (hay UNKNOWN en elegibles), NOT_APPLICABLE (denominador cero).
    state           varchar(16)   not null check (state in ('OK', 'NEEDS_DATA', 'NOT_APPLICABLE')),
    eligible_count  integer       not null check (eligible_count >= 0),
    numerator       integer       not null check (numerator >= 0),
    unknown_count   integer       not null default 0 check (unknown_count >= 0),
    ratio           numeric(7,4),
    input_hash      varchar(64)   not null,
    version         integer       not null default 1 check (version > 0),
    created_at      timestamptz   not null default now(),
    constraint ck_b_metric_ratio check (
        (state = 'OK' and ratio is not null) or (state <> 'OK' and ratio is null)
    )
);

create table b_report (
    id              uuid          primary key,
    tenant_id       varchar(64)   not null,
    code            varchar(64)   not null,
    title           varchar(200)  not null,
    -- Estados: DRAFT -> IN_REVIEW -> APPROVED | REJECTED; APPROVED se exporta con hash.
    status          varchar(16)   not null default 'DRAFT'
                    check (status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED')),
    author_id       varchar(64)   not null,
    metric_id       uuid          references b_metric (id),
    body_hash       varchar(64),
    revision        integer       not null default 1 check (revision > 0),
    created_at      timestamptz   not null default now(),
    updated_at      timestamptz   not null default now()
);

create table b_review (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    report_id       uuid         not null references b_report (id),
    report_revision integer      not null check (report_revision > 0),
    reviewer_id     varchar(64)  not null,
    decision        varchar(16)  not null check (decision in ('APPROVED', 'REJECTED')),
    comment         varchar(1000),
    created_at      timestamptz  not null default now(),
    -- El revisor no puede ser el autor: se verifica tambien en el servicio; la BD no conoce el autor del reporte.
    constraint ck_b_review_distinto_autor check (reviewer_id <> '')
);

create table b_measurement (
    id                  uuid          primary key,
    tenant_id           varchar(64)   not null,
    process_code        varchar(64)   not null,
    actor_role          varchar(32)   not null check (actor_role in ('SOURCE_STEWARD', 'AUTHOR', 'REVIEWER', 'VIEWER', 'TENANT_ADMIN')),
    mode                varchar(16)   not null check (mode in ('MANUAL', 'ASSISTED')),
    -- Minutos en decimal exacto; el ahorro puede ser negativo y se muestra tal cual.
    baseline_minutes    numeric(10,2) not null check (baseline_minutes >= 0),
    actual_minutes      numeric(10,2) not null check (actual_minutes >= 0),
    rework_minutes      numeric(10,2) not null default 0 check (rework_minutes >= 0),
    saved_minutes       numeric(10,2) generated always as (baseline_minutes - actual_minutes - rework_minutes) stored,
    recorded_at         timestamptz   not null default now(),
    version             integer       not null default 1 check (version > 0)
);

create index ix_b_metric_definicion on b_metric (tenant_id, definition_id, as_of_date);
create index ix_b_report_estado on b_report (tenant_id, status);
create index ix_b_review_informe on b_review (tenant_id, report_id);
create index ix_b_measurement_proceso on b_measurement (tenant_id, process_code);
