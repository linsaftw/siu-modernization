package ar.linsaftw.demo.acceso;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Acceso SQL del modulo. Toda consulta de usuarios de institucion filtra por institucion_id. */
@Repository
class RepositorioAcceso {

    record FilaUsuario(long id, long institucionId, String usuario, String correo,
                       String nombreVisible, Rol rol, String claveHash, boolean activo) {
    }

    record FilaResumenUsuario(long id, String usuario, String nombreVisible, Rol rol) {
    }

    private final JdbcClient jdbc;

    RepositorioAcceso(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static FilaUsuario mapearUsuario(ResultSet rs) throws SQLException {
        return new FilaUsuario(
                rs.getLong("id"),
                rs.getLong("institucion_id"),
                rs.getString("usuario"),
                rs.getString("correo"),
                rs.getString("nombre_visible"),
                Rol.valueOf(rs.getString("rol")),
                rs.getString("clave_hash"),
                rs.getBoolean("activo"));
    }

    Optional<FilaUsuario> buscarActivoPorUsuario(String usuario) {
        return jdbc.sql("""
                SELECT id, institucion_id, usuario, correo, nombre_visible, rol, clave_hash, activo
                FROM acc_usuario WHERE usuario = :usuario AND activo
                """)
                .param("usuario", usuario)
                .query((rs, n) -> mapearUsuario(rs))
                .optional();
    }

    Optional<FilaUsuario> buscarPorId(long id) {
        return jdbc.sql("""
                SELECT id, institucion_id, usuario, correo, nombre_visible, rol, clave_hash, activo
                FROM acc_usuario WHERE id = :id
                """)
                .param("id", id)
                .query((rs, n) -> mapearUsuario(rs))
                .optional();
    }

    List<FilaResumenUsuario> listarEnInstitucion(long institucionId) {
        return jdbc.sql("""
                SELECT id, usuario, nombre_visible, rol FROM acc_usuario
                WHERE institucion_id = :institucion AND activo
                ORDER BY usuario
                """)
                .param("institucion", institucionId)
                .query((rs, n) -> new FilaResumenUsuario(rs.getLong("id"), rs.getString("usuario"),
                        rs.getString("nombre_visible"), Rol.valueOf(rs.getString("rol"))))
                .list();
    }

    Optional<FilaResumenUsuario> buscarEnInstitucion(long id, long institucionId) {
        return jdbc.sql("""
                SELECT id, usuario, nombre_visible, rol FROM acc_usuario
                WHERE id = :id AND institucion_id = :institucion AND activo
                """)
                .param("id", id)
                .param("institucion", institucionId)
                .query((rs, n) -> new FilaResumenUsuario(rs.getLong("id"), rs.getString("usuario"),
                        rs.getString("nombre_visible"), Rol.valueOf(rs.getString("rol"))))
                .optional();
    }

    List<RolConteo> contarPorRol(long institucionId) {
        return jdbc.sql("""
                SELECT rol, count(*) AS total FROM acc_usuario
                WHERE institucion_id = :institucion AND activo
                GROUP BY rol ORDER BY rol
                """)
                .param("institucion", institucionId)
                .query((rs, n) -> new RolConteo(Rol.valueOf(rs.getString("rol")), rs.getLong("total")))
                .list();
    }

    record RolConteo(Rol rol, long total) {
    }

    Optional<Long> institucionIdPorCodigo(String codigo) {
        return jdbc.sql("SELECT id FROM acc_institucion WHERE codigo = :codigo")
                .param("codigo", codigo)
                .query(Long.class)
                .optional();
    }

    /** Codigo estable de la institucion (el tenant que usan los modulos de negocio, p. ej. inscripcion). */
    Optional<String> institucionCodigoPorId(long institucionId) {
        return jdbc.sql("SELECT codigo FROM acc_institucion WHERE id = :id")
                .param("id", institucionId)
                .query(String.class)
                .optional();
    }

    void insertarUsuario(long institucionId, String usuario, String correo, String nombreVisible,
                         Rol rol, String claveHash) {
        jdbc.sql("""
                INSERT INTO acc_usuario (institucion_id, usuario, correo, nombre_visible, rol, clave_hash)
                VALUES (:institucion, :usuario, :correo, :nombre, :rol, :hash)
                """)
                .param("institucion", institucionId)
                .param("usuario", usuario)
                .param("correo", correo)
                .param("nombre", nombreVisible)
                .param("rol", rol.name())
                .param("hash", claveHash)
                .update();
    }

    boolean existeUsuario(String usuario) {
        return jdbc.sql("SELECT count(*) FROM acc_usuario WHERE usuario = :usuario")
                .param("usuario", usuario)
                .query(Long.class)
                .single() > 0;
    }

    void invalidarTokensActivos(long usuarioId) {
        jdbc.sql("""
                UPDATE acc_token_recuperacion SET usado_en = now()
                WHERE usuario_id = :usuario AND usado_en IS NULL
                """)
                .param("usuario", usuarioId)
                .update();
    }

    void insertarToken(long usuarioId, String tokenHash, Duration vigencia) {
        jdbc.sql("""
                INSERT INTO acc_token_recuperacion (usuario_id, token_hash, expira_en)
                VALUES (:usuario, :hash, now() + make_interval(secs => :segundos))
                """)
                .param("usuario", usuarioId)
                .param("hash", tokenHash)
                .param("segundos", vigencia.toSeconds())
                .update();
    }

    /** Consume el token de forma atomica: solo si no fue usado, no vencio y el usuario esta activo. */
    Optional<Long> consumirToken(String tokenHash) {
        return jdbc.sql("""
                UPDATE acc_token_recuperacion SET usado_en = now()
                WHERE token_hash = :hash AND usado_en IS NULL AND expira_en > now()
                  AND usuario_id IN (SELECT id FROM acc_usuario WHERE activo)
                RETURNING usuario_id
                """)
                .param("hash", tokenHash)
                .query(Long.class)
                .optional();
    }

    void actualizarClave(long usuarioId, String claveHash) {
        jdbc.sql("""
                UPDATE acc_usuario SET clave_hash = :hash, actualizado_en = now() WHERE id = :usuario
                """)
                .param("hash", claveHash)
                .param("usuario", usuarioId)
                .update();
    }

    void insertarCorreoSimulado(long usuarioId, String destinatario, String asunto, String cuerpo) {
        jdbc.sql("""
                INSERT INTO acc_buzon_simulado (usuario_id, destinatario, asunto, cuerpo)
                VALUES (:usuario, :destinatario, :asunto, :cuerpo)
                """)
                .param("usuario", usuarioId)
                .param("destinatario", destinatario)
                .param("asunto", asunto)
                .param("cuerpo", cuerpo)
                .update();
    }

    void auditar(Long institucionId, Long usuarioId, String evento, String resultado) {
        jdbc.sql("""
                INSERT INTO acc_auditoria (institucion_id, usuario_id, evento, resultado)
                VALUES (:institucion, :usuario, :evento, :resultado)
                """)
                .param("institucion", institucionId)
                .param("usuario", usuarioId)
                .param("evento", evento)
                .param("resultado", resultado)
                .update();
    }
}
