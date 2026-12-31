# Skill-gap research, 2026-11-27 to 2026-11-29

The research reports behind [Plan 053](../../../plans/053-creative-triage-catalog-pins-and-gap-skills.md). They are kept here so that every build session can read the facts a step needs.

## How to read them

- **They are records, not instructions.** Each report is a point-in-time record of what was read on the date it states. Plan 053 is the build order; where a report and the plan differ, the plan and its ADRs win.
- **Nothing was installed, downloaded, built or run.** Every speed, memory and setup-time figure is an estimate and is **unverified** on real machines.
- **"Verified"** (or `[V]`) means read from the upstream repository, its LICENSE file, its release page or the Hugging Face file listing on the stated date. **"Claimed"** (or `[C]`) means stated by the upstream project and not checked further.
- **"You"** in the reports is the maintainer, who answered the questions in them.
- Pins (commits, tags, versions, file sizes, hashes) were read on 2026-11-27 to 2026-11-29. A build step re-reads its pins before use.
- The reports are copied as written. Only the place name in three timestamps was changed.

## The reports

| File | What it holds | Plan 053 stream |
|---|---|---|
| [skill-gap-report.md](skill-gap-report.md) | The first gap report: workflow gaps, host features, public Skills, the core Skill keys and the maintainer's answers | KEY, GAP, CAT |
| [skills-inventory.md](skills-inventory.md) | The Skill and Bundle inventory the gap report was built on | all |
| [team-a-workflow-gaps.md](team-a-workflow-gaps.md), [team-b-host-features.md](team-b-host-features.md), [team-c-public-skills.md](team-c-public-skills.md) | The three team notes behind the gap report | GAP, KEY, CAT |
| [tested-pins-plan.md](tested-pins-plan.md) | The shared tested-pins list and the follow-pins routine | PIN |
| [external-skill-catalog.md](external-skill-catalog.md) | The catalog: layout, entry format, sources with pinned commits, entries for image, video, 3D, general and frontend work | CAT |
| [skill-catalog/README.md](skill-catalog/README.md) and `skill-catalog/catalog.json` | A first draft of the catalog data | CAT |
| [mengto-skills-image-review.md](mengto-skills-image-review.md) | Review of the fourteen illustration Skills | IMG, CAT |
| [tech-triage-report-v2.md](tech-triage-report-v2.md) | `creative-tech-triage`: the four options, the fit rules, downloads, sound | TRI, SND |
| [sound-stack-triage-report.md](sound-stack-triage-report.md) | Version 1 of the triage report. Superseded by version 2; kept for the details version 2 points back to | SND |
| [hf-sign-in-and-download.md](hf-sign-in-and-download.md) | Hugging Face access through the `hf` CLI | TRI |
| [format-selection-rule.md](format-selection-rule.md), [format-selection/sound.md](format-selection/sound.md), [format-selection/3d.md](format-selection/3d.md) | The GGUF and safetensors rule and its cases | TRI |
| [image-stack-research.md](image-stack-research.md) | Local image models and the stable-diffusion.cpp runtime | IMG |
| [image-model-catalogue.md](image-model-catalogue.md), [image-model-catalogue-details.md](image-model-catalogue-details.md) and `image-model-index.json` | The full image model catalogue | IMG |
| [video-stack-research.md](video-stack-research.md) | Local video models, ComfyUI, HyperFrames, the Mac route | VID |
| [3d-stack-research.md](3d-stack-research.md) | The 3D routes, trellis.cpp, the Python tier, Poly Haven, Blockout | 3D |
| [3d-notes/team-models.md](3d-notes/team-models.md), [3d-notes/team-runtimes.md](3d-notes/team-runtimes.md), [3d-notes/team-bcd.md](3d-notes/team-bcd.md) | The team notes behind the 3D report | 3D |
| [media-prompting-guide-research.md](media-prompting-guide-research.md) | The proposal for `generative-media-prompting` | PRM |
| [vercel-ui-sdk-frontend-research.md](vercel-ui-sdk-frontend-research.md), [vercel-ui-sdk-grill-round1.md](vercel-ui-sdk-grill-round1.md) | `ui-sdk-on-demand` and the interview that settled it | UI |
| [creative-skill-catalog.md](creative-skill-catalog.md) | A pointer left by a rename; see the external Skill catalog | CAT |
