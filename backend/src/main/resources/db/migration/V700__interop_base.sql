-- V700 interop (W01): fuentes sinteticas, lotes, registros crudos, entidades canonicas y linaje.
-- Datos 100% sinteticos. Rollback documentado en backend/db/rollback/U700__interop_base.sql.

CREATE TABLE interop_fuente (
    codigo    VARCHAR(16) PRIMARY KEY,
    nombre    VARCHAR(80) NOT NULL,
    sintetica BOOLEAN     NOT NULL DEFAULT TRUE
);

INSERT INTO interop_fuente (codigo, nombre) VALUES
    ('GUARANI',  'Guarani (sintetico)'),
    ('ARAUCANO', 'Araucano (sintetico)'),
    ('MAPUCHE',  'Mapuche (sintetico)'),
    ('PILAGA',   'Pilaga (sintetico)'),
    ('KOLLA',    'Kolla (sintetico)');

CREATE TABLE interop_lote (
    id               BIGSERIAL PRIMARY KEY,
    fuente           VARCHAR(16) NOT NULL REFERENCES interop_fuente (codigo),
    institucion      VARCHAR(8)  NOT NULL CHECK (institucion ~ '^[0-9]{4,8}$'),
    periodo          INTEGER     NOT NULL CHECK (periodo BETWEEN 2000 AND 2100),
    origen_sintetico BOOLEAN     NOT NULL,
    hash_contenido   CHAR(64)    NOT NULL CHECK (hash_contenido ~ '^[0-9a-f]{64}$'),
    total_registros  INTEGER     NOT NULL DEFAULT 0,
    aceptados        INTEGER     NOT NULL DEFAULT 0,
    duplicados       INTEGER     NOT NULL DEFAULT 0,
    quarantine       INTEGER     NOT NULL DEFAULT 0,
    reprocesos       INTEGER     NOT NULL DEFAULT 0,
    creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_interop_lote_contenido UNIQUE (fuente, institucion, periodo, hash_contenido)
);

CREATE TABLE interop_registro (
    id             BIGSERIAL PRIMARY KEY,
    lote_id        BIGINT      NOT NULL REFERENCES interop_lote (id),
    linea          INTEGER     NOT NULL CHECK (linea > 0),
    tipo           VARCHAR(32) NOT NULL CHECK (tipo IN (
                       'ALUMNO', 'OFERTA', 'ACTIVIDAD', 'CARGO',
                       'MOVIMIENTO_FINANCIERO', 'ENCUESTA_RESPUESTA')),
    campos         JSONB       NOT NULL,
    hash_registro  CHAR(64)    NOT NULL CHECK (hash_registro ~ '^[0-9a-f]{64}$'),
    clave_canonica CHAR(64),
    estado         VARCHAR(16) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN (
                       'PENDIENTE', 'ACEPTADO', 'DUPLICADO', 'QUARANTINE')),
    motivo         VARCHAR(160),
    entidad_id     BIGINT,
    CONSTRAINT uq_interop_registro_linea UNIQUE (lote_id, linea)
);

CREATE TABLE interop_entidad (
    id             BIGSERIAL PRIMARY KEY,
    tipo           VARCHAR(32) NOT NULL CHECK (tipo IN (
                       'ALUMNO', 'OFERTA', 'ACTIVIDAD', 'CARGO',
                       'MOVIMIENTO_FINANCIERO', 'ENCUESTA_RESPUESTA')),
    institucion    VARCHAR(8)  NOT NULL,
    periodo        INTEGER     NOT NULL,
    clave_canonica CHAR(64)    NOT NULL,
    hash_contenido CHAR(64)    NOT NULL,
    campos         JSONB       NOT NULL,
    primer_lote_id BIGINT      NOT NULL REFERENCES interop_lote (id),
    creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_interop_entidad_clave UNIQUE (tipo, institucion, periodo, clave_canonica)
);

ALTER TABLE interop_registro
    ADD CONSTRAINT fk_interop_registro_entidad
    FOREIGN KEY (entidad_id) REFERENCES interop_entidad (id);

CREATE TABLE interop_linaje (
    id          BIGSERIAL PRIMARY KEY,
    entidad_id  BIGINT      NOT NULL REFERENCES interop_entidad (id),
    registro_id BIGINT      NOT NULL REFERENCES interop_registro (id),
    rol         VARCHAR(24) NOT NULL CHECK (rol IN ('ORIGEN', 'DUPLICADO_MISMO_HASH')),
    CONSTRAINT uq_interop_linaje UNIQUE (entidad_id, registro_id)
);

CREATE INDEX ix_interop_registro_lote_estado ON interop_registro (lote_id, estado);
CREATE INDEX ix_interop_entidad_agregado ON interop_entidad (institucion, periodo, tipo);
CREATE INDEX ix_interop_entidad_lote ON interop_entidad (primer_lote_id);
CREATE INDEX ix_interop_lote_agregado ON interop_lote (institucion, periodo, fuente);
