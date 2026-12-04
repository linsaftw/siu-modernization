package ar.linsaftw.demo.pagos.persistencia;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import ar.linsaftw.demo.pagos.dominio.EventoWebhook;
import ar.linsaftw.demo.pagos.dominio.OrdenPago;

/** Acceso JDBC a las tablas pago_*. Todas las escrituras van dentro de la transaccion del servicio. */
@Repository
public class PagosRepositorio {

	private static final String COLUMNAS_ORDEN = """
			id, pagador_ref, institucion_codigo, concepto, monto, moneda, estado, referencia,
			huella_solicitud, creado_en, actualizado_en
			""";

	private final JdbcClient jdbc;

	public PagosRepositorio(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Inserta la orden si no existe la pareja (pagador, idempotency_key). Devuelve true si se inserto. */
	public boolean insertarOrden(NuevaOrden orden) {
		int filas = jdbc.sql("""
				INSERT INTO pago_orden (id, pagador_ref, institucion_codigo, concepto, monto, moneda, estado,
				    referencia, idempotency_key, huella_solicitud, creado_en, actualizado_en)
				VALUES (:id, :pagador, :institucion, :concepto, :monto, :moneda, 'PENDIENTE',
				    :referencia, :idemKey, :huella, :ahora, :ahora)
				ON CONFLICT DO NOTHING
				""")
				.param("id", orden.id())
				.param("pagador", orden.pagadorRef())
				.param("institucion", orden.institucionCodigo())
				.param("concepto", orden.concepto())
				.param("monto", orden.monto())
				.param("moneda", orden.moneda())
				.param("referencia", orden.referencia())
				.param("idemKey", orden.idempotencyKey())
				.param("huella", orden.huellaSolicitud())
				.param("ahora", ts(orden.ahora()))
				.update();
		return filas == 1;
	}

	public Optional<OrdenPago> buscarOrden(UUID id) {
		return jdbc.sql("SELECT " + COLUMNAS_ORDEN + " FROM pago_orden WHERE id = :id")
				.param("id", id)
				.query(this::mapearOrden)
				.optional();
	}

	public Optional<OrdenPago> buscarPorIdempotencia(String pagadorRef, String idempotencyKey) {
		return jdbc.sql("SELECT " + COLUMNAS_ORDEN
				+ " FROM pago_orden WHERE pagador_ref = :pagador AND idempotency_key = :idemKey")
				.param("pagador", pagadorRef)
				.param("idemKey", idempotencyKey)
				.query(this::mapearOrden)
				.optional();
	}

	/** Bloquea la fila de la orden (SELECT ... FOR UPDATE) para serializar eventos sobre la misma orden. */
	public Optional<OrdenPago> bloquearPorReferencia(String referencia) {
		return jdbc.sql("SELECT " + COLUMNAS_ORDEN + " FROM pago_orden WHERE referencia = :ref FOR UPDATE")
				.param("ref", referencia)
				.query(this::mapearOrden)
				.optional();
	}

	public void cambiarEstado(UUID ordenId, OrdenPago.Estado nuevo, Instant ahora) {
		jdbc.sql("UPDATE pago_orden SET estado = :estado, actualizado_en = :ahora WHERE id = :id")
				.param("estado", nuevo.name())
				.param("ahora", ts(ahora))
				.param("id", ordenId)
				.update();
	}

	/** Registra el evento; devuelve false si el event_id ya existia (reenvio del proveedor). */
	public boolean insertarEvento(EventoWebhook evento, String payloadSha256, Instant ahora) {
		int filas = jdbc.sql("""
				INSERT INTO pago_evento_proveedor (event_id, orden_id, tipo, referencia, monto, moneda,
				    resultado, payload_sha256, recibido_en)
				VALUES (:eventId, NULL, :tipo, :referencia, :monto, :moneda, 'EN_PROCESO', :sha, :ahora)
				ON CONFLICT (event_id) DO NOTHING
				""")
				.param("eventId", evento.eventId())
				.param("tipo", evento.tipo())
				.param("referencia", evento.referencia())
				.param("monto", evento.monto())
				.param("moneda", evento.moneda())
				.param("sha", payloadSha256)
				.param("ahora", ts(ahora))
				.update();
		return filas == 1;
	}

	public void resolverEvento(String eventId, UUID ordenId, String resultado) {
		jdbc.sql("UPDATE pago_evento_proveedor SET orden_id = :orden, resultado = :resultado WHERE event_id = :id")
				.param("orden", ordenId)
				.param("resultado", resultado)
				.param("id", eventId)
				.update();
	}

	public void insertarAsiento(UUID asientoId, UUID ordenId, String eventId, LocalDate fecha, String moneda,
			BigDecimal monto, Instant ahora, String cuentaDebe, String cuentaHaber) {
		jdbc.sql("""
				INSERT INTO pago_asiento (id, orden_id, evento_id, fecha, moneda, monto, creado_en)
				VALUES (:id, :orden, :evento, :fecha, :moneda, :monto, :ahora)
				""")
				.param("id", asientoId)
				.param("orden", ordenId)
				.param("evento", eventId)
				.param("fecha", fecha)
				.param("moneda", moneda)
				.param("monto", monto)
				.param("ahora", ts(ahora))
				.update();
		insertarLinea(asientoId, 1, cuentaDebe, monto, BigDecimal.ZERO);
		insertarLinea(asientoId, 2, cuentaHaber, BigDecimal.ZERO, monto);
	}

	private void insertarLinea(UUID asientoId, int numero, String cuenta, BigDecimal debe, BigDecimal haber) {
		jdbc.sql("""
				INSERT INTO pago_asiento_linea (asiento_id, numero_linea, cuenta_codigo, debe, haber)
				VALUES (:asiento, :linea, :cuenta, :debe, :haber)
				""")
				.param("asiento", asientoId)
				.param("linea", numero)
				.param("cuenta", cuenta)
				.param("debe", debe)
				.param("haber", haber)
				.update();
	}

	public Optional<Instant> fechaAcreditacion(UUID ordenId) {
		return jdbc.sql("SELECT creado_en FROM pago_asiento WHERE orden_id = :orden")
				.param("orden", ordenId)
				.query((rs, n) -> instante(rs, "creado_en"))
				.optional();
	}

	public Optional<String> sha256DocumentoGuardado(UUID ordenId) {
		return jdbc.sql("SELECT sha256 FROM pago_documento WHERE orden_id = :orden")
				.param("orden", ordenId)
				.query((rs, n) -> rs.getString("sha256"))
				.optional();
	}

	public void insertarDocumento(UUID ordenId, String numero, String sha256, Instant ahora) {
		jdbc.sql("""
				INSERT INTO pago_documento (orden_id, numero, sha256, emitido_en)
				VALUES (:orden, :numero, :sha, :ahora)
				""")
				.param("orden", ordenId)
				.param("numero", numero)
				.param("sha", sha256)
				.param("ahora", ts(ahora))
				.update();
	}

	/** Totales de partida doble por moneda, de asientos con fecha en [desde, hasta]. */
	public List<TotalMoneda> totalesPorMoneda(LocalDate desde, LocalDate hasta) {
		return jdbc.sql("""
				SELECT a.moneda, COUNT(DISTINCT a.id) AS asientos,
				       COALESCE(SUM(l.debe), 0) AS debe, COALESCE(SUM(l.haber), 0) AS haber
				FROM pago_asiento a
				JOIN pago_asiento_linea l ON l.asiento_id = a.id
				WHERE a.fecha BETWEEN :desde AND :hasta
				GROUP BY a.moneda
				ORDER BY a.moneda
				""")
				.param("desde", desde)
				.param("hasta", hasta)
				.query((rs, n) -> new TotalMoneda(rs.getString("moneda").trim(), rs.getLong("asientos"),
						rs.getBigDecimal("debe"), rs.getBigDecimal("haber")))
				.list();
	}

	public long asientosDesbalanceados() {
		return jdbc.sql("""
				SELECT COUNT(*) FROM (
				    SELECT a.id FROM pago_asiento a
				    JOIN pago_asiento_linea l ON l.asiento_id = a.id
				    GROUP BY a.id
				    HAVING SUM(l.debe) <> SUM(l.haber)
				) x
				""")
				.query(Long.class)
				.single();
	}

	public long acreditadasSinAsiento() {
		return jdbc.sql("""
				SELECT COUNT(*) FROM pago_orden o
				WHERE o.estado = 'ACREDITADA'
				  AND NOT EXISTS (SELECT 1 FROM pago_asiento a WHERE a.orden_id = o.id)
				""")
				.query(Long.class)
				.single();
	}

	public Map<String, Long> eventosPorResultado() {
		Map<String, Long> conteos = new LinkedHashMap<>();
		jdbc.sql("SELECT resultado, COUNT(*) AS n FROM pago_evento_proveedor GROUP BY resultado ORDER BY resultado")
				.query((rs, n) -> Map.entry(rs.getString("resultado"), rs.getLong("n")))
				.list()
				.forEach(e -> conteos.put(e.getKey(), e.getValue()));
		return conteos;
	}

	private OrdenPago mapearOrden(ResultSet rs, int n) throws SQLException {
		return new OrdenPago(
				rs.getObject("id", UUID.class),
				rs.getString("pagador_ref"),
				rs.getString("institucion_codigo"),
				rs.getString("concepto"),
				rs.getBigDecimal("monto"),
				rs.getString("moneda").trim(),
				OrdenPago.Estado.valueOf(rs.getString("estado")),
				rs.getString("referencia"),
				rs.getString("huella_solicitud").trim(),
				instante(rs, "creado_en"),
				instante(rs, "actualizado_en"));
	}

	private static OffsetDateTime ts(Instant instante) {
		return OffsetDateTime.ofInstant(instante, ZoneOffset.UTC);
	}

	private static Instant instante(ResultSet rs, String columna) throws SQLException {
		return rs.getObject(columna, OffsetDateTime.class).toInstant();
	}

	/** Lectura de operaciones fixture (sandbox) para la conciliacion de administracion. */
	public Optional<String> codigoInstitucion(long institucionId) {
		return jdbc.sql("SELECT codigo FROM acc_institucion WHERE id = :id")
				.param("id", institucionId)
				.query((rs, n) -> rs.getString("codigo"))
				.optional();
	}

	public List<OperacionSandbox> listarOperaciones(String institucionCodigo) {
		return jdbc.sql("""
				SELECT id, referencia, monto, moneda, estado FROM pago_orden
				WHERE institucion_codigo = :codigo
				ORDER BY creado_en, referencia
				""")
				.param("codigo", institucionCodigo)
				.query((rs, n) -> new OperacionSandbox(rs.getObject("id", UUID.class), rs.getString("referencia"),
						rs.getBigDecimal("monto"), rs.getString("moneda").trim(), rs.getString("estado")))
				.list();
	}

	/** Lectura de asientos contables del sandbox, con la referencia de la orden acreditada. */
	public List<AsientoSandbox> listarAsientos(String institucionCodigo) {
		return jdbc.sql("""
				SELECT o.referencia, a.monto FROM pago_asiento a
				JOIN pago_orden o ON o.id = a.orden_id
				WHERE o.institucion_codigo = :codigo
				ORDER BY a.fecha, o.referencia
				""")
				.param("codigo", institucionCodigo)
				.query((rs, n) -> new AsientoSandbox(rs.getString("referencia"), rs.getBigDecimal("monto")))
				.list();
	}

	public record OperacionSandbox(UUID id, String referencia, BigDecimal monto, String moneda, String estado) {
	}

	public record AsientoSandbox(String referencia, BigDecimal monto) {
	}

	public record NuevaOrden(UUID id, String pagadorRef, String institucionCodigo, String concepto,
			BigDecimal monto, String moneda, String referencia, String idempotencyKey, String huellaSolicitud,
			Instant ahora) {
	}

	public record TotalMoneda(String moneda, long asientos, BigDecimal debe, BigDecimal haber) {
	}
}
