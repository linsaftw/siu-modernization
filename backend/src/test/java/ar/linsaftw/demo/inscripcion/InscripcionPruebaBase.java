package ar.linsaftw.demo.inscripcion;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Base de pruebas del modulo inscripcion: PostgreSQL 17 real en Testcontainers, sin H2.
 * Cada prueba usa una institucion sintetica propia (SYN-...), por eso no hay truncados
 * (la auditoria es append-only y no admite TRUNCATE).
 */
@SpringBootTest
abstract class InscripcionPruebaBase {

	static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

	static {
		POSTGRES.start();
	}

	@DynamicPropertySource
	static void datasource(DynamicPropertyRegistry registro) {
		registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
		registro.add("spring.datasource.username", POSTGRES::getUsername);
		registro.add("spring.datasource.password", POSTGRES::getPassword);
		registro.add("spring.datasource.hikari.maximum-pool-size", () -> 40);
	}

	@Autowired
	protected JdbcClient jdbc;

	/** Principal de prueba que cumple el contrato IdentidadAlumno. */
	record AlumnoPrueba(String institucionId, String alumnoId) implements IdentidadAlumno {
	}

	protected static String nuevaInstitucion() {
		return "SYN-" + UUID.randomUUID().toString().substring(0, 8);
	}

	protected static IdentidadAlumno alumno(String institucion, String alumno) {
		return new AlumnoPrueba(institucion, alumno);
	}

	protected void crearOferta(String institucion, String oferta, int cupoTotal, int cupoOcupado,
			OffsetDateTime bajaHasta) {
		jdbc.sql("""
				INSERT INTO inscripcion_oferta
				  (institucion_id, oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta, baja_hasta)
				VALUES (:inst, :oferta, :codigo, :nombre, :total, :ocupado, true, :baja)""")
			.param("inst", institucion)
			.param("oferta", oferta)
			.param("codigo", "SYN-" + oferta)
			.param("nombre", "Materia sintetica " + oferta)
			.param("total", cupoTotal)
			.param("ocupado", cupoOcupado)
			.param("baja", bajaHasta)
			.update();
	}

	protected void exigirMateria(String institucion, String oferta, String materia) {
		jdbc.sql("""
				INSERT INTO inscripcion_requisito (institucion_id, oferta_id, materia_requerida)
				VALUES (:inst, :oferta, :materia)""")
			.param("inst", institucion)
			.param("oferta", oferta)
			.param("materia", materia)
			.update();
	}

	protected void aprobarMateria(String institucion, String alumno, String materia) {
		jdbc.sql("""
				INSERT INTO inscripcion_materia_aprobada (institucion_id, alumno_id, materia_codigo)
				VALUES (:inst, :alumno, :materia)""")
			.param("inst", institucion)
			.param("alumno", alumno)
			.param("materia", materia)
			.update();
	}

	protected int cupoOcupado(String institucion, String oferta) {
		return jdbc.sql("""
				SELECT cupo_ocupado FROM inscripcion_oferta
				WHERE institucion_id = :inst AND oferta_id = :oferta""")
			.param("inst", institucion)
			.param("oferta", oferta)
			.query(Integer.class)
			.single();
	}

	protected long contar(String sql, String institucion, Object... parametros) {
		var consulta = jdbc.sql(sql).param("inst", institucion);
		for (int i = 0; i + 1 < parametros.length; i += 2) {
			consulta = consulta.param((String) parametros[i], parametros[i + 1]);
		}
		return consulta.query(Long.class).single();
	}

}
