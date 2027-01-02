import { once } from 'node:events';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';

/** Start a test-only loopback origin on a free port. Use `await using` to close it. */
export async function startTestApi(
  redirectLocation = '/json',
  access: { allowed: string; limited?: string } = { allowed: 'test-only' },
) {
  const pair = Promise.withResolvers<void>();
  const waiting = new Set<string>();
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
    const slot = url?.searchParams.get('slot');
    if (url?.pathname === '/session') {
      const value = slot === 'a' || slot === 'b' ? slot : 'local';
      response.setHeader('set-cookie', `session=${value}; Path=/; HttpOnly`);
      return json(200, {
        authorization: request.headers.authorization !== undefined,
        cookie: request.headers.cookie !== undefined,
      });
    }
    if (url?.pathname === '/pair' && (slot === 'a' || slot === 'b')) {
      waiting.add(slot);
      if (waiting.size === 2) pair.resolve();
      void pair.promise.then(() => json(200, { ok: true }));
      return;
    }
    if (url?.pathname === '/session/check') {
      return json(200, { matches: request.headers.cookie === `session=${slot}` });
    }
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
      if (access.limited && request.headers.authorization === `Bearer ${access.limited}`) {
        return json(403, { error: 'forbidden' });
      }
      return request.headers.authorization === `Bearer ${access.allowed}`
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
