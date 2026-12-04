package ar.linsaftw.demo.catalogo;

import ar.linsaftw.demo.catalogo.CatalogoDtos.CertificadoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.ContenidoCertificadoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.EmitirCertificadoRequest;
import ar.linsaftw.demo.catalogo.CatalogoDtos.MateriaCertificadoDto;
import ar.linsaftw.demo.catalogo.CatalogoDtos.VerificacionCertificadoDto;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Certificados demo de plan de estudios. El contenido se serializa una vez, se guarda tal cual y se firma
 * con SHA-256; la verificacion recalcula el hash sobre el texto almacenado.
 */
@Service
public class CertificadoService {

	static final String LEYENDA = "Documento demo con datos sinteticos. Sin validez academica ni administrativa.";
	private static final String ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
	private static final int LONGITUD_CODIGO = 12;

	private final SecureRandom azar = new SecureRandom();
	private final ObjectMapper mapper;
	private final PlanEstudiosRepository planes;
	private final CarreraRepository carreras;
	private final MateriaRepository materias;
	private final CertificadoRepository certificados;
	private final String institucion;

	public CertificadoService(ObjectMapper mapper, PlanEstudiosRepository planes, CarreraRepository carreras,
			MateriaRepository materias, CertificadoRepository certificados,
			@Value("${catalogo.institucion:DEMO-UNIV}") String institucion) {
		this.mapper = mapper;
		this.planes = planes;
		this.carreras = carreras;
		this.materias = materias;
		this.certificados = certificados;
		this.institucion = institucion;
	}

	@Transactional
	public CertificadoDto emitir(EmitirCertificadoRequest r) {
		PlanEstudios plan = planes.findById(r.planId())
				.orElseThrow(() -> CatalogoException.noEncontrado("Plan", r.planId()));
		Carrera carrera = carreras.findById(plan.getCarreraId())
				.orElseThrow(() -> CatalogoException.noEncontrado("Carrera", plan.getCarreraId()));
		List<MateriaCertificadoDto> lista = materias.findByPlanIdOrderByAnioAscCodigoAsc(plan.getId()).stream()
				.map(m -> new MateriaCertificadoDto(m.getCodigo(), m.getNombre(), m.getAnio(), m.getCuatrimestre(),
						m.getTipo(), m.getCargaHoraria()))
				.toList();
		ContenidoCertificadoDto contenido = new ContenidoCertificadoDto(institucion, carrera.getNombre(),
				carrera.getTituloOtorgado(), plan.getCodigo() + " - " + plan.getDescripcion(),
				plan.getVigenteDesde(), lista, LEYENDA);

		String json = mapper.writeValueAsString(contenido);
		String sha = sha256Hex(json);
		String codigo = nuevoCodigoUnico();
		certificados.save(new Certificado(codigo, r.tipo(), plan.getId(), r.legajoSintetico(), json, sha));
		return new CertificadoDto(codigo, r.tipo(), plan.getId(), r.legajoSintetico(), sha, contenido);
	}

	@Transactional(readOnly = true)
	public VerificacionCertificadoDto verificar(String codigo) {
		Certificado c = certificados.findByCodigoVerificacion(codigo)
				.orElseThrow(() -> CatalogoException.noEncontrado("Certificado", codigo));
		String recalculado = sha256Hex(c.getContenidoJson());
		return new VerificacionCertificadoDto(codigo, recalculado.equals(c.getSha256()), c.getTipo(),
				c.getLegajoSintetico(), c.getSha256(), recalculado);
	}

	private String nuevoCodigoUnico() {
		String codigo;
		do {
			StringBuilder sb = new StringBuilder(LONGITUD_CODIGO);
			for (int i = 0; i < LONGITUD_CODIGO; i++) {
				sb.append(ALFABETO.charAt(azar.nextInt(ALFABETO.length())));
			}
			codigo = sb.toString();
		} while (certificados.existsByCodigoVerificacion(codigo));
		return codigo;
	}

	static String sha256Hex(String texto) {
		try {
			MessageDigest md = MessageDigest.getInstance("SHA-256");
			return HexFormat.of().formatHex(md.digest(texto.getBytes(StandardCharsets.UTF_8)));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 no disponible", e);
		}
	}
}
