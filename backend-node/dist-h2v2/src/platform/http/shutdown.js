/**
 * Cierre ordenado: deja de aceptar conexiones y espera requests en curso (app.close),
 * luego cierra el pool de Postgres. Si excede timeoutMs fuerza la salida con codigo 1.
 * Llamadas repetidas (SIGTERM seguido de SIGINT) comparten la misma promesa.
 */
export function createShutdown(deps) {
    const exit = deps.exit ?? ((code) => process.exit(code));
    let inFlight;
    return (signal) => {
        if (inFlight !== undefined) {
            return inFlight;
        }
        inFlight = (async () => {
            deps.log.info({ signal }, 'shutdown started');
            const timer = setTimeout(() => {
                deps.log.error({ timeoutMs: deps.timeoutMs }, 'shutdown timed out, forcing exit');
                exit(1);
            }, deps.timeoutMs);
            try {
                await deps.app.close();
                await deps.pool.end();
                clearTimeout(timer);
                deps.log.info('shutdown complete');
                exit(0);
            }
            catch (err) {
                clearTimeout(timer);
                deps.log.error({ errorName: err instanceof Error ? err.name : 'unknown' }, 'shutdown failed');
                exit(1);
            }
        })();
        return inFlight;
    };
}
//# sourceMappingURL=shutdown.js.map