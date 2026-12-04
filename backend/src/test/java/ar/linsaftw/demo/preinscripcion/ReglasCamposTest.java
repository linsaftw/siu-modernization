package ar.linsaftw.demo.preinscripcion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ReglasCamposTest {

    /** Fecha fija para que las edades y años límite sean deterministas. */
    private final ReglasCampos reglas =
            new ReglasCampos(Clock.fixed(Instant.parse("2027-06-01T12:00:00Z"), ZoneOffset.UTC));

    private String errorDe(PasoPreinscripcion paso, String clave, Object valor) {
        return reglas.erroresFormato(paso, Map.of(clave, valor)).get(clave);
    }

    @Test
    void emailValidoPasaYEmailMalFormadoSeRechaza() {
        assertThat(errorDe(PasoPreinscripcion.CONTACTO, "email", "aspirante@example.test")).isNull();
        assertThat(errorDe(PasoPreinscripcion.CONTACTO, "email", "no-es-correo")).isNotNull();
        assertThat(errorDe(PasoPreinscripcion.CONTACTO, "email", "a@b")).isNotNull();
    }

    @Test
    void documentoDependeDelTipoElegido() {
        Map<String, Object> dni = Map.of("tipo_documento", "DNI", "numero_documento", "30111222");
        assertThat(reglas.erroresFormato(PasoPreinscripcion.DATOS_PERSONALES, dni)).doesNotContainKey("numero_documento");

        Map<String, Object> dniInvalido = Map.of("tipo_documento", "DNI", "numero_documento", "30.111.222");
        assertThat(reglas.erroresFormato(PasoPreinscripcion.DATOS_PERSONALES, dniInvalido))
                .containsKey("numero_documento");

        Map<String, Object> pasaporte = Map.of("tipo_documento", "PASAPORTE", "numero_documento", "ab123456");
        assertThat(reglas.erroresFormato(PasoPreinscripcion.DATOS_PERSONALES, pasaporte))
                .doesNotContainKey("numero_documento");
    }

    @Test
    void fechaDeNacimientoRespetaFormatoFuturoYEdadMinima() {
        assertThat(errorDe(PasoPreinscripcion.DATOS_PERSONALES, "fecha_nacimiento", "1990-05-14")).isNull();
        assertThat(errorDe(PasoPreinscripcion.DATOS_PERSONALES, "fecha_nacimiento", "2027-06-02")).isNotNull();
        assertThat(errorDe(PasoPreinscripcion.DATOS_PERSONALES, "fecha_nacimiento", "2011-06-01")).isNull();
        assertThat(errorDe(PasoPreinscripcion.DATOS_PERSONALES, "fecha_nacimiento", "2011-06-02")).isNotNull();
        assertThat(errorDe(PasoPreinscripcion.DATOS_PERSONALES, "fecha_nacimiento", "2027-02-30")).isNotNull();
    }

    @Test
    void codigoPostalAdmiteFormatoClasicoYNuevo() {
        assertThat(errorDe(PasoPreinscripcion.CONTACTO, "codigo_postal", "1043")).isNull();
        assertThat(errorDe(PasoPreinscripcion.CONTACTO, "codigo_postal", "c1043aab")).isNull();
        assertThat(errorDe(PasoPreinscripcion.CONTACTO, "codigo_postal", "ABCDE")).isNotNull();
    }

    @Test
    void anioDeEgresoSecundarioTieneLimites() {
        assertThat(errorDe(PasoPreinscripcion.FORMACION, "anio_egreso_secundario", "1949")).isNotNull();
        assertThat(errorDe(PasoPreinscripcion.FORMACION, "anio_egreso_secundario", "2027")).isNull();
        assertThat(errorDe(PasoPreinscripcion.FORMACION, "anio_egreso_secundario", "2028")).isNotNull();
    }

    @Test
    void institucionSecundariaEsObligatoriaSoloConTituloSecundario() {
        assertThat(reglas.erroresEnvio(Map.of("titulo_secundario", true)))
                .containsKey("institucion_secundaria")
                .containsKey("anio_egreso_secundario");
        assertThat(reglas.erroresEnvio(Map.of("titulo_secundario", false)))
                .doesNotContainKeys("institucion_secundaria", "anio_egreso_secundario");
    }

    @Test
    void declaracionFalsaPuedeGuardarseEnBorradorPeroImpideEnviar() {
        Map<String, Object> cambios = reglas.normalizarCambios(
                PasoPreinscripcion.DOCUMENTACION, Map.of("acepta_datos", false), Map.of());
        assertThat(cambios).containsEntry("acepta_datos", false);

        assertThat(reglas.erroresEnvio(Map.of("acepta_datos", false)))
                .containsEntry("acepta_datos", "Debe aceptar esta declaración para enviar.");
    }

    @Test
    void valorNullEnBooleanoSeRechazaYEnTextoSeLimpia() {
        Map<String, Object> conNulo = new HashMap<>();
        conNulo.put("titulo_secundario", null);
        assertThatThrownBy(() -> reglas.normalizarCambios(PasoPreinscripcion.FORMACION, conNulo, Map.of()))
                .isInstanceOf(PreinscripcionErrores.Validacion.class);

        Map<String, Object> limpiar = new HashMap<>();
        limpiar.put("localidad", null);
        assertThat(reglas.normalizarCambios(PasoPreinscripcion.CONTACTO, limpiar, Map.of()))
                .containsEntry("localidad", "");
    }

    @Test
    void claveDesconocidaEnUnPasoSeRechazaSinGuardarNada() {
        assertThatThrownBy(() -> reglas.normalizarCambios(
                PasoPreinscripcion.CONTACTO, Map.of("apellido", "Pérez"), Map.of()))
                .isInstanceOfSatisfying(PreinscripcionErrores.Validacion.class,
                        e -> assertThat(e.errores()).containsKey("apellido"));
    }

    @Test
    void cambioDeTipoDocumentoRevalidaElNumeroYubicaElErrorEnElNumero() {
        Map<String, Object> actuales = Map.of("tipo_documento", "PASAPORTE", "numero_documento", "ab123456");
        assertThatThrownBy(() -> reglas.normalizarCambios(
                PasoPreinscripcion.DATOS_PERSONALES, Map.of("tipo_documento", "DNI"), actuales))
                .isInstanceOfSatisfying(PreinscripcionErrores.Validacion.class,
                        e -> assertThat(e.errores()).containsKey("numero_documento"));
    }

    @Test
    void textoNormalizadoSeRecortaYDocumentoSeEnMayusculas() {
        Map<String, Object> cambios = reglas.normalizarCambios(
                PasoPreinscripcion.DATOS_PERSONALES,
                Map.of("apellido", "  Pérez ", "tipo_documento", "PASAPORTE", "numero_documento", "ab123456"),
                Map.of());
        assertThat(cambios).containsEntry("apellido", "Pérez")
                .containsEntry("numero_documento", "AB123456");
    }
}
