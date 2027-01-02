import { randomUUID } from 'node:crypto';
import { expect, test } from '../../src/index.js';

test.describe.configure({ mode: 'parallel' });

for (const [slot, token, status] of [
  ['a', process.env.TEST_MARKER, 200],
  ['b', randomUUID(), 401],
] as const) {
  test.describe(`principal ${slot}`, () => {
    test.use({ reqshockBearerToken: token });
    test('keeps its own session during overlap', async ({ api, anonymousApi }) => {
      const first = await api.get('/session', { params: { slot } });
      expect(await first.json()).toEqual({ authorization: true, cookie: false });
      // Both workers must set their cookies before either checks its session.
      const paired = await api.get('/pair', { params: { slot }, timeout: 5_000 });
      expect(paired.status).toBe(200);
      const session = await api.get('/session/check', { params: { slot } });
      expect(await session.json()).toEqual({ matches: true });
      expect((await api.get('/protected')).status).toBe(status);
      const anonymous = await anonymousApi.get('/session');
      expect(await anonymous.json()).toEqual({ authorization: false, cookie: false });
    });
  });
}
