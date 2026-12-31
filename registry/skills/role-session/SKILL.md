---
name: role-session
description: "Use when a lead on Claude wants to give one specialist a session of its own in the Claude desktop app, because the user asks to open, follow or steer that specialist or asks for a session, or because the job needs several pull requests or should outlast the lead's session. Trigger phrases: start the backend architect in its own session, run this beside our chat, I want to steer that worker myself, a separate session for this job. Windows only for now. Skip it for a small job, a consultation, a review, a search, or any result the lead waits for: a subagent does those, also in a worktree and branch of its own."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# Role Session

## Overview & Purpose
A specialist can work in a session of its own in the Claude desktop app. The user sees it under the lead's session and can open it, steer it and stop it. The session gets its own git worktree and branch. A private settings file in that worktree names the role, so the session comes up as the specialist, with that role's tools and guard and with the project's own rules.

One script does the set-up, the check and the clean-up: `scripts/role-session.mjs`. It never uses `--force`.

## Execution Triggers
A subagent is the default. Offer a session only for one of these two reasons:

- The user asks in their own words to open, follow or steer the specialist, or asks for a session.
- The job is long enough to go on without you: several pull requests, or work that should outlast your session.

When the user asked but the job is small, say in one sentence that a subagent is quicker, and let the user choose: a session needs a set-up, answers from the user and a clean-up, and for a short job that takes longer than the work.

A branch of its own is no reason: a subagent can work in its own worktree too (`isolation: "worktree"`). That worktree starts from the default branch unless the project's settings say otherwise, so name the base in the brief when the work builds on another branch.

With a reason, **all** of these must hold too. If one does not, use a subagent.

1. The job stands on its own, ends in a branch or a pull request, and you can go on without its result.
2. `ToolSearch` finds `start_session` (if not, see **Without the session tools**), the system is Windows, and the project is a git repository.
3. The user says yes **to that session**. A yes to the plan is not a yes to a session.

Two sessions at a time; a third only when the user asks for it. The script stops at three. On macOS and Linux use a subagent and say why: nobody has tested yet which role comes up there.

## Input & Output Requirements
Input: the role name as in `.claude/agents/<role>.md`, a short name for the job, the full brief, and the user's yes. The project must commit its `.claude` folder, because the worktree holds only what the last commit holds. Output: a session under yours, with its work on the branch `session/<name>`.

## Step-by-Step Execution Runbook
1. **Offer.** Finish every consultation first: a worker's report starts a turn of its own, and in such a turn the app refuses a start. Then end your turn with the question, in plain text and not in a question box, so that the yes comes as the user's own message. One question: which specialist, for which job, on which model, and that the app will ask once whether to trust the new folder. The one yes covers the model too.
   The role file names a model family, and `start_session` wants a full model id. Take the newest model id of that family that your own session text lists, never an id from memory. When it lists none, leave `model` out and say that the session runs on the app's default. The app ignores a model above your own; if so, name the one it will use.
2. **Prepare.** Only after the yes, and in the turn that the yes started. `node "${CLAUDE_SKILL_DIR}/scripts/role-session.mjs" prepare --project <top folder> --role <role> --name <short-name>`. It prints the folder, the role, the model, the branch and the number of uncommitted changes. The new session does not see those changes: tell the user when the job needs them. When the script refuses, tell the user its reason in one line and use a subagent.
3. **Start.** Call `start_session` with `initiation: "user_asked"`, `context: "fresh"`, `cwd` set to the folder, `use_worktree: false`, the `model` id from step 1, a `title`, the `background` and the brief as `prompt`. The brief starts with these lines, unchanged:

   ```text
   Before any work: say which role you are, search your tools once with ToolSearch for "select:Agent" and say what it found. Then end your turn and wait for my go.
   You work alone in this folder, on its branch. Commit there. Do not push, post, send or launch anything: hand such a step to me in your report.
   ```

   When the app refuses because the turn was not started by the user, say so in one sentence and ask once more, again as the end of the turn. The prepared folder stays for that second yes; without one, go to step 8.

4. **Check the role** when the first answer comes: `node "${CLAUDE_SKILL_DIR}/scripts/role-session.mjs" check <folder>`. It reads the newest session record of that one folder and prints only the role, the model and a verdict.
   - `yes`: send the go with `SendMessage` to the session's id.
   - `no`: it failed.
   - `unknown`: the second proof decides. The worker must name the right role **and** its search must have found no `Agent`. Anything else failed.
5. **If it failed:** stop the session with `stop_session`, tell the user which role came up, go to step 8, and do the job with a subagent. Never let a second lead go on.
6. **If the user does not trust the folder,** nothing starts. Do not ask again. Go to step 8 and use a subagent.
7. **When it reports,** remember that the user can change things in that session without your knowing. So before you review or report, read the branch and the session's last report, and do not rely on your own brief: look at every commit, at uncommitted files in the folder, and at what differs from the brief. For each difference, look in the last report for who decided it: the user, or the specialist alone. When the report does not say that the user did, name the difference as open and ask the user. Do not undo it before the answer. Then run the project's checks before you call it done. A push or a pull request needs its own yes from the user.
8. **Clean up** when the user agrees that the work is merged or no longer needed, or at once after a failed start. The session must be archived first, by the user or by you after the user's yes. Then `node "${CLAUDE_SKILL_DIR}/scripts/role-session.mjs" remove <folder>`.
   - Uncommitted work: it refuses. Nothing overrides that.
   - Ignored files, such as a local `.env`: it names them. Ask the user, and only after a yes call it again with `--ignored-ok`.
   - The branch and its commits stay.

## Without the session tools
In a terminal there is no `start_session`. On Windows, offer this way when the other conditions hold: run step 2, then the user opens a second terminal in the printed folder and types `claude`. The folder already names the role. They paste the lines of step 3 and the brief, and you do step 4 before they send the go.
You cannot message that session or stop it: the user steers it and tells you when it has reported. Steps 7 and 8 stay the same; the user closes the session before the clean-up. This way has not been tried live yet: say so.

## Common Anti-Patterns
- Starting a session because the plan was accepted.
- Offering a session because the job has a branch of its own, or because the user might like to look in.
- Letting the worker begin before the role is checked.
- Taking the worker's own word when the check says `no`.
- Writing the settings file by hand, or removing a worktree with `--force`.
- Giving two sessions the same files.

## Failure Modes & Mitigations
| What you see | What it means | What to do |
|---|---|---|
| "is not in the last commit" | The project does not commit `.claude`, or the role is new | Tell the user; a subagent does the job |
| "names no guard" | The role has no guard hook | Use a subagent |
| "already exists" | A session with that name was prepared before | Choose another name; look first whether it is still in use |
| "Git did not remove the folder" | The session is still open there | Let the user archive it, then try again |

## Verification Checklist
- [ ] One of the two reasons holds, and the user said yes to this session.
- [ ] `check` said `yes`, or both parts of the second proof held.
- [ ] The branch and the last report were read, what differs from the brief was named, and the project's checks ran.
- [ ] Nothing was pushed without its own yes.
- [ ] The folder is gone, or the user knows why it stays.
