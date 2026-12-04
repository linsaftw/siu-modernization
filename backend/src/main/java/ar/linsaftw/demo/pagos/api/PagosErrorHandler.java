package ar.linsaftw.demo.pagos.api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import ar.linsaftw.demo.pagos.PagosException;

/** Errores del modulo pagos como ProblemDetail (RFC 9457) con codigo estable en la propiedad "codigo". */
@RestControllerAdvice(basePackages = "ar.linsaftw.demo.pagos")
class PagosErrorHandler {

	@ExceptionHandler(PagosException.class)
	ProblemDetail manejar(PagosException e) {
		ProblemDetail pd = ProblemDetail.forStatusAndDetail(e.getStatus(), e.getMessage());
		pd.setTitle(e.getCodigo());
		pd.setProperty("codigo", e.getCodigo());
		return pd;
	}

	@ExceptionHandler(org.springframework.web.bind.MissingRequestHeaderException.class)
	ProblemDetail cabeceraFaltante(org.springframework.web.bind.MissingRequestHeaderException e) {
		ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
				"Falta la cabecera " + e.getHeaderName());
		pd.setTitle("CABECERA_REQUERIDA");
		pd.setProperty("codigo", "CABECERA_REQUERIDA");
		return pd;
	}
}
