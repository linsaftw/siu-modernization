package ar.linsaftw.demo.araucano;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = AraucanoController.class)
class AraucanoExceptionHandler {

	@ExceptionHandler(AraucanoException.class)
	ResponseEntity<AraucanoException.Respuesta> handle(AraucanoException e) {
		return ResponseEntity.status(e.estado()).body(e.respuesta());
	}
}
