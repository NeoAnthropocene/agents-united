---
name: live-try
description: "Use when somebody asks whether a model really does what a changed role, Skill or rule text says when a real user asks, or asks to try a changed Bundle in real Claude Code sessions. Trigger phrases: try this live, does the lead really do this now, test the change in a real session, prove it in a session. Skip the question whether a text makes a difference (skill-host-eval), reviewing by reading, and hosts other than Claude Code."
metadata:
  author: agents-universe
  version: "1.0.0"
  license: MIT
---

# Live Try

## Overview & Purpose
Install the changed Bundle into an empty project, start real sessions with a user's own words, and read from the records what happened.

## Execution Triggers
A role, Skill or rule text of a Bundle was changed, and the question is whether a model follows it.

## Input/Output Requirements
Needed: the checkout with the change, built (`npm run build`); the Bundle and its lead; 1 to 3 requests with what must be seen and must not be seen; a yes to the number of sessions.

Output: the report of step 7. The records in the try folder are its evidence.

## Step-by-Step Runbook
1. Name the change and what a user would type: 1 to 3 requests in the user's own words. A request never names the rule under test. For each, write what must be seen and what must not be seen in the record. Write this spec file ([example](references/example.md)) before the first session and do not change it afterwards.
2. Prepare, with a new folder outside every checkout:

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/live-try.mjs" prepare --spec <spec.json> --out <new-folder> --checkout <checkout> [--start <folder-with-starting-files>]
   ```

3. Show the number of sessions, say that they run on the person's own Claude account, and wait for a yes. A yes to a plan that named this number counts. If the script names a variable such as `ANTHROPIC_API_KEY` as set, repeat its name before the yes: the sessions may then be billed there and not to the subscription. The script does not look into settings files; an `apiKeyHelper` there also goes before the login.
4. After the yes:

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/live-try.mjs" run --plan <new-folder>/plan.json --yes
   ```

   Run it in the background: each session can take up to its time limit. Where the host limits a command in the background, as in the cloud, give the call a `timeout` above the number of sessions times `timeoutMinutes`. Each request is one session in a fresh copy of the project. A request written as a list of turns is still one session.
5. Write the reports:

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/live-try.mjs" report --plan <new-folder>/plan.json
   ```

6. Judging. Give `code-reviewer`, which did not build the change and can only read, the folder `reports/`: the expectations and one report per session. It answers each expectation with seen, not seen or cannot tell, and the line of the record. Check every answer in the record yourself. What no model can judge, such as the look of a picture or the sound of a voice, goes to the person with the samples side by side.
7. Report to the person: what was tried (commit, clean or not, Claude Code version, model, number of sessions); each expectation with its answer; what failed first and was then changed; and what a try like this cannot show:
   - `claude -p` does not run the hooks in a role file, so the guards are installed at settings level.
   - One or two sessions show that it can work, not how often.
   - Interactive sessions, the desktop app, connected servers and other models were not tried.
   - The person's own user settings, memory and plugins were loaded in the sessions.

## Code & Config Exemplars
The [example](references/example.md) holds a spec file, the commands and a judged answer.

## Edge Cases & Error Recovery
- A session that crashed, was cut off or hit the time limit is not a pass. Report it as it ended.
- A second try is a new `prepare` in a new folder. The first stays, and a failed try is never dropped.
- `run` refuses changed requests or expectations, and never repeats a session that already has a record.
- "unknown" in a report means the record did not hold it. Answer cannot tell; do not guess.
- The installer stops: show its output. Do not install by hand.

Anti-patterns:
- Naming the rule under test in a request.
- Changing an expectation after a record exists.
- Running until one session passes and reporting only that one.
- `bypassPermissions`: the script refuses it.
- Reading one passed session as "it always works".

## Verification Checklist
- The spec file was written before the first session and is unchanged.
- The person said yes to the number of sessions.
- Every expectation has an answer with a line of the record, checked by the lead.
- Every try is reported, also the failed ones.
- No home folder path, token or price appears in the report to the person.
