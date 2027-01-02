import type { APIResponse } from '@playwright/test';
import { expect, test, type ApiClient, type ReqShockOptions } from '../../src/index.js';
import { interceptCreation } from './context-boundary.js';

test.use({ reqshockBearerToken: process.env.TEST_MARKER } satisfies ReqShockOptions);

const retained: APIResponse[] = [];
const tlsSettings: (boolean | undefined)[] = [];
interceptCreation(create => async options => {
  tlsSettings.push(options?.ignoreHTTPSErrors);
  return create(options);
});

async function exercise(api: ApiClient, anonymous: ApiClient) {
  const session = await api.get('/session');
  expect(await session.json()).toEqual({ authorization: true, cookie: false });
  const fresh = await anonymous.get('/session');
  expect(await fresh.json()).toEqual({ authorization: false, cookie: false });
  const authenticated = await api.get('/protected');
  const denied = await anonymous.get('/protected');
  expect(authenticated.status).toBe(200);
  expect(denied.status).toBe(401);
  expect((await api.get('/redirect')).status).toBe(302);
  retained.push(authenticated.response, denied.response);
}

test('completed attempt', async ({ api, anonymousApi }) => {
  await exercise(api, anonymousApi);
});

test.fail('failed attempt', async ({ api, anonymousApi }) => {
  await exercise(api, anonymousApi);
  throw new Error('deliberate test failure');
});

test.afterAll(async () => {
  expect(tlsSettings).toEqual([false, false, false, false]);
  expect(retained).toHaveLength(4);
  for (const response of retained) await expect(response.body()).rejects.toThrow();
});
