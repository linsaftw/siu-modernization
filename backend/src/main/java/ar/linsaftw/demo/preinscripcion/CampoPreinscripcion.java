package ar.linsaftw.demo.preinscripcion;

import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

/**
 * Definición de un campo del formulario de preinscripción.
 *
 * @param clave            nombre del campo en el borrador (snake_case, estable para el cliente)
 * @param tipo             regla de formato que aplica el {@link ReglasCampos}
 * @param maximo           longitud máxima en caracteres; 0 cuando no aplica
 * @param opciones         valores admitidos para {@link Tipo#OPCION}
 * @param obligatorioSi    indica si el campo es obligatorio según el resto de los datos del borrador
 */
public record CampoPreinscripcion(
        String clave,
        Tipo tipo,
        int maximo,
        Set<String> opciones,
        Predicate<Map<String, Object>> obligatorioSi) {

    public enum Tipo {
        TEXTO,
        NOMBRE,
        EMAIL,
        TELEFONO,
        FECHA,
        OPCION,
        BOOLEANO,
        /** Declaración que debe quedar en verdadero para enviar; en borrador puede estar en falso. */
        DECLARACION,
        /** Número de documento; la forma depende de {@code tipo_documento}. */
        DOCUMENTO,
        CODIGO_POSTAL,
        ANIO
    }

    static final Predicate<Map<String, Object>> SIEMPRE = datos -> true;
    static final Predicate<Map<String, Object>> NUNCA = datos -> false;

    static Predicate<Map<String, Object>> cuando(String otraClave) {
        return datos -> Boolean.TRUE.equals(datos.get(otraClave));
    }

    static CampoPreinscripcion de(String clave, Tipo tipo, int maximo) {
        return new CampoPreinscripcion(clave, tipo, maximo, Set.of(), SIEMPRE);
    }

    static CampoPreinscripcion opcional(String clave, Tipo tipo, int maximo) {
        return new CampoPreinscripcion(clave, tipo, maximo, Set.of(), NUNCA);
    }

    static CampoPreinscripcion condicional(String clave, Tipo tipo, int maximo, String otraClaveVerdadera) {
        return new CampoPreinscripcion(clave, tipo, maximo, Set.of(), cuando(otraClaveVerdadera));
    }

    static CampoPreinscripcion opcion(String clave, String... valores) {
        return new CampoPreinscripcion(clave, Tipo.OPCION, 0, Set.of(valores), SIEMPRE);
    }

    public boolean obligatorio(Map<String, Object> datos) {
        return obligatorioSi.test(datos);
    }
}
