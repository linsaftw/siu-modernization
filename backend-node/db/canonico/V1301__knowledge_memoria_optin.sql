-- C04 Memoria privada opt-in (knowledge). Datos sinteticos unicamente.
-- Una fila por (institucion_id, usuario_id). Sin opt_in no puede existir contenido.
-- Rango 1300-1399 (docs/CONTRACTS.md). Sin FK a acceso: la identidad llega ya resuelta por la sesion.

create table kn_memoria_privada (
    institucion_id  bigint       not null,
    usuario_id      bigint       not null,
    opt_in          boolean      not null default false,
    contenido       varchar(1000),
    actualizada_at  timestamptz  not null default now(),
    primary key (institucion_id, usuario_id),
    constraint ck_kn_memoria_optin check (opt_in or contenido is null)
);
