-- V600 (rango araucano 600-699): catalogos A01, fuente sintetica por periodo y exportaciones.
-- Layout de archivos 0,1,2,3,13: PROVISIONAL-V0, no verificado contra manual SIU-Araucano (ver docs/swarm/araucano-requests.md).
-- Rollback: backend/db/rollback/U600__araucano_catalogos_exportacion.sql

CREATE TABLE araucano_institucion (
    codigo          varchar(16)  PRIMARY KEY CHECK (codigo ~ '^[A-Za-z0-9]{1,16}$'),
    nombre          varchar(160) NOT NULL CHECK (btrim(nombre) <> ''),
    activa          boolean      NOT NULL DEFAULT true,
    actualizado_en  timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE araucano_titulo (
    codigo          varchar(16)  PRIMARY KEY CHECK (codigo ~ '^[A-Za-z0-9]{1,16}$'),
    nombre          varchar(200) NOT NULL CHECK (btrim(nombre) <> ''),
    activo          boolean      NOT NULL DEFAULT true,
    actualizado_en  timestamptz  NOT NULL DEFAULT now()
);

-- Fuente por periodo. Solo admite filas sinteticas (origen fijo) y alumno_id con patron sintetico.
CREATE TABLE araucano_fuente_registro (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    periodo_anio        integer     NOT NULL CHECK (periodo_anio BETWEEN 1900 AND 2999),
    archivo             smallint    NOT NULL CHECK (archivo IN (0, 1, 2, 3, 13)),
    alumno_id           varchar(16) NOT NULL CHECK (alumno_id ~ '^ALU-[0-9]{6}$'),
    seq                 integer     NOT NULL CHECK (seq >= 1),
    codigo_titulo       varchar(16),
    anio_ingreso        integer,
    fecha_egreso        date,
    forma_ingreso       varchar(32),
    unidad_academica    varchar(16),
    dependencia_ingreso varchar(16),
    dependencia_egreso  varchar(16),
    tipo                varchar(40),
    fecha               date,
    codigo_actividad    varchar(32),
    anio_cursada        integer,
    dependencia_cursada varchar(16),
    origen              varchar(16) NOT NULL DEFAULT 'SINTETICO' CHECK (origen = 'SINTETICO'),
    CONSTRAINT araucano_fuente_unica UNIQUE (periodo_anio, archivo, alumno_id, seq)
);

-- Una fila por (periodo, archivo, layout, codificacion). Solo se persiste al completarse la generacion.
CREATE TABLE araucano_exportacion (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    periodo_anio    integer     NOT NULL,
    archivo         smallint    NOT NULL CHECK (archivo IN (0, 1, 2, 3, 13)),
    layout_version  varchar(32) NOT NULL,
    codificacion    varchar(16) NOT NULL,
    registros       integer,
    sha256          char(64),
    contenido       bytea,
    completado_en   timestamptz,
    CONSTRAINT araucano_export_unica UNIQUE (periodo_anio, archivo, layout_version, codificacion),
    CONSTRAINT araucano_export_completa CHECK (
        contenido IS NULL
        OR (sha256 IS NOT NULL AND registros IS NOT NULL AND completado_en IS NOT NULL)
    )
);
