# 151. The version lives in the Git tag and on npm, not in the repository

**Status:** Accepted, 2026-12-31, by the maintainer. Changes [ADR 0005](0005-automated-release-and-semantic-versioning.md) and [ADR 0134](0134-publish-with-npm-trusted-publishing.md).

## Context

The release committed the new version and `CHANGELOG.md` to `main`. `dev` lacked that commit, so a second workflow pushed `main` back into `dev`. That push went around the protection of `dev` and needed `SYNC_TOKEN`, a personal access token with write access that expires.

The version in the repository served nobody: semantic-release reads the last version from the Git tags, npm holds the released one, and the program only displays it. semantic-release itself advises against committing during a release.

## Decision

1. The release commits nothing. `@semantic-release/git` and `@semantic-release/changelog` are removed.
2. `package.json` and the lockfile always say `0.0.0-from-source`. `@semantic-release/npm` writes the real version into the working copy of the release job only, and that copy goes to npm.
3. `sync-main-to-dev.yml` is removed, and with it the need for `SYNC_TOKEN`.
4. The release notes are on the GitHub releases page. `CHANGELOG.md` ends with 0.15.1. Notes over GitHub's limit are cut, with a link to all changes.
5. The release pull request from `dev` to `main` is merged with a merge commit, never squashed.
6. CI also tests a pull request from `main` to `dev`, which now only brings a hotfix.

## Consequences

- One strong token and one way around the protection of `dev` less. The tag names the exact commit that was tested.
- A checkout shows `agents-universe/0.0.0-from-source`. A bug report from a checkout needs the commit, not the version.
- After a hotfix on `main`, someone has to open the pull request to `dev`.
- A squashed release pull request is no longer repaired by the sync: the next one gets conflicts.
- Release notes need GitHub; they are not in a clone after 0.15.1.
- The maintainer can choose a smaller step for one release. `.releaserc.json` then names the subject of that one feature, as it does for the change released as 0.16.1. Every other feature still makes a minor release, and nothing has to be changed back.
