package ar.linsaftw.demo.araucano;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Catalogos de instituciones y titulos de A01, por tenant (institucion de la sesion). Las escrituras son upsert:
 * repetir la misma llamada deja el mismo estado. Un tenant nunca lee ni escribe filas de otro.
 */
@Service
class AraucanoCatalogoService {

	private static final Pattern CODIGO = Pattern.compile("[A-Za-z0-9]{1,16}");
	private static final int NOMBRE_INSTITUCION_MAX = 160;
	private static final int NOMBRE_TITULO_MAX = 200;
	private static final int LIMITE_MAX = 200;

	private final JdbcClient jdbc;

	AraucanoCatalogoService(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	AraucanoDto.Pagina<AraucanoDto.Institucion> instituciones(String institucion, int page, int limit) {
		validarPaginacion(page, limit);
		long total = jdbc.sql("SELECT count(*) FROM araucano_institucion WHERE institucion = :inst")
				.param("inst", institucion)
				.query((rs, n) -> rs.getLong(1)).single();
		List<AraucanoDto.Institucion> items = jdbc.sql(
						"SELECT codigo, nombre, activa FROM araucano_institucion WHERE institucion = :inst "
								+ "ORDER BY codigo LIMIT :limit OFFSET :offset")
				.param("inst", institucion)
				.param("limit", limit)
				.param("offset", (long) page * limit)
				.query((rs, n) -> new AraucanoDto.Institucion(rs.getString("codigo"), rs.getString("nombre"),
						rs.getBoolean("activa")))
				.list();
		return new AraucanoDto.Pagina<>(items, total, page, limit);
	}

	AraucanoDto.Institucion guardarInstitucion(String institucion, String codigo,
			AraucanoDto.InstitucionSolicitud solicitud) {
		validarCodigo(codigo);
		String nombre = nombre(solicitud == null ? null : solicitud.nombre(), NOMBRE_INSTITUCION_MAX);
		boolean activa = solicitud == null || solicitud.activa() == null || solicitud.activa();
		jdbc.sql("""
						INSERT INTO araucano_institucion (institucion, codigo, nombre, activa)
						VALUES (:inst, :codigo, :nombre, :activa)
						ON CONFLICT (institucion, codigo) DO UPDATE SET nombre = EXCLUDED.nombre, activa = EXCLUDED.activa,
						    actualizado_en = now()""")
				.param("inst", institucion)
				.param("codigo", codigo)
				.param("nombre", nombre)
				.param("activa", activa)
				.update();
		return new AraucanoDto.Institucion(codigo, nombre, activa);
	}

	AraucanoDto.Pagina<AraucanoDto.Titulo> titulos(String institucion, int page, int limit) {
		validarPaginacion(page, limit);
		long total = jdbc.sql("SELECT count(*) FROM araucano_titulo WHERE institucion = :inst")
				.param("inst", institucion)
				.query((rs, n) -> rs.getLong(1)).single();
		List<AraucanoDto.Titulo> items = jdbc.sql(
						"SELECT codigo, nombre, activo FROM araucano_titulo WHERE institucion = :inst "
								+ "ORDER BY codigo LIMIT :limit OFFSET :offset")
				.param("inst", institucion)
				.param("limit", limit)
				.param("offset", (long) page * limit)
				.query((rs, n) -> new AraucanoDto.Titulo(rs.getString("codigo"), rs.getString("nombre"),
						rs.getBoolean("activo")))
				.list();
		return new AraucanoDto.Pagina<>(items, total, page, limit);
	}

	AraucanoDto.Titulo guardarTitulo(String institucion, String codigo, AraucanoDto.TituloSolicitud solicitud) {
		validarCodigo(codigo);
		String nombre = nombre(solicitud == null ? null : solicitud.nombre(), NOMBRE_TITULO_MAX);
		boolean activo = solicitud == null || solicitud.activo() == null || solicitud.activo();
		jdbc.sql("""
						INSERT INTO araucano_titulo (institucion, codigo, nombre, activo)
						VALUES (:inst, :codigo, :nombre, :activo)
						ON CONFLICT (institucion, codigo) DO UPDATE SET nombre = EXCLUDED.nombre, activo = EXCLUDED.activo,
						    actualizado_en = now()""")
				.param("inst", institucion)
				.param("codigo", codigo)
				.param("nombre", nombre)
				.param("activo", activo)
				.update();
		return new AraucanoDto.Titulo(codigo, nombre, activo);
	}

	Set<String> codigosInstituciones(String institucion) {
		return new HashSet<>(jdbc.sql("SELECT codigo FROM araucano_institucion WHERE institucion = :inst AND activa")
				.param("inst", institucion)
				.query((rs, n) -> rs.getString(1)).list());
	}

	Set<String> codigosTitulos(String institucion) {
		return new HashSet<>(jdbc.sql("SELECT codigo FROM araucano_titulo WHERE institucion = :inst AND activo")
				.param("inst", institucion)
				.query((rs, n) -> rs.getString(1)).list());
	}

	private static void validarCodigo(String codigo) {
		if (codigo == null || !CODIGO.matcher(codigo).matches()) {
			throw AraucanoException.solicitud("ARAU-400-CODIGO",
					"Código de catálogo inválido: '" + codigo + "'",
					"Usar de 1 a 16 letras o dígitos, sin espacios, guiones ni separadores '|'. "
							+ "El código real de SIU-Araucano está pendiente de confirmar (ver docs/swarm/araucano-requests.md).");
		}
	}

	private static String nombre(String valor, int max) {
		if (valor == null || valor.isBlank()) {
			throw AraucanoException.solicitud("ARAU-400-NOMBRE", "Falta el nombre del catálogo",
					"Enviar un JSON con el campo 'nombre' no vacío.");
		}
		String limpio = valor.strip();
		if (limpio.length() > max) {
			throw AraucanoException.solicitud("ARAU-400-NOMBRE",
					"El nombre supera " + max + " caracteres",
					"Acortar el nombre a " + max + " caracteres como máximo.");
		}
		return limpio;
	}

	private static void validarPaginacion(int page, int limit) {
		if (page < 0 || limit < 1 || limit > LIMITE_MAX) {
			throw new AraucanoException(HttpStatus.BAD_REQUEST, "ARAU-400-PAGINA",
					"Paginación inválida: page=" + page + ", limit=" + limit,
					"Usar page >= 0 y 1 <= limit <= " + LIMITE_MAX + ".", List.of());
		}
	}
}
