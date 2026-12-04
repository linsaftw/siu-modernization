package ar.linsaftw.demo.notas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Entrada de historial de solo insercion. No expone setters: la tabla tiene triggers que impiden
 * UPDATE, DELETE y TRUNCATE (V500), y el modelo acompana esa regla.
 */
@Entity
@Table(name = "notas_historial")
public class HistorialEntrada {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "institucion_id", nullable = false)
	private UUID institucionId;

	@Column(name = "acta_id", nullable = false)
	private UUID actaId;

	@Column(name = "inscripcion_id", length = 64)
	private String inscripcionId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 32)
	private TipoEvento tipo;

	@Column(length = 16)
	private String antes;

	@Column(length = 16)
	private String despues;

	@Column(length = 500)
	private String motivo;

	@Column(nullable = false, length = 64)
	private String actor;

	@Column(name = "ocurrido_en", nullable = false)
	private Instant ocurridoEn;

	protected HistorialEntrada() {
	}

	public HistorialEntrada(UUID institucionId, UUID actaId, String inscripcionId, TipoEvento tipo, String antes,
			String despues, String motivo, String actor, Instant ocurridoEn) {
		this.institucionId = institucionId;
		this.actaId = actaId;
		this.inscripcionId = inscripcionId;
		this.tipo = tipo;
		this.antes = antes;
		this.despues = despues;
		this.motivo = motivo;
		this.actor = actor;
		this.ocurridoEn = ocurridoEn;
	}

	public Long getId() {
		return id;
	}

	public UUID getActaId() {
		return actaId;
	}

	public String getInscripcionId() {
		return inscripcionId;
	}

	public TipoEvento getTipo() {
		return tipo;
	}

	public String getAntes() {
		return antes;
	}

	public String getDespues() {
		return despues;
	}

	public String getMotivo() {
		return motivo;
	}

	public String getActor() {
		return actor;
	}

	public Instant getOcurridoEn() {
		return ocurridoEn;
	}
}
