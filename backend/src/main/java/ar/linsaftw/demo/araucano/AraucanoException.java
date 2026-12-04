package ar.linsaftw.demo.araucano;

import java.util.List;
import org.springframework.http.HttpStatus;

/** Error accionable del modulo A01: codigo estable, mensaje, accion sugerida y detalle por registro. */
public class AraucanoException extends RuntimeException {

	private static final int MAX_DETALLES = 200;

	private final HttpStatus estado;
	private final String codigo;
	private final String accion;
	private final List<Detalle> errores;

	AraucanoException(HttpStatus estado, String codigo, String mensaje, String accion, List<Detalle> errores) {
		super(mensaje);
		this.estado = estado;
		this.codigo = codigo;
		this.accion = accion;
		this.errores = List.copyOf(errores);
	}

	static AraucanoException solicitud(String codigo, String mensaje, String accion) {
		return new AraucanoException(HttpStatus.BAD_REQUEST, codigo, mensaje, accion, List.of());
	}

	static AraucanoException validacion(List<Detalle> errores) {
		List<Detalle> recorte = errores.size() > MAX_DETALLES ? errores.subList(0, MAX_DETALLES) : errores;
		return new AraucanoException(HttpStatus.UNPROCESSABLE_CONTENT, "ARAU-422-VALIDACION",
				"La fuente tiene " + errores.size() + " error(es) de validación; no se generó ningún archivo (la transacción se revirtió).",
				"Corregir los registros indicados en la fuente del período y reintentar. La generación es idempotente.",
				recorte);
	}

	HttpStatus estado() {
		return estado;
	}

	Respuesta respuesta() {
		return new Respuesta(codigo, getMessage(), accion, errores);
	}

	public record Detalle(Integer archivo, Integer fila, String campo, String codigo, String mensaje, String accion) {
	}

	public record Respuesta(String codigo, String mensaje, String accion, List<Detalle> errores) {
	}
}
