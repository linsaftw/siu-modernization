package ar.linsaftw.demo.catalogo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;

@Entity
@Table(name = "catalogo_periodo_lectivo")
public class PeriodoLectivo {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 16, updatable = false)
	private String codigo;

	@Column(nullable = false)
	private int anio;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 8)
	private Tipos.Cuatrimestre cuatrimestre;

	@Column(name = "inicio_inscripcion", nullable = false)
	private LocalDate inicioInscripcion;

	@Column(name = "fin_inscripcion", nullable = false)
	private LocalDate finInscripcion;

	@Column(name = "inicio_clases", nullable = false)
	private LocalDate inicioClases;

	@Column(name = "fin_clases", nullable = false)
	private LocalDate finClases;

	@Column(name = "fin_examenes", nullable = false)
	private LocalDate finExamenes;

	protected PeriodoLectivo() {
	}

	public PeriodoLectivo(String codigo, int anio, Tipos.Cuatrimestre cuatrimestre, LocalDate inicioInscripcion,
			LocalDate finInscripcion, LocalDate inicioClases, LocalDate finClases, LocalDate finExamenes) {
		this.codigo = codigo;
		this.anio = anio;
		this.cuatrimestre = cuatrimestre;
		this.inicioInscripcion = inicioInscripcion;
		this.finInscripcion = finInscripcion;
		this.inicioClases = inicioClases;
		this.finClases = finClases;
		this.finExamenes = finExamenes;
	}

	public Long getId() { return id; }
	public String getCodigo() { return codigo; }
	public int getAnio() { return anio; }
	public Tipos.Cuatrimestre getCuatrimestre() { return cuatrimestre; }
	public LocalDate getInicioInscripcion() { return inicioInscripcion; }
	public LocalDate getFinInscripcion() { return finInscripcion; }
	public LocalDate getInicioClases() { return inicioClases; }
	public LocalDate getFinClases() { return finClases; }
	public LocalDate getFinExamenes() { return finExamenes; }
}
