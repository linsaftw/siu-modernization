package ar.linsaftw.demo.preinscripcion;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
class BorradorRepositorio {

    private static final TypeReference<Map<String, Object>> TIPO_DATOS = new TypeReference<>() {
    };

    private static final String SELECCION = """
            SELECT id, titular, periodo_codigo, programa_codigo, estado, paso_actual, datos, version,
                   creado_en, actualizado_en, enviado_en, confirmacion_codigo, verificacion_sha256
              FROM preinscripcion_borrador
            """;

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    BorradorRepositorio(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Busca por id dentro de los borradores del titular. Con {@code bloquear}, toma un bloqueo de fila. */
    Optional<Borrador> buscar(String titular, UUID id, boolean bloquear) {
        String sql = SELECCION + " WHERE id = :id AND titular = :titular" + (bloquear ? " FOR UPDATE" : "");
        return jdbc.sql(sql)
                .param("id", id)
                .param("titular", titular)
                .query(this::mapear)
                .optional();
    }

    Optional<Borrador> buscarBorradorActivo(String titular, String periodo, String programa) {
        return jdbc.sql(SELECCION + """
                 WHERE titular = :titular AND periodo_codigo = :periodo AND programa_codigo = :programa
                   AND estado = 'BORRADOR'
                """)
                .param("titular", titular)
                .param("periodo", periodo)
                .param("programa", programa)
                .query(this::mapear)
                .optional();
    }

    boolean existeEnviada(String titular, String periodo, String programa) {
        Long cantidad = jdbc.sql("""
                SELECT count(*) FROM preinscripcion_borrador
                 WHERE titular = :titular AND periodo_codigo = :periodo AND programa_codigo = :programa
                   AND estado = 'ENVIADA'
                """)
                .param("titular", titular)
                .param("periodo", periodo)
                .param("programa", programa)
                .query(Long.class)
                .single();
        return cantidad != null && cantidad > 0;
    }

    /**
     * Inserta un borrador nuevo. Devuelve 0 si ya había un borrador activo para la misma combinación
     * (índice parcial único), sin error: el servicio entonces devuelve ese borrador.
     */
    int insertarBorrador(UUID id, String titular, String periodo, String programa, OffsetDateTime ahora) {
        return jdbc.sql("""
                INSERT INTO preinscripcion_borrador
                    (id, titular, periodo_codigo, programa_codigo, estado, paso_actual, datos, version,
                     creado_en, actualizado_en)
                VALUES (:id, :titular, :periodo, :programa, 'BORRADOR', 1, CAST('{}' AS jsonb), 0,
                        :ahora, :ahora)
                ON CONFLICT (titular, periodo_codigo, programa_codigo) WHERE estado = 'BORRADOR'
                DO NOTHING
                """)
                .param("id", id)
                .param("titular", titular)
                .param("periodo", periodo)
                .param("programa", programa)
                .param("ahora", ahora)
                .update();
    }

    /** Fusiona los cambios de un paso en {@code datos} (sin borrar campos de otros pasos) y sube la versión. */
    void actualizarPaso(UUID id, Map<String, Object> cambios, int paso, OffsetDateTime ahora) {
        int filas = jdbc.sql("""
                UPDATE preinscripcion_borrador
                   SET datos = datos || CAST(:parche AS jsonb),
                       paso_actual = :paso,
                       version = version + 1,
                       actualizado_en = :ahora
                 WHERE id = :id AND estado = 'BORRADOR'
                """)
                .param("parche", aJson(cambios))
                .param("paso", paso)
                .param("ahora", ahora)
                .param("id", id)
                .update();
        if (filas != 1) {
            throw new PreinscripcionErrores.Conflicto("El borrador ya no admite cambios.");
        }
    }

    void marcarEnviada(UUID id, OffsetDateTime ahora, String codigo, String huella) {
        int filas = jdbc.sql("""
                UPDATE preinscripcion_borrador
                   SET estado = 'ENVIADA',
                       enviado_en = :ahora,
                       confirmacion_codigo = :codigo,
                       verificacion_sha256 = :huella,
                       version = version + 1,
                       actualizado_en = :ahora
                 WHERE id = :id AND estado = 'BORRADOR'
                """)
                .param("ahora", ahora)
                .param("codigo", codigo)
                .param("huella", huella)
                .param("id", id)
                .update();
        if (filas != 1) {
            throw new PreinscripcionErrores.Conflicto("El borrador ya no admite cambios.");
        }
    }

    List<Borrador> listar(String titular) {
        return jdbc.sql(SELECCION + " WHERE titular = :titular ORDER BY actualizado_en DESC, id")
                .param("titular", titular)
                .query(this::mapear)
                .list();
    }

    private String aJson(Map<String, Object> valores) {
        return json.writeValueAsString(valores);
    }

    private Borrador mapear(ResultSet rs, int fila) throws SQLException {
        return new Borrador(
                rs.getObject("id", UUID.class),
                rs.getString("titular"),
                rs.getString("periodo_codigo"),
                rs.getString("programa_codigo"),
                rs.getString("estado"),
                rs.getInt("paso_actual"),
                json.readValue(rs.getString("datos"), TIPO_DATOS),
                rs.getLong("version"),
                rs.getObject("creado_en", OffsetDateTime.class),
                rs.getObject("actualizado_en", OffsetDateTime.class),
                rs.getObject("enviado_en", OffsetDateTime.class),
                rs.getString("confirmacion_codigo"),
                rs.getString("verificacion_sha256"));
    }
}
