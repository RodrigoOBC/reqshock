# Architecture and proposed public API

**Status:** pre-alpha. The [local package](../README.md#verify-the-foundation) exports `ApiClient`, `test`, native `expect` and the `ApiResult` and `ReqShockOptions` types. The remaining APIs are proposals based on the approved [issue #9 research](research/playwright-api-engine.md).

## Decision: extension, not a fork

Use Playwright's [API testing](https://playwright.dev/docs/api-testing), [APIRequestContext](https://playwright.dev/docs/api/class-apirequestcontext), [fixtures](https://playwright.dev/docs/test-fixtures) and runner/reporters. The runner already supports HTTP from Node.js independently of browser automation. ReqShock adds reusable APIs and conventions; it must not claim faster HTTP simply because it has no browser tests. Keep the project as a single TypeScript npm package until there is a demonstrated need to split it.

## Boundaries

```text
Consumer tests (ACA)
  -> resource clients + builders
    -> ReqShock ApiClient (HTTP boundary)
      -> Playwright APIRequestContext
  -> ReqShock assertions -> AJV (JSON Schema)
  -> ReqShock fixtures -> context lifecycle
Playwright runner -> optional ReqShock operation reporter
ReqShock CLI -> starter files (no runtime dependency on CLI)
```

Proposed repository layout:

```text
src/
  client/
  fixtures/
  assertions/
  contracts/
  reporters/
  cli/
  index.ts
tests/
  unit/
  integration/
  packaging/
examples/
  local-demo/
  farm-task-lab/
docs/
prd/
```

Layers are responsibilities, not a requirement for empty directories. The library has no knowledge of consumers' business domains. Domain-specific resource clients, builders and schemas belong in generated/consumer projects.

## Public surface

See the [HTTP client](../README.md#send-an-http-request) and [fixture reference](../README.md#use-isolated-api-fixtures). Custom assertions, reporting and the CLI below are proposals.

| Export | Contract |
| --- | --- |
| `ApiClient` | `new ApiClient(context, { baseURL })` borrows a Playwright `APIRequestContext`. Methods `get/post/put/patch/delete` accept a root-relative path and optional `headers`, `params`, `timeout`, `routeTemplate` and `json` (except GET). Return `Promise<ApiResult>`. Never assert status automatically or dispose a borrowed context. |
| `ApiResult` | Frozen `method`, `routeTemplate` (when supplied), `status`, `durationMs` and native `response` (`APIResponse`); `json()` returns `Promise<unknown>`. Duration is elapsed monotonic wall clock for the awaited transport response, not server response time or a benchmark. |
| `test`, `expect`, `ReqShockOptions` | Extended Playwright test with typed `api` and `anonymousApi` test-scoped fixtures; native `expect`. Pass `reqshockBearerToken` (default unset) via `test.use` and supply an explicit `baseURL`. Consumers can use `test.extend`. |
| `expectStatus(result, code)` | Exact status; expected/actual status diagnostic. |
| `expectHeader(result, name, expected)` | Case-insensitive header lookup; compare exactly; missing/mismatch distinct; do not include header values in diagnostic. |
| `expectJsonSchema(result, schema)` | Async schema assertion; strict draft-07 plus standard format validation via [AJV](https://ajv.js.org/guide/getting-started.html); no coercion, defaults or removal. Fail with safe keyword/schema/path diagnostics; invalid schema and non-JSON distinct. |
| `expectDurationUnder(result, maxMs)` | Explicit, opt-in wall-clock budget; finite positive threshold, strict less-than comparator; avoid brittle timing in routine CI. |
| `reqshock/reporters/operations` | Playwright reporter subpath. Group explicit operation metadata, using final test outcomes. No inferred inventory or guarantee of coverage. |
| `reqshock init` | CLI entry: create starter files in requested empty directory (default current directory); reject conflicting paths with nonzero status and no partial overwrite; no automatic network install. |

The local package uses `reqshock`; publication and subpaths remain unconfirmed. Prefer a small typed public API; preserve native APIResponse so advanced callers can use ordinary Playwright features intentionally. For a route such as /tasks/42, the user explicitly supplies `/tasks/{id}` for operation reporting. Never infer or log the actual dynamic path. Report only method/validated template and outcomes; avoid raw URL, path IDs, credentials or payload.

## Proposed consumer usage

This is a documentation-only interface example, not working code.

```ts
// clients/tasks.client.ts
import { ApiClient } from 'reqshock';

export class TasksClient {
  constructor(private readonly api: ApiClient) {}
  list() {
    return this.api.get('/tasks', { routeTemplate: '/tasks' });
  }
}
```

```ts
// fixtures/index.ts
import { test as base } from 'reqshock';
import { TasksClient } from '../clients/tasks.client';

export const test = base.extend<{ tasksClient: TasksClient }>({
  tasksClient: async ({ api }, use) => {
    await use(new TasksClient(api));
  },
});
export { expect } from 'reqshock';
```

```ts
// tests/task-endpoint/task.get.spec.ts
import { test } from '../../fixtures';
import { expectStatus, expectJsonSchema } from 'reqshock';
import { taskListSchema } from '../../schemas/task.schema';

test('returns the task list', { tag: '@contract' }, async ({ tasksClient }) => {
  const response = await tasksClient.list();
  expectStatus(response, 200);
  await expectJsonSchema(response, taskListSchema);
});
```

The path and status above are a synthetic demonstration, not a statement of FARM Task Lab's actual API. Real route, status and schema come from reviewed documentation.

## Configuration and isolation

- Consumer `config/settings.ts` is the single environment-loading/validation point. Use `BASE_URL` and optionally `API_TOKEN`; no silent empty fallback for a required setting. `.env.example` contains only dummy placeholders and `.env`/auth artifacts are ignored.
- The API-only project supplies the trusted `baseURL` and optional bearer token through typed options. Disable trace, video and screenshots in the starter. Native assertions, reporters and other user-controlled output are outside ReqShock's redaction guarantee.

### Destination and request policy

The explicit `baseURL` defines the allowed origin, not the context's hidden configuration. Playwright has [no public getter for the context base](research/playwright-api-engine.md#compatibility-and-gaps). A borrowed context's owner must ensure that its headers, cookies, credentials, proxy and TLS settings are appropriate for that origin. The client cannot certify those settings or prevent a configured HTTP authentication challenge from causing a second send.

1. Require an HTTP(S) origin without credentials, non-root path, query or fragment. Put any API prefix in the request path. Accept a single leading slash; reject absolute and scheme-relative URLs, backslashes and control characters. Supply query parameters separately.
2. Resolve the path against the trusted base, compare normalized origins and pass the validated **absolute URL** to Playwright. Never pass the relative input back to a context that could resolve it against a different base. Reject unsafe input before sending.
3. Allow only supported request options. Reserve `Host`, `Authorization`, `Proxy-Authorization` and `Cookie` case-insensitively. Set `maxRedirects: 0`, `maxRetries: 0` and `failOnStatusCode: false`. Return 3xx, 4xx and 5xx for assertions; sanitize transport exceptions.
4. Set the request timeout explicitly to 30,000 ms by default. Overrides must be finite and positive; zero would disable the timeout. Playwright's test timeout is independent and must leave enough time for setup and the request.

### Fixture ownership

Use `test.use` for bearer settings from consumer code. Never put secrets in global or project `use` configuration: [native JSON reports can include it](research/playwright-api-engine.md#fixture-option-checks-for-issue-4). A test-level URL matching the runner's environment fallback needs explicit project confirmation. `undefined` can reset native options to configuration defaults; select `anonymousApi` for negative authentication checks.

Creating a standalone context under Playwright Test [can inherit runner options](research/playwright-api-engine.md#owned-contexts-and-safe-diagnostics). Check effective options, including nested `contextOptions`, before creation. Reject conflicting storage state, extra headers, HTTP credentials, client certificates, proxies and disabled TLS. Do not rely on omitted options to clear inherited values.

Create a separate standalone context for each requested fixture in each test attempt, with empty initial storage, controlled headers and TLS verification enabled. Only `api` may receive the configured bearer token. `anonymousApi` may retain cookies received from its own responses during the attempt, but never inherits cookies or credentials. Dispose each owned context in `finally`, including after failure. Consumers must finish reading responses before teardown and may dispose individual responses early to release retained bodies.

## ACA scaffold contract

```text
config/settings.ts
clients/
builders/
fixtures/
assertions/
schemas/
tests/task-endpoint/task.get.spec.ts
tests/task-endpoint/task.post.spec.ts
playwright.config.ts
.env.example
.gitignore
package.json
README.md
```

Use the project's rule of spec orchestration, reusable typed clients, lightweight fixtures, clear builders when needed, shared domain validations and schemas derived from real API contracts. Tag only representative successful confirmation contracts as @contract. Alternate flows, documented 401/403 and business rules are functional/security checks; don't label them contract tests just for schema validation. Use isolated unique data and cleanup; never depend on the order of tests.

## Reporter semantics

Keep explicit operation declarations separate from invocation records. Use only validated method/template metadata. A borrowed client may opt out. A declaration alone is not evidence of execution.

- A declared operation in an explicitly skipped test is **skipped**. A declared operation never invoked because setup failed is **not executed**. Without metadata the operation is unknown; do not invent an inventory or coverage percentage.
- Deduplicate invocations per test attempt. Group by final Playwright test outcome, not HTTP status (an expected 401 can pass). Do not count retries as separate tests or credit an earlier-only operation with a later pass. Preserve the runner's exit status.
- Verify multiple workers, expected failures, retries and missing metadata. Resolve [remaining attribution cases](research/playwright-api-engine.md#approved-decisions-and-remaining-questions) before implementing the reporter.

## Verification strategy

- Start with Node.js 24 LTS and `@playwright/test` 1.66.1 as validation targets, not a supported range. Follow the [discovery verification plan](research/playwright-api-engine.md#verification-plan), including two-origin destination checks and conflicting runner settings.
- Unit: request options and path safety, assertion controls, schema cache behavior, CLI conflict preflight, reporter aggregation.
- Integration: deterministic local HTTP server; positive, alternate and auth scenarios, non-JSON, malformed/invalid schema, redirects, timeout, context disposal and data/cookie isolation across workers. Synthetic credentials prove negative redaction controls.
- Package: pack and install in an isolated consumer directory, type-check, exercise bin and subpath exports, scaffold then run generated tests with no browser downloads or launch. Maintain reproducible lockfile.
- CI: lint, type-check, build, unit/integration and packed-consumer checks; require failure propagation. A deliberately failing test in a separate controlled invocation must return nonzero. Do not configure hosted branch rules or publish automatically.
- Optional FARM Task Lab demo: verify source contract and use fresh seeded/local state; keep CI reliable independent of external API availability.
- Baseline vs vanilla Playwright: equivalent workload and worker count, measure cold/warm setup separately, time and peak memory over repeated runs; report methodology and results including unfavorable ones.

## Future evolution

OpenAPI operation inventory, contract dialect support, SpecShock integration, richer auth strategies, richer reporting and additional protocols are separate decisions. Do not build a second runner, browser fork, UI or performance engine during MVP.
