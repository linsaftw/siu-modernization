package ar.linsaftw.demo.adaptadores.certificados;

import java.util.regex.Pattern;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operacion {@code GET /alumnos/{alumno}/certificados/{certificado}} de guarani_v1.json y guarani_v2.json.
 *
 * <p><b>SINTETICO: NO es la regla real de Guarani.</b> Los specs solo definen la forma de la respuesta
 * ({@code cumple_condiciones} booleano) y no la regla de cumplimiento. Esta implementacion usa una regla
 * inventada para la demo: ids numericos positivos; {@code cumple_condiciones} es {@code true} si el id del
 * certificado es par. Cualquier id no numerico responde 404, como indica el spec para "certificado invalido".
 * No usar para compatibilidad real; reemplazar cuando haya una fuente que defina la regla.
 *
 * <p>Sin cambios de seguridad: la cadena de {@code adaptadores} sigue en permitAll (ADR 0014). Ver el informe
 * del test para el pendiente de autenticacion Basic.
 */
@RestController
class ControladorGuaraniCertificados {

    static final Pattern ID_SINTETICO = Pattern.compile("[1-9][0-9]{0,17}");

    @GetMapping({"/guarani/rest/v1/alumnos/{alumno}/certificados/{certificado}",
            "/guarani/rest/v2/alumnos/{alumno}/certificados/{certificado}"})
    ResponseEntity<AlumnoCertificado> validar(@PathVariable String alumno, @PathVariable String certificado) {
        if (!ID_SINTETICO.matcher(alumno).matches() || !ID_SINTETICO.matcher(certificado).matches()) {
            return ResponseEntity.notFound().build();
        }
        // SINTETICO: regla inventada (ver javadoc de la clase).
        boolean cumple = Long.parseLong(certificado) % 2 == 0;
        return ResponseEntity.ok(new AlumnoCertificado(cumple));
    }
}
