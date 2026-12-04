package ar.linsaftw.demo.adaptadores;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.test.context.DynamicPropertyRegistry;
import ar.linsaftw.demo.soporte.PostgresPrueba;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Utilidades compartidas por las pruebas compat Guarani: lectura de los specs reales del repo. */
final class GuaraniPrueba {

    static final Set<String> METODOS = Set.of("get", "post", "put", "delete", "patch", "options", "head");
    private static final ObjectMapper JSON = new ObjectMapper();

    /** Una operacion declarada en el spec: version, metodo HTTP, plantilla y ruta completa con basePath. */
    record Operacion(String version, String metodo, String plantilla, String ruta) {
    }

    private GuaraniPrueba() {
    }

    static void registrar(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    /** Spec real, relativo al directorio backend/ donde corre Maven. */
    static JsonNode spec(String version) {
        Path archivo = Path.of("..", "docs", "inventory", "specs", "guarani_" + version + ".json");
        try {
            return JSON.readTree(Files.readString(archivo));
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo leer el spec " + archivo.toAbsolutePath(), e);
        }
    }

    static List<Operacion> operaciones(String version) {
        JsonNode s = spec(version);
        String base = s.get("basePath").asString();
        List<Operacion> salida = new ArrayList<>();
        s.get("paths").properties().forEach(p -> p.getValue().propertyNames().forEach(m -> {
            if (METODOS.contains(m)) {
                salida.add(new Operacion(version, m.toUpperCase(), p.getKey(), base + p.getKey()));
            }
        }));
        return salida;
    }

    static List<Operacion> todasLasOperaciones() {
        List<Operacion> todas = new ArrayList<>(operaciones("v1"));
        todas.addAll(operaciones("v2"));
        return todas;
    }

    /** Reemplaza cada {variable} por un valor sintetico. */
    static String instanciar(String plantilla) {
        return plantilla.replaceAll("\\{[^/}]+}", "ejemplo-sintetico");
    }
}
