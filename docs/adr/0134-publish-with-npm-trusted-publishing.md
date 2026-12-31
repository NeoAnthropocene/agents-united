# ADR 0134: Publish with npm trusted publishing, staged for approval

- **Status**: Proposed, 2026-12-27.
- **Follows**: [ADR 0005](0005-automated-release-and-semantic-versioning.md), which it replaces for npm authentication, and [ADR 0132](0132-rename-to-agents-universe.md), which renamed the package to `agents-universe`.

## Context

Releases used a stored `NPM_TOKEN`: a long-lived secret that can publish from anywhere. With npm trusted publishing, npm accepts a publish from one named GitHub Actions workflow, proved by a short-lived OIDC identity. It needs Node 22.14 or newer, and npm CLI 11.5.1 or newer (11.15.0 for staging). `@semantic-release/npm` 12 brings npm 10 and cannot do it; 13 can.

The maintainer decided that every version also waits on npm for their approval (staged publishing).

## Decision

1. The release stages `agents-universe` with trusted publishing; the maintainer approves it on npm. The workflow holds no npm token.
2. `semantic-release` 25, `@semantic-release/npm` 13 and `@semantic-release/github` 12, all from the lockfile. The workflow downloads no release tool.
3. No npm cache in the release build, as npm advises; `package-manager-cache: false` keeps `actions/setup-node` from switching one on by itself. No `registry-url` in `actions/setup-node`: the `.npmrc` it writes gets in the way.
4. Only the release job has `id-token: write` and write access to the repository.
5. The workflow filename `release.yml` and `repository.url` in `package.json` must stay exactly as registered.
6. The first release after 0.15.0 is very large (about 323,000 bytes of notes). The release commit message therefore holds no notes, a GitHub release body over 120,000 characters becomes a link to `CHANGELOG.md`, and released pull requests and issues get no comment or label.
7. Staging is done by `@semantic-release/exec` (`npm stage publish`), because `@semantic-release/npm` cannot stage yet ([semantic-release/npm#1160](https://github.com/semantic-release/npm/issues/1160)). That plugin only writes the version (`npmPublish: false`), so it no longer checks the npm link: `scripts/check-npm-link.mjs` does, before any commit or tag.

8. The first release under the new name is **0.15.1**, the maintainer's choice of 2026-12-31. For this one release every kind of change counted as a patch in `.releaserc.json`; without that, two breaking changes would have made it 1.0.0. Since then `breaking`, `feat`, `release` and `Release` are minor again: until 1.0.0 a breaking change is a minor release.
9. Every outside action in the workflows is fixed to one full commit, with its version beside it. A tag such as `v7` can be moved by its owner; a commit cannot.

`semantic-release` 26 is not used: it needs Node 26.13 or newer, and this project is on Node 24.

## Release day, for the maintainer, in this order

1. On npmjs.com: `agents-universe` > Settings > Trusted Publisher > GitHub Actions.
2. Organization or user `NeoAnthropocene`, repository `agents-universe`, workflow filename `release.yml`, environment empty. Do **not** tick `npm publish`; `npm stage publish` is always allowed.
3. Publishing access: "Require two-factor authentication and disallow bypass 2fa tokens". This can be set right away.
4. Within 2 days, merge `dev` into `main`.
5. After the release run, on npmjs.com open Staged Packages, review the version and Approve it with 2FA. Do this within the 2 days too: npm drops a new trusted publisher without a first successful publish, and its page does not say whether staging counts.
6. After the first version is live: delete the `NPM_TOKEN` repository secret and the npm token, and deprecate `agents-united` with a pointer to `agents-universe`.

**Done on 2026-12-31:** version 0.15.1 was staged at 10:10 UTC and is public since 10:18 UTC. The published package has the checksum of the release log, a verified signature and a provenance statement, and the sync to `dev` ran by itself.

## Consequences

- No publishing secret is stored, the workflow cannot publish a version by itself, and npm adds provenance.
- If the npm link is missing, expired or names another workflow, the release fails safely: the check asks npm before any commit, tag or publish. Fix the link and run the Release workflow again.
- **What can still fail after the tag** is the staging step itself, for example with npm down. Another run then finds nothing to release. Way back, not tried: delete the tag of that version and run the Release workflow again. The changelog then holds the entry twice.
- The GitHub release appears before the version is live on npm, until it is approved. A rejected version leaves a gap in the npm versions.
- Renaming `release.yml`, or moving the repository, needs the link made again.
