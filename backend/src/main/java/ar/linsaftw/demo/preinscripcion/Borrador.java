package ar.linsaftw.demo.preinscripcion;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

/** Fila de {@code preinscripcion_borrador} tal como la lee el repositorio. */
record Borrador(
        UUID id,
        String titular,
        String periodo,
        String programa,
        String estado,
        int pasoActual,
        Map<String, Object> datos,
        long version,
        OffsetDateTime creadoEn,
        OffsetDateTime actualizadoEn,
        OffsetDateTime enviadoEn,
        String codigo,
        String huella) {

    static final String BORRADOR = "BORRADOR";
    static final String ENVIADA = "ENVIADA";

    boolean enviada() {
        return ENVIADA.equals(estado);
    }
}
