# ReqShock ⚡

> Shock your APIs. Trust your tests.

An open-source, API-first testing framework powered by Playwright, built for scalable, maintainable, and reliable REST API testing with TypeScript.

**Status: planning / pre-alpha.** No installable package or implemented API is available yet.

## Why ReqShock?

Playwright already supports HTTP-only tests. ReqShock will build on that capability rather than maintain a fork. The goal is to make a reusable, structured API test suite easier to start, extend, and diagnose:

- API Client Architecture (ACA) with clean specs, clients, fixtures, builders, assertions and schemas.
- Browser-free execution for REST tests using the existing Playwright test runner.
- Typed HTTP helpers, isolated authenticated and anonymous sessions, and explicit assertions.
- JSON Schema contract checks with actionable validation errors.
- A CLI to scaffold a working suite without repeating boilerplate.

## Roadmap

0. Reverse-engineer the API-only parts of Playwright using the [project skill](.agents/skills/playwright-api-reverse-engineering/SKILL.md) and review the findings.
1. Core package and isolated HTTP client.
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
