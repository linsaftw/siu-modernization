package ar.linsaftw.demo.acceso;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Traduce errores de acceso a respuestas con codigo estable y sin detalles internos ni stack traces. */
@RestControllerAdvice(assignableTypes = ControladorAcceso.class)
class ErroresAcceso {

    record ErrorAcceso(String codigo, String mensaje) {
    }

    @ExceptionHandler(AccesoException.class)
    ResponseEntity<ErrorAcceso> manejar(AccesoException e) {
        ResponseEntity.BodyBuilder respuesta = ResponseEntity.status(e.estado());
        if (e.reintentarSegundos() != null) {
            respuesta.header(HttpHeaders.RETRY_AFTER, String.valueOf(e.reintentarSegundos()));
        }
        return respuesta.body(new ErrorAcceso(e.codigo(), e.getMessage()));
    }
}
