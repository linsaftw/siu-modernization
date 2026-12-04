-- V500 notas (G06): escala institucional, actas, calificaciones e historial inmutable.
-- Importes y notas en NUMERIC (nunca float). Rollback: db/rollback/U500__notas_actas.sql.

CREATE TABLE notas_escala (
    id               UUID         PRIMARY KEY,
    institucion_id   UUID         NOT NULL,
    nombre           VARCHAR(80)  NOT NULL,
    minimo           NUMERIC(6,2) NOT NULL,
    maximo           NUMERIC(6,2) NOT NULL,
    decimales        SMALLINT     NOT NULL,
    nota_aprobacion  NUMERIC(6,2) NOT NULL,
    creada_en        TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_notas_escala_nombre UNIQUE (institucion_id, nombre),
    CONSTRAINT ck_notas_escala_decimales CHECK (decimales BETWEEN 0 AND 2),
    CONSTRAINT ck_notas_escala_minimo CHECK (minimo >= 0),
    CONSTRAINT ck_notas_escala_rango CHECK (minimo < maximo AND nota_aprobacion BETWEEN minimo AND maximo)
);

CREATE TABLE notas_acta (
    id              UUID         PRIMARY KEY,
    institucion_id  UUID         NOT NULL,
    comision_id     VARCHAR(64)  NOT NULL,
    periodo         VARCHAR(16)  NOT NULL,
    escala_id       UUID         NOT NULL REFERENCES notas_escala (id),
    estado          VARCHAR(16)  NOT NULL,
    creada_en       TIMESTAMPTZ  NOT NULL,
    creada_por      VARCHAR(64)  NOT NULL,
    cerrada_en      TIMESTAMPTZ,
    cerrada_por     VARCHAR(64),
    CONSTRAINT uk_notas_acta_comision UNIQUE (institucion_id, comision_id, periodo),
    CONSTRAINT ck_notas_acta_estado CHECK (estado IN ('ABIERTA', 'CERRADA')),
    CONSTRAINT ck_notas_acta_cierre CHECK ((estado = 'CERRADA') = (cerrada_en IS NOT NULL))
);

CREATE TABLE notas_calificacion (
    id                UUID         PRIMARY KEY,
    acta_id           UUID         NOT NULL REFERENCES notas_acta (id),
    institucion_id    UUID         NOT NULL,
    inscripcion_id    VARCHAR(64)  NOT NULL,
    valor             NUMERIC(6,2),
    ausente           BOOLEAN      NOT NULL DEFAULT FALSE,
    actualizada_en    TIMESTAMPTZ  NOT NULL,
    actualizada_por   VARCHAR(64)  NOT NULL,
    CONSTRAINT uk_notas_calificacion UNIQUE (acta_id, inscripcion_id),
    CONSTRAINT ck_notas_calificacion_valor CHECK (NOT (ausente AND valor IS NOT NULL)),
    CONSTRAINT ck_notas_calificacion_no_negativa CHECK (valor IS NULL OR valor >= 0)
);

CREATE TABLE notas_historial (
    id               BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institucion_id   UUID         NOT NULL,
    acta_id          UUID         NOT NULL REFERENCES notas_acta (id),
    inscripcion_id   VARCHAR(64),
    tipo             VARCHAR(32)  NOT NULL,
    antes            VARCHAR(16),
    despues          VARCHAR(16),
    motivo           VARCHAR(500),
    actor            VARCHAR(64)  NOT NULL,
    ocurrido_en      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_notas_historial_tipo CHECK (tipo IN (
        'ACTA_CREADA', 'NOTA_CARGADA', 'NOTA_MODIFICADA',
        'ACTA_CERRADA', 'ACTA_REABIERTA', 'CORRECCION_AUDITADA'))
);

CREATE INDEX ix_notas_historial_acta ON notas_historial (acta_id, id);

-- Historial append-only (R-01): ni el propio dueño puede UPDATE, DELETE o TRUNCATE.
CREATE FUNCTION notas_historial_solo_insercion() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'notas_historial es append-only (operacion %)', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER trg_notas_historial_inmutable
    BEFORE UPDATE OR DELETE ON notas_historial
    FOR EACH ROW EXECUTE FUNCTION notas_historial_solo_insercion();

CREATE TRIGGER trg_notas_historial_sin_truncate
    BEFORE TRUNCATE ON notas_historial
    FOR EACH STATEMENT EXECUTE FUNCTION notas_historial_solo_insercion();
