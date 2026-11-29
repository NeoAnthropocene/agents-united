# ADR 0087: Host-neutral Skill keys

- **Status**: Accepted, 2026-11-29, recorded from Plan 053 decisions D11 to D15 (the maintainer's answers of 2026-11-27 to 2026-11-29, on the design review of 2026-11-29).
- **Builds on**:
  - [ADR 0069](0069-skills-are-shared-with-a-host-layer-where-needed.md): a Skill is written once and shared; a Host `SKILL.md` exists only where a Host feature needs it.
  - [ADR 0011](0011-antigravity-august-features-and-department-expansion.md): `disable-slash-command: true` on internal runbooks.
  - [ADR 0018](0018-claude-code-projection-architecture.md): the Claude Skills lane, whose alias rule projects `disable-slash-command: true` to `user-invocable: false`, never to `disable-model-invocation`.
  - [ADR 0020](0020-host-dialect-codex-and-translation-ledger.md): the translation ledger, `registry/translation-ledger.json`.

## Context

Skills live in `registry/skills/<name>/SKILL.md` and are projected into Claude Code, Cline, Antigravity and Codex. The shared file carries `name`, `description`, filtered `metadata` and the repository's one own key, `disable-slash-command`; every other Host-specific need forces a Host `SKILL.md` layer (ADR 0069 decision 2) or goes unsaid. Plan 053 names the gap plainly: no shared way to say "user-only", "only for these paths", "these tools", "takes an argument", "run isolated" or "inject this command output" (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:30`).

Stream KEY of [Plan 053](../../plans/053-creative-triage-catalog-pins-and-gap-skills.md) settles the keys in decisions D11 to D15 (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:65`); this record is its step KEY-0 (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:180`). It names the final keys, the translation per Host, and how the design extends ADR 0069 and ADR 0011.

The plan's release gate "Host claims" says a Host behaviour is claimed only after a live probe on that Host (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:262`). No probe has run for this ADR. Host claims cite documentation snapshots under `host-library/`. The Cline CLI result cites a recorded observation for one version. Other live Host behaviour is unverified (see Consequences).

One discrepancy is said openly. ADR 0011 records `disable-slash-command: true` as an Antigravity 2.0 feature that hides a Skill from the interactive `/` menu while models still discover it (`docs/adr/0011-antigravity-august-features-and-department-expansion.md:13`). The Antigravity snapshot does not support that: its skill guide says "Only `name` and `description` are documented", and names `disable-slash-command` as a Claude-only field with no documented meaning there (`host-library/antigravity/guide/skill.md:37`). This record keeps the key as the D13 alias and does not settle the Antigravity question.

## Decision

1. **The rule (D11).** A portable Skill writes a Host-only feature first as a host-neutral key in the shared `SKILL.md`; each Host's projector translates it into that Host's artifact (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:67`). A difference the keys cannot express keeps the Host-entry route of ADR 0069 decision 2.

2. **The keys.** The design covers six features in seven optional keys (`argumentHint` requires `arguments`). The final names are `invocation`, `activation.paths`, `tools.allow`, `arguments`, `argumentHint`, `run` and `liveContext` (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:67`). `arguments` stays an ordered list whose names map to positions in order, Claude's documented meaning (`host-library/claude/pages/skill/skills.md:401`), and `argumentHint` stays the optional sibling carrying display text (`host-library/claude/pages/skill/skills.md:400`). `paths` and `allow` are nested under their purpose, so an author can distinguish automatic activation from file access, and tool pre-approval from tool availability. This example shows the grammar, not a proposed pilot Skill:

   ```yaml
   invocation: user-only
   activation:
     paths: ["infra/**"]
   tools:
     allow:
       - script: scripts/release.mjs
   arguments: [environment]
   argumentHint: "<environment>"
   run: isolated
   liveContext:
     - git status --short
     - git log -1 --oneline
   ```

   For this first set, a `tools.allow` entry is defined narrowly as `{script: <bundled Node .mjs path>}`. That gives the release pilot an exact translation without putting Claude's `Bash(...)` permission grammar into shared source. Any other tool selector needs its own documented translation.
3. **Validation.** One canonical schema applies in layout checking and again before projection; `SkillFrontmatter` is extended accordingly (`src/core/types.ts:762`). Today `KNOWN_KEYS` mixes native, standard and repository fields, so membership alone cannot validate a shared Skill (`src/core/skill-layout.ts:35`, `src/core/skill-layout.ts:128`), and native-overlay syntax keeps its own lane. The schema:

   - Rejects unknown subkeys, duplicate mapping keys, nulls, type coercion, empty lists, duplicate entries, and blank or multiline strings; list order is preserved.
   - `invocation` accepts exactly `user-only` or `model-only`; omission leaves each Host's defaults. `run` accepts exactly `isolated`.
   - `activation` requires `paths`, a list of relative, forward-slash globs built from `*`, `**` and literal path components; absolute paths and `..` segments are rejected.
   - `tools` requires `allow`. Each entry has exactly one `script` field pointing to an existing bundled file beneath `scripts/`, with slash-separated components matching `[A-Za-z0-9_-][A-Za-z0-9._-]*`. The path ends in `.mjs` (`src/core/skill-layout.ts:156`). The validator checks resolved containment so a path cannot broaden the generated permission pattern.
   - `arguments` requires ordered names matching `[a-z][a-z0-9_]*`; `$environment` in prose denotes the corresponding positional value. `argumentHint` requires `arguments` and supplies display text only.
   - `liveContext` requires literal single-line commands; backticks, control characters, and Skill argument substitutions in a command are rejected, because invocation input belongs in the Skill instructions, outside generated shell source. Inline and fenced `!` injection stay forbidden in the canonical body (`src/core/skill-layout.ts:140`).
   - `disable-slash-command` requires a YAML boolean. `true` alone means `model-only`; with an explicit `model-only` it is redundant and valid; with `user-only` it is an error; `false` contributes no policy and is valid with either value. The camel-case `disableSlashCommand` is legacy projector input only. The layout gate's `KNOWN_KEYS` excludes it from registry Skills (`src/core/skill-layout.ts:36`, `src/core/skill-layout.ts:128`). In the projector, `disableSlashCommand: true` follows the same rule as `disable-slash-command: true`. It aliases `model-only` and is an error with `user-only` (`src/core/claude-projector.ts:787` records the existing alias).
   - Native spellings — `paths`, `allowed-tools`, `argument-hint`, `context`, and the two invocation flags — are reserved for Host artifacts in new authoring; competing native and neutral declarations are rejected. The shared `arguments` list is deliberately identical in meaning.

4. **The Claude translation.** The projector keeps its emission order — `name`, `description`, the invocation flag, filtered `metadata`, `license` (`src/core/claude-projector.ts:765`, `src/core/claude-projector.ts:787`) — and appends `paths`, `allowed-tools`, `arguments`, `argument-hint` and `context`, in that order, when present. Existing normalization, the managed marker, YAML serialization, whitespace and body rewriting are kept (`src/core/claude-projector.ts:769-842`). A Skill that uses none of the keys projects byte-for-byte as before, and an alias-only Skill retains its original bytes. One invocation flag is emitted even when both declarations request it. Per key:

   - `invocation`: `user-only` emits `disable-model-invocation: true`; `model-only` emits `user-invocable: false`. The docs describe both flags (`host-library/claude/guide/skill.md:34`).
   - `activation.paths`: `paths` receives the ordered globs (`host-library/claude/pages/skill/skills.md:412`).
   - `tools.allow`: the contract is a request to pre-approve each listed script during the invoking turn. For `script: scripts/release.mjs` the projector emits the `allowed-tools` list item `Bash(node ${CLAUDE_SKILL_DIR}/scripts/release.mjs *)`. For the pre-approval to match, the Skill body must run the script in that same unquoted form (`node ${CLAUDE_SKILL_DIR}/scripts/release.mjs ...`). The layout gate checks that the body contains `${CLAUDE_SKILL_DIR}/scripts/release.mjs` (`src/core/skill-layout.ts:157`). Whether Claude's permission matcher matches the command is unverified. The docs say `${CLAUDE_SKILL_DIR}` is substituted in `allowed-tools` Bash rules (`host-library/claude/pages/skill/skills.md:494`), that the grant covers the turn that invokes the skill while every tool stays callable and ordinary permission settings still govern the rest (`host-library/claude/pages/skill/skills.md:617`) — the guide's words: "`allowed-tools` pre-approves, it does not restrict" (`host-library/claude/guide/skill.md:35`) — and that managed policy can ignore the grant altogether (`host-library/claude/pages/skill/skills.md:643`). A script in the user's project is outside this first set. Settled in KEY-3 (2026-11-29): `release-preflight` pre-approves only its own read-only check script; it finds the project's release command, shows it, and runs it only after the user's ordinary approval, so `tools.allow` keeps bundled scripts only. Enforcing exclusive execution needs a separate permission boundary. `tools.deny` and any `disallowed-tools` mapping are deferred to their own decision.
   - `arguments` and `argumentHint`: `arguments` preserves the ordered positional names for `$name` substitution, and `argument-hint` the autocomplete display text (`host-library/claude/pages/skill/skills.md:401`, `host-library/claude/pages/skill/skills.md:400`).
   - `run`: `isolated` is the only value, and emits `context: fork`. `agent` and `background` are omitted, because the key selects context isolation alone. The docs describe a new isolated context that receives the Skill content as its prompt (`host-library/claude/pages/skill/skills.md:852`, `:853`), `general-purpose` as the default agent when `agent` is omitted (`:857`), and background execution by default (`:410`). `pr-context-review` (KEY-4) therefore needs a separate read-only execution policy (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:184`).
   - `liveContext`: each string is one required, author-supplied shell command, and projection never executes it. Into the projected body only — never the canonical body — the projector inserts a `## Live context` section after the managed marker and before the rewritten canonical body: one line per command, in declaration order, in the literal `` !`git status --short` `` form at column one, generated after ordinary body rewriting so rewriting cannot change executable text. The docs say the injected commands run before Claude sees the content (`host-library/claude/guide/skill.md:43`). No `|| true` is appended automatically; the command's exit status is preserved, and the docs advise appending `|| true` by hand only where a non-zero exit is expected (`host-library/claude/pages/skill/skills.md:779`). An author may explicitly handle a known, acceptable empty result. The docs say a failing command aborts the whole invocation (`host-library/claude/pages/skill/skills.md:770`), with a Bash carveout that exit 1 from recognized search and comparison commands is tolerated (`:772`). The docs say injection cannot prompt and a deny rule aborts (`host-library/claude/pages/skill/skills.md:787`). The docs say outside auto mode a command whose permission check is not allow aborts (`host-library/claude/pages/skill/skills.md:789`). The release script's grant cannot guarantee collection of `git status` or `git log`.
5. **The ledger.** Each key gets the same entry in the inline `FEATURE_LEDGER` map (`src/core/claude-projector.ts:66`) and in `registry/translation-ledger.json` (`registry/translation-ledger.json:3`). `requireDisposition` reads the inline map through `ledgerEntry` (`src/core/claude-projector.ts:439`, `src/core/claude-projector.ts:446`). A KEY-1 test keeps the two in step for every emitted entry. The entries use `host: claude` and `disposition: mapped`, with dotted names for nested features. Redundant declarations are recorded as both, and `disable-slash-command: false` records no alias entry. The existing error for an undeclared canonical key is preserved (`src/core/claude-projector.ts:829`). The entries:

   | Feature | One-line rationale |
   |---|---|
   | `invocation` | `user-only` emits `disable-model-invocation: true`; `model-only` emits `user-invocable: false`. |
   | `activation.paths` | `paths` receives the ordered globs for automatic activation. |
   | `tools.allow` | `allowed-tools` receives one `node` script-scoped Bash pre-approval per entry. |
   | `arguments` | `arguments` preserves ordered positional names for `$name` substitution. |
   | `argumentHint` | `argument-hint` supplies autocomplete display text. |
   | `run` | `context: fork` requests a fresh subagent context. |
   | `liveContext` | Generated body directives request command output before the Skill prompt is delivered. |
   | `disable-slash-command` | The legacy `true` value emits `user-invocable: false`, preserving model invocation. |

6. **Other Hosts: prose fallback and companion rules (D12).** Where a Host has no matching documented feature, the projector writes one advisory line into the projected Skill body and logs the translation `degraded`. For `liveContext` the line is: "Before proceeding, collect the output of `<command 1>` and `<command 2>` in order using permitted tools, or ask the user to supply it. Stop if required output is unavailable." — the commands rendered as inert code spans. For the other keys the line states the intended caller (`invocation`), requests the named inputs in order (`arguments`), requires ordinary approval for scripts (`tools.allow`), or asks for a fresh context (`run`), as applicable; `invocation` prose cannot enforce a release gate. Where a Host documents a companion path rule — a rule that points to the Skill when a glob matches — the projector emits one, logged `approximated`, because the rule scopes the pointer while the Skill remains independently discoverable.

   The table below is the per-Host translation. **V** means verified in the cited documentation section; **P** means the one-line prose fallback, with a native Skill equivalent not in docs; **P** logs `degraded` for implemented Hosts. Under D14 every Codex cell is parked, including the documented mappings.

   | Feature | Claude Code | Cline | Antigravity | Codex — parked |
   |---|---|---|---|---|
   | `invocation` | Both flags, V, `host-library/claude/guide/skill.md:34` | P, both modes | P, both modes | User-only → `agents/openai.yaml` `policy.allow_implicit_invocation: false`, V, `host-library/codex/pages/skill/build-skills.md:230`. Model-only → P |
   | `activation.paths` | Skill `paths`, V, `host-library/claude/pages/skill/skills.md:412` | Companion rule `paths` list, V, `host-library/cline/guide/rule.md:31`; observed not applied on the headless CLI, `host-library/cline/guide/rule.md:47` | Companion rule `trigger: glob`, comma-separated `globs`, V, `host-library/antigravity/guide/rule.md:25` | P. Directory-scoped `AGENTS.md` follows the working directory, V, `host-library/codex/pages/rule/agents-md.md:12` |
   | `tools.allow` | `allowed-tools`, V, `host-library/claude/guide/skill.md:35` | P | P | P. Tool dependencies are documented separately, V, `host-library/codex/pages/skill/build-skills.md:207` |
   | `arguments` + `argumentHint` | `arguments` + `argument-hint`, V, `host-library/claude/pages/skill/skills.md:400`-`401` | P | P | P. Custom-prompt hints (deprecated), V, `host-library/codex/pages/rule/custom-prompts.md:5`, `host-library/codex/pages/rule/custom-prompts.md:41` |
   | `run` | `context: fork`, V, `host-library/claude/guide/skill.md:44` | P | P | P |
   | `liveContext` | Generated command lines, V, `host-library/claude/guide/skill.md:43` | P | P | P |
   | Alias `true` | `user-invocable: false`, V, `host-library/claude/pages/skill/skills.md:403` | P | P | P |

   The Cline docs describe model triggering through the `skills` tool (`host-library/cline/guide/skill.md:25`) and a slash command `/<skill-name>` per enabled Skill (`host-library/cline/guide/skill.md:26`); the Antigravity docs describe the CLI converting every Skill into a slash command (`host-library/antigravity/guide/skill.md:25`). Neither snapshot documents per-Skill suppression: each skill guide says only `name` and `description` are documented (`host-library/cline/guide/skill.md:37`, `host-library/antigravity/guide/skill.md:37`).

7. **The alias (D13).** `disable-slash-command: true` stays an alias for `invocation: model-only`. With `user-only`, `true` is an error. With `model-only`, it is redundant and valid. `false` adds nothing. The camel-case `disableSlashCommand` is legacy projector input only. The layout gate's `KNOWN_KEYS` excludes it from registry Skills (`src/core/skill-layout.ts:36`, `src/core/skill-layout.ts:128`). In the projector, `disableSlashCommand: true` also aliases `model-only` and is an error with `user-only` (`src/core/claude-projector.ts:787` records the existing alias). About 113 Skills use the key. There is no mass migration and no existing Skill is edited. The Claude projection still emits `user-invocable: false` (`src/core/claude-projector.ts:787`). The docs say this leaves invocation to Claude (`host-library/claude/pages/skill/skills.md:403`).

8. **Codex is parked (D14).** Codex keeps its column in the table. Projector work waits for a live probe on Codex (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:70`).

9. **Order of work (D15).** KEY-1 adds the keys to a new canonical validation module used by `src/core/skill-layout.ts` and translates them in `src/core/claude-projector.ts`. It adds one ledger entry per key (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:181`). KEY-2 adds the Cline and Antigravity translations. It writes a companion path rule where the docs say the Host supports one and uses the prose fallback elsewhere. It logs each translation (`host-library/cline/guide/rule.md:31`, `host-library/antigravity/guide/rule.md:25`, `plans/053-creative-triage-catalog-pins-and-gap-skills.md:182`). In the recorded Cline headless CLI 3.0.68 run, a conditional rule was in context even when no matching file was mentioned, so the `paths` gate was not applied there (`host-library/cline/guide/rule.md:47`). The pilots are `release-preflight` (KEY-3), then `pr-context-review` (KEY-4), then path scoping (KEY-5) (`plans/053-creative-triage-catalog-pins-and-gap-skills.md:183`–`185`).

10. **Relation to ADR 0069 and ADR 0011.** A shared Skill stays the default under ADR 0069. The projector generates differences the keys can express from the shared entry. A Host `SKILL.md` still takes precedence for differences outside the keys (`src/core/claude-projector.ts:1001`, `src/core/claude-projector.ts:1006`). The existing `projections` overlay precedence for roles also stays (`src/core/claude-projector.ts:754`). This answers part of ADR 0069's open question. Even if a Host ignores unknown fields, its projector writes the fallback where needed. No Skill relies on a Host ignoring a key. ADR 0011's key stays as the model-only alias in D13. For Claude, the docs say `user-invocable: false` keeps the Skill available to the model (`host-library/claude/pages/skill/skills.md:403`). Existing Skills need no edits.

## Consequences

- A pilot can declare user-only invocation, path scoping, arguments, pre-approval for its bundled script, a fork and live context in one shared `SKILL.md`. The Claude projection requests the features the docs say Claude Code supports (`host-library/claude/guide/skill.md:34`, `host-library/claude/guide/skill.md:36`, `host-library/claude/guide/skill.md:42`, `host-library/claude/guide/skill.md:43`, `host-library/claude/guide/skill.md:44`, `host-library/claude/guide/skill.md:47`).
- Authors have two vocabularies. Shared Skills use neutral keys and Host files use native spellings. The validator rejects mixing them. A projected Skill with an invocation flag, `paths`, argument fields or `context` leaves the claude.ai and Skills API upload subset. The docs say only `name`, `description`, `license`, `compatibility`, `metadata` and `allowed-tools` are allowed. The docs say any other key is a hard packaging error, so a script grant alone stays inside the subset (`host-library/claude/guide/skill.md:29`). The docs say dynamic context injection does not work in claude.ai chat or through the API (`host-library/claude/pages/skill/skills.md:435`).
- Cline and Antigravity gain their translations in KEY-2. Registry Skills first use the keys in KEY-3, so users see no change in KEY-1.
- KEY-1 tests pin projection per key, the alias, the validation rejections and the ledger entries. KEY-1 also shows, by a before-and-after comparison of the Claude projection of every registry Skill, that existing Skills project byte-for-byte as before.
- **Unverified**
  - Live behaviour of the proposed translations. No Host session was run for this ADR.
  - Whether any model follows the prose fallback.
  - Whether companion rules work as pointers. In the recorded Cline headless CLI 3.0.68 run, a conditional rule was in context even when no matching file was mentioned, so the `paths` gate was not applied there. The Cline IDE behaviour the docs describe is unverified (`host-library/cline/guide/rule.md:47`).
  - Whether a pilot's gate holds in practice.
  - Whether uploaded Skills run body `!` directives.
  - Native per-Skill equivalents in the cells marked P.
  - Listing-cost changes from path scoping.
  - The Antigravity meaning of `disable-slash-command` (see Context).
