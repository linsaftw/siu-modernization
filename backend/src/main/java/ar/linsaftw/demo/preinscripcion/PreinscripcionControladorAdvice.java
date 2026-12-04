package ar.linsaftw.demo.preinscripcion;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Traduce los errores del módulo a respuestas problem+json con códigos estables. */
@RestControllerAdvice(basePackageClasses = PreinscripcionControlador.class)
class PreinscripcionControladorAdvice {

    @ExceptionHandler(PreinscripcionErrores.NoAutenticada.class)
    ResponseEntity<ProblemDetail> noAutenticada(PreinscripcionErrores.NoAutenticada e) {
        return respuesta(HttpStatus.UNAUTHORIZED, "No autenticado", e.getMessage());
    }

    /** Mismo 404 para inexistente y ajeno: no se revela si el borrador existe. */
    @ExceptionHandler(PreinscripcionErrores.NoEncontrada.class)
    ResponseEntity<ProblemDetail> noEncontrada(PreinscripcionErrores.NoEncontrada e) {
        return respuesta(HttpStatus.NOT_FOUND, "No encontrado", e.getMessage());
    }

    @ExceptionHandler(PreinscripcionErrores.VersionDesactualizada.class)
    ResponseEntity<ProblemDetail> versionDesactualizada(PreinscripcionErrores.VersionDesactualizada e) {
        ProblemDetail problema = problema(HttpStatus.CONFLICT, "Versión desactualizada", e.getMessage());
        problema.setProperty("versionActual", e.versionActual());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problema);
    }

    @ExceptionHandler(PreinscripcionErrores.Conflicto.class)
    ResponseEntity<ProblemDetail> conflicto(PreinscripcionErrores.Conflicto e) {
        return respuesta(HttpStatus.CONFLICT, "Conflicto", e.getMessage());
    }

    /** Respaldo de los índices únicos (envío doble en carrera): también es un conflicto, no un 500. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> integridad(DataIntegrityViolationException e) {
        return respuesta(HttpStatus.CONFLICT, "Conflicto",
                "Ya existe una preinscripción para este período y programa.");
    }

    @ExceptionHandler(PreinscripcionErrores.Validacion.class)
    ResponseEntity<ProblemDetail> validacion(PreinscripcionErrores.Validacion e) {
        ProblemDetail problema = problema(HttpStatus.UNPROCESSABLE_CONTENT, "Datos inválidos", e.getMessage());
        problema.setProperty("errores", e.errores());
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_CONTENT).body(problema);
    }

    private static ResponseEntity<ProblemDetail> respuesta(HttpStatus estado, String titulo, String detalle) {
        return ResponseEntity.status(estado).body(problema(estado, titulo, detalle));
    }

    private static ProblemDetail problema(HttpStatus estado, String titulo, String detalle) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(estado, detalle);
        problema.setTitle(titulo);
        return problema;
    }
}
