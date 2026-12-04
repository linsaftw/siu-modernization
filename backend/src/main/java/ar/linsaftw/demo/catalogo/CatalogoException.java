package ar.linsaftw.demo.catalogo;

import org.springframework.http.HttpStatus;

/** Error de dominio del catalogo; el manejador lo traduce a ProblemDetail (RFC 9457). */
public class CatalogoException extends RuntimeException {

	private final HttpStatus estado;
	private final String titulo;

	public CatalogoException(HttpStatus estado, String titulo, String detalle) {
		super(detalle);
		this.estado = estado;
		this.titulo = titulo;
	}

	public HttpStatus getEstado() {
		return estado;
	}

	public String getTitulo() {
		return titulo;
	}

	static CatalogoException noEncontrado(String entidad, Object id) {
		return new CatalogoException(HttpStatus.NOT_FOUND, "No encontrado", entidad + " " + id + " no existe");
	}

	static CatalogoException conflicto(String detalle) {
		return new CatalogoException(HttpStatus.CONFLICT, "Conflicto", detalle);
	}

	static CatalogoException solicitudInvalida(String detalle) {
		return new CatalogoException(HttpStatus.BAD_REQUEST, "Solicitud invalida", detalle);
	}

	static CatalogoException prohibido(String detalle) {
		return new CatalogoException(HttpStatus.FORBIDDEN, "Prohibido", detalle);
	}

	static CatalogoException reglaDeNegocio(String detalle) {
		return new CatalogoException(HttpStatus.UNPROCESSABLE_CONTENT, "Regla de negocio", detalle);
	}
}
