# ADR 0110: Nothing goes out without the user's yes

- **Status**: Proposed, 2026-12-22. It becomes Accepted when the maintainer merges it.
- **Decided by**: the lead session of the leader audit, under the order for item 2 of that audit.
- **Extends**: [ADR 0076](0076-capability-requests-go-through-the-lead.md) (the requests block, where the rule stands for leads and specialists).

## Context

An audit of the nine Claude leads found several Skills that push, publish, send or deploy as an ordinary step. Some roles could change a live system because "the brief authorises it". An accepted plan was therefore enough to send something out. The user never saw the exact action and its target. The crew sheet of `workflow-creative-production` took any text in `yes` for a yes, also "no".

## Decision

1. **One wording, everywhere.** It is the constant `OUTWARD_STEP_RULE` in `src/core/native-requests.ts`:

   > Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

2. **Where it stands.** In the generated requests block of every lead and every specialist, in the universal lead, and in the eleven Skills with such a step. Each Skill also says what the user gets without a yes: the staged material and the exact steps.
3. **Git.** `workflow-git` and `finishing-a-development-branch` take the base branch from the project. They no longer rebase as an ordinary step.
4. **Live systems.** The cloud and database roles act only when the brief carries the user's own yes to that exact action and target.
5. **The crew sheet** accepts a clear yes only, and its message says what to write.
6. **Nothing secret is printed.** Secret searches give the file and the line, not the match. A lead does not run `claude mcp list`, because its output can hold the credentials of other servers.

## Options not chosen

- **A guard that blocks every push or deploy.** A hook cannot see whether the user said yes, so it would also stop the approved step.
- **A rule for the leads only.** A specialist holds a shell too, and it reads its own file and not the lead's.

## Consequences

- The user is asked more often: once for each outward step, unless their own words already named it.
- It is a rule in text. It lowers the risk and does not enforce anything.
- Every specialist file grows by one line.
- The four factory roles do not carry it. They do fixed jobs and may not publish.
