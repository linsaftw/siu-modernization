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
@Table(name = "catalogo_plan_estudios")
public class PlanEstudios {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "carrera_id", nullable = false, updatable = false)
	private Long carreraId;

	@Column(nullable = false, length = 32, updatable = false)
	private String codigo;

	@Column(nullable = false, length = 200)
	private String descripcion;

	@Column(name = "vigente_desde", nullable = false)
	private LocalDate vigenteDesde;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private Tipos.EstadoPlan estado;

	@Column(name = "carga_horaria_total", nullable = false)
	private int cargaHorariaTotal;

	protected PlanEstudios() {
	}

	public PlanEstudios(Long carreraId, String codigo, String descripcion, LocalDate vigenteDesde,
			Tipos.EstadoPlan estado, int cargaHorariaTotal) {
		this.carreraId = carreraId;
		this.codigo = codigo;
		this.descripcion = descripcion;
		this.vigenteDesde = vigenteDesde;
		this.estado = estado;
		this.cargaHorariaTotal = cargaHorariaTotal;
	}

	public Long getId() { return id; }
	public Long getCarreraId() { return carreraId; }
	public String getCodigo() { return codigo; }
	public String getDescripcion() { return descripcion; }
	public LocalDate getVigenteDesde() { return vigenteDesde; }
	public Tipos.EstadoPlan getEstado() { return estado; }
	public int getCargaHorariaTotal() { return cargaHorariaTotal; }
}
