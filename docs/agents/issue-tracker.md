# Issue tracker

GitHub Issues is the source of work items for [RodrigoOBC/reqshock](https://github.com/RodrigoOBC/reqshock/issues).

## Read and identify work

- Verify the current repository and target before using any issue or PR command. Never use the upstream Playwright or skills repositories as the tracker.
- Use the issue reference supplied by the maintainer, a branch/commit/PR reference that is unambiguous, or ask for the originating issue. The MVP tracker is #1; individual delivery issues carry acceptance criteria and dependencies.
- Fetch the originating issue and linked spec read-only. For example:
  ```sh
  gh issue view 2 --repo RodrigoOBC/reqshock --json number,title,body,state,url
  ```
- A connected GitHub reader can be used instead of `gh` if available. The issue plus its linked PRD and architecture govern scope. When they contradict, surface the discrepancy rather than inventing requirements.
- For code-review, use the confirmed PR target branch or specified commit as the fixed point. Report a missing spec explicitly.

## Write authorization

GitHub Issues may be created, changed or closed only when the maintainer requests that action. Review is read-only by default. Do not create issues, post PR comments, submit reviews, edit labels, merge, or publish as a side effect. PRs are not a separate issue-triage surface by default. Preserve existing issues, dependencies, and documented design decisions.
