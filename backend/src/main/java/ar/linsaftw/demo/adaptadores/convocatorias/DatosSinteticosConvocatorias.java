package ar.linsaftw.demo.adaptadores.convocatorias;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Datos sinteticos del grupo convocatorias-preinscriptos-inscripciones del namespace compat Guarani (ADR 0014).
 * Todo es ficticio: CUIL, nombres, correos (dominio example.test) y fechas de 2027. Las escrituras (PUT de
 * convocatoria y POST de reapertura) mutan solo este almacen en memoria; no envian correos ni tocan otros modulos.
 */
final class DatosSinteticosConvocatorias {

    static final String FECHA_SEMILLA = "2027-03-10 09:00:00";

    /** Definicion editable por convocatoria. Las claves son las del spec; el controlador filtra por version. */
    private static final Map<Integer, Map<String, Object>> DEFINICIONES = new ConcurrentHashMap<>();
    private static final Map<Integer, List<Aspirante>> ASPIRANTES = new HashMap<>();
    /** Reaperturas ya registradas, clave {@code idConvocatoria:cuil}. Reemplaza el alta duplicada con 422. */
    private static final Map<String, Map<String, Object>> REAPERTURAS = new ConcurrentHashMap<>();
    private static final Map<Integer, TreeMap<String, List<Map<String, Object>>>> AGENDA = new HashMap<>();
    private static final Map<Integer, Map<String, Object>> INSCRIPCIONES = new HashMap<>();

    static {
        DEFINICIONES.put(1, definicionBase("Becas de ayuda economica 2027 (sintetica)",
                "Relevamiento socioeconomico sintetico", "2027-02-01", "2027-03-31"));
        DEFINICIONES.put(2, definicionBase("Ingreso 2027 (sintetica)",
                "Relevamiento de ingreso sintetico", "2027-01-15", "2027-02-28"));

        ASPIRANTES.put(1, List.of(
                new Aspirante("20390000001", "39000001", 1, 80, "Sintetica", "Lucia", "F",
                        "lucia.sintetica@example.test", "2008-05-14", 1, "hash-sint-0001"),
                new Aspirante("20390000002", "39000002", 1, 80, "Ficticio", "Tomas", "M",
                        "tomas.ficticio@example.test", "2007-11-02", 1, "hash-sint-0002")));
        ASPIRANTES.put(2, List.of(
                new Aspirante("20390000003", "39000003", 1, 80, "Demo", "Carla", "F",
                        "carla.demo@example.test", "2009-01-20", 2, "hash-sint-0003")));

        TreeMap<String, List<Map<String, Object>>> agenda1 = new TreeMap<>();
        agenda1.put("2027-03-10", List.of(turno(1, "Entrevista de orientacion"), turno(2, "Revision de documentos")));
        agenda1.put("2027-03-11", List.of(turno(1, "Prueba de admision")));
        AGENDA.put(1, agenda1);
        TreeMap<String, List<Map<String, Object>>> agenda2 = new TreeMap<>();
        agenda2.put("2027-03-10", List.of(turno(3, "Entrevista de orientacion")));
        AGENDA.put(2, agenda2);

        INSCRIPCIONES.put(5001, inscripcion(5001, 900001, "Sintetica", "Lucia", "F", "39000001", "CONFIRMADA", 101, 3001));
        INSCRIPCIONES.put(5002, inscripcion(5002, 900002, "Ficticio", "Tomas", "M", "39000002", "PENDIENTE", 102, 3002));
    }

    private DatosSinteticosConvocatorias() {
    }

    /** Definicion mutable de la convocatoria, o null si no existe. */
    static Map<String, Object> definicion(int idConvocatoria) {
        return DEFINICIONES.get(idConvocatoria);
    }

    static List<Aspirante> aspirantes(int idConvocatoria) {
        return ASPIRANTES.getOrDefault(idConvocatoria, List.of());
    }

    static Aspirante aspirante(int idConvocatoria, String cuil) {
        return aspirantes(idConvocatoria).stream().filter(a -> a.cuil().equals(cuil)).findFirst().orElse(null);
    }

    static String claveReapertura(int idConvocatoria, String cuil) {
        return idConvocatoria + ":" + cuil;
    }

    static Map<String, Object> reapertura(int idConvocatoria, String cuil) {
        return REAPERTURAS.get(claveReapertura(idConvocatoria, cuil));
    }

    /** Alta idempotente: devuelve null si la reapertura se registro, o la existente si ya estaba. */
    static Map<String, Object> registrarReapertura(int idConvocatoria, String cuil, Map<String, Object> reapertura) {
        return REAPERTURAS.putIfAbsent(claveReapertura(idConvocatoria, cuil), reapertura);
    }

    /** Agenda por dia del preinscripto, o null si el preinscripto no existe. */
    static Map<String, List<Map<String, Object>>> agenda(int idPreinscripto) {
        return AGENDA.get(idPreinscripto);
    }

    static Map<String, Object> inscripcion(int idInscripcion) {
        return INSCRIPCIONES.get(idInscripcion);
    }

    private static Map<String, Object> definicionBase(String titulo, String descripcion, String desde, String hasta) {
        Map<String, Object> d = new ConcurrentHashMap<>();
        d.put("titulo", titulo);
        d.put("descripcion", descripcion);
        d.put("fecha_desde", desde);
        d.put("fecha_hasta", hasta);
        d.put("fecha_evaluacion_ha_desde", "2027-04-01");
        d.put("fecha_evaluacion_ha_hasta", "2027-04-30");
        d.put("activo", "S");
        d.put("kolla_id_habilitacion", 1001);
        d.put("kolla_unidad_gestion", 2001);
        d.put("edad_desde", 17);
        d.put("edad_hasta", 30);
        d.put("trabaja", "N");
        d.put("tiene_hijos", "N");
        d.put("alquila", "S");
        d.put("tiene_cobertura_de_salud", "N");
        d.put("vive_cursa_misma_localidad", "S");
        d.put("alcance", List.of(mapa("valor", 1, "descripcion", "Grado", "entidades", List.of())));
        d.put("modalidades", List.of(mapa("valor", 1, "descripcion", "Presencial")));
        d.put("ubicaciones", List.of(mapa("ubicacion", 1, "nombre", "Sede Centro (sintetica)")));
        d.put("datos_censales", List.of(mapa("etiqueta", "Cantidad de hijos")));
        d.put("documentos", List.of(
                mapa("requisito", 501, "nombre", "Comprobante de Alquiler", "obligatorio", "N"),
                mapa("requisito", 502, "nombre", "Recibo de Sueldo", "obligatorio", "S")));
        return d;
    }

    private static Map<String, Object> turno(int numero, String nombre) {
        return mapa("turno", numero, "nombre", nombre);
    }

    private static Map<String, Object> inscripcion(int id, int transaccion, String apellido, String nombres,
            String genero, String documento, String estado, int actividad, int comision) {
        return mapa(
                "inscripcion", id,
                "nro_transaccion", transaccion,
                "apellido", apellido,
                "nombres", nombres,
                "genero", genero,
                "nro_documento", documento,
                "tipo_documento", 1,
                "pais_documento", 80,
                "email", nombres.toLowerCase() + "." + apellido.toLowerCase() + "@example.test",
                "telefono", "5490000000" + (id % 1000),
                "fecha_inscripcion", "2027-03-02 10:15:00",
                "estado", estado,
                "propuesta", 2,
                "id_actividad", actividad,
                "id_comision", comision,
                "sq_token", "SQ-SINT-" + id);
    }

    /** Mapa inmutable en orden de insercion; admite valores no nulos. */
    static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> salida = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            salida.put(Objects.requireNonNull((String) pares[i]), Objects.requireNonNull(pares[i + 1]));
        }
        return salida;
    }

    /** Aspirante sintetico de la convocatoria; los campos coinciden con AspiranteConvocatoria del spec. */
    record Aspirante(String cuil, String nroDocumento, int tipoDocumento, int paisDocumento, String apellido,
            String nombres, String genero, String email, String fechaNacimiento, int formulario, String hash) {
    }
}
