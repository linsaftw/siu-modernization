package ar.linsaftw.demo.preinscripcion;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contrato HTTP de {@code /api/demo/v1/preinscripcion}. Sólo datos sintéticos en el demo. */
public final class PreinscripcionDto {

    private static final String CODIGO = "^[A-Z0-9-]{2,20}$";

    private PreinscripcionDto() {
    }

    public record CrearBorradorSolicitud(
            @NotBlank @Pattern(regexp = CODIGO) String periodo,
            @NotBlank @Pattern(regexp = CODIGO) String programa) {
    }

    /** {@code version} es la última que vio el cliente; si no coincide, el servidor responde 409. */
    public record ActualizarPasoSolicitud(@NotNull Long version, @NotNull Map<String, Object> campos) {
    }

    public record EnviarSolicitud(@NotNull Long version) {
    }

    public record EstadoPaso(String clave, int orden, boolean completo, List<String> pendientes) {
    }

    public record BorradorVista(
            UUID id,
            String periodo,
            String programa,
            String estado,
            long version,
            int pasoActual,
            OffsetDateTime creadoEn,
            OffsetDateTime actualizadoEn,
            OffsetDateTime enviadoEn,
            Map<String, Object> campos,
            List<EstadoPaso> pasos,
            boolean listoParaEnviar) {
    }

    public record ResumenBorrador(
            UUID id,
            String periodo,
            String programa,
            String estado,
            long version,
            int pasoActual,
            OffsetDateTime actualizadoEn,
            OffsetDateTime enviadoEn) {
    }

    /** Huella SHA-256 de los datos enviados; {@code coincide} indica si recalcularla da el mismo valor. */
    public record Verificacion(String algoritmo, String valor, boolean coincide) {
    }

    public record ConfirmacionVista(
            UUID id,
            String codigo,
            String periodo,
            String programa,
            OffsetDateTime enviadoEn,
            Verificacion verificacion) {
    }

    /** {@code reenvio} es true cuando la preinscripción ya estaba enviada y se devuelve la misma confirmación. */
    public record EnvioRespuesta(ConfirmacionVista confirmacion, boolean reenvio) {
    }
}
