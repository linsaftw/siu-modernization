package ar.linsaftw.demo.araucano;

import java.io.ByteArrayOutputStream;
import java.nio.charset.Charset;
import java.nio.charset.CharsetEncoder;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Genera los archivos 0, 1, 2, 3 y 13 de un periodo a partir de la fuente sintetica.
 * Idempotente: una exportacion completa se reutiliza por (periodo, archivo, layout, codificacion); una corrida fallida
 * revierte toda su transaccion, asi que reejecutar siempre reinicia desde cero sin duplicar.
 */
@Service
class AraucanoExportService {

	static final String LAYOUT_VERSION = "PROVISIONAL-V0";
	static final String SEPARADOR = "|";
	static final String FIN_DE_LINEA = "\r\n";
	static final String CODIFICACION_DEFECTO = "UTF-8";

	private static final Set<String> CODIFICACIONES = Set.of("UTF-8", "ISO-8859-1", "windows-1252");
	private static final Set<String> CALIDADES = Set.of("ACTIVO", "PASIVO");
	private static final Set<String> FORMAS_INGRESO = Set.of("INGRESO_DIRECTO", "EQUIVALENCIA", "RECONOCIMIENTO");
	private static final Set<String> TIPOS_ACTIVIDAD = Set.of("PROMOCION", "EXAMEN_APROBADO", "EXAMEN_DESAPROBADO",
			"EQUIVALENCIA_TOTAL", "RECONOCIMIENTO");
	private static final Set<String> TIPOS_REGULARIDAD = Set.of("CURSADA_APROBADA", "CURSADA_DESAPROBADA", "AUSENTE",
			"EQUIVALENCIA_REGULARIDAD");
	private static final Set<String> MOTIVOS_MOVILIDAD = Set.of("PROPUESTA_MOVILIDAD", "CERTIFICADO_MOVILIDAD",
			"EXTRANJERO", "DOMICILIO_EXTERIOR", "TITULO_EXTRANJERO");

	private static final String SQL_FUENTE = "SELECT " + FuenteRegistro.COLUMNAS_SQL
			+ " FROM araucano_fuente_registro WHERE institucion = :inst AND periodo_anio = :anio AND archivo = :archivo ORDER BY alumno_id, seq";
	/** Archivo 0: solo alumnos con al menos una oferta informada en el archivo 1 del mismo periodo (wiki). */
	private static final String SQL_FUENTE_ALUMNOS = "SELECT " + FuenteRegistro.COLUMNAS_SQL
			+ " FROM araucano_fuente_registro f WHERE f.institucion = :inst AND f.periodo_anio = :anio AND f.archivo = 0"
			+ " AND EXISTS (SELECT 1 FROM araucano_fuente_registro o WHERE o.institucion = f.institucion AND o.periodo_anio = f.periodo_anio"
			+ " AND o.archivo = 1 AND o.alumno_id = f.alumno_id) ORDER BY f.alumno_id, f.seq";

	private final JdbcClient jdbc;
	private final TransactionTemplate tx;
	private final AraucanoCatalogoService catalogo;
	private final boolean permitirLayoutProvisional;

	AraucanoExportService(JdbcClient jdbc, TransactionTemplate tx, AraucanoCatalogoService catalogo,
			@Value("${araucano.export.permitir-layout-provisional:false}") boolean permitirLayoutProvisional) {
		this.jdbc = jdbc;
		this.tx = tx;
		this.catalogo = catalogo;
		this.permitirLayoutProvisional = permitirLayoutProvisional;
	}

	/** Sin layout verificado no se produce salida: solo con la bandera explicita de demo. */
	static void exigirLayout(boolean permitido) {
		if (!permitido) {
			throw new AraucanoException(HttpStatus.CONFLICT, "ARAU-409-LAYOUT-NO-VERIFICADO",
					"El layout de los archivos 0, 1, 2, 3 y 13 no está verificado contra el manual vigente de SIU-Araucano",
					"Aportar el manual o una muestra autorizada de la versión vigente (ver docs/swarm/araucano-requests.md). "
							+ "Para demo sintética local, activar araucano.export.permitir-layout-provisional=true: "
							+ "la salida es PROVISIONAL-V0 y no es apta para Araucano real.",
					List.of());
		}
	}

	List<AraucanoDto.Exportacion> exportar(String institucion, int anio, AraucanoDto.ExportacionSolicitud solicitud) {
		AraucanoPeriodo periodo = AraucanoPeriodo.de(anio);
		exigirLayout(permitirLayoutProvisional);
		List<ArchivoAraucano> archivos = archivos(solicitud == null ? null : solicitud.archivos());
		Charset cs = codificacion(solicitud == null ? null : solicitud.codificacion());
		return tx.execute(estado -> archivos.stream().map(a -> exportarArchivo(institucion, periodo, a, cs)).toList());
	}

	AraucanoDto.Exportacion consultar(String institucion, long id) {
		return jdbc.sql("""
						SELECT id, periodo_anio, archivo, layout_version, codificacion, registros, sha256
						FROM araucano_exportacion WHERE id = :id AND institucion = :inst AND contenido IS NOT NULL""")
				.param("id", id)
				.param("inst", institucion)
				.query((rs, n) -> new AraucanoDto.Exportacion(rs.getLong("id"), rs.getInt("periodo_anio"),
						rs.getInt("archivo"), rs.getString("layout_version"), rs.getString("codificacion"),
						rs.getInt("registros"), rs.getString("sha256")))
				.optional()
				.orElseThrow(() -> noExiste(id));
	}

	record Contenido(byte[] bytes, String codificacion, String nombre) {
	}

	Contenido contenido(String institucion, long id) {
		return jdbc.sql("""
						SELECT periodo_anio, archivo, codificacion, contenido
						FROM araucano_exportacion WHERE id = :id AND institucion = :inst AND contenido IS NOT NULL""")
				.param("id", id)
				.param("inst", institucion)
				.query((rs, n) -> new Contenido(rs.getBytes("contenido"), rs.getString("codificacion"),
						"araucano-" + rs.getInt("periodo_anio") + "-archivo" + rs.getInt("archivo") + ".txt"))
				.optional()
				.orElseThrow(() -> noExiste(id));
	}

	private static AraucanoException noExiste(long id) {
		return new AraucanoException(HttpStatus.NOT_FOUND, "ARAU-404-EXPORTACION",
				"No existe la exportación " + id + " o todavía no está completa",
				"Generarla con POST /api/demo/v1/araucano/periodos/{anio}/exportaciones.", List.of());
	}

	private AraucanoDto.Exportacion exportarArchivo(String institucion, AraucanoPeriodo periodo, ArchivoAraucano archivo,
			Charset cs) {
		String cod = cs.name();
		jdbc.sql("""
						INSERT INTO araucano_exportacion (institucion, periodo_anio, archivo, layout_version, codificacion)
						VALUES (:inst, :anio, :archivo, :layout, :cod)
						ON CONFLICT ON CONSTRAINT araucano_export_unica DO NOTHING""")
				.param("inst", institucion)
				.param("anio", periodo.anio())
				.param("archivo", archivo.numero)
				.param("layout", LAYOUT_VERSION)
				.param("cod", cod)
				.update();
		Fila fila = jdbc.sql("""
						SELECT id, registros, sha256, contenido FROM araucano_exportacion
						WHERE institucion = :inst AND periodo_anio = :anio AND archivo = :archivo
						  AND layout_version = :layout AND codificacion = :cod
						FOR UPDATE""")
				.param("inst", institucion)
				.param("anio", periodo.anio())
				.param("archivo", archivo.numero)
				.param("layout", LAYOUT_VERSION)
				.param("cod", cod)
				.query((rs, n) -> new Fila(rs.getLong("id"), rs.getObject("registros", Integer.class),
						rs.getString("sha256"), rs.getBytes("contenido")))
				.single();
		if (fila.contenido() != null) {
			return new AraucanoDto.Exportacion(fila.id(), periodo.anio(), archivo.numero, LAYOUT_VERSION, cod,
					fila.registros(), fila.sha256());
		}

		List<FuenteRegistro> filas = leerFuente(institucion, periodo, archivo);
		List<AraucanoException.Detalle> errores = validar(periodo, archivo, filas,
				catalogo.codigosInstituciones(institucion), catalogo.codigosTitulos(institucion));
		if (!errores.isEmpty()) {
			throw AraucanoException.validacion(errores);
		}
		byte[] bytes = codificar(archivo, filas, cs, errores);
		if (!errores.isEmpty()) {
			throw AraucanoException.validacion(errores);
		}
		String sha = sha256(bytes);
		jdbc.sql("""
						UPDATE araucano_exportacion SET contenido = :contenido, sha256 = :sha, registros = :registros,
						    completado_en = now()
						WHERE id = :id""")
				.param("contenido", bytes)
				.param("sha", sha)
				.param("registros", filas.size())
				.param("id", fila.id())
				.update();
		return new AraucanoDto.Exportacion(fila.id(), periodo.anio(), archivo.numero, LAYOUT_VERSION, cod,
				filas.size(), sha);
	}

	private List<FuenteRegistro> leerFuente(String institucion, AraucanoPeriodo periodo, ArchivoAraucano archivo) {
		String sql = archivo == ArchivoAraucano.ALUMNOS ? SQL_FUENTE_ALUMNOS : SQL_FUENTE;
		return jdbc.sql(sql)
				.param("inst", institucion)
				.param("anio", periodo.anio())
				.param("archivo", archivo.numero)
				.query((rs, n) -> FuenteRegistro.desde(rs))
				.list();
	}

	static List<ArchivoAraucano> archivos(List<Integer> numeros) {
		if (numeros == null || numeros.isEmpty()) {
			throw AraucanoException.solicitud("ARAU-400-ARCHIVOS", "Falta la lista de archivos a exportar",
					"Enviar un JSON con 'archivos' con valores 0, 1, 2, 3 o 13, sin repetir.");
		}
		List<ArchivoAraucano> out = new ArrayList<>();
		for (Integer n : numeros) {
			ArchivoAraucano a = ArchivoAraucano.de(n == null ? -1 : n);
			if (out.contains(a)) {
				throw AraucanoException.solicitud("ARAU-400-ARCHIVOS",
						"El archivo " + a.numero + " aparece más de una vez",
						"Quitar los duplicados de 'archivos'.");
			}
			out.add(a);
		}
		return out;
	}

	static Charset codificacion(String valor) {
		String nombre = valor == null || valor.isBlank() ? CODIFICACION_DEFECTO : valor.strip();
		if (!CODIFICACIONES.contains(nombre)) {
			throw AraucanoException.solicitud("ARAU-400-CODIFICACION",
					"Codificación no soportada: '" + nombre + "'",
					"Usar UTF-8, ISO-8859-1 o windows-1252. La codificación del manual vigente está pendiente.");
		}
		return Charset.forName(nombre);
	}

	/** Reglas de validacion por archivo. 'campo' usa los nombres de columna de {@link ArchivoAraucano}. */
	static List<AraucanoException.Detalle> validar(AraucanoPeriodo p, ArchivoAraucano a, List<FuenteRegistro> filas,
			Set<String> instituciones, Set<String> titulos) {
		List<AraucanoException.Detalle> errs = new ArrayList<>();
		for (int i = 0; i < filas.size(); i++) {
			FuenteRegistro r = filas.get(i);
			int fila = i + 1;
			switch (a) {
				case ALUMNOS -> {
					anioIngreso(errs, a, fila, p, r.anioIngreso());
					enumerado(errs, a, fila, "calidad", r.tipo(), CALIDADES);
				}
				case OFERTA -> {
					catalogo(errs, a, fila, "codigo_titulo", r.codigoTitulo(), titulos, "título activo del catálogo");
					anioIngreso(errs, a, fila, p, r.anioIngreso());
					enumerado(errs, a, fila, "forma_ingreso", r.formaIngreso(), FORMAS_INGRESO);
					catalogo(errs, a, fila, "unidad_academica", r.unidadAcademica(), instituciones, "institución activa");
					catalogo(errs, a, fila, "dependencia_ingreso", r.dependenciaIngreso(), instituciones,
							"institución activa");
					if (r.dependenciaEgreso() != null) {
						catalogo(errs, a, fila, "dependencia_egreso", r.dependenciaEgreso(), instituciones,
								"institución activa");
					}
				}
				case ACTIVIDADES -> {
					enumerado(errs, a, fila, "tipo", r.tipo(), TIPOS_ACTIVIDAD);
					fechaEnPeriodo(errs, a, fila, p, r.fecha());
					requerido(errs, a, fila, "codigo_actividad", r.codigoActividad());
				}
				case REGULARIDADES -> {
					enumerado(errs, a, fila, "tipo", r.tipo(), TIPOS_REGULARIDAD);
					if (r.tipo() != null && r.tipo().startsWith("CURSADA_")) {
						catalogo(errs, a, fila, "dependencia_cursada", r.dependenciaCursada(), instituciones,
								"institución activa");
						anioCursada(errs, a, fila, p, r.anioCursada());
					}
				}
				case MOVILIDAD -> enumerado(errs, a, fila, "tipo", r.tipo(), MOTIVOS_MOVILIDAD);
			}
			separadores(errs, a, fila, r);
		}
		return errs;
	}

	private static void anioIngreso(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila,
			AraucanoPeriodo p, Integer anio) {
		if (anio == null || anio < 1900 || anio > p.anio()) {
			error(errs, a, fila, "anio_ingreso", "ANIO_INGRESO_INVALIDO",
					"Año de ingreso ausente o posterior al período informado (" + anio + ")",
					"Corregir el año de ingreso: debe estar entre 1900 y " + p.anio() + ".");
		}
	}

	private static void anioCursada(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila,
			AraucanoPeriodo p, Integer anio) {
		if (anio == null || anio > p.anio()) {
			error(errs, a, fila, "anio_cursada", "ANIO_CURSADA_INVALIDO",
					"Año de cursada ausente o posterior al período informado (" + anio + ")",
					"Informar el año de cursada igual o anterior a " + p.anio() + ".");
		}
	}

	private static void fechaEnPeriodo(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila,
			AraucanoPeriodo p, java.time.LocalDate fecha) {
		if (fecha == null || fecha.isBefore(p.inicio()) || fecha.isAfter(p.fin())) {
			error(errs, a, fila, "fecha", "FECHA_FUERA_DE_PERIODO",
					"Fecha " + fecha + " fuera del período " + p.inicio() + " a " + p.fin(),
					"Corregir la fecha de la actividad dentro del período o informarla en el período que corresponda.");
		}
	}

	private static void enumerado(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila, String campo,
			String valor, Set<String> admitidos) {
		if (valor == null || !admitidos.contains(valor)) {
			error(errs, a, fila, campo, "VALOR_NO_ADMITIDO",
					"Valor '" + valor + "' no admitido en " + campo,
					"Usar uno de: " + String.join(", ", admitidos.stream().sorted().toList()) + ".");
		}
	}

	private static void catalogo(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila, String campo,
			String valor, Set<String> catalogoCodigos, String descripcion) {
		if (valor == null || !catalogoCodigos.contains(valor)) {
			error(errs, a, fila, campo, "CATALOGO_INEXISTENTE",
					"Código '" + valor + "' no existe como " + descripcion,
					"Cargar el código en el catálogo (PUT /api/demo/v1/araucano/instituciones|titulos/{codigo}) "
							+ "o corregir el dato de la fuente.");
		}
	}

	private static void requerido(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila, String campo,
			String valor) {
		if (valor == null || valor.isBlank()) {
			error(errs, a, fila, campo, "CAMPO_REQUERIDO", "Falta " + campo,
					"Completar " + campo + " en la fuente del período.");
		}
	}

	private static void separadores(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila,
			FuenteRegistro r) {
		String[] valores = valores(a, r);
		for (int j = 0; j < valores.length; j++) {
			String v = valores[j];
			if (v.contains(SEPARADOR) || v.contains("\r") || v.contains("\n")) {
				error(errs, a, fila, a.columnas.get(j), "CAMPO_CON_SEPARADOR",
						"El valor de " + a.columnas.get(j) + " contiene el separador o un fin de línea",
						"Quitar '|', CR o LF del dato en la fuente.");
			}
		}
	}

	private static void error(List<AraucanoException.Detalle> errs, ArchivoAraucano a, int fila, String campo,
			String codigo, String mensaje, String accion) {
		if (errs.size() < 1000) {
			errs.add(new AraucanoException.Detalle(a.numero, fila, campo, codigo, mensaje, accion));
		}
	}

	/** Render de una fila segun el layout provisional. Null se publica como campo vacio. */
	static String[] valores(ArchivoAraucano a, FuenteRegistro r) {
		return switch (a) {
			case ALUMNOS -> new String[] {r.alumnoId(), txt(r.anioIngreso()), txt(r.tipo())};
			case OFERTA -> new String[] {r.alumnoId(), txt(r.codigoTitulo()), txt(r.anioIngreso()),
					txt(r.fechaEgreso()), txt(r.formaIngreso()), txt(r.unidadAcademica()),
					txt(r.dependenciaIngreso()), txt(r.dependenciaEgreso())};
			case ACTIVIDADES -> new String[] {r.alumnoId(), txt(r.tipo()), txt(r.fecha()),
					txt(r.codigoActividad())};
			case REGULARIDADES -> new String[] {r.alumnoId(), txt(r.tipo()), txt(r.anioCursada()),
					txt(r.dependenciaCursada())};
			case MOVILIDAD -> new String[] {r.alumnoId(), txt(r.tipo())};
		};
	}

	static byte[] codificar(ArchivoAraucano a, List<FuenteRegistro> filas, Charset cs,
			List<AraucanoException.Detalle> errs) {
		CharsetEncoder enc = cs.newEncoder();
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		for (int i = 0; i < filas.size(); i++) {
			String[] v = valores(a, filas.get(i));
			StringBuilder linea = new StringBuilder();
			for (int j = 0; j < v.length; j++) {
				if (!enc.canEncode(v[j])) {
					error(errs, a, i + 1, a.columnas.get(j), "CARACTER_NO_CODIFICABLE",
							"El valor de " + a.columnas.get(j) + " tiene caracteres que " + cs.name() + " no representa",
							"Exportar con UTF-8 o normalizar el dato en la fuente.");
				}
				if (j > 0) {
					linea.append(SEPARADOR);
				}
				linea.append(v[j]);
			}
			linea.append(FIN_DE_LINEA);
			out.writeBytes(linea.toString().getBytes(cs));
		}
		return out.toByteArray();
	}

	static String sha256(byte[] bytes) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
		}
	}

	private static String txt(Object valor) {
		return valor == null ? "" : valor.toString();
	}

	private record Fila(long id, Integer registros, String sha256, byte[] contenido) {
	}
}
