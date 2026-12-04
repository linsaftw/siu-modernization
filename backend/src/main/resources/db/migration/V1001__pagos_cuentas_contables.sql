-- E01 pagos: plan de cuentas minimo del sandbox (codigos sinteticos de demo).

CREATE TABLE pago_cuenta_contable (
    codigo       VARCHAR(20)  PRIMARY KEY,
    nombre       VARCHAR(120) NOT NULL,
    naturaleza   VARCHAR(10)  NOT NULL CHECK (naturaleza IN ('DEUDORA', 'ACREEDORA'))
);

INSERT INTO pago_cuenta_contable (codigo, nombre, naturaleza) VALUES
    ('1.1.2.01', 'Banco sandbox (cuenta puente, demo)', 'DEUDORA'),
    ('4.1.9.01', 'Ingresos por pagos extranjeros (demo)', 'ACREEDORA');

ALTER TABLE pago_asiento_linea
    ADD CONSTRAINT fk_pago_asiento_linea_cuenta
    FOREIGN KEY (cuenta_codigo) REFERENCES pago_cuenta_contable (codigo);
