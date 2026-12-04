package ar.linsaftw.demo.pagos;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Fixture sintetica del sandbox (src/main/resources/fixtures/pagos). Fuente de verdad de monedas, tope y cuentas. */
public record PagosFixture(
		String proveedor,
		String versionFixture,
		List<String> monedas,
		BigDecimal montoMaximo,
		Cuentas cuentas,
		List<OrdenDemo> ordenesDemo) {

	public record Cuentas(String bancoPuente, String ingresos) {
	}

	public record OrdenDemo(
			UUID id,
			String pagadorRef,
			String institucionCodigo,
			String concepto,
			BigDecimal monto,
			String moneda,
			String referencia) {
	}
}
