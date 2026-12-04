package ar.linsaftw.demo.preinscripcion;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/** Pasos del formulario de preinscripción, en el orden en que los recorre el aspirante. */
public enum PasoPreinscripcion {

    DATOS_PERSONALES(1, "datos_personales", List.of(
            CampoPreinscripcion.de("apellido", CampoPreinscripcion.Tipo.NOMBRE, 60),
            CampoPreinscripcion.de("nombre", CampoPreinscripcion.Tipo.NOMBRE, 60),
            CampoPreinscripcion.opcion("tipo_documento", "DNI", "PASAPORTE"),
            CampoPreinscripcion.de("numero_documento", CampoPreinscripcion.Tipo.DOCUMENTO, 12),
            CampoPreinscripcion.de("fecha_nacimiento", CampoPreinscripcion.Tipo.FECHA, 10))),

    CONTACTO(2, "contacto", List.of(
            CampoPreinscripcion.de("email", CampoPreinscripcion.Tipo.EMAIL, 120),
            CampoPreinscripcion.de("telefono", CampoPreinscripcion.Tipo.TELEFONO, 20),
            CampoPreinscripcion.de("domicilio_calle", CampoPreinscripcion.Tipo.TEXTO, 120),
            CampoPreinscripcion.de("domicilio_numero", CampoPreinscripcion.Tipo.TEXTO, 10),
            CampoPreinscripcion.de("localidad", CampoPreinscripcion.Tipo.TEXTO, 80),
            CampoPreinscripcion.de("codigo_postal", CampoPreinscripcion.Tipo.CODIGO_POSTAL, 8))),

    FORMACION(3, "formacion", List.of(
            CampoPreinscripcion.opcion("turno", "MANANA", "TARDE", "NOCHE", "DISTANCIA"),
            CampoPreinscripcion.de("titulo_secundario", CampoPreinscripcion.Tipo.BOOLEANO, 0),
            CampoPreinscripcion.condicional("institucion_secundaria", CampoPreinscripcion.Tipo.TEXTO, 120,
                    "titulo_secundario"),
            CampoPreinscripcion.condicional("anio_egreso_secundario", CampoPreinscripcion.Tipo.ANIO, 4,
                    "titulo_secundario"))),

    DOCUMENTACION(4, "documentacion", List.of(
            CampoPreinscripcion.de("acepta_datos", CampoPreinscripcion.Tipo.DECLARACION, 0),
            CampoPreinscripcion.de("acepta_veracidad", CampoPreinscripcion.Tipo.DECLARACION, 0),
            CampoPreinscripcion.opcional("observaciones", CampoPreinscripcion.Tipo.TEXTO, 500))),

    REVISION(5, "revision", List.of());

    private final int orden;
    private final String clave;
    private final List<CampoPreinscripcion> campos;

    PasoPreinscripcion(int orden, String clave, List<CampoPreinscripcion> campos) {
        this.orden = orden;
        this.clave = clave;
        this.campos = campos;
    }

    public int orden() {
        return orden;
    }

    public String clave() {
        return clave;
    }

    public List<CampoPreinscripcion> campos() {
        return campos;
    }

    public Optional<CampoPreinscripcion> campo(String claveCampo) {
        return campos.stream().filter(c -> c.clave().equals(claveCampo)).findFirst();
    }

    public static Optional<PasoPreinscripcion> desdeClave(String clave) {
        return Arrays.stream(values()).filter(p -> p.clave.equals(clave)).findFirst();
    }
}
