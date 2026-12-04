-- Rollback de V602: vuelve a los catalogos globales de V600 (sin institucion). Las filas con tenant se borran.
DELETE FROM araucano_exportacion;
DELETE FROM araucano_fuente_registro;
DELETE FROM araucano_titulo;
DELETE FROM araucano_institucion;

ALTER TABLE araucano_titulo DROP CONSTRAINT araucano_titulo_pk;
ALTER TABLE araucano_titulo DROP COLUMN institucion;
ALTER TABLE araucano_titulo ADD CONSTRAINT araucano_titulo_pkey PRIMARY KEY (codigo);

ALTER TABLE araucano_institucion DROP CONSTRAINT araucano_institucion_pk;
ALTER TABLE araucano_institucion DROP COLUMN institucion;
ALTER TABLE araucano_institucion ADD CONSTRAINT araucano_institucion_pkey PRIMARY KEY (codigo);
