package ar.linsaftw.demo.preinscripcion;

import java.util.Map;

/** Errores del dominio de preinscripción. El mapeo a HTTP vive en {@link PreinscripcionControladorAdvice}. */
public final class PreinscripcionErrores {

    private PreinscripcionErrores() {
    }

    /** No existe, o no pertenece al titular autenticado (no se distingue, para no enumerar). */
    public static final class NoEncontrada extends RuntimeException {
        public NoEncontrada() {
            super("No se encontró la preinscripción solicitada.");
        }
    }

    public static final class NoAutenticada extends RuntimeException {
        public NoAutenticada() {
            super("Debe iniciar sesión para continuar.");
        }
    }

    public static final class VersionDesactualizada extends RuntimeException {
        private final long versionActual;

        public VersionDesactualizada(long versionActual) {
            super("El borrador cambió en otra sesión. Recárguelo antes de guardar.");
            this.versionActual = versionActual;
        }

        public long versionActual() {
            return versionActual;
        }
    }

    public static final class Conflicto extends RuntimeException {
        public Conflicto(String mensaje) {
            super(mensaje);
        }
    }

    public static final class Validacion extends RuntimeException {
        private final Map<String, String> errores;

        public Validacion(Map<String, String> errores) {
            super("Hay campos con errores.");
            this.errores = Map.copyOf(errores);
        }

        public Map<String, String> errores() {
            return errores;
        }
    }
}
