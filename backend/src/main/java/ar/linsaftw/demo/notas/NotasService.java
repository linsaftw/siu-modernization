package ar.linsaftw.demo.notas;

import static ar.linsaftw.demo.notas.NotasActor.ROL_ADMIN;
import static ar.linsaftw.demo.notas.NotasActor.ROL_DOCENTE;

import ar.linsaftw.demo.notas.NotasDtos.ActaComisionRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.ActaRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.ActaSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.AlumnoActaRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.EscalaComisionRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.CalificacionRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.CorreccionSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.EscalaRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.EscalaSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.HistorialRespuesta;
import ar.linsaftw.demo.notas.NotasDtos.MotivoSolicitud;
import ar.linsaftw.demo.notas.NotasDtos.NotaSolicitud;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reglas de notas y actas. Autorizacion por rol y tenant en servidor; toda mutacion de una acta
 * toma el bloqueo de la fila de la acta, por lo que cargas concurrentes se serializan.
 */
@Service
public class NotasService {

	private static final BigDecimal MAXIMO_NUMERIC = new BigDecimal("9999.99");

	private final EscalaNotaRepository escalas;
	private final ActaRepository actas;
	private final CalificacionRepository calificaciones;
	private final HistorialRepository historial;
	private final JdbcClient jdbc;

	public NotasService(EscalaNotaRepository escalas, ActaRepository actas, CalificacionRepository calificaciones,
			HistorialRepository historial, JdbcClient jdbc) {
		this.escalas = escalas;
		this.actas = actas;
		this.calificaciones = calificaciones;
		this.historial = historial;
		this.jdbc = jdbc;
	}

	@Transactional
	public EscalaRespuesta crearEscala(NotasActor actor, EscalaSolicitud solicitud) {
		actor.exigir(ROL_ADMIN);
		String nombre = solicitud.nombre().trim();
		BigDecimal minimo = solicitud.minimo();
		BigDecimal maximo = solicitud.maximo();
		BigDecimal aprobacion = solicitud.notaAprobacion();
		if (minimo.signum() < 0 || minimo.compareTo(maximo) >= 0) {
			throw invalida("El minimo debe ser no negativo y menor que el maximo.");
		}
		if (aprobacion.compareTo(minimo) < 0 || aprobacion.compareTo(maximo) > 0) {
			throw invalida("La nota de aprobacion debe estar dentro del rango de la escala.");
		}
		for (BigDecimal limite : List.of(minimo, maximo, aprobacion)) {
			if (limite.stripTrailingZeros().scale() > 2 || limite.compareTo(MAXIMO_NUMERIC) > 0) {
				throw invalida("Los limites admiten hasta 2 decimales y un valor maximo de 9999,99.");
			}
		}
		if (escalas.existsByInstitucionIdAndNombre(actor.institucionId(), nombre)) {
			throw NotasException.de(HttpStatus.CONFLICT, "ESCALA_DUPLICADA", "Ya existe una escala con ese nombre.");
		}
		EscalaNota escala = escalas.save(new EscalaNota(UUID.randomUUID(), actor.institucionId(), nombre,
				minimo.setScale(2, RoundingMode.UNNECESSARY), maximo.setScale(2, RoundingMode.UNNECESSARY),
				solicitud.decimales(), aprobacion.setScale(2, RoundingMode.UNNECESSARY), Instant.now()));
		return aEscala(escala);
	}

	@Transactional(readOnly = true)
	public List<EscalaRespuesta> listarEscalas(NotasActor actor) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		return escalas.findByInstitucionIdOrderByNombreAsc(actor.institucionId()).stream()
				.map(this::aEscala)
				.toList();
	}

	@Transactional
	public ActaRespuesta crearActa(NotasActor actor, ActaSolicitud solicitud) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		UUID institucion = actor.institucionId();
		EscalaNota escala = escalas.findByIdAndInstitucionId(solicitud.escalaId(), institucion)
				.orElseThrow(() -> noEncontrado("ESCALA_NO_ENCONTRADA", "La escala no existe en la institucion."));
		String comision = solicitud.comisionId().trim();
		String periodo = solicitud.periodo().trim();
		if (actas.existsByInstitucionIdAndComisionIdAndPeriodo(institucion, comision, periodo)) {
			throw NotasException.de(HttpStatus.CONFLICT, "ACTA_DUPLICADA",
					"Ya existe un acta para esa comision y periodo.");
		}
		Set<String> inscripciones = new LinkedHashSet<>();
		for (String inscripcion : solicitud.inscripcionIds()) {
			if (!inscripciones.add(inscripcion.trim())) {
				throw NotasException.de(HttpStatus.BAD_REQUEST, "INSCRIPCION_DUPLICADA",
						"La lista contiene inscripciones repetidas.");
			}
		}
		Instant ahora = Instant.now();
		Acta acta = actas.save(new Acta(UUID.randomUUID(), institucion, comision, periodo, escala.getId(),
				actor.id(), ahora));
		for (String inscripcion : inscripciones) {
			calificaciones.save(new Calificacion(UUID.randomUUID(), acta.getId(), institucion, inscripcion,
					actor.id(), ahora));
		}
		registrar(acta, null, TipoEvento.ACTA_CREADA, null, null, null, actor.id(), ahora);
		return vista(acta, escala);
	}

	@Transactional(readOnly = true)
	public ActaRespuesta verActa(NotasActor actor, UUID actaId) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		Acta acta = obtenerActa(actor, actaId);
		return vista(acta, escala(acta, actor));
	}

	/**
	 * Acta de una comision (la mas reciente, o la del periodo indicado). El docente solo ve comisiones
	 * que dicta (catalogo_comision.docente_usuario = usuario de la sesion); el admin ve cualquiera.
	 * Los alumnos salen solo con seudonimos sinteticos.
	 */
	@Transactional(readOnly = true)
	public ActaComisionRespuesta actaDeComision(NotasActor actor, String comisionId, String periodo) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		if (!actor.tiene(ROL_ADMIN) && !docenteDeComision(actor, comisionId)) {
			throw NotasException.de(HttpStatus.FORBIDDEN, "COMISION_NO_ASIGNADA",
					"La comision no esta asignada al docente de la sesion.");
		}
		List<Acta> candidatas = periodo == null
				? actas.findByInstitucionIdAndComisionIdOrderByCreadaEnDesc(actor.institucionId(), comisionId)
				: actas.findByInstitucionIdAndComisionIdAndPeriodoOrderByCreadaEnDesc(actor.institucionId(),
						comisionId, periodo.trim());
		if (candidatas.isEmpty()) {
			throw noEncontrado("ACTA_NO_ENCONTRADA", "La comision no tiene acta cargada.");
		}
		Acta acta = candidatas.get(0);
		EscalaNota escala = escala(acta, actor);
		int decimales = escala.getDecimales();
		List<Calificacion> filas = calificaciones.findByActaIdAndInstitucionIdOrderByInscripcionIdAsc(acta.getId(),
				actor.institucionId());
		Map<String, String> alumnos = alumnosDeInscripciones(actor.institucionCodigo(),
				filas.stream().map(Calificacion::getInscripcionId).toList());
		List<AlumnoActaRespuesta> vista = filas.stream().map(c -> {
			String legajo = alumnos.getOrDefault(c.getInscripcionId(), c.getInscripcionId());
			String valor = c.getValor() == null ? null : ValorNota.formatear(c.getValor(), decimales, false);
			return new AlumnoActaRespuesta(c.getInscripcionId(), legajo, "Alumno sintetico " + legajo, valor);
		}).toList();
		return new ActaComisionRespuesta(acta.getId(),
				acta.getEstado() == ActaEstado.CERRADA ? "cerrada" : "abierta",
				new EscalaComisionRespuesta(escala.getMinimo().setScale(decimales, RoundingMode.UNNECESSARY),
						escala.getMaximo().setScale(decimales, RoundingMode.UNNECESSARY), decimales,
						escala.getNotaAprobacion().setScale(decimales, RoundingMode.UNNECESSARY)),
				vista);
	}

	/**
	 * La comision es del docente solo si su docente_usuario es el usuario de la sesion y ese usuario
	 * pertenece a la institucion de la sesion (catalogo_comision no tiene tenant propio).
	 */
	private boolean docenteDeComision(NotasActor actor, String comisionId) {
		return jdbc.sql("""
				SELECT COUNT(*) FROM catalogo_comision c
				JOIN acc_usuario u ON u.usuario = c.docente_usuario
				WHERE c.id::text = :comision AND c.docente_usuario = :usuario AND u.institucion_id = :institucion
				""")
				.param("comision", comisionId)
				.param("usuario", actor.id())
				.param("institucion", actor.institucion())
				.query(Long.class)
				.single() > 0;
	}

	/** Mapa inscripcionId -> alumno_id (seudonimo) de la solicitud de inscripcion, filtrado por tenant. */
	private Map<String, String> alumnosDeInscripciones(String institucion, List<String> inscripciones) {
		Map<String, String> mapa = new HashMap<>();
		if (inscripciones.isEmpty()) {
			return mapa;
		}
		jdbc.sql("""
				SELECT id::text AS inscripcion, alumno_id
				FROM inscripcion_solicitud
				WHERE institucion_id = :institucion AND id::text IN (:ids)
				""")
				.param("institucion", institucion)
				.param("ids", inscripciones)
				.query((rs, n) -> Map.entry(rs.getString("inscripcion"), rs.getString("alumno_id")))
				.list()
				.forEach(e -> mapa.put(e.getKey(), e.getValue()));
		return mapa;
	}

	@Transactional
	public CalificacionRespuesta cargarNota(NotasActor actor, UUID actaId, String inscripcionId,
			NotaSolicitud solicitud) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		Acta acta = bloquearActa(actor, actaId);
		if (acta.estaCerrada()) {
			throw NotasException.de(HttpStatus.CONFLICT, "ACTA_CERRADA",
					"El acta esta cerrada. Use correccion auditada (administracion) o reapertura.");
		}
		EscalaNota escala = escala(acta, actor);
		Calificacion calificacion = obtenerCalificacion(acta, actor, inscripcionId);
		Entrada entrada = interpretar(solicitud, escala);
		TipoEvento tipo = calificacion.esPendiente() ? TipoEvento.NOTA_CARGADA : TipoEvento.NOTA_MODIFICADA;
		aplicar(actor, acta, calificacion, entrada, escala.getDecimales(), tipo, null);
		return aCalificacion(calificacion, escala);
	}

	@Transactional
	public ActaRespuesta cerrarActa(NotasActor actor, UUID actaId) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		Acta acta = bloquearActa(actor, actaId);
		if (acta.estaCerrada()) {
			throw NotasException.de(HttpStatus.CONFLICT, "ACTA_YA_CERRADA", "El acta ya esta cerrada.");
		}
		long pendientes = pendientes(acta, actor);
		if (pendientes > 0) {
			throw NotasException.de(HttpStatus.CONFLICT, "ACTA_INCOMPLETA",
					"Faltan " + pendientes + " calificaciones por cargar o marcar como ausente.");
		}
		Instant ahora = Instant.now();
		acta.cerrar(actor.id(), ahora);
		registrar(acta, null, TipoEvento.ACTA_CERRADA, null, null, null, actor.id(), ahora);
		return vista(acta, escala(acta, actor));
	}

	@Transactional
	public ActaRespuesta reabrirActa(NotasActor actor, UUID actaId, MotivoSolicitud solicitud) {
		actor.exigir(ROL_ADMIN);
		Acta acta = bloquearActa(actor, actaId);
		if (!acta.estaCerrada()) {
			throw NotasException.de(HttpStatus.CONFLICT, "ACTA_YA_ABIERTA", "El acta ya esta abierta.");
		}
		acta.reabrir();
		registrar(acta, null, TipoEvento.ACTA_REABIERTA, null, null, solicitud.motivo().trim(), actor.id(),
				Instant.now());
		return vista(acta, escala(acta, actor));
	}

	@Transactional
	public CalificacionRespuesta corregirNota(NotasActor actor, UUID actaId, String inscripcionId,
			CorreccionSolicitud solicitud) {
		actor.exigir(ROL_ADMIN);
		Acta acta = bloquearActa(actor, actaId);
		if (!acta.estaCerrada()) {
			throw NotasException.de(HttpStatus.CONFLICT, "ACTA_ABIERTA",
					"La correccion auditada aplica a actas cerradas; en actas abiertas cargue la nota directamente.");
		}
		EscalaNota escala = escala(acta, actor);
		Calificacion calificacion = obtenerCalificacion(acta, actor, inscripcionId);
		Entrada entrada = interpretar(new NotaSolicitud(solicitud.valor(), solicitud.ausente()), escala);
		boolean cambio = aplicar(actor, acta, calificacion, entrada, escala.getDecimales(),
				TipoEvento.CORRECCION_AUDITADA, solicitud.motivo().trim());
		if (!cambio) {
			throw NotasException.de(HttpStatus.CONFLICT, "SIN_CAMBIOS",
					"La correccion no modifica la calificacion actual.");
		}
		return aCalificacion(calificacion, escala);
	}

	@Transactional(readOnly = true)
	public List<HistorialRespuesta> verHistorial(NotasActor actor, UUID actaId) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		Acta acta = obtenerActa(actor, actaId);
		return historial.findByActaIdAndInstitucionIdOrderByOcurridoEnAscIdAsc(acta.getId(), actor.institucionId())
				.stream()
				.map(h -> new HistorialRespuesta(h.getId(), h.getInscripcionId(), h.getTipo().name(), h.getAntes(),
						h.getDespues(), h.getMotivo(), h.getActor(), h.getOcurridoEn()))
				.toList();
	}

	@Transactional(readOnly = true)
	public String exportarCsv(NotasActor actor, UUID actaId, boolean decimalComa) {
		actor.exigir(ROL_DOCENTE, ROL_ADMIN);
		Acta acta = obtenerActa(actor, actaId);
		EscalaNota escala = escala(acta, actor);
		List<String> encabezado = List.of("inscripcion_id", "valor", "estado");
		List<List<String>> filas = new ArrayList<>();
		for (Calificacion c : calificaciones.findByActaIdAndInstitucionIdOrderByInscripcionIdAsc(acta.getId(),
				actor.institucionId())) {
			String valor = c.getValor() == null ? "" : ValorNota.formatear(c.getValor(), escala.getDecimales(),
					decimalComa);
			String estado = c.isAusente() ? "AUSENTE" : c.esPendiente() ? "PENDIENTE" : "CALIFICADA";
			filas.add(List.of(c.getInscripcionId(), valor, estado));
		}
		return ExportadorCsv.generar(encabezado, filas, decimalComa);
	}

	public static boolean decimalComaValido(String decimal) {
		return "coma".equals(decimal) || "punto".equals(decimal);
	}

	/** Aplica la entrada si cambia el valor canonico; registra historial solo cuando hay cambio. */
	private boolean aplicar(NotasActor actor, Acta acta, Calificacion calificacion, Entrada entrada, int decimales,
			TipoEvento tipo, String motivo) {
		String antes = calificacion.etiqueta(decimales);
		String despues = canonico(entrada, decimales);
		if (antes.equals(despues)) {
			return false;
		}
		Instant ahora = Instant.now();
		BigDecimal nuevo = entrada.valor() == null ? null : entrada.valor().setScale(decimales,
				RoundingMode.UNNECESSARY);
		calificacion.asignar(nuevo, entrada.ausente(), actor.id(), ahora);
		registrar(acta, calificacion.getInscripcionId(), tipo, antes, despues, motivo, actor.id(), ahora);
		return true;
	}

	private void registrar(Acta acta, String inscripcionId, TipoEvento tipo, String antes, String despues,
			String motivo, String actor, Instant ahora) {
		historial.save(new HistorialEntrada(acta.getInstitucionId(), acta.getId(), inscripcionId, tipo, antes,
				despues, motivo, actor, ahora));
	}

	private record Entrada(BigDecimal valor, boolean ausente) {
	}

	private static Entrada interpretar(NotaSolicitud solicitud, EscalaNota escala) {
		if (solicitud == null) {
			throw NotasException.de(HttpStatus.BAD_REQUEST, "NOTA_VACIA", "Indique una nota o ausente.");
		}
		if (Boolean.TRUE.equals(solicitud.ausente())) {
			if (solicitud.valor() != null && !solicitud.valor().isBlank()) {
				throw NotasException.de(HttpStatus.BAD_REQUEST, "NOTA_AMBIGUA",
						"Indique valor o ausente, no ambos.");
			}
			return new Entrada(null, true);
		}
		return new Entrada(ValorNota.parsear(solicitud.valor(), escala), false);
	}

	private static String canonico(Entrada entrada, int decimales) {
		if (entrada.ausente()) {
			return Calificacion.AUSENTE;
		}
		return ValorNota.formatear(entrada.valor(), decimales, false);
	}

	private Acta obtenerActa(NotasActor actor, UUID actaId) {
		return actas.findByIdAndInstitucionId(actaId, actor.institucionId())
				.orElseThrow(() -> noEncontrado("ACTA_NO_ENCONTRADA", "El acta no existe."));
	}

	private Acta bloquearActa(NotasActor actor, UUID actaId) {
		return actas.bloquearPorId(actaId, actor.institucionId())
				.orElseThrow(() -> noEncontrado("ACTA_NO_ENCONTRADA", "El acta no existe."));
	}

	private EscalaNota escala(Acta acta, NotasActor actor) {
		return escalas.findByIdAndInstitucionId(acta.getEscalaId(), actor.institucionId())
				.orElseThrow(() -> noEncontrado("ESCALA_NO_ENCONTRADA", "La escala del acta no existe."));
	}

	private Calificacion obtenerCalificacion(Acta acta, NotasActor actor, String inscripcionId) {
		return calificaciones.findByActaIdAndInstitucionIdAndInscripcionId(acta.getId(), actor.institucionId(),
				inscripcionId).orElseThrow(() -> noEncontrado("INSCRIPCION_NO_EN_ACTA",
						"La inscripcion no pertenece a esta acta."));
	}

	private long pendientes(Acta acta, NotasActor actor) {
		return calificaciones.countByActaIdAndInstitucionIdAndValorIsNullAndAusenteFalse(acta.getId(),
				actor.institucionId());
	}

	private ActaRespuesta vista(Acta acta, EscalaNota escala) {
		List<CalificacionRespuesta> filas = calificaciones
				.findByActaIdAndInstitucionIdOrderByInscripcionIdAsc(acta.getId(), acta.getInstitucionId()).stream()
				.map(c -> aCalificacion(c, escala))
				.toList();
		long pendientes = calificaciones.countByActaIdAndInstitucionIdAndValorIsNullAndAusenteFalse(acta.getId(),
				acta.getInstitucionId());
		return new ActaRespuesta(acta.getId(), acta.getComisionId(), acta.getPeriodo(), acta.getEstado().name(),
				aEscala(escala), acta.getCreadaEn(), acta.getCerradaEn(), pendientes, filas);
	}

	private CalificacionRespuesta aCalificacion(Calificacion c, EscalaNota escala) {
		int decimales = escala.getDecimales();
		String valor = c.getValor() == null ? null : ValorNota.formatear(c.getValor(), decimales, false);
		String formateado = c.getValor() == null ? null : ValorNota.formatear(c.getValor(), decimales, true);
		Boolean aprobado = c.getValor() == null ? null : c.getValor().compareTo(escala.getNotaAprobacion()) >= 0;
		return new CalificacionRespuesta(c.getInscripcionId(), valor, formateado, c.isAusente(), aprobado);
	}

	private EscalaRespuesta aEscala(EscalaNota e) {
		return new EscalaRespuesta(e.getId(), e.getNombre(),
				ValorNota.formatear(e.getMinimo(), e.getDecimales(), false),
				ValorNota.formatear(e.getMaximo(), e.getDecimales(), false), e.getDecimales(),
				ValorNota.formatear(e.getNotaAprobacion(), e.getDecimales(), false));
	}

	private static NotasException invalida(String mensaje) {
		return NotasException.de(HttpStatus.BAD_REQUEST, "ESCALA_INVALIDA", mensaje);
	}

	private static NotasException noEncontrado(String codigo, String mensaje) {
		return NotasException.de(HttpStatus.NOT_FOUND, codigo, mensaje);
	}
}
