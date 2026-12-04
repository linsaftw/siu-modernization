package ar.linsaftw.demo.acceso;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Utilidades de token y digest. SHA-256 sobre tokens de 256 bits aleatorios (no requiere sal). */
final class Criptografia {

    private static final SecureRandom ALEATORIO = new SecureRandom();

    private Criptografia() {
    }

    /** Token de recuperacion: 32 bytes aleatorios en base64url sin relleno (43 caracteres). */
    static String generarToken() {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256Hex(String valor) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(valor.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
        }
    }
}
