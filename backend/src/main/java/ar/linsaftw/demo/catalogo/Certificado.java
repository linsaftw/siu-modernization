package ar.linsaftw.demo.catalogo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

@Entity
@Table(name = "catalogo_certificado")
public class Certificado {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "codigo_verificacion", nullable = false, length = 16, updatable = false)
	private String codigoVerificacion;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 32, updatable = false)
	private Tipos.TipoCertificado tipo;

	@Column(name = "plan_id", nullable = false, updatable = false)
	private Long planId;

	@Column(name = "legajo_sintetico", nullable = false, length = 32, updatable = false)
	private String legajoSintetico;

	@Column(name = "contenido_json", nullable = false, columnDefinition = "TEXT", updatable = false)
	private String contenidoJson;

	@Column(nullable = false, length = 64, updatable = false)
	private String sha256;

	@Column(name = "emitido_en", nullable = false, insertable = false, updatable = false)
	private OffsetDateTime emitidoEn;

	protected Certificado() {
	}

	public Certificado(String codigoVerificacion, Tipos.TipoCertificado tipo, Long planId, String legajoSintetico,
			String contenidoJson, String sha256) {
		this.codigoVerificacion = codigoVerificacion;
		this.tipo = tipo;
		this.planId = planId;
		this.legajoSintetico = legajoSintetico;
		this.contenidoJson = contenidoJson;
		this.sha256 = sha256;
	}

	public Long getId() { return id; }
	public String getCodigoVerificacion() { return codigoVerificacion; }
	public Tipos.TipoCertificado getTipo() { return tipo; }
	public Long getPlanId() { return planId; }
	public String getLegajoSintetico() { return legajoSintetico; }
	public String getContenidoJson() { return contenidoJson; }
	public String getSha256() { return sha256; }
	public OffsetDateTime getEmitidoEn() { return emitidoEn; }
}
