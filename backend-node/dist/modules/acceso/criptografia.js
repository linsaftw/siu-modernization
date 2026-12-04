/**
 * Utilidades de token y digest (port de Criptografia.java).
 * Tokens de 256 bits con node:crypto; SHA-256 sobre tokens aleatorios no requiere sal.
 */
import { createHash, randomBytes } from 'node:crypto';
/** Token de recuperacion: 32 bytes aleatorios en base64url sin relleno (43 caracteres). */
export function generarToken() {
    return randomBytes(32).toString('base64url');
}
export function sha256Hex(valor) {
    return createHash('sha256').update(valor, 'utf8').digest('hex');
}
//# sourceMappingURL=criptografia.js.map