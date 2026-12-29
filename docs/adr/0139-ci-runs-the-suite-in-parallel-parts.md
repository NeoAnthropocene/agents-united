# ADR 0139: CI runs the test suite in parallel parts

- **Status**: Proposed, 2026-12-29.
- **Follows**: [ADR 0134](0134-publish-with-npm-trusted-publishing.md), whose release job stays as it is apart from the tests.

## Context

Measured from the 598 CI runs since 2026-11-28:

- The suite is over 95 percent of the job. The median is 14 minutes, with up to 22 on 2026-12-29.
- 20 files take half of the test time, and 335 files together about one minute. The 57 factory files take 46 percent.
- 463 of 548 test files read repository files as text. Vitest's `--changed` follows imports, so it cannot select safely.
- `dev` was red 8 times after a merge, so the run after a merge stays.
- The 443 files under 5 seconds would have flagged 46 of the 49 runs with failed tests.

A release also ran the suite twice on `main`: once in CI and once in the release job.

## Decision

1. Every pull request runs all tests. No test is selected or dropped in CI.
2. `.github/workflows/tests.yml` holds the suite: one job for the type check and the conformance files, and six jobs that each run one sixth of the test files (`--shard`).
3. The job `test` in `ci.yml` is the required check. It runs even when a part failed, and passes only when all parts passed, because GitHub counts a skipped job as passed. The automated sync pull request from `main` to `dev` is skipped as before.
4. `release.yml` calls the same suite and releases only after it passed. `ci.yml` no longer runs on a push to `main`.
5. A new push to a pull request cancels its older run. Runs on `dev` are not cancelled.
6. `npm run test:quick` is a local check before a push. It runs every file that is not in `tests/slow-test-files.json`, and each slow file that is changed or names a changed file. A name that more than six slow files hold is not used.

## Consequences

- The first run of the pull request took 4 minutes from start to end, with the slowest part at 195 seconds.
- A run uses six of the 20 parallel jobs of the free plan for the parts, and one more for the type check.
- One slow file (191 seconds) is the lower bound for the time of a part.
- The required check name `test` must not be renamed.
- The slow list can go stale. That only makes the quick check slower, or lets it leave out a little more or less; CI still runs everything.
- A green `test:quick` is a guess, not a gate.
- The release run now restores the npm cache in its test jobs. The release job, which builds and stages the package, still has no cache.
