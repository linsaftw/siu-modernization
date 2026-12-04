package ar.linsaftw.demo.notas;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;

/**
 * Actor resuelto desde Spring Security. Contrato provisional (ver docs/swarm/notas-requests.md):
 * roles como autoridades {@code ROLE_<ROL>} y tenant como autoridad {@code INSTITUCION_<uuid>}.
 * Sin tenant o sin rol no hay acceso: nunca se confia en campos enviados por el cliente.
 */
public record NotasActor(String id, UUID institucionId, Set<String> roles) {

	public static final String ROL_ADMIN = "ADMIN";
	public static final String ROL_DOCENTE = "DOCENTE";
	public static final String ROL_ALUMNO = "ALUMNO";

	private static final String PREFIJO_ROL = "ROLE_";
	private static final String PREFIJO_INSTITUCION = "INSTITUCION_";

	public static NotasActor desde(Authentication autenticacion) {
		if (autenticacion == null || !autenticacion.isAuthenticated()) {
			throw NotasException.de(HttpStatus.UNAUTHORIZED, "NO_AUTENTICADO", "Se requiere sesion autenticada.");
		}
		UUID institucion = null;
		Set<String> roles = new HashSet<>();
		for (GrantedAuthority autoridad : autenticacion.getAuthorities()) {
			String valor = autoridad.getAuthority();
			if (valor.startsWith(PREFIJO_ROL)) {
				roles.add(valor.substring(PREFIJO_ROL.length()));
			} else if (valor.startsWith(PREFIJO_INSTITUCION)) {
				try {
					institucion = UUID.fromString(valor.substring(PREFIJO_INSTITUCION.length()));
				} catch (IllegalArgumentException invalido) {
					throw NotasException.de(HttpStatus.FORBIDDEN, "INSTITUCION_INVALIDA", "Tenant de sesion invalido.");
				}
			}
		}
		if (institucion == null) {
			throw NotasException.de(HttpStatus.FORBIDDEN, "SIN_INSTITUCION", "La sesion no tiene institucion asociada.");
		}
		return new NotasActor(autenticacion.getName(), institucion, Set.copyOf(roles));
	}

	public boolean tiene(String... rolesPermitidos) {
		for (String rol : rolesPermitidos) {
			if (roles.contains(rol)) {
				return true;
			}
		}
		return false;
	}

	/** Deniega por defecto: lanza 403 salvo que el actor tenga alguno de los roles. */
	public void exigir(String... rolesPermitidos) {
		if (!tiene(rolesPermitidos)) {
			throw NotasException.de(HttpStatus.FORBIDDEN, "ROL_NO_PERMITIDO",
					"El rol de la sesion no puede realizar esta accion.");
		}
	}
}
