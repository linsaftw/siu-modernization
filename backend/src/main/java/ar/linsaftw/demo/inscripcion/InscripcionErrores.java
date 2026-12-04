package ar.linsaftw.demo.inscripcion;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Errores del modulo inscripcion como ProblemDetail (RFC 9457), sin stack trace. */
@RestControllerAdvice(assignableTypes = InscripcionController.class)
class InscripcionErrores {

	@ExceptionHandler(InscripcionException.class)
	ResponseEntity<ProblemDetail> manejar(InscripcionException error) {
		ProblemDetail problema = ProblemDetail.forStatusAndDetail(error.estado(), error.getMessage());
		problema.setTitle(error.codigo());
		problema.setProperty("codigo", error.codigo());
		ResponseEntity.BodyBuilder respuesta = ResponseEntity.status(error.estado())
			.contentType(MediaType.APPLICATION_PROBLEM_JSON);
		if (error.estado() == HttpStatus.SERVICE_UNAVAILABLE) {
			respuesta.header(HttpHeaders.RETRY_AFTER, "2");
		}
		return respuesta.body(problema);
	}

}
