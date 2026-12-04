package ar.linsaftw.demo.simulador;

import ar.linsaftw.demo.simulador.ModeloSimulacion.TipoRestriccion;
import ar.linsaftw.demo.simulador.SimuladorApi.ComisionVista;
import ar.linsaftw.demo.simulador.SimuladorApi.CorridaVista;
import ar.linsaftw.demo.simulador.SimuladorApi.DocenteVista;
import ar.linsaftw.demo.simulador.SimuladorApi.EscenarioVista;
import ar.linsaftw.demo.simulador.SimuladorApi.RestriccionVista;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Acceso JDBC al esquema sim_* (V900). Todo el SQL del modulo vive aqui. */
@Repository
class SimuladorRepositorio {

	private static final String SQL_ESCENARIO = """
			SELECT id, institucion_codigo, periodo, nombre, semanas_dictado, costo_hora_referencia,
			       incertidumbre, version, creado_en
			FROM sim_escenario
			""";

	private static final String SQL_COMISION = """
			SELECT c.id, c.materia_codigo, c.comision_codigo, c.cupo_maximo, c.alumnos_esperados,
			       c.horas_frente_semana, c.horas_no_docentes_semana, d.codigo AS docente_codigo
			FROM sim_comision c
			LEFT JOIN sim_docente d ON d.id = c.docente_id
			""";

	private final JdbcClient jdbc;

	SimuladorRepositorio(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	void insertarEscenario(UUID id, String institucion, String periodo, String nombre, int semanas,
			BigDecimal costoHora, BigDecimal incertidumbre) {
		jdbc.sql("""
				INSERT INTO sim_escenario (id, institucion_codigo, periodo, nombre, semanas_dictado,
				                           costo_hora_referencia, incertidumbre)
				VALUES (:id, :inst, :periodo, :nombre, :semanas, :costo, :u)
				""")
				.param("id", id).param("inst", institucion).param("periodo", periodo)
				.param("nombre", nombre).param("semanas", semanas).param("costo", costoHora)
				.param("u", incertidumbre)
				.update();
	}

	Optional<EscenarioVista> buscarEscenario(UUID id) {
		return jdbc.sql(SQL_ESCENARIO + " WHERE id = :id").param("id", id)
				.query(SimuladorRepositorio::mapEscenario).optional();
	}

	/** Bloqueo de fila: serializa escrituras del mismo escenario y el calculo persistido. */
	Optional<EscenarioVista> bloquearEscenario(UUID id) {
		return jdbc.sql(SQL_ESCENARIO + " WHERE id = :id FOR UPDATE").param("id", id)
				.query(SimuladorRepositorio::mapEscenario).optional();
	}

	List<EscenarioVista> listarEscenarios(String institucion, String periodo) {
		StringBuilder sql = new StringBuilder(SQL_ESCENARIO).append(" WHERE 1 = 1");
		if (institucion != null) {
			sql.append(" AND institucion_codigo = :inst");
		}
		if (periodo != null) {
			sql.append(" AND periodo = :periodo");
		}
		sql.append(" ORDER BY institucion_codigo, periodo, nombre");
		var consulta = jdbc.sql(sql.toString());
		if (institucion != null) {
			consulta = consulta.param("inst", institucion);
		}
		if (periodo != null) {
			consulta = consulta.param("periodo", periodo);
		}
		return consulta.query(SimuladorRepositorio::mapEscenario).list();
	}

	void incrementarVersion(UUID escenarioId) {
		jdbc.sql("UPDATE sim_escenario SET version = version + 1 WHERE id = :id")
				.param("id", escenarioId).update();
	}

	void insertarDocente(UUID id, UUID escenarioId, String codigo, BigDecimal contratadas, BigDecimal reportadas) {
		jdbc.sql("""
				INSERT INTO sim_docente (id, escenario_id, codigo, horas_contratadas, horas_reportadas)
				VALUES (:id, :esc, :codigo, :contratadas, :reportadas)
				""")
				.param("id", id).param("esc", escenarioId).param("codigo", codigo)
				.param("contratadas", contratadas).param("reportadas", reportadas)
				.update();
	}

	Optional<UUID> buscarDocenteId(UUID escenarioId, String codigo) {
		return jdbc.sql("SELECT id FROM sim_docente WHERE escenario_id = :esc AND codigo = :codigo")
				.param("esc", escenarioId).param("codigo", codigo)
				.query((rs, n) -> rs.getObject("id", UUID.class)).optional();
	}

	List<DocenteVista> listarDocentes(UUID escenarioId) {
		return jdbc.sql("""
				SELECT id, codigo, horas_contratadas, horas_reportadas
				FROM sim_docente WHERE escenario_id = :esc ORDER BY codigo
				""")
				.param("esc", escenarioId)
				.query((rs, n) -> new DocenteVista(rs.getObject("id", UUID.class), rs.getString("codigo"),
						rs.getBigDecimal("horas_contratadas"), rs.getBigDecimal("horas_reportadas")))
				.list();
	}

	void insertarComision(UUID id, UUID escenarioId, String materia, String comision, int cupo, int alumnos,
			BigDecimal frente, BigDecimal noDocentes, UUID docenteId) {
		jdbc.sql("""
				INSERT INTO sim_comision (id, escenario_id, materia_codigo, comision_codigo, cupo_maximo,
				                          alumnos_esperados, horas_frente_semana, horas_no_docentes_semana, docente_id)
				VALUES (:id, :esc, :materia, :comision, :cupo, :alumnos, :frente, :noDoc, :docente)
				""")
				.param("id", id).param("esc", escenarioId).param("materia", materia)
				.param("comision", comision).param("cupo", cupo).param("alumnos", alumnos)
				.param("frente", frente).param("noDoc", noDocentes).param("docente", docenteId)
				.update();
	}

	int reasignarComision(UUID escenarioId, UUID comisionId, UUID docenteId) {
		return jdbc.sql("UPDATE sim_comision SET docente_id = :docente WHERE id = :id AND escenario_id = :esc")
				.param("docente", docenteId).param("id", comisionId).param("esc", escenarioId)
				.update();
	}

	Optional<ComisionVista> buscarComision(UUID escenarioId, UUID comisionId) {
		return jdbc.sql(SQL_COMISION + " WHERE c.escenario_id = :esc AND c.id = :id")
				.param("esc", escenarioId).param("id", comisionId)
				.query(SimuladorRepositorio::mapComision).optional();
	}

	List<ComisionVista> listarComisiones(UUID escenarioId) {
		return jdbc.sql(SQL_COMISION + """
				WHERE c.escenario_id = :esc ORDER BY c.materia_codigo, c.comision_codigo
				""")
				.param("esc", escenarioId)
				.query(SimuladorRepositorio::mapComision).list();
	}

	void insertarRestriccion(UUID id, UUID escenarioId, TipoRestriccion tipo, String materia, BigDecimal valor) {
		jdbc.sql("""
				INSERT INTO sim_restriccion (id, escenario_id, tipo, materia_codigo, valor)
				VALUES (:id, :esc, :tipo, :materia, :valor)
				""")
				.param("id", id).param("esc", escenarioId).param("tipo", tipo.name())
				.param("materia", materia).param("valor", valor)
				.update();
	}

	List<RestriccionVista> listarRestricciones(UUID escenarioId) {
		return jdbc.sql("""
				SELECT id, tipo, materia_codigo, valor FROM sim_restriccion
				WHERE escenario_id = :esc ORDER BY tipo, materia_codigo, valor
				""")
				.param("esc", escenarioId)
				.query((rs, n) -> new RestriccionVista(rs.getObject("id", UUID.class),
						TipoRestriccion.valueOf(rs.getString("tipo")), rs.getString("materia_codigo"),
						rs.getBigDecimal("valor")))
				.list();
	}

	void insertarCorrida(UUID id, UUID escenarioId, long version, String hash, BigDecimal contratadas,
			BigDecimal asignadasSemana, BigDecimal costoBase, int violaciones) {
		jdbc.sql("""
				INSERT INTO sim_corrida (id, escenario_id, escenario_version, hash_entradas,
				                         horas_contratadas_total, horas_asignadas_semana, costo_base, violaciones)
				VALUES (:id, :esc, :version, :hash, :contratadas, :asignadas, :costo, :violaciones)
				""")
				.param("id", id).param("esc", escenarioId).param("version", version).param("hash", hash)
				.param("contratadas", contratadas).param("asignadas", asignadasSemana)
				.param("costo", costoBase).param("violaciones", violaciones)
				.update();
	}

	Optional<CorridaVista> buscarCorrida(UUID id) {
		return jdbc.sql(SQL_CORRIDA + " WHERE id = :id").param("id", id)
				.query(SimuladorRepositorio::mapCorrida).optional();
	}

	List<CorridaVista> listarCorridas(UUID escenarioId) {
		return jdbc.sql(SQL_CORRIDA + " WHERE escenario_id = :esc ORDER BY creado_en DESC, id")
				.param("esc", escenarioId)
				.query(SimuladorRepositorio::mapCorrida).list();
	}

	private static final String SQL_CORRIDA = """
			SELECT id, escenario_version, hash_entradas, horas_contratadas_total, horas_asignadas_semana,
			       costo_base, violaciones, creado_en
			FROM sim_corrida
			""";

	private static EscenarioVista mapEscenario(ResultSet rs, int n) throws SQLException {
		return new EscenarioVista(rs.getObject("id", UUID.class), rs.getString("institucion_codigo"),
				rs.getString("periodo"), rs.getString("nombre"), rs.getInt("semanas_dictado"),
				rs.getBigDecimal("costo_hora_referencia"), rs.getBigDecimal("incertidumbre"),
				rs.getLong("version"), rs.getObject("creado_en", OffsetDateTime.class));
	}

	private static ComisionVista mapComision(ResultSet rs, int n) throws SQLException {
		return new ComisionVista(rs.getObject("id", UUID.class), rs.getString("materia_codigo"),
				rs.getString("comision_codigo"), rs.getInt("cupo_maximo"), rs.getInt("alumnos_esperados"),
				rs.getBigDecimal("horas_frente_semana"), rs.getBigDecimal("horas_no_docentes_semana"),
				rs.getString("docente_codigo"));
	}

	private static CorridaVista mapCorrida(ResultSet rs, int n) throws SQLException {
		return new CorridaVista(rs.getObject("id", UUID.class), rs.getLong("escenario_version"),
				rs.getString("hash_entradas"), rs.getBigDecimal("horas_contratadas_total"),
				rs.getBigDecimal("horas_asignadas_semana"), rs.getBigDecimal("costo_base"),
				rs.getInt("violaciones"), rs.getObject("creado_en", OffsetDateTime.class));
	}
}
