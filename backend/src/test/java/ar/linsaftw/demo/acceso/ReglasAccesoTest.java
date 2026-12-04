package ar.linsaftw.demo.acceso;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Reglas puras sin base de datos: politica de clave, tokens y digest. */
class ReglasAccesoTest {

    @Test
    void politicaRechazaClavesCortasComunesYConNombreDeUsuario() {
        assertThrows(AccesoException.class, () -> PoliticaClave.validar("alumno.a", "corta"));
        assertThrows(AccesoException.class, () -> PoliticaClave.validar("alumno.a", "password1234"));
        assertThrows(AccesoException.class, () -> PoliticaClave.validar("alumno.a", "xx-alumno.a-2027"));
    }

    @Test
    void politicaRechazaMasDe72BytesUtf8() {
        String ene = "ñ".repeat(37);
        assertThrows(AccesoException.class, () -> PoliticaClave.validar("docente.a", ene));
    }

    @Test
    void politicaAceptaClaveDeDemo() {
        assertDoesNotThrow(() -> PoliticaClave.validar("alumno.a", "Clave-Sintetica-2027!"));
    }

    @Test
    void tokenDeRecuperacionTiene256BitsEnBase64UrlYNoRepite() {
        Set<String> vistos = new HashSet<>();
        for (int i = 0; i < 200; i++) {
            String token = Criptografia.generarToken();
            assertEquals(43, token.length(), "32 bytes en base64url sin relleno son 43 caracteres");
            assertTrue(token.matches("[A-Za-z0-9_-]{43}"));
            assertTrue(vistos.add(token), "Los tokens no deben repetirse");
        }
    }

    @Test
    void sha256ConVectorConocido() {
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
                Criptografia.sha256Hex("abc"));
    }

    @Test
    void hashFicticioNuncaCoincide() {
        ClaveHasher hasher = new ClaveHasher();
        assertFalse(hasher.coincideFicticio("Clave-Sintetica-2027!"));
    }
}
