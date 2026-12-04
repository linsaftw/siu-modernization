-- V1500: stores persistentes del namespace compat Guarani (reemplazan AlmacenCursosGuarani y
-- AlmacenPropuestasGuarani en memoria). Datos sinteticos. Rango 1500-1599 reservado para compat (CONTRACTS.md).
-- Todas las tablas llevan tenant_id; la PK compuesta impide cruces entre tenants.

CREATE TABLE IF NOT EXISTS compat_cursos (
    tenant_id   TEXT        NOT NULL,
    id          TEXT        NOT NULL,
    version     INTEGER     NOT NULL DEFAULT 1 CHECK (version >= 1),
    datos       JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS compat_propuestas (
    tenant_id   TEXT        NOT NULL,
    id          TEXT        NOT NULL,
    datos       JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, id)
);
