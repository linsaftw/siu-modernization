package ar.linsaftw.demo.catalogo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalTime;

@Entity
@Table(name = "catalogo_comision")
public class Comision {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "materia_id", nullable = false, updatable = false)
	private Long materiaId;

	@Column(name = "periodo_id", nullable = false, updatable = false)
	private Long periodoId;

	@Column(nullable = false, length = 8, updatable = false)
	private String codigo;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private Tipos.Turno turno;

	@Column(nullable = false, length = 64)
	private String sede;

	@Column(nullable = false, length = 32)
	private String dias;

	@Column(name = "hora_inicio", nullable = false)
	private LocalTime horaInicio;

	@Column(name = "hora_fin", nullable = false)
	private LocalTime horaFin;

	@Column(name = "docente_sintetico", nullable = false, length = 120)
	private String docenteSintetico;

	/** Usuario de acceso del docente titular (V204). Nulo si la comision no tiene docente con cuenta. */
	@Column(name = "docente_usuario", length = 64)
	private String docenteUsuario;

	@Column(name = "cupo_total", nullable = false)
	private int cupoTotal;

	@Column(name = "cupo_ocupado", nullable = false)
	private int cupoOcupado;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16)
	private Tipos.EstadoComision estado;

	protected Comision() {
	}

	public Comision(Long materiaId, Long periodoId, String codigo, Tipos.Turno turno, String sede, String dias,
			LocalTime horaInicio, LocalTime horaFin, String docenteSintetico, int cupoTotal) {
		this.materiaId = materiaId;
		this.periodoId = periodoId;
		this.codigo = codigo;
		this.turno = turno;
		this.sede = sede;
		this.dias = dias;
		this.horaInicio = horaInicio;
		this.horaFin = horaFin;
		this.docenteSintetico = docenteSintetico;
		this.cupoTotal = cupoTotal;
		this.cupoOcupado = 0;
		this.estado = Tipos.EstadoComision.ABIERTA;
	}

	public Long getId() { return id; }
	public Long getMateriaId() { return materiaId; }
	public Long getPeriodoId() { return periodoId; }
	public String getCodigo() { return codigo; }
	public Tipos.Turno getTurno() { return turno; }
	public String getSede() { return sede; }
	public String getDias() { return dias; }
	public LocalTime getHoraInicio() { return horaInicio; }
	public LocalTime getHoraFin() { return horaFin; }
	public String getDocenteSintetico() { return docenteSintetico; }

	public String getDocenteUsuario() { return docenteUsuario; }

	public void asignarDocenteUsuario(String usuario) { this.docenteUsuario = usuario; }
	public int getCupoTotal() { return cupoTotal; }
	public int getCupoOcupado() { return cupoOcupado; }
	public Tipos.EstadoComision getEstado() { return estado; }
}
