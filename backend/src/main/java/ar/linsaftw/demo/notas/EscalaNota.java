package ar.linsaftw.demo.notas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notas_escala")
public class EscalaNota {

	@Id
	private UUID id;

	@Column(name = "institucion_id", nullable = false)
	private UUID institucionId;

	@Column(nullable = false, length = 80)
	private String nombre;

	@Column(nullable = false, precision = 6, scale = 2)
	private BigDecimal minimo;

	@Column(nullable = false, precision = 6, scale = 2)
	private BigDecimal maximo;

	@Column(nullable = false)
	private int decimales;

	@Column(name = "nota_aprobacion", nullable = false, precision = 6, scale = 2)
	private BigDecimal notaAprobacion;

	@Column(name = "creada_en", nullable = false)
	private Instant creadaEn;

	protected EscalaNota() {
	}

	public EscalaNota(UUID id, UUID institucionId, String nombre, BigDecimal minimo, BigDecimal maximo,
			int decimales, BigDecimal notaAprobacion, Instant creadaEn) {
		this.id = id;
		this.institucionId = institucionId;
		this.nombre = nombre;
		this.minimo = minimo;
		this.maximo = maximo;
		this.decimales = decimales;
		this.notaAprobacion = notaAprobacion;
		this.creadaEn = creadaEn;
	}

	public UUID getId() {
		return id;
	}

	public UUID getInstitucionId() {
		return institucionId;
	}

	public String getNombre() {
		return nombre;
	}

	public BigDecimal getMinimo() {
		return minimo;
	}

	public BigDecimal getMaximo() {
		return maximo;
	}

	public int getDecimales() {
		return decimales;
	}

	public BigDecimal getNotaAprobacion() {
		return notaAprobacion;
	}

	public Instant getCreadaEn() {
		return creadaEn;
	}
}
