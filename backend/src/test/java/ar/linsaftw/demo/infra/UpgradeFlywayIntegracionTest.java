package ar.linsaftw.demo.infra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Stream;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Upgrade de una DB que ya aplico V1100 sin V204, V402, V601 y V602 (ADR 0017).
 *
 * <p>Pasos: referencia limpia -> siembra sin los faltantes -> el migrado completo debe fallar ->
 * reparacion (SQL de cada faltante en transaccion + fila de historial copiada de la referencia) ->
 * validate limpio, checksums iguales a la referencia, datos sembrados intactos y segundo migrate
 * sin ejecutar nada.
 *
 * <p>Datos 100% sinteticos. PostgreSQL 17 real (Testcontainers), sin H2.
 *
 * <p>ESTADO: escrita, NO ejecutada en esta sesion (sin docker ni mvn). Verificar con
 * {@code T=UpgradeFlywayIntegracionTest make verify-backend} antes de dar por valida.
 */
@Testcontainers
class UpgradeFlywayIntegracionTest {

    private static final Set<String> FALTANTES = Set.of("204", "402", "601", "602");
    private static final List<String> ORDEN_FALTANTES = List.of("204", "402", "601", "602");
    private static final String MIGRACIONES = "classpath:db/migration";
    /** Script de preservacion de V601/V602 (ADR 0017). Surefire corre con basedir en backend/. */
    private static final Path PRESERVANDO = Path.of("..", "scripts", "db", "v601-v602-preservando.sql");
    private static final String TENANT = "SINT-UPG";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:17"));

    @TempDir
    Path temp;

    private record Fila(String version, String description, String type, String script,
                        Integer checksum, String installedBy, Integer executionTime) {
    }

    @Test
    void reparaUpgradeDesdeV1100SinOutOfOrderYConservaDatos() throws Exception {
        String urlRef = urlDeBase("siu_ref");
        String urlDst = urlDeBase("siu_destino");
        crearBases("siu_ref", "siu_destino");

        // 1. Referencia: base limpia migrada con el release completo.
        Flyway referencia = flyway(urlRef, MIGRACIONES);
        referencia.migrate();
        Map<String, Fila> filasRef = leerHistorial(urlRef);
        assertThat(filasRef.keySet()).containsAll(Set.of("204", "402", "601", "602", "1100"));

        // 2. Siembra: historial hasta V1100 sin los cuatro faltantes.
        Flyway siembra = flyway(urlDst, "filesystem:" + copiaSinFaltantes());
        siembra.migrate();
        Set<String> aplicadas = leerHistorial(urlDst).keySet();
        assertThat(aplicadas).doesNotContainAnyElementsOf(FALTANTES).contains("1100");
        insertarTicketSintetico(urlDst);

        // 3. El migrado completo debe fallar antes de reparar (reproduce el hallazgo de DELIVERY.md).
        Flyway completo = flyway(urlDst, MIGRACIONES);
        assertThatThrownBy(completo::migrate)
                .isInstanceOf(FlywayException.class)
                .hasMessageContaining("not applied");

        // 4. Reparacion: cada faltante en su transaccion, con la fila de historial copiada de la referencia.
        reparar(urlDst, filasRef, ORDEN_FALTANTES);

        // 5. Validacion limpia y sin pendientes.
        completo.validate();
        assertThat(completo.info().pending()).isEmpty();

        // 6. Checksums y descripcion iguales a la referencia para todas las versiones.
        Map<String, Fila> filasDst = leerHistorial(urlDst);
        assertThat(new TreeMap<>(filasDst).keySet()).isEqualTo(new TreeMap<>(filasRef).keySet());
        for (String v : filasRef.keySet()) {
            assertThat(filasDst.get(v).checksum()).as("checksum V" + v).isEqualTo(filasRef.get(v).checksum());
            assertThat(filasDst.get(v).script()).as("script V" + v).isEqualTo(filasRef.get(v).script());
        }

        // 7. Datos: la fila sembrada en V1100 sigue; objetos de los faltantes existen y tienen su forma.
        assertThat(contar(urlDst, "select count(*) from tk_ticket_run where ticket_key = 'SINT-UPG-1'")).isEqualTo(1);
        assertThat(contar(urlDst, "select count(*) from inscripcion_carrera")).isEqualTo(2);
        assertThat(contar(urlDst, "select count(*) from information_schema.columns "
                + "where table_name = 'catalogo_comision' and column_name = 'docente_usuario'")).isEqualTo(1);
        assertThat(contar(urlDst, "select count(*) from information_schema.columns "
                + "where table_name = 'araucano_titulo' and column_name = 'institucion'")).isEqualTo(1);
        assertThat(clavePrimaria(urlDst, "araucano_institucion")).isEqualTo("araucano_institucion_pk");
        assertThat(clavePrimaria(urlDst, "araucano_titulo")).isEqualTo("araucano_titulo_pk");

        // 8. Re-run idempotente: un segundo migrate no ejecuta ninguna migracion.
        assertThat(completo.migrate().migrationsExecuted).isZero();
    }

    /**
     * Base con filas araucano_* (V600 aplicada, V601/V602 faltantes): el migrado completo falla, la reparacion
     * PRESERVANDO filas deja los conteos iguales, todas las filas en el tenant, checksums iguales a la
     * referencia y un segundo migrate sin ejecutar nada. No se usa el DELETE de V601/V602.
     */
    @Test
    void preservaFilasAraucanoAlRepararSinBorrarNada() throws Exception {
        String urlRef = urlDeBase("siu_ref_araucano");
        String urlDst = urlDeBase("siu_destino_araucano");
        crearBases("siu_ref_araucano", "siu_destino_araucano");

        Flyway referencia = flyway(urlRef, MIGRACIONES);
        referencia.migrate();
        Map<String, Fila> filasRef = leerHistorial(urlRef);

        Flyway siembra = flyway(urlDst, "filesystem:" + copiaSinFaltantes());
        siembra.migrate();
        sembrarAraucano(urlDst);
        Map<String, Long> antes = conteosAraucano(urlDst);
        assertThat(antes.values()).allMatch(n -> n > 0);

        Flyway completo = flyway(urlDst, MIGRACIONES);
        assertThatThrownBy(completo::migrate)
                .isInstanceOf(FlywayException.class)
                .hasMessageContaining("not applied");

        reparar(urlDst, filasRef, List.of("204", "402"));
        repararPreservando(urlDst, filasRef, TENANT);

        completo.validate();
        assertThat(completo.info().pending()).isEmpty();

        assertThat(conteosAraucano(urlDst)).isEqualTo(antes);
        for (String tabla : antes.keySet()) {
            assertThat(contar(urlDst, "select count(*) from " + tabla + " where institucion = '" + TENANT + "'"))
                    .as("filas de " + tabla + " en el tenant").isEqualTo(antes.get(tabla));
        }
        assertThat(clavePrimaria(urlDst, "araucano_institucion")).isEqualTo("araucano_institucion_pk");
        assertThat(clavePrimaria(urlDst, "araucano_titulo")).isEqualTo("araucano_titulo_pk");

        Map<String, Fila> filasDst = leerHistorial(urlDst);
        for (String v : List.of("204", "402", "601", "602")) {
            assertThat(filasDst.get(v).checksum()).as("checksum V" + v).isEqualTo(filasRef.get(v).checksum());
        }
        assertThat(completo.migrate().migrationsExecuted).isZero();
    }

    /**
     * Ejecuta el SQL de cada version en su transaccion y luego inserta su fila de historial copiada de la
     * referencia. Solo para las versiones que no requieren preservar filas.
     */
    private void reparar(String urlDst, Map<String, Fila> filasRef, List<String> versiones) throws Exception {
        Path origen = origenMigraciones();
        try (Connection dst = DriverManager.getConnection(urlDst, postgres.getUsername(), postgres.getPassword())) {
            for (String v : versiones) {
                Path archivo = archivoDeVersion(origen, v);
                String sql = Files.readString(archivo);
                dst.setAutoCommit(false);
                try (Statement s = dst.createStatement()) {
                    s.execute(sql);
                    insertarHistorial(dst, filasRef.get(v));
                    dst.commit();
                } catch (Exception e) {
                    dst.rollback();
                    throw e;
                }
            }
        }
    }

    /**
     * Reparacion de V601 + V602 preservando filas (scripts/db/v601-v602-preservando.sql, ADR 0017).
     * Una sola transaccion: el tenant se fija con SET en la sesion, el script no tiene BEGIN/COMMIT propios.
     */
    private void repararPreservando(String urlDst, Map<String, Fila> filasRef, String tenant) throws Exception {
        String sql = Files.readString(PRESERVANDO);
        try (Connection dst = DriverManager.getConnection(urlDst, postgres.getUsername(), postgres.getPassword())) {
            dst.setAutoCommit(false);
            try (Statement s = dst.createStatement()) {
                s.execute("SET siu.tenant = '" + tenant + "'");
                s.execute(sql);
                insertarHistorial(dst, filasRef.get("601"));
                insertarHistorial(dst, filasRef.get("602"));
                dst.commit();
            } catch (Exception e) {
                dst.rollback();
                throw e;
            }
        }
    }

    private void insertarHistorial(Connection dst, Fila f) throws Exception {
        try (PreparedStatement ins = dst.prepareStatement(
                "insert into flyway_schema_history (installed_rank, version, description, type, script, "
                        + "checksum, installed_by, execution_time, success) values ("
                        + "(select coalesce(max(installed_rank), 0) + 1 from flyway_schema_history), "
                        + "?, ?, ?, ?, ?, ?, ?, true)")) {
            ins.setString(1, f.version());
            ins.setString(2, f.description());
            ins.setString(3, f.type());
            ins.setString(4, f.script());
            ins.setObject(5, f.checksum());
            ins.setString(6, f.installedBy());
            ins.setObject(7, f.executionTime());
            ins.executeUpdate();
        }
    }

    /** Siembra filas araucano_* con la forma previa a V601/V602 (sin columna institucion). Datos sinteticos. */
    private void sembrarAraucano(String url) throws Exception {
        try (Connection c = DriverManager.getConnection(url, postgres.getUsername(), postgres.getPassword());
             Statement s = c.createStatement()) {
            s.execute("insert into araucano_institucion (codigo, nombre) values ('UNI01', 'Institucion sintetica 1'), "
                    + "('UNI02', 'Institucion sintetica 2')");
            s.execute("insert into araucano_titulo (codigo, nombre) values ('TIT01', 'Titulo sintetico 1'), "
                    + "('TIT02', 'Titulo sintetico 2')");
            s.execute("insert into araucano_fuente_registro (periodo_anio, archivo, alumno_id, seq) values "
                    + "(2027, 0, 'ALU-000001', 1), (2027, 1, 'ALU-000002', 1), (2027, 0, 'ALU-000001', 2)");
            s.execute("insert into araucano_exportacion (periodo_anio, archivo, layout_version, codificacion) values "
                    + "(2027, 0, 'SINT-V0', 'ASCII'), (2027, 1, 'SINT-V0', 'ASCII')");
        }
    }

    private Map<String, Long> conteosAraucano(String url) throws Exception {
        Map<String, Long> conteos = new TreeMap<>();
        for (String tabla : List.of("araucano_institucion", "araucano_titulo",
                "araucano_fuente_registro", "araucano_exportacion")) {
            conteos.put(tabla, contar(url, "select count(*) from " + tabla));
        }
        return conteos;
    }

    private Map<String, Fila> leerHistorial(String url) throws Exception {
        Map<String, Fila> filas = new HashMap<>();
        try (Connection c = DriverManager.getConnection(url, postgres.getUsername(), postgres.getPassword());
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select version, description, type, script, checksum, installed_by, "
                     + "execution_time from flyway_schema_history where success = true and version is not null")) {
            while (rs.next()) {
                filas.put(rs.getString("version"), new Fila(
                        rs.getString("version"), rs.getString("description"), rs.getString("type"),
                        rs.getString("script"), (Integer) rs.getObject("checksum"),
                        rs.getString("installed_by"), (Integer) rs.getObject("execution_time")));
            }
        }
        return filas;
    }

    private void insertarTicketSintetico(String url) throws Exception {
        try (Connection c = DriverManager.getConnection(url, postgres.getUsername(), postgres.getPassword());
             Statement s = c.createStatement()) {
            s.execute("insert into tk_ticket_run (id, ticket_key, source, module, title, check_id, input_value, "
                    + "expected_value, status) values ('00000000-0000-0000-0000-000000000001', 'SINT-UPG-1', "
                    + "'SYNTHETIC', 'tickets', 'Ticket sintetico de upgrade', 'chk-upg', 'in', 'out', 'NEW')");
        }
    }

    private long contar(String url, String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(url, postgres.getUsername(), postgres.getPassword());
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        }
    }

    private String clavePrimaria(String url, String tabla) throws Exception {
        try (Connection c = DriverManager.getConnection(url, postgres.getUsername(), postgres.getPassword());
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select conname from pg_constraint where conrelid = '" + tabla
                     + "'::regclass and contype = 'p'")) {
            return rs.next() ? rs.getString(1) : null;
        }
    }

    private void crearBases(String... nombres) throws Exception {
        try (Connection c = DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(),
                postgres.getPassword()); Statement s = c.createStatement()) {
            for (String n : nombres) {
                s.execute("create database " + n);
            }
        }
    }

    /** URL JDBC de la base del contenedor cambiando solo el nombre de la base. */
    private String urlDeBase(String nombre) {
        String url = postgres.getJdbcUrl();
        String actual = postgres.getDatabaseName();
        int i = url.lastIndexOf("/" + actual) + 1;
        return url.substring(0, i) + nombre + url.substring(i + actual.length());
    }

    private Flyway flyway(String url, String... ubicaciones) {
        return Flyway.configure()
                .dataSource(url, postgres.getUsername(), postgres.getPassword())
                .locations(ubicaciones)
                .load();
    }

    private Path origenMigraciones() throws Exception {
        return Path.of(getClass().getClassLoader().getResource("db/migration").toURI());
    }

    private Path archivoDeVersion(Path origen, String version) throws Exception {
        try (Stream<Path> s = Files.list(origen)) {
            return s.filter(p -> p.getFileName().toString().startsWith("V" + version + "__"))
                    .findFirst()
                    .orElseThrow(() -> new IllegalStateException("no existe V" + version));
        }
    }

    /** Copia las migraciones V* menos los faltantes a un directorio temporal, para sembrar el historial. */
    private Path copiaSinFaltantes() throws Exception {
        Path origen = origenMigraciones();
        Path destino = temp.resolve("siembra");
        Files.createDirectories(destino);
        try (Stream<Path> s = Files.list(origen)) {
            for (Path p : s.filter(p -> p.getFileName().toString().startsWith("V")).toList()) {
                String nombre = p.getFileName().toString();
                String version = String.valueOf(Integer.parseInt(nombre.substring(1, nombre.indexOf("__"))));
                if (!FALTANTES.contains(version)) {
                    Files.copy(p, destino.resolve(nombre));
                }
            }
        }
        return destino;
    }
}
