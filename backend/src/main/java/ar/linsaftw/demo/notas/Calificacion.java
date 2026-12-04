package ar.linsaftw.demo.notas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notas_calificacion")
public class Calificacion {

	public static final String AUSENTE = "AUS";
	public static final String PENDIENTE = "PENDIENTE";

	@Id
	private UUID id;

	@Column(name = "acta_id", nullable = false)
	private UUID actaId;

	@Column(name = "institucion_id", nullable = false)
	private UUID institucionId;

	@Column(name = "inscripcion_id", nullable = false, length = 64)
	private String inscripcionId;

	@Column(precision = 6, scale = 2)
	private BigDecimal valor;

	@Column(nullable = false)
	private boolean ausente;

	@Column(name = "actualizada_en", nullable = false)
	private Instant actualizadaEn;

	@Column(name = "actualizada_por", nullable = false, length = 64)
	private String actualizadaPor;

	protected Calificacion() {
	}

	public Calificacion(UUID id, UUID actaId, UUID institucionId, String inscripcionId, String actualizadaPor,
			Instant actualizadaEn) {
		this.id = id;
		this.actaId = actaId;
		this.institucionId = institucionId;
		this.inscripcionId = inscripcionId;
		this.ausente = false;
		this.valor = null;
		this.actualizadaPor = actualizadaPor;
		this.actualizadaEn = actualizadaEn;
	}

	public void asignar(BigDecimal nuevoValor, boolean nuevoAusente, String actor, Instant ahora) {
		this.valor = nuevoValor;
		this.ausente = nuevoAusente;
		this.actualizadaPor = actor;
		this.actualizadaEn = ahora;
	}

	public boolean esPendiente() {
		return valor == null && !ausente;
	}

	/** Representacion canonica usada en historial y exportacion: valor con decimales de la escala, AUS o PENDIENTE. */
	public String etiqueta(int decimales) {
		if (ausente) {
			return AUSENTE;
		}
		if (valor == null) {
			return PENDIENTE;
		}
		return ValorNota.formatear(valor, decimales, false);
	}

	public UUID getId() {
		return id;
	}

	public UUID getActaId() {
		return actaId;
	}

	public UUID getInstitucionId() {
		return institucionId;
	}

	public String getInscripcionId() {
		return inscripcionId;
	}

	public BigDecimal getValor() {
		return valor;
	}

	public boolean isAusente() {
		return ausente;
	}

	public String getActualizadaPor() {
		return actualizadaPor;
	}

	public Instant getActualizadaEn() {
		return actualizadaEn;
	}
}
