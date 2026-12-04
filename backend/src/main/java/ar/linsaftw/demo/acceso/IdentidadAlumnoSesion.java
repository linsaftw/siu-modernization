package ar.linsaftw.demo.acceso;

import ar.linsaftw.demo.inscripcion.IdentidadAlumno;
import ar.linsaftw.demo.inscripcion.InscripcionException;
import ar.linsaftw.demo.inscripcion.ProveedorIdentidadAlumno;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Traduce el principal de la sesion (acceso) a la identidad de inscripcion. El tenant es el codigo de
 * la institucion (acc_institucion.codigo, p. ej. INST-SINT-A) y el alumno es el usuario de acceso, que
 * es unico y estable. Solo el rol ALUMNO pasa; cualquier otro rol autenticado recibe 403.
 */
@Component
class IdentidadAlumnoSesion implements ProveedorIdentidadAlumno {

    private final RepositorioAcceso repositorio;

    IdentidadAlumnoSesion(RepositorioAcceso repositorio) {
        this.repositorio = repositorio;
    }

    @Override
    public Optional<IdentidadAlumno> desde(Object principal) {
        if (!(principal instanceof PrincipalAcceso sesion)) {
            return Optional.empty();
        }
        if (sesion.rol() != Rol.ALUMNO) {
            throw new InscripcionException(HttpStatus.FORBIDDEN, "rol_no_alumno",
                    "Solo un alumno puede operar inscripciones.");
        }
        return repositorio.institucionCodigoPorId(sesion.institucionId())
                .map(codigo -> new Identidad(codigo, sesion.usuario()));
    }

    private record Identidad(String institucionId, String alumnoId) implements IdentidadAlumno {
    }
}
