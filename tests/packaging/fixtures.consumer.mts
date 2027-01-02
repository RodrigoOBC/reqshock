import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test as base, expect, type ReqShockOptions } from 'reqshock';

const credential = randomUUID();
const settings: ReqShockOptions = { reqshockBearerToken: credential };
const test = base.extend<{ protectedStatus: number }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires fixture dependency destructuring.
  baseURL: async ({}, use) => {
    await using server = createServer((req, res) => {
      res.statusCode = req.headers.authorization === `Bearer ${credential}` ? 200 : 401;
      res.end();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
    await use(`http://127.0.0.1:${address.port}`);
  },
  protectedStatus: async ({ api }, use) => use((await api.get('/protected')).status),
});

test.use(settings);
test('extends the packed fixtures', async ({ protectedStatus, anonymousApi }) => {
  expect(protectedStatus).toBe(200);
  expect((await anonymousApi.get('/protected')).status).toBe(401);
});
