-- Modulo inscripcion (G02 inscripcion idempotente, G03 cupos concurrentes).
-- Todas las tablas llevan institucion_id (tenant). Datos sinteticos unicamente.
-- Rollback: db/rollback/U400__inscripcion_esquema.sql

-- Oferta con cupo. Los cupos se bloquean con SELECT ... FOR UPDATE antes de cualquier cambio.
CREATE TABLE inscripcion_oferta (
    institucion_id  varchar(64)  NOT NULL,
    oferta_id       varchar(64)  NOT NULL,
    codigo          varchar(32)  NOT NULL,
    nombre          varchar(200) NOT NULL,
    cupo_total      integer      NOT NULL,
    cupo_ocupado    integer      NOT NULL DEFAULT 0,
    abierta         boolean      NOT NULL DEFAULT true,
    -- Plazo para dar de baja y reactivar; NULL = sin plazo.
    baja_hasta      timestamptz,
    CONSTRAINT pk_inscripcion_oferta PRIMARY KEY (institucion_id, oferta_id),
    CONSTRAINT ck_inscripcion_oferta_cupo CHECK (cupo_total >= 0 AND cupo_ocupado >= 0 AND cupo_ocupado <= cupo_total)
);

-- Requisitos (correlativas) de una oferta.
CREATE TABLE inscripcion_requisito (
    institucion_id    varchar(64) NOT NULL,
    oferta_id         varchar(64) NOT NULL,
    materia_requerida varchar(32) NOT NULL,
    CONSTRAINT pk_inscripcion_requisito PRIMARY KEY (institucion_id, oferta_id, materia_requerida),
    CONSTRAINT fk_inscripcion_requisito_oferta FOREIGN KEY (institucion_id, oferta_id)
        REFERENCES inscripcion_oferta (institucion_id, oferta_id)
);

-- Materias aprobadas por alumno. Provisional: el dato real es de notas (G06) y se
-- conectara por puerto cuando exista ese modulo (ver docs/swarm/inscripcion-requests.md).
CREATE TABLE inscripcion_materia_aprobada (
    institucion_id varchar(64) NOT NULL,
    alumno_id      varchar(64) NOT NULL,
    materia_codigo varchar(32) NOT NULL,
    CONSTRAINT pk_inscripcion_materia_aprobada PRIMARY KEY (institucion_id, alumno_id, materia_codigo)
);

-- Solicitud/historial de inscripcion. Una sola CONFIRMADA activa por alumno y oferta.
CREATE TABLE inscripcion_solicitud (
    id             uuid         PRIMARY KEY,
    institucion_id varchar(64)  NOT NULL,
    alumno_id      varchar(64)  NOT NULL,
    oferta_id      varchar(64)  NOT NULL,
    estado         varchar(16)  NOT NULL,
    origen         varchar(16)  NOT NULL,
    creada_at      timestamptz  NOT NULL DEFAULT now(),
    cancelada_at   timestamptz,
    CONSTRAINT ck_inscripcion_solicitud_estado CHECK (estado IN ('CONFIRMADA', 'CANCELADA')),
    CONSTRAINT ck_inscripcion_solicitud_origen CHECK (origen IN ('DIRECTA', 'PROMOCION')),
    CONSTRAINT ck_inscripcion_solicitud_baja CHECK ((estado = 'CANCELADA') = (cancelada_at IS NOT NULL)),
    CONSTRAINT fk_inscripcion_solicitud_oferta FOREIGN KEY (institucion_id, oferta_id)
        REFERENCES inscripcion_oferta (institucion_id, oferta_id)
);

CREATE UNIQUE INDEX ux_inscripcion_solicitud_activa
    ON inscripcion_solicitud (institucion_id, alumno_id, oferta_id)
    WHERE estado = 'CONFIRMADA';

CREATE INDEX ix_inscripcion_solicitud_alumno
    ON inscripcion_solicitud (institucion_id, alumno_id, creada_at);

-- Registro de idempotencia por (institucion, alumno, Idempotency-Key). Guarda el hash del
-- cuerpo y el resultado HTTP para reproducir exactamente la misma respuesta.
CREATE TABLE inscripcion_idempotencia (
    institucion_id   varchar(64) NOT NULL,
    alumno_id        varchar(64) NOT NULL,
    clave            varchar(128) NOT NULL,
    hash_cuerpo      char(64)    NOT NULL,
    http_status      integer,
    estado_resultado varchar(16),
    oferta_id        varchar(64),
    solicitud_id     uuid,
    espera_id        bigint,
    posicion_espera  integer,
    creada_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_inscripcion_idempotencia PRIMARY KEY (institucion_id, alumno_id, clave)
);

-- Lista de espera. El orden de atencion es el id (FIFO).
CREATE TABLE inscripcion_lista_espera (
    id             bigserial    PRIMARY KEY,
    institucion_id varchar(64)  NOT NULL,
    oferta_id      varchar(64)  NOT NULL,
    alumno_id      varchar(64)  NOT NULL,
    estado         varchar(16)  NOT NULL,
    creada_at      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ck_inscripcion_espera_estado CHECK (estado IN ('ESPERANDO', 'PROMOVIDO', 'BAJA')),
    CONSTRAINT fk_inscripcion_espera_oferta FOREIGN KEY (institucion_id, oferta_id)
        REFERENCES inscripcion_oferta (institucion_id, oferta_id)
);

CREATE UNIQUE INDEX ux_inscripcion_espera_activa
    ON inscripcion_lista_espera (institucion_id, oferta_id, alumno_id)
    WHERE estado = 'ESPERANDO';

CREATE INDEX ix_inscripcion_espera_orden
    ON inscripcion_lista_espera (institucion_id, oferta_id, estado, id);

-- Recibos durables: contenido persistido y SHA-256 del contenido.
CREATE TABLE inscripcion_recibo (
    id             bigserial    PRIMARY KEY,
    institucion_id varchar(64)  NOT NULL,
    solicitud_id   uuid         NOT NULL REFERENCES inscripcion_solicitud (id),
    alumno_id      varchar(64)  NOT NULL,
    oferta_id      varchar(64)  NOT NULL,
    tipo           varchar(16)  NOT NULL,
    evento_at      timestamptz  NOT NULL,
    contenido      text         NOT NULL,
    sha256         char(64)     NOT NULL,
    CONSTRAINT ck_inscripcion_recibo_tipo CHECK (tipo IN ('INSCRIPCION', 'ANULACION'))
);

CREATE INDEX ix_inscripcion_recibo_solicitud ON inscripcion_recibo (institucion_id, solicitud_id, id);

-- Auditoria de inscripciones (R-01). Append-only: ver V401.
CREATE TABLE inscripcion_auditoria (
    id             bigserial    PRIMARY KEY,
    institucion_id varchar(64)  NOT NULL,
    actor_id       varchar(64)  NOT NULL,
    accion         varchar(32)  NOT NULL,
    solicitud_id   uuid,
    oferta_id      varchar(64),
    detalle        text         NOT NULL,
    creada_at      timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX ix_inscripcion_auditoria_solicitud ON inscripcion_auditoria (institucion_id, solicitud_id);
