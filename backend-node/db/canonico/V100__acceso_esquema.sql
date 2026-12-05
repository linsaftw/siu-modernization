-- G04 Acceso: esquema de cuentas, recuperacion, limites de tasa y auditoria.
-- Solo datos sinteticos. Correos restringidos a dominio .example (reservado).
-- Rollback: db/rollback/U100__acceso_esquema.sql

CREATE TABLE acc_institucion (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      varchar(40)  NOT NULL UNIQUE,
    nombre      varchar(160) NOT NULL,
    creada_en   timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE acc_usuario (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institucion_id  bigint       NOT NULL REFERENCES acc_institucion (id),
    usuario         varchar(64)  NOT NULL UNIQUE CHECK (usuario = lower(usuario)),
    correo          varchar(254) NOT NULL CHECK (correo LIKE '%@%.example'),
    nombre_visible  varchar(120) NOT NULL,
    rol             varchar(16)  NOT NULL CHECK (rol IN ('ALUMNO', 'DOCENTE', 'ADMIN', 'ANALISTA')),
    clave_hash      varchar(100) NOT NULL,
    activo          boolean      NOT NULL DEFAULT true,
    creado_en       timestamptz  NOT NULL DEFAULT now(),
    actualizado_en  timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX acc_usuario_institucion_rol_idx ON acc_usuario (institucion_id, rol);

-- Solo se guarda el hash SHA-256 del token; el token en claro nunca se persiste.
CREATE TABLE acc_token_recuperacion (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  bigint      NOT NULL REFERENCES acc_usuario (id),
    token_hash  char(64)    NOT NULL UNIQUE,
    creado_en   timestamptz NOT NULL DEFAULT now(),
    expira_en   timestamptz NOT NULL,
    usado_en    timestamptz NULL,
    CHECK (expira_en > creado_en)
);

CREATE INDEX acc_token_usuario_activo_idx ON acc_token_recuperacion (usuario_id) WHERE usado_en IS NULL;

-- Correo simulado: buzon sintetico donde se entrega el enlace de recuperacion en el demo.
CREATE TABLE acc_buzon_simulado (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id    bigint       NOT NULL REFERENCES acc_usuario (id),
    destinatario  varchar(254) NOT NULL CHECK (destinatario LIKE '%@%.example'),
    asunto        varchar(160) NOT NULL,
    cuerpo        text         NOT NULL,
    creado_en     timestamptz  NOT NULL DEFAULT now()
);

-- Contadores de ventana fija para rate limit. La clave es "accion:" + sha256(valor).
CREATE TABLE acc_limite_tasa (
    clave           varchar(100) PRIMARY KEY,
    ventana_inicio  timestamptz NOT NULL,
    conteo          integer     NOT NULL CHECK (conteo > 0)
);

-- Auditoria append-only: sin actor PII ni tokens.
CREATE TABLE acc_auditoria (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institucion_id  bigint NULL REFERENCES acc_institucion (id),
    usuario_id      bigint NULL REFERENCES acc_usuario (id),
    evento          varchar(48) NOT NULL,
    resultado       varchar(16) NOT NULL,
    creado_en       timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION acc_auditoria_solo_insercion() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'acc_auditoria es append-only: UPDATE, DELETE y TRUNCATE no permitidos';
END;
$$;

CREATE TRIGGER acc_auditoria_inmutable
    BEFORE UPDATE OR DELETE ON acc_auditoria
    FOR EACH ROW EXECUTE FUNCTION acc_auditoria_solo_insercion();

CREATE TRIGGER acc_auditoria_sin_truncate
    BEFORE TRUNCATE ON acc_auditoria
    FOR EACH STATEMENT EXECUTE FUNCTION acc_auditoria_solo_insercion();
