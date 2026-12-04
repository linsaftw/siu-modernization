-- V300: preinscripción con borrador (G01). Datos sintéticos; sin datos personales reales.
-- Un borrador por titular, período y programa; una sola preinscripción enviada por la misma combinación.

CREATE TABLE preinscripcion_borrador (
    id                  UUID         PRIMARY KEY,
    titular             VARCHAR(120) NOT NULL,
    periodo_codigo      VARCHAR(20)  NOT NULL,
    programa_codigo     VARCHAR(20)  NOT NULL,
    estado              VARCHAR(16)  NOT NULL,
    paso_actual         SMALLINT     NOT NULL DEFAULT 1,
    datos               JSONB        NOT NULL DEFAULT '{}'::jsonb,
    version             INTEGER      NOT NULL DEFAULT 0,
    creado_en           TIMESTAMPTZ  NOT NULL,
    actualizado_en      TIMESTAMPTZ  NOT NULL,
    enviado_en          TIMESTAMPTZ,
    confirmacion_codigo VARCHAR(32),
    verificacion_sha256 CHAR(64),
    CONSTRAINT ck_preinscripcion_estado CHECK (estado IN ('BORRADOR', 'ENVIADA')),
    CONSTRAINT ck_preinscripcion_version CHECK (version >= 0),
    CONSTRAINT ck_preinscripcion_paso CHECK (paso_actual BETWEEN 1 AND 5),
    CONSTRAINT ck_preinscripcion_envio CHECK (
        (estado = 'ENVIADA') = (enviado_en IS NOT NULL AND confirmacion_codigo IS NOT NULL AND verificacion_sha256 IS NOT NULL)
    ),
    CONSTRAINT uq_preinscripcion_confirmacion UNIQUE (confirmacion_codigo)
);

CREATE UNIQUE INDEX ux_preinscripcion_borrador_activo
    ON preinscripcion_borrador (titular, periodo_codigo, programa_codigo)
    WHERE estado = 'BORRADOR';

CREATE UNIQUE INDEX ux_preinscripcion_enviada
    ON preinscripcion_borrador (titular, periodo_codigo, programa_codigo)
    WHERE estado = 'ENVIADA';

CREATE INDEX ix_preinscripcion_titular
    ON preinscripcion_borrador (titular, actualizado_en DESC);
