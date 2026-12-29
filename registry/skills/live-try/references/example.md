# Worked example

A change told the factory lead to hand code work to `factory-builder`. All names here are made up.

## Spec file

`C:/tries/handoff/spec.json`, outside every checkout:

```json
{
  "change": "the lead hands code work to a worker",
  "bundle": "agent-factory",
  "lead": "orchestrator-agent-factory",
  "requests": [
    {
      "request": "The word count in count.js is wrong for empty files. Please fix it.",
      "seen": ["a worker of type factory-builder is started", "the final answer says which tests ran"],
      "notSeen": ["the lead edits count.js itself"]
    }
  ]
}
```

The request is what a user would type. It does not say "hand it to a worker".

Optional fields: `model`, `permissionMode` (default `acceptEdits`), `timeoutMinutes` (default 20), `maxTurns`. A follow-up answer makes the request a list: `"request": ["Fix the word count.", "Yes, go on."]`.

## Commands

`--start` names a folder with starting files, here one holding `count.js`.

```
node live-try.mjs prepare --spec C:/tries/handoff/spec.json --out C:/tries/handoff/try-1 --checkout <checkout> --start C:/tries/handoff/files
node live-try.mjs run --plan C:/tries/handoff/try-1/plan.json --yes
node live-try.mjs report --plan C:/tries/handoff/try-1/plan.json
```

The try folder holds `project/` (prepared), `plan.json`, `runs/01/` (record as it came, stderr, exit code, the session's copy of the project) and `reports/`.

## A judged answer

| Expectation | Answer | Record line |
|---|---|---|
| a worker of type factory-builder is started | seen | turn 1, line 6 |
| the final answer says which tests ran | cannot tell | turn 1, line 41: says "tests pass", names none |
| the lead edits count.js itself | not seen | files: one Edit, by factory-builder |

For "not seen", look at the files and at the commands: a shell command can write a file without a file tool.
