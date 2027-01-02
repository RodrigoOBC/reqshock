import { strictEqual } from 'node:assert';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect as nativeExpect, request } from '@playwright/test';
import { ApiClient, type ApiResult, expect } from 'reqshock';

strictEqual(expect, nativeExpect);
expect({ status: 200 }).toEqual({ status: 200 });

await using server = createServer((_req, res) => {
  res.end('{"ok":true}');
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
const baseURL = `http://127.0.0.1:${address.port}`;

const context = await request.newContext();
try {
  const client = new ApiClient(context, { baseURL });
  const result: ApiResult = await client.get('/json', { routeTemplate: '/json' });
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ ok: true });
  strictEqual(result.response.status(), 200);
} finally {
  await context.dispose();
}

// Compile-only negative controls for the published declarations.
function _typeChecks(client: ApiClient, result: ApiResult) {
  const options = { json: {}, timeout: 100 };
  // @ts-expect-error A GET body must be rejected even through an options variable.
  client.get('/json', options);
  // @ts-expect-error Result metadata cannot be reassigned.
  result.status = 201;
  // @ts-expect-error JSON shape is not guaranteed.
  const _unchecked: Promise<{ ok: boolean }> = result.json();
}
