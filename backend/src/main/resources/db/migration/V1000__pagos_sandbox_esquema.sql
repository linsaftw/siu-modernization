-- E01 pagos: sandbox de pago extranjero (datos 100% sinteticos, sin tarjetas ni cobros reales).
-- Montos en NUMERIC(14,2) (BigDecimal en Java). Tiempos en timestamptz UTC.

CREATE TABLE pago_orden (
    id                  UUID         PRIMARY KEY,
    pagador_ref         VARCHAR(64)  NOT NULL,
    institucion_codigo  VARCHAR(16)  NOT NULL,
    concepto            VARCHAR(200) NOT NULL,
    monto               NUMERIC(14,2) NOT NULL CHECK (monto > 0 AND monto <= 5000.00),
    moneda              CHAR(3)      NOT NULL CHECK (moneda IN ('USD', 'EUR')),
    estado              VARCHAR(16)  NOT NULL CHECK (estado IN ('PENDIENTE', 'ACREDITADA', 'RECHAZADA')),
    referencia          VARCHAR(40)  NOT NULL,
    idempotency_key     VARCHAR(64)  NOT NULL,
    huella_solicitud    CHAR(64)     NOT NULL,
    creado_en           TIMESTAMPTZ  NOT NULL,
    actualizado_en      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_pago_orden_referencia UNIQUE (referencia),
    CONSTRAINT uq_pago_orden_idempotencia UNIQUE (pagador_ref, idempotency_key)
);

-- Evento entrante del proveedor sandbox. event_id es la clave de idempotencia (T-04).
CREATE TABLE pago_evento_proveedor (
    event_id        VARCHAR(64)  PRIMARY KEY,
    orden_id        UUID         REFERENCES pago_orden (id),
    tipo            VARCHAR(32)  NOT NULL,
    referencia      VARCHAR(40)  NOT NULL,
    monto           NUMERIC(14,2) NOT NULL,
    moneda          CHAR(3)      NOT NULL,
    resultado       VARCHAR(32)  NOT NULL,
    payload_sha256  CHAR(64)     NOT NULL,
    recibido_en     TIMESTAMPTZ  NOT NULL
);

CREATE INDEX ix_pago_evento_orden ON pago_evento_proveedor (orden_id);

-- Asiento contable de una orden acreditada: exactamente uno por orden y por evento.
CREATE TABLE pago_asiento (
    id          UUID         PRIMARY KEY,
    orden_id    UUID         NOT NULL REFERENCES pago_orden (id),
    evento_id   VARCHAR(64)  NOT NULL REFERENCES pago_evento_proveedor (event_id),
    fecha       DATE         NOT NULL,
    moneda      CHAR(3)      NOT NULL,
    monto       NUMERIC(14,2) NOT NULL CHECK (monto > 0),
    creado_en   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_pago_asiento_orden UNIQUE (orden_id),
    CONSTRAINT uq_pago_asiento_evento UNIQUE (evento_id)
);

-- Partida doble: cada linea tiene debe o haber (no ambos ni ninguno).
CREATE TABLE pago_asiento_linea (
    asiento_id      UUID         NOT NULL REFERENCES pago_asiento (id),
    numero_linea    SMALLINT     NOT NULL CHECK (numero_linea > 0),
    cuenta_codigo   VARCHAR(20)  NOT NULL,
    debe            NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (debe >= 0),
    haber           NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (haber >= 0),
    PRIMARY KEY (asiento_id, numero_linea),
    CONSTRAINT ck_pago_asiento_linea_lado CHECK ((debe = 0) <> (haber = 0))
);

-- Documento demo de confirmacion. Se guarda el hash del contenido canonico para verificar regeneracion (R-02).
CREATE TABLE pago_documento (
    orden_id     UUID         PRIMARY KEY REFERENCES pago_orden (id),
    numero       VARCHAR(48)  NOT NULL,
    sha256       CHAR(64)     NOT NULL,
    emitido_en   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_pago_documento_numero UNIQUE (numero)
);
