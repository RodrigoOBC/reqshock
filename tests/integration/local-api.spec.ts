import { expect, test } from '@playwright/test';
import { startTestApi } from '../support/local-api.js';

test('serves JSON on loopback and stops accepting requests on disposal', async ({ request }) => {
  let url: string;
  {
    await using api = await startTestApi();
    expect(api.baseURL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    url = `${api.baseURL}/json`;
    const response = await request.get(url);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(await response.json()).toEqual({ ok: true });
  }
  await expect(request.get(url)).rejects.toThrow(/ECONNREFUSED/);
});

test('echoes method, repeated query, selected headers and the original UTF-8 body', async ({ request }) => {
  await using api = await startTestApi();
  const body = '{ "label": "café" }';
  const response = await request.patch(`${api.baseURL}/echo?tag=a%2Bb&tag=b+c`, {
    headers: {
      'Content-Type': 'application/json',
      'X-Test-Id': 'case-1',
      Authorization: 'Bearer synthetic-do-not-echo',
      Cookie: 'sid=synthetic-do-not-echo',
    },
    data: body,
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    method: 'PATCH',
    query: [['tag', 'a+b'], ['tag', 'b c']],
    headers: { 'content-type': 'application/json', 'x-test-id': 'case-1' },
    body,
  });
});

for (const [path, status, error] of [
  ['/unknown', 404, 'not_found'],
  ['/error', 500, 'server_error'],
] as const) {
  test(`returns a JSON error for ${path}`, async ({ request }) => {
    await using api = await startTestApi();
    const response = await request.get(api.baseURL + path);
    expect(response.status()).toBe(status);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(await response.json()).toEqual({ error });
  });
}

test('requires the synthetic bearer on each protected request', async ({ request }) => {
  await using api = await startTestApi();
  const url = `${api.baseURL}/protected`;
  const authorized = await request.get(url, {
    headers: { Authorization: 'Bearer test-only' },
  });
  expect(authorized.status()).toBe(200);
  expect(await authorized.json()).toEqual({ ok: true });

  for (const headers of [undefined, { Authorization: 'Bearer wrong' }]) {
    const denied = await request.get(url, { headers });
    expect(denied.status()).toBe(401);
    expect(await denied.json()).toEqual({ error: 'unauthorized' });
  }
});

test('returns a redirect to the local JSON route', async ({ request }) => {
  await using api = await startTestApi();
  const response = await request.get(`${api.baseURL}/redirect`, { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toBe('/json');
});

test('returns plain text that cannot be parsed as JSON', async ({ request }) => {
  await using api = await startTestApi();
  const response = await request.get(`${api.baseURL}/text`);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('text/plain');
  expect(await response.text()).toBe('not JSON');
  await expect(response.json()).rejects.toThrow();
});

test('slow route sends headers before the test releases the body', async () => {
  await using api = await startTestApi();
  // Node fetch exposes headers without waiting for the complete body.
  const response = await fetch(`${api.baseURL}/slow`);
  expect(response.status).toBe(200);
  api.releaseSlow();
  expect(await response.json()).toEqual({ ok: true });
});

test('disposal aborts a pending slow response without waiting for release', async () => {
  let response: Response;
  {
    await using api = await startTestApi();
    response = await fetch(`${api.baseURL}/slow`);
    expect(response.status).toBe(200);
  }
  await expect(response.text()).rejects.toThrow();
});
