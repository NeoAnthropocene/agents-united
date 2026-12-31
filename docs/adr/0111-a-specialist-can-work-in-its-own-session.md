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

1. A subagent is the default. The engineering lead and the digital-agency lead **offer** a session only for one of two reasons:
   - the user asks in their own words to open, follow or steer the specialist, or asks for a session;
   - the job is long enough to go on without the lead: several pull requests, or work that should outlast the lead's session.

   When the user asked but the job is small, the lead says in one sentence that a subagent is quicker, and the user chooses. A branch of its own is no reason: a subagent can work in its own worktree too (`isolation: worktree`, in the host's documentation of subagents; it starts from the default branch unless a setting says otherwise). For either reason the job stands on its own and ends in a branch or pull request. The user says yes to each session, in a message of their own: the app refuses a start in a turn that a worker's report began, so the lead asks at the end of a turn, after every consultation. Everything else stays with subagents.
2. Way A. The Skill `role-session` holds the steps, and one script does set-up, check and clean-up. It never overwrites a private settings file and never uses `--force`.
3. The worker waits until the lead has checked its role. The check reads the newest session record of that one folder and prints only role, model and verdict. That format is not documented, so an unreadable record gives "unknown", and then a second proof decides.
4. Windows only, until the same probe has run on macOS and Linux. The documentation says that the private settings file is read from the main folder there, so a second lead could come up.
5. A project that does not commit `.claude` gets a subagent and a one-line reason.
6. The user can change things in the session without the lead knowing. So before the lead reviews or reports, it reads the branch and the session's last report, and does not rely on its own brief.

## Tried live

Once, on 2026-12-22, in the desktop app on Windows (2.1.354) with the engineering lead and `backend-architect`: the check said yes, the worker waited for the go, committed on its own branch and pushed nothing. For the clean-up the lead archived the session first and then ran `remove`, without `--force`: the folder and its worktree entry were gone, and the branch kept its commit. The user had to say yes twice, which decision 1 now avoids, and the lead chose an older model of the right family, which the Skill now rules out. Neither correction has been tried live, nor the way for a terminal.

The specialist worked for about 50 seconds. The set-up took longer than that and needed two answers from the user, so a subagent was the better choice for that job. The first rule, "the user may want to open, steer or stop it", fits almost any job; decision 1 replaces it. The narrower rule has not been tried live.

## Consequences

- The user can steer long work without leaving the lead.
- **The price of a session:** set-up steps before any work starts, with one question from the lead and one trust question from the app; a weaker overview for the lead, which sees a report and a branch and not what the user changed on the way; and a clean-up at the end, with the session archived first.
- Nobody has compared the quota use of a session with that of a subagent for the same job.
- The check can stop working when the record format changes. It then says "unknown" and does not pass a wrong role.
- The other leads and other hosts do not change.
