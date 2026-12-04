package ar.linsaftw.demo.acceso;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seed idempotente de cuentas ficticias para la demo. Datos 100% sinteticos: correos en dominio
 * .example y una clave de demo declarada en configuracion (sobreescribible por entorno).
 */
@Component
@ConditionalOnProperty(prefix = "demo.acceso.semilla", name = "habilitada", havingValue = "true", matchIfMissing = true)
class SemillaAccesoDemo implements ApplicationRunner {

    record UsuarioSemilla(String usuario, String nombre, Rol rol, String institucion) {
    }

    static final List<UsuarioSemilla> USUARIOS = List.of(
            new UsuarioSemilla("alumno.a", "Alumna sintetica A", Rol.ALUMNO, "INST-SINT-A"),
            new UsuarioSemilla("docente.a", "Docente sintetico A", Rol.DOCENTE, "INST-SINT-A"),
            new UsuarioSemilla("admin.a", "Administracion sintetica A", Rol.ADMIN, "INST-SINT-A"),
            new UsuarioSemilla("analista.a", "Analista sintetico A", Rol.ANALISTA, "INST-SINT-A"),
            new UsuarioSemilla("alumno.b", "Alumno sintetico B", Rol.ALUMNO, "INST-SINT-B"),
            new UsuarioSemilla("admin.b", "Administracion sintetica B", Rol.ADMIN, "INST-SINT-B"),
            // Cuentas propias por viewport de e2e: G01/G02 mutan datos del alumno (borrador, inscripcion),
            // asi que cada proyecto Playwright usa su propia cuenta y corre en paralelo sin skips.
            new UsuarioSemilla("alumno.a.movil360", "Alumna sintetica A movil 360", Rol.ALUMNO, "INST-SINT-A"),
            new UsuarioSemilla("alumno.a.tablet768", "Alumna sintetica A tablet 768", Rol.ALUMNO, "INST-SINT-A"));

    private final JdbcClient jdbc;
    private final RepositorioAcceso repositorio;
    private final ClaveHasher hasher;
    private final String claveDemo;

    SemillaAccesoDemo(JdbcClient jdbc, RepositorioAcceso repositorio, ClaveHasher hasher,
                      @Value("${demo.acceso.semilla.clave:Clave-Sintetica-2027!}") String claveDemo) {
        this.jdbc = jdbc;
        this.repositorio = repositorio;
        this.hasher = hasher;
        this.claveDemo = claveDemo;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        jdbc.sql("""
                INSERT INTO acc_institucion (codigo, nombre) VALUES
                    ('INST-SINT-A', 'Institucion sintetica A'),
                    ('INST-SINT-B', 'Institucion sintetica B')
                ON CONFLICT (codigo) DO NOTHING
                """).update();
        for (UsuarioSemilla u : USUARIOS) {
            if (repositorio.existeUsuario(u.usuario())) {
                continue;
            }
            long institucionId = repositorio.institucionIdPorCodigo(u.institucion())
                    .orElseThrow(() -> new IllegalStateException("Institucion sintetica ausente: " + u.institucion()));
            repositorio.insertarUsuario(institucionId, u.usuario(), u.usuario() + "@demo.example", u.nombre(),
                    u.rol(), hasher.hashear(claveDemo));
        }
    }
}
