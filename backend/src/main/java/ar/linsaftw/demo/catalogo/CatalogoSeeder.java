package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.AgregarCorrelatividadRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CarreraDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.ComisionDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearCarreraRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearComisionRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearMateriaRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPeriodoRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.CrearPlanRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.MateriaDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PeriodoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.PlanDto;
import java.io.File;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

/**
 * Carga idempotente del catalogo demo desde fixtures/catalogo/seed-2027.json. Activo solo con
 * catalogo.seed.enabled=true. Las comisiones se generan con java.util.Random(semilla): mismo archivo,
 * mismo resultado en cualquier maquina. Si ya existe la primera carrera del fixture, no hace nada.
 */
@Component
@ConditionalOnProperty(prefix = "catalogo.seed", name = "enabled", havingValue = "true")
public class CatalogoSeeder implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(CatalogoSeeder.class);
	private static final String[] SEDES = { "Sede Central Demo", "Sede Norte Demo" };
	private static final String[] DIAS = { "LU,MI", "MA,JU", "MI,VI" };
	/** Cuenta sintetica de docente de acc_usuario (SemillaAccesoDemo). */
	static final String USUARIO_DOCENTE_DEMO = "docente.a";

	private final ObjectMapper mapper;
	private final CurriculaService curriculas;
	private final OfertaService oferta;
	private final CarreraRepository carreras;
	private final ComisionRepository comisiones;
	private final TransactionTemplate transaccion;
	private final String archivo;
	private final String institucion;

	public CatalogoSeeder(ObjectMapper mapper, CurriculaService curriculas, OfertaService oferta,
			CarreraRepository carreras, ComisionRepository comisiones, TransactionTemplate transaccion,
			@Value("${catalogo.seed.file:../fixtures/catalogo/seed-2027.json}") String archivo,
			@Value("${catalogo.institucion:DEMO-UNIV}") String institucion) {
		this.mapper = mapper;
		this.curriculas = curriculas;
		this.oferta = oferta;
		this.carreras = carreras;
		this.comisiones = comisiones;
		this.transaccion = transaccion;
		this.archivo = archivo;
		this.institucion = institucion;
	}

	@Override
	public void run(ApplicationArguments args) {
		SeedDocumento doc = mapper.readValue(new File(archivo), SeedDocumento.class);
		transaccion.executeWithoutResult(estado -> cargar(doc));
	}

	void cargar(SeedDocumento doc) {
		if (!doc.carreras().isEmpty()
				&& carreras.existsByInstitucionCodigoAndCodigo(institucion, doc.carreras().get(0).codigo())) {
			int rellenadas = comisiones.asignarTitularSiFalta(USUARIO_DOCENTE_DEMO, doc.carreras().get(0).codigo());
			log.info("Catalogo demo ya cargado desde {}; titular demo rellenado en {} comisiones", archivo, rellenadas);
			return;
		}
		String origen = "SEED-" + doc.semilla();
		Map<String, Long> periodoIds = new HashMap<>();
		List<PeriodoDto> periodos = new ArrayList<>();
		for (SeedPeriodo p : doc.periodos()) {
			PeriodoDto creado = oferta.crearPeriodo(new CrearPeriodoRequest(p.codigo(), p.anio(),
					Tipos.Cuatrimestre.valueOf(p.cuatrimestre()), p.inicioInscripcion(), p.finInscripcion(),
					p.inicioClases(), p.finClases(), p.finExamenes()));
			periodoIds.put(p.codigo(), creado.id());
			periodos.add(creado);
		}

		Random azar = new Random(doc.semilla());
		int docente = 1;
		boolean primeraCarrera = true;
		for (SeedCarrera sc : doc.carreras()) {
			// Docente demo con cuenta: titular de la oferta de la primera carrera (V204, docente_usuario).
			String titularDemo = primeraCarrera ? USUARIO_DOCENTE_DEMO : null;
			primeraCarrera = false;
			CarreraDto carrera = curriculas.crearCarrera(new CrearCarreraRequest(sc.codigo(), sc.nombre(),
					sc.tituloOtorgado(), sc.duracionAnios()), origen);
			int cargaTotal = sc.materias().stream().mapToInt(SeedMateria::cargaHoraria).sum();
			PlanDto plan = curriculas.crearPlan(carrera.id(), new CrearPlanRequest(sc.planCodigo(),
					sc.planDescripcion(), sc.vigenteDesde(), Tipos.EstadoPlan.VIGENTE, cargaTotal));

			Map<String, Long> materiaIds = new HashMap<>();
			for (SeedMateria sm : sc.materias()) {
				MateriaDto m = curriculas.crearMateria(plan.id(), new CrearMateriaRequest(sm.codigo(), sm.nombre(),
						sm.anio(), Tipos.Cuatrimestre.valueOf(sm.cuatrimestre()),
						Tipos.TipoMateria.valueOf(sm.tipo()), sm.cargaHoraria()));
				materiaIds.put(sm.codigo(), m.id());
			}
			for (SeedMateria sm : sc.materias()) {
				for (SeedCorrelativa sco : sm.correlativas()) {
					curriculas.agregarCorrelatividad(plan.id(), new AgregarCorrelatividadRequest(
							materiaIds.get(sm.codigo()), materiaIds.get(sco.requiere()),
							Tipos.TipoCorrelatividad.valueOf(sco.tipo())));
				}
			}
			for (PeriodoDto periodo : periodos) {
				for (SeedMateria sm : sc.materias()) {
					Tipos.Cuatrimestre cuatri = Tipos.Cuatrimestre.valueOf(sm.cuatrimestre());
					if (!cuatri.admiteEn(periodo.cuatrimestre())) {
						continue;
					}
					for (String codigoComision : List.of("A", "B")) {
						Tipos.Turno turno = Tipos.Turno.values()[azar.nextInt(Tipos.Turno.values().length)];
						String dias = DIAS[azar.nextInt(DIAS.length)];
						int cupo = 20 + azar.nextInt(21);
						String sede = SEDES[azar.nextInt(SEDES.length)];
						LocalTime[] franja = OfertaService.franjaDe(turno);
						ComisionDto creada = oferta.crearComision(materiaIds.get(sm.codigo()), periodo.id(),
								new CrearComisionRequest(codigoComision, turno, sede, List.of(dias.split(",")),
								franja[0], franja[1], String.format("Docente sintetico %02d", docente++), cupo));
						if (titularDemo != null) {
							oferta.asignarDocenteUsuario(creada.id(), titularDemo);
						}
					}
				}
			}
		}
		log.info("Catalogo demo cargado desde {} (semilla {}, periodos {})", archivo, doc.semilla(),
				periodoIds.keySet());
	}

	// ---- formato del fixture ----

	record SeedDocumento(int semilla, String descripcion, List<SeedPeriodo> periodos, List<SeedCarrera> carreras) {
	}

	record SeedPeriodo(String codigo, int anio, String cuatrimestre, LocalDate inicioInscripcion,
			LocalDate finInscripcion, LocalDate inicioClases, LocalDate finClases, LocalDate finExamenes) {
	}

	record SeedCarrera(String codigo, String nombre, String tituloOtorgado, int duracionAnios, String planCodigo,
			String planDescripcion, LocalDate vigenteDesde, List<SeedMateria> materias) {
	}

	record SeedMateria(String codigo, String nombre, int anio, String cuatrimestre, String tipo, int cargaHoraria,
			List<SeedCorrelativa> correlativas) {
	}

	record SeedCorrelativa(String requiere, String tipo) {
	}
}
