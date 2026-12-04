package ar.linsaftw.demo.interop.servicio;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Agregados por institucion y periodo sobre entidades canonicas. Los grupos con menos de
 * {@code interop.agregados.minimo-grupo} registros se suprimen (valor nulo y marca suprimido).
 */
@Service
public class AgregadoService {

	public record Celda(String clave, Long valor, boolean suprimido) {
	}

	public record Calidad(String fuente, long totalRegistros, long aceptados, long duplicados, long quarantine) {
	}

	public record Agregado(String institucion, int periodo, int minimoGrupo, List<Celda> entidadesPorTipo,
			List<Celda> entidadesPorFuenteYTipo, List<Celda> actividadesPorResultado, List<Calidad> calidadPorFuente) {
	}

	private final JdbcTemplate jdbc;
	private final int minimoGrupo;

	public AgregadoService(JdbcTemplate jdbc, @Value("${interop.agregados.minimo-grupo:5}") int minimoGrupo) {
		this.jdbc = jdbc;
		this.minimoGrupo = minimoGrupo;
	}

	@Transactional(readOnly = true)
	public Agregado resumen(String institucion, int periodo) {
		return new Agregado(institucion, periodo, minimoGrupo,
				celdas("""
						SELECT tipo AS clave, count(*) AS valor FROM interop_entidad
						WHERE institucion = ? AND periodo = ? GROUP BY tipo ORDER BY tipo""", institucion, periodo),
				celdas("""
						SELECT l.fuente || '|' || e.tipo AS clave, count(*) AS valor
						FROM interop_entidad e JOIN interop_lote l ON l.id = e.primer_lote_id
						WHERE e.institucion = ? AND e.periodo = ?
						GROUP BY l.fuente, e.tipo ORDER BY 1""", institucion, periodo),
				celdas("""
						SELECT COALESCE(campos->>'resultado', 'SIN_DATO') AS clave, count(*) AS valor
						FROM interop_entidad WHERE tipo = 'ACTIVIDAD' AND institucion = ? AND periodo = ?
						GROUP BY 1 ORDER BY 1""", institucion, periodo),
				jdbc.query("""
						SELECT fuente, sum(total_registros)::bigint AS total, sum(aceptados)::bigint AS aceptados,
						       sum(duplicados)::bigint AS duplicados, sum(quarantine)::bigint AS quarantine
						FROM interop_lote WHERE institucion = ? AND periodo = ?
						GROUP BY fuente ORDER BY fuente""",
						(rs, n) -> new Calidad(rs.getString("fuente"), rs.getLong("total"), rs.getLong("aceptados"),
								rs.getLong("duplicados"), rs.getLong("quarantine")),
						institucion, periodo));
	}

	private List<Celda> celdas(String sql, String institucion, int periodo) {
		return jdbc.query(sql, (rs, n) -> {
			long valor = rs.getLong("valor");
			boolean suprimido = valor < minimoGrupo;
			return new Celda(rs.getString("clave"), suprimido ? null : valor, suprimido);
		}, institucion, periodo);
	}
}
