# Tested-Pins Kinds Reference

Each entry in `registry/tested-pins.json` uses one of six `kind` values. Always read upstream metadata as data; never execute downloaded code.

## Summary by kind

The npm and PyPI age limits below apply unless the policy replaces `minAgeDays` with `track: "latest"` and records the decision in `decided` (see [controls](controls.md)). In that case pin the newest release at each review, regardless of age. ADR 0090 covers `comfy-mcp` only. Keep the 14-day minimum for `comfy-cli`.

| Kind | Upstream source (latest & date) | Pinned field | Cadence & minimum age | Newer check |
| --- | --- | --- | --- | --- |
| `npm` | `https://registry.npmjs.org/<name>` (`dist-tags.latest`, `time[<ver>]`; URL-encode `@scope/pkg`) | `pin.version` | Weekly, `minAgeDays` >= 14 or recorded `track: "latest"` | `latest !== pin.version` (exact string) |
| `pypi` | `https://pypi.org/pypi/<name>/json` (`info.version`, `releases[<ver>][0].upload_time_iso_8601`) | `pin.version` | Weekly, `minAgeDays` >= 14 or recorded `track: "latest"` | `latest !== pin.version` (exact string) |
| `github-release` | GitHub Releases API `https://api.github.com/repos/<owner>/<repo>/releases/latest` (or `/releases` for prereleases) + tag commit SHA lookup | `pin.tag` (+ `pin.commit`) | Monthly; `leejet/stable-diffusion.cpp` has `minAgeDays` >= 7 | `tag_name !== pin.tag` (or changed tag commit) |
| `hf-file` | Hugging Face API `https://huggingface.co/api/models/<repo>` and tree metadata at revision (`sha`, `size`, LFS `oid`, commit date) | `pin.revision` (+ `bytes`, `sha256`) | Monthly, no default minimum | `sha !== pin.revision` or changed `sha256` / `bytes` |
| `git-commit` | GitHub Commits API `https://api.github.com/repos/<owner>/<repo>/commits/<default-branch>` + Compare API since `pin.commit` | `pin.commit` | Monthly, no default minimum | `latestSha !== pin.commit` (40-char lowercase hex) |
| `remote-service` | Public `pin.changelog` and `pin.pricePage` URLs | None (`pin.readOn` only) | Monthly, no default minimum | `latest` is `null`; never bumped |

## What the scripts read

`scripts/detect-pins.mjs` reads the sources above for every kind but `remote-service`. For npm and PyPI it proposes the newest stable release that is old enough, and names the newest one beside it. For npm it also looks up every package that a fresh install of the pin brings today (each range resolved to the newest version that fits, peer dependencies left out), because a clean pin can bring a package with a known fault: Remotion 4.0.539 brings zod 4.5.4. It also reads the owner, withdrawn or deprecated marks, OSV, the advisory page of the project, and the GitHub release notes of every release after the pin. Each row keeps its proof: address, version seen, date and time.

What it cannot do:
- For PyPI it does not look up the packages that a pin brings. Each row says so.
- A package without a GitHub repository, or a project without release notes, is marked `not read` for that part.
- A gated Hugging Face repository answers 401. The row counts as not read and keeps its date.
- GitHub allows 60 reads an hour without a sign-in. Use `--gh` for more than a few rows.
- It searches the notes for security words. It does not judge an ordinary fault.

## Notes per kind

### `npm`
- **Source**: Fetch the npm registry JSON document `https://registry.npmjs.org/<name>`. Read `dist-tags.latest` for the latest version string and `time[latest]` for its ISO publish timestamp.
- **Newer**: Compare `dist-tags.latest` to `pin.version` as an exact string (never coerce semver or drop prerelease suffixes).
- **Replacement**: For each `usedBy` entry `{ path, match }`, replace the exact `pin.version` substring inside `match` with `latest`, and update `pin.version` and `pin.publishedAt` (the `YYYY-MM-DD` prefix of `time[latest]`). If `packages` is present, check companion packages move at the same version.

### `pypi`
- **Source**: Fetch `https://pypi.org/pypi/<name>/json`. Read `info.version` and the earliest `upload_time_iso_8601` in `releases[info.version]` (or `urls[0].upload_time_iso_8601`).
- **Newer**: Compare `info.version` to `pin.version` as an exact PEP 440 string (e.g. `0.0.1a7` vs `0.0.1a8`).
- **Replacement**: Replace the exact `pin.version` inside each `usedBy.match` with `latest`, and update `pin.version` and `pin.publishedAt`.

### `github-release`
- **Source**: Query `https://api.github.com/repos/<owner>/<repo>/releases/latest` (or list `/releases` when tracking prereleases) for `tag_name`, `published_at` and release `assets`, plus the Git refs/tags API for the full 40-character lowercase hex `commit` SHA.
- **Cadence & special rule**: Monthly cadence. Note that `leejet/stable-diffusion.cpp` releases on most commits, so per ADR 0085 its rhythm is **monthly with a 7-day minimum age** (`policy.minAgeDays >= 7`). Other `github-release` runtimes are monthly with no default minimum age unless `policy.minAgeDays` is set.
- **Newer**: `tag_name !== pin.tag` as an exact string.
- **Replacement**: Replace `pin.tag` inside each `usedBy.match` with `tag_name`, and update `pin.tag`, `pin.commit`, `pin.publishedAt`, and `pin.assets` (when tracked).

### `hf-file`
- **Source**: Read `https://huggingface.co/api/models/<repo>` (and `/api/models/<repo>/tree/<revision>` for the tracked `pin.path`) to obtain the latest `sha` (`revision`), `size` (`bytes`), LFS `oid` (`sha256`), and commit timestamp.
- **Newer**: `latestRevision !== pin.revision`, or the tracked file's `sha256` or `bytes` changed at the head revision.
- **Replacement**: Replace `pin.revision` inside each `usedBy.match` with the new revision, and update `pin.revision`, `pin.bytes`, and `pin.sha256` (keeping `stackRef` untouched/reserved per ADR 0085).

### `git-commit`
- **Source**: Read `https://api.github.com/repos/<owner>/<repo>/commits/<default-branch>` for the latest 40-character lowercase hex `sha` and commit date, and the GitHub Compare API `.../compare/<pin.commit>...<latestSha>` for changed paths.
- **Newer**: `latestSha !== pin.commit`.
- **Replacement**: Replace the exact `pin.commit` (40-char SHA) inside each `usedBy.match` with `latestSha`, and update `pin.commit` and `pin.publishedAt`. Note D3: Skill-repository bumps that change scripts, CDN links, hooks or lockfiles always decide `hold for review` (see `controls.md`).

### `remote-service`
- **Source**: Read the public changelog (`pin.changelog`) and price page (`pin.pricePage`).
- **Newer & replacement**: A remote service cannot be pinned; `latest` is always `null` and `newer` is `false`. Return `changelogRead` and `pricePageDate`, never bump, and do not modify `usedBy` (empty or informational).
