# ReqShock ⚡

> Shock your APIs. Trust your tests.

An open-source, API-first testing framework powered by Playwright, built for scalable, maintainable, and reliable REST API testing with TypeScript.

**Pre-alpha, local package only.** The ESM package re-exports Playwright Test's
native `expect` with its types. There is no npm release. The HTTP client,
fixtures, custom assertions, CLI and reporter are not implemented yet.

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
and Node.js. Use `pnpm pack` to keep a tarball for local use.

The only public import is `import { expect } from 'reqshock'`.
`expect<T>(actual: T, messageOrOptions?: string | { message?: string })`
returns Playwright's [native matchers](https://playwright.dev/docs/test-assertions)
for `T`. Hard assertions throw or reject on mismatch. Await asynchronous matchers.

### Local HTTP test API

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
| `/protected` | 200 `{"ok":true}` with `Authorization: Bearer test-only`; otherwise 401 `{"error":"unauthorized"}`. |
| `/slow` | Sends 200 headers immediately. `api.releaseSlow()` releases the `{"ok":true}` body for this server's pending and future requests. |
| `/redirect` | 302 with `Location: /json`. Use `maxRedirects: 0` to observe it. |
| `/text` | 200 `text/plain` with body `not JSON`. |

## Roadmap

0. [Playwright API discovery](docs/research/playwright-api-engine.md) reviewed.
1. Package foundation and local test API implemented. HTTP client next.
2. Fixtures and API assertions, including JSON Schema validation.
3. ACA CLI scaffold.
4. API operation execution report and browser-free CI validation.
5. Release candidate (documentation evolves with every change).

Full OpenAPI coverage and integration with [SpecShock](https://github.com/RodrigoOBC/specshock) are future work, not prerequisites for the MVP.

## Design

- [Product requirements](prd/reqshock-mvp.md)
- [Architecture and proposed public API](docs/architecture.md)
- [Issue backlog](https://github.com/RodrigoOBC/reqshock/issues)

All examples in the design documents are proposed interfaces, not working code.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for project skill setup and the mandatory same-PR documentation policy.

## License

[MIT](LICENSE).
