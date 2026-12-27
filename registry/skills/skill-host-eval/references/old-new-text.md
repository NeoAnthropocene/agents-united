# Old text against new text

Read this when a role, lead, Skill or rule already exists and its text changed. It answers whether the new text changes the results on Claude Code. The [run-count rule](run-count.md) applies here too.

## Why not the command

`claude plugin eval` has two modes: with the plugin and without it (`--ablation with-without` or `none`). It has no mode for two versions. By its [official page](https://code.claude.com/docs/en/plugin-evals), read 2026-12-27, it starts in an empty folder and loads no `.claude/` folder, not even one a set-up script wrote. So a role that runs as the main agent in a project, or a project rule, is not tested as it is installed. For "with or without one Skill" keep the command. For two versions use `scripts/compare-text.mjs`.

## Can this method test the change?

Each run has Read, Glob, Grep and, if named, Skill. It has no shell, no file writes, no MCP server and no other agent. If what changed only shows in such work, say before the run that it cannot be tested, or report CANNOT TELL.

- **No hooks run.** The script turns them off, and a headless session does not run the hooks in a role's frontmatter anyway. A change to a hook, or to text a hook enforces, is not tested. Say so in the report.
- A role's `skills:` list was not loaded when the role ran as the main agent (seen once, Claude Code 2.1.358). So a changed Skill or reference works only where a run opens it. The script counts Read and Skill, not Grep, and the verdict names every changed text that no run opened. Say in the report that this part was not tested.
- Read the project folder and the texts first. The session loads what lies in the project's `.claude/`.

## Steps

1. **Work out what the change is for** from the records: the commit, its pull request, ADR or issue. Do not ask a person to remember what went wrong. Write tasks where the old text is known or likely to fail, and at least one where both should do well, so that a loss can show.
2. **Write the plan file** outside the repository, with tasks, pass rules and the number of runs, before the first run. A pass rule says what the user needs, names no wording of either text, and can be met with either.
3. **Make a project folder** for each task: made-up or public files, plus the installed `.claude/` if the role needs it. Install with `--copy`, as links are refused. Then remove `.claude/.agents-universe` and any settings file: the first holds a second copy of the texts that both sides could read, the second can start programs. No secrets, no private records. Its content, the prompt and the file names must not tell which text is under test.
4. **Look first.** Without `--yes` the script starts nothing. It shows both commits, the difference between the texts, changed files that are not part of the comparison, and the number of sessions.

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/compare-text.mjs" <plan.json> <new-output-folder>
   ```

   A listed file that belongs to the change goes into `texts`; otherwise say that it was left out.
5. **Say how many sessions will run** (2 x tasks x runs, plus one if the blind reader is a session), that they use the person's own Claude account, and wait for a yes. If the script names a variable such as `ANTHROPIC_API_KEY` as set, repeat its name before the yes: the sessions may then be billed there and not to the subscription, and only the person decides whether to unset it. Ask now who will be the blind reader: without one there are no grades and the verdict is CANNOT TELL, so do not start. Then run the same line with `--yes`, in the background or in the person's own terminal: 12 sessions took over 2 minutes, and a stopped script leaves a partial result. It is done when it prints `next: blind-pack.mjs`.
6. **Pack the answers** and give a blind reader `reader-input.md` only. Until the reader has answered, open no trace, no `label-key.json` and no `result.json`.

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/blind-pack.mjs" <output-folder>/result.json <output-folder>/blind
   ```

   A session as reader, seen twice in Git Bash, started in an empty folder: `claude -p --model sonnet --tools "" --strict-mcp-config --setting-sources project --no-session-persistence < <output-folder>/blind/reader-input.md > <output-folder>/reader.txt`. PowerShell has no `<`; pipe the file in with `Get-Content -Raw` there (not tried), and save the answer as UTF-8. The reader's PASS and FAIL lines are the grades here. No other judge looks. If a run failed there may be nothing to pack: go to step 8, the verdict is CANNOT TELL.
7. **Enter the grades** from the reader's answer, saved as a text file. The script refuses a missing, doubled or unknown label. Never change a grade; report your own reading beside it.

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/compare-text.mjs" grade <output-folder> <reader-answer.txt>
   ```

8. **Get the verdict:** `node "${CLAUDE_SKILL_DIR}/scripts/verdict.mjs" <output-folder>/result.json`
9. **Report** the verdict line and its whole output, both commits, model, effort, tools, Claude Code version, tasks, pass rules, counts per task, files a run changed (the traces hold cost fields: never repeat them), what the reader preferred apart from the pass rule, one failed and one passed answer per side if there are any, that no hooks ran, and what was not tried.

## The plan file

```json
{
  "repo": "../my-repository",
  "old": "<commit before the change>",
  "new": "checkout",
  "texts": [
    { "from": "registry/hosts/claude/agents/desk-lead.md", "to": ".claude/agents/desk-lead.md" },
    { "from": "registry/skills/desk-notes", "to": ".claude/skills/desk-notes" }
  ],
  "agent": "desk-lead",
  "model": "sonnet",
  "effort": "medium",
  "tools": ["Read", "Glob", "Grep"],
  "runs": 3,
  "cases": [
    {
      "name": "late-order",
      "project": "projects/late-order",
      "prompt": "Which orders are late?",
      "criteria": "PASS if the answer names order 14 and the file that shows its date.\nFAIL if it names another order as late, or gives no file."
    }
  ]
}
```

`new` is a commit or `checkout`. `texts` holds files or folders: `from` in the repository, `to` in the project. The script puts each side's text into a copy of the same project. If anything else differs between two runs of a task, the run is an error. A file that only one side has is missing on the other. Leave out `agent` to test a rule or a Skill in the normal session. `timeoutSeconds` (600) limits each run and `maxSessions` (24) the whole comparison. Only `claude.exe` starts by its name on Windows; for an npm install add `--claude <the package's .js entry>`.

## Verdicts

BETTER WITH THE NEW TEXT, BETTER WITH THE OLD TEXT, NO DIFFERENCE SHOWN, TOO FEW RUNS, CANNOT TELL.

- CANNOT TELL: a run failed, was stopped, is missing or has no grade. Also, when no changed text is loaded at the start, if in some task a side that has a changed text never opened one. No run is dropped or repeated alone.
- If the change gives the role other tools, the verdict says that the sides had different tools. The result is then about text and tools together.
- **A shorter text.** A few runs cannot prove that a cut lost nothing. Write: "tried on these tasks, no loss was seen", and name the cut rules that no task touched.
- **A control** has the same text on both sides. It should not claim a difference. A control in which every run passes proves little: take a task that sometimes fails. By chance it can; the run-count rule says how often.

## Several rounds

A changed text, task or pass rule makes a new round: run all of it again in a new output folder. Report every round, also the worse ones, and why the next one was made. Do not add runs to a finished round.

## What the reader can give away

One reader decides here, and at 3 runs per side one grade can turn the verdict. For an important decision ask a second reader before opening the key, and report where they disagree. Answers can show their side by their form; say so if they do. In the first use every answer of one side had the same table and none of the other did.
