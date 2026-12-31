# PR Context Review Reference

Load this when ranking findings, when no shell is available, or when reading the script's JSON.

## Review dimensions

Evaluate every pull request directly against these four dimensions (`requesting-code-review` is a separate Skill for authoring or submitting a PR, not the source of these dimensions):

| Dimension | Ask |
|---|---|
| Correctness | Does each changed line do what the pull request body says? Check edge cases, error paths, off-by-one, null and empty input, concurrency. |
| Tests | Is each changed behaviour covered by a test that would fail without the change? Name any untested branch. |
| Design | Does the change fit the existing structure, avoid duplication and keep public interfaces stable? |
| Readability | Are names, comments and function size clear to a new reader? |

Never invoke another Skill during this run. For security-relevant findings (secrets, injection, authentication or authorization changes, unsafe deserialization, new dependencies, permission widening), report the file:line and issue and only recommend `security-diff-review` to the user as a separate follow-up (quote a secret by its location only, never its value). For replies to review feedback, only recommend `receiving-code-review` as a separate follow-up.

## Severity scale

| Severity | Meaning | Verdict effect |
|---|---|---|
| blocker | Breaks behaviour, loses data or exposes a secret or vulnerability | request changes |
| major | Likely bug, missing test for risky code, design problem that will cost later | request changes |
| minor | Small defect or gap with low risk | comment |
| nit | Style or naming preference | comment or approve |

Suggest `approve` only when nothing above nit remains. The user posts the verdict; the Skill never does.

## Collecting the context by hand (no shell)

Ask the user for one of these, then review the pasted text exactly as if the script had produced it:

- the pull request page text: title, description, base and head branches, changed-file list;
- the output of `gh pr diff <number>` (and optionally `gh pr view <number>`).

State in the report that the context was pasted and may be partial.

## Script output shape

`node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs --pr <number> [--repo <owner/name>]` prints one JSON object on exit 0:

```json
{
  "pr": 123,
  "repo": null,
  "meta": { "number": 123, "title": "...", "body": "...", "author": { "login": "..." }, "baseRefName": "dev", "headRefName": "feat/x", "url": "...", "state": "OPEN", "isDraft": false, "additions": 3, "deletions": 1, "changedFiles": 1, "files": [{ "path": "src/a.ts", "additions": 3, "deletions": 1 }], "reviewDecision": "" },
  "diff": "diff --git ...",
  "diffTruncated": false,
  "diffBytes": 1234
}
```

- `diff` is capped at 200,000 characters; `diffTruncated: true` means the rest was cut, and `diffBytes` is the full size. Compare `meta.files` with the files visible in `diff` to list what was not seen.
- Exit 2: invalid `--pr` (`^[1-9][0-9]{0,8}$`) or `--repo` (`^[A-Za-z0-9][A-Za-z0-9-]*\/(?!\.{1,2}$)[A-Za-z0-9_.-]+$`); message on stderr, nothing run.
- Exit 3: JSON `{"error": "...", "detail": "..."}` on stdout, where `error` is `gh-missing`, `gh-not-authenticated`, `pull-request-not-found` or `gh-failed`.

The script only reads: `gh pr view` and `gh pr diff`, no shell, no `gh api`. The command line always runs `gh`; no environment variable can change the program.
