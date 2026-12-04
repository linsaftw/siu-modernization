package ar.linsaftw.demo.interop.servicio;

import ar.linsaftw.demo.interop.adaptadores.ConsultaOrigen;
import ar.linsaftw.demo.interop.adaptadores.PuertoFuenteOrigen;
import ar.linsaftw.demo.interop.adaptadores.RegistroOrigen;
import ar.linsaftw.demo.interop.dominio.EstadoRegistro;
import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import ar.linsaftw.demo.interop.reglas.ReglasCalidad;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Pipeline de ingesta del modulo interop: idempotencia por contenido del lote, validacion,
 * cuarentena, deduplicacion explicita, linaje y reproceso de cuarentena.
 *
 * <p>Reglas de deduplicacion (por clave canonica dentro de institucion y periodo):
 * <ol>
 *   <li>Clave nueva: se crea la entidad canonica y el registro queda ACEPTADO con linaje ORIGEN.</li>
 *   <li>Clave existente con la misma huella: el registro queda DUPLICADO con linaje DUPLICADO_MISMO_HASH.</li>
 *   <li>Clave existente con otra huella: el registro queda en QUARANTINE (CONFLICTO_DEDUP). La entidad
 *       conserva el primer valor aceptado; no se sobrescribe.</li>
 * </ol>
 */
@Service
public class IngestaService {

	public static final int MAX_REGISTROS_POR_LOTE = 10_000;

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final JdbcTemplate jdbc;
	private final Map<FuenteOrigen, PuertoFuenteOrigen> puertos = new EnumMap<>(FuenteOrigen.class);

	public IngestaService(JdbcTemplate jdbc, List<PuertoFuenteOrigen> puertosFuente) {
		this.jdbc = jdbc;
		for (PuertoFuenteOrigen p : puertosFuente) {
			puertos.put(p.fuente(), p);
		}
	}

	public record LoteResumen(long id, String fuente, String institucion, int periodo, boolean origenSintetico,
			String hashContenido, int totalRegistros, int aceptados, int duplicados, int quarantine, int reprocesos) {
	}

	public record ResultadoLote(LoteResumen lote, boolean yaRecibido) {
	}

	public record ResultadoReproceso(long loteId, int registrosReprocesados, LoteResumen lote) {
	}

	public record RegistroCuarentena(long id, int linea, String tipo, String motivo, Map<String, String> campos) {
	}

	public record LinajeItem(long registroId, long loteId, String fuente, int linea, String rol) {
	}

	public record EntidadResumen(long id, String tipo, String institucion, int periodo, String claveCanonica,
			long primerLoteId, List<LinajeItem> linaje) {
	}

	/** Genera datos sinteticos con el adaptador de la fuente y los ingiere como lote sintetico. */
	@Transactional
	public ResultadoLote ingerirSintetico(FuenteOrigen fuente, ConsultaOrigen consulta) {
		PuertoFuenteOrigen puerto = puertos.get(fuente);
		if (puerto == null) {
			throw new IllegalArgumentException("no hay adaptador sintetico para la fuente " + fuente);
		}
		return ingerir(fuente, consulta.institucion(), consulta.periodo(), true, puerto.leer(consulta));
	}

	/**
	 * Ingesta un lote. Si ya existe un lote con el mismo contenido para la fuente, institucion y periodo,
	 * devuelve ese lote sin reprocesar (idempotencia).
	 */
	@Transactional
	public ResultadoLote ingerir(FuenteOrigen fuente, String institucion, int periodo, boolean origenSintetico,
			List<RegistroOrigen> registros) {
		validarEntrada(fuente, institucion, periodo, registros);

		List<String> huellas = new ArrayList<>(registros.size());
		for (RegistroOrigen r : registros) {
			huellas.add(ReglasCalidad.hashRegistro(r.tipo(), r.campos()));
		}
		String hashLote = ReglasCalidad.sha256Hex(String.join("\n", huellas));

		List<Long> nuevo = jdbc.queryForList("""
				INSERT INTO interop_lote (fuente, institucion, periodo, origen_sintetico, hash_contenido)
				VALUES (?, ?, ?, ?, ?)
				ON CONFLICT (fuente, institucion, periodo, hash_contenido) DO NOTHING
				RETURNING id""", Long.class, fuente.name(), institucion, periodo, origenSintetico, hashLote);
		if (nuevo.isEmpty()) {
			long existente = primero(jdbc.queryForList(
					"SELECT id FROM interop_lote WHERE fuente = ? AND institucion = ? AND periodo = ? AND hash_contenido = ?",
					Long.class, fuente.name(), institucion, periodo, hashLote));
			return new ResultadoLote(leerLote(existente), true);
		}
		long loteId = nuevo.getFirst();

		List<Long> registroIds = new ArrayList<>(registros.size());
		for (int i = 0; i < registros.size(); i++) {
			RegistroOrigen r = registros.get(i);
			registroIds.add(jdbc.queryForObject("""
					INSERT INTO interop_registro (lote_id, linea, tipo, campos, hash_registro)
					VALUES (?, ?, ?, ?::jsonb, ?) RETURNING id""", Long.class,
					loteId, r.linea(), r.tipo().name(), aJson(r.campos()), huellas.get(i)));
		}
		for (long registroId : registroIds) {
			procesar(registroId, loteId, institucion, periodo);
		}
		actualizarContadores(loteId);
		return new ResultadoLote(leerLote(loteId), false);
	}

	/**
	 * Reprocesa los registros en cuarentena del lote con las reglas vigentes. Los ACEPTADO y DUPLICADO no
	 * se tocan, por lo que repetir el reproceso sin cambios de reglas no altera el resultado.
	 */
	@Transactional
	public ResultadoReproceso reprocesar(long loteId) {
		LoteResumen lote = leerLote(loteId);
		jdbc.queryForList("SELECT id FROM interop_lote WHERE id = ? FOR UPDATE", Long.class, loteId);
		List<Long> pendientes = jdbc.queryForList(
				"SELECT id FROM interop_registro WHERE lote_id = ? AND estado = 'QUARANTINE' ORDER BY linea",
				Long.class, loteId);
		for (long registroId : pendientes) {
			jdbc.update("UPDATE interop_registro SET estado = 'PENDIENTE', motivo = NULL, entidad_id = NULL WHERE id = ?",
					registroId);
			procesar(registroId, loteId, lote.institucion(), lote.periodo());
		}
		jdbc.update("UPDATE interop_lote SET reprocesos = reprocesos + 1, actualizado_en = now() WHERE id = ?", loteId);
		actualizarContadores(loteId);
		return new ResultadoReproceso(loteId, pendientes.size(), leerLote(loteId));
	}

	@Transactional(readOnly = true)
	public LoteResumen leerLote(long loteId) {
		return primeroOrThrow(jdbc.query("""
				SELECT id, fuente, institucion, periodo, origen_sintetico, hash_contenido,
				       total_registros, aceptados, duplicados, quarantine, reprocesos
				FROM interop_lote WHERE id = ?""", (rs, n) -> new LoteResumen(
				rs.getLong("id"), rs.getString("fuente"), rs.getString("institucion"), rs.getInt("periodo"),
				rs.getBoolean("origen_sintetico"), rs.getString("hash_contenido"), rs.getInt("total_registros"),
				rs.getInt("aceptados"), rs.getInt("duplicados"), rs.getInt("quarantine"), rs.getInt("reprocesos")),
				loteId), "lote " + loteId);
	}

	@Transactional(readOnly = true)
	public List<RegistroCuarentena> cuarentena(long loteId) {
		leerLote(loteId);
		return jdbc.query("""
				SELECT id, linea, tipo, motivo, campos::text AS campos
				FROM interop_registro WHERE lote_id = ? AND estado = 'QUARANTINE' ORDER BY linea""",
				(rs, n) -> new RegistroCuarentena(rs.getLong("id"), rs.getInt("linea"), rs.getString("tipo"),
						rs.getString("motivo"), leerCampos(rs.getString("campos"))), loteId);
	}

	@Transactional(readOnly = true)
	public EntidadResumen leerEntidad(long entidadId) {
		EntidadResumen base = primeroOrThrow(jdbc.query("""
				SELECT id, tipo, institucion, periodo, clave_canonica, primer_lote_id
				FROM interop_entidad WHERE id = ?""", (rs, n) -> new EntidadResumen(
				rs.getLong("id"), rs.getString("tipo"), rs.getString("institucion"), rs.getInt("periodo"),
				rs.getString("clave_canonica"), rs.getLong("primer_lote_id"), List.of()), entidadId),
				"entidad " + entidadId);
		List<LinajeItem> linaje = jdbc.query("""
				SELECT r.id AS registro_id, r.lote_id, l.fuente, r.linea, lj.rol
				FROM interop_linaje lj
				JOIN interop_registro r ON r.id = lj.registro_id
				JOIN interop_lote l ON l.id = r.lote_id
				WHERE lj.entidad_id = ? ORDER BY r.id""", (rs, n) -> new LinajeItem(
				rs.getLong("registro_id"), rs.getLong("lote_id"), rs.getString("fuente"), rs.getInt("linea"),
				rs.getString("rol")), entidadId);
		return new EntidadResumen(base.id(), base.tipo(), base.institucion(), base.periodo(), base.claveCanonica(),
				base.primerLoteId(), linaje);
	}

	private void procesar(long registroId, long loteId, String institucion, int periodo) {
		RegistroFila fila = primeroOrThrow(jdbc.query(
				"SELECT tipo, campos::text AS campos, hash_registro FROM interop_registro WHERE id = ?",
				(rs, n) -> new RegistroFila(TipoRegistro.valueOf(rs.getString("tipo")),
						leerCampos(rs.getString("campos")), rs.getString("hash_registro")),
				registroId), "registro " + registroId);

		Optional<String> motivo = ReglasCalidad.validar(fila.tipo(), fila.campos(), periodo);
		if (motivo.isPresent()) {
			marcar(registroId, EstadoRegistro.QUARANTINE, motivo.get(), null);
			return;
		}

		String clave = ReglasCalidad.claveCanonica(fila.tipo(), institucion, periodo, fila.campos());
		jdbc.update("UPDATE interop_registro SET clave_canonica = ? WHERE id = ?", clave, registroId);

		List<Long> insertada = jdbc.queryForList("""
				INSERT INTO interop_entidad (tipo, institucion, periodo, clave_canonica, hash_contenido, campos, primer_lote_id)
				VALUES (?, ?, ?, ?, ?, ?::jsonb, ?)
				ON CONFLICT (tipo, institucion, periodo, clave_canonica) DO NOTHING
				RETURNING id""", Long.class,
				fila.tipo().name(), institucion, periodo, clave, fila.huella(), aJson(fila.campos()), loteId);
		if (!insertada.isEmpty()) {
			long entidadId = insertada.getFirst();
			marcar(registroId, EstadoRegistro.ACEPTADO, null, entidadId);
			jdbc.update("INSERT INTO interop_linaje (entidad_id, registro_id, rol) VALUES (?, ?, 'ORIGEN')",
					entidadId, registroId);
			return;
		}

		EntidadHuella existente = primeroOrThrow(jdbc.query("""
				SELECT id, hash_contenido FROM interop_entidad
				WHERE tipo = ? AND institucion = ? AND periodo = ? AND clave_canonica = ?""",
				(rs, n) -> new EntidadHuella(rs.getLong("id"), rs.getString("hash_contenido")),
				fila.tipo().name(), institucion, periodo, clave), "entidad de clave " + clave);

		if (existente.huella().equals(fila.huella())) {
			marcar(registroId, EstadoRegistro.DUPLICADO, "DUPLICADO_MISMO_HASH", existente.id());
			jdbc.update("""
					INSERT INTO interop_linaje (entidad_id, registro_id, rol)
					VALUES (?, ?, 'DUPLICADO_MISMO_HASH') ON CONFLICT (entidad_id, registro_id) DO NOTHING""",
					existente.id(), registroId);
		} else {
			marcar(registroId, EstadoRegistro.QUARANTINE, "CONFLICTO_DEDUP:entidad=" + existente.id(), existente.id());
		}
	}

	private void marcar(long registroId, EstadoRegistro estado, String motivo, Long entidadId) {
		jdbc.update("UPDATE interop_registro SET estado = ?, motivo = ?, entidad_id = ? WHERE id = ?",
				estado.name(), motivo, entidadId, registroId);
	}

	private void actualizarContadores(long loteId) {
		jdbc.update("""
				UPDATE interop_lote l SET
				  total_registros = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id),
				  aceptados = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id AND r.estado = 'ACEPTADO'),
				  duplicados = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id AND r.estado = 'DUPLICADO'),
				  quarantine = (SELECT count(*) FROM interop_registro r WHERE r.lote_id = l.id AND r.estado = 'QUARANTINE'),
				  actualizado_en = now()
				WHERE l.id = ?""", loteId);
	}

	private static void validarEntrada(FuenteOrigen fuente, String institucion, int periodo,
			List<RegistroOrigen> registros) {
		if (fuente == null) {
			throw new IllegalArgumentException("fuente es obligatoria");
		}
		if (institucion == null || !institucion.matches("[0-9]{4,8}")) {
			throw new IllegalArgumentException("institucion debe tener entre 4 y 8 digitos");
		}
		if (periodo < 2000 || periodo > 2100) {
			throw new IllegalArgumentException("periodo fuera de rango 2000..2100");
		}
		if (registros == null || registros.isEmpty()) {
			throw new IllegalArgumentException("el lote no tiene registros");
		}
		if (registros.size() > MAX_REGISTROS_POR_LOTE) {
			throw new IllegalArgumentException("el lote supera " + MAX_REGISTROS_POR_LOTE + " registros");
		}
		Set<Integer> lineas = new HashSet<>();
		for (RegistroOrigen r : registros) {
			if (r.fuente() != fuente) {
				throw new IllegalArgumentException("linea " + r.linea() + " pertenece a otra fuente");
			}
			if (!fuente.admite(r.tipo())) {
				throw new IllegalArgumentException("la fuente " + fuente + " no admite el tipo " + r.tipo());
			}
			if (!lineas.add(r.linea())) {
				throw new IllegalArgumentException("linea duplicada en el lote: " + r.linea());
			}
		}
	}

	private static String aJson(Map<String, String> campos) {
		return JSON.writeValueAsString(campos);
	}

	@SuppressWarnings("unchecked")
	private static Map<String, String> leerCampos(String json) {
		return JSON.readValue(json, Map.class);
	}

	private static long primero(List<Long> valores) {
		return primeroOrThrow(valores, "fila");
	}

	private static <T> T primeroOrThrow(List<T> valores, String que) {
		if (valores.isEmpty()) {
			throw new NoSuchElementException(que + " no existe");
		}
		return valores.getFirst();
	}

	private record RegistroFila(TipoRegistro tipo, Map<String, String> campos, String huella) {
	}

	private record EntidadHuella(long id, String huella) {
	}
}
