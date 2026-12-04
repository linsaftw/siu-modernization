package ar.linsaftw.demo.araucano;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Fixture sintetico determinista (semilla 2027). Nunca contiene datos reales: la tabla solo acepta origen 'SINTETICO'
 * y alumno_id con patron ALU-000000. Repetir la siembra no duplica filas.
 */
@Service
class AraucanoFuenteSintetica {

	static final long SEMILLA = 2027L;
	static final int ALUMNOS = 40;
	static final List<String> INSTITUCIONES = List.of("UASIN01", "UASIN02", "UASIN03");
	static final List<String> TITULOS = List.of("TSLIC01", "TSTEC01", "TSPOS01");
	static final String[] FORMAS_INGRESO = {"INGRESO_DIRECTO", "EQUIVALENCIA", "RECONOCIMIENTO"};
	static final String[] TIPOS_ACTIVIDAD = {"PROMOCION", "EXAMEN_APROBADO", "EXAMEN_DESAPROBADO",
			"EQUIVALENCIA_TOTAL", "RECONOCIMIENTO"};
	static final String[] TIPOS_REGULARIDAD = {"CURSADA_APROBADA", "CURSADA_DESAPROBADA", "AUSENTE",
			"EQUIVALENCIA_REGULARIDAD"};
	static final String[] MOTIVOS_MOVILIDAD = {"PROPUESTA_MOVILIDAD", "CERTIFICADO_MOVILIDAD", "EXTRANJERO",
			"DOMICILIO_EXTERIOR", "TITULO_EXTRANJERO"};

	private static final String SQL_INSERT_REGISTRO = """
			INSERT INTO araucano_fuente_registro (institucion, periodo_anio, %s)
			VALUES (:inst, :anio, :archivo, :alumno, :seq, :titulo, :anioIngreso, :fechaEgreso, :forma, :unidad,
			        :depIngreso, :depEgreso, :tipo, :fecha, :codigoActividad, :anioCursada, :depCursada)
			ON CONFLICT ON CONSTRAINT araucano_fuente_unica DO NOTHING"""
			.formatted(FuenteRegistro.COLUMNAS_SQL);

	private final JdbcClient jdbc;
	private final TransactionTemplate tx;
	private final boolean habilitado;

	AraucanoFuenteSintetica(JdbcClient jdbc, TransactionTemplate tx,
			@Value("${araucano.sintetico.habilitado:false}") boolean habilitado) {
		this.jdbc = jdbc;
		this.tx = tx;
		this.habilitado = habilitado;
	}

	/** Siembra la fuente del tenant {@code institucion}; otros tenants no se tocan. */
	AraucanoDto.SinteticoResultado sembrar(String institucion, AraucanoPeriodo periodo) {
		exigirHabilitado();
		return tx.execute(estado -> {
			int catalogo = sembrarCatalogo(institucion);
			List<FuenteRegistro> generados = generar(periodo);
			int insertados = 0;
			for (FuenteRegistro r : generados) {
				insertados += insertar(institucion, periodo.anio(), r);
			}
			return new AraucanoDto.SinteticoResultado(periodo.anio(), catalogo, insertados,
					generados.size() - insertados, conteoPorArchivo(institucion, periodo.anio()));
		});
	}

	AraucanoDto.Borrado borrar(String institucion, AraucanoPeriodo periodo, String confirmar) {
		exigirHabilitado();
		String esperado = "BORRAR-SINTETICO-" + periodo.anio();
		if (!esperado.equals(confirmar)) {
			throw AraucanoException.solicitud("ARAU-400-CONFIRMACION",
					"Falta la confirmación explícita para borrar datos sintéticos del período " + periodo.anio(),
					"Repetir la llamada con ?confirmar=" + esperado + ". Solo borra filas sintéticas de ese período.");
		}
		return tx.execute(estado -> {
			int exportaciones = jdbc.sql("DELETE FROM araucano_exportacion WHERE institucion = :inst AND periodo_anio = :anio")
					.param("inst", institucion).param("anio", periodo.anio()).update();
			int registros = jdbc.sql(
							"DELETE FROM araucano_fuente_registro WHERE institucion = :inst AND periodo_anio = :anio AND origen = 'SINTETICO'")
					.param("inst", institucion).param("anio", periodo.anio()).update();
			return new AraucanoDto.Borrado(periodo.anio(), registros, exportaciones);
		});
	}

	private void exigirHabilitado() {
		if (!habilitado) {
			throw new AraucanoException(HttpStatus.FORBIDDEN, "ARAU-403-SINTETICO-DESHABILITADO",
					"Datos sintéticos de A01 deshabilitados en esta instancia",
					"Activar araucano.sintetico.habilitado=true solo en entornos demo locales.", List.of());
		}
	}

	private int sembrarCatalogo(String institucion) {
		int filas = 0;
		for (int i = 0; i < INSTITUCIONES.size(); i++) {
			filas += jdbc.sql("""
							INSERT INTO araucano_institucion (institucion, codigo, nombre, activa) VALUES (:inst, :codigo, :nombre, true)
							ON CONFLICT (institucion, codigo) DO NOTHING""")
					.param("inst", institucion).param("codigo", INSTITUCIONES.get(i))
					.param("nombre", "Unidad académica sintética " + (i + 1))
					.update();
		}
		for (int i = 0; i < TITULOS.size(); i++) {
			filas += jdbc.sql("""
							INSERT INTO araucano_titulo (institucion, codigo, nombre, activo) VALUES (:inst, :codigo, :nombre, true)
							ON CONFLICT (institucion, codigo) DO NOTHING""")
					.param("inst", institucion).param("codigo", TITULOS.get(i))
					.param("nombre", "Título sintético " + (i + 1))
					.update();
		}
		return filas;
	}

	/** Generacion determinista: mismo periodo produce siempre las mismas filas, en el mismo orden. */
	static List<FuenteRegistro> generar(AraucanoPeriodo periodo) {
		Random r = new Random(SEMILLA);
		List<FuenteRegistro> out = new ArrayList<>();
		for (int i = 1; i <= ALUMNOS; i++) {
			String id = String.format(Locale.ROOT, "ALU-%06d", i);
			int ingreso = periodo.anio() - r.nextInt(6);
			out.add(FuenteRegistro.alumno(id, ingreso, r.nextInt(10) < 8 ? "ACTIVO" : "PASIVO"));
			if (i % 10 == 0) {
				// 10 por ciento sin oferta: no deben aparecer en el archivo 0.
				continue;
			}
			LocalDate egreso = r.nextInt(4) == 0 ? periodo.inicio().plusDays(r.nextInt(365)) : null;
			out.add(FuenteRegistro.oferta(id, TITULOS.get(r.nextInt(TITULOS.size())), ingreso, egreso,
					FORMAS_INGRESO[r.nextInt(FORMAS_INGRESO.length)], INSTITUCIONES.get(0),
					INSTITUCIONES.get(r.nextInt(INSTITUCIONES.size())), null));
			int actividades = r.nextInt(3);
			for (int k = 1; k <= actividades; k++) {
				String tipo = TIPOS_ACTIVIDAD[r.nextInt(TIPOS_ACTIVIDAD.length)];
				LocalDate fecha = periodo.inicio().plusDays(r.nextInt(365));
				out.add(FuenteRegistro.actividad(id, k, tipo, fecha, "AC" + id.substring(4) + "-" + k));
			}
			int regularidades = r.nextInt(3);
			for (int k = 1; k <= regularidades; k++) {
				String tipo = TIPOS_REGULARIDAD[r.nextInt(TIPOS_REGULARIDAD.length)];
				boolean cursada = tipo.startsWith("CURSADA_");
				Integer anioCursada = cursada ? periodo.anio() - r.nextInt(2) : null;
				String depCursada = cursada ? INSTITUCIONES.get(r.nextInt(INSTITUCIONES.size())) : null;
				out.add(FuenteRegistro.regularidad(id, k, tipo, anioCursada, depCursada));
			}
			if (r.nextInt(10) == 0) {
				out.add(FuenteRegistro.movilidad(id, MOTIVOS_MOVILIDAD[r.nextInt(MOTIVOS_MOVILIDAD.length)]));
			}
		}
		return out;
	}

	private int insertar(String institucion, int anio, FuenteRegistro r) {
		return jdbc.sql(SQL_INSERT_REGISTRO)
				.param("inst", institucion)
				.param("anio", anio)
				.param("archivo", r.archivo())
				.param("alumno", r.alumnoId())
				.param("seq", r.seq())
				.param("titulo", r.codigoTitulo())
				.param("anioIngreso", r.anioIngreso())
				.param("fechaEgreso", r.fechaEgreso())
				.param("forma", r.formaIngreso())
				.param("unidad", r.unidadAcademica())
				.param("depIngreso", r.dependenciaIngreso())
				.param("depEgreso", r.dependenciaEgreso())
				.param("tipo", r.tipo())
				.param("fecha", r.fecha())
				.param("codigoActividad", r.codigoActividad())
				.param("anioCursada", r.anioCursada())
				.param("depCursada", r.dependenciaCursada())
				.update();
	}

	private Map<Integer, Integer> conteoPorArchivo(String institucion, int anio) {
		Map<Integer, Integer> out = new LinkedHashMap<>();
		jdbc.sql("SELECT archivo, count(*) FROM araucano_fuente_registro WHERE institucion = :inst AND periodo_anio = :anio "
						+ "GROUP BY archivo ORDER BY archivo")
				.param("inst", institucion)
				.param("anio", anio)
				.query((rs, n) -> {
					out.put(rs.getInt(1), rs.getInt(2));
					return null;
				})
				.list();
		return out;
	}
}
