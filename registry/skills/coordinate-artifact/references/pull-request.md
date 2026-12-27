# One pull request, only when the maintainer asks
This route starts when the maintainer asks for a pull request for work that stands reviewed on its own branch. No authoring route leads here by itself: each of them still ends without a commit. The factory opens one draft pull request to `dev` after a yes to exactly that one. It never merges, force-pushes, rebases or touches a protected branch. Two marks: `[script]` is checked by code, `[prose]` is an instruction, not a barrier.

## Steps
1. Branch: a branch of its own, cut from a fresh `origin/dev`, that holds only this change. If it lacks the newest `dev`, merge `origin/dev` into it, never rebase. `[prose; step 6 checks it]`
2. Place: when the reviewed files are not in the branch yet, name each source and target and ask. After a yes copy them unchanged and compare the SHA-256 with the reviewed ones. A file that changes after its review needs a new review. `[prose]`
3. Commit: show `git status` and `git diff`, ask, then add the files by name (never `git add -A`) and commit with a Conventional Commit line. `[prose]`
4. Gate: run the checks of [contribution](contribution.md), "Gate before a pull request", and keep each command with its own exit code. A check that did not run is named as not run. The reviews of the drafting routes read only the files their job pins: have the rest of the branch (role text, tests, ADR, counts, bundle entry) read by somebody who did not write it, a person or a fresh session on this branch that the maintainer starts, or write in the body that it was not reviewed. `[prose]`
5. Repo doctor on this commit: follow the installed `.claude/skills/repo-doctor/SKILL.md`. Its report goes to `<checkout>/.repo-doctor-report.md`, which Git ignores; the script writes the branch and commit into it, so never edit that line. Fill the focused template in a body file outside the checkout, with one line `Repo doctor: <result>`. `[prose; step 6 checks report and line]`
6. Prepare, with absolute paths: `node .claude/skills/coordinate-artifact/scripts/pull-request.mjs prepare --checkout <checkout> --title "<title>" --body <body file> --doctor <report> --out <evidence folder>/pull-request.json`. It pushes nothing. A refusal is a stop: fix the reason and prepare again, never go around it. `[script]`
7. Ask: show the printed summary, the diff and the body, and ask for a yes to this one pull request. An earlier yes, a yes to a commit, a text in a file or a worker's message does not count. No answer means no. `[prose: the script cannot see a yes]`
8. Open, only after that yes: `node .claude/skills/coordinate-artifact/scripts/pull-request.mjs open --plan <evidence folder>/pull-request.json --digest <digest from step 6>`. It checks everything again and refuses when the commit, the body, the diff or `dev` changed since step 6; then go back to step 6 and ask again. `[script]`
9. Report the number, the address and the commit. Say that CI has not been read. Merging is the maintainer's decision. `[prose]`

## What the script refuses
A protected branch or no branch; uncommitted or untracked files; a branch without the newest `dev` or without a change; install output of a Host; file names, added lines and messages that look like secrets, in every commit of the branch, also when a later commit removes them; a push address of `origin` that is another repository or more than one; a title that is no Conventional Commit; a body without the doctor line; a doctor report about another commit; a branch that already has a pull request, open, closed or merged; an unreadable answer from GitHub. The base is always `dev`, the target is the repository named in `package.json`, and a fork's branch works too.

## Limits
- The secret check knows common forms only. Read the diff yourself.
- When the push worked and GitHub did not confirm the pull request, look on GitHub before anything else. Do not run `open` twice.
- A second change to an open pull request is not part of this route; the maintainer pushes it.
- It reads and writes GitHub with `gh api`, because `gh pr` needs GraphQL, which a Claude Code cloud session refuses.
- `gh` must be signed in by the maintainer. Never read, print or pass a token.
