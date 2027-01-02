import { test } from '../../src/index.js';
import { interceptCreation } from './context-boundary.js';

// Any call before validation must fail with a different error than the expected guard.
interceptCreation(() => async () => {
  throw new Error('Context creation attempted');
});

test.fail('environment alone is not a trusted origin', async ({ api }) => {
  await api.get('/json');
});

test.describe('reset origin', () => {
  test.use({ baseURL: undefined });
  test.fail('reset must not recover an ambient origin', async ({ anonymousApi }) => {
    await anonymousApi.get('/json');
  });
});

test.describe('cached runner fallback', () => {
  test.use({ baseURL: undefined });
  test.beforeEach(async ({ baseURL }) => {
    if (baseURL === process.env.PLAYWRIGHT_TEST_BASE_URL) delete process.env.PLAYWRIGHT_TEST_BASE_URL;
  });
  test.afterEach(() => { process.env.PLAYWRIGHT_TEST_BASE_URL = `${process.env.LOCAL_ORIGIN}/`; });
  test.fail('rejects the original ambient value after a hook changes the environment', async ({ api }) => {
    await api.get('/json');
  });
});

test.describe('invalid origin', () => {
  test.use({ baseURL: `${process.env.LOCAL_ORIGIN}/${process.env.TEST_MARKER}` });
  test.fail('path prefix', async ({ api }) => {
    await api.get('/json');
  });
});

for (const [index, token] of ['', '  ', `${process.env.TEST_MARKER}\r\nX-Test: marker`].entries()) {
  test.describe(`unusable header ${index}`, () => {
    test.use({ baseURL: process.env.LOCAL_ORIGIN, reqshockBearerToken: token });
    test.fail('invalid configuration', async ({ api }) => {
      await api.get('/json');
    });
  });
}

const marker = process.env.TEST_MARKER ?? 'synthetic';
const origin = process.env.LOCAL_ORIGIN ?? '';
const conflicts = [
  { storageState: { cookies: [{ name: 'session', value: marker, domain: '127.0.0.1',
    path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' as const }], origins: [] } },
  { extraHTTPHeaders: { Authorization: marker } },
  { httpCredentials: { username: 'local', password: marker } },
  { clientCertificates: [{ origin, cert: Buffer.from(marker), key: Buffer.from(marker) }] },
  { proxy: { server: origin } },
  { ignoreHTTPSErrors: true },
];

for (const conflict of conflicts) {
  const name = Object.keys(conflict)[0];
  test.describe(`effective ${name}`, () => {
    test.use({ baseURL: origin, ...conflict });
    test.fail('blocks API creation', async ({ api }) => {
      await api.get('/json');
    });
  });
  test.describe(`nested ${name}`, () => {
    test.use({ baseURL: origin, contextOptions: conflict, ignoreHTTPSErrors: false });
    test.fail('blocks anonymous creation', async ({ anonymousApi }) => {
      await anonymousApi.get('/json');
    });
  });
}

test.describe('conflicting origins', () => {
  test.use({ baseURL: origin, contextOptions: { baseURL: 'http://127.0.0.1:1' } });
  test.fail('rejects a different nested origin', async ({ api }) => {
    await api.get('/json');
  });
});
