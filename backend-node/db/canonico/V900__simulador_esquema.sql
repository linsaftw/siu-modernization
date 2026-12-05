-- W03 simulador de escenarios (rango 900-999). Datos sinteticos unicamente.
-- Simula cargas de horas y cupos; no registra ni decide relaciones laborales.

CREATE TABLE sim_escenario (
    id                      UUID PRIMARY KEY,
    institucion_codigo      VARCHAR(32)   NOT NULL,
    periodo                 VARCHAR(16)   NOT NULL,
    nombre                  VARCHAR(160)  NOT NULL,
    semanas_dictado         INTEGER       NOT NULL CHECK (semanas_dictado BETWEEN 1 AND 20),
    costo_hora_referencia   NUMERIC(12,2) NOT NULL CHECK (costo_hora_referencia >= 0),
    incertidumbre           NUMERIC(5,4)  NOT NULL DEFAULT 0.1000 CHECK (incertidumbre >= 0 AND incertidumbre <= 0.5000),
    version                 BIGINT        NOT NULL DEFAULT 0,
    creado_en               TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uq_sim_escenario_nombre UNIQUE (institucion_codigo, periodo, nombre)
);

-- Horas contratadas (capacidad) y horas reportadas (actividad informada): se guardan separadas.
CREATE TABLE sim_docente (
    id                  UUID PRIMARY KEY,
    escenario_id        UUID          NOT NULL REFERENCES sim_escenario(id) ON DELETE CASCADE,
    codigo              VARCHAR(32)   NOT NULL,
    horas_contratadas   NUMERIC(6,2)  NOT NULL CHECK (horas_contratadas >= 0),
    horas_reportadas    NUMERIC(6,2)  CHECK (horas_reportadas IS NULL OR horas_reportadas >= 0),
    CONSTRAINT uq_sim_docente_codigo UNIQUE (escenario_id, codigo)
);

CREATE TABLE sim_comision (
    id                       UUID PRIMARY KEY,
    escenario_id             UUID          NOT NULL REFERENCES sim_escenario(id) ON DELETE CASCADE,
    materia_codigo           VARCHAR(32)   NOT NULL,
    comision_codigo          VARCHAR(32)   NOT NULL,
    cupo_maximo              INTEGER       NOT NULL CHECK (cupo_maximo > 0),
    alumnos_esperados        INTEGER       NOT NULL CHECK (alumnos_esperados >= 0),
    horas_frente_semana      NUMERIC(6,2)  NOT NULL CHECK (horas_frente_semana >= 0),
    horas_no_docentes_semana NUMERIC(6,2)  NOT NULL CHECK (horas_no_docentes_semana >= 0),
    docente_id               UUID          REFERENCES sim_docente(id) ON DELETE SET NULL,
    CONSTRAINT uq_sim_comision UNIQUE (escenario_id, materia_codigo, comision_codigo)
);

CREATE TABLE sim_restriccion (
    id              UUID PRIMARY KEY,
    escenario_id    UUID          NOT NULL REFERENCES sim_escenario(id) ON DELETE CASCADE,
    tipo            VARCHAR(40)   NOT NULL CHECK (tipo IN (
                        'CUPO_MINIMO_COMISION',
                        'CUPO_MAXIMO_COMISION',
                        'HORAS_FRENTE_MAX_DOCENTE',
                        'HORAS_TOTAL_MAX_DOCENTE',
                        'COMISIONES_MINIMAS_MATERIA')),
    materia_codigo  VARCHAR(32),
    valor           NUMERIC(8,2)  NOT NULL CHECK (valor >= 0),
    CONSTRAINT ck_sim_restriccion_materia CHECK (
        tipo <> 'COMISIONES_MINIMAS_MATERIA' OR materia_codigo IS NOT NULL)
);

-- Cada calculo queda como corrida reproducible: version del escenario + hash de entradas.
CREATE TABLE sim_corrida (
    id                          UUID PRIMARY KEY,
    escenario_id                UUID          NOT NULL REFERENCES sim_escenario(id) ON DELETE CASCADE,
    escenario_version           BIGINT        NOT NULL,
    hash_entradas               CHAR(64)      NOT NULL,
    horas_contratadas_total     NUMERIC(10,2) NOT NULL,
    horas_asignadas_semana      NUMERIC(10,2) NOT NULL,
    costo_base                  NUMERIC(14,2) NOT NULL,
    violaciones                 INTEGER       NOT NULL,
    creado_en                   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX ix_sim_docente_escenario ON sim_docente(escenario_id);
CREATE INDEX ix_sim_comision_escenario ON sim_comision(escenario_id);
CREATE INDEX ix_sim_restriccion_escenario ON sim_restriccion(escenario_id);
CREATE INDEX ix_sim_corrida_escenario ON sim_corrida(escenario_id, creado_en);
