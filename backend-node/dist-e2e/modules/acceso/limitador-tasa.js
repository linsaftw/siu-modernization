/**
 * Rate limit de ventana fija persistido en PostgreSQL, compartido entre instancias
 * (port de LimitadorTasa.java). La clave guarda solo el hash de la IP o del usuario normalizado.
 * La decision se toma en una unica sentencia atomica (INSERT ... ON CONFLICT).
 *
 * Transaccion propia (REQUIRES_NEW): withTransaction toma un client nuevo del pool, asi que el conteo
 * persiste aunque la operacion llamadora haga ROLLBACK.
 */
import { withTransaction } from '../../platform/db/pool.js';
import { sha256Hex } from './criptografia.js';
/**
 * SQL armado con uniones explicitas: evita perder espacios antes de WHERE/FROM como ocurrio con los
 * text blocks de Java (la unica causa conocida de rotura aqui es un espacio faltante).
 */
const SQL_PERMITIR = [
    'INSERT INTO acc_limite_tasa (clave, ventana_inicio, conteo)',
    'VALUES ($1, now(), 1)',
    'ON CONFLICT (clave) DO UPDATE SET',
    'ventana_inicio = CASE',
    'WHEN acc_limite_tasa.ventana_inicio <= now() - make_interval(secs => $2)',
    'THEN now() ELSE acc_limite_tasa.ventana_inicio END,',
    'conteo = CASE',
    'WHEN acc_limite_tasa.ventana_inicio <= now() - make_interval(secs => $2)',
    'THEN 1 ELSE acc_limite_tasa.conteo + 1 END',
    'RETURNING conteo',
].join(' ');
export class LimitadorTasa {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    /**
     * Registra un intento y devuelve true si queda dentro del maximo de la ventana.
     * La clave del contador se deriva de accion y valor; el valor se normaliza a minusculas.
     * La ventana se trunca a segundos enteros, como Duration.toSeconds() de Java.
     */
    permitir(accion, valor, maximo, ventanaMs) {
        const clave = `${accion}:${sha256Hex(valor.toLowerCase())}`;
        const segundos = Math.trunc(ventanaMs / 1000);
        return withTransaction(this.pool, async (tx) => {
            const resultado = (await tx.query(SQL_PERMITIR, [clave, segundos]));
            const fila = resultado.rows[0];
            if (fila === undefined) {
                throw new Error('acc_limite_tasa no devolvio conteo');
            }
            return fila.conteo <= maximo;
        });
    }
}
//# sourceMappingURL=limitador-tasa.js.map