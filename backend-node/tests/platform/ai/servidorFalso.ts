import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Servidor HTTP local falso para probar el cliente ARK. Solo loopback, datos sinteticos. */
export interface RegistroPeticion {
  readonly url: string;
  readonly headers: IncomingMessage['headers'];
  readonly cuerpo: Record<string, unknown> | undefined;
}

export type Manejador = (req: IncomingMessage, res: ServerResponse, n: number, cuerpo: Record<string, unknown> | undefined) => void | Promise<void>;

export interface ServidorFalso {
  readonly url: string;
  readonly registros: RegistroPeticion[];
  readonly maxActivos: () => number;
  cerrar(): Promise<void>;
}

export async function servidorFalso(manejador: Manejador): Promise<ServidorFalso> {
  const registros: RegistroPeticion[] = [];
  let activos = 0;
  let maxActivos = 0;
  const server = createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => {
      raw += c;
    });
    req.on('end', () => {
      activos += 1;
      maxActivos = Math.max(maxActivos, activos);
      res.on('close', () => {
        activos -= 1;
      });
      const cuerpo = raw === '' ? undefined : (JSON.parse(raw) as Record<string, unknown>);
      registros.push({ url: req.url ?? '', headers: req.headers, cuerpo });
      void Promise.resolve(manejador(req, res, registros.length, cuerpo)).catch(() => res.destroy());
    });
  });
  await new Promise<void>((resolver) => server.listen(0, '127.0.0.1', () => resolver()));
  const puerto = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${puerto}`,
    registros,
    maxActivos: () => maxActivos,
    cerrar: () =>
      new Promise<void>((resolver) => {
        server.closeAllConnections();
        server.close(() => resolver());
      }),
  };
}

export function responderJson(res: ServerResponse, status: number, cuerpo: unknown, cabeceras: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json', ...cabeceras });
  res.end(JSON.stringify(cuerpo));
}

export function respuestaCompletion(texto: string): unknown {
  return { id: 'ark-test', object: 'chat.completion', model: 'flash', choices: [{ index: 0, message: { role: 'assistant', content: texto }, finish_reason: 'stop' }] };
}

export function responderSse(res: ServerResponse, deltas: readonly string[], conDone = true): void {
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform' });
  for (const d of deltas) res.write(`data: ${JSON.stringify({ object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: d }, finish_reason: null }] })}\n\n`);
  if (conDone) res.write('data: [DONE]\n\n');
  res.end();
}
