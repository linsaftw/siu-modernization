/**
 * Port de IdentidadAlumnoSesion.java: traduce el principal de la sesion a la identidad de inscripcion.
 * Solo el rol ALUMNO pasa; otro rol autenticado recibe 403 con codigo rol_no_alumno.
 * Sin principal devuelve undefined: inscripcion responde 401 sin_identidad_alumno.
 */
import { InscripcionError } from '../inscripcion/errores.js';
import type { IdentidadAlumno } from '../inscripcion/servicio.js';
import type { PrincipalAcceso } from '../../platform/auth/principal.js';

export function identidadAlumnoDesde(principal: PrincipalAcceso | undefined): IdentidadAlumno | undefined {
  if (principal === undefined) {
    return undefined;
  }
  if (principal.rol !== 'ALUMNO') {
    throw new InscripcionError(403, 'rol_no_alumno', 'Solo un alumno puede operar inscripciones.');
  }
  return { institucionId: principal.institucionCodigo, alumnoId: principal.usuario };
}
