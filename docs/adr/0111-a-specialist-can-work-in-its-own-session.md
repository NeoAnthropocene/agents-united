# 0111. A specialist can work in its own session

- **Status:** Proposed
- **Date:** 2026-12-22

## Context

In the Claude desktop app a lead's specialists run as subagents. The user cannot open one, steer it or stop it alone. The app can start separate sessions, but such a session comes up as whatever the folder's settings name. In a project that names a lead, that is a second lead.

A probe on Windows on 2026-12-22 compared two ways to start a session as a given role:

| | A: private settings file in a git worktree | B: a role folder beside the project |
|---|---|---|
| Comes up as the role, with its tool limits and guard | Yes | Yes |
| The project's own rules reach the worker | Yes | No |

A lead can start such a session because no lead withholds the session tools: it has no `tools` line and sees every connected server (ADR 0112).

## Decision

1. The engineering lead and the digital-agency lead may **offer** a session for a long job that stands on its own and ends in a branch or pull request. The user says yes to each session, in a message of their own: the app refuses a start in a turn that a worker's report began, so the lead asks at the end of a turn, after every consultation. Everything else stays with subagents.
2. Way A. The Skill `role-session` holds the steps, and one script does set-up, check and clean-up. It never overwrites a private settings file and never uses `--force`.
3. The worker waits until the lead has checked its role. The check reads the newest session record of that one folder and prints only role, model and verdict. That format is not documented, so an unreadable record gives "unknown", and then a second proof decides.
4. Windows only, until the same probe has run on macOS and Linux. The documentation says that the private settings file is read from the main folder there, so a second lead could come up.
5. A project that does not commit `.claude` gets a subagent and a one-line reason.

## Tried live

Once, on 2026-12-22, in the desktop app on Windows (2.1.354) with the engineering lead and `backend-architect`: the check said yes, the worker waited for the go, committed on its own branch and pushed nothing. For the clean-up the lead archived the session first and then ran `remove`, without `--force`: the folder and its worktree entry were gone, and the branch kept its commit. The user had to say yes twice, which decision 1 now avoids, and the lead chose an older model of the right family, which the Skill now rules out. Neither correction has been tried live, nor the way for a terminal.

## Consequences

- The user can steer long work without leaving the lead.
- Each session costs one question from the lead and one trust question from the app.
- The check can stop working when the record format changes. It then says "unknown" and does not pass a wrong role.
- The other leads and other hosts do not change.
