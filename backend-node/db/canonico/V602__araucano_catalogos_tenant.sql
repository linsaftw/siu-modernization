-- V602 (rango araucano 600-699): catalogos de instituciones y titulos por tenant (acc_institucion.codigo de la sesion).
-- Antes eran globales. Las filas existentes son solo de demo sintetica (siembra y catalogo de prueba), sin tenant asignable:
-- se borran antes de agregar la columna; la siembra y el catalogo se recargan por tenant.
-- Rollback: backend/src/main/resources/db/rollback/U602__araucano_catalogos_tenant.sql

DELETE FROM araucano_exportacion;
DELETE FROM araucano_fuente_registro;
DELETE FROM araucano_titulo;
DELETE FROM araucano_institucion;

ALTER TABLE araucano_institucion DROP CONSTRAINT araucano_institucion_pkey;
ALTER TABLE araucano_institucion
    ADD COLUMN institucion varchar(32) NOT NULL CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_institucion ADD CONSTRAINT araucano_institucion_pk PRIMARY KEY (institucion, codigo);

ALTER TABLE araucano_titulo DROP CONSTRAINT araucano_titulo_pkey;
ALTER TABLE araucano_titulo
    ADD COLUMN institucion varchar(32) NOT NULL CHECK (institucion ~ '^[A-Za-z0-9-]{1,32}$');
ALTER TABLE araucano_titulo ADD CONSTRAINT araucano_titulo_pk PRIMARY KEY (institucion, codigo);
