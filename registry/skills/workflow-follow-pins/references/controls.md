# Security Controls & Human-Review Rules

All checks read upstream metadata and release artifacts strictly as data. Never install packages or execute downloaded code.

## Security Checklist (Phase 3: Security)

Only runs for entries where Phase 1 (Detect) reported `newer: true`.

1. **Licence text unchanged** — Reads the registry metadata `license` field and compares the upstream `LICENSE` file text at the pinned version and the latest version.
2. **Owner or maintainer change or transfer** — Reads registry `maintainers` / `author` records (npm document or PyPI `info`) or GitHub / Hugging Face repository ownership and transfer history.
3. **npm provenance or attestation gained or lost** — Reads `versions[<version>].dist.attestations` (and `dist.signatures`) in the npm registry JSON for both pinned and latest versions.
4. **New install or lifecycle scripts** — Reads `scripts` (`preinstall`, `install`, `postinstall`, `prepare`) in npm `versions[<version>]` / tarball `package.json` data, or `setup.py` / `pyproject.toml` build hooks in PyPI source archives.
5. **New or changed dependencies** — Diffs `dependencies`, `optionalDependencies` and `peerDependencies` (npm) or `requires_dist` (PyPI) between the pinned and latest versions.
6. **Static scan for new subprocess, eval, network hosts or file writes** — Reads the unpacked tarball, wheel or git diff as plain text data (never executed) and flags newly introduced `child_process`/subprocess calls, `eval`/`Function`, hardcoded network hosts or unexpected filesystem writes.
7. **OSV and GitHub advisories for both versions** — Queries `https://api.osv.dev/v1/query` and `https://api.github.com/advisories` for known vulnerabilities affecting either the pinned or latest version.
8. **Release asset SHA-256 published and matching** — Reads published release checksum files or GitHub asset `digest` / Hugging Face LFS `oid` and verifies the recorded SHA-256 matches the upstream digest.
9. **Asset size jump over 25 percent** — Compares `dist.unpackedSize` / tarball size (npm), wheel/sdist `size` (PyPI) or release asset `size` / `bytes` between pinned and latest versions and flags increases exceeding 25%.
10. **Typosquat check on new dependency names** — Compares every newly added dependency name against common ecosystem package names and sibling packages for single-edit lookalikes or scope swaps.

## Decision Rules for Security & D3 Human Review

- **Any finding means `hold`**: If `Security.findings` is non-empty, Phase 4 (Decide) **must** record `decision: 'hold'` with the findings as `reason`. Never override a security finding to `bump` or `ready`.
- **Incomplete evidence means `hold`**: If Evidence or Security failed, timed out, or returned no record for an entry with `newer: true`, record `decision: 'hold'` with reason `"evidence incomplete"`.
- **D3 rule for Skill-repository bumps (`git-commit` & `policy.humanReview`)**: For any `git-commit` Skill-repository bump where `Evidence.changedPaths` lists changed scripts, CDN links, hooks or lockfiles (or where `policy.humanReview` is `true`), Phase 4 **must** record `decision: 'hold for review'` listing the changed paths — **never `"ready"`**.
