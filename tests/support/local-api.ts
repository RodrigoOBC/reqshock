import { once } from 'node:events';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';

/** Start a test-only loopback origin on a free port. Use `await using` to close it. */
export async function startTestApi(redirectLocation = '/json') {
  const slowResponseGate = Promise.withResolvers<void>();
  const slowStarted = Promise.withResolvers<void>();
  let hits = 0;
  const server = createServer((request, response) => {
    hits++;
    function json(status: number, data: unknown) {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(data));
    }

    const url = URL.parse(request.url ?? '/', 'http://127.0.0.1');
    if (url?.pathname === '/echo') {
      void text(request).then((body) => {
        json(200, {
          method: request.method,
          query: [...url.searchParams],
          headers: {
            'content-type': request.headers['content-type'],
            'x-test-id': request.headers['x-test-id'],
          },
          body,
        });
      }, (error: Error) => response.destroy(error));
      return;
    }
    if (url?.pathname === '/json') return json(200, { ok: true });
    if (url?.pathname === '/error') return json(500, { error: 'server_error' });
    if (url?.pathname === '/reset') {
      request.socket.destroy();
      return;
    }
    if (url?.pathname === '/slow') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.flushHeaders();
      slowStarted.resolve();
      void slowResponseGate.promise.then(() => response.end(JSON.stringify({ ok: true })));
      return;
    }
    if (url?.pathname === '/text') {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('not JSON');
      return;
    }
    if (url?.pathname === '/redirect') {
      response.writeHead(302, { location: redirectLocation });
      response.end();
      return;
    }
    if (url?.pathname === '/protected') {
      return request.headers.authorization === 'Bearer test-only'
        ? json(200, { ok: true })
        : json(401, { error: 'unauthorized' });
    }
    json(404, { error: 'not_found' });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Expected a TCP listener');
  }
  return {
    baseURL: `http://127.0.0.1:${address.port}`,
    get hits() { return hits; },
    slowStarted: slowStarted.promise,
    releaseSlow: slowResponseGate.resolve,
    [Symbol.asyncDispose]() {
      // Stop accepting connections before aborting requests still waiting on /slow.
      const closed = server[Symbol.asyncDispose]();
      server.closeAllConnections();
      return closed;
    },
  };
}
