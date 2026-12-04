package ar.linsaftw.demo.inscripcion;

import org.springframework.http.HttpStatus;

/** Error de negocio o de protocolo del modulo inscripcion. Se traduce a ProblemDetail. */
public class InscripcionException extends RuntimeException {

	private final HttpStatus estado;
	private final String codigo;

	public InscripcionException(HttpStatus estado, String codigo, String mensaje) {
		super(mensaje);
		this.estado = estado;
		this.codigo = codigo;
	}

	public HttpStatus estado() {
		return estado;
	}

	public String codigo() {
		return codigo;
	}

}
