import { ErrorCompat } from '../v1/tipos.js';
import { toProblemDetail } from '../../../../platform/http/errors.js';
/**
 * Reusa un handler de lectura v1 para la misma operacion v2. El Java de guarani_v2 comparte controlador
 * con v1 en estas rutas (ControladorGuaraniPersonas, ControladorCursosGuarani, etc.), asi que la logica y
 * los datos sinteticos son los mismos. La forma v2 no se valido campo a campo: el handler declara `parcial`.
 */
export function desdeV1(h) {
    return async (ctx, req, op) => {
        try {
            const r = await h({
                tenantId: ctx.tenantId,
                params: req.params,
                query: req.query,
                cuerpo: req.body,
                ifMatch: undefined,
                transaccion: (fn) => fn(ctx.tx),
            });
            if (r.status !== 200) {
                return { status: 500, body: toProblemDetail(500, 'ERROR_INTERNO', `${op.metodo} ${op.ruta}: estado v1 no previsto`) };
            }
            return { status: 200, body: r.cuerpo ?? null };
        }
        catch (error) {
            if (error instanceof ErrorCompat && (error.status === 400 || error.status === 404)) {
                return { status: error.status, body: toProblemDetail(error.status, error.codigo, error.message) };
            }
            throw error;
        }
    };
}
//# sourceMappingURL=adaptadorV1.js.map