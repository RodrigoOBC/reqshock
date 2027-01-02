# ReqShock context

- [Discovery #9](docs/research/playwright-api-engine.md) reviewed and merged in PR #11. Recheck pinned evidence before changing the Playwright peer.
- [Foundation #2](https://github.com/RodrigoOBC/reqshock/issues/2): one private ESM package named `reqshock` for local testing. The loopback API belongs to tests, not the package.
- See [verification and route contracts](README.md#verify-the-foundation). Do not infer support for other versions. A registry lookup did not establish name ownership; verify again before any separately authorized publication.
- [HTTP client #3](README.md#send-an-http-request): `ApiClient` and the `ApiResult` type join native `expect`. Keep the [borrowed-context trust boundary](docs/architecture.md#destination-and-request-policy) distinct from fixture-owned isolation in #4. Caller-supplied route templates are metadata only; reporter safety rules remain open.
