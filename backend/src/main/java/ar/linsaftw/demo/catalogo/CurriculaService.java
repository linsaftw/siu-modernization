package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.AgregarCorrelatividadRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CarreraDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CorrelatividadDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearCarreraRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearMateriaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPlanRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EvaluacionCursadaDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EvaluarCursadaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.FaltanteDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.MateriaDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PlanDto;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Carreras, planes, materias y correlatividades (G07). Todas las reglas viven aqui, no en el controlador. */
@Service
public class CurriculaService {

	static final String ORIGEN_MANUAL = "MANUAL";

	private final CarreraRepository carreras;
	private final PlanEstudiosRepository planes;
	private final MateriaRepository materias;
	private final CorrelatividadRepository correlatividades;
	private final String institucion;

	public CurriculaService(CarreraRepository carreras, PlanEstudiosRepository planes, MateriaRepository materias,
			CorrelatividadRepository correlatividades,
			@Value("${catalogo.institucion:DEMO-UNIV}") String institucion) {
		this.carreras = carreras;
		this.planes = planes;
		this.materias = materias;
		this.correlatividades = correlatividades;
		this.institucion = institucion;
	}

	@Transactional
	public CarreraDto crearCarrera(CrearCarreraRequest r) {
		return crearCarrera(r, ORIGEN_MANUAL);
	}

	/** Usado por el seeder con origen SEED-2027 para distinguir datos sinteticos cargados desde fixtures. */
	@Transactional
	public CarreraDto crearCarrera(CrearCarreraRequest r, String origen) {
		if (carreras.existsByInstitucionCodigoAndCodigo(institucion, r.codigo())) {
			throw CatalogoException.conflicto("Ya existe la carrera " + r.codigo());
		}
		Carrera c = carreras.save(new Carrera(institucion, r.codigo(), r.nombre(), r.tituloOtorgado(),
				r.duracionAnios(), Tipos.EstadoCarrera.ACTIVA, origen));
		return toDto(c);
	}

	@Transactional(readOnly = true)
	public List<CarreraDto> listarCarreras() {
		return carreras.findByInstitucionCodigoOrderByCodigoAsc(institucion).stream().map(CurriculaService::toDto)
				.toList();
	}

	@Transactional
	public PlanDto crearPlan(Long carreraId, CrearPlanRequest r) {
		Carrera carrera = obtenerCarrera(carreraId);
		if (planes.existsByCarreraIdAndCodigo(carrera.getId(), r.codigo())) {
			throw CatalogoException.conflicto("Ya existe el plan " + r.codigo() + " en la carrera");
		}
		PlanEstudios p = planes.save(new PlanEstudios(carrera.getId(), r.codigo(), r.descripcion(),
				r.vigenteDesde(), r.estado(), r.cargaHorariaTotal()));
		return toDto(p);
	}

	@Transactional(readOnly = true)
	public List<PlanDto> listarPlanes(Long carreraId) {
		Carrera carrera = obtenerCarrera(carreraId);
		return planes.findByCarreraIdOrderByCodigoAsc(carrera.getId()).stream().map(CurriculaService::toDto).toList();
	}

	@Transactional
	public MateriaDto crearMateria(Long planId, CrearMateriaRequest r) {
		PlanEstudios plan = obtenerPlan(planId);
		if (materias.existsByPlanIdAndCodigo(plan.getId(), r.codigo())) {
			throw CatalogoException.conflicto("Ya existe la materia " + r.codigo() + " en el plan");
		}
		Materia m = materias.save(new Materia(plan.getId(), r.codigo(), r.nombre(), r.anio(), r.cuatrimestre(),
				r.tipo(), r.cargaHoraria()));
		return toDto(m);
	}

	@Transactional(readOnly = true)
	public List<MateriaDto> listarMaterias(Long planId) {
		PlanEstudios plan = obtenerPlan(planId);
		return materias.findByPlanIdOrderByAnioAscCodigoAsc(plan.getId()).stream().map(CurriculaService::toDto)
				.toList();
	}

	/**
	 * Agrega una correlatividad materia -> requiere. Rechaza: materias de otro plan, autorreferencia, duplicados
	 * y cualquier arista que cierre un ciclo (si requiere ya depende de materia, la nueva arista haria un bucle).
	 */
	@Transactional
	public CorrelatividadDto agregarCorrelatividad(Long planId, AgregarCorrelatividadRequest r) {
		PlanEstudios plan = obtenerPlan(planId);
		Materia materia = materiaDelPlan(plan, r.materiaId());
		Materia requiere = materiaDelPlan(plan, r.requiereMateriaId());
		if (materia.getId().equals(requiere.getId())) {
			throw CatalogoException.solicitudInvalida("Una materia no puede ser correlativa de si misma");
		}
		if (correlatividades.existsByMateriaIdAndRequiereMateriaId(materia.getId(), requiere.getId())) {
			throw CatalogoException.conflicto("La correlatividad ya existe");
		}
		Map<Long, Set<Long>> prerrequisitos = prerrequisitosPorMateria(plan.getId());
		if (alcanza(requiere.getId(), materia.getId(), prerrequisitos)) {
			throw CatalogoException.reglaDeNegocio("La correlatividad " + materia.getCodigo() + " -> "
					+ requiere.getCodigo() + " cierra un ciclo");
		}
		Correlatividad c = correlatividades.save(new Correlatividad(materia.getId(), requiere.getId(), r.tipo()));
		return toDto(c);
	}

	@Transactional(readOnly = true)
	public List<CorrelatividadDto> listarCorrelatividades(Long planId) {
		PlanEstudios plan = obtenerPlan(planId);
		return correlatividades.findByPlanId(plan.getId()).stream().map(CurriculaService::toDto).toList();
	}

	/**
	 * Evalua si el alumno (representado por ids de materias regularizadas y aprobadas, sin datos personales)
	 * puede cursar la materia. REGULAR exige regularidad o aprobacion; APROBADA exige aprobacion.
	 */
	@Transactional(readOnly = true)
	public EvaluacionCursadaDto evaluarCursada(Long planId, EvaluarCursadaRequest r) {
		PlanEstudios plan = obtenerPlan(planId);
		Materia objetivo = materiaDelPlan(plan, r.materiaId());
		Map<Long, Materia> delPlan = new HashMap<>();
		for (Materia m : materias.findByPlanIdOrderByAnioAscCodigoAsc(plan.getId())) {
			delPlan.put(m.getId(), m);
		}
		Set<Long> regulares = idsDelPlan(r.regulares(), delPlan);
		Set<Long> aprobadas = idsDelPlan(r.aprobadas(), delPlan);

		List<FaltanteDto> faltantes = new ArrayList<>();
		for (Correlatividad c : correlatividades.findByPlanId(plan.getId())) {
			if (!c.getMateriaId().equals(objetivo.getId())) {
				continue;
			}
			Materia requiere = delPlan.get(c.getRequiereMateriaId());
			boolean cumple;
			String motivo;
			if (c.getTipo() == Tipos.TipoCorrelatividad.REGULAR) {
				cumple = aprobadas.contains(requiere.getId()) || regulares.contains(requiere.getId());
				motivo = "REQUIERE_REGULAR_O_APROBADA";
			} else {
				cumple = aprobadas.contains(requiere.getId());
				motivo = "REQUIERE_APROBADA";
			}
			if (!cumple) {
				faltantes.add(new FaltanteDto(requiere.getId(), requiere.getCodigo(), requiere.getNombre(), motivo));
			}
		}
		return new EvaluacionCursadaDto(objetivo.getId(), faltantes.isEmpty(), List.copyOf(faltantes));
	}

	// ---- reglas internas ----

	private Carrera obtenerCarrera(Long id) {
		return carreras.findById(id).orElseThrow(() -> CatalogoException.noEncontrado("Carrera", id));
	}

	private PlanEstudios obtenerPlan(Long id) {
		return planes.findById(id).orElseThrow(() -> CatalogoException.noEncontrado("Plan", id));
	}

	private Materia materiaDelPlan(PlanEstudios plan, Long materiaId) {
		return materias.findByIdAndPlanId(materiaId, plan.getId()).orElseThrow(() -> CatalogoException
				.reglaDeNegocio("La materia " + materiaId + " no pertenece al plan " + plan.getCodigo()));
	}

	private Set<Long> idsDelPlan(List<Long> ids, Map<Long, Materia> delPlan) {
		Set<Long> out = new HashSet<>();
		if (ids == null) {
			return out;
		}
		for (Long id : ids) {
			if (!delPlan.containsKey(id)) {
				throw CatalogoException.reglaDeNegocio("La materia " + id + " no pertenece al plan");
			}
			out.add(id);
		}
		return out;
	}

	private Map<Long, Set<Long>> prerrequisitosPorMateria(Long planId) {
		Map<Long, Set<Long>> grafo = new HashMap<>();
		for (Correlatividad c : correlatividades.findByPlanId(planId)) {
			grafo.computeIfAbsent(c.getMateriaId(), k -> new HashSet<>()).add(c.getRequiereMateriaId());
		}
		return grafo;
	}

	/** True si desde {@code origen}, siguiendo prerrequisitos, se llega a {@code destino}. */
	static boolean alcanza(Long origen, Long destino, Map<Long, Set<Long>> grafo) {
		Deque<Long> pila = new ArrayDeque<>();
		Set<Long> visitados = new HashSet<>();
		pila.push(origen);
		while (!pila.isEmpty()) {
			Long actual = pila.pop();
			if (actual.equals(destino)) {
				return true;
			}
			if (visitados.add(actual)) {
				for (Long siguiente : grafo.getOrDefault(actual, Set.of())) {
					pila.push(siguiente);
				}
			}
		}
		return false;
	}

	static CarreraDto toDto(Carrera c) {
		return new CarreraDto(c.getId(), c.getInstitucionCodigo(), c.getCodigo(), c.getNombre(),
				c.getTituloOtorgado(), c.getDuracionAnios(), c.getEstado());
	}

	static PlanDto toDto(PlanEstudios p) {
		return new PlanDto(p.getId(), p.getCarreraId(), p.getCodigo(), p.getDescripcion(), p.getVigenteDesde(),
				p.getEstado(), p.getCargaHorariaTotal());
	}

	static MateriaDto toDto(Materia m) {
		return new MateriaDto(m.getId(), m.getPlanId(), m.getCodigo(), m.getNombre(), m.getAnio(),
				m.getCuatrimestre(), m.getTipo(), m.getCargaHoraria());
	}

	static CorrelatividadDto toDto(Correlatividad c) {
		return new CorrelatividadDto(c.getId(), c.getMateriaId(), c.getRequiereMateriaId(), c.getTipo());
	}
}
