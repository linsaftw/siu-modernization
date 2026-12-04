import { ConfigError, loadConfig } from './platform/config/index.js';
import { createPool } from './platform/db/pool.js';
import { buildServer } from './platform/http/server.js';
import { createShutdown } from './platform/http/shutdown.js';
import { credencialesDesdeEntorno } from './modules/compat/auth/basic.js';
async function main() {
    const config = loadConfig();
    const pool = createPool(config.database);
    const app = buildServer({
        config,
        pool,
        compat: {
            credenciales: credencialesDesdeEntorno(process.env),
            // Tenant de las operaciones de compat; mismo valor por defecto que el catalogo.
            tenantId: process.env['COMPAT_TENANT_ID'] ?? 'DEMO-UNIV',
        },
    });
    const shutdown = createShutdown({
        app,
        pool,
        timeoutMs: config.shutdownTimeoutMs,
        log: app.log,
    });
    process.once('SIGTERM', () => void shutdown('SIGTERM'));
    process.once('SIGINT', () => void shutdown('SIGINT'));
    await app.listen({ host: config.host, port: config.port });
}
main().catch((err) => {
    // Sin stack ni valores: la configuracion invalida solo expone rutas y motivos.
    const detail = err instanceof ConfigError ? err.issues : undefined;
    const entry = {
        level: 'fatal',
        msg: 'startup failed',
        errorName: err instanceof Error ? err.name : 'unknown',
        issues: detail,
    };
    process.stderr.write(`${JSON.stringify(entry)}\n`);
    process.exitCode = 1;
});
//# sourceMappingURL=main.js.map