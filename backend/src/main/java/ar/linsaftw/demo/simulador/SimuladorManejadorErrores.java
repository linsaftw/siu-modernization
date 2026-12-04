package ar.linsaftw.demo.simulador;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Errores del simulador como ProblemDetail, acotados a su propio controlador. */
@RestControllerAdvice(assignableTypes = SimuladorControlador.class)
class SimuladorManejadorErrores {

	@ExceptionHandler(SimuladorNoEncontradoException.class)
	ProblemDetail noEncontrado(SimuladorNoEncontradoException ex) {
		return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
	}

	@ExceptionHandler(IllegalArgumentException.class)
	ProblemDetail reglaInvalida(IllegalArgumentException ex) {
		return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
	}

	/** Duplicados (codigo de docente, comision o nombre de escenario) y chequeos de base. */
	@ExceptionHandler(DataIntegrityViolationException.class)
	ProblemDetail conflicto(DataIntegrityViolationException ex) {
		return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
				"el registro entra en conflicto con uno existente o con una regla de integridad");
	}
}
