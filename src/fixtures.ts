import { validateHeaderValue } from 'node:http';
import {
  type APIRequest,
  type APIRequestContext,
  type BrowserContextOptions,
  type PlaywrightTestArgs,
  type PlaywrightTestOptions,
  type PlaywrightWorkerArgs,
  type PlaywrightWorkerOptions,
  type TestType,
  test as base,
} from '@playwright/test';
import { ApiClient } from './client/api-client.js';
import { trustedOrigin } from './client/destination.js';

/** Per-test settings for `test.use`. Keep secrets out of reporter-visible project configuration. */
export interface ReqShockOptions {
  /** Opaque bearer value for `api` only, without the scheme. Unset by default; blank or header-unsafe values fail setup. */
  reqshockBearerToken?: string;
}

interface Clients {
  /** Client with the configured bearer, if any. */
  api: ApiClient;
  /** Client with an independent cookie jar and no initial credentials. */
  anonymousApi: ApiClient;
}

interface Policy {
  baseURL: string | undefined;
  nestedURL: string | undefined;
  conflict: boolean;
}

function conflicts(options: BrowserContextOptions): boolean {
  return options.storageState !== undefined || options.httpCredentials !== undefined ||
    options.proxy !== undefined || !!options.ignoreHTTPSErrors ||
    !!options.clientCertificates?.length || Object.keys(options.extraHTTPHeaders ?? {}).length > 0;
}

async function disposeContext(context: APIRequestContext) {
  try {
    await context.dispose();
  } catch {
    throw new Error('API context disposal failed');
  }
}

async function withClient(
  request: APIRequest,
  policy: Policy,
  use: (client: ApiClient) => Promise<void>,
  token?: string,
) {
  const origin = trustedOrigin(policy.baseURL ?? '');
  if (policy.conflict || (policy.nestedURL !== undefined && trustedOrigin(policy.nestedURL) !== origin)) {
    throw new TypeError('Conflicting Playwright context options');
  }
  if (token !== undefined) {
    if (typeof token !== 'string' || !token.trim()) throw new TypeError('Invalid bearer configuration');
    try {
      validateHeaderValue('Authorization', token);
    } catch {
      throw new TypeError('Invalid bearer configuration');
    }
  }
  let context: APIRequestContext;
  try {
    context = await request.newContext({
      baseURL: origin,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: token === undefined ? {} : { Authorization: `Bearer ${token}` },
      ignoreHTTPSErrors: false,
    });
  } catch {
    throw new Error('API context creation failed');
  }
  try {
    await use(new ApiClient(context, { baseURL: origin }));
  } finally {
    await disposeContext(context);
  }
}

// Snapshot the effective options before beforeEach can change the environment or
// nested settings. Never retain the credentials, or allocate a context here.
const prepared = base.extend<{ reqshockPolicy: Policy }>({
  reqshockPolicy: [async ({
    baseURL, contextOptions, storageState, extraHTTPHeaders,
    httpCredentials, clientCertificates, proxy, ignoreHTTPSErrors,
  }, use, info) => {
    const ambient = baseURL === process.env.PLAYWRIGHT_TEST_BASE_URL && baseURL !== info.project.use.baseURL;
    await use({
      baseURL: ambient ? undefined : baseURL,
      nestedURL: contextOptions.baseURL,
      conflict: conflicts(contextOptions) || conflicts({
        storageState, extraHTTPHeaders, httpCredentials, clientCertificates, proxy, ignoreHTTPSErrors,
      }),
    });
  }, { auto: true, box: true }],
});

/**
 * Playwright Test with lazy `api` and `anonymousApi` clients. Each requested fixture
 * disposes its own context at the end of the attempt, including on test failure.
 * Set an explicit origin via `baseURL`. Missing origins or conflicting runner
 * settings fail setup. Use `test.use` for bearer values, not project configuration.
 */
export const test: TestType<
  PlaywrightTestArgs & PlaywrightTestOptions & ReqShockOptions & Clients,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions
> = prepared.extend<ReqShockOptions & Clients>({
  reqshockBearerToken: [undefined, { option: true }],
  api: async ({ playwright, reqshockPolicy, reqshockBearerToken }, use) => {
    await withClient(playwright.request, reqshockPolicy, use, reqshockBearerToken);
  },
  anonymousApi: async ({ playwright, reqshockPolicy }, use) => {
    await withClient(playwright.request, reqshockPolicy, use);
  },
});
