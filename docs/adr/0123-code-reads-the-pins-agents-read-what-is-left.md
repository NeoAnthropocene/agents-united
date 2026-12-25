# ADR 0123: Code reads the tested pins, agents read what is left

- **Status**: Proposed, 2026-12-25. It counts when the maintainer merges the pull request.
- **Written by**: an AI session (the team lead of the pin maintenance task).
- **Builds on**: [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md), [ADR 0090](0090-comfy-mcp-follows-latest.md), [ADR 0099](0099-hyperframes-follows-latest-after-a-security-check.md), [ADR 0101](0101-remotion-follows-latest-and-its-skills-are-read-at-a-pin.md) and [ADR 0122](0122-minimum-age-lifted-for-named-versions.md).

## Context

ADR 0085 gave us one list of pins and a workflow to follow it. The workflow had never done a full review. On 2026-12-25, 88 rows were due, the oldest since 2026-12-06, and the tests would have failed from 2027-01-06.

A dry run of the old workflow on those rows showed four faults:

- Agents did all the reading. It took 12 minutes, and a claimed security fix came without its source.
- It could not say if a row was really read.
- A held update got a new date and was then forgotten.
- It did not know the approval of ADR 0101, so it held Remotion.

## Decision

1. **Scripts read, code decides, agents judge.** `detect-pins.mjs` reads every source except remote services. `compare-packages.mjs` compares the archives without running them. An agent gets only a row that the scripts cannot settle.
2. **Every read is proved** with address, version, date and time. A failed, empty or limited answer is "not read". It is never "nothing newer", and the row keeps its date. The same holds for a list that is cut off: the newest 100 releases of assistant-ui reached back six days only, so the notes after our pin were missing. The script now reads further pages until they are older than the pin.
3. **osv.dev alone never makes a row clean.** On 2026-12-25 it listed nothing for urllib3 2.8.0, while the project's own page had listed four advisories for ten days. Without that page a row goes to a person. The first lines of every report name the pins that stay on a version with a known advisory, and until when.
4. **Release notes are searched for security fixes.** PyYAML 6.0.5 fixes a CVE that neither OSV nor the advisory page listed that day.
5. **The packages that a pin brings count too.** For npm the script resolves the tree of a fresh install by reading the registry, and looks every package up at osv.dev. The case that showed the need: Remotion 4.0.539 is clean, but its Studio packages bring zod 4.5.4, which has a high advisory. On the first full read this also showed old packages with high advisories behind `firecrawl-mcp` and `executeautomation-playwright-mcp-server`.
6. **A put-off update stays visible.** The row records since when, how often and why. The second time, a person decides.
7. **A changed owner never moves on its own**, and new data flows and risky new default tools count as findings.
8. **The lead of the agent-factory Bundle has the route.** It runs the scripts. It still has no Workflow tool, so the maintainer types `/workflow-follow-pins` for the rows that need a reader.
9. **Nothing starts by itself.** `detect-pins.mjs --due` prints one line about what is due, and the lead names it at the start of a session in this repository. The line also names every security fix that waits, with the day from which it can be installed. **There is no schedule**: no scheduled task and no CI job. The maintainer decided on 2026-12-25: "The weekly library check: No, I'll start it." What to type is in [CONTRIBUTING.md](../../CONTRIBUTING.md#check-the-library-pins).

## Lock files

Added 2026-12-25.

The pin list follows single pins. The whole locked sets (the npm lock, the Python sets of the 3D converters, the label scripts, the fframes `Cargo.lock`) were not checked, and a reading on 2026-12-25 found known flaws in several of them.

`check-lock-sets.mjs` now asks osv.dev about every package of the sets in `registry/lock-sets.json`. The names of one flaw count once. A dated note says why a flaw does not hit our use; only new and changed flaws are shown. A failed or partial read is a problem, never "clean".

- osv.dev alone missed four flaws in that reading, so the output says that "none known" is not "clean". The project pages are not read for whole sets yet.
- Development packages of the npm lock are counted and listed in the JSON. They do not change the exit code.
- The check changes no lock. An update is a separate change with its own review.
- The Python packages of the ComfyUI packs are not locked and are not checked.
- Many Pillow findings of the 3D converters come from other picture formats. They can get a note once the runner opens PNG, JPEG and WebP only.

## Consequences

- Reading 452 rows took 99 seconds and no agent.
- Agents are still costly. The new workflow used three of them for 11 difficult rows: about 6 minutes and 544,000 tokens. More than half of that is what each agent loads before it starts. So give it only the rows that need a reader.
- For a routine release the scripts look for security fixes only. An ordinary fault in the pinned version can stay unseen until someone reads the notes.
- The word search also finds harmless lines. In the first run most hits were harmless, and each needed a short look.
- For PyPI the packages that a pin brings are not looked up yet. The rows say so.
- Gated Hugging Face files cannot be read without a sign-in and stay a job for a person.

## Not chosen

- **A weekly scheduled task.** It was recommended, and the maintainer decided against it (decision 9). The cost: a session without the factory lead gives no reminder. The tests are the last net; they fail when a row is more than 30 days late.
- **A CI job that checks the rows.** The tests already fail when a row is more than 30 days late. A job that writes would need rights that this repository does not give.
- **The Workflow tool for the lead.** The maintainer decided against it, and the installer enforces that.

## Update 2026-12-25: the check in a cloud session

In a Claude Code cloud session the GitHub proxy answers 403 for the API of every project that is not attached to the session, and an own token does not help. Claude can fetch with a connector, but a script cannot call one.

- `detect-pins.mjs` lists the pages that it could not read in `unread-pages.json`, each with the call and the command that fetch it. They are built from a checked repository name, never from an answer.
- Advisories, releases and the latest release come from the typed GitHub records of the Firecrawl connector. The raw page of the API is not used for them: the connector removes everything from `<` and a letter up to the next `>`, so in Pillow's advisories two lost their names, and a list could lose one and stay valid JSON. Only commits/HEAD is scraped. The file comparison of two commits has no record and stays unread.
- `take-answer.mjs` accepts one answer for one listed page: repository, shape, count and, for records, the SHA-256 that the workspace printed. It maps the record to the fields of GitHub in one place.
- `detect-pins.mjs --answers` uses a stored answer only after a direct read failed, and only for 24 hours. The row says where it came from.
- A refused or missing answer stays "not read". A list is complete only when the record says that nothing follows.

The hash catches a copying mistake between the workspace and the saved file. It does not prove that the record is what GitHub holds, that the command ran unchanged, or anything against whoever writes both file and hash. The row names the route, so the maintainer can weigh it.

The same change closes a fault of the range check: in `0.2.0 <= 0.38.0` the first number was read as "equals", which cleared every later version. Such a range is now "not understood".

The steps are in the Skill's [cloud reference](../../registry/skills/workflow-follow-pins/references/cloud.md). Not yet tried in a cloud session.
