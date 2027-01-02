import { type APIRequestContext, expect, test } from '@playwright/test';
import { inspect } from 'node:util';
import { ApiClient } from '../../src/index.js';
import { startTestApi } from '../support/local-api.js';

test('GET exposes immutable metadata, JSON and the native response', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  const result = await client.get('/json', { routeTemplate: '/json' });
  expect(result.method).toBe('GET');
  expect(result.routeTemplate).toBe('/json');
  expect(result.status).toBe(200);
  expect(Object.isFrozen(result)).toBe(true);
  expect(await result.json()).toEqual({ ok: true });
  expect(await result.response.text()).toBe('{"ok":true}');
});

test('requires an explicit origin-only base without leaking rejected values', async ({ request }) => {
  for (const baseURL of [
    '', 'invalid-secret', 'ftp://localhost', 'http:localhost', 'https://user:secret@localhost',
    'http://localhost/path', 'http://localhost/..', 'http://localhost?', 'http://localhost/#',
    'http://localhost\\', 'http://local\thost', 'http://localhost:99999',
  ]) {
    expect(() => new ApiClient(request, { baseURL })).toThrow(/^Invalid API baseURL$/);
  }
  // @ts-expect-error JavaScript callers must provide the origin too.
  expect(() => new ApiClient(request)).toThrow(/^Invalid API baseURL$/);
  expect(() => new ApiClient(request, { baseURL: 'HTTPS://[::1]:443/' })).not.toThrow();
});

test('only the trusted origin receives a valid path; ambiguous targets send nothing', async ({ playwright }) => {
  await using trusted = await startTestApi();
  await using other = await startTestApi();
  const borrowed = await playwright.request.newContext({ baseURL: other.baseURL });
  try {
    const client = new ApiClient(borrowed, { baseURL: `${trusted.baseURL}/` });
    const result = await client.get('/v1/../json');
    expect(result.response.url()).toBe(`${trusted.baseURL}/json`);
    expect(trusted.hits).toBe(1);
    expect(other.hits).toBe(0);

    for (const path of [
      `${other.baseURL}/secret`, trusted.baseURL, other.baseURL.slice(5), '', 'relative',
      '/a\\b', '/a\nb', '/path?secret', '/path#secret', '/%2Fother', '/%5cother',
      '/%0a', '/%xx', '/a/..//other',
      '/%xx/../json', '/%5C/../json', '/%0A/../json', '/a/../%2fother',
    ]) {
      await expect(client.get(path)).rejects.toThrow(/^Invalid API path$/);
    }
    expect(trusted.hits).toBe(1);
    expect(other.hits).toBe(0);
    await result.response.dispose();
    expect((await borrowed.get('/json')).status()).toBe(200);
    expect(other.hits).toBe(1);
  } finally {
    await borrowed.dispose();
  }
});

test('accepts custom headers but blocks routing and credential overrides before dispatch', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  const result = await client.get('/echo', { headers: { 'X-Test-Id': 'control' } });
  expect(await result.json()).toMatchObject({ method: 'GET', headers: { 'x-test-id': 'control' } });
  for (const name of ['HoSt', 'AUTHORIZATION', 'proxy-Authorization', 'cOoKiE', 'Host ', ' Host']) {
    await expect(client.get('/echo', { headers: { [name]: 'synthetic-marker' } }))
      .rejects.toThrow(/^Invalid API header$/);
  }
  await expect(client.get('/echo', { headers: { 'X-Test-Id': 'a\r\nCookie: b' } }))
    .rejects.toThrow(/^Invalid API header$/);
  expect(api.hits).toBe(1);
});

test('encodes query values and preserves repeated keys separately from the path', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  const repeated = await client.get('/echo', {
    params: new URLSearchParams([['q', 'x+y & ü'], ['q', 'a#b']]),
  });
  expect(await repeated.json()).toMatchObject({ query: [['q', 'x+y & ü'], ['q', 'a#b']] });
  const scalars = await client.get('/echo', { params: { page: 0, active: false } });
  expect(await scalars.json()).toMatchObject({ query: [['page', '0'], ['active', 'false']] });
  expect(scalars.routeTemplate).toBeUndefined();
});

test('rejects raw query strings and non-scalar query parameters before sending', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  for (const params of ['q=synthetic-marker', { q: ['a', 'b'] }, null]) {
    // @ts-expect-error Exercise callers without static type checking.
    await expect(client.get('/echo', { params })).rejects.toThrow(/^Invalid API parameters$/);
  }
  expect(api.hits).toBe(0);
});

for (const method of ['post', 'put', 'patch', 'delete'] as const) {
  test(`${method} sends JSON and returns the actual method`, async ({ request }) => {
    await using api = await startTestApi();
    const client = new ApiClient(request, { baseURL: api.baseURL });
    const result = await client[method]('/echo', {
      json: { name: 'café', flags: [false, null] },
      params: { version: 1 },
      headers: { 'x-test-id': 'json' },
    });
    expect(result.method).toBe(method.toUpperCase());
    expect(await result.json()).toEqual({
      method: method.toUpperCase(),
      body: '{"name":"café","flags":[false,null]}',
      headers: { 'content-type': 'application/json', 'x-test-id': 'json' },
      query: [['version', '1']],
    });
  });
}

test('keeps JSON strings distinct from serialized data and rejects unsafe inputs', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  const result = await client.post('/echo', {
    json: 'true',
    headers: { 'Content-Type': 'application/problem+json' },
  });
  expect(await result.json()).toMatchObject({
    body: '"true"', headers: { 'content-type': 'application/problem+json' },
  });
  expect(await (await client.delete('/echo', { json: null })).json()).toMatchObject({ body: 'null' });
  // @ts-expect-error GET must reject bodies for JavaScript callers too.
  await expect(client.get('/echo', { json: false })).rejects.toThrow(/^Invalid API options$/);
  for (const key of ['maxRetries', 'maxRedirects', 'failOnStatusCode', 'ignoreHTTPSErrors', 'data']) {
    await expect(client.post('/echo', { [key]: 1 })).rejects.toThrow(/^Invalid API options$/);
  }
  const circular: Record<string, never> = {};
  Object.assign(circular, { 'synthetic-marker': circular });
  await expect(client.post('/echo', { json: circular })).rejects.toThrow(/^Invalid JSON body$/);
  expect(api.hits).toBe(2);
});

test('returns redirects and HTTP errors without forwarding or asserting success', async ({ playwright }) => {
  await using other = await startTestApi();
  const location = `${other.baseURL}/echo`;
  await using api = await startTestApi(location);
  const context = await playwright.request.newContext({ failOnStatusCode: true });
  try {
    const client = new ApiClient(context, { baseURL: api.baseURL });
    const redirect = await client.get('/redirect', { headers: { 'x-test-id': 'synthetic-marker' } });
    expect(other.hits).toBe(0);
    expect(redirect.status).toBe(302);
    expect(redirect.response.headers().location).toBe(location);
    const unauthorized = await client.get('/protected');
    expect(unauthorized.status).toBe(401);
    expect(await unauthorized.json()).toEqual({ error: 'unauthorized' });
    const failed = await client.post('/error');
    expect(failed.status).toBe(500);
    expect(await failed.response.json()).toEqual({ error: 'server_error' });
    expect(api.hits).toBe(3);
  } finally {
    await context.dispose();
  }
});

test.describe('transport policy', () => {
  test.use({ actionTimeout: 5_000 });

  test('passes explicit budgets and zero retries to the public fetch method', async ({ request }) => {
    await using api = await startTestApi();
    const calls: Parameters<APIRequestContext['fetch']>[1][] = [];
    const fetch: APIRequestContext['fetch'] = (url, options) => {
      calls.push(options);
      return request.fetch(url, options);
    };
    const observed = new Proxy(request, {
      get(target, key) { return key === 'fetch' ? fetch : Reflect.get(target, key); },
    });
    const client = new ApiClient(observed, { baseURL: api.baseURL });
    await client.get('/json');
    await client.post('/echo', { timeout: 12_345 });
    expect(calls).toMatchObject([
      { timeout: 30_000, maxRetries: 0 },
      { timeout: 12_345, maxRetries: 0 },
    ]);
    for (const timeout of [0, -1, NaN, Infinity, -Infinity]) {
      await expect(client.get('/json', { timeout })).rejects.toThrow(/^Invalid API timeout$/);
    }
    expect(calls).toHaveLength(2);
    expect(api.hits).toBe(2);
  });
});

async function expectSafeFailure(call: Promise<unknown>, message: string) {
  const error: unknown = await call.catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(Error);
  if (!(error instanceof Error)) throw new Error('Expected an error');
  expect(inspect(error, { showHidden: true }).includes('synthetic-marker')).toBe(false);
  expect(error.cause).toBeUndefined();
  expect(error.message).toBe(message);
}

test('sanitizes connection resets without retrying', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  await expectSafeFailure(client.post('/reset', {
    params: { key: 'synthetic-marker-query' },
    headers: { 'x-test-id': 'synthetic-marker-header' },
    json: { token: 'synthetic-marker-body' },
  }), 'API transport failed');
  expect(api.hits).toBe(1);
  expect((await request.get(`${api.baseURL}/json`)).status()).toBe(200);
});

test('times out a held response and leaves the context usable', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  await expectSafeFailure(client.get('/slow', {
    timeout: 1_000, params: { token: 'synthetic-marker' },
  }), 'API transport failed');
  expect(api.hits).toBe(1);
  expect((await client.get('/json')).status).toBe(200);
});

test('sanitizes JSON read failures but leaves native body access to the caller', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  const result = await client.get('/text');
  await expectSafeFailure(result.json(), 'API JSON read failed');
  expect(await result.response.text()).toBe('not JSON');
  const good = await client.get('/json');
  await good.response.dispose();
  await expectSafeFailure(good.json(), 'API JSON read failed');
  expect(await result.response.text()).toBe('not JSON');
});

test('duration includes the time waiting for the final response body', async ({ request }) => {
  await using api = await startTestApi();
  const client = new ApiClient(request, { baseURL: api.baseURL });
  const pending = client.get('/slow');
  await api.slowStarted;
  const start = process.hrtime.bigint();
  // Use an independent round trip as a barrier, not a sleep or latency budget.
  await request.get(`${api.baseURL}/json`);
  const heldMs = Number(process.hrtime.bigint() - start) / 1e6;
  api.releaseSlow();
  const result = await pending;
  expect(Number.isFinite(result.durationMs)).toBe(true);
  expect(result.durationMs).toBeGreaterThanOrEqual(heldMs);
  expect(await result.json()).toEqual({ ok: true });
});
