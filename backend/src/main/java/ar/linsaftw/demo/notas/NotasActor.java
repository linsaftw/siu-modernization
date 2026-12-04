package ar.linsaftw.demo.notas;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;

/**
 * Actor resuelto desde Spring Security. Contrato compartido con {@code acceso} (ver AutoridadesAcceso):
 * roles como autoridades {@code ROLE_<ROL>} y tenant como autoridad {@code INSTITUCION_<long>}, el mismo
 * id numerico de acc_institucion. Sin tenant o sin rol no hay acceso: nunca se confia en campos del cliente.
 *
 * <p>Las tablas notas_* guardan el tenant como UUID. El mapeo es determinista e inyectivo:
 * {@code UUID(0, institucion)}. Asi no hace falta migrar datos y el historial append-only queda intacto.
 */
public record NotasActor(String id, long institucion, Set<String> roles) {

	public static final String ROL_ADMIN = "ADMIN";
	public static final String ROL_DOCENTE = "DOCENTE";
	public static final String ROL_ALUMNO = "ALUMNO";

	private static final String PREFIJO_ROL = "ROLE_";
	private static final String PREFIJO_INSTITUCION = "INSTITUCION_";

	public static NotasActor desde(Authentication autenticacion) {
		if (autenticacion == null || !autenticacion.isAuthenticated()) {
			throw NotasException.de(HttpStatus.UNAUTHORIZED, "NO_AUTENTICADO", "Se requiere sesion autenticada.");
		}
		Long institucion = null;
		Set<String> roles = new HashSet<>();
		for (GrantedAuthority autoridad : autenticacion.getAuthorities()) {
			String valor = autoridad.getAuthority();
			if (valor.startsWith(PREFIJO_ROL)) {
				roles.add(valor.substring(PREFIJO_ROL.length()));
			} else if (valor.startsWith(PREFIJO_INSTITUCION)) {
				try {
					institucion = Long.parseLong(valor.substring(PREFIJO_INSTITUCION.length()));
				} catch (NumberFormatException invalido) {
					throw NotasException.de(HttpStatus.FORBIDDEN, "INSTITUCION_INVALIDA", "Tenant de sesion invalido.");
				}
			}
		}
		if (institucion == null) {
			throw NotasException.de(HttpStatus.FORBIDDEN, "SIN_INSTITUCION", "La sesion no tiene institucion asociada.");
		}
		return new NotasActor(autenticacion.getName(), institucion, Set.copyOf(roles));
	}

	/** Tenant en la forma que usan las tablas notas_* (UUID determinista a partir del id de institucion). */
	public UUID institucionId() {
		return new UUID(0L, institucion);
	}

	/** Tenant en la forma que usa inscripcion (varchar con el id de institucion). */
	public String institucionCodigo() {
		return Long.toString(institucion);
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
