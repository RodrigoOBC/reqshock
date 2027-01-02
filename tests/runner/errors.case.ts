import { test } from '../../src/index.js';
import { interceptCreation } from './context-boundary.js';

// Inject failures at the public Playwright boundary, not inside ReqShock.
interceptCreation((create, info) => async options => {
  if (info.title === 'creation') throw new Error(process.env.TEST_MARKER);
  const context = await create(options);
  const dispose = context.dispose.bind(context);
  context.dispose = async () => {
    await dispose();
    throw new Error(process.env.TEST_MARKER);
  };
  return context;
});

test.fail('creation', async ({ api }) => {
  await api.get('/json');
});

test.fail('disposal', async ({ anonymousApi }) => {
  await anonymousApi.get('/json');
});
