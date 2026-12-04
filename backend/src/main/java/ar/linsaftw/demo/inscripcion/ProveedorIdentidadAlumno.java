package ar.linsaftw.demo.inscripcion;

import java.util.Optional;

/**
 * Puente entre el principal de la sesion (acceso) y {@link IdentidadAlumno}. Inscripcion no conoce
 * los tipos de acceso: el modulo acceso registra la implementacion. Devuelve vacio si el principal
 * no es una sesion de usuario; lanza 403 si la sesion existe pero el rol no es ALUMNO.
 */
public interface ProveedorIdentidadAlumno {

	Optional<IdentidadAlumno> desde(Object principal);

}
