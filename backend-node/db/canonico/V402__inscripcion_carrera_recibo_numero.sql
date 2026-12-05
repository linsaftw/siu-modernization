-- Modulo inscripcion: carrera por oferta y numero de recibo legible por institucion.
-- Rollback: db/rollback/U402__inscripcion_carrera_recibo_numero.sql
-- Datos sinteticos unicamente.

-- Catalogo minimo de carreras por institucion (el dato real vive en el modulo catalogo).
CREATE TABLE inscripcion_carrera (
    institucion_id varchar(64)  NOT NULL,
    carrera_id     varchar(32)  NOT NULL,
    nombre         varchar(200) NOT NULL,
    CONSTRAINT pk_inscripcion_carrera PRIMARY KEY (institucion_id, carrera_id)
);

INSERT INTO inscripcion_carrera (institucion_id, carrera_id, nombre) VALUES
    ('INST-SINT-A', 'TDS', 'Tecnicatura en Desarrollo de Software (sintetica)'),
    ('INST-SINT-B', 'TDS', 'Tecnicatura en Desarrollo de Software (sintetica)');

-- Cada oferta pertenece a una carrera. Las ofertas existentes quedan en TDS.
-- Sin FK compuesta a inscripcion_carrera: el catalogo de carreras es de otro modulo y las
-- instituciones de prueba no tienen fila en el catalogo. La carrera se valida en el servicio.
ALTER TABLE inscripcion_oferta ADD COLUMN carrera_id varchar(32) NOT NULL DEFAULT 'TDS';

CREATE INDEX ix_inscripcion_oferta_carrera ON inscripcion_oferta (institucion_id, carrera_id, codigo, oferta_id);

-- Numero de recibo REC-<anio>-<6 digitos>: secuencia por (institucion, anio) sin huecos.
-- La fila de secuencia se bloquea con INSERT ... ON CONFLICT DO UPDATE dentro de la transaccion
-- de la inscripcion; un rollback deshace el incremento, asi que no quedan huecos.
CREATE TABLE inscripcion_secuencia_recibo (
    institucion_id varchar(64) NOT NULL,
    anio           integer     NOT NULL,
    ultimo         bigint      NOT NULL DEFAULT 0,
    CONSTRAINT pk_inscripcion_secuencia_recibo PRIMARY KEY (institucion_id, anio),
    CONSTRAINT ck_inscripcion_secuencia_recibo_ultimo CHECK (ultimo >= 0)
);

ALTER TABLE inscripcion_recibo ADD COLUMN numero_recibo varchar(24);

-- Backfill de recibos existentes en orden de emision (id) por institucion y anio UTC.
UPDATE inscripcion_recibo r
SET numero_recibo = 'REC-' || s.anio || '-' || lpad(s.n::text, 6, '0')
FROM (
    SELECT id,
           extract(year FROM evento_at AT TIME ZONE 'UTC')::integer AS anio,
           row_number() OVER (PARTITION BY institucion_id, extract(year FROM evento_at AT TIME ZONE 'UTC')
                              ORDER BY id) AS n
    FROM inscripcion_recibo
) s
WHERE s.id = r.id;

INSERT INTO inscripcion_secuencia_recibo (institucion_id, anio, ultimo)
SELECT institucion_id, extract(year FROM evento_at AT TIME ZONE 'UTC')::integer, count(*)
FROM inscripcion_recibo
GROUP BY institucion_id, extract(year FROM evento_at AT TIME ZONE 'UTC')::integer;

ALTER TABLE inscripcion_recibo ALTER COLUMN numero_recibo SET NOT NULL;
ALTER TABLE inscripcion_recibo ADD CONSTRAINT ux_inscripcion_recibo_numero UNIQUE (institucion_id, numero_recibo);

-- La idempotencia guarda el numero para que el replay devuelva el mismo recibo.
ALTER TABLE inscripcion_idempotencia ADD COLUMN numero_recibo varchar(24);
