package ar.linsaftw.demo.acceso;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/** Politica de clave (ASVS 2.1.1 y 2.1.7): minimo 12 caracteres, maximo 72 bytes, sin claves comunes locales. */
final class PoliticaClave {

    static final int MIN_CARACTERES = 12;

    private static final Set<String> COMUNES = Set.of(
            "123456789012",
            "password1234",
            "contrasena1234",
            "contraseña1234",
            "claveclave1234",
            "qwertyuiop12",
            "administrador12",
            "bienvenido1234");

    private PoliticaClave() {
    }

    static void validar(String usuario, String clave) {
        if (clave == null || clave.codePointCount(0, clave.length()) < MIN_CARACTERES) {
            throw AccesoException.claveNoValida("La clave debe tener al menos 12 caracteres.");
        }
        if (clave.getBytes(StandardCharsets.UTF_8).length > ClaveHasher.MAX_BYTES_BCRYPT) {
            throw AccesoException.claveNoValida("La clave no puede superar 72 bytes en UTF-8.");
        }
        String minuscula = clave.toLowerCase(Locale.ROOT);
        if (COMUNES.contains(minuscula)) {
            throw AccesoException.claveNoValida("La clave es demasiado comun.");
        }
        if (usuario != null && !usuario.isBlank() && minuscula.contains(usuario.toLowerCase(Locale.ROOT))) {
            throw AccesoException.claveNoValida("La clave no puede contener el nombre de usuario.");
        }
    }
}
