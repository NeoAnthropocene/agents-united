# ADR 0145: Departments and single items reach Claude Code as Bundles do

- **Status**: Proposed, 2026-12-30.
- **Governs**: what `agents add`, `update`, `remove`, `doctor` and `start` do with a whole department (`domain:<name>`) and with an agent, Skill or workflow that is added on its own.
- **Amends**: [ADR 0019](0019-universal-coverage-rule.md), for the files that an add-on Bundle has from its parent.
- **Builds on**: [ADR 0018](0018-claude-code-projection-architecture.md), [ADR 0022](0022-canonical-store-optional-installs.md), [ADR 0142](0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md). It closes gap G3 of [ADR 0020](0020-host-dialect-codex-and-translation-ledger.md) for Claude Code.

## Context

`agents add git-guardrails` wrote the Skill to the library in `.claude/.agents-universe/` and nowhere else. `agents add domain:engineering` wrote 19 files where its Bundles, added one by one, write 430. Claude Code does not read the library, so it could use none of the Skills, workflows and rules. `agents doctor` said that everything was healthy.

The installer planned the files for Claude Code from the definition of a Bundle. A department and a single item have none, so they took a second path that wrote only roles and their guard scripts. The doctor left them out for the same reason.

A Bundle could also lose files. `devops-engineering` writes 230 files, many of them from its parent `software-engineering`. With both installed, removing the parent left 95, and the doctor said that everything was healthy. All 24 Bundles with a parent had this fault, and two of them side by side took files from each other.

A single item also had no owner in the lockfile. It went away when a Bundle with the same item was removed, and `agents remove <item>` could take an item out of a Bundle's record while its copy stayed.

## Decision

1. **One planner.** The installer, its dry run, the list of saves and the doctor ask the same function for the files of an install (`src/core/claude-plan.ts`).
   - A Bundle is planned as before.
   - A department is planned as its Bundles one by one. A test compares the paths and the bytes for all seven departments, native and translated.
   - A single item is planned with the definition of a Bundle that brings it, narrowed to the item. It has the same form there and alone. A lead takes the team of the Bundle it leads. An agent whose Bundles all install it under another name (`nativeRoles`) gets that name.
2. **A single item is an owner.** `installed.items` lists it by its plain name, and `item:<name>` stands in the owner lists beside Bundles and departments. A file goes when its last owner goes. A lockfile without the list reads as before.
   An installed Bundle keeps every file its own install writes until it is removed itself, also the files it has from its parent and does not own. Before anything is removed, each remaining Bundle that needs a file is written down as an owner of it. What it needs is read from the registry, so the order of the installs and the age of the lockfile change nothing. A test does this for all 24 Bundles with a parent, in both orders.
3. **One owner names one item.** The name is always the full name in the registry: `subagent-backend-architect`, `workflow-test`, `git-guardrails`. No agent and Skill share a full name, and a test keeps it so. A short name can fit two things (`research` is a short name of a Bundle and of a workflow), so it is never recorded.
   A name counts only as the registry writes it, on every system. `Git-Guardrails` and `git-guardrails/` are refused, and the command suggests the right name. On Windows they led to the same files and became a second owner.
4. **Short names of agents work.** `agents add backend-architect` finds `subagent-backend-architect`, as `test` finds `workflow-test`. An exact name always wins. A short name that fits an agent and a workflow is an error that names both.
5. **`remove` takes exactly the named item, and only if it was added on its own.** An item that only a Bundle or a department brings is not removed: the command names the Bundle and ends with exit code 1, as `update` does.
6. **An incomplete install is repaired by `agents update`.** The earlier versions gave a single item no owner at all, and every file of a Bundle the name of the Bundle. So a record without an owner is a single item. Each command that reads the lockfile treats it as one; `add`, `update` and `remove` also write it down. `remove` therefore works before any update.
7. **The doctor names what is not installed.** For each Bundle, department and single item it plans the files for Claude Code and counts those that the lockfile does not name. An earlier version never wrote them, or removed them with another Bundle. The repair it names is `agents update`.
   A file that was written and that the user then deleted still has its record, so it is not counted here. The doctor lists it as a missing file, as it does for a Bundle.
8. **A department starts the lead of its first Bundle that has one.** The result and `agents start` name this lead.
9. **A Bundle that is under construction is left out of its department,** because it cannot be installed alone either. The result says so in one line.

## Consequences and limits

- A department now writes many more files: 430 in place of 19 for engineering. This is what its Bundles write.
- A single agent brings its role and guard scripts, not the Skills and rules its text names. The Bundle brings those.
- An MCP server that an earlier version wired for a single agent in Antigravity had the owner `unbundled`, which nothing released. It now follows the single agents, and goes with the last of them.
- After a CLI update that adds a file to a Bundle, the doctor counts that file until `agents update` has run.
- The doctor makes this check for Claude Code only.
- A lead that is added alone gets the team of the first Bundle that it leads. In a translated install this replaces the text of the same lead from another Bundle, as adding that first Bundle does.
- A Skill that Claude Code does not support (`generative-ui`) is still not written for it. The result says so.
- An item that was added after its Bundle by an earlier version has no trace of its own in the lockfile. It counts as part of the Bundle. Add it again to keep it on its own.
- An earlier development version that meets `installed.items`:
  - removes the lockfile with the last Bundle, while the files of a single item stay in `.claude/`. Adding the item or the Bundle again takes these files over, because their text is ours;
  - leaves the copy in `.claude/` when it removes a single item;
  - says in `doctor` that these files belong to a Bundle that is not installed.
- `agents-united` 0.15.0, the last release under the former name, does not look at this lockfile. It finds nothing and changes nothing.

## Alternatives that were rejected

- **A department as an entry for each of its Bundles.** `agents remove domain:<name>` could then not tell a Bundle that was added on its own from one that the department brought.
- **Entries with a kind in the list (`skills/git-guardrails`).** The earlier development version refuses a lockfile with a slash in a name, so `update` and `remove` would stop there.
