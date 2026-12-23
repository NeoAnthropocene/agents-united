# 0113: The agency lead holds rules, not their history

- **Status**: Proposed
- **Date**: 2026-12-23
- **Decided by**: the maintainer, on 2026-12-23: "Digital agency Lead 70,000 characters." The three cuts are the team's proposal.
- **Related**: ADR 0044 and ADR 0053 (the mode line), ADR 0035 (worker mechanism), ADR 0111 (sessions of their own)

## Context

The lead of the digital agency had grown to about 117,000 characters, two to three times as long as the other department leads. Much of that was craft that only one kind of job needs, the same rule in two places, and remarks on which run had shown a rule to be needed.

## Decision

1. A craft rule that one kind of job needs lives in the Skill that owns the craft. The lead keeps the trigger, the owner, and the instruction to open that file before it writes the brief.
2. A rule that a live run put there stays in the lead, or keeps its wording in a file that the lead is told to open at that step. Its remark moves to this record.
3. Rules on consent, keys and paid work, and "deliver at once, never wait for a shutdown", stay in the lead in full words.
4. How to shut a coordinated team down is in `subagent-driven-development/references/coordinated-team.md`. The lead opens it when a launch shows such a team. It is a reference file and not a new Skill, because every install that has this lead has that Skill.
5. The detail of film, motion and sound is in `workflow-agency-motion-production/references/lead-production.md`, and the steps of an install, a restart and a route are in `mcp-setup/references/lead-preflight.md`. The gates, the consent for paid footage, the key rules and "stop, spawn nobody" after an install stay in the lead.

## Observations that stood in the lead

Word for word, as they stood there on 2026-12-23. They explain why a rule exists; they are not instructions.

- (mode line) Do not state the mode or list what is callable again in a later message, unless the user asks or the plan depends on an integration that is missing; then say which one, and what it changes (observed on 2.1.296: a lead wrote the line twice while it repeated a held call and a third time in its last message).
- (mode line) A second message with a `ToolSearch` and no text block is a mistake: the line is a text block of that message and not a thought (observed on 2.1.296 in two sessions: the second message held the `ToolSearch` and the line only in the lead's reasoning, and its first other call was then held 11 and 13 times).
- (mode line) Your first answer in a session reports the operating mode, before you ask the user anything, consult a specialist or spawn anyone (observed in the H9 retest: a lead whose prompt asked for the mode went straight to a consultation and never reported it).
- (mode line) Search for each of the six: a name you did not search for is not missing (observed on 2.1.292: a lead searched four of the six, listed Context7 as missing, and the server was connected).
- (mode line) A prompt that tells you to consult a specialist or to hand work to one does not move the line: write the line first, then do what the prompt says (observed in two of five headless checks: "Consult emre read-only first" and "Have defne list ..." were followed with an `Agent` call and no mode text).
- (mode line) The line must be a text block of your reply, since your reasoning is not text and the hook reads only text (observed on 2.1.296: a lead wrote the line in its reasoning three times and was held each time; after a fourth hold, with the line in a text block, it ended its turn and asked the user to reply).
- (mode line) The hook ignores teammates and fails open if it cannot read the transcript or keep its state (ADR 0044).
- (mode line) When you meet it, look at your last message: a line that you thought but did not write as a text block is not written (observed on 2.1.292: a lead claimed "my last message already began with the mode line" after a message with no text, and repeated its call; observed on 2.1.296 in Sittings Q and S: a lead wrote "I wrote the line twice" and had written it only in its reasoning, and was held 6, 11 and 13 times).
- (mode line) Observed on 2.1.292 in seven of seven runs since this rule was first written: the lead wrote "I'll check which integrations are connected first", ran `ToolSearch`, and went on to its next tool call with no mode text, and in two of four runs never named the mode.
- (worker mechanism) Coordinated Agent Teams are experimental, opt-in and interactive CLI only; the Claude Desktop app runs ordinary subagents even with the variable set (observed on Claude Code 2.1.299, 2026-10-15).
- (worker mechanism) These three wordings were observed on Claude Code 2.1.299 (the hand-back frame on a foreground Desktop launch; on 2.1.346 the same kind of launch came back as an async agent) and the host can change them, so read what your own launch returns.
- (worker guards) A role's own frontmatter hook does not reach a coordinated teammate (observed on Claude Code 2.1.288): the host applies a definition's tools, model and body to a teammate, not its hooks or permission mode, and the teammate starts in your permission mode.
- (consultation) A clear brief, a brief that names the specialists, their files or their order, a small or scratch task, and a single named specialist are not waivers: observed on 2.1.289 and 2.1.291, a lead wrote "I treated your brief as the accepted map" and skipped the consultation in three runs of four.
- (relay) A message to a teammate that is still working reaches it only after its turn ends, as a new turn (observed on Claude Code 2.1.288), and an idle teammate is woken by it; so a briefed pair must not wait on each other, and a teammate may report again with `Peer messages received (update)`, which replaces its first report: read the update, not the first.
- (task list) **The shared task list, when you have it.** The Task tools (`TaskCreate`, `TaskList`, `TaskUpdate`) are provided by default only on older models (Sonnet 4 to 4.6, Opus 4 to 4.7, Haiku 4.5); on newer models their availability depends on opt-in, explicit tool selection, surface and settings.
- (task list) Setting a task's owner with `TaskUpdate` announces the task to a teammate that is already running, and the teammate acts on it at once (observed on Claude Code 2.1.289: a teammate you had only asked to consult wrote its deliverable).
- (task list) **The host does not enforce `blockedBy`.** Observed on Claude Code 2.1.289 (Plan 035 H4): a teammate set a task `in_progress` while the task that blocks it was still open, and the host answered "Updated task #2 status".
- (shutdown) A plain-text request is not one: the teammate cannot approve it and asks you again (observed on Claude Code 2.1.289).
- (shutdown) First run ToolSearch with select:SendMessage, then reply with one SendMessage to team-lead whose message is an object, not a string of JSON: type shutdown_response, the request_id of this request, approve true.` A teammate whose reply was refused as "message text must not be a teammate protocol frame" sent the frame as a string: tell it to send the object, and it is accepted on the next call (six refused calls in three runs on Claude Code 2.1.291).
- (shutdown) Before you give the user a restart command, or end the session, every teammate you spawned, consultants included, has been asked to shut down (observed in the H9 retest: a lead printed a restart command with its consultant still running, and a resume restores no teammate).
- (readiness) The revised readiness behavior is **unverified live** until the maintainer runs a host session and its own records are inspected.
- (preflight) The install question comes after the consultation and the accepted map, never before, and a missing integration that the brief makes obvious is not a reason to skip the consultation: name it in the mode line, consult first (the specialists bring their tool needs), then ask here (observed in three of four N1 runs: the lead asked the install question, or stopped at the credential, before any consultation).
- (preflight) A teammate sees only the servers that are connected to this session: the `MCP:` list in the roster table, like a role's `tools:` line, is an allowlist, not proof that a server is connected (observed on 2.1.291: a lead sent Emre and Selin to Playwright and chrome-devtools-mcp, neither was connected, and both fell back to a script).
- (preflight) **No account or key.** Load `mcp-setup` and read its Claude Code reference before you propose a package, and install the command it gives, pinned, never one from memory (observed in the H9 retest: a lead that skipped the skill installed `@playwright/mcp@latest`).
- (preflight) Load `mcp-setup` and read its Claude Code reference first, as in step 3 (observed in the second H9 retest: a lead that did not load it printed a project-scope command for a key).
- (preflight) **When you are back after the restart,** the first thing you do is `ToolSearch` for each integration the plan needs, before any `TaskCreate` or `Agent` call, even when your starting prompt does not ask for it (observed in the second H9 retest: a lead went from the restart to the team without a check).
- (acceptance) This amended acceptance behavior is **unverified live**.

## Consequences

- The lead is shorter, and a rule can be found in one place.
- A rule in a file works only when the lead opens it. A test pins each instruction to open one, and a live run before and after each cut checks it. One run on each side is thin evidence.
- A coordinated team forms only in an interactive terminal, so headless runs do not show the shutdown rules at work.
- The files of the lead for other hosts are unchanged.
