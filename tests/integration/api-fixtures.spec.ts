import { randomUUID } from 'node:crypto';
import { expect, test as base } from '../../src/index.js';
import { startTestApi } from '../support/local-api.js';

const allowed = randomUUID();
const limited = randomUUID();
const test = base.extend<{ server: Awaited<ReturnType<typeof startTestApi>> }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires fixture dependency destructuring.
  server: async ({}, use) => {
    await using server = await startTestApi('/json', { allowed, limited });
    await use(server);
  },
  baseURL: async ({ server }, use) => use(server.baseURL),
});

test('public JSON works without a token through an extended fixture', async ({ api }) => {
  const result = await api.get('/json');
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ ok: true });
});

test.describe('explicit bearer', () => {
  test.use({ reqshockBearerToken: allowed });

  test('valid bearer reaches the protected route', async ({ api }) => {
    expect((await api.get('/protected')).status).toBe(200);
  });

  test('anonymous client starts clean and retains only its own response cookies', async ({
    api, anonymousApi,
  }) => {
    expect(await (await api.get('/session')).json()).toEqual({ authorization: true, cookie: false });
    expect(await (await anonymousApi.get('/session')).json()).toEqual({ authorization: false, cookie: false });
    expect((await anonymousApi.get('/protected')).status).toBe(401);
    expect(await (await anonymousApi.get('/session')).json()).toEqual({ authorization: false, cookie: true });
    expect(await (await api.get('/session')).json()).toEqual({ authorization: true, cookie: true });
  });
});

test('missing bearer sends no authorization and receives 401', async ({ api }) => {
  expect(await (await api.get('/session')).json()).toEqual({ authorization: false, cookie: false });
  expect((await api.get('/protected')).status).toBe(401);
});

for (const [scenario, value, status] of [
  ['invalid', randomUUID(), 401],
  ['insufficient permissions', limited, 403],
] as const) {
  test.describe(scenario, () => {
    test.use({ reqshockBearerToken: value });

    test(`explicit credential reaches the server and receives ${status}`, async ({ api }) => {
      expect(await (await api.get('/session')).json()).toEqual({ authorization: true, cookie: false });
      expect((await api.get('/protected')).status).toBe(status);
    });
  });
}
