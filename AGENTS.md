# ReqShock agent instructions

ReqShock is an API-first TypeScript extension of Playwright Test, not a fork. Preserve the MVP scope in `prd/reqshock-mvp.md` and the proposed architecture in `docs/architecture.md`.

## Upstream discovery gate

Before implementing the foundation or designing/updating a Playwright-dependent feature, review `docs/research/playwright-api-engine.md` for the relevant pinned version. When research is missing, stale, or does not cover the decision, explicitly invoke the project skill `playwright-api-reverse-engineering` from `.agents/skills/playwright-api-reverse-engineering/SKILL.md`.

Complete the research issue and obtain maintainer review before starting the MVP implementation. Do not copy the Playwright source or use internal/private APIs as production dependencies. Reuse supported public APIs and only build ReqShock-specific behavior where it adds value. Do not alter upstream or silently expand the MVP to browsers or unrelated protocols.

## Documentation is part of Done

Every change must include an accurate description of what changed and why. No feature, bug fix, public API change, configuration change, or behavior change is complete until the affected documentation is updated **in the same pull request**, alongside its implementation and tests. Document the observable contract, not internal mechanics. Pure non-behavioral refactors or formatting-only changes must explain why no existing user-facing page changes in the PR; do not create redundant documents.

Before creating, reviewing, or updating developer-facing documentation, explicitly use the `documentation-writer` skill restored from `skills-lock.json`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the verified restore command and documentation standards. Use the approved issue and existing documentation structure as context; plan new documentation outlines during design review. Do not let routine documentation updates drift into a separate task.

- Write public documentation and source comments in English.
- Write concise TSDoc/JSDoc on every new or changed public export, describing purpose, parameters/defaults, result, errors, lifecycle and example when relevant. Explain non-obvious decisions or invariants in internal comments, never restate obvious code.
- Maintain the API reference, CLI/configuration docs, tutorials, architecture and migration notes where the change affects them. Mark proposed, experimental or unimplemented functionality explicitly.
- Type-check and run affected examples against the real implementation in a deterministic local environment when code exists; report unverified examples instead of claiming success. Check Markdown links and supported versions.
- Review the documentation with the code and tests before opening a PR; the PR checklist requires documentation changes or a concrete no-impact explanation.

## Context and quality

Read and maintain concise `CONTEXT.md` once implementation begins; record important confirmed decisions, open questions and pointers, not secrets or duplicated PRD contents. Use pnpm, independent tests, a deterministic local API and explicit contracts. Never commit credentials, auth state, raw request artifacts, external source clones or tokens. Keep human review and CI verification explicit. No release or npm publication without maintainer approval.
