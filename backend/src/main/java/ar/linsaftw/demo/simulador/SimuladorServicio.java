package ar.linsaftw.demo.simulador;

import ar.linsaftw.demo.simulador.ModeloSimulacion.Comision;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Docente;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Entrada;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Restriccion;
import ar.linsaftw.demo.simulador.ModeloSimulacion.Resultado;
import ar.linsaftw.demo.simulador.ModeloSimulacion.TipoRestriccion;
import ar.linsaftw.demo.simulador.SimuladorApi.ComisionVista;
import ar.linsaftw.demo.simulador.SimuladorApi.CorridaConResultado;
import ar.linsaftw.demo.simulador.SimuladorApi.CorridaVista;
import ar.linsaftw.demo.simulador.SimuladorApi.DocenteVista;
import ar.linsaftw.demo.simulador.SimuladorApi.EscenarioDetalle;
import ar.linsaftw.demo.simulador.SimuladorApi.EscenarioVista;
import ar.linsaftw.demo.simulador.SimuladorApi.RestriccionVista;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudAsignacion;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudComision;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudDocente;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudEscenario;
import ar.linsaftw.demo.simulador.SimuladorApi.SolicitudRestriccion;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

/**
 * Casos de uso del simulador W03. Las escrituras bloquean la fila del escenario (SELECT ... FOR UPDATE),
 * asi dos cambios concurrentes no dejan una corrida calculada sobre entradas a medio cargar.
 */
@Service
public class SimuladorServicio {

	private static final BigDecimal INCERTIDUMBRE_POR_DEFECTO = new BigDecimal("0.1000");

	private final SimuladorRepositorio repo;

	public SimuladorServicio(SimuladorRepositorio repo) {
		this.repo = repo;
	}

	@Transactional
	public EscenarioVista crearEscenario(SolicitudEscenario s) {
		UUID id = UUID.randomUUID();
		BigDecimal u = s.incertidumbre() == null
				? INCERTIDUMBRE_POR_DEFECTO
				: s.incertidumbre().setScale(4, RoundingMode.HALF_UP);
		repo.insertarEscenario(id, s.institucion(), s.periodo(), s.nombre(), s.semanasDictado(),
				escala2(s.costoHoraReferencia()), u);
		return escenarioExistente(id);
	}

	@Transactional(readOnly = true)
	public List<EscenarioVista> listarEscenarios(String institucion, String periodo) {
		return repo.listarEscenarios(codigoOpcional(institucion), codigoOpcional(periodo));
	}

	@Transactional(readOnly = true)
	public EscenarioDetalle detalle(UUID escenarioId) {
		EscenarioVista e = escenarioExistente(escenarioId);
		return new EscenarioDetalle(e, repo.listarDocentes(escenarioId), repo.listarComisiones(escenarioId),
				repo.listarRestricciones(escenarioId));
	}

	@Transactional
	public DocenteVista agregarDocente(UUID escenarioId, SolicitudDocente s) {
		bloquear(escenarioId);
		UUID id = UUID.randomUUID();
		BigDecimal contratadas = escala2(s.horasContratadas());
		BigDecimal reportadas = escala2OrNull(s.horasReportadas());
		repo.insertarDocente(id, escenarioId, s.codigo(), contratadas, reportadas);
		repo.incrementarVersion(escenarioId);
		return new DocenteVista(id, s.codigo(), contratadas, reportadas);
	}

	@Transactional
	public ComisionVista agregarComision(UUID escenarioId, SolicitudComision s) {
		bloquear(escenarioId);
		String docenteCodigo = codigoOpcional(s.docenteCodigo());
		UUID docenteId = resolverDocente(escenarioId, docenteCodigo);
		UUID id = UUID.randomUUID();
		BigDecimal frente = escala2(s.horasFrenteSemana());
		BigDecimal noDocentes = escala2(s.horasNoDocentesSemana());
		repo.insertarComision(id, escenarioId, s.materia(), s.comision(), s.cupoMaximo(), s.alumnosEsperados(),
				frente, noDocentes, docenteId);
		repo.incrementarVersion(escenarioId);
		return new ComisionVista(id, s.materia(), s.comision(), s.cupoMaximo(), s.alumnosEsperados(), frente,
				noDocentes, docenteCodigo);
	}

	/** Cambia el docente de una comision (what-if). Codigo vacio la deja sin docente. */
	@Transactional
	public ComisionVista asignarDocente(UUID escenarioId, UUID comisionId, SolicitudAsignacion s) {
		bloquear(escenarioId);
		UUID docenteId = resolverDocente(escenarioId, codigoOpcional(s.docenteCodigo()));
		if (repo.reasignarComision(escenarioId, comisionId, docenteId) == 0) {
			throw new SimuladorNoEncontradoException("comision", comisionId);
		}
		repo.incrementarVersion(escenarioId);
		return repo.buscarComision(escenarioId, comisionId)
				.orElseThrow(() -> new SimuladorNoEncontradoException("comision", comisionId));
	}

	@Transactional
	public RestriccionVista agregarRestriccion(UUID escenarioId, SolicitudRestriccion s) {
		bloquear(escenarioId);
		String materia = codigoOpcional(s.materia());
		if (s.tipo() == TipoRestriccion.COMISIONES_MINIMAS_MATERIA && materia == null) {
			throw new IllegalArgumentException("COMISIONES_MINIMAS_MATERIA requiere materia");
		}
		UUID id = UUID.randomUUID();
		BigDecimal valor = escala2(s.valor());
		repo.insertarRestriccion(id, escenarioId, s.tipo(), materia, valor);
		repo.incrementarVersion(escenarioId);
		return new RestriccionVista(id, s.tipo(), materia, valor);
	}

	/** Resultado calculado en vivo desde las entradas actuales. No persiste nada. */
	@Transactional(readOnly = true)
	public Resultado resultadoVivo(UUID escenarioId) {
		return CalculadoraSimulacion.calcular(cargarEntrada(escenarioExistente(escenarioId)));
	}

	/** Calcula y guarda una corrida reproducible (version del escenario + hash de entradas). */
	@Transactional
	public CorridaConResultado calcularYGuardar(UUID escenarioId) {
		EscenarioVista e = bloquear(escenarioId);
		Resultado r = CalculadoraSimulacion.calcular(cargarEntrada(e));
		UUID id = UUID.randomUUID();
		repo.insertarCorrida(id, escenarioId, e.version(), r.hashEntradas(), r.horasContratadasTotal(),
				r.horasAsignadasSemana().base(), r.costoAsignado().base(), r.violaciones().size());
		CorridaVista corrida = repo.buscarCorrida(id).orElseThrow();
		return new CorridaConResultado(corrida, r);
	}

	@Transactional(readOnly = true)
	public List<CorridaVista> listarCorridas(UUID escenarioId) {
		escenarioExistente(escenarioId);
		return repo.listarCorridas(escenarioId);
	}

	private EscenarioVista escenarioExistente(UUID id) {
		return repo.buscarEscenario(id).orElseThrow(() -> new SimuladorNoEncontradoException("escenario", id));
	}

	private EscenarioVista bloquear(UUID id) {
		return repo.bloquearEscenario(id).orElseThrow(() -> new SimuladorNoEncontradoException("escenario", id));
	}

	private UUID resolverDocente(UUID escenarioId, String codigo) {
		if (codigo == null) {
			return null;
		}
		return repo.buscarDocenteId(escenarioId, codigo)
				.orElseThrow(() -> new IllegalArgumentException("docente inexistente en el escenario: " + codigo));
	}

	private Entrada cargarEntrada(EscenarioVista e) {
		List<Docente> docentes = repo.listarDocentes(e.id()).stream()
				.map(d -> new Docente(d.id(), d.codigo(), d.horasContratadas(), d.horasReportadas()))
				.toList();
		List<Comision> comisiones = repo.listarComisiones(e.id()).stream()
				.map(c -> new Comision(c.id(), c.materia(), c.comision(), c.cupoMaximo(), c.alumnosEsperados(),
						c.horasFrenteSemana(), c.horasNoDocentesSemana(), c.docenteCodigo()))
				.toList();
		List<Restriccion> restricciones = repo.listarRestricciones(e.id()).stream()
				.map(r -> new Restriccion(r.id(), r.tipo(), r.materia(), r.valor()))
				.toList();
		return new Entrada(e.nombre(), e.semanasDictado(), e.costoHoraReferencia(), e.incertidumbre(),
				docentes, comisiones, restricciones);
	}

	static String codigoOpcional(String valor) {
		if (valor == null || valor.isBlank()) {
			return null;
		}
		return valor.strip();
	}

	static BigDecimal escala2(BigDecimal v) {
		return v.setScale(2, RoundingMode.HALF_UP);
	}

	static BigDecimal escala2OrNull(BigDecimal v) {
		return v == null ? null : escala2(v);
	}
}
