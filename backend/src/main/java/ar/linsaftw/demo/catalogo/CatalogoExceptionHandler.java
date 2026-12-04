package ar.linsaftw.demo.catalogo;

import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Traduce errores de dominio del catalogo a ProblemDetail (RFC 9457). Acotado al paquete catalogo. */
@RestControllerAdvice(basePackageClasses = CatalogoException.class)
public class CatalogoExceptionHandler {

	@ExceptionHandler(CatalogoException.class)
	public ProblemDetail manejar(CatalogoException e) {
		ProblemDetail pd = ProblemDetail.forStatusAndDetail(e.getEstado(), e.getMessage());
		pd.setTitle(e.getTitulo());
		return pd;
	}
}
