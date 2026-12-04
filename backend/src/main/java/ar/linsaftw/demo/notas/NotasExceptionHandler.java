package ar.linsaftw.demo.notas;

import java.net.URI;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Errores del modulo notas como ProblemDetail (RFC 9457) con campo {@code codigo} estable. */
@RestControllerAdvice(assignableTypes = NotasController.class)
public class NotasExceptionHandler {

	@ExceptionHandler(NotasException.class)
	public ResponseEntity<ProblemDetail> manejarNotas(NotasException error) {
		ProblemDetail detalle = ProblemDetail.forStatusAndDetail(error.getStatus(), error.getMessage());
		detalle.setType(URI.create("urn:demo:notas:" + error.getCodigo().toLowerCase().replace('_', '-')));
		detalle.setTitle(error.getStatus().getReasonPhrase());
		detalle.setProperty("codigo", error.getCodigo());
		return ResponseEntity.status(error.getStatus()).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(detalle);
	}

	/** Carrera de unicidad (dos pedidos crean lo mismo a la vez): conflicto, no 500. */
	@ExceptionHandler(DataIntegrityViolationException.class)
	public ResponseEntity<ProblemDetail> manejarDuplicado(DataIntegrityViolationException error) {
		ProblemDetail detalle = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
				"El recurso ya existe: otro pedido lo creo a la vez.");
		detalle.setTitle(HttpStatus.CONFLICT.getReasonPhrase());
		detalle.setProperty("codigo", "DUPLICADO_CONCURRENTE");
		return ResponseEntity.status(HttpStatus.CONFLICT).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(detalle);
	}

	@ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
	public ResponseEntity<ProblemDetail> manejarSolicitudMalformada(Exception error) {
		ProblemDetail detalle = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
				"La solicitud no se pudo leer o contiene un parametro invalido.");
		detalle.setTitle(HttpStatus.BAD_REQUEST.getReasonPhrase());
		detalle.setProperty("codigo", "SOLICITUD_INVALIDA");
		return ResponseEntity.badRequest().contentType(MediaType.APPLICATION_PROBLEM_JSON).body(detalle);
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ProblemDetail> manejarValidacion(MethodArgumentNotValidException error) {
		ProblemDetail detalle = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
				"La solicitud no cumple las validaciones.");
		detalle.setTitle(HttpStatus.BAD_REQUEST.getReasonPhrase());
		detalle.setProperty("codigo", "VALIDACION");
		List<String> campos = error.getBindingResult().getFieldErrors().stream()
				.map(FieldError::getField)
				.distinct()
				.toList();
		detalle.setProperty("campos", campos);
		return ResponseEntity.badRequest().contentType(MediaType.APPLICATION_PROBLEM_JSON).body(detalle);
	}
}
