/**
 * Errores de dominio de acceso (port de AccesoException.java y ErroresAcceso.java).
 * Extiende AppError de la plataforma: errorToResponse produce { codigo, mensaje } y Retry-After,
 * el mismo cuerpo que ErroresAcceso de Java. Mensajes uniformes: no revelan existencia de cuentas.
 */
import { AppError } from '../../platform/http/errors.js';

export class AccesoError extends AppError {
  private constructor(statusCode: number, codigo: string, mensaje: string, retryAfterSeconds?: number) {
    super(statusCode, codigo, mensaje, retryAfterSeconds === undefined ? {} : { retryAfterSeconds });
    this.name = 'AccesoError';
  }

  static credencialesInvalidas(): AccesoError {
    return new AccesoError(401, 'CREDENCIALES_INVALIDAS', 'Usuario o clave incorrectos.');
  }

  static limiteAlcanzado(reintentarSegundos: number): AccesoError {
    return new AccesoError(429, 'DEMASIADOS_INTENTOS',
      'Demasiados intentos. Espere antes de volver a intentar.', reintentarSegundos);
  }

  static tokenInvalido(): AccesoError {
    return new AccesoError(400, 'TOKEN_INVALIDO', 'El enlace no es valido o ya no esta disponible.');
  }

  static claveNoValida(motivo: string): AccesoError {
    return new AccesoError(400, 'CLAVE_NO_VALIDA', motivo);
  }

  static noEncontrado(): AccesoError {
    return new AccesoError(404, 'NO_ENCONTRADO', 'Recurso no encontrado.');
  }
}
