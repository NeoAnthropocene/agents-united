---
name: pr-context-review
description: "Use when the user asks to review a pull request by number; collects the pull request's metadata and diff with one read-only script and reviews it in an isolated context without editing, running anything that changes the tree or posting anything. Trigger phrases: pr-context-review, /pr-context-review 123, review PR #123, review pull request 42. Skip it for reviewing local uncommitted changes, for writing or fixing code, and when no pull request is named."
invocation: user-only
arguments: [pr]
argumentHint: "<pull request number>"
run: isolated
tools:
  allow:
    - script: scripts/pr-context.mjs
metadata:
  author: agents-united
  version: 1.0.0
  license: MIT
---

# PR Context Review

A read-only review of one pull request, taken by number, that ends in a report the user acts on.

## Overview & Purpose

Fetch pull request `$pr` (metadata and diff) with the bundled script, review it in this isolated run and return one report with a suggested verdict. The Skill never edits files, comments, approves, requests changes, merges, checks out or pushes; the user posts the verdict.

## Execution Triggers

Load only when the user names a pull request, for example `/pr-context-review 123` or "review PR #123". Skip it for local uncommitted changes (use `requesting-code-review`), for writing or fixing code, and when no pull request is named.

## Input/Output Requirements

Input: `$pr`, a plain pull request number, and an optional `owner/name` when the pull request lives in another repository. Output: the report of step 4 as evidence, with every finding anchored at file:line.

## Step-by-Step Runbook

1. **Validate the input.** If no number was given, ask for it and stop. If `$pr` is not a plain number (digits only), refuse it, run nothing and ask again.
2. **Collect the context.** Run `node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs --pr <number>`; add `--repo <owner/name>` only when the user named another repository. On exit 3 report the `error` and `detail`, ask the user to authenticate `gh` themselves or to paste the diff, and never attempt a login. Without a shell, follow [references/review-dimensions.md](references/review-dimensions.md).
3. **Review, read-only.** Read files; never edit, never run tests or builds that change the tree, never post anything. Apply the dimensions of `requesting-code-review` (correctness, tests, design, readability), and hand security-relevant findings to `security-diff-review`. When `diffTruncated` is true, name the files that were not seen and ask for them.
4. **Return one report:** a summary, findings ranked by severity with file:line, open questions, and a suggested verdict (approve, request changes or comment) that the user posts themselves. For replies to review feedback, hand over to `receiving-code-review`.

On Claude Code the run is a fresh context (`run: isolated`), but the Skill's own read-only rule, not a tool restriction, keeps it read-only (ADR 0087 defers `tools.deny`).

## Code & Config Exemplars

```bash
node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs --pr 123
```

Read [examples/worked-example.md](examples/worked-example.md) for a worked example of one review and one exit-3 case, and [references/review-dimensions.md](references/review-dimensions.md) for the dimensions, the severity scale and the JSON output shape.

Anti-patterns, with reasons:
- Posting the review, approving or merging bypasses the user's decision.
- Running `gh auth login` or any other `gh` command hands the agent credentials it was not given.
- Reviewing a truncated diff as if it were whole hides the unread files.

## Edge Cases & Error Recovery

- **Exit 2:** the number or repository failed validation; ask for a plain number or `owner/name`.
- **Exit 3 (gh missing, not signed in or pull request not found):** ask the user to run `gh auth status` and log in themselves, to confirm the number and repository, or to paste the diff.
- **Large diff:** the script caps the diff at 200,000 characters; review the files seen and list the rest.
- **Secret in the diff:** report it without repeating the value and hand it to `security-diff-review`.

## Verification Checklist

- [ ] `$pr` was a plain number and the script ran once with only that number (and `--repo` if named).
- [ ] Nothing was edited, posted, approved, merged or checked out.
- [ ] Every finding has a severity and file:line; unseen files are named when truncated.
- [ ] The report ends with a suggested verdict for the user to post.
