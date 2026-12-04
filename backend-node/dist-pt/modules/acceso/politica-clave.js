/**
 * Politica de clave (ASVS 2.1.1 y 2.1.7). Port de PoliticaClave.java: minimo 12 caracteres (puntos de codigo),
 * maximo 72 bytes UTF-8, sin claves comunes locales, sin el nombre de usuario dentro de la clave.
 */
import { AccesoError } from './errores-acceso.js';
import { MAX_BYTES_BCRYPT } from './clave-hasher.js';
export const MIN_CARACTERES = 12;
const COMUNES = new Set([
    '123456789012',
    'password1234',
    'contrasena1234',
    'contraseña1234',
    'claveclave1234',
    'qwertyuiop12',
    'administrador12',
    'bienvenido1234',
]);
export function validarClave(usuario, clave) {
    if (clave === null || clave === undefined || Array.from(clave).length < MIN_CARACTERES) {
        throw AccesoError.claveNoValida('La clave debe tener al menos 12 caracteres.');
    }
    if (Buffer.byteLength(clave, 'utf8') > MAX_BYTES_BCRYPT) {
        throw AccesoError.claveNoValida('La clave no puede superar 72 bytes en UTF-8.');
    }
    const minuscula = clave.toLowerCase();
    if (COMUNES.has(minuscula)) {
        throw AccesoError.claveNoValida('La clave es demasiado comun.');
    }
    if (usuario !== null && usuario !== undefined && usuario.trim() !== ''
        && minuscula.includes(usuario.toLowerCase())) {
        throw AccesoError.claveNoValida('La clave no puede contener el nombre de usuario.');
    }
}
//# sourceMappingURL=politica-clave.js.map