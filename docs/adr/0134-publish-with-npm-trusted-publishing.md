# ADR 0134: Publish with npm trusted publishing

- **Status**: Proposed, 2026-12-27.
- **Follows**: [ADR 0005](0005-automated-release-and-semantic-versioning.md), which it replaces for npm authentication, and [ADR 0132](0132-rename-to-agents-universe.md), which renamed the package to `agents-universe`.

## Context

Releases used a stored `NPM_TOKEN`: a long-lived secret that can publish from anywhere. With npm trusted publishing, npm accepts a publish from one named GitHub Actions workflow, proved by a short-lived OIDC identity. It needs npm CLI 11.5.1 or newer and Node 22.14 or newer. `@semantic-release/npm` 12 brings npm 10 and cannot do it; 13 can.

## Decision

1. The release publishes `agents-universe` with trusted publishing. The workflow holds no npm token.
2. `semantic-release` 25, `@semantic-release/npm` 13 and `@semantic-release/github` 12, all from the lockfile. The workflow downloads no release tool.
3. No npm cache in the release build, as npm advises. No `registry-url` in `actions/setup-node`: the `.npmrc` it writes gets in the way.
4. Only the release job has `id-token: write` and write access to the repository.
5. The workflow filename `release.yml` and `repository.url` in `package.json` must stay exactly as registered.
6. The first release after 0.15.0 is very large (about 323,000 bytes of notes). The release commit message therefore holds no notes, a GitHub release body over 120,000 characters becomes a link to `CHANGELOG.md`, and released pull requests and issues get no comment or label.

`semantic-release` 26 is not used: it needs Node 26.13 or newer, and this project is on Node 24.

## Release day, for the maintainer, in this order

1. On npmjs.com: `agents-universe` > Settings > Trusted Publisher > GitHub Actions.
2. Organization or user `NeoAnthropocene`, repository `agents-universe`, workflow filename `release.yml`, environment empty, tick `npm publish`.
3. Within 2 days, merge `dev` into `main`. npm drops a new trusted publisher that has no successful publish in that time.
4. After the first release works:
   - set Publishing access to "Require two-factor authentication and disallow tokens";
   - delete the `NPM_TOKEN` repository secret and the npm token;
   - deprecate `agents-united` with a pointer to `agents-universe`.

## Consequences

- No publishing secret is stored, and npm adds provenance by itself.
- If the npm link is missing, expired or names another workflow, the release fails safely: the npm plugin asks npm before any commit, tag or publish. Fix the link and run the Release workflow again.
- **One mistake is found too late:** a link without the tick at `npm publish`. That right is used only at the end, when the release commit and the tag are already on `main`. Another run then finds nothing to release. Way back, not tried: make the link again with the tick, delete the tag of that version, and run the Release workflow again. The changelog then holds the entry twice.
- Renaming `release.yml`, or moving the repository, needs the link made again.
