package ar.linsaftw.demo.notas;

import org.springframework.http.HttpStatus;

/** Error de dominio del modulo notas; el manejador lo traduce a ProblemDetail con campo {@code codigo}. */
public class NotasException extends RuntimeException {

	private final HttpStatus status;
	private final String codigo;

	private NotasException(HttpStatus status, String codigo, String mensaje) {
		super(mensaje);
		this.status = status;
		this.codigo = codigo;
	}

	public static NotasException de(HttpStatus status, String codigo, String mensaje) {
		return new NotasException(status, codigo, mensaje);
	}

	public HttpStatus getStatus() {
		return status;
	}

	public String getCodigo() {
		return codigo;
	}
}
