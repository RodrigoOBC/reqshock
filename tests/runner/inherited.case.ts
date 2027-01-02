import { test } from '../../src/index.js';

test.fail('runner configuration conflicts with anonymous isolation', async ({ anonymousApi }) => {
  await anonymousApi.get('/json');
});
