-- C Inteligencia Academica Compartida (IAC): fuentes, versiones DOI, ediciones, claims, memoria con ACL, aportes y jobs.
-- Datos sinteticos unicamente. Sin texto completo de fuentes sin licencia abierta. Rango reservado 1300-1399 (docs/CONTRACTS.md).

create table kn_source (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    canonical_doi   varchar(255) not null,
    discipline      varchar(64)  not null,
    created_at      timestamptz  not null default now(),
    constraint uq_kn_source_doi unique (tenant_id, canonical_doi)
);

create table kn_source_version (
    id                  uuid         primary key,
    tenant_id           varchar(64)  not null,
    source_id           uuid         not null references kn_source (id),
    version_label       varchar(16)  not null check (version_label in ('PREPRINT', 'ACCEPTED', 'PUBLISHED')),
    title               varchar(300) not null,
    origin              varchar(16)  not null check (origin in ('CROSSREF', 'OPENALEX', 'FIXTURE')),
    license             varchar(40)  not null,
    text_allowed        boolean      not null default false,
    retraction_status   varchar(24)  not null default 'NONE'
                        check (retraction_status in ('NONE', 'RETRACTED', 'CORRECTION', 'EXPRESSION_OF_CONCERN')),
    metadata_hash       varchar(64)  not null,
    fetched_at          timestamptz  not null default now(),
    constraint uq_kn_source_version unique (tenant_id, source_id, version_label),
    constraint ck_kn_text_only_open check (text_allowed = false or license in ('CC-BY-4.0', 'CC-BY-SA-4.0', 'CC0-1.0'))
);

create table kn_acl_epoch (
    tenant_id   varchar(64)  primary key,
    epoch       bigint       not null default 0
);

create table kn_edition (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    scope           varchar(16)  not null check (scope in ('NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE')),
    scope_id        varchar(64)  not null,
    discipline      varchar(64)  not null,
    edition_key     varchar(128) not null,
    input_hash      varchar(64)  not null,
    generation      integer      not null default 1,
    version         bigint       not null default 0,
    created_at      timestamptz  not null default now(),
    constraint uq_kn_edition_key unique (tenant_id, scope, scope_id, edition_key)
);

create table kn_claim (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    edition_id      uuid         not null references kn_edition (id),
    claim_text      varchar(1000) not null,
    status          varchar(16)  not null check (status in ('SUPPORTED', 'ABSTAINED', 'RETRACTED')),
    created_at      timestamptz  not null default now()
);

create table kn_claim_citation (
    claim_id        uuid         not null references kn_claim (id),
    source_version_id uuid       not null references kn_source_version (id),
    chunk_ref       varchar(64)  not null,
    primary key (claim_id, source_version_id, chunk_ref)
);

create table kn_membership (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    scope           varchar(16)  not null check (scope in ('NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE')),
    scope_id        varchar(64)  not null,
    member_id       varchar(64)  not null,
    role            varchar(16)  not null check (role in ('READER', 'CONTRIBUTOR', 'REVIEWER', 'OWNER')),
    revoked_at      timestamptz,
    constraint uq_kn_membership unique (tenant_id, scope, scope_id, member_id)
);

create table kn_contribution (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    scope           varchar(16)  not null check (scope in ('NATIONAL', 'INSTITUTION', 'COURSE', 'PRIVATE')),
    scope_id        varchar(64)  not null,
    author_id       varchar(64)  not null,
    body            varchar(4000) not null,
    license         varchar(40)  not null,
    status          varchar(24)  not null check (status in ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'OBJECTED', 'RETRACTED')),
    revision        bigint       not null default 0,
    created_at      timestamptz  not null default now(),
    constraint ck_kn_contribution_pii check (status <> 'APPROVED' or license is not null)
);

create table kn_review (
    contribution_id uuid         not null references kn_contribution (id),
    reviewer_id     varchar(64)  not null,
    decision        varchar(16)  not null check (decision in ('APPROVE', 'REJECT', 'OBJECT')),
    decided_at      timestamptz  not null default now(),
    primary key (contribution_id, reviewer_id)
);

create table kn_job (
    id              uuid         primary key,
    tenant_id       varchar(64)  not null,
    kind            varchar(32)  not null check (kind in ('INGEST', 'EDITION', 'CHAT', 'PURGE')),
    status          varchar(16)  not null check (status in ('QUEUED', 'LEASED', 'DONE', 'FAILED', 'CANCELLED')),
    attempts        integer      not null default 0 check (attempts >= 0),
    lease_owner     varchar(64),
    lease_until     timestamptz,
    updated_at      timestamptz  not null default now()
);

create table kn_usage (
    tenant_id       varchar(64)  not null,
    day             date         not null,
    calls           integer      not null default 0 check (calls >= 0),
    tokens          bigint       not null default 0 check (tokens >= 0),
    primary key (tenant_id, day)
);

create index ix_kn_source_version_tenant on kn_source_version (tenant_id, version_label);
create index ix_kn_contribution_scope on kn_contribution (tenant_id, scope, scope_id, status);
create index ix_kn_job_status on kn_job (status, lease_until);
