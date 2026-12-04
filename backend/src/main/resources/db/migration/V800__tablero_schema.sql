-- W02 tablero de gestion: agregados sinteticos por institucion y periodo.
-- Sin datos nominales: cada fila es un grupo (comision, cohorte, dedicacion).
-- Rollback: db/rollback/U800__tablero_schema.sql

CREATE TABLE tab_oferta_comision (
    id                  BIGSERIAL PRIMARY KEY,
    institucion         VARCHAR(32) NOT NULL,
    periodo             VARCHAR(6)  NOT NULL,
    carrera             VARCHAR(32) NOT NULL,
    materia             VARCHAR(32) NOT NULL,
    comision            VARCHAR(16) NOT NULL,
    turno               VARCHAR(16) NOT NULL,
    cupo                INTEGER     NOT NULL CHECK (cupo >= 0),
    inscriptos          INTEGER     NOT NULL CHECK (inscriptos >= 0),
    docentes_requeridos INTEGER     NOT NULL CHECK (docentes_requeridos >= 0),
    docentes_asignados  INTEGER     NOT NULL CHECK (docentes_asignados >= 0),
    CONSTRAINT uq_tab_oferta_comision UNIQUE (institucion, periodo, carrera, materia, comision)
);

CREATE INDEX ix_tab_oferta_periodo ON tab_oferta_comision (institucion, periodo, carrera);

CREATE TABLE tab_retencion (
    id           BIGSERIAL PRIMARY KEY,
    institucion  VARCHAR(32) NOT NULL,
    carrera      VARCHAR(32) NOT NULL,
    cohorte      VARCHAR(6)  NOT NULL,
    periodo      VARCHAR(6)  NOT NULL,
    ingresantes  INTEGER     NOT NULL CHECK (ingresantes >= 0),
    retenidos    INTEGER     NOT NULL CHECK (retenidos >= 0),
    CONSTRAINT ck_tab_retencion_rango CHECK (retenidos <= ingresantes),
    CONSTRAINT uq_tab_retencion UNIQUE (institucion, carrera, cohorte, periodo)
);

CREATE TABLE tab_dedicacion (
    id                  BIGSERIAL PRIMARY KEY,
    institucion         VARCHAR(32)   NOT NULL,
    periodo             VARCHAR(6)    NOT NULL,
    dedicacion          VARCHAR(16)   NOT NULL CHECK (dedicacion IN ('EXCLUSIVA', 'SEMIEXCLUSIVA', 'SIMPLE')),
    cargos              INTEGER       NOT NULL CHECK (cargos >= 0),
    horas_contratadas   NUMERIC(12,2) NOT NULL CHECK (horas_contratadas >= 0),
    horas_reportadas    NUMERIC(12,2) NOT NULL CHECK (horas_reportadas >= 0),
    CONSTRAINT uq_tab_dedicacion UNIQUE (institucion, periodo, dedicacion)
);
