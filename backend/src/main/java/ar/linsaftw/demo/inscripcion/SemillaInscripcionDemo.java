package ar.linsaftw.demo.inscripcion;

import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seed idempotente de ofertas sinteticas para las instituciones de la demo de acceso (INST-SINT-A y
 * INST-SINT-B, las mismas que usan alumno.a y alumno.b). Datos 100% ficticios; los codigos siguen el
 * prefijo de la carrera demo TDS del catalogo. Re-ejecutar no duplica ni altera filas existentes.
 */
@Component
@ConditionalOnProperty(prefix = "demo.inscripcion.semilla", name = "habilitada", havingValue = "true",
        matchIfMissing = true)
class SemillaInscripcionDemo implements ApplicationRunner {

    static final List<String> INSTITUCIONES = List.of("INST-SINT-A", "INST-SINT-B");

    record OfertaSemilla(String ofertaId, String codigo, String nombre, int cupoTotal) {
    }

    static final List<OfertaSemilla> OFERTAS = List.of(
            new OfertaSemilla("OFE-2027-PROG1", "TDS-PROG1", "Programacion I (sintetica)", 30),
            new OfertaSemilla("OFE-2027-BD1", "TDS-BD1", "Bases de datos I (sintetica)", 30),
            new OfertaSemilla("OFE-2027-SO1", "TDS-SO1", "Sistemas operativos (sintetica)", 30),
            new OfertaSemilla("OFE-2027-ING2", "TDS-ING2", "Ingles II (sintetica)", 30));

    private final JdbcClient jdbc;

    SemillaInscripcionDemo(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (String institucion : INSTITUCIONES) {
            for (OfertaSemilla o : OFERTAS) {
                jdbc.sql("""
                        INSERT INTO inscripcion_oferta
                          (institucion_id, oferta_id, codigo, nombre, cupo_total, cupo_ocupado, abierta, baja_hasta)
                        VALUES (:inst, :oferta, :codigo, :nombre, :total, 0, true, NULL)
                        ON CONFLICT (institucion_id, oferta_id) DO NOTHING""")
                    .param("inst", institucion)
                    .param("oferta", o.ofertaId())
                    .param("codigo", o.codigo())
                    .param("nombre", o.nombre())
                    .param("total", o.cupoTotal())
                    .update();
            }
        }
    }
}
