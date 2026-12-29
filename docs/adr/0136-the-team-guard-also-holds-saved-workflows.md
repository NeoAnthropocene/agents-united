# ADR 0136: The team guard also holds saved workflows

- **Status**: Proposed, 2026-12-28.
- **Changes**: [ADR 0112](0112-the-leads-see-every-connected-server.md) decision 2 (the team limit), and closes the gap that [ADR 0135](0135-the-agent-factory-is-the-development-environment.md) recorded in slice 2.

## Context

A lead may start only the worker types of its team. A guard on `Agent` holds that. The tool `Workflow` starts workers too, from a script, and the guard did not match it: with an inline script a lead could start any type, also a general worker that sees every connected server. Three leads hold `Workflow`: the factory, engineering and security leads. The other leads disallow it.

## Facts

From the host's pages: `Workflow` can be matched by a `PreToolUse` hook (`host-library/claude/pages/hook/hooks.md`, PreToolUse), and no subagent holds it (`pages/agent/sub-agents.md`, Available tools). Its input is `script`, `name`, `scriptPath`, `args`, `resumeFromRunId`, and two ignored fields; `scriptPath` takes precedence over the other two (Agent SDK reference, <https://code.claude.com/docs/en/agent-sdk/typescript.md#workflow>, read on 2026-12-28).

Tried on Claude Code 2.1.358, headless, in an invented project with a hook that writes down its input:

| Question | Seen |
|---|---|
| What does the hook get? | `tool_input` exactly as the model wrote it, and the lead's name in `agent_type` |
| `name` and `script` together | the saved file runs, not the script |
| `name` and `scriptPath` together | the file of `scriptPath` runs |
| `name` and `resumeFromRunId`, the earlier run being another workflow | the script of the named file runs |
| `name` and `resumeFromRunId` without `args` | the run gets no `args`; it does not take those of the earlier run |
| `resumeFromRunId` alone, or an unknown name | the host refuses it itself |
| A person types `/<workflow>` with `claude -p` | it becomes a `Workflow` call and passes the hook, with the lead's name |
| A worker that a workflow starts | no `Agent` hook runs for it |
| A workflow names a worker type that is not installed | the start fails; the host does not take a general worker instead |

Why each lead holds the tool: the Bundle `agent-factory` installs `workflow-follow-pins`; `software-engineering` installs `workflow-implement`, `workflow-review` and `workflow-test`; `secops-application-security`, which brings the security lead, installs `workflow-test`. So all three keep it.

What those files start: `workflow-implement` and `workflow-review` start only types of the engineering team. `workflow-test` picks its type by `args.specialist`: backend (also without the argument), frontend or security. `workflow-follow-pins` named no type at all, so each of its workers was a general one.

## Decision

1. **The guard matches `Agent|Task|Workflow`.** A `Workflow` call passes only with the `name` of a saved workflow on that lead's list and without `script` and `scriptPath`. Everything else is refused, with the list and the advice to start the workers with `Agent`.
2. **One list**, `LEAD_WORKFLOWS` in `src/core/team-guard.ts`. The role files and the settings-level script get it from there, behind the worker types.
3. **The list also holds the argument that picks the worker.** For `workflow-test` the security lead must pass `specialist: "security"`, and the engineering lead may leave it out or pass `backend` or `frontend`. With the name alone, each could start a type outside its team.
4. **Resuming is allowed with a listed name**, because the name then decides which script runs. Resuming with `scriptPath`, which is what the host proposes after a run, is refused.
5. **Every worker of `workflow-follow-pins` has a type:** `factory-builder` for the steps that run repository scripts, `deep-research` for the steps that read upstream pages. A test runs every listed workflow at every size and holds the worker types to the team of its lead; no shipped workflow may start another one.
6. **An installed former guard counts as ours.** The former script and matcher are recognised word for word: update replaces them, removal takes them out, the doctor says "outdated". A settings entry or a settings-level script that a person edited stays as it is.

## Limits

- A name points to a file in the project (or in the user's own folder) that somebody can edit, also the lead itself. The guard checks the name, not the file. It is no sandbox.
- As in ADR 0112, the hook of a role file runs only in a trusted folder and not in `claude -p`; there only the settings-level guard holds (`--session-guard`).
- An older version of the package does not know the new script. If it works on a settings file that a newer version wrote, it reads the guard as edited by hand and leaves it.
- A workflow that a user saves, and a built-in one of the host, is refused for a lead. The user can run it in a session without a role.
- **Partly closed later:** a Skill with `context: fork` starts a worker of the type in its `agent` line, and neither an `Agent` nor a `Workflow` hook runs for it (tried on 2.1.358). The five `author-*` Skills of the factory name `general-purpose` there. Since 2026-12-29 only a person can start them ([ADR 0135](0135-the-agent-factory-is-the-development-environment.md)). A forked Skill of another Bundle or of the user's own stays open.

## Tried with this guard

Claude Code 2.1.358, headless, invented projects, settings-level form:

- Before the change the engineering lead ran an inline script that started a `general-purpose` worker. After `update` the same call was refused.
- Each of the three leads: a call outside its list refused, a listed workflow (with a tiny test script behind the name) ran to its result.
- The real `workflow-follow-pins` as a dry run on one entry: one `factory-builder` and two `deep-research` workers returned their structured results; the verdict was a hold. In a second run on another entry, in a throwaway clone, the `prepare` step ran too: its script refused the edit (an old fault in the list), the worker changed nothing by hand, and the verdict was "prepare incomplete".

The hook in the role file cannot be tried headless; tests run its script with the same inputs.

## The way back

Take `Workflow` out of the matcher, or give the three leads `Workflow` in their deny list and lose the saved workflows.
