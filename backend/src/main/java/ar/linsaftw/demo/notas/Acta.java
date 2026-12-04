package ar.linsaftw.demo.notas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notas_acta")
public class Acta {

	@Id
	private UUID id;

	@Column(name = "institucion_id", nullable = false)
	private UUID institucionId;

	@Column(name = "comision_id", nullable = false, length = 64)
	private String comisionId;

	@Column(nullable = false, length = 16)
	private String periodo;

	@Column(name = "escala_id", nullable = false)
	private UUID escalaId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private ActaEstado estado;

	@Column(name = "creada_en", nullable = false)
	private Instant creadaEn;

	@Column(name = "creada_por", nullable = false, length = 64)
	private String creadaPor;

	@Column(name = "cerrada_en")
	private Instant cerradaEn;

	@Column(name = "cerrada_por", length = 64)
	private String cerradaPor;

	protected Acta() {
	}

	public Acta(UUID id, UUID institucionId, String comisionId, String periodo, UUID escalaId,
			String creadaPor, Instant creadaEn) {
		this.id = id;
		this.institucionId = institucionId;
		this.comisionId = comisionId;
		this.periodo = periodo;
		this.escalaId = escalaId;
		this.estado = ActaEstado.ABIERTA;
		this.creadaPor = creadaPor;
		this.creadaEn = creadaEn;
	}

	public void cerrar(String actor, Instant ahora) {
		this.estado = ActaEstado.CERRADA;
		this.cerradaPor = actor;
		this.cerradaEn = ahora;
	}

	public void reabrir() {
		this.estado = ActaEstado.ABIERTA;
		this.cerradaPor = null;
		this.cerradaEn = null;
	}

	public boolean estaCerrada() {
		return estado == ActaEstado.CERRADA;
	}

	public UUID getId() {
		return id;
	}

	public UUID getInstitucionId() {
		return institucionId;
	}

	public String getComisionId() {
		return comisionId;
	}

	public String getPeriodo() {
		return periodo;
	}

	public UUID getEscalaId() {
		return escalaId;
	}

	public ActaEstado getEstado() {
		return estado;
	}

	public Instant getCreadaEn() {
		return creadaEn;
	}

	public Instant getCerradaEn() {
		return cerradaEn;
	}
}
