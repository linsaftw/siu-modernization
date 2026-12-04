package ar.linsaftw.demo.acceso;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Aserciones de texto minimas sobre JUnit (el modulo no depende de AssertJ). */
final class Aserciones {

    private Aserciones() {
    }

    static Texto assertThat(String valor) {
        return new Texto(valor);
    }

    static final class Texto {
        private final String valor;

        private Texto(String valor) {
            this.valor = valor == null ? "null" : valor;
        }

        Texto contains(String fragmento) {
            assertTrue(valor.contains(fragmento), () -> "Se esperaba contener <" + fragmento + "> en: " + valor);
            return this;
        }

        Texto doesNotContain(String fragmento) {
            assertFalse(valor.contains(fragmento), () -> "No se esperaba <" + fragmento + "> en: " + valor);
            return this;
        }

        Texto startsWith(String prefijo) {
            assertTrue(valor.startsWith(prefijo), () -> "Se esperaba comenzar con <" + prefijo + ">: " + valor);
            return this;
        }
    }
}
