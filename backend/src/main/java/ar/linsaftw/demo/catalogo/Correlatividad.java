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
@Table(name = "catalogo_correlatividad")
public class Correlatividad {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "materia_id", nullable = false, updatable = false)
	private Long materiaId;

	@Column(name = "requiere_materia_id", nullable = false, updatable = false)
	private Long requiereMateriaId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private Tipos.TipoCorrelatividad tipo;

	protected Correlatividad() {
	}

	public Correlatividad(Long materiaId, Long requiereMateriaId, Tipos.TipoCorrelatividad tipo) {
		this.materiaId = materiaId;
		this.requiereMateriaId = requiereMateriaId;
		this.tipo = tipo;
	}

	public Long getId() { return id; }
	public Long getMateriaId() { return materiaId; }
	public Long getRequiereMateriaId() { return requiereMateriaId; }
	public Tipos.TipoCorrelatividad getTipo() { return tipo; }
}
