package ar.linsaftw.demo.acceso;

import java.time.Duration;
import java.util.Locale;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rate limit de ventana fija persistido en PostgreSQL, compartido entre instancias.
 * La clave guarda solo el hash de la IP o del usuario normalizado: no se persiste PII.
 * La decision se toma en una unica sentencia atomica (INSERT ... ON CONFLICT).
 */
@Component
class LimitadorTasa {

    private final JdbcClient jdbc;

    LimitadorTasa(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Registra un intento y devuelve true si queda dentro del maximo de la ventana.
     * La clave del contador se deriva de accion y valor; el valor se normaliza a minusculas.
     * Transaccion propia: el conteo persiste aunque la operacion llamadora falle y revierta.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    boolean permitir(String accion, String valor, int maximo, Duration ventana) {
        String clave = accion + ":" + Criptografia.sha256Hex(valor.toLowerCase(Locale.ROOT));
        long segundos = ventana.toSeconds();
        int conteo = jdbc.sql("""
                INSERT INTO acc_limite_tasa (clave, ventana_inicio, conteo)
                VALUES (:clave, now(), 1)
                ON CONFLICT (clave) DO UPDATE SET
                    ventana_inicio = CASE
                        WHEN acc_limite_tasa.ventana_inicio <= now() - make_interval(secs => :ventana)
                        THEN now() ELSE acc_limite_tasa.ventana_inicio END,
                    conteo = CASE
                        WHEN acc_limite_tasa.ventana_inicio <= now() - make_interval(secs => :ventana)
                        THEN 1 ELSE acc_limite_tasa.conteo + 1 END
                RETURNING conteo
                """)
                .param("clave", clave)
                .param("ventana", segundos)
                .query(Integer.class)
                .single();
        return conteo <= maximo;
    }
}
