/**
 * Hash de claves (port de ClaveHasher.java).
 *
 * Decision de compatibilidad: el baseline Java usa BCrypt de costo fijo 12 (Spring BCryptPasswordEncoder).
 * node:crypto no trae bcrypt ni argon2, asi que se usa `bcryptjs` (JS puro, sin binarios nativos, pedido en
 * docs/swarm/deps-requests.md). Se mantiene bcrypt y no scrypt porque las filas de usuario ya guardadas
 * en PostgreSQL por Java deben seguir verificando: un hash nuevo de Node tambien debe verificar en Java.
 *
 * BCrypt solo considera 72 bytes: las claves mas largas nunca coinciden. Para usuarios inexistentes se
 * compara contra un hash ficticio, de modo que ambos caminos ejecutan el mismo trabajo bcrypt (I-02).
 */
import { randomUUID } from 'node:crypto';
import { compare, hash } from 'bcryptjs';

export const COSTO_BCRYPT = 12;
export const MAX_BYTES_BCRYPT = 72;

export class ClaveHasher {
  private hashFicticio: Promise<string> | undefined;

  hashear(clave: string): Promise<string> {
    return hash(clave, COSTO_BCRYPT);
  }

  async coincide(clave: string, hashGuardado: string): Promise<boolean> {
    if (Buffer.byteLength(clave, 'utf8') > MAX_BYTES_BCRYPT) {
      return false;
    }
    return compare(clave, hashGuardado);
  }

  /** Verificacion contra hash ficticio: siempre falla, pero consume el mismo tiempo que una real. */
  async coincideFicticio(clave: string): Promise<boolean> {
    this.hashFicticio ??= hash(randomUUID(), COSTO_BCRYPT);
    return this.coincide(clave, await this.hashFicticio);
  }
}
