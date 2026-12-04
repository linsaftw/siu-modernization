import AjvModulo, {} from 'ajv';
// ajv es CommonJS: con NodeNext la clase vive en .default.
const Ajv = AjvModulo.default;
/**
 * Error de configuracion. El mensaje lista rutas de variables y motivo de Ajv,
 * nunca los valores recibidos (DATABASE_URL puede contener credenciales).
 */
export class ConfigError extends Error {
    issues;
    constructor(issues) {
        super(`Configuracion invalida: ${issues.join('; ')}`);
        this.name = 'ConfigError';
        this.issues = issues;
    }
}
const envSchema = {
    type: 'object',
    properties: {
        NODE_ENV: { type: 'string', enum: ['development', 'test', 'production'], default: 'development' },
        HOST: { type: 'string', minLength: 1, default: '0.0.0.0' },
        PORT: { type: 'integer', minimum: 1, maximum: 65535, default: 8080 },
        LOG_LEVEL: {
            type: 'string',
            enum: ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'],
            default: 'info',
        },
        BODY_LIMIT_BYTES: { type: 'integer', minimum: 1024, maximum: 10_485_760, default: 1_048_576 },
        SHUTDOWN_TIMEOUT_MS: { type: 'integer', minimum: 1000, maximum: 120_000, default: 10_000 },
        DATABASE_URL: { type: 'string', pattern: '^postgres(ql)?://[^\\s]+$' },
        DB_POOL_MAX: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
        DB_IDLE_TIMEOUT_MS: { type: 'integer', minimum: 0, default: 30_000 },
        DB_CONNECTION_TIMEOUT_MS: { type: 'integer', minimum: 1, default: 5_000 },
        DB_STATEMENT_TIMEOUT_MS: { type: 'integer', minimum: 0, default: 15_000 },
    },
    required: ['DATABASE_URL'],
    additionalProperties: true,
};
const ajv = new Ajv({ allErrors: true, coerceTypes: true, useDefaults: true, strict: true });
const validateEnv = ajv.compile(envSchema);
const KNOWN_KEYS = Object.keys((envSchema.properties ?? {}));
/**
 * Carga y valida la configuracion desde variables de entorno.
 * Variables vacias se tratan como ausentes (se aplica el default).
 */
export function loadConfig(source = process.env) {
    const raw = {};
    for (const key of KNOWN_KEYS) {
        const value = source[key];
        if (value !== undefined && value !== '') {
            raw[key] = value;
        }
    }
    if (!validateEnv(raw)) {
        const issues = (validateEnv.errors ?? []).map((e) => {
            const path = e.instancePath === '' ? '(raiz)' : e.instancePath.replace(/^\//, '');
            return `${path}: ${e.message ?? 'invalido'}`;
        });
        throw new ConfigError(issues);
    }
    return {
        nodeEnv: raw['NODE_ENV'],
        host: raw['HOST'],
        port: raw['PORT'],
        logLevel: raw['LOG_LEVEL'],
        bodyLimitBytes: raw['BODY_LIMIT_BYTES'],
        shutdownTimeoutMs: raw['SHUTDOWN_TIMEOUT_MS'],
        database: {
            url: raw['DATABASE_URL'],
            poolMax: raw['DB_POOL_MAX'],
            idleTimeoutMs: raw['DB_IDLE_TIMEOUT_MS'],
            connectionTimeoutMs: raw['DB_CONNECTION_TIMEOUT_MS'],
            statementTimeoutMs: raw['DB_STATEMENT_TIMEOUT_MS'],
        },
    };
}
//# sourceMappingURL=index.js.map