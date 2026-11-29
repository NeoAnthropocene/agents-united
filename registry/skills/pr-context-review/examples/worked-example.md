# Worked Examples: PR Context Review

## Example 1: A small review

**Prompt:** `/pr-context-review 123`

**Command run:** `node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs --pr 123` (exit code `0`)

The JSON reports pull request 123, "Add retry to webhook sender", `dev` <- `feat/retry`, 1 changed file, `diffTruncated: false`. The diff:

```diff
--- a/src/send.ts
+++ b/src/send.ts
@@ -12,1 +12,6 @@ export async function send(url: string, body: string) {
-  return fetch(url, { method: 'POST', body });
+  const apiKey = 'sk_live_REDACTED';
+  for (let attempt = 0; attempt <= 5; attempt++) {
+    const res = await fetch(url, { method: 'POST', body, headers: { Authorization: apiKey } });
+    if (res.ok) return res;
+  }
+  throw new Error('failed');
```

**Report:**

- **Summary:** adds up to six attempts to the webhook sender; no delay between attempts and no tests.
- **Findings:**
  1. blocker, `src/send.ts:12`: a live-looking API key is hard-coded; the value is not repeated here. Rotate it, read it from configuration, and as a separate follow-up we recommend running `security-diff-review` (not invoked in this run).
  2. major, `src/send.ts:13`: the loop retries immediately and on every failure, including 4xx responses; the pull request body promises backoff.
  3. major, `src/send.ts:13` (no test file in `meta.files`): the retry behaviour is untested.
  4. nit, `src/send.ts:17`: the thrown error drops the last status code.
- **Open questions:** should a 429 honour `Retry-After`?
- **Suggested verdict:** request changes. Nothing was commented, approved, requested or merged on GitHub; the user posts the verdict.

## Example 2: gh not signed in (exit 3)

**Prompt:** `/pr-context-review 42`

**Command run:** `node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs --pr 42` (exit code `3`)

```json
{ "error": "gh-not-authenticated", "detail": "To get started with GitHub CLI, please run:  gh auth login" }
```

**Reply:** "The GitHub CLI is not signed in, so I could not read pull request 42. Please run `gh auth login` yourself, then ask again, or paste the output of `gh pr diff 42`." The run stops; no login is attempted and no other command runs.
