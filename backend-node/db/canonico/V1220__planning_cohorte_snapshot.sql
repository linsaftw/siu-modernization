-- B Planeamiento: snapshots de cohorte (entrada cruda validada) con fecha de corte, hash y filas.
-- Datos sinteticos unicamente. Rango 1200-1299. Rollback: U1220.
-- El payload guarda solo filas ya validadas (student_id sintetico, eligible, continues). Permite reiniciar el calculo y comparar hash.

create table b_cohort_snapshot (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    source_id       uuid         not null references b_source (id),
    as_of_date      date         not null,
    loaded_at       timestamptz  not null default now(),
    row_count       integer      not null check (row_count >= 0),
    input_hash      varchar(64)  not null check (input_hash ~ '^[0-9a-f]{64}$'),
    payload         jsonb        not null check (jsonb_typeof(payload) = 'array')
);

create index ix_b_cohort_snapshot_fuente on b_cohort_snapshot (tenant_id, source_id, as_of_date desc, loaded_at desc);
