# Team B: host features our Skills do not use yet

Research only. Repo: /home/user/au (dev). All counts come from grep/awk over `registry/skills/*/SKILL.md` (219 portable Skills) and `registry/hosts/claude/skills/*/SKILL.md` (8 native Claude Skills), run in this session. "Verified" = read in the local host-library snapshot. "Claimed" = inferred, or the snapshot is thin. No web search was needed. Changelog entries carry no dates; the docs pull of 2026-09-27 matches Claude 2.1.285, so "recent" below means 2.1.286 to 2.1.319 (roughly Oct to Nov 2026).

## 0. Finding that shapes everything

The Claude projector (`src/core/claude-projector.ts` ~L783-830) keeps only `name`, `description`, `metadata.{author,version,icon,source,license}`, `license`, and maps the repo-own `disable-slash-command` to `user-invocable: false`. Any other canonical key needs a recorded disposition. The Claude guide (`host-library/claude/guide/skill.md`) adds that a skill which must also upload to claude.ai or the Skills API may only use six keys.

So the portable lane cannot carry `allowed-tools`, `argument-hint`, `paths`, `hooks`, `context`, `model`, `effort` and the rest. Only the native lane (`registry/hosts/claude/skills/`, 8 Skills, all in the agent-factory bundle) can. That is why those features sit at 0.

Most candidates below need a native Claude overlay for an existing portable Skill, or a Skill whose body uses a runtime tool the host already has. Overlays are cheap because `skill-layout.ts` `KNOWN_KEYS` already accepts every Claude frontmatter key.

Side findings:
- `registry/translation-ledger.json` says Claude "workflows" are `unsupported`, yet `registry/hosts/claude/workflows/` ships 3 JS workflows (`workflow-implement`, `workflow-review`, `workflow-test`). The ledger entry looks stale.
- Claude guide says `disable-model-invocation` is the way to make side-effect skills user-only. 113 Skills use `disable-slash-command`, which maps to the opposite polarity (model-only). 0 Skills use `disable-model-invocation`.

## (a) Feature-usage table

Count = Skills using it (portable 219 / native 8 unless noted).

| Feature | Host | Doc path | # Skills | Examples / note |
|---|---|---|---|---|
| `name`, `description`, `metadata` | all | guide/skill.md | 219 | baseline |
| `disable-slash-command` (repo-own) | Claude, AGY | docs/adr/0011, claude-projector.ts | 113 | maps to `user-invocable:false` |
| `${CLAUDE_SKILL_DIR}` in body | Claude | claude/guide/skill.md "string substitutions" | 56 | author-bundle, audio-post-production |
| `scripts/` / `references/` / `assets/` / `examples/` / `evals/` | all | skill guides | 36 / 77 / 26 / 59 / 60 | well used; `evals/` never run by a host tool |
| `context: fork` + `agent` + `background` | Claude | claude/guide/skill.md "Run skills in a subagent" | 0 portable, 4 native | author-skill, author-bundle, author-contract, author-rule |
| `user-invocable: false` | Claude | same | 0 portable (projected from 113), 4 native | factory loaders |
| `allowed-tools` / `disallowed-tools` | Claude | skills.md#pre-approve-tools-for-a-skill | 0 | verified by awk over both lanes |
| `argument-hint`, `arguments`, `$ARGUMENTS`, `$N` | Claude | skills.md#pass-arguments-to-skills | 0 | no Skill takes an argument |
| Dynamic `` !`cmd` `` injection / ```` ```! ```` fence | Claude | skills.md#inject-dynamic-context | 0 | |
| `disable-model-invocation` | Claude | skills.md#control-who-invokes-a-skill | 0 | deploy/release Skills are model-invocable |
| `paths:` auto-activation | Claude | claude/guide/skill.md frontmatter | 0 | terraform-*, react-best-practices etc. always listed |
| `hooks:` in skill frontmatter (`once: true`) | Claude (AGY has `.agents/hooks.json`) | hook.md "Hooks in skills and agents" | 0 | agents carry hooks (75/75), skills none |
| `model`, `effort`, `when_to_use`, `shell` | Claude | frontmatter reference | 0 | |
| `${CLAUDE_EFFORT}`, `${CLAUDE_SESSION_ID}`, `${CLAUDE_PROJECT_DIR}` | Claude | string substitutions | 0 | |
| Monitor tool (`Monitor`, `TaskStop`) | Claude | guide/tools.md L24, pages/tools/tools-reference.md#monitor-tool | 0 | changelog 2.1.310 widened availability; 2.1.319 MCP tasks |
| `/loop`, `ScheduleWakeup`, `CronCreate` | Claude | tools-reference.md | 2 | remotion-production, workflow-agency-motion-production |
| `/schedule`, `RemoteTrigger` (cloud routines) | Claude | tools-reference.md L45 | 1 | supply-chain-risk-audit (mention only) |
| `PushNotification` | Claude | tools-reference.md L42 | 0 | |
| Dynamic workflows (Workflow tool, JS) | Claude | pages/orchestration/workflows.md | 0 Skills (3 JS files under hosts/claude/workflows) | no Skill tells the model when to launch one |
| Agent Teams / `SendMessage` | Claude | pages/orchestration/agent-teams.md | 6 mention, 0 `SendMessage` | coordinate-artifact only |
| `/teamwork` agent teams | Antigravity | antigravity/pages/orchestration/teamwork.md | 0 | adversarial verification gates, integrity modes |
| Worktrees (`isolation: worktree`, `-w`, EnterWorktree) | Claude, Codex | agent.md; codex/pages/orchestration/git-worktrees.md | 1 | host-agent-router |
| `AskUserQuestion` / Cline `ask_question` | Claude, Cline | tools.md | 1 | agency-brief-and-premises |
| Plan mode / `/plan` / Plan-Act | Claude, AGY, Cline | permission-modes.md; antigravity plan.md; cline plan-and-act.md | 0 | |
| `SubagentHandback` | Claude | claude/guide/agent.md | 2 | evaluate-artifact, sync-host |
| `/skill-doctor`, `claude plugin validate/eval`, `/doctor prompt-audit` | Claude | skills.md#find-unused-skills; changelog (plugin eval, prompt-audit) | 0 | 60 Skills ship `evals/` but none uses host tooling |
| Output styles, statusline | Claude | settings.md | 0 / 2 (repo-doctor mentions) | |
| CLAUDE.md / AGENTS.md / `.claude/rules` `paths` rules | Claude, Codex, Cline, AGY | rule.md, memory.md | 1 / 1 | modern-web-guidance only |
| Plugins + marketplaces, plugin hooks/monitors | all | plugin.md per host | 0 Skills | bundles ship via `agents add`, not plugin form |
| MCP resources/prompts/tasks | Claude | mcp.md; changelog 2.1.319 | 0 | mcp-setup covers setup only |
| Codex `agents/openai.yaml` (`allow_implicit_invocation`, `dependencies`) | Codex | codex/pages/skill/build-skills.md L205-230 | 0 | projection unverified |
| Codex scheduled tasks (automations), hooks | Codex | codex/pages/orchestration/automations.md; hook/hooks.md | 0 | |
| Cline `schedule` (cron CLI), Kanban, Agent Teams | Cline | cline/pages/orchestration/scheduling.md, agent-teams.md | 0 | |
| AGY sidecars (`schedule` builtin), `agy plugin`, `/plan` | Antigravity | antigravity/pages/orchestration/sidecars.md, plugins.md | 0 | |

## (b) Candidate Skills

Bundle names are from `registry/bundles.json`.

### 1. path-scoped-skill-overlays (upgrade of ~10 existing Skills) — priority HIGH, effort S
- Purpose: add Claude `paths:` globs to stack-specific Skills so they appear and activate only on matching files.
- Targets: terraform-style-guide, terraform-test-patterns, azure-infrastructure-bicep, react-best-practices, expo-cicd-workflows, maestro-mobile-testing, graphql-schema-design, postgres-best-practices.
- Bundles: devops-engineering, frontend-engineering, mobile-development, backend-distributed-systems. Cuts always-on listing cost; the 1,536-char listing cap and "least-invoked descriptions dropped first" behaviour are in the guide.
- Evidence: verified, `claude/guide/skill.md` "paths limits automatic activation"; `/skill-doctor` (context cost).
- Overlap: none. Portable: Claude only; other hosts ignore the overlay and keep the portable copy.
- Needs the native-overlay mechanism (section 0).

### 2. pr-context-review (upgrade of requesting-code-review / security-diff-review) — priority HIGH, effort S-M
- Purpose: a user-invoked review Skill taking a PR number, `argument-hint: [pr]`, pulling live context with `` !`gh pr diff $ARGUMENTS` ``, `context: fork` + `agent: Explore`, and `allowed-tools: Bash(gh pr *)`.
- Bundles: software-engineering, secops-application-security. Zero context-gathering turns; read-only fork keeps the main thread clean.
- Evidence: verified, skills.md "Inject dynamic context", "Run skills in a subagent", "Pre-approve tools".
- Overlap: security-diff-review, requesting-code-review, receiving-code-review, `workflow-review.js`, host bundled `/code-review` (the Skill should add the repo's own review dimensions, not replace it).
- Portability: Claude-only features; the portable body falls back to "run `gh pr diff`" prose on Cline, Antigravity and Codex.

### 3. recurring-health-sweep (new Skill) — priority HIGH, effort M
- Purpose: set up a recurring run of an existing audit (seo-audit, supply-chain-risk-audit, accessibility-audit, dependency-management) with host-correct scheduling and a result destination.
- Host mapping:
  - Claude: `/loop` for session scope, `/schedule` or RemoteTrigger for cloud scope.
  - Codex: scheduled tasks (automations.md).
  - Cline: `cline` schedule with cron (scheduling.md).
  - Antigravity: sidecar `schedule` builtin.
- Bundles: seo-content-marketing, secops-application-security, devops-engineering, qa-automation. Today audits are one-shot; the ask "tell me when it regresses" has no home.
- Evidence: verified (all four snapshots); recent Claude changes: `/loop` self-paced now ends unless it reschedules (2.1.319), `permissions.denyInsteadOfPrompting` for unattended runs (2.1.319), `/schedule` connector warning (2.1.317), Loops breakdown in `/usage`.
- Overlap: supply-chain-risk-audit and content-calendar-strategy mention scheduling in a line. Host-agent-router is about routing, not scheduling.
- Portability: all four hosts, with a different command per host. Codex projection unverified, so mark it claimed.

### 4. skill-host-eval (new Skill, agent-factory) — priority HIGH, effort M
- Purpose: run the host's own checks on a drafted or installed Skill and report: `claude plugin validate`, `claude plugin eval` with `disallowed_tools`, `/skill-doctor` unused-and-cost report, `/doctor prompt-audit` on skill bodies, plus `claude --debug` frontmatter parse errors.
- Bundles: agent-factory (extends evaluate-artifact and repo-doctor). 60 Skills ship `evals/` that no host tool executes.
- Evidence: verified, skills.md#find-unused-skills and "Check a skills directory before shipping"; changelog entries for `plugin eval`, `--disallow-tools`, `prompt-audit` (claimed for exact flags; read `--help` at run time).
- Overlap: evaluate-artifact (independent quality review, not host tooling), repo-doctor (repo health), author-skill.
- Portability: Claude lane only; for Antigravity add the CLI plugin-validation warning at 24 KB bodies (guide says untested).

### 5. ci-and-deploy-watch (upgrade of workflow-deploy-staging, sentry-incident-triage, telemetry-monitoring) — priority HIGH, effort M
- Purpose: use the Monitor tool to stream a build, test run, deploy log or poll loop and react per line instead of polling with sleeps; stop with TaskStop; notify via PushNotification.
- Bundles: devops-engineering, sysops-sre, qa-automation.
- Evidence: verified, tools.md "Monitor streams each output line... deadline 5 min default, max 30"; changelog 2.1.310 (Monitor on Bedrock/Vertex/Foundry), 2.1.319 (Monitor WebSocket permission rule, MCP tasks in terminal).
- Overlap: none in Skills (0 use Monitor). Needs `allowed-tools: Monitor(...)` rules matching Bash patterns.
- Portability: Claude only; other hosts fall back to bounded polling prose.

### 6. gpu-job-babysitter (upgrade of hf-managed-jobs, runpod-gpu-orchestration, workflow-serverless-gpu-deploy, hf-model-training) — priority MEDIUM, effort S-M
- Purpose: long training or serverless jobs run in background, with Monitor on the log, `ScheduleWakeup`/`/loop` for checkpoints, PushNotification on done or failed, and a handoff note on resume.
- Bundles: ai-ml-engineering. Evidence: verified (tools-reference.md L39-47); `/loop` wakeups survive updates (2.1.288 note).
- Overlap: those four Skills mention checkpoints and `background` in prose only. Could be merged into candidate 5 as one Skill if the maintainers prefer fewer Skills.
- Portability: Claude only; Codex automations and Cline schedule cover the periodic check.

### 7. release-preflight (upgrade of workflow-deploy-staging, workflow-app-store-release, finishing-a-development-branch, vercel-deploy-best-practices) — priority MEDIUM-HIGH, effort S
- Purpose: a user-only release gate: `disable-model-invocation: true` (so the model never self-starts a deploy), `argument-hint: [env]`, injected `git status`/`git log` context, and `allowed-tools` scoped to the repo's release script.
- Bundles: devops-engineering, mobile-development, frontend-engineering.
- Evidence: verified, skills.md "Control who invokes a skill" ("use the first for anything with side effects such as deploy or commit"); today 0 Skills use it.
- Overlap: managed PreToolUse guard (blocks `vercel --prod`) enforces; this adds the intent gate. Partial overlap with git-guardrails.
- Portability: Claude overlay only; Antigravity `disable-slash-command` is the opposite control, so keep portable prose "ask the user first".

### 8. skill-scoped-guard-hooks (upgrade of git-guardrails) — priority MEDIUM, effort S
- Purpose: git-guardrails carries a frontmatter `hooks:` PreToolUse entry (with `once: true` where right) that is active only after the Skill is invoked, e.g. block force-push and `git reset --hard` while a rebase Skill runs.
- Bundles: software-engineering. Evidence: verified, hook.md "Hooks in skills and agents", changelog 2.1.303 (limit 1,024 hooks per source), 2.1.295 `onFailure: "block"`.
- Overlap: the managed guard (`agents-united-guard.js`) already blocks the worst cases on every role; this adds task-specific rules. Antigravity has a hooks.json mapped route; Cline has no end-user hook file (docs/host-primitive-matrix.md).
- Risk: skill hooks are untrusted-project execution paths; keep scripts under `${CLAUDE_SKILL_DIR}` and audited.

### 9. fanout-audit-workflow (new Skill, backed by a new JS workflow) — priority MEDIUM, effort L
- Purpose: tell the model when to launch a dynamic workflow (Workflow tool) for "audit N files for the same issue", "migrate many files", "keep fixing until a check passes", with `args` input, the approval step and the size guideline.
- Bundles: secops-application-security, qa-automation, seo-content-marketing (programmatic-seo, technical-seo-audit), frontend-engineering.
- Evidence: verified, pages/orchestration/workflows.md ("Audit many files", "Keep fixing until a check passes", "Distribute a workflow in a plugin"); changelog: `CLAUDE_CODE_WORKFLOW_MAX_CONCURRENT_AGENTS`, workflow size setting, `/workflows`.
- Overlap: `registry/hosts/claude/workflows/workflow-review.js` pattern, `workflow-*` Skills (those are runbooks, not Workflow tool scripts), bundled `/batch`. Resolve the ledger "unsupported" entry first.
- Portability: Claude only; Cline gets markdown workflows already; Antigravity workflows are deprecated from 2026-11-01 (ledger).

### 10. adversarial-debug-panel (upgrade of systematic-debugging / workflow-diagnose / subagent-driven-development) — priority MEDIUM, effort M
- Purpose: competing-hypotheses debugging with a skeptic role: Claude Agent Teams (named teammates, `SendMessage`) and Antigravity `/teamwork` (adversarial verification gates, integrity modes).
- Bundles: software-engineering, sysops-sre (incident-triage).
- Evidence: verified, claude/pages/orchestration/agent-teams.md; antigravity/pages/orchestration/teamwork.md; matrix says Tier-2 packages own team mode.
- Overlap: coordinate-artifact (factory), `workflow-review.js` verify phase. Constraint: Tier-1 specialists stay hub-and-spoke (deltas.json), so the Skill must be consumed by an orchestrator or Tier-2 package. Agent Teams may need a setting enabled (claimed; check agent-teams.md).

### 11. agents-md-curator (new Skill) — priority MEDIUM-HIGH, effort M
- Purpose: audit and generate the always-on instruction layer for one repo across hosts: `AGENTS.md` (Codex, Cline, Antigravity read it), CLAUDE.md with an `@AGENTS.md` import, path-scoped `.claude/rules/*.md`, and size/budget checks (Antigravity 24 KB per rule, about 20k tokens aggregate).
- Bundles: universal-skills, software-engineering, agent-factory. Every Bundle user hits this in session one; only modern-web-guidance and repo-doctor touch it today.
- Evidence: verified, claude/guide/rule.md and pages/rule/memory.md; docs/host-primitive-matrix.md section 3; changelog `/doctor prompt-audit` (CLAUDE.md audit).
- Overlap: author-rule (writes registry rules, not user repos), host bundled `/init`, repo-doctor (this repo only). Fully cross-host.

### 12. structured-interview-upgrade (upgrade of grill-me, grill-with-docs, workflow-grill, agency-brief-and-premises) — priority MEDIUM-LOW, effort S
- Purpose: use the host's structured question tool (Claude `AskUserQuestion`, Cline `ask_question`, Antigravity question step) for option-style premises instead of free text; only 1 Skill does.
- Bundles: software-engineering, digital-agency, business-strategy.
- Evidence: verified existence in tools.md and cline changelog 4.1.26 (`ask_question` fixes); `permissions.denyInsteadOfPrompting` (2.1.319) means interviews must degrade when unattended, so add that branch.
- Overlap: the four named Skills (upstream-synced grill-me is Matt Pocock's; use a native overlay, do not rewrite). Portable: all three hosts.

### 13. codex-skill-metadata (upgrade of author-skill / sync-host Codex lane) — priority LOW, effort S
- Purpose: emit `agents/openai.yaml` with `allow_implicit_invocation: false` for side-effect Skills and `dependencies` for tool needs.
- Bundles: agent-factory. Evidence: verified in codex/pages/skill/build-skills.md L205-230, but the Codex projection is unverified in this repo, so treat as claimed until a live probe exists.
- Overlap: none. Codex not an active host in the matrix (3 active hosts), so keep it parked.

## Suggested order
1. Build the native-overlay mechanism, then ship 1 (paths), 2 (pr-context-review) and 7 (release-preflight) as the first batch: all S effort, all verified, all Claude-lane wins.
2. Then 3 (recurring-health-sweep) and 5 (ci-and-deploy-watch), which are the only ones whose runtime tools no Skill touches and which have a cross-host story.
3. 4 (skill-host-eval) supports quality work on everything above.
4. 9 and 10 depend on maintainer decisions (ledger "workflows" entry, hub-and-spoke rule).

## Not recommended
- Output styles, statusline: user preference surfaces, not Skill territory (repo-doctor already mentions statusline).
- Plugins and marketplaces as a Skill: delivery is `agents add`; revisit only if plugin form becomes a lane.
- Plan mode skill: bundled host features already cover it; 0 Skills use it, but no Bundle user need was found.
