/**
 * GET /alumnos/{alumno}/certificados/{certificado} (v1 y v2). Port de ControladorGuaraniCertificados.
 *
 * SINTETICO: la regla de cumplimiento NO es la real de Guarani. El spec solo define la forma
 * (AlumnoCertificado.cumple_condiciones, booleano). Regla inventada igual que el oraculo Java:
 * certificado par = cumple. Ids no numericos, con ceros a la izquierda o <= 0 responden 404.
 */
import { noEncontrado, OK } from './v1/tipos.js';
/** Mismo patron que ControladorGuaraniCertificados.ID_SINTETICO: entero positivo sin ceros iniciales. */
export const ID_CERTIFICADO_SINTETICO = /^[1-9][0-9]{0,17}$/;
export const certificadoAlumno = async (ctx) => {
    const alumno = ctx.params['alumno'] ?? '';
    const certificado = ctx.params['certificado'] ?? '';
    if (!ID_CERTIFICADO_SINTETICO.test(alumno) || !ID_CERTIFICADO_SINTETICO.test(certificado)) {
        throw noEncontrado('Certificado');
    }
    // SINTETICO: regla inventada. BigInt evita perdida de precision en ids largos.
    const cumple = BigInt(certificado) % BigInt(2) === BigInt(0);
    return OK({ cumple_condiciones: cumple });
};
//# sourceMappingURL=certificados.js.map