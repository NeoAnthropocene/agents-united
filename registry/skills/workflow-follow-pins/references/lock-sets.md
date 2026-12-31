# Locked sets

`detect-pins.mjs` follows single pins. `check-lock-sets.mjs` asks osv.dev about every package of the whole locked sets in `registry/lock-sets.json`: the npm lock, the locked Python sets of the 3D converters, the label scripts and the fframes `Cargo.lock`.

## Run it

```bash
node registry/skills/workflow-follow-pins/scripts/check-lock-sets.mjs --out <folder>
```

Options: `--set <id>` for one set, `--root <checkout>`, `--today YYYY-MM-DD`. It only reads from api.osv.dev. Nothing is installed or run.

You get one line per set, then the new and changed flaws, worst first, 20 lines at most. `<folder>/lock-sets.json` holds the full list. Development packages of the npm lock are only counted; they do not change the exit code.

| Exit | Meaning |
| --- | --- |
| 0 | Everything read, nothing new |
| 1 | A new or changed flaw, or a stale note |
| 2 | Not everything was read, or a wrong option |

"None known in osv.dev" is not "clean". On 2026-12-25 osv.dev alone missed four flaws that the projects had published. Read the project's own advisory page before you call a package safe.

## Write a note

A note says why a known flaw does not hit our use of the set. Read the advisory and our code first. Add to `notes` in `registry/lock-sets.json`:

```json
{ "set": "converter-triposr", "package": "pillow", "version": "10.1.0", "advisory": "GHSA-....", "verdict": "not-reached", "reason": "We never save TIFF.", "checked": "YYYY-MM-DD", "by": "who checked" }
```

- `verdict`: `not-reached` (our use cannot trigger it), `accepted` (it can, and a person accepts that), `fix-later` (it waits for a planned update).
- `advisory`: any name of the flaw (GHSA, PYSEC, RUSTSEC or CVE).
- A note counts for one package version in one set. When the version changes, the run reports the note as stale: check again, then move or remove it.
- When the advisory changes after `checked`, the flaw comes back as `changed`.

## Change a lock

A note never changes a lock. Updating a locked set is a separate change with its own review and tests: new hashes, a new approval by the users and, for the 3D converters, a run on the graphics card.
