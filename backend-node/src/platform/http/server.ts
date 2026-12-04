import Fastify, { type FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/index.js';
import { buildLoggerOptions, pathOnly } from '../observability/logger.js';
import { errorToResponse, type ErrorBody } from './errors.js';

export const HEALTH_PATH = '/api/demo/v1/health';

export interface BuildServerOptions {
  readonly config: AppConfig;
  /** Tests pueden pasar false para silenciar el logger. */
  readonly logging?: boolean;
}

export interface HealthBody {
  readonly estado: 'ok';
  readonly servicio: 'siu-backend-node';
}

export function buildServer(options: BuildServerOptions): FastifyInstance {
  const { config } = options;
  const app = Fastify({
    logger: options.logging === false ? false : buildLoggerOptions(config.logLevel),
    // El acceso se registra en onResponse con ruta plantilla, sin query ni cuerpo.
    disableRequestLogging: true,
    bodyLimit: config.bodyLimitBytes,
    return503OnClosing: true,
    trustProxy: false,
  });

  app.addHook('onResponse', async (request, reply) => {
    request.log.info(
      {
        method: request.method,
        route: request.routeOptions.url ?? pathOnly(request.url),
        statusCode: reply.statusCode,
      },
      'request completed',
    );
  });

  app.setErrorHandler((error: unknown, request, reply) => {
    const response = errorToResponse(error);
    if (response.statusCode >= 500) {
      // Solo nombre y codigo: los mensajes de error pueden incluir datos de entrada.
      const name = error instanceof Error ? error.name : 'unknown';
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : undefined;
      request.log.error({ errorName: name, errorCode: code }, 'unhandled error');
    }
    for (const [name, value] of Object.entries(response.headers)) {
      void reply.header(name, value);
    }
    void reply.code(response.statusCode).type('application/json; charset=utf-8');
    return reply.send(response.body);
  });

  app.setNotFoundHandler((_request, reply) => {
    const body: ErrorBody = { codigo: 'NO_ENCONTRADO', mensaje: 'Ruta no encontrada' };
    return reply.code(404).send(body);
  });

  app.get(HEALTH_PATH, async (): Promise<HealthBody> => ({
    estado: 'ok',
    servicio: 'siu-backend-node',
  }));

  return app;
}
