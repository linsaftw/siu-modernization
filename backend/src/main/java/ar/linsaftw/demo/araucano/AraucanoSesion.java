package ar.linsaftw.demo.araucano;

import ar.linsaftw.demo.acceso.AutoridadesAcceso;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;

/**
 * Rol e institucion de la sesion de acceso. La institucion efectiva es siempre la del tenant de la sesion
 * (acc_institucion.codigo, misma regla que el tablero); un parametro distinto responde 403.
 */
@Component
class AraucanoSesion {

	static final String ROL_ADMIN = "ROLE_ADMIN";
	static final String ROL_ANALISTA = "ROLE_ANALISTA";
	static final Set<String> ROLES_LECTURA = Set.of(ROL_ADMIN, ROL_ANALISTA);
	static final Set<String> ROLES_ESCRITURA = Set.of(ROL_ADMIN);

	private final JdbcClient jdbc;

	AraucanoSesion(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Lecturas: administrador o analista. */
	void exigirLectura(Authentication auth) {
		exigirRol(auth, ROLES_LECTURA);
	}

	/** Mutaciones (exportar, sembrar, borrar, catalogo): solo administrador. */
	void exigirEscritura(Authentication auth) {
		exigirRol(auth, ROLES_ESCRITURA);
	}

	/** Codigo de la institucion de la sesion. 403 si la sesion no tiene tenant valido. */
	String institucion(Authentication auth) {
		long id = institucionId(auth);
		return jdbc.sql("SELECT codigo FROM acc_institucion WHERE id = :id")
				.param("id", id)
				.query(String.class)
				.optional()
				.orElseThrow(AraucanoSesion::sinInstitucion);
	}

	/** Si el cliente envia institucion y no coincide con la sesion: 403 (nunca datos de otra institucion). */
	static void exigirCoincide(String solicitada, String propia) {
		if (solicitada != null && !solicitada.isBlank() && !solicitada.strip().equals(propia)) {
			throw new AraucanoException(HttpStatus.FORBIDDEN, "ARAU-403-INSTITUCION",
					"La institución solicitada no pertenece a la sesión",
					"Omitir el parámetro institucion o enviar el código de la institución de la sesión.", java.util.List.of());
		}
	}

	private static void exigirRol(Authentication auth, Set<String> roles) {
		if (auth == null || auth.getAuthorities().stream().map(GrantedAuthority::getAuthority).noneMatch(roles::contains)) {
			throw new AraucanoException(HttpStatus.FORBIDDEN, "ARAU-403-ROL",
					"Se requiere rol administrador" + (roles.contains(ROL_ANALISTA) ? " o analista" : ""),
					"Iniciar sesión con un usuario con el rol necesario.", java.util.List.of());
		}
	}

	private static long institucionId(Authentication auth) {
		Long id = null;
		if (auth != null) {
			for (GrantedAuthority autoridad : auth.getAuthorities()) {
				String valor = autoridad.getAuthority();
				if (valor.startsWith(AutoridadesAcceso.PREFIJO_INSTITUCION)) {
					if (id != null) {
						throw sinInstitucion();
					}
					try {
						id = Long.parseLong(valor.substring(AutoridadesAcceso.PREFIJO_INSTITUCION.length()));
					} catch (NumberFormatException e) {
						throw sinInstitucion();
					}
				}
			}
		}
		if (id == null) {
			throw sinInstitucion();
		}
		return id;
	}

	private static AraucanoException sinInstitucion() {
		return new AraucanoException(HttpStatus.FORBIDDEN, "ARAU-403-INSTITUCION",
				"La sesión no tiene institución asignada",
				"Iniciar sesión con un usuario asignado a una institución.", java.util.List.of());
	}
}
