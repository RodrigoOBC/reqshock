# Playwright’s API-only engine

**Discovery [#9](https://github.com/RodrigoOBC/reqshock/issues/9) · Maintainer reviewed and approved · Original discovery was read-only. [Fixture checks](#fixture-option-checks-for-issue-4) followed in #4.**

Keep Playwright Test and its HTTP engine. ReqShock needs to control **where a request
can go** and **which credentials it can carry**. Those are different guarantees.
`baseURL` resolves URLs; it does not restrict destinations. A standalone context
owns a cookie jar; that does not mean the jar starts empty under the runner.
Both distinctions matter before adopting the [proposed interface](../architecture.md).

## Source baseline

Microsoft Playwright [stable release v1.66.1][release], published 2026-12-18.
The [tag reference][tag] resolves directly to commit
[`4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd`][commit]. The [package manifest][package]
agrees. All upstream file links below use that commit, including the official
documentation sources and tests. The latest online docs may describe other versions.

Scope: Node.js/TypeScript request and response types, client, dispatchers, server
fetch, fixture configuration and teardown, assertions, runner results, reporter
types, package metadata, release notes and focused upstream tests. Browser-backed
requests are included only to distinguish shared state and launch dependencies.
No browser engines, rendering, UI automation, external target, benchmark or upstream
execution. Tests cited below are evidence of upstream expectations, not local passes.

## Architecture map

**One POST.** Public entry and result on the outside; the middle is an explanation
of this release, not an integration surface.

```text
Consumer resource client → proposed ApiClient.post (policy and elapsed time)
  → public APIRequestContext.post / fetch
    → client normalizes options and serializes data → channel → request dispatcher
    → server resolves URL, headers and cookies → Node HTTP(S)
    ← response cookies processed, body decoded and buffered, metadata returned
  ← public APIResponse (status, headers, deferred body access)
← proposed ApiResult (keeps native response; no implicit status assertion)
```

See [verb delegation][verbs], [encoding][encode], [channel call][channel],
[dispatcher][dispatch], [request preparation][prepare], [Node transport][node],
[response processing][receive] and [result storage][store]. A returned HTTP
error status is not a rejected transport call. Parsing JSON is a later operation.

**One test attempt.** Proposed ownership using public [`test.extend`][extend], not a
replacement for the [native request fixture][fixture].

```text
Worker → resolve requested test fixtures and their dependencies
  → validate settings → request.newContext for api and separately for anonymousApi
  → each owner lends its client via use → test succeeds or assertion fails
  → afterEach → release use → each owner awaits context.dispose in finally
Next attempt → fresh test-scoped state
```

[Fixture ordering][order] is lazy except for automatic fixtures. The [worker][worker]
records test errors before after-hooks and teardown; [upstream timeout tests][teardown]
exercise cleanup. Protect each allocation immediately, including partial setup and
failure of another fixture. Surface cleanup failures. A teardown timeout or killed
worker can prevent completion; `finally` is not a crash guarantee. Never dispose a
caller-owned context. Do not reuse `beforeAll`'s built-in `request` in tests.

**One operation.** Proposed opt-in path using [reporter callbacks][reporter],
[attempt events][events] and [annotations][annotations]:

1. At `onBegin`, retain the selected suite and snapshot any [static operation
   declarations][declarations]. A declaration alone is not evidence of a request.
2. A fixture records a separate validated method/template annotation in
   `testInfo.annotations` at the agreed invocation boundary. For example,
   `GET /tasks/{id}` returning an expected 401 can still produce a passing test.
3. At `onTestEnd`, read `result.annotations`, deduplicate by operation within
   [test ID][id] and [retry index][attempt]. Do not use the test's last
   annotations as the history: the [dispatcher][results] replaces them.
4. At `onEnd`, reconcile attempts with [test outcome][outcome] and expected
   status. Count the test once per operation, not each request or retry. Preserve
   the runner's exit status by returning no status override. See open policy below.

## Behavior matrix

**P** = public, high confidence from declarations or official docs.
**I** = internal observation, high confidence at this SHA only. A mixed row
labels the implementation-specific part. Recommendations and inferences follow.

| Capability | Observed contract or default | Pinned source | Test or documented guarantee | Confidence |
| --- | --- | --- | --- | --- |
| Context creation | `request.newContext` creates a standalone context. `page.request` and `browserContext.request` share browser cookies. | [Creation][create], [separate store][jar] | [Cookie management][cookies] | P |
| Configuration | Built-in `request` respects `use`. **I:** during a test the runner fills missing keys even for manual creation on the instrumented instance, before reading storage state. | [Merge][merge], [creation hook][hook], [client][new] | [API guide][guide], [fixture test][request-test] confirm configured fixture behavior, not a public opt-out | P/I |
| URL and query | `baseURL` uses URL resolution. An absolute target can replace the base. `params` accepts objects, strings or `URLSearchParams`; existing query entries are retained here. | [Resolver][url], [append][prepare] | [Base tests][base-test], [1.65 changes][changes] | P |
| Methods and data | GET, POST, PUT, PATCH and DELETE are public methods. Object data becomes JSON by default. Strings with explicit JSON content type may already be serialized; buffers preserve bytes. **I:** verb helpers delegate to `fetch`; `data`, `form` and `multipart` are mutually exclusive. | [Verbs][verbs], [encoding][encode] | [Context types][context], [fetch types][data], [string tests][strings] | P/I |
| Headers | Context extra headers apply to requests. **I:** defaults, then context, then request; matching is case-insensitive. An explicit Cookie header bypasses jar selection. Basic auth can still alter Authorization. | [Order][prepare], [setter][setter], [cookie selection][send-cookies] | [Context options][auth], [header tests][header-test] | P/I |
| Cookies and state | Matching cookies go out; `Set-Cookie` updates the jar. `storageState` can seed logged-in state. **I:** cookies are processed before redirect handling; clearing cookies does not remove other credentials. | [Jar][jar], [receive][receive] | [Cookie tests][cookie-test], [state import][state-test], [state docs][options] | P/I |
| HTTP authentication | Basic credentials default to challenge mode; without an origin they can match any origin. `send: 'always'` sends preemptively. **I:** a Basic 401 challenge can resend a request independently of network retries. | [Preemptive][prepare], [challenge][challenge] | [Credential options][auth], [origin and challenge tests][auth-test] | P/I |
| Redirects | Default limit 20; exceeding it throws. Zero returns the 3xx. **I:** some redirects rewrite method/body; cross-origin Authorization is removed, but other custom headers can travel. | [Redirect path][redirect] | [Fetch options][controls], [headers test][redirect-test], [zero test][zero] | P/I |
| Retries and failures | `maxRetries` defaults to 0; opt-in currently retries `ECONNRESET`, not statuses. Network failures reject. `failOnStatusCode` defaults false; true rejects outside 2xx/3xx. | [Retry loop][retry], [status handling][store] | [Reset tests][reset], [404 tests][status-test], [options][controls] | P |
| Timeout and TLS | Request timeout documented as 30,000 ms; 0 disables it. TLS verification defaults on. **I:** context defaults can come from runner `actionTimeout` (initially 0). Request-level false does **not** undo context-level `ignoreHTTPSErrors: true` here. | [Context timeout][new], [runner][timeouts], [precedence][precedence], [TLS condition][prepare] | [Request defaults][controls], [timeout test][timeout-test], [TLS test][tls-test] | P/I |
| Response | `status()` is numeric; `ok()` means 200–299. `headersArray()` retains repeated fields and case. `body()` returns bytes, `text()` decodes, `json()` rejects malformed JSON. `timing()` describes the last hop, not the whole wrapper call. | [Client][response] | [Response docs][response-doc], [timing docs][timing], [smoke test][smoke] | P |
| Retention | Bodies stay available until response or context disposal. **I:** decoded chunks are collected in memory; standalone disposal clears buffers/logs, destroys agents and aborts pending work. | [Buffering][buffer], [release][release-body] | [Dispose docs][dispose], [body after close][smoke], [in-flight test][abort] | P/I |
| Runner | Native projects, hooks, workers, grep and whole-test retries are separate from HTTP options. Test timeout defaults to 30 s including setup; teardown and `afterEach` share a separate budget. | [Worker][worker], [fixture runner][runner] | [CLI][cli], [timeouts][test-timeout], [retry lifecycle][test-retry] | P |
| Assertions | Native `expect(response).toBeOK()` checks the 2xx range, not exact status or a schema. **I:** failure can include fetch logs and text. | [Matcher][matcher] | [Assertion docs][assert-doc] | P/I |
| Reporting | A result represents an attempt. `outcome()` distinguishes expected, unexpected, flaky and skipped, not HTTP success. Skipped attempts can still emit callbacks. | [Results][results], [attempt status][attempt] | [Outcome contract][outcome], [retry/skip test][report-test] | P |

## Compatibility and gaps

- **Package boundary.** [@playwright/test][package] exports the root and
  `./reporter`, supplies the Playwright CLI and depends on matching `playwright`.
  Use public imports and type-only reporter imports. The engine floor is Node
  `>=20`, but the [installation guide][node-versions] lists latest 22.x, 24.x
  or 26.x. Start verification with Node 24 LTS and this exact peer as candidates,
  not a support promise. Recheck the matrix before widening the peer range:
  [cookie matching and query merging changed in 1.65][changes] and
  [`APIResponse.timing()` arrived in 1.62][timing].
- **No public origin inspection.** The [creation options][options] accept a
  `baseURL`; the [public context interface][context] has no getter for it,
  effective headers, credentials, proxy or TLS policy. `storageState()` is not
  configuration and `response.url()` arrives after transmission. A probe request
  could itself leak credentials. Neither a private field nor a probe is acceptable.
- **Defaults are not security boundaries.** The [API guide][guide] describes
  fixture inheritance; the broader manual-context merge is an observation, not an
  isolation contract. Likewise, the [request header docs][controls] describe
  propagation through redirects. This [test][redirect-test] uses context headers;
  the [merge order][prepare] and [redirect handler][redirect] show why the
  cross-origin Authorization exception also applies to per-request headers here.
  Do not rely on that exception or implicit timeout selection across versions.
- **API-only execution is plausible, not verified here.** The [Node API guide][api],
  [standalone dispatcher][create] and [transport][node] require no page.
  The [request fixture][fixture] depends on `playwright`, not the separate
  [browser launch/connect fixture][launch]. A hook, automatic fixture or project
  dependency requesting `page`, `context` or `browser` can change that graph.
  [Installation notes][install] distinguish package installation from browser
  downloads. Neither the dependency graph nor the [request-only test][request-test]
  proves a clean ReqShock install and run without browsers.

## Reuse decisions

| Decision | Boundary and rationale |
| --- | --- |
| Reuse | Keep `@playwright/test`, `test.extend`, native `expect`, hooks, filtering, scheduling, retries and reporters. They already provide [fixture lifetimes][order], [selection][cli] and [attempt results][annotations]. |
| Wrap | Use public `APIRequestContext` for transport and keep `APIResponse` as the escape hatch. Add path and option validation, explicit defaults, monotonic elapsed time around the awaited call, safe errors and typed ownership. Do not build a transport, cookie jar or timing engine. |
| Implement | Supply isolated fixture policy, exact HTTP assertions, strict non-mutating draft-07 AJV validation with formats, an opt-in operation summary, a conflict-safe ACA initializer and a local demo. These are [MVP contracts](../../prd/reqshock-mvp.md), not guarantees of native `expect` or reporter events. |
| Defer | No private channel, instrumentation, dispatcher or worker imports. No second runner, domain logic in the library, operation inventory, percentage, OpenAPI import or performance claim. Defer external examples until their contracts are independently verified. |

## Security and resource implications

### Same-origin requests on a borrowed context

**Approved decision:** require an explicit trusted origin alongside the
borrowed context. Define the guarantee relative to that origin, **not** the
context's unknowable base. If equality with the context's own configuration is
mandatory, arbitrary borrowed contexts cannot meet it; restrict that guarantee to
contexts created from controlled configuration. Fail closed when trust is missing.

1. Validate an origin-only HTTP(S) base with no credentials, non-root path,
   query or fragment. Accept only root-relative paths with a single leading
   slash. Reject absolute URLs (even same-origin), network-path references,
   backslashes, control characters and ambiguous input before dispatch. Keep
   query parameters separate.
2. Resolve once with `URL`, compare normalized scheme, host and effective port
   via `origin`, and send the validated **absolute serialization** to Playwright.
   Passing the original relative path would let a different context base choose
   the destination. Do not reconstruct a relative path after normalization.
3. Allowlist request options; reserve routing and credential headers such as
   `Host`, `Authorization`, `Proxy-Authorization` and `Cookie` case-insensitively.
   Force `maxRedirects: 0`, `maxRetries: 0`, `failOnStatusCode: false` and an
   explicit 30,000 ms default with validated overrides. A redirect stays visible;
   never follow its `Location` automatically.

This controls the URL supplied to [fetch][url], not DNS, proxies, virtual-host
overrides already present on the context, or credentials already attached to it.
A context configured for B could send B's default headers to trusted A. Require
the caller to attest the context is suitable for A; do not describe it as
anonymous, TLS-hardened or guaranteed single-send. Prefer owned contexts for
those policies. See [header and TLS order][prepare] and [401 replay][challenge].

### Owned contexts and safe diagnostics

- **Fail closed under inherited settings.** Use a clean API project and validate
  effective public fixture options, including nested `contextOptions`, before
  creation. Reject conflicting storage, extra headers, HTTP credentials, client
  certificates, proxies and disabled TLS rather than silently inheriting them.
  Explicitly supply clean storage, controlled headers, TLS verification and the
  validated base. Only `api` may receive the optional bearer token. Do not rely on
  omitted keys, undocumented `undefined` overrides, an alternate import or
  clearing cookies after creation. Verify override behavior at every supported
  version; reject unsupported configurations if isolation cannot be established.
  See [option sources][sources], [merge][merge] and [hook][hook].
- **Define anonymous precisely.** An independent jar can receive its own
  session cookie after a response. No inherited credentials is different from
  never retaining any cookies. Never load real state for tests or persist it.
- **Minimize exposure.** [Fetch logs][logs] can contain full URLs and headers;
  [status exceptions][store] and [matcher failures][matcher] can contain body
  text. Emit only safe categories, numeric status, elapsed time and validated
  operation metadata where appropriate. Never forward raw exceptions, nested
  causes, header values, response objects or schema input values. Sanitize
  dynamic schema paths too. Disable trace, screenshots and video in the starter.
  Native assertions, user reporters, traces and the escape hatch remain outside
  ReqShock's redaction guarantee.
- **Bound lifetime.** Do not dispose a response before consumers finish reading
  it. Document early `APIResponse.dispose()` for large or long-lived workloads;
  close every owned context at teardown. Elapsed time includes client work and
  buffering, excludes later JSON assertions and is not server latency.

### Fixture option checks for issue 4

At the same pinned release, [option fixtures and configuration][option-fixtures]
support test-scoped overrides. [Resetting an option to `undefined`][reset-option]
can restore a configured value. **Internal observation:** this release's
[default `baseURL` fixture][sources] reads `PLAYWRIGHT_TEST_BASE_URL`, and the
[reset implementation][reset-impl] can restore that original fixture. The
[negative controls](../../tests/runner/rejections.case.ts) confirmed both the
implicit default and the explicit reset could reach context creation. Neither
proves the caller supplied a trusted origin. A `beforeEach` hook can clear
the environment variable after Playwright caches its value. Snapshot the
effective policy in an [automatic test fixture][auto-order] before hooks,
but create contexts only when requested.

**Internal observation:** the [JSON reporter][json-config] copies configuration
before replacing its `projects` list. In a local 1.66.1 run, a synthetic bearer
set in configuration appeared at `config.filteredProjects[0].use.reqshockBearerToken`.
Moving the value to `test.use` removed that marker from the captured output.
The [runner checks](../../tests/integration/fixture-runner.spec.ts) scan stdout
and stderr. This does not guarantee secrecy in native traces or other reporters.
Keep credentials out of project configuration; use `anonymousApi` when
credentials must be absent.

## Verification plan

**Original discovery plan.** No runtime code, installation, upstream scripts, local tests,
RED/GREEN results, typecheck, build, package smoke or measurements in discovery.
Before implementation, confirm each public boundary against its approved issue. For each behavior,
write one independent failing check, observe the intended RED, implement the
minimum, record the GREEN command and result, then take the next slice.

Use synthetic markers and two loopback origins A and B on ephemeral ports.
Observe requests at the receiving server, not via mocked Playwright internals.
Use per-test counters and synchronization rather than sleeps; clean up servers,
sockets and temporary consumers on failure. The checks below are not a batch of
tests to write in advance.

| Check | Public boundary and independent positive/negative evidence | Limit |
| --- | --- | --- |
| V1 | Pack with pnpm; install the tarball and exact peer in a clean consumer. Type-check public imports and declarations, resolve reporter subpath and bin when delivered. Test each proposed Node/peer pair. | Workspace resolution alone proves nothing about the tarball. |
| V2 | Through `ApiClient`, echo all five methods, encoded/repeated query, JSON, headers and 2xx/4xx/5xx. Gate the final response chunk: check finite `durationMs` includes the independently measured server hold interval, allowing for clock precision. Count exactly one reset request with runner retries off. Hold a response open to force a short explicit timeout; reject untrusted local TLS. Check sanitized errors and readable native responses. | No exact latency or error-string dependence. |
| V2a | Omit the request timeout under a shorter runner `actionTimeout`. Observe the options passed to the borrowed context's public request method: verify 30,000 ms, then repeat with a positive override. Forward both calls to the local server. | Checks the supplied budget without waiting 30 seconds or inspecting private timeout settings. |
| V3 | Borrow a clean context based at B with trusted A. A valid path reaches only A. Missing origin, absolute or scheme-relative URLs, backslashes, reserved header overrides and zero, negative or non-finite timeouts send nothing. A redirects to B: assert original 3xx, no second hit or credential. Caller can still use and dispose the context. | Does not certify caller credentials or network routing. |
| V4 | Run overlapping tests in at least two workers. Verify separate cookie round trips, bearer success, anonymous 401 and no cross-test state. Inject conflicting synthetic global/project/test and nested settings, including Basic credentials, seeded cookies and disabled TLS; require rejection before sending. Missing required configuration fails clearly. | Check server counts as well as responses; a final 401 can hide replay. |
| V5 | Retain a response across fixture teardown in a controlled consumer; body reads must reject after success and deliberate failure. Prove early response disposal leaves another response usable. Check setup failure and teardown errors separately. | Proves observable lifetime, not peak memory or crash cleanup. |
| V6 | Assert exact status (200 versus 201), header case, missing versus mismatch, valid draft-07 and formats, invalid schema, non-JSON, mismatch and unchanged input. Test finite positive duration budgets and strict equality failure using a known result, not a stopwatch race. Scan controlled output for markers. | Does not sanitize third-party output. |
| V7 | Run `reqshock init` in an empty target; check ACA files, ignored secrets, no install, build and run generated specs. Repeat against conflicts: nonzero exit and unchanged files. | No registry publication or external demo required. |
| V8 | Run the opt-in reporter across workers with duplicate operations, expected 401, expected failure, retry with different calls, skipped declaration, pre-call failure, interruption and missing metadata. Compare final groups to a hand-written table; check no raw markers, identifiers or percentages. | Unknown operations stay unknown. |
| V9 | Install and run in a clean environment without browser binaries, with empty isolated browser cache, browser downloads blocked and process execution observed. Check no browser download attempt, launch or remote connection. Run local GET/POST, invalid input, auth rejection, `--grep @contract`, and separate intentional schema failure. Require zero/nonzero exits respectively, with and without reporter. | Check installer and test run separately; no performance inference. |

## Impact on PRD and tickets

Traceability to the [MVP](../../prd/reqshock-mvp.md) and [tracker #1](https://github.com/RodrigoOBC/reqshock/issues/1).
The [architecture](../architecture.md) records the approved policies; the checks remain future work.

| Requirement / issue | Decision and evidence | Verification |
| --- | --- | --- |
| RQ-01 / #2 | Reuse the [peer's public exports][package]; implement one typed package and CLI packaging. Defer range claims. | V1, V9 |
| RQ-02 / #3 | Wrap [fetch][controls] and [response][response-doc]; add trusted origin, explicit policy, elapsed time and safe errors. | V2, V2a, V3, V5 |
| RQ-03 / #4 | Reuse [fixture lifetimes][order]; implement independent contexts and reject unsafe [inherited options][hook]. | V4, V5 |
| RQ-04 / #5 | Reuse native `expect`; add exact, schema and duration checks beyond [2xx][assert-doc]. | V6 |
| RQ-05 / #6 | Implement ACA generation and conflict preflight; reuse [Playwright CLI selection][cli] rather than generate a runner. | V1, V7, V9 |
| RQ-06 / #7 | Reuse [attempt annotations][annotations]; implement validated grouping and final attribution. Defer inventory. | V8, V9 |
| RQ-07 / #8 | Implement deterministic demo and CI gates around the [request-only path][request-test]. Defer external contract and matched vanilla performance measurements to release readiness. | V1–V9 |

### Approved decisions and remaining questions

The maintainer approved an explicit trusted `baseURL` for borrowed clients,
rejection of conflicting runner settings, anonymous sessions that retain only
their own cookies, and a 30-second request default with no zero override.
Separate declarations from invocations and use final Playwright outcomes.
Start validation with Node.js 24 LTS and `@playwright/test` 1.66.1.

Still open: package naming and the tested compatibility range. For reporting,
define when transport failures count as attempts, how to display interruption,
flaky results, expected failures and earlier-attempt-only operations, and how to
validate templates without admitting identifiers. [Worker index][worker-index]
can indicate no run, not whether a particular HTTP call occurred. Revisit pinned
evidence on upgrades. Discovery approval does not start issue #2.

[release]: https://github.com/microsoft/playwright/releases/tag/v1.66.1
[tag]: https://api.github.com/repos/microsoft/playwright/git/ref/tags/v1.66.1
[commit]: https://github.com/microsoft/playwright/commit/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd
[package]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-test/package.json#L1-L35
[api]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api-testing-js.md#L9-L21
[guide]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api-testing-js.md#L34-L76
[node-versions]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/intro-js.md#L303-L308
[changes]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/release-notes-js.md#L229-L235
[install]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/release-notes-js.md#L2521-L2531
[options]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api/class-apirequest.md#L9-L85
[cookies]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api/class-apirequestcontext.md#L5-L25
[dispose]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api/class-apirequestcontext.md#L316-L332
[response-doc]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api/class-apiresponse.md#L41-L90
[timing]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api/class-apiresponse.md#L120-L126
[assert-doc]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/api/class-apiresponseassertions.md#L96-L106
[extend]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-fixtures-js.md#L196-L198
[option-fixtures]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-fixtures-js.md#L462-L552
[reset-option]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-fixtures-js.md#L581-L625
[reset-impl]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/common/fixtures.ts#L167-L174
[auto-order]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-fixtures-js.md#L693-L705
[json-config]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/reporters/json.ts#L67-L86
[order]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-fixtures-js.md#L632-L644
[cli]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-cli-js.md#L88-L113
[test-timeout]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-timeouts-js.md#L10-L25
[test-retry]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/docs/src/test-retries-js.md#L47-L84
[auth]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/types/types.d.ts#L19748-L19801
[context]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/types/types.d.ts#L19925-L20968
[data]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/types/types.d.ts#L20215-L20234
[controls]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/types/types.d.ts#L20230-L20316
[url]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/isomorphic/urlMatch.ts#L289-L307
[new]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/client/fetch.ts#L74-L95
[verbs]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/client/fetch.ts#L150-L197
[encode]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/client/fetch.ts#L199-L232
[channel]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/client/fetch.ts#L271-L288
[response]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/client/fetch.ts#L347-L424
[precedence]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/client/timeoutSettings.ts#L79-L89
[create]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/dispatchers/playwrightDispatcher.ts#L87-L92
[dispatch]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/dispatchers/networkDispatchers.ts#L230-L250
[release-body]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L162-L195
[prepare]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L197-L246
[store]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L247-L262
[send-cookies]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L291-L299
[retry]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L301-L327
[node]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L329-L362
[receive]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L438-L453
[redirect]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L453-L511
[challenge]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L513-L522
[buffer]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L525-L594
[logs]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L655-L659
[jar]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L750-L819
[setter]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright-core/src/server/fetch.ts#L880-L886
[hook]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/index.ts#L144-L149
[fixture]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/index.ts#L190-L204
[launch]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/index.ts#L237-L256
[sources]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/index.ts#L263-L289
[merge]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/index.ts#L290-L380
[timeouts]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/index.ts#L382-L396
[worker]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/worker/workerMain.ts#L398-L451
[runner]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/worker/fixtureRunner.ts#L109-L173
[matcher]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/matchers/matchers.ts#L469-L494
[results]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/src/runner/dispatcher.ts#L359-L388
[reporter]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L147-L167
[events]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L216-L228
[outcome]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L460-L483
[id]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L504-L521
[annotations]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L625-L645
[attempt]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L711-L727
[worker-index]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/packages/playwright/types/testReporter.d.ts#L745-L750
[smoke]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L32-L55
[timeout-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L69-L75
[redirect-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L77-L113
[auth-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L136-L222
[tls-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L266-L280
[base-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L361-L373
[abort]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L420-L454
[strings]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L488-L525
[zero]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L607-L618
[reset]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L721-L750
[status-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch.spec.ts#L799-L821
[cookie-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch-cookie.spec.ts#L117-L166
[state-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/global-fetch-cookie.spec.ts#L638-L681
[header-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/library/browsercontext-fetch.spec.ts#L801-L830
[request-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/playwright-test/playwright.fetch.spec.ts#L19-L52
[teardown]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/playwright-test/fixtures.spec.ts#L496-L524
[declarations]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/playwright-test/reporter.spec.ts#L608-L704
[report-test]: https://github.com/microsoft/playwright/blob/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd/tests/playwright-test/reporter.spec.ts#L732-L766
