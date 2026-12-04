package ar.linsaftw.demo.pagos.dominio;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Orden de pago del sandbox. Sin datos de tarjeta: solo referencia sintetica del pagador. */
public record OrdenPago(
		UUID id,
		String pagadorRef,
		String institucionCodigo,
		String concepto,
		BigDecimal monto,
		String moneda,
		Estado estado,
		String referencia,
		String huellaSolicitud,
		Instant creadoEn,
		Instant actualizadoEn) {

	public enum Estado {
		PENDIENTE,
		ACREDITADA,
		RECHAZADA
	}

	public OrdenPago conEstado(Estado nuevo) {
		return new OrdenPago(id, pagadorRef, institucionCodigo, concepto, monto, moneda, nuevo, referencia,
				huellaSolicitud, creadoEn, actualizadoEn);
	}
}
