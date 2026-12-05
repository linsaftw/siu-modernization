-- Notificaciones Guarani compat (pagos y morosos). Idempotente por (tenant, tipo, clave): repetir la misma clave actualiza la fila, no la duplica.
CREATE TABLE IF NOT EXISTS compat_notificaciones (
    tenant_id   TEXT        NOT NULL,
    tipo        TEXT        NOT NULL CHECK (tipo IN ('pago', 'moroso')),
    clave       TEXT        NOT NULL,
    datos       JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, tipo, clave)
);
