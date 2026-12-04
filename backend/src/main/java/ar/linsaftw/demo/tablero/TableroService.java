package ar.linsaftw.demo.tablero;

import ar.linsaftw.demo.tablero.TableroDtos.Crudo;
import ar.linsaftw.demo.tablero.TableroDtos.Filtros;
import ar.linsaftw.demo.tablero.TableroDtos.Fila;
import ar.linsaftw.demo.tablero.TableroDtos.Respuesta;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Agregados del tablero. Toda consulta filtra por institucion (sin datos cruzados entre
 * instituciones) y solo devuelve grupos agregados, nunca filas nominales.
 */
@Service
class TableroService {

	private static final int DECIMALES_RATIO = 4;

	private final JdbcTemplate jdbc;
	private final int k;

	TableroService(JdbcTemplate jdbc, TableroProperties propiedades) {
		this.jdbc = jdbc;
		this.k = propiedades.k();
	}

	int k() {
		return k;
	}

	/** Codigo de institucion (clave de los datos del tablero) del tenant de la sesion: acc_institucion.id. */
	Optional<String> codigoInstitucion(long institucionId) {
		return jdbc.queryForList("SELECT codigo FROM acc_institucion WHERE id = ?", String.class, institucionId)
				.stream().findFirst();
	}

	Respuesta consultar(Indicador indicador, Filtros filtros) {
		List<Crudo> crudos = switch (indicador) {
			case OFERTA -> oferta(filtros);
			case RETENCION -> retencion(filtros);
			case COBERTURA -> cobertura(filtros);
			case DEDICACIONES -> dedicaciones(filtros);
		};
		List<Fila> filas = crudos.stream()
				.map(crudo -> Supresion.aplicar(crudo, k, indicador.metricas()))
				.toList();
		return new Respuesta(indicador.codigo(), filtros.institucion(), filtros.periodo(), k,
				indicador.dimensiones(), indicador.metricas(), filas);
	}

	/**
	 * Agregados de retencion por carrera para un periodo. Suprime (k-anonimato) los grupos con poblacion
	 * menor que k. Toda consulta filtra por institucion.
	 */
	List<TableroDtos.FilaAgregada> agregados(String institucion, String periodo, String carrera) {
		StringBuilder sql = new StringBuilder("""
				SELECT carrera, SUM(ingresantes) AS poblacion, SUM(retenidos) AS retenidos
				FROM tab_retencion
				WHERE institucion = ? AND periodo = ?""");
		List<Object> args = new ArrayList<>(List.of(institucion, periodo));
		agregarFiltro(sql, args, "carrera", carrera);
		sql.append(" GROUP BY carrera ORDER BY carrera");
		return jdbc.query(sql.toString(), (rs, fila) -> {
			long poblacion = rs.getLong("poblacion");
			if (poblacion < k) {
				return new TableroDtos.FilaAgregada(rs.getString("carrera"), null, null, true);
			}
			return new TableroDtos.FilaAgregada(rs.getString("carrera"), poblacion, rs.getLong("retenidos"), false);
		}, args.toArray());
	}

	private List<Crudo> oferta(Filtros f) {
		StringBuilder sql = new StringBuilder("""
				SELECT materia, COUNT(*) AS comisiones, SUM(cupo) AS cupo, SUM(inscriptos) AS inscriptos
				FROM tab_oferta_comision
				WHERE institucion = ? AND periodo = ?""");
		List<Object> args = new ArrayList<>(List.of(f.institucion(), f.periodo()));
		agregarFiltro(sql, args, "carrera", f.carrera());
		agregarFiltro(sql, args, "turno", f.turno());
		sql.append(" GROUP BY materia ORDER BY materia");
		return jdbc.query(sql.toString(), (rs, fila) -> {
			long inscriptos = rs.getLong("inscriptos");
			long cupo = rs.getLong("cupo");
			Map<String, Object> dimensiones = new LinkedHashMap<>();
			dimensiones.put("materia", rs.getString("materia"));
			Map<String, Object> metricas = new LinkedHashMap<>();
			metricas.put("comisiones", rs.getLong("comisiones"));
			metricas.put("cupo", cupo);
			metricas.put("inscriptos", inscriptos);
			metricas.put("ocupacion", ratio(BigDecimal.valueOf(inscriptos), BigDecimal.valueOf(cupo)));
			return new Crudo(dimensiones, inscriptos, metricas);
		}, args.toArray());
	}

	private List<Crudo> retencion(Filtros f) {
		StringBuilder sql = new StringBuilder("""
				SELECT carrera, cohorte, periodo, ingresantes, retenidos
				FROM tab_retencion
				WHERE institucion = ?""");
		List<Object> args = new ArrayList<>(List.of(f.institucion()));
		agregarFiltro(sql, args, "carrera", f.carrera());
		agregarFiltro(sql, args, "cohorte", f.cohorte());
		agregarFiltro(sql, args, "periodo", f.periodo());
		sql.append(" ORDER BY carrera, cohorte, periodo");
		return jdbc.query(sql.toString(), (rs, fila) -> {
			long ingresantes = rs.getLong("ingresantes");
			long retenidos = rs.getLong("retenidos");
			Map<String, Object> dimensiones = new LinkedHashMap<>();
			dimensiones.put("carrera", rs.getString("carrera"));
			dimensiones.put("cohorte", rs.getString("cohorte"));
			dimensiones.put("periodo", rs.getString("periodo"));
			Map<String, Object> metricas = new LinkedHashMap<>();
			metricas.put("ingresantes", ingresantes);
			metricas.put("retenidos", retenidos);
			metricas.put("tasa_retencion", ratio(BigDecimal.valueOf(retenidos), BigDecimal.valueOf(ingresantes)));
			return new Crudo(dimensiones, ingresantes, metricas);
		}, args.toArray());
	}

	private List<Crudo> cobertura(Filtros f) {
		StringBuilder sql = new StringBuilder("""
				SELECT carrera,
				       COUNT(*) AS comisiones,
				       SUM(docentes_requeridos) AS requeridos,
				       SUM(docentes_asignados) AS asignados,
				       SUM(CASE WHEN docentes_asignados < docentes_requeridos THEN 1 ELSE 0 END) AS sin_cobertura
				FROM tab_oferta_comision
				WHERE institucion = ? AND periodo = ?""");
		List<Object> args = new ArrayList<>(List.of(f.institucion(), f.periodo()));
		agregarFiltro(sql, args, "carrera", f.carrera());
		sql.append(" GROUP BY carrera ORDER BY carrera");
		return jdbc.query(sql.toString(), (rs, fila) -> {
			long requeridos = rs.getLong("requeridos");
			long asignados = rs.getLong("asignados");
			Map<String, Object> dimensiones = new LinkedHashMap<>();
			dimensiones.put("carrera", rs.getString("carrera"));
			Map<String, Object> metricas = new LinkedHashMap<>();
			metricas.put("comisiones", rs.getLong("comisiones"));
			metricas.put("docentes_requeridos", requeridos);
			metricas.put("docentes_asignados", asignados);
			metricas.put("cobertura", ratio(BigDecimal.valueOf(asignados), BigDecimal.valueOf(requeridos)));
			metricas.put("comisiones_sin_cobertura", rs.getLong("sin_cobertura"));
			return new Crudo(dimensiones, requeridos, metricas);
		}, args.toArray());
	}

	private List<Crudo> dedicaciones(Filtros f) {
		return jdbc.query("""
				SELECT dedicacion, cargos, horas_contratadas, horas_reportadas
				FROM tab_dedicacion
				WHERE institucion = ? AND periodo = ?
				ORDER BY dedicacion""", (rs, fila) -> {
			long cargos = rs.getLong("cargos");
			BigDecimal contratadas = rs.getBigDecimal("horas_contratadas");
			BigDecimal reportadas = rs.getBigDecimal("horas_reportadas");
			Map<String, Object> dimensiones = new LinkedHashMap<>();
			dimensiones.put("dedicacion", rs.getString("dedicacion"));
			Map<String, Object> metricas = new LinkedHashMap<>();
			metricas.put("cargos", cargos);
			metricas.put("horas_contratadas", contratadas);
			metricas.put("horas_reportadas", reportadas);
			metricas.put("ejecucion", ratio(reportadas, contratadas));
			return new Crudo(dimensiones, cargos, metricas);
		}, f.institucion(), f.periodo());
	}

	private static void agregarFiltro(StringBuilder sql, List<Object> args, String columna, String valor) {
		if (valor != null && !valor.isBlank()) {
			sql.append(" AND ").append(columna).append(" = ?");
			args.add(valor);
		}
	}

	/** Cociente con 4 decimales; null si el denominador es cero. */
	static BigDecimal ratio(BigDecimal numerador, BigDecimal denominador) {
		if (numerador == null || denominador == null || denominador.signum() == 0) {
			return null;
		}
		return numerador.divide(denominador, DECIMALES_RATIO, RoundingMode.HALF_EVEN);
	}
}
