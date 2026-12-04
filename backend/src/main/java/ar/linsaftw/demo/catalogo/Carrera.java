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
@Table(name = "catalogo_carrera")
public class Carrera {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "institucion_codigo", nullable = false, length = 32, updatable = false)
	private String institucionCodigo;

	@Column(nullable = false, length = 32, updatable = false)
	private String codigo;

	@Column(nullable = false, length = 160)
	private String nombre;

	@Column(name = "titulo_otorgado", nullable = false, length = 160)
	private String tituloOtorgado;

	@Column(name = "duracion_anios", nullable = false)
	private int duracionAnios;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private Tipos.EstadoCarrera estado;

	@Column(nullable = false, length = 64, updatable = false)
	private String origen;

	@Column(name = "creado_en", nullable = false, insertable = false, updatable = false)
	private OffsetDateTime creadoEn;

	protected Carrera() {
	}

	public Carrera(String institucionCodigo, String codigo, String nombre, String tituloOtorgado,
			int duracionAnios, Tipos.EstadoCarrera estado, String origen) {
		this.institucionCodigo = institucionCodigo;
		this.codigo = codigo;
		this.nombre = nombre;
		this.tituloOtorgado = tituloOtorgado;
		this.duracionAnios = duracionAnios;
		this.estado = estado;
		this.origen = origen;
	}

	public Long getId() { return id; }
	public String getInstitucionCodigo() { return institucionCodigo; }
	public String getCodigo() { return codigo; }
	public String getNombre() { return nombre; }
	public String getTituloOtorgado() { return tituloOtorgado; }
	public int getDuracionAnios() { return duracionAnios; }
	public Tipos.EstadoCarrera getEstado() { return estado; }
	public String getOrigen() { return origen; }
	public OffsetDateTime getCreadoEn() { return creadoEn; }
}
