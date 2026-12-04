package ar.linsaftw.demo.catalogo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "catalogo_materia")
public class Materia {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "plan_id", nullable = false, updatable = false)
	private Long planId;

	@Column(nullable = false, length = 32, updatable = false)
	private String codigo;

	@Column(nullable = false, length = 160)
	private String nombre;

	@Column(nullable = false)
	private int anio;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 8)
	private Tipos.Cuatrimestre cuatrimestre;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private Tipos.TipoMateria tipo;

	@Column(name = "carga_horaria", nullable = false)
	private int cargaHoraria;

	protected Materia() {
	}

	public Materia(Long planId, String codigo, String nombre, int anio, Tipos.Cuatrimestre cuatrimestre,
			Tipos.TipoMateria tipo, int cargaHoraria) {
		this.planId = planId;
		this.codigo = codigo;
		this.nombre = nombre;
		this.anio = anio;
		this.cuatrimestre = cuatrimestre;
		this.tipo = tipo;
		this.cargaHoraria = cargaHoraria;
	}

	public Long getId() { return id; }
	public Long getPlanId() { return planId; }
	public String getCodigo() { return codigo; }
	public String getNombre() { return nombre; }
	public int getAnio() { return anio; }
	public Tipos.Cuatrimestre getCuatrimestre() { return cuatrimestre; }
	public Tipos.TipoMateria getTipo() { return tipo; }
	public int getCargaHoraria() { return cargaHoraria; }
}
