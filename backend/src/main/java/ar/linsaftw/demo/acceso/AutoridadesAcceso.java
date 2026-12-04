package ar.linsaftw.demo.acceso;

import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/**
 * Unico lugar que traduce la identidad de sesion a GrantedAuthority.
 * Contrato: {@code ROLE_<ROL>} (ALUMNO, DOCENTE, ADMIN, ANALISTA) e {@code INSTITUCION_<id>}.
 */
public final class AutoridadesAcceso {

	public static final String PREFIJO_ROL = "ROLE_";
	public static final String PREFIJO_INSTITUCION = "INSTITUCION_";

	private AutoridadesAcceso() {
	}

	public static List<GrantedAuthority> de(PrincipalAcceso principal) {
		return List.of(
				new SimpleGrantedAuthority(PREFIJO_ROL + principal.rol().name()),
				new SimpleGrantedAuthority(PREFIJO_INSTITUCION + principal.institucionId()));
	}
}
