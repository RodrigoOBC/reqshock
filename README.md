# ReqShock ⚡

> Shock your APIs. Trust your tests.

An open-source, API-first testing framework powered by Playwright, built for scalable, maintainable, and reliable REST API testing with TypeScript.

**Pre-alpha, local package only.** The ESM package exports `test`, native
`expect`, `ApiClient` and the `ApiResult` and `ReqShockOptions` types.
Custom assertions, CLI and reporter are not implemented yet. No npm release.

## Why ReqShock?

Playwright already supports HTTP-only tests. ReqShock will build on that capability rather than maintain a fork. The goal is to make a reusable, structured API test suite easier to start, extend, and diagnose:

- API Client Architecture (ACA) with clean specs, clients, fixtures, builders, assertions and schemas.
- Browser-free execution for REST tests using the existing Playwright test runner.
- Typed HTTP helpers, isolated authenticated and anonymous sessions, and explicit assertions.
- JSON Schema contract checks with actionable validation errors.
- A CLI to scaffold a working suite without repeating boilerplate.

## Verify the foundation

Use Node.js **24.24.0** (LTS), pnpm **12.29.0** and the locked dependencies.
The tested peer is `@playwright/test` **1.66.1**. No wider version range is claimed.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:pack
```

`pnpm test` runs Playwright Test against loopback. Do not install browsers.
`pnpm test:pack` builds and packs the library, installs the tarball and peer
offline in a temporary project using a copy of the lockfile and the populated pnpm store, then compiles
and runs the [consumer](tests/packaging/consumer.mts) with TypeScript 7.1.2
and Node.js. It also runs an [extended fixture](tests/packaging/fixtures.consumer.mts)
through the native Playwright CLI. Use `pnpm pack` to keep a tarball for local use.

## Use isolated API fixtures

Import `test` from `reqshock` instead of `@playwright/test`. Both `api` and
`anonymousApi` are `ApiClient` instances. Each requested fixture owns a separate
Playwright request context for one test attempt. No browser fixture is needed.

The example assumes your `config/settings.ts` exports `settings` with a trusted
`baseURL` and a valid synthetic `reqshockBearerToken` for the local `/protected`
route. Load and validate settings in your project, not in the library.

```ts
import { test, expect, type ReqShockOptions } from 'reqshock';
import { settings } from './config/settings.js';

const auth: ReqShockOptions = { reqshockBearerToken: settings.reqshockBearerToken };
test.use({ baseURL: settings.baseURL, ...auth });

test('protected access requires a bearer', async ({ api, anonymousApi }) => {
  expect((await api.get('/protected')).status).toBe(200);
  expect((await anonymousApi.get('/protected')).status).toBe(401);
});
```

Save the spec beside `config/` as `access.spec.ts`. With your local API running,
run `pnpm exec playwright test access.spec.ts`. Expect one passing test.

**Keep tokens out of `defineConfig().use`.** Playwright 1.66.1's JSON reporter
included a synthetic project token in its output during [verification](docs/research/playwright-api-engine.md#fixture-option-checks-for-issue-4).
Use `test.use` in the spec or a `test.describe` group. Do not hardcode secrets,
enable sensitive traces or assume native reporters redact credentials.

- Set `baseURL` explicitly to an HTTP(S) origin. A project setting is also
  supported. Do not rely on `PLAYWRIGHT_TEST_BASE_URL`. If a test override
  equals that environment value, set it explicitly in the project as well
  or unset the environment variable.
- `reqshockBearerToken?: string` is unset by default. Supply the value without
  `Bearer `. Only `api` adds the header. Blank or header-unsafe values fail
  setup. The server decides whether a credential is valid, expired or permitted.
  Use `anonymousApi` to omit credentials: `test.use({ reqshockBearerToken: undefined })`
  can restore a configured default.
- Both clients start without cookies. Each keeps cookies from its own responses
  until teardown. Read responses during the test; even after a failure the
  fixtures close their contexts. A retry starts with new contexts.
- Use a clean API project. Conflicting `storageState`, extra headers, HTTP
  credentials, client certificates, proxies, disabled TLS checks or a different
  nested origin cause setup to fail before context creation. This includes
  `contextOptions`. TLS verification stays enabled and redirects are not followed.
- Native `test.extend` remains available. Setup and cleanup errors use safe
  categories instead of forwarding native diagnostics.

## Send an HTTP request

Use an existing Playwright `APIRequestContext` and an explicit trusted origin.
This excerpt from the [packed consumer](tests/packaging/consumer.mts) assumes
`baseURL` points to its loopback server. The caller creates and closes the context.

```ts
import { request } from '@playwright/test';
import { ApiClient, type ApiResult, expect } from 'reqshock';

const context = await request.newContext();
try {
  const client = new ApiClient(context, { baseURL });
  const result: ApiResult = await client.get('/json', { routeTemplate: '/json' });
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ ok: true });
} finally {
  await context.dispose();
}
```

**Trust boundary:** `new ApiClient(context, { baseURL })` requires an HTTP(S)
origin without credentials, path prefix, query or fragment. An optional trailing
slash is fine. The client validates the absolute URL it passes to Playwright,
even if the context has another base. It neither inspects private fields nor
probes the context. Supply a context suitable for this origin: its DNS/proxy
routing, `Host`, cookies, credentials and TLS policy remain your responsibility.
Credentials configured for another service could reach this origin.
Use [managed fixtures](#use-isolated-api-fixtures) for TLS and credential isolation.

### Request options and results

`get`, `post`, `put`, `patch` and `delete` take `(path, options?)` and return
`Promise<ApiResult>`. Start the path with one `/` and include any API prefix.
Absolute URLs, network paths, backslashes, controls, malformed escapes, query
strings and fragments are rejected. Use `params` for query data.

| Option | Contract |
| --- | --- |
| `headers` | String record. `Host`, `Authorization`, `Proxy-Authorization` and `Cookie` are reserved regardless of case. |
| `params` | Record of string, number or boolean values, or `URLSearchParams` for repeated keys. |
| `json` | JSON value for any method except GET. Strings are JSON strings, not pre-serialized documents. Defaults to `application/json` unless you supply `Content-Type`. |
| `timeout` | Finite positive milliseconds; default `30_000`. The Playwright test timeout is separate. |
| `routeTemplate` | Optional caller-supplied metadata such as `/tasks/{id}`. Never inferred from the URL. Omit identifiers and secrets. No reporting or template validation yet. |

Redirects and network retries are disabled. A borrowed context's HTTP
authentication challenge can still cause a resend. HTTP 3xx, 4xx and 5xx
resolve normally. The frozen result contains `method`, `routeTemplate`,
`status`, `durationMs` (monotonic elapsed time through body buffering),
`response` (native `APIResponse`) and `json(): Promise<unknown>`. JSON parsing
is separate from the measured interval. Read bodies before closing the context,
or call `await result.response.dispose()` to release a body early.

An invalid base throws `TypeError` at construction. Invalid paths, reserved
headers, unsupported options and invalid timeouts reject before sending.
Transport failures reject with `API transport failed`; malformed or unavailable
JSON rejects with `API JSON read failed`. These errors omit upstream diagnostics.
Native response methods, Playwright traces, assertions and reporters can expose
request or response data.

`expect<T>(actual: T, messageOrOptions?: string | { message?: string })`
returns Playwright's [native matchers](https://playwright.dev/docs/test-assertions)
for `T`. Hard assertions throw or reject on mismatch. Await asynchronous matchers.

## Local HTTP test API

Each test starts a [test-only server](tests/support/local-api.ts) with
`await using api = await startTestApi()`. `api.baseURL` points to
`127.0.0.1` on an ephemeral port. Leaving the scope stops the listener and
aborts pending requests, even on failure. Use only synthetic data.
The server is not part of the tarball.

| Path | Response |
| --- | --- |
| `/echo` | 200 JSON with `method`, ordered decoded `query` pairs (including repeats), `headers` (only `content-type` and `x-test-id` when present) and the UTF-8 `body` string. |
| `/json` | 200 `{"ok":true}`. |
| `/error` | 500 `{"error":"server_error"}`. Unknown paths return 404 `{"error":"not_found"}`. |
| `/protected` | 200 for the allowed synthetic bearer, 401 for missing or invalid credentials, 403 for a configured limited principal. `startTestApi('/json', { allowed, limited })` accepts test-generated values. |
| `/session` | Sets a test cookie and reports whether the request carried authorization or cookies, never their values. |
| `/pair`, `/session/check` | Two-worker controls. Use `slot=a` and `slot=b` on `/session`, then `/pair` to wait for both workers. `/session/check` reports whether the cookie matches the slot. |
| `/slow` | Sends 200 headers and resolves `api.slowStarted`. `api.releaseSlow()` releases the `{"ok":true}` body for this server's pending and future requests. |
| `/redirect` | 302 to `/json` by default. Pass another local destination to `startTestApi(location)` for cross-origin checks. |
| `/reset` | Closes the connection without a response. Check `api.hits` for the total number of requests received by this server. |
| `/text` | 200 `text/plain` with body `not JSON`. |

## Roadmap

0. [Playwright API discovery](docs/research/playwright-api-engine.md) reviewed.
1. Package foundation, local test API and HTTP client implemented.
2. Isolated API fixtures implemented. API assertions and JSON Schema validation are next.
3. ACA CLI scaffold.
4. API operation execution report and browser-free CI validation.
5. Release candidate (documentation evolves with every change).

Full OpenAPI coverage and integration with [SpecShock](https://github.com/RodrigoOBC/specshock) are future work, not prerequisites for the MVP.

## Design

- [Product requirements](prd/reqshock-mvp.md)
- [Architecture and proposed public API](docs/architecture.md)
- [Issue backlog](https://github.com/RodrigoOBC/reqshock/issues)

The complete fixture-based suite in the architecture is still a proposal.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for project skill setup and the mandatory same-PR documentation policy.

## License

[MIT](LICENSE).
