import { createServer } from 'node:http';
export async function servidorFalso(manejador) {
    const registros = [];
    let activos = 0;
    let maxActivos = 0;
    const server = createServer((req, res) => {
        let raw = '';
        req.setEncoding('utf8');
        req.on('data', (c) => {
            raw += c;
        });
        req.on('end', () => {
            activos += 1;
            maxActivos = Math.max(maxActivos, activos);
            res.on('close', () => {
                activos -= 1;
            });
            const cuerpo = raw === '' ? undefined : JSON.parse(raw);
            registros.push({ url: req.url ?? '', headers: req.headers, cuerpo });
            void Promise.resolve(manejador(req, res, registros.length, cuerpo)).catch(() => res.destroy());
        });
    });
    await new Promise((resolver) => server.listen(0, '127.0.0.1', () => resolver()));
    const puerto = server.address().port;
    return {
        url: `http://127.0.0.1:${puerto}`,
        registros,
        maxActivos: () => maxActivos,
        cerrar: () => new Promise((resolver) => {
            server.closeAllConnections();
            server.close(() => resolver());
        }),
    };
}
export function responderJson(res, status, cuerpo, cabeceras = {}) {
    res.writeHead(status, { 'content-type': 'application/json', ...cabeceras });
    res.end(JSON.stringify(cuerpo));
}
export function respuestaCompletion(texto) {
    return { id: 'ark-test', object: 'chat.completion', model: 'flash', choices: [{ index: 0, message: { role: 'assistant', content: texto }, finish_reason: 'stop' }] };
}
export function responderSse(res, deltas, conDone = true) {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform' });
    for (const d of deltas)
        res.write(`data: ${JSON.stringify({ object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: d }, finish_reason: null }] })}\n\n`);
    if (conDone)
        res.write('data: [DONE]\n\n');
    res.end();
}
//# sourceMappingURL=servidorFalso.js.map