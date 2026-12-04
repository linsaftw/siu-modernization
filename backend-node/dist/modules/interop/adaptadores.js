import { interopError } from './errores.js';
export function consultaOrigen(entrada) {
    if (!/^[0-9]{4,8}$/.test(entrada.institucion)) {
        throw interopError(400, 'entrada_invalida', 'institucion debe tener entre 4 y 8 digitos');
    }
    if (entrada.periodo < 2000 || entrada.periodo > 2100) {
        throw interopError(400, 'entrada_invalida', 'periodo fuera de rango 2000..2100');
    }
    if (entrada.cantidad < 1 || entrada.cantidad > 5000) {
        throw interopError(400, 'entrada_invalida', 'cantidad fuera de rango 1..5000');
    }
    return { institucion: entrada.institucion, periodo: entrada.periodo, cantidad: entrada.cantidad, semilla: entrada.semilla };
}
//# sourceMappingURL=adaptadores.js.map