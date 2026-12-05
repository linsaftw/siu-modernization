-- B06 escenarios de planificacion con supuestos explicitos y sin doble conteo.
-- Datos sinteticos. Todo filtra por institucion_id (aislamiento por tenant).
-- Tasas decimales como texto con maximo 6 decimales, dominio [0, 1]: sin extrapolar mas alla de la poblacion.

CREATE TABLE plan_escenario (
    id              UUID PRIMARY KEY,
    institucion_id  BIGINT NOT NULL REFERENCES acc_institucion (id),
    codigo          VARCHAR(64)  NOT NULL,
    nombre          VARCHAR(200) NOT NULL,
    creado_en       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_plan_escenario_codigo UNIQUE (institucion_id, codigo)
);

CREATE TABLE plan_escenario_supuesto (
    escenario_id    UUID         NOT NULL REFERENCES plan_escenario (id),
    institucion_id  BIGINT       NOT NULL REFERENCES acc_institucion (id),
    clave           VARCHAR(64)  NOT NULL,
    valor           VARCHAR(16)  NOT NULL,
    fuente          VARCHAR(200) NOT NULL,
    nota            VARCHAR(500) NOT NULL,
    PRIMARY KEY (escenario_id, clave),
    CONSTRAINT ck_plan_supuesto_valor CHECK (valor ~ '^(0(\.[0-9]{1,6})?|1(\.0{1,6})?)$')
);

-- Una persona cuenta una sola vez por escenario, venga de la fuente que venga.
CREATE TABLE plan_escenario_poblacion (
    escenario_id    UUID         NOT NULL REFERENCES plan_escenario (id),
    institucion_id  BIGINT       NOT NULL REFERENCES acc_institucion (id),
    persona_ref     VARCHAR(64)  NOT NULL,
    fuente          VARCHAR(64)  NOT NULL,
    PRIMARY KEY (escenario_id, persona_ref)
);
