# ReqShock context

- [Discovery #9](docs/research/playwright-api-engine.md) reviewed and merged in PR #11. Recheck pinned evidence before changing the Playwright peer.
- [Foundation #2](https://github.com/RodrigoOBC/reqshock/issues/2): one private ESM package named `reqshock` for local testing. The loopback API belongs to tests, not the package.
- See [verification and route contracts](README.md#verify-the-foundation). Do not infer support for other versions. A registry lookup did not establish name ownership; verify again before any separately authorized publication.
- [HTTP client #3](README.md#send-an-http-request): the [borrowed-context trust boundary](docs/architecture.md#destination-and-request-policy) differs from fixture-owned isolation. Route templates are metadata only; reporter safety rules remain open.
- [Fixtures #4](README.md#use-isolated-api-fixtures): `test` and `ReqShockOptions` add per-attempt `api` and `anonymousApi`. Require explicit origin, prefer test-scoped bearer settings and keep credentials out of [reporter-visible configuration](docs/research/playwright-api-engine.md#fixture-option-checks-for-issue-4).
