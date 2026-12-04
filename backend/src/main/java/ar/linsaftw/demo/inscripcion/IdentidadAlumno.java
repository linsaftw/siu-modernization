package ar.linsaftw.demo.inscripcion;

/**
 * Identidad autenticada de un alumno. El principal de la sesion (acceso, G04) debe implementar
 * esta interfaz. El tenant y el alumno salen siempre de aqui, nunca del cuerpo ni de la URL.
 */
public interface IdentidadAlumno {

	String institucionId();

	String alumnoId();

}
