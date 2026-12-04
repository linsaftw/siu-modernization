package ar.linsaftw.demo.acceso;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Hash de claves con bcrypt de costo fijo (12). Bcrypt solo considera 72 bytes: las claves mas largas
 * nunca coinciden. Para usuarios inexistentes se compara contra un hash ficticio, de modo que ambos
 * caminos ejecutan el mismo trabajo bcrypt (I-02).
 */
@Component
class ClaveHasher {

    static final int COSTO_BCRYPT = 12;
    static final int MAX_BYTES_BCRYPT = 72;

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(COSTO_BCRYPT);
    private final String hashFicticio = encoder.encode(UUID.randomUUID().toString());

    String hashear(String clave) {
        return encoder.encode(clave);
    }

    boolean coincide(String clave, String hash) {
        if (clave.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES_BCRYPT) {
            return false;
        }
        return encoder.matches(clave, hash);
    }

    /** Verificacion contra hash ficticio: siempre falla, pero consume el mismo tiempo que una real. */
    boolean coincideFicticio(String clave) {
        return coincide(clave, hashFicticio);
    }
}
