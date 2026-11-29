# ADR 0085: One tested-pins list and the follow-pins routine

- **Status**: Accepted, 2026-11-29, the maintainer's decisions D1 to D3 and O7 of Plan 053 (2026-11-27 to 2026-11-29).
- **Builds on**:
  - [Plan 053](../../plans/053-creative-triage-catalog-pins-and-gap-skills.md), Stream PIN.
  - [ADR 0080](0080-factory-maintainer-workbench.md), the factory maintainer workbench.
  - [ADR 0082](0082-authoring-routes-for-rules-workflows-and-hooks.md), the `author-workflow` route.

## Context

The [Claude Code reference for `mcp-setup`](../../registry/skills/mcp-setup/references/claude-code.md) pins nine install commands, including `mcp-image@0.18.0`, `@playwright/mcp@0.0.83` and `markitdown-mcp@0.0.1a7`. Its manual “Why this version” review is the precedent. The [reference test](../../tests/mcp-setup-claude-reference.test.ts) checks the pinned instructions.

`remotion-production` pins Remotion 4.0.539, 4.0.540 and 4.0.541. `native-motion-production` and `threejs-scene-production` carry pins for Playwright 1.62.1, Three.js 0.180.0 and gltf-validator 2.0.0-dev.3.10. Playwright 1.57.0 is also in `mcp-setup`. There is no shared list today.

## Decision

1. **One shared list (D1).** `registry/tested-pins.json` covers every modality and every Skill. Skills keep their version strings in their own text. The list records each pin once, with its evidence and the Skill files that carry it.

   `node scripts/tested-pins.mjs` rewrites `registry/tested-pins.md` from the JSON. The page is never edited by hand. `node scripts/tested-pins.mjs --check` exits 1 when the page is out of date. `tests/tested-pins.test.ts` checks the list, Skill text and generated page.

2. **Schema `tested-pins/1`.** All fields are required unless marked optional.

   | Object | Field | Value |
   | --- | --- | --- |
   | Top level | `schema` | The string `tested-pins/1`. |
   | Top level | `entries` | Array of entries. |
   | Top level | `exemptions` | Array of `{ path, text, reason }` objects. |
   | Entry | `id` | Unique lowercase kebab-case identifier. |
   | Entry | `kind` | One of the kinds below. |
   | Entry | `name` | Package, repository or service name. |
   | Entry | `source` | HTTPS URL. |
   | Entry | `pin` | Object with fields for the kind below. |
   | Entry | `licence` | Object with `spdx` and optional `note`. |
   | Entry | `usedBy` | Array of `{ path, match }` objects. Each names a repository-relative file and the exact text that carries the pin. |
   | Entry | `checked` | Object with `on` (date), `by`, `method` and `evidence` (array of strings saying what was read or run). |
   | Entry | `policy` | Object with `cadence` (`weekly` or `monthly`), optional `minAgeDays` (integer) and optional `humanReview` (boolean). |
   | Entry | `nextReview` | Date. |
   | Entry | `status` | One of the statuses below. |
   | Entry | `packages` (optional) | Array of other package names released together at the same version, such as `@remotion/cli`. |
   | Entry | `notes` (optional) | Notes on the entry. |

   | Kind | Fields in `pin` | Pinned value |
   | --- | --- | --- |
   | `npm`, `pypi` | `version`, `publishedAt` | `version` |
   | `github-release` | `tag`, `commit`, `publishedAt`, optional `assets` (array of `{ file, bytes, sha256 }`) | `tag` |
   | `hf-file` | `revision`, `path`, `bytes`, `sha256`, or `stackRef` (path to a stack file holding those file rows) | `revision` |
   | `git-commit` (outside Skill repositories) | `commit` (full 40-character SHA), optional `publishedAt` | `commit` |
   | `remote-service` | `readOn` (date the changelog or price page was read), optional `changelog` and `pricePage` | None. A remote service cannot be pinned. |

   Each `usedBy.match` contains the pinned value where one exists. For `stackRef`, that value is the revision in the referenced file row. Version strings may carry prerelease suffixes in semver (`0.1.0-beta.20`, `2.0.0-dev.3.10`) or PEP 440 (`0.0.1a7`, `1.0rc1`). Compare versions as exact strings.

   | Status | Meaning |
   | --- | --- |
   | `current` | The pin users get. |
   | `candidate` | A newer release or a new pin under review. Every new pin starts here. |
   | `held` | A reviewed release refused for a stated reason. Users stay on the `current` entry. |
   | `retired` | No Skill uses this pin any more. |

   A `current` or `candidate` entry has at least one `usedBy`. A `held` or `retired` entry has none. Skill text must never direct users to either.

   An exemption names pin-shaped text that gives users no download instruction, such as an illustrative code sample, a recorded proof dependency or a comment about version parsing. The exact `text` must still exist at its repository-relative `path`.

   Example npm entry with illustrative review details.

   ```json
   {
     "id": "mcp-image-0-18-0",
     "kind": "npm",
     "name": "mcp-image",
     "source": "https://www.npmjs.com/package/mcp-image",
     "pin": { "version": "0.18.0", "publishedAt": "2026-10-08" },
     "licence": { "spdx": "MIT" },
     "usedBy": [
       { "path": "registry/skills/mcp-setup/references/claude-code.md", "match": "mcp-image@0.18.0" }
     ],
     "checked": {
       "on": "2026-11-29",
       "by": "example reviewer",
       "method": "reference review",
       "evidence": ["Read the Why this version section of the Claude Code reference."]
     },
     "policy": { "cadence": "weekly", "minAgeDays": 14 },
     "nextReview": "2026-12-06",
     "status": "candidate"
   }
   ```

3. **The test checks both directions.**
   - **List to text.** Every `usedBy.path` exists and contains its exact `match`.
   - **Text to list.** The scanner reads `registry/skills/**` and `registry/hosts/*/skills/**`. It looks for `name@version`, `name==version`, quoted dependency map entries such as `"name": "version"` in JSON or script files, and `*_VERSION` or `PIN` constants in script files. Every hit must be covered at that path by a `usedBy` of a `current` or `candidate` entry or by an exemption.

   Changing a pin on either side alone turns the test red. The test also checks the schema, fails when an entry's `nextReview` is more than 30 days in the past, and checks that the generated page equals the script's output. The scanner misses bare version numbers in prose, such as “Remotion 4.0.539”. Those are covered only when an entry names the text in `usedBy`.

4. **Release gates.** The test enforces both gates for `current` entries.

   | Gate | Rule |
   | --- | --- |
   | Pin evidence | A new pin begins as `candidate`. It becomes `current` only with `checked.evidence` recording what was read or run, with the reviewer in `checked.by` and the date in `checked.on`. |
   | Pin age | A pin with `policy.minAgeDays` becomes `current` only when `pin.publishedAt` plus that many days is on or before `checked.on`. |

5. **Cadence and minimum age (D3 and O7).** Review stable-diffusion.cpp releases monthly with a 7-day minimum age. Review npm packages weekly with a 14-day minimum age. D35 already applies those 14 days to the UI SDK, whose release also needs a passing real-install eval and is no earlier than 2026-12-13.

   Review model files and outside Skill repositories (`git-commit`) monthly. A Skill-repository bump that changes scripts, CDN links, hooks or lockfiles always waits for a person's review (`policy.humanReview: true`).

   **Refinement in this ADR.** Plan 053 gives PyPI no cadence or age. Apply the npm values to `pypi` (weekly and 14 days), since those packages are also installed as tools, through `uv` or `uvx`. Read remote services monthly with no minimum age. Model files and other kinds without a stated minimum have none until a step sets one.

6. **The follow-pins routine (D2).** PIN-2 builds `workflow-follow-pins` for `orchestrator-agent-factory` as a portable Skill with a native Claude workflow written through the `author-workflow` route in [ADR 0082](0082-authoring-routes-for-rules-workflows-and-hooks.md). The routine reads only upstream evidence, including release pages, registry metadata, upstream CI, changelogs and advisories. It runs and downloads nothing locally.

   - **Detect.** Find newer releases and apply the review cadence and age policy.
   - **Evidence.** Read upstream checks and changes since the pin.
   - **Security.** Review upstream evidence for changes to licences, provenance, maintainers, install scripts and dependencies, and for advisories.
   - **Decide.** Keep, bump or hold, with a reason. A security finding always means hold.

   The routine prepares each bump as one change to the entry, every `usedBy` text and the tests that name the version. It produces a dated evidence report with the decisions, reasons for holds and next review dates. The maintainer opens the bump pull request through the `agent-factory` Bundle and a person merges it. The routine never opens a pull request or merges one.

   PIN-3 is an optional weekly detect-only check using `scripts/pins-check.mjs` and `pins-watch.yml`. It needs the maintainer's approval.

7. **The pin rule.** From PIN-1 on, a pull request that tells users to download or install anything adds its row in the same pull request. The row starts as `candidate` and may land as `current` if it clears the release gates.

## Consequences

- PIN-1 seeds the nine `mcp-setup` pins, the three Remotion versions, both Playwright versions (1.57.0 among the nine and 1.62.1), Three.js, gltf-validator and React for the Remotion scaffold.
- Host CLI versions in `registry/hosts/*/profile.json` stay out because Skills do not ask users to download them. Provenance commits for copied Skills belong to the intake record under [ADR 0024](0024-licence-tiered-skill-intake.md). Version ranges such as `>=24.0.0` stay out because they do not identify an exact version.
- If nobody reviews an entry and its `nextReview` date becomes more than 30 days overdue, the test fails. That failure is intended.
- **Unverified.** The routine does not exist yet. No pin was installed, downloaded or run for this ADR.
