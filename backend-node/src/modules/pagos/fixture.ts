/**
 * Fixture sintetica del sandbox de pago extranjero (port de sandbox-pasarela-2027.json, version 2027.1).
 * Fuente de verdad en Java: backend/src/main/resources/fixtures/pagos/sandbox-pasarela-2027.json.
 * Datos 100% sinteticos: sin tarjetas ni cobros reales.
 */
export interface OrdenDemo {
  readonly id: string;
  readonly pagadorRef: string;
  readonly institucionCodigo: string;
  readonly concepto: string;
  readonly monto: string;
  readonly moneda: string;
  readonly referencia: string;
}

export interface FixturePagos {
  readonly proveedor: string;
  readonly versionFixture: string;
  readonly monedas: readonly string[];
  /** Tope del sandbox como texto decimal exacto. */
  readonly montoMaximo: string;
  readonly cuentas: { readonly bancoPuente: string; readonly ingresos: string };
  readonly ordenesDemo: readonly OrdenDemo[];
}

export const FIXTURE_PAGOS: FixturePagos = {
  proveedor: 'SANDBOX-PAY-GLOBAL',
  versionFixture: '2027.1',
  monedas: ['USD', 'EUR'],
  montoMaximo: '5000.00',
  cuentas: { bancoPuente: '1.1.2.01', ingresos: '4.1.9.01' },
  ordenesDemo: [
    {
      id: '00000000-2027-4e01-8000-000000000001',
      pagadorRef: 'alumno-demo-01',
      institucionCodigo: 'UNIV-DEMO-A',
      concepto: 'Arancel de certificado (demo)',
      monto: '45.00',
      moneda: 'USD',
      referencia: 'PAG-DEMO2027000001',
    },
    {
      id: '00000000-2027-4e01-8000-000000000002',
      pagadorRef: 'alumno-demo-02',
      institucionCodigo: 'UNIV-DEMO-A',
      concepto: 'Inscripcion a curso internacional (demo)',
      monto: '120.50',
      moneda: 'EUR',
      referencia: 'PAG-DEMO2027000002',
    },
    {
      id: '00000000-2027-4e01-8000-000000000003',
      pagadorRef: 'alumno-demo-03',
      institucionCodigo: 'UNIV-DEMO-B',
      concepto: 'Duplicado de constancia (demo)',
      monto: '10.00',
      moneda: 'USD',
      referencia: 'PAG-DEMO2027000003',
    },
  ],
};
