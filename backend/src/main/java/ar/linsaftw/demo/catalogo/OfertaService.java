package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionDocenteDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearComisionRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPeriodoRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PeriodoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.TurnoDto;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Periodos lectivos, comisiones, turnos y cupos (G07). Los cupos se mueven solo con UPDATE condicional. */
@Service
public class OfertaService {

	private static final Set<String> DIAS_VALIDOS = Set.of("LU", "MA", "MI", "JU", "VI", "SA");

	/** Franja horaria fija por turno; la usa la API de turnos y el seeder demo. */
	private static final Map<Tipos.Turno, LocalTime[]> FRANJAS = Map.of(
			Tipos.Turno.MANANA, new LocalTime[] { LocalTime.of(8, 0), LocalTime.of(10, 30) },
			Tipos.Turno.TARDE, new LocalTime[] { LocalTime.of(14, 0), LocalTime.of(16, 30) },
			Tipos.Turno.NOCHE, new LocalTime[] { LocalTime.of(18, 30), LocalTime.of(21, 0) });

	private final PeriodoLectivoRepository periodos;
	private final ComisionRepository comisiones;
	private final MateriaRepository materias;
	private final CorrelatividadRepository correlatividades;

	public OfertaService(PeriodoLectivoRepository periodos, ComisionRepository comisiones,
			MateriaRepository materias, CorrelatividadRepository correlatividades) {
		this.periodos = periodos;
		this.comisiones = comisiones;
		this.materias = materias;
		this.correlatividades = correlatividades;
	}

	public static LocalTime[] franjaDe(Tipos.Turno turno) {
		return FRANJAS.get(turno).clone();
	}

	public List<TurnoDto> listarTurnos() {
		return Arrays.stream(Tipos.Turno.values())
				.map(t -> new TurnoDto(t.name(), etiquetaTurno(t), FRANJAS.get(t)[0], FRANJAS.get(t)[1]))
				.toList();
	}

	/**
	 * Comisiones cuyo docente titular es el usuario de la sesion. Solo lectura; el usuario sale del
	 * principal autenticado, nunca de un parametro del cliente.
	 */
	@Transactional(readOnly = true)
	public List<ComisionDocenteDto> comisionesDeDocente(String docenteUsuario) {
		List<Comision> mias = comisiones.findByDocenteUsuarioOrderByPeriodoIdAscMateriaIdAscCodigoAsc(docenteUsuario);
		if (mias.isEmpty()) {
			return List.of();
		}
		Map<Long, String> nombres = new HashMap<>();
		materias.findAll().forEach(m -> nombres.put(m.getId(), m.getNombre()));
		return mias.stream().map(c -> new ComisionDocenteDto(String.valueOf(c.getId()),
				nombres.getOrDefault(c.getMateriaId(), "Materia sintetica " + c.getMateriaId()),
				c.getTurno().name(), c.getCupoTotal(), c.getCupoOcupado(),
				correlativasDe(c.getMateriaId(), nombres))).toList();
	}

	/** Vincula el docente titular (usuario de acceso) a una comision. Lo usa el seeder demo. */
	@Transactional
	public void asignarDocenteUsuario(Long comisionId, String docenteUsuario) {
		Comision c = comisiones.findById(comisionId)
				.orElseThrow(() -> CatalogoException.noEncontrado("Comision", comisionId));
		c.asignarDocenteUsuario(docenteUsuario);
	}

	private List<String> correlativasDe(Long materiaId, Map<Long, String> nombres) {
		return correlatividades.findByMateriaIdOrderByIdAsc(materiaId).stream()
				.map(r -> nombres.getOrDefault(r.getRequiereMateriaId(), "Materia sintetica " + r.getRequiereMateriaId()))
				.toList();
	}

	@Transactional
	public PeriodoDto crearPeriodo(CrearPeriodoRequest r) {
		if (periodos.existsByCodigo(r.codigo())) {
			throw CatalogoException.conflicto("Ya existe el periodo " + r.codigo());
		}
		validarFechas(r);
		PeriodoLectivo p = periodos.save(new PeriodoLectivo(r.codigo(), r.anio(), r.cuatrimestre(),
				r.inicioInscripcion(), r.finInscripcion(), r.inicioClases(), r.finClases(), r.finExamenes()));
		return toDto(p);
	}

	@Transactional(readOnly = true)
	public List<PeriodoDto> listarPeriodos() {
		return periodos.findAllByOrderByCodigoAsc().stream().map(OfertaService::toDto).toList();
	}

	@Transactional
	public ComisionDto crearComision(Long materiaId, Long periodoId, CrearComisionRequest r) {
		Materia materia = materias.findById(materiaId)
				.orElseThrow(() -> CatalogoException.noEncontrado("Materia", materiaId));
		PeriodoLectivo periodo = periodos.findById(periodoId)
				.orElseThrow(() -> CatalogoException.noEncontrado("Periodo", periodoId));
		if (!materia.getCuatrimestre().admiteEn(periodo.getCuatrimestre())) {
			throw CatalogoException.reglaDeNegocio("La materia se dicta en " + materia.getCuatrimestre()
					+ " y el periodo es " + periodo.getCuatrimestre());
		}
		if (!r.horaFin().isAfter(r.horaInicio())) {
			throw CatalogoException.solicitudInvalida("horaFin debe ser posterior a horaInicio");
		}
		String dias = normalizarDias(r.dias());
		if (comisiones.existsByMateriaIdAndPeriodoIdAndCodigo(materiaId, periodoId, r.codigo())) {
			throw CatalogoException.conflicto("Ya existe la comision " + r.codigo() + " para la materia y periodo");
		}
		Comision c = comisiones.save(new Comision(materiaId, periodoId, r.codigo(), r.turno(), r.sede(), dias,
				r.horaInicio(), r.horaFin(), r.docenteSintetico(), r.cupoTotal()));
		return toDto(c);
	}

	@Transactional(readOnly = true)
	public List<ComisionDto> listarComisiones(Long periodoId, Long materiaId) {
		if (!periodos.existsById(periodoId)) {
			throw CatalogoException.noEncontrado("Periodo", periodoId);
		}
		List<Comision> lista = materiaId == null
				? comisiones.findByPeriodoIdOrderByMateriaIdAscCodigoAsc(periodoId)
				: comisiones.findByPeriodoIdAndMateriaIdOrderByCodigoAsc(periodoId, materiaId);
		return lista.stream().map(OfertaService::toDto).toList();
	}

	@Transactional(readOnly = true)
	public ComisionDto obtenerComision(Long id) {
		return toDto(obtener(id));
	}

	/**
	 * Reserva un cupo. Atomico en la base: si dos peticiones compiten por el ultimo lugar, una gana y la otra
	 * recibe 409. El llamador (inscripcion, G02/G03) decide la idempotencia de su propia solicitud.
	 */
	@Transactional
	public ComisionDto reservarCupo(Long id) {
		if (comisiones.reservarCupo(id, Tipos.EstadoComision.ABIERTA) == 0) {
			Comision actual = obtener(id);
			if (actual.getEstado() != Tipos.EstadoComision.ABIERTA) {
				throw CatalogoException.conflicto("La comision " + id + " esta cerrada");
			}
			throw CatalogoException.conflicto("Sin cupo disponible en la comision " + id);
		}
		return toDto(obtener(id));
	}

	/** Libera un cupo previamente reservado. Nunca deja el contador negativo. */
	@Transactional
	public ComisionDto liberarCupo(Long id) {
		if (comisiones.liberarCupo(id) == 0) {
			obtener(id);
			throw CatalogoException.conflicto("No hay cupos ocupados para liberar en la comision " + id);
		}
		return toDto(obtener(id));
	}

	// ---- reglas internas ----

	private Comision obtener(Long id) {
		return comisiones.findById(id).orElseThrow(() -> CatalogoException.noEncontrado("Comision", id));
	}

	private static void validarFechas(CrearPeriodoRequest r) {
		if (r.finInscripcion().isBefore(r.inicioInscripcion())) {
			throw CatalogoException.solicitudInvalida("finInscripcion es anterior a inicioInscripcion");
		}
		if (r.finClases().isBefore(r.inicioClases())) {
			throw CatalogoException.solicitudInvalida("finClases es anterior a inicioClases");
		}
		if (r.finExamenes().isBefore(r.finClases())) {
			throw CatalogoException.solicitudInvalida("finExamenes es anterior a finClases");
		}
	}

	static String normalizarDias(List<String> dias) {
		Set<String> normalizados = new LinkedHashSet<>();
		for (String d : dias) {
			String v = d == null ? "" : d.trim().toUpperCase(Locale.ROOT);
			if (!DIAS_VALIDOS.contains(v)) {
				throw CatalogoException.solicitudInvalida("Dia invalido: " + d + " (use LU, MA, MI, JU, VI, SA)");
			}
			normalizados.add(v);
		}
		if (normalizados.isEmpty()) {
			throw CatalogoException.solicitudInvalida("La comision requiere al menos un dia");
		}
		return String.join(",", normalizados);
	}

	private static String etiquetaTurno(Tipos.Turno t) {
		return switch (t) {
			case MANANA -> "Manana";
			case TARDE -> "Tarde";
			case NOCHE -> "Noche";
		};
	}

	static PeriodoDto toDto(PeriodoLectivo p) {
		return new PeriodoDto(p.getId(), p.getCodigo(), p.getAnio(), p.getCuatrimestre(), p.getInicioInscripcion(),
				p.getFinInscripcion(), p.getInicioClases(), p.getFinClases(), p.getFinExamenes());
	}

	static ComisionDto toDto(Comision c) {
		List<String> dias = Arrays.stream(c.getDias().split(",")).collect(Collectors.toList());
		return new ComisionDto(c.getId(), c.getMateriaId(), c.getPeriodoId(), c.getCodigo(), c.getTurno(),
				c.getSede(), dias, c.getHoraInicio(), c.getHoraFin(), c.getDocenteSintetico(), c.getCupoTotal(),
				c.getCupoOcupado(), c.getCupoTotal() - c.getCupoOcupado(), c.getEstado());
	}
}
