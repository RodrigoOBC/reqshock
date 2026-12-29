# Architecture and proposed public API

**Status:** proposed design only. Names and examples below are not implemented.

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

## Public surface (v0.x proposal)

| Export | Contract |
| --- | --- |
| `ApiClient` | Constructor takes a borrowed Playwright APIRequestContext. Methods `get/post/put/patch/delete` accept a same-origin path and options (headers, query parameters, JSON body when applicable, timeout and explicit route template). Return a promise of ApiResult. Never assert status automatically. Does not dispose a borrowed context. |
| `ApiResult` | Read-only method, route template (when supplied), HTTP status, durationMs and access to native APIResponse (escape hatch); async JSON parsing for assertions. Duration is elapsed monotonic wall clock for awaited transport response, not server response time or a benchmark. |
| `test`, `expect` | Extended native Playwright test with typed `api` and `anonymousApi` test-scoped fixtures; re-export native expect. Optional config `reqshockBearerToken` (default unset), `baseURL` required when creating clients. Consumers can extend using Playwright's own fixture mechanism. |
| `expectStatus(result, code)` | Exact status; expected/actual status diagnostic. |
| `expectHeader(result, name, expected)` | Case-insensitive header lookup; compare exactly; missing/mismatch distinct; do not include header values in diagnostic. |
| `expectJsonSchema(result, schema)` | Async schema assertion; strict draft-07 plus standard format validation via [AJV](https://ajv.js.org/guide/getting-started.html); no coercion, defaults or removal. Fail with safe keyword/schema/path diagnostics; invalid schema and non-JSON distinct. |
| `expectDurationUnder(result, maxMs)` | Explicit, opt-in wall-clock budget; finite positive threshold, strict less-than comparator; avoid brittle timing in routine CI. |
| `reqshock/reporters/operations` | Playwright reporter subpath. Group explicit operation metadata, using final test outcomes. No inferred inventory or guarantee of coverage. |
| `reqshock init` | CLI entry: create starter files in requested empty directory (default current directory); reject conflicting paths with nonzero status and no partial overwrite; no automatic network install. |

All package paths are illustrative pending name and compatibility checks. Prefer a small typed public API; preserve native APIResponse so advanced callers can use ordinary Playwright features intentionally. For a route such as /tasks/42, the user explicitly supplies `/tasks/{id}` for operation reporting. Never infer or log the actual dynamic path. Report only method/validated template and outcomes; avoid raw URL, path IDs, credentials or payload.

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
- Native Playwright configuration points to API-only tests, supplies validated origin-only HTTP(S) baseURL and optional token through typed options. Paths include any API prefix. Fixtures explicitly pass their allowed configuration into standalone API contexts; they do not inherit browser storageState, cookies or auth headers.
- Each test receives separate contexts for each requested fixture. The api fixture sets bearer Authorization only when configured; anonymousApi never receives it. Borrowed contexts supplied outside the fixtures remain the caller's responsibility. Dispose every owned context in finally even on failure.
- Restrict absolute URLs, scheme-relative URLs and cross-origin target resolution. Keep redirects disabled (maxRedirects=0), TLS verification enabled, transport retries disabled and a documented default timeout (30s). A cross-origin redirect returns an observable 3xx, never forwarded auth.
- Handle HTTP 4xx/5xx as testable responses (failOnStatusCode=false). Transport failures are separate sanitized exceptions; disable trace, video and screenshots in the starter. Do not claim redaction for native/user-provided output outside ReqShock's control.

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

Library fixtures record declared method/template per test invocation via minimal sanitized metadata; a borrowed context may opt out. Deduplicate the operation within a test attempt. Attribute final test result rather than interpreting each HTTP status as pass/fail (401 may be expected). Explicitly identify skipped cases with declared operation metadata when available; undiscovered/unexecuted operations remain unknown without an inventory. Distinguish a test that failed before making a call from an exercised operation. No coverage denominator or percentage. Smoke test across multiple workers, expected failures, retries and missing metadata. Never include raw header values, bodies or query strings in the report.

## Verification strategy

- Unit: request options and path safety, assertion controls, schema cache behavior, CLI conflict preflight, reporter aggregation.
- Integration: deterministic local HTTP server; positive, alternate and auth scenarios, non-JSON, malformed/invalid schema, redirects, timeout, context disposal and data/cookie isolation across workers. Synthetic credentials prove negative redaction controls.
- Package: pack and install in an isolated consumer directory, type-check, exercise bin and subpath exports, scaffold then run generated tests with no browser downloads or launch. Maintain reproducible lockfile.
- CI: lint, type-check, build, unit/integration and packed-consumer checks; require failure propagation. A deliberately failing test in a separate controlled invocation must return nonzero. Do not configure hosted branch rules or publish automatically.
- Optional FARM Task Lab demo: verify source contract and use fresh seeded/local state; keep CI reliable independent of external API availability.
- Baseline vs vanilla Playwright: equivalent workload and worker count, measure cold/warm setup separately, time and peak memory over repeated runs; report methodology and results including unfavorable ones.

## Future evolution

OpenAPI operation inventory, contract dialect support, SpecShock integration, richer auth strategies, richer reporting and additional protocols are separate decisions. Do not build a second runner, browser fork, UI or performance engine during MVP.
