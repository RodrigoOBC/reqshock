# Contributing to ReqShock

ReqShock follows GitHub Flow: small, focused changes on short-lived branches, human review and CI before merging. See the [MVP requirements](prd/reqshock-mvp.md), [architecture](docs/architecture.md) and [agent instructions](AGENTS.md).

## Restore project skills

Use a Node.js version supported by the Skills CLI (22.20+ for the pinned release). From the repository root:

```sh
npx --yes skills@1.13.1 install --frozen-lockfile --agent opencode --no-telemetry
```

This restores the three reviewed third-party skills into `.agents/skills/` from the tracked lockfile:

- [documentation-writer](https://github.com/github/awesome-copilot/blob/ea868734db309b254d2aad21a2e6bc04b71f2304/skills/documentation-writer/SKILL.md)
- [tdd](https://github.com/mattpocock/skills/blob/558baad362af1352fb24c7998d758ba15ed8d581/skills/engineering/tdd/SKILL.md)
- [code-review](https://github.com/mattpocock/skills/blob/558baad362af1352fb24c7998d758ba15ed8d581/skills/engineering/code-review/SKILL.md)

Their installed copies are ignored, while the ReqShock-authored reverse-engineering skill remains tracked. Do not update the lock automatically or bypass its integrity checks. Review the source and lock diff before changing versions. The REST and HTTP tests use pnpm; this command is specifically the pinned skills installer.

## OpenCode workflow

From the repository root, restore the locked skills and select the `framework-engineer` primary agent in OpenCode. Its project definition is [`.opencode/agents/framework-engineer.md`](.opencode/agents/framework-engineer.md). It uses the session's selected model; no provider, model or reasoning tier is hardcoded.

For the first task, ask it to work on GitHub issue #9 (upstream discovery only). After the maintainer reviews the research, it can implement approved issues one by one. The agent uses the quality gates below, including independent code review before a code PR.

## Test-driven implementation and review

- Read the originating issue, relevant documentation, and approved acceptance criteria.
- Use `tdd` for behavior changes. Agree on the public test boundary before the first failing test. Iterate in small red/green slices using independent expectations and a deterministic local server; keep external services and real credentials out of default tests. Save actual test results. Non-runtime changes require appropriate non-runtime verification instead.
- Use `code-review` before opening or updating a code PR. Confirm the target base branch and review the diff against it. Check both repository standards and the issue/specification independently; documentation must be reviewed too. Resolve blockers and rerun affected checks. If an independent review or a spec cannot be obtained, explicitly report the gap.
- Do not treat AI review as human approval; the maintainer still reviews and controls merges.

## Documentation standard

Documentation is mandatory, not a final release task. Follow the same-change principle used in [Playwright's contribution guide](https://github.com/microsoft/playwright/blob/main/CONTRIBUTING.md#write-documentation).

| Change | Documentation that must be reviewed/updated |
| --- | --- |
| Public exported class, method, function or type | TSDoc/JSDoc and the API reference: signature, types, options/defaults, outcome, expected errors, usage and lifecycle where relevant |
| CLI, installation, configuration or auth | A task-oriented guide with prerequisites, commands, safe configuration and expected result |
| Behavior, fixes or breaking changes | Affected guides and reference, migration/release notes when applicable, clear upgrade or compatibility implications |
| Architecture or important design invariant | Architecture documentation/decision record, focused comments where the code alone does not explain why |
| Internal-only refactor, test or formatting change | Document the purpose and verification in the PR; explain if user-facing docs are unaffected |

Use the documentation-writer skill to distinguish learning tutorials, task-oriented recipes, precise technical reference and design explanations. Create only the relevant sections; do not duplicate a fact in multiple pages without a reason. Use English consistently. Plan new document outlines during the issue/design review, use the agreed structure for routine updates. Never claim that proposed examples are executable.

For public code, document useful contracts, defaults and failure behavior rather than commenting every line. Keep secret values and raw request information out of docs and examples. Verify snippets by compiling/running them against the implemented package and the deterministic test API; check links. If verification is blocked, state what was not verified in the PR and mark the example accordingly.

## Definition of Done

- Scope matches the approved issue; behavior changes have verified TDD evidence and relevant tests.
- Code review has considered standards and the originating specification; blockers are resolved and limitations reported.
- Every change is described in the PR; affected docs and examples are updated in that same PR.
- New or changed public interfaces have accurate source documentation and reference entries.
- Examples and quality checks are verified; any remaining limitations are explicit.
- No credentials or sensitive artifacts are included and no release is published without maintainer approval.

Do not approve a PR with undocumented public/API behavior, even when automated tests pass. Documentation changes alone do not require redundant source edits.
