# ReqShock ⚡ — MVP Product Requirements

**Status:** Pre-alpha. The [package foundation](../README.md#verify-the-foundation) follows the approved [issue #9 discovery decisions](../docs/research/playwright-api-engine.md#approved-decisions-and-remaining-questions). No release or claim of measured performance.

## TL;DR

ReqShock is a TypeScript framework for REST API automation, using Playwright Test and its HTTP request context as the execution engine. It packages proven API Client Architecture (ACA) patterns as reusable library behavior plus scaffolding, so teams can concentrate on test intent and contracts rather than rebuilding an infrastructure layer for every project.

## Goals

### Product and user goals

- Enable a new user to generate a working API-only suite with one CLI initialization command, following documented prerequisites.
- Make an existing Playwright API suite adopt individual helpers without a wholesale migration.
- Supply useful HTTP and JSON Schema assertions, isolated authentication, and explicit failure diagnostics.
- Demonstrate a clean ACA structure and meaningful positive, negative and contract scenarios against a deterministic local REST API.
- Provide observable API operation execution and a reproducible CI example without downloading browser binaries.

### Non-goals

No full Playwright fork or custom test runner; no browser automation, UI, desktop/mobile, GraphQL, gRPC, WebSocket, load/stress testing, AI generation, hosted service, database, telemetry, or automatic discovery/testing of arbitrary APIs. No OpenAPI import, exhaustive coverage, generated contracts or SpecShock integration in the first release. No speed advantage claim without measurement.

## User stories

- As a QA automation engineer, I want a generated ACA structure so I can implement scenarios instead of duplicating infrastructure.
- As a developer, I want to keep Playwright fixtures, configuration, assertions and parallel workers when adopting API helpers.
- As a QA engineer, I want separate authenticated and unauthenticated sessions to verify documented access rules independently.
- As a QA engineer, I want schema errors that identify the mismatched field without leaking secrets.
- As a maintainer, I want an execution report by explicit method and route template so I can see which cases exercised the intended operations.
- As a CI maintainer, I want an API-only command and ordinary Playwright exit codes so a failing suite blocks delivery.

## Functional requirements

| ID | Priority | Requirement | Acceptance |
| --- | --- | --- | --- |
| RQ-01 | Must | Installable, typed library with Playwright Test as a compatible peer dependency; CLI in same package. | Build/package dry run and install the packed tarball into a clean consumer; imports resolve and declarations type-check on documented supported Node/Playwright versions. No browser download or launch required. |
| RQ-02 | Must | Reusable HTTP client backed by `APIRequestContext`; GET, POST, PUT, PATCH, DELETE, query parameters, JSON bodies and headers. Require an explicit trusted `baseURL` even for borrowed contexts. Default request timeout: 30,000 ms; only finite positive overrides. For borrowed contexts, the caller is responsible for routing (DNS, proxy, `Host`), credentials and TLS settings. ReqShock guarantees TLS verification and credential isolation only for contexts it manages (RQ-03). | Local tests demonstrate request fidelity, 2xx/3xx/4xx/5xx responses, measured elapsed time, sanitized transport errors and no hidden transport retries. Reject unsafe targets and zero timeout before sending. Validate the absolute URL against the trusted origin before passing it to Playwright. Never follow redirects or dispose borrowed contexts. In a controlled test with two loopback origins, borrow a clean context based at B and trust A. Verify that only A receives the request. |
| RQ-03 | Must | Separate per-test API and anonymous fixtures with optional explicit bearer auth for the API fixture only. The anonymous context may retain its own response cookies but never inherits cookies or credentials. | Two concurrent tests cannot share cookies. Verify authenticated success and anonymous rejection. Reject missing required settings and conflicting inherited runner configuration before sending. Dispose owned contexts after success and failure. |
| RQ-04 | Must | Assertions for exact status, header, JSON schema and optional wall-clock duration threshold. | Positive and negative controls prove failures; AJV supports JSON Schema draft-07 and standard formats, with strict, non-mutating validation. Invalid schema, non-JSON and mismatch are distinguishable. No raw secret-bearing values printed. |
| RQ-05 | Must | CLI `reqshock init` creates an ACA starter in an empty destination. | Folders/files for configuration, clients, builders, fixtures, assertions, schemas and resource/method specs; .env.example and .gitignore; setup instructions. Existing files never silently overwritten. The generated suite builds and runs against the bundled deterministic demo target. |
| RQ-06 | Must | Opt-in operation summary using explicit HTTP method + route template. Track declarations separately from actual invocations. | Group final Playwright test outcomes by operation without double-counting retries. Distinguish passed, failed, skipped and not executed; a declaration alone never proves execution. Preserve runner exit status. No raw URLs, query strings, payloads, tokens, user identifiers, coverage claims or percentages. |
| RQ-07 | Must | Reproducible demo, quality gate, documentation and package candidate. | Local mock fixture/demo server with predictable behavior, GET/POST success, schema failure control, invalid input and auth rejection; full tests and typecheck in CI without browser install. Include FARM Task Lab as optional external example after verifying its actual contract. |
| RQ-08 | Later | Import OpenAPI and map covered/uncovered operations; integrate SpecShock change-to-test reports. | Separate design and acceptance criteria after MVP. |

## User experience

1. A user installs a supported Node.js LTS and pnpm. Once a package exists, they initialize a directory using the documented CLI command (locally install a tarball for pre-release testing).
2. The scaffold describes local demo startup and how to set the API base URL and optional token via the centralized settings module. It never writes live credentials.
3. A developer implements a resource-specific client, reusable schema, fixture or builder as needed. The spec uses those abstractions and assertions only, not raw HTTP calls.
4. They run `pnpm exec playwright test`, or filter confirmation scenarios with `--grep @contract`. A passing test checks the documented status, structure and meaningful behavior; negative flows use functional tests.
5. The Playwright runner preserves familiar results, exit status and selective execution. The additional report explains operation-level execution without claiming full coverage. A malformed response, schema mismatch, timeout or missing setting yields a clear failure.
6. The team adds CI, reruns scenarios in parallel with independent data and uses the same framework for another API.

## Narrative

A QA engineer joining a service team already understands Playwright and TypeScript. The service has a basic GET list and POST creation contract, but its automated tests repeatedly construct requests, parse responses and duplicate authentication. ReqShock supplies the common behavior without deciding the domain's expected status codes or fields. The engineer scaffolds a suite, adds a resource client and a schema based on the actual service specification, then creates focused confirmation and alternate-flow tests. The CI runner executes them without browser binaries. On a breaking schema change, the assertion reports the failing schema path; the operation summary identifies which tests exercised the route. The engineer can maintain the suite rather than reverse engineer a failure from raw request dumps. A subsequent service can reuse the same framework instead of cloning the entire first project.

## Success metrics and release gate

- Initial scaffold works from a clean consumer installation with documented prerequisites and no manual source repair.
- Package and types resolve from a packed tarball, not only the workspace.
- Positive and intentionally failing checks demonstrate each assertion and the runner's nonzero failure exit code.
- Browser-free local and CI runs pass; test isolation is exercised with at least two workers.
- Compare fresh setup time, example suite duration and peak runner memory with vanilla Playwright on the same local server, Node version, dependency cache, worker count and comparable tests. Publish method and results; improvement is a hypothesis, not a release promise.
- No secret exposure in ReqShock-controlled errors and operation reports (verified with synthetic marker values). No opt-in usage telemetry needed.

## Technical considerations

Start validation with Node.js 24 LTS and `@playwright/test` 1.66.1, using TypeScript, pnpm, `APIRequestContext` and AJV. These are initial validation targets, not a compatibility claim. Lock reproducible development dependencies and declare only tested peer ranges. One npm package and CLI initially; no server-side ReqShock service. Use native Playwright scheduling, hooks, filtering, and reporting; avoid wrappers that duplicate its runner. For the package name, verify availability/ownership before any publish; choose a scoped name if necessary.

See [architecture and proposed public API](../docs/architecture.md). Limit framework logs to safe metadata, keep configuration and credentials local, disable trace artifacts in the generated API project by default and document that user-supplied reporters, traces and assertions can still expose data.

## Milestones and sequencing

One maintainer, assisted by AI and with independent human verification. Estimate 2–4 weeks part-time after agreement on the public interface (not a deadline).

0. [Playwright discovery](../docs/research/playwright-api-engine.md) reviewed and design decisions approved. Implementation is a separate step.
1. Package foundation and deterministic test server (RQ-01).
2. HTTP client, isolation and auth fixtures (RQ-02, RQ-03).
3. Assertions and contract validation (RQ-04).
4. Scaffold and operation report (RQ-05, RQ-06).
5. Clean-consumer/demo validation, performance baseline and release readiness (RQ-07).

MVP acceptance requires all Must requirements to pass. Publishing to npm or tagging a public release is a separate maintainer decision.

## Open questions

- Confirm public naming and establish the supported Node/Playwright range through clean-consumer validation.
- Decide package name and version policy after registry checks.
- Expand authentication strategies and OpenAPI dialects only from demonstrated user needs.

*Created with [ChatPRD](https://www.chatprd.ai/?utm_source=agent-plugin&utm_medium=doc)*
