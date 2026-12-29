# ReqShock agent instructions

ReqShock is an API-first TypeScript extension of Playwright Test, not a fork. Preserve the MVP scope in `prd/reqshock-mvp.md` and the proposed architecture in `docs/architecture.md`.

## Upstream discovery gate

Before implementing the foundation or designing/updating a Playwright-dependent feature, review `docs/research/playwright-api-engine.md` for the relevant pinned version. When research is missing, stale, or does not cover the decision, explicitly invoke the project skill `playwright-api-reverse-engineering` from `.agents/skills/playwright-api-reverse-engineering/SKILL.md`.

Complete the research issue and obtain maintainer review before starting the MVP implementation. Do not copy the Playwright source or use internal/private APIs as production dependencies. Reuse supported public APIs and only build ReqShock-specific behavior where it adds value. Do not alter upstream or silently expand the MVP to browsers or unrelated protocols.

## Context and quality

Read and maintain concise `CONTEXT.md` once implementation begins; record important confirmed decisions, open questions and pointers, not secrets or duplicated PRD contents. Use pnpm, independent tests, a deterministic local API and explicit contracts. Never commit credentials, auth state, raw request artifacts, external source clones or tokens. Keep human review and CI verification explicit. No release or npm publication without maintainer approval.
