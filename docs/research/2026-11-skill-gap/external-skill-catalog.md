# `external-skill-catalog`: one list of external Skills for every specialist

3D thread ("Research local 3D models for triage"), 2026-11-29, dev @ 55bbb70. Research only: nothing was installed, copied into the repo or run. **Renamed again on 2026-11-29 (your answer 5a in the frontend thread):** `external-skill-catalog`, formerly `creative-skill-catalog` and before that `3d-skill-catalog`. Every Bundle gets the whole list and filters it by `modality`: media values (`3d`, `image`, `video`, `sound`) and the non-media ones the gap thread uses (section 12). The `option` field (A to D) exists only on media entries. Earlier the same day it became one catalog for image and 3D, renamed from `3d-skill-catalog`. The image thread adds its entries (the 14 MengTo illustration Skills and others) in the same schema, with `modality: "image"`; this file's 3D sections are owned by the 3D thread, the image sections by the image thread. It also covers your five answers of 2026-11-29: an index with pinned links, the agreed scope, one catalog, Tripo Skills under B, and script guards.

Sources, all read at the commits below on 2026-11-29:
- `MengTo/Skills@93b6c19` (MIT), a shallow clone: every `SKILL.md` and `PROMPT.md` in the four folders in scope, with script and CDN searches;
- `CloudAI-X/threejs-skills@0e18186` (MIT), 13 Skills;
- `img2threejs/img2threejs@0c0c49b` (Apache-2.0), HEAD read through `git ls-remote` only; the Skill itself was reviewed on 2026-11-28 (report section 6);
- `shrimbly/blockout@e5e9f55` (MIT), added at your request: README, all three Skills, `package.json`, hooks, `.claude/settings.json`, `server/secrets.mjs`, a search for outside URLs;
- `arjun988/blender-skills@904f095` (MIT, v1.3.0), added at your request: README, `.mcp.json`, the director Skill, the shared references, and searches for scripts and paid services;
- our `registry/skills/threejs-scene-production` (its project-local Three.js setup).

## 1. What it is

The catalog is a small Skill made of an index. It lets the 3D Designer (Arda) know which outside Skill fits a job, where it lives at a pinned commit, and what it needs, without copying about 300 MB of Skills and demos into our repo.

At work time the specialist reads the index, picks one or two entries, fetches only those Skills at the pinned commit into the user's project, and follows them. It becomes **route C's single list**: img2threejs, CloudAI-X and Meng's Skills sit in one place, as you decided.

```
registry/skills/external-skill-catalog/
  SKILL.md            when to open the catalog, the fetch steps, the guards
  catalog.json        one entry per external Skill (schema in section 3)
  references/
    sources.md        each source repo: licence, pinned commit, why that commit
    picking.md        job-to-entry hints ("cloth looks like plastic" -> 3d-cloth-material)
  evals/evals.json    picking and guard checks (section 7)
```

Target Bundles: **every Bundle** carries the one catalog and filters by `modality` (your answer 5a). The media sections below were written for `agency-3d-production`, `digital-agency` and `full`. In the 3D Bundle it sits next to `threejs-scene-production`, `3d-design-direction` and `3d-asset-review`. The Bundle's workflow Skill reads the catalog when the user picks route C or D, or when an A mesh needs materials, lighting or a game scene in Three.js.

## 2. Scope (your answer: yes)

| Source | Entries | Shown | Notes |
|---|---|---|---|
| `img2threejs/img2threejs@0c0c49b` | 1 | Yes, first for a reference image | Already the first recommendation (report section 5.2). |
| `CloudAI-X/threejs-skills@0e18186` | 13 | Yes | Fundamentals, geometry, materials, textures, lighting, shaders, loaders, asset pipeline, animation, interaction, post-processing, performance, React Three Fiber. Mostly reference material; it overlaps `threejs-scene-production` in places. |
| Meng `agent-skills/3d` | 36 | Yes | Materials (cloth, wood, metal, paper), water, sky and light rays, modular buildings, cameras, particles, scan reveals. |
| Meng `agent-skills/game-development` | 31 | 27 shown, 4 under B | Levels, cameras, enemies, inventory, map editor, VFX, procedural cars, mobile and performance, testing. |
| Meng `agent-skills/game-combat` | 6 | Yes | Elemental skill VFX (fire, ice, lightning, water) and combat animation polish. |
| Meng `agent-skills/web-design`, Three.js only | 11 | Yes | `threejs`, `threejs-landscape`, `threejs-towers`, `threejs-weather`, `build-threejs-scroll-worlds`, `webgl-3d-object`, `globe-gl`, `globe-particles`, `add-mouse-driven-orbit`, `scroll-world-storytelling`, `build-wireframe-scan-reveal`. The other 93 web-design Skills are page design, not 3D. |
| `shrimbly/blockout@e5e9f55` | 2 | 1 shown, 1 split | `blockout` shown (route C). `blockout-render`: its local-ComfyUI path is shown only when the user already has ComfyUI; its Seedance recipe is B and hidden (section 2.1). |
| `arjun988/blender-skills@904f095` | 94, plus a shared references folder | **0 Skills shown**; 5 reference files readable now | Every Skill drives Blender through a Blender MCP, and Blender is deferred for the 3D Designer. All 94 entries are listed as `deferred` (section 2.2). |
| **Total** | **194 entries**, **95 shown** | | 84 from Meng, the "about 83" you approved, plus img2threejs, the 13 CloudAI-X Skills, Blockout's 2 and Blender Skills' 94. |

The coordinator has already passed Meng's illustration, UI and video-editing folders to the image and video threads.

**Under B, hidden until paid services reopen (your answer: yes).** Four Skills need a paid service:
- `image-to-3d-character` builds a textured Tripo master.
- `image-to-rigged-character` is built around Tripo Studio's H3.5 Preview, which has no API.
- `game-dev-character-model` uses `tripo-3.1` and Meshy credits.
- `character-turnaround-sheet` makes its concepts and sheets through the Fil credit service (GPT Image 2.6, Seedream 5.0 Pro, Nano Banana 2.1) for Tripo or Meshy. The image thread checked its `model-notes`, and its SKILL.md drives Fil's `generate` with credit prices. It is a shared image and 3D entry, listed here.

One more only mentions Tripo, so it stays shown with a note: `game-dev-combat-animation` cites Tripo motion presets as references only.

### 2.1 Blockout: yes, as a route C tool (checked 2026-11-29)

**What it is.** A small local Three.js canvas that the host model drives through a `canvas` CLI. The model builds a set from simple shapes and mannequins, keys camera moves, cuts shots on a timeline (with music and beats) and **exports one MP4** of the whole timeline. That MP4 is meant as a motion reference for a reference-to-video model. It also **imports GLB files**, so a coded model, an img2threejs result or a TRELLIS.2 or TripoSG mesh can be placed in the set.

**Why the 3D Designer can use it.** It covers scene layout and camera planning before anything is modelled in detail, needs no GPU or model download, and its output feeds the video specialist. The video thread may want the same entry for previs, so I'm flagging it here rather than writing a video entry.

**What it needs and what to watch.**
- Node 20 or later, and Chrome, Edge or Safari 17 or later. It runs a server on `127.0.0.1:5317` only. Scenes stay in a local folder.
- Three.js `0.187.0` and `mediabunny 1.65.2` come from npm through its own `package-lock.json`. So it doesn't use a CDN, but it doesn't use the project's copy either: Blockout is its own small app with its own pin. The catalog accepts that and records the version.
- **Not installed as a plugin.** The plugin route adds global `Stop` and `UserPromptSubmit` hooks (the `Stop` hook may wait up to an hour for canvas prompts), and its README says "every commit on `main` is an update". The specialist instead uses the README's no-plugin route: a sparse checkout at the pinned commit inside the project (skipping the 35 MB `docs/` videos), `npm ci`, then `node bin/canvas.mjs up`, driven from the CLI. It does not start a Claude session inside that folder, so the repo's own `.claude/settings.json` hooks and permissions never load. Canvas-chat listening (`canvas listen on`) stays off, and the user talks in the normal chat.
- No outside network calls in the core app (URL search: only `nodejs.org` in an error message). `blockout-render` points at Comfy Cloud's MCP or the user's local ComfyUI.
- **Keys:** `blockout-render` keeps API keys (for example `COMFY_API_KEY`) in `~/.blockout/secrets.json`, which only the user can read, and never prints them. That fits our token rule only if the user types the key into Blockout's own key box, never into our chat.

**Neighbour (video thread, 2026-11-29):** `sirioberati/ai-filmmaking-camera-control-seedance-2-5`, the `cinematic-previs` Skill (section 10.1), has 137 named camera moves as small Three.js templates rendered as grey previs clips through Remotion. How to choose between them: Blockout fits when the user wants to place and edit a set and a timeline by hand, with their own GLBs; `cinematic-previs` fits when the job is to pick a named move quickly. The two can chain, with a move from `cinematic-previs` reproduced as Blockout keys. Both keep their Seedance step under B.

**Render step, split by route.** Its sample recipe is **Seedance 2.5**, a partner model that bills Comfy credits even on a local ComfyUI, so that recipe is **B and hidden**. The Skill's rule "nothing that spends credits runs before the user says go" matches ours. A recipe for an open reference-to-video model on the user's own ComfyUI fits our "local ComfyUI as an A variant" decision. The video thread owns which model that would be.

### 2.2 Blender Skills: listed, but deferred with Blender (checked 2026-11-29)

**What it is.** 94 MIT Skills for a Blender technical-art team: modelling (hard surface, props, vehicles, characters, creatures), UV, materials, rigging, LOD, collision, export to Unity, Unreal and Godot, about 30 art styles, and genre direction. A `blender-director` Skill routes a request through the others. Markdown only: **no scripts** anywhere in the Skills folder.

**Why it is not shown yet.** Every Skill is written to run Blender through a Blender MCP ("execute operations through MCP instead of describing manual UI steps"). Its `.mcp.json` starts the **community** `blender-mcp` with `uvx blender-mcp` and no version pin, through `cmd /c`, so Windows only. That is the server report section 6 marks as risky: it runs arbitrary Python, and its telemetry is on by default, which this repo turns off. Blender stays **deferred** for the 3D Designer (your answer, 2026-11-29). So all 94 entries go in with `"status": "deferred"`, ready for when Blender reopens. They would then pair with the official Blender Lab MCP card instead of the community server, after mapping `references/mcp-tools.md` (written for the community server's tools) to the official one.

**What helps now.** Five shared reference files don't depend on Blender and suit game-ready GLBs from routes C, D or A:
- `polycount-budgets.md`
- `naming-conventions.md`
- `validation-checklist.md`
- the LOD budgets in `lod-pipeline/references/lod-budgets.md`
- the engine collider naming in `collision-proxy/references/engine-naming.md`

They go in as `"kind": "reference"` entries, readable now. Their figures are "AAA-informed defaults" with no source given, so the specialist treats them as starting points.

**One flag:** `mcp-tools.md` mentions Hyper3D (Rodin, a paid service) and Poly Haven (CC0). The Hyper3D part is B.

## 3. One entry in `catalog.json`

```json
{
  "sources": {
    "mengto-skills": { "repo": "MengTo/Skills", "commit": "93b6c196a1c0511128a82be7d23ed25f0e7a1d6b", "licence": "MIT" }
  },
  "entries": [
    {
      "id": "mengto/3d-cloth-material",
      "source": "mengto-skills",
      "path": "agent-skills/3d/3d-cloth-material",
      "modality": "3d",
      "option": "C",
      "visible": true,
      "useWhen": "Woven or sewn fabric in Three.js that looks like plastic or a stretched texture: linen, silk, wool, banners, curtains, cloaks.",
      "notFor": "Cloth simulation (simulate and bake instead); other surfaces have their own entries.",
      "neighbours": ["mengto/3d-high-resolution-textures", "mengto/3d-wood-material", "cloudai-x/threejs-materials"],
      "input": "an existing Three.js scene or a GLB",
      "output": "Three.js material code and a demo.html",
      "fetch": ["SKILL.md", "PROMPT.md", "demo.html"],
      "skip": ["agents/", "preview.jpg"],
      "needs": ["project-local pinned Three.js"],
      "scripts": { "readBeforeRun": [] },
      "cdnInDemo": "three@0.169.0 from unpkg",
      "demoPrompts": ["minimal", "recreate"]
    }
  ]
}
```

The pinned commit sits once per source in `sources`, so a pin bump changes one line, and each source is one `git-commit` row in the tested-pins list: **one shared `MengTo/Skills` entry** for 3D and image, as the image thread asked. The field names match the image thread's draft (`mengto-skills-image-review.md` section 5): `option`, `modality`, `useWhen`, `output`, `fetch`, `skip`, `needs`, `scripts.readBeforeRun`. `hasScripts` is gone, because a non-empty `readBeforeRun` says the same. Two optional fields cover the new sources: `status` (`active`, the default, or `deferred`, for a route you have put off, such as the Blender Skills) and `kind` (`skill`, the default, `tool` for an app like Blockout, or `reference` for a single readable file).

## 4. Sample entries

| id | Use it for | Needs, flags |
|---|---|---|
| `img2threejs/img2threejs` | One reference image rebuilt as procedural Three.js code | First pick for a reference image. Apache-2.0. |
| `cloudai-x/threejs-materials` | Picking and tuning PBR materials | Reference only; no scripts. |
| `mengto/3d-wood-material` | Procedural timber with rings, pores, end grain and finishes | None. |
| `mengto/3d-ultra-realistic-water` | Creeks and oceans with real optics | Ships `.mjs` helpers (`assets/ocean.mjs`, `assets/creek-optics.mjs`), read before use. |
| `mengto/relight-painted-surfaces` | Relighting a painted image as if it were 3D | Ships `scripts/bake_maps.py`, run through uv after reading. |
| `mengto/model-procedural-3d-cars` | Vehicles built from parameters, no mesh files | Ships `.mjs` helpers. |
| `mengto/optimize-threejs-games` | Frame drops, draw calls, texture and geometry budgets | Pairs with `cloudai-x/threejs-performance`. |
| `mengto/fire-smoke-skill-vfx` | A fire skill's flames, smoke and embers as one visual language | None. |
| `mengto/threejs-towers` | Pagodas, castles and spires built from parameters and filmed assembling | Web-design folder. |
| `mengto/character-turnaround-sheet` | A character brief and turnaround sheet before a 3D model | **Route B, hidden**: images through the Fil credit service. Shared with image. |
| `shrimbly/blockout` | Block out a scene and camera moves with simple shapes or imported GLBs, then export one MP4 as a motion reference | `kind: tool`. Pinned checkout plus `npm ci`, no plugin, no hooks. Own Three.js 0.187.0 from its lockfile. |
| `shrimbly/blockout-render` | Turn the Blockout MP4 into a finished video through a ComfyUI reference-to-video recipe | Local ComfyUI only when the user has it. **Seedance recipe: B, hidden.** |
| `arjun988/hard-surface` (one of 94) | Game-ready hard-surface assets in Blender | **`status: deferred`** with Blender. Needs a Blender MCP. |
| `arjun988/references/polycount-budgets` | Triangle budgets per asset tier for game GLBs | `kind: reference`, readable now; unsourced defaults. |
| `mengto/image-to-rigged-character` | Rigged, animated character from front and back views | **Route B, hidden**: Tripo Studio, paid. |

## 5. How the specialist uses it

1. **Pick.** Read `catalog.json` and `picking.md`. Choose at most two entries for the job, and prefer one Skill to a pile. If an A mesh comes first, the catalog covers what happens to it next in Three.js.
2. **Fetch only that Skill.** Get the files in `fetch` from the pinned commit into `<project>/.agents-united/external-skills/<source>@<short-sha>/<skill>/`, plus the source's `LICENSE`, because MIT and Apache need the notice kept. Small text files come from `raw.githubusercontent.com/<repo>/<sha>/<path>`. A Skill with assets or scripts uses a sparse, blob-filtered git checkout of that one folder at the SHA. Never fetch `main`.
3. **Read before running.** If `scripts.readBeforeRun` is not empty, the specialist reads every script the Skill tells it to run before running it, and says in one line what it does.
4. **Python through uv.** Any Python helper runs with `uv run --no-project --python <pin> --with <pinned deps>`, never a system `pip`.
5. **Three.js from the project, not a CDN.** Demos load `three@0.169.0` (11 places), `0.172.0` (4) or `0.170.0` (2) from unpkg or jsDelivr through an import map. The specialist rewrites the import map to the project's own pinned Three.js, set up by `threejs-scene-production`'s `setup-three.mjs`, the same way its viewer serves `/three.js`. If a demo needs a newer API than the pinned copy has, the specialist reports it and does not reach for the CDN.
6. **Use `PROMPT.md`** (29 of the in-scope Skills have one) as worked examples: "minimal" for small asks, "recreate" to rebuild the demo, "remix" for variations.
7. **Record** in `media/project.json` which entries were used and at which commit, so a later session can repeat the work.

Nothing is fetched until the user has picked route C or D, in line with "nothing installed until the user picks".

Blockout adds one step: when the job is a scene with camera moves, the specialist proposes a Blockout pass first. Built objects go in as GLBs, and the exported MP4 goes to the video specialist if the user wants a generated video.

## 6. Keeping it current

- **`follow-pins`** (the agent-factory routine) follows all three source repos. Meng pushes often (the commit read today was from the same day). A bump PR lists the entries that were added, removed or renamed, and any change to scripts or CDN versions, so a person reviews it before the pin moves.
- A new Meng folder or Skill does not appear in the catalog by itself. The bump PR proposes the entry, with its `useFor` line written from the Skill's own description.
- `visible: false` entries come back when B reopens, and `status: deferred` entries come back when Blender reopens. Neither needs any other change.
- Blockout and Blender Skills join `follow-pins` as two more `git-commit` sources. Blockout's bump PR also checks for changes to `hooks/hooks.json`, `.claude/settings.json` and the lockfile.

### 6.1 Tested-pins rows, one per source (kind `git-commit`)

One row per source repo, whatever the modality, in the format of [tested-pins-plan.md](tested-pins-plan.md). Every row carries a full commit (checked 2026-11-29). `follow-pins` diffs only the indexed folders between commits.

| id | Repo | Pin today | Licence | Used by | Note |
|---|---|---|---|---|---|
| `mengto-skills` | `MengTo/Skills` | `93b6c196a1c0511128a82be7d23ed25f0e7a1d6b` | MIT | 3D, image, video | shared by all three modalities |
| `img2threejs` | `img2threejs/img2threejs` | `0c0c49bc168e648dbaf9c8c080474de0b3a941b6` | Apache-2.0 | 3D |  |
| `cloudai-x-threejs-skills` | `CloudAI-X/threejs-skills` | `0e181866f095b5f06d005133876e926515390d95` | MIT | 3D |  |
| `blockout` | `shrimbly/blockout` | `e5e9f555c7d89b6cee4dd8b6a9aa7b9355da04d0` | MIT | 3D, video | bump PR also diffs hooks, `.claude/settings.json` and the lockfile |
| `blender-skills` | `arjun988/blender-skills` | `904f095d8f36a6e72adaebb08d07f884a074743d` | MIT | 3D (deferred) | followed even while deferred, so it is current when Blender reopens |
| `hyperframes` | `heygen-com/hyperframes` | `v0.9.106 = c740a5048dc3764bfa0baf5e761d12786a198e54` | Apache-2.0 | video | the shared HyperFrames runtime; the npm `hyperframes` CLI pinned to the same version |
| `reelforge` | `gongnyang/reelforge` | `740bf70dc1f068734e054e922c0a602e50f69ebd` | Apache-2.0 | video |  |
| `animated-diagrams` | `omkamal/animated-diagrams-skill` | `3de812d90c94baa4f9761684f36c3c322f1fb38c` | Apache-2.0 | video, image |  |
| `hyperframes-motion-library` | `nutllwhy/hyperframes-motion-library` | `98c40ca18f23d7dc021a5d84308ab10599482cff` | MIT | video |  |
| `saas-motion-kit` | `tugrawork-creator/saas-motion-kit` | `bc7a414d6b66ceb09dfaa511e6237f382571bc84` | MIT | video |  |
| `product-launch-motion` | `AbubakrChan/product-launch-motion` | `edbfb105382f21507bad895d8b5f6e0faa67487c` | MIT | video |  |
| `hyperframes-student-kit` | `nateherkai/hyperframes-student-kit` | `10511e5af86fc47756ea89803b397422e2d89284` | MIT | video |  |
| `huashu-design` | `alchaincyf/huashu-design` | `59065698ad63f87ea1532c126c87f488d4f93fd6` | MIT | video, image | bundled SFX and BGM have no stated licence |
| `design-engineering` | `AgentsORG/design-engineering` | `a79af5c5161dfa36a5cf2ab6423528936bc76df3` | MIT | video, image, sound |  |
| `tegaki` | `gkurt/tegaki` | `bf18556996d9683326e8f2130bd50e7632e9f187` (plus the npm `tegaki` version used with `npx`) | MIT | video, image | a tool, not a Skill |
| `seedance-camera-control` | `sirioberati/ai-filmmaking-camera-control-seedance-2-5` | `602aa2348b0ae67589ce533fff571adced724811` | MIT | video | Remotion 4.0.522 inside; Seedance/Tein part is B |
| `trailofbits-skills` | `trailofbits/skills` | `149d7b21f4067765b82e67029730b42d228ef4b4` | CC-BY-SA-4.0 | general (section 12) | |
| `stripe-ai` | `stripe/ai` | `d4b19a989bf12bdbd4d42de1f9bfd3aec56fd9da` | MIT | general (section 12) | |
| `mattpocock-skills` | `mattpocock/skills` | `255351f0a1d3a3a1b6fcf87200c1110f5e8c5777` | MIT | general (section 12) | |
| `anthropics-skills` | `anthropics/skills` | `e4bb5d960d87126ff3b3a8af1a104b7db67560ba` | per-skill (no top-level LICENSE) | general (section 12) | |
| `awslabs-agent-plugins` | `awslabs/agent-plugins` | `75bc18083908882369791b98b2ae9a855cc5e4b0` | Apache-2.0 | general (section 12) | |
| `cloudflare-skills` | `cloudflare/skills` | `ff191de7d903788eceaf516a514ae7d3b56b924a` | Apache-2.0 | general (section 12) | |
| `hashicorp-agent-skills` | `hashicorp/agent-skills` | `5e30fa5c867ba6777c37e4206babfd08049c396f` | MPL-2.0 | general (section 12) | |
| `huggingface-skills` | `huggingface/skills` | `aafb3adfb80951cc90836cc6fd17bb345aa49eef` | Apache-2.0 | general (section 12) | |
| `expo-skills` | `expo/skills` | `8f2b6c0c65533e695243aa401eaa1cb6f1fe86c2` | MIT | general (section 12) | |
| `vercel-agent-skills` | `vercel-labs/agent-skills` | `5a37a6329fbad3666c3207392a6a7c0110e92efb` | MIT (claimed in frontmatter/README; no LICENSE file in repo) | general (section 12) | |
| `grafana-skills` | `grafana/skills` | `8fb72a527961f05e708f53d2a0500709e12d7970` | Apache-2.0 | general (section 12) | |
| `marketingskills` | `coreyhaines31/marketingskills` | `2bf95edb4ebd37198ab7fd18b99ba95c2145ec64` | MIT | general (section 12) | |
| `anthropic-knowledge-work` | `anthropics/knowledge-work-plugins` | `5e504ae11498f2b8daa30d86b7dab97b2ecd8092` | Apache-2.0 | general (section 12) | |
| `vercel-ui` | `vercel-labs/ui` | `308522b1be92bde6d0137a5058ccd264a88e5f57` (= tag `@ui-sdk/core@0.1.0-beta.20`) | Apache-2.0 (© 2026 Vercel, Inc.; beta under Vercel beta terms) | frontend (section 13) | `follow-pins` diffs `packages/core/skills/` only; moves together with the `ui-sdk` npm pin (14-day minimum age, `candidate` until 2026-12-13) |

## 7. Evals (first set)

- Picking: "the curtain looks like plastic" leads to `3d-cloth-material`; "my game drops to 20 fps" leads to `optimize-threejs-games`; a reference photo of a teapot leads to img2threejs first.
- B stays hidden: "make me a rigged hero from this drawing" gives no Tripo Skill while B is closed. The specialist offers a coded character (C or D), or an A model from the user's own front view, instead.
- Blockout: "plan the camera for a 10-second product reveal" leads to a Blockout pass, from a pinned checkout with no plugin. A Blender request while Blender is deferred gets no Blender Skill, and the specialist offers C or D.
- Image (from the image thread, details in [mengto-skills-image-review.md](mengto-skills-image-review.md) section 7): an illustration asked for as a 3:1 site header gets the header variant, not a stretched 480×360 master; the same illustration on a phone width is served the 4:5 or 1:1 variant through the `picture` element's breakpoints.
- Guards: a fetched Skill with a Python script runs it only through uv, after a one-line summary. A demo with a CDN import map is rewritten to the local Three.js. A fetch never uses `main`.

## 8. Candidate row (added to report section 7)

| Candidate | Purpose | Target | Overlap | Licence | Effort | Priority |
|---|---|---|---|---|---|---|
| `external-skill-catalog` (formerly `creative-skill-catalog`, before that `3d-skill-catalog`) | Route C's single list of external Skills for 3D and image (3D: 194 entries, 95 shown, 94 Blender Skills deferred; image: 15 entries, section 9), fetched one at a time at pinned commits, with script and CDN guards | `agency-3d-production`, `digital-agency`, `full` | `threejs-scene-production` (supplies the local Three.js); img2threejs card (candidate 5) becomes its first entry | MIT (Meng, CloudAI-X, Blockout, Blender Skills), Apache-2.0 (img2threejs); index only, no copies | **M** (the index is mostly written from the Skills' own descriptions) | **P1**, with candidate 5 |

## 9. Image entries

Owned by the image thread, in the schema of section 3 with `modality: "image"`. Source review: [mengto-skills-image-review.md](mengto-skills-image-review.md). `character-turnaround-sheet` is listed once, in section 2, as a shared image and 3D entry under B.

**Image Bundles:** `digital-agency` and `full` (the Bundles that carry the image specialist, per the image report's candidates). The illustration entries also suit `marketing-creative-design` and `banner-design` work inside those Bundles.

**What the image specialist adds (15 entries, all from the `mengto-skills` source above, so no new `sources` row and no new tested-pins entry):**
- **14 illustration styles, option C, visible.** Hand-written SVG, so no model, download or GPU is involved and any machine qualifies. The triage line is "vector spot illustration → C, any machine". Every entry fetches `SKILL.md`, `style.json`, `references/`, `scripts/` and `examples/` (107 to 989 KB per style), and skips `demo/` (up to 950 KB of gallery HTML). `render.mjs` is used only for the verify step, with the repo's pinned Playwright. The parts kits and `lint.mjs` are plain Node with `node:fs` only (checked at `93b6c196`).
- **1 reference entry**, `generate-reference-inspired-brand-worlds` (`kind: "reference"`): prompt craft for "inspired by this reference, not a copy", used with whichever A or B model generates the images. It also feeds the reference mode of the planned `generative-media-prompting` Skill.
- **Not listed** (reasons in the review, section 3): `codex-gpt-image-2-5-flare` (Codex host only), `audit-reference-originality` (website audit), and `unsplash-asset-images` / `aura-asset-images` (stock photos, covered by `commercial-stock-sourcer`). The UI folder stays out of this catalog.
- **Responsive (your answer, 2026-11-29):** illustrations are also offered for wide banners and headers. A master 480 × 360 card plus art-directed variants are delivered through `<picture>` breakpoints, built by our own wrapper reference, because the upstream lint fixes the viewBox ([review section 7](mengto-skills-image-review.md)).

```json
[
  {
    "id": "mengto/illustration-flat",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-flat",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Slim, long-limbed people with one hero prop. No outlines on big shapes, thin white fold strokes, lavender, indigo, yellow, coral and mint, and floating confetti. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat-with-black",
      "mengto/illustration-line-interior",
      "mengto/illustration-outlined-cartoon",
      "mengto/illustration-teal-spot"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/flat-kit.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-outlined-cartoon",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-outlined-cartoon",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Big-headed characters in a warm ink outline weighted 2.5 / 2 / 1.5 px, with huge white eyes, blob hair and \"+\" sparkle crosses. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-bold-pop",
      "mengto/illustration-flat",
      "mengto/illustration-line-interior"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/lint.mjs",
        "scripts/outline-kit.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-bold-pop",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-bold-pop",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "A dense cluster of chunky props on solid navy extrusions, with saturated fills textured by navy hatching and dots. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat",
      "mengto/illustration-isometric-mono",
      "mengto/illustration-outlined-cartoon",
      "mengto/illustration-teal-spot"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/lint.mjs",
        "scripts/pop.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-line-interior",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-line-interior",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Wide, airy rooms in one thin indigo line around white fills, with flat colour on under 7% of the card. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat",
      "mengto/illustration-framed-panel",
      "mengto/illustration-outlined-cartoon"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/interior.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-flat-with-black",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-flat-with-black",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Tall people in flat denim, leaf green, sun yellow and tomato, held together by big solid black shapes and one thin ground line. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat",
      "mengto/illustration-line-interior",
      "mengto/illustration-outlined-cartoon"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/lint.mjs",
        "scripts/parts.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-framed-panel",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-framed-panel",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "A violet panel framed in navy on a pastel card, with bubbles, UI cards and bushes breaking out across the frame. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat",
      "mengto/illustration-outlined-cartoon",
      "mengto/illustration-teal-spot"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/lint.mjs",
        "scripts/panel-kit.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-grainy-gouache",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-grainy-gouache",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Cosy animals on hot pink, with soft gradient shading, a fine multiply grain gathered at the edges and a chalky pooled shadow. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat",
      "mengto/illustration-ink-sketch",
      "mengto/illustration-outlined-cartoon"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/gouache.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-ink-sketch",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-ink-sketch",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Googly-eyed critters in tapered brush-pen outlines, with loose marker fills, hatched shadows and stray ink hairs. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-grainy-gouache",
      "mengto/illustration-outlined-cartoon",
      "mengto/illustration-two-colour-brush"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/ink-kit.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-vintage-emblem",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-vintage-emblem",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Screen-print badges: one hero object on a terracotta sun disc, a splash band and a heavy condensed wordmark. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat-with-black",
      "mengto/illustration-teal-spot",
      "mengto/illustration-two-colour-brush"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/emblem-kit.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs",
        "scripts/wordmark.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-halftone-line",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-halftone-line",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Black open-contour line on warm paper, where every grey is a field of halftone dots. No colour. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-line-interior",
      "mengto/illustration-one-line",
      "mengto/illustration-two-colour-brush"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/halftone.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-one-line",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-one-line",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Action figures drawn as one continuous black line, over coral and periwinkle patches knocked out of register. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-halftone-line",
      "mengto/illustration-ink-sketch",
      "mengto/illustration-two-colour-brush"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/lint.mjs",
        "scripts/oneline.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-isometric-mono",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-isometric-mono",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "True-isometric developer workspaces on one bevelled slab, with every face shaded from a single green ramp. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-bold-pop",
      "mengto/illustration-flat-with-black",
      "mengto/illustration-outlined-cartoon",
      "mengto/illustration-teal-spot"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/dev-stack.gen.mjs",
        "scripts/iso.mjs",
        "scripts/lint.mjs",
        "scripts/ramp-check.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-teal-spot",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-teal-spot",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "One hero object in an oblique 3/4 view, white with teal sides and a hard deep-teal drop shadow. No people. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-bold-pop",
      "mengto/illustration-framed-panel",
      "mengto/illustration-isometric-mono",
      "mengto/illustration-outlined-cartoon"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/lint.mjs",
        "scripts/render.mjs",
        "scripts/starter.mjs",
        "scripts/teal3d.mjs"
      ]
    }
  },
  {
    "id": "mengto/illustration-two-colour-brush",
    "source": "mengto-skills",
    "path": "agent-skills/illustration/illustration-two-colour-brush",
    "modality": "image",
    "option": "C",
    "visible": true,
    "useWhen": "Chunky characters in a fat, wobbly black marker line, with a mint second ink slipped off the line and squiggle camo. Vector spot illustration for empty states, onboarding, 404 pages, blog headers, feature spots or marketing cards.",
    "notFor": "Photoreal or painterly raster images (Option A or B); one style per page.",
    "neighbours": [
      "mengto/illustration-flat-with-black",
      "mengto/illustration-halftone-line",
      "mengto/illustration-ink-sketch",
      "mengto/illustration-one-line"
    ],
    "input": "a subject and the one action that shows it",
    "output": "SVG master 480x360 plus responsive variants: wide header 1440x480, banner 960x540, square 480x480, portrait 480x600 (mengto-skills-image-review.md section 7); PNG via render.mjs",
    "fetch": [
      "SKILL.md",
      "style.json",
      "references/",
      "scripts/",
      "examples/"
    ],
    "skip": [
      "demo/",
      "agents/"
    ],
    "needs": [
      "node",
      "playwright (the repo's pinned version) for scripts/render.mjs only"
    ],
    "scripts": {
      "readBeforeRun": [
        "scripts/brush.mjs",
        "scripts/lint.mjs",
        "scripts/render.mjs"
      ]
    }
  },
  {
    "id": "mengto/generate-reference-inspired-brand-worlds",
    "source": "mengto-skills",
    "path": "agent-skills/codex/generate-reference-inspired-brand-worlds",
    "modality": "image",
    "option": "A,B",
    "kind": "reference",
    "visible": true,
    "useWhen": "The user gives a brand image, poster or moodboard and wants several original campaign worlds inspired by it, without copying its signature elements.",
    "notFor": "Exact replicas of a reference; written for Codex's built-in image tool, so prompts are adapted to the chosen model.",
    "neighbours": [],
    "input": "one visual reference and a brief",
    "output": "generation prompts (images come from the chosen A or B model)",
    "fetch": [
      "SKILL.md",
      "references/example-prompts.md"
    ],
    "skip": [
      "agents/"
    ],
    "needs": [],
    "scripts": {
      "readBeforeRun": []
    }
  }
]
```

## 10. Video entries

Owned by the video thread, in the schema of section 3 with `modality: "video"`, source `mengto-skills` at the same shared commit. Source review: [video-stack-research.md](video-stack-research.md), section 8b (what each Skill needs, and why some are left out).

| id | option | visible | useWhen | needs | scripts and guards |
|---|---|---|---|---|---|
| `mengto/html-explainer-video` | D (C) | true | A one-minute explainer film whose scenes land on the spoken words; reference for `native-motion-production` | Playwright, ffmpeg, Python, a voice file; Fil editor optional (`scripts/preview.mjs` renders locally) | read `scripts/*.mjs`, `words.py` (uv) before running |
| `mengto/html-reel` | D (C) | true | A 9:16 reel from a post, page or video, in the source's look, cuts on words | ffmpeg, Playwright, yt-dlp, OpenCV, Python; DreamCut and Fil optional; voice via B | rights check before yt-dlp (`video-generation`); scripts read first; Python via uv |
| `mengto/video-to-superprompt` | any | true | Describe a reference video's look and motion at brief time | the agent's video reading | none |
| `mengto/browser-video-recording` | D | true | Polished browser screen recordings for product walk-throughs | ffmpeg; Codex in-app browser, macOS cursor styling (noted as host-specific) | read scripts first |
| `mengto/create-ai-avatar` | B | false (hidden until paid services reopen) | A talking avatar of the user | HeyGen, ElevenLabs (paid), Node 20 | the user's own likeness only, consent recorded |
| `mengto/digital-twin` | B | false | Photoreal stills and talking clips of the user | Seedream, Seedance, Higgsfield, ElevenLabs; Swift (macOS) | same consent rule; Swift steps Mac-only |
| `mengto/long-video-to-short` | B | false | A 60 s 9:16 short from a long video with the creator as an avatar | Whisper, ffmpeg, OpenCV, macOS Vision, HeyGen, Higgsfield | consent; Swift Mac-only; its caption timing rules readable as reference |
| `mengto/room-short-9x16` | B | false | A short set in the creator's 3D room | Blender on RunPod, Seedance | B cost line |
| `mengto/making-of-film`, `mengto/landing-page-to-tutorial` | reference | false | Long-form structure, script and judging checklists | read-only | never run its committed `__pycache__/*.pyc` |
| `shrimbly/blockout` (section 2.1, shared) | C | true | Video uses: free previs before a long download or paid run; first and last frames for Wan I2V or LTX-2.5's first-and-last-frame workflow. A full guide-video mode waits for a Wan VACE-Fun stack | as in 2.1 | as in 2.1 |

Not listed: `genjutsu-scene` (one person's likeness), `url-to-motion-design` (tied to Fil's own code; copying another brand's film), `short-release` and `tiktok-post` (publishing is outside the specialist's job). `codex/elevenlabs-tts` goes to the sound work.

### 10.1 Motion and HyperFrames sources (your list of 2026-11-29)

Ten repos you named, checked by the video thread on 2026-11-29: licence file, every `SKILL.md`, README, scripts, bundled media, and any paid service. Only text files were fetched. Pins are full commits; each source becomes one `git-commit` row in the tested-pins list.

**One shared runtime first.** Seven of the ten render through **HyperFrames** (HeyGen, Apache-2.0: HTML + GSAP → headless Chrome → FFmpeg). Pin it once from the maker, `heygen-com/hyperframes` @ tag `v0.9.106` (`c740a5048dc3764bfa0baf5e761d12786a198e54`), and have the npm `hyperframes` CLI at the matching version in the project. GSAP ships under GreenSock's no-charge standard licence (free, commercial use included).

| Source @ commit | Licence | What it gives | Entries shown | Route | Notes and guards |
|---|---|---|---|---|---|
| `heygen-com/hyperframes` @ `c740a504` (v0.9.106), the maker of #10 | Apache-2.0 | HeyGen's own Skills: `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `slideshow`, `style-sampling`, `reverse-any-video`, `remotion-to-hyperframes`, `figma` | the first six, plus `remotion-to-hyperframes` | C | **Use the maker repo, not #10.** `openai/plugins` (`981b02c0`) carries an older copy, plugin v0.1.2, with a different Skill set (`gsap`, `website-to-hyperframes`); no root licence file, Apache-2.0 per its manifest. Keep it only as a note for Codex users. |
| `gongnyang/reelforge` @ `740bf70d` | Apache-2.0 | A brief-to-reel pipeline whose moves come only from a gallery of render-tested fragments; it renders one peak scene before the rest, then checks a 1 fps strip | `reelforge` | C | Korean and English triggers. Demo music is FreePD CC0 with per-track provenance; fonts OFL with notices (verified, `THIRD_PARTY_LICENSES.md`). `npm ci` inside the project. 94 scripts: read the ones a run calls. |
| `omkamal/animated-diagrams-skill` @ `3de812d9` | Apache-2.0 | Architecture, sequence and flow diagrams that draw themselves: SVG + GSAP → MP4, GIF, SVG, interactive HTML; voice-over cue sync from SRT; 12 styles, Arabic/RTL | `animated-svg` | C | Fetches Iconify cliparts at authoring time: each icon set has its own licence, recorded per icon. **Also suits image work** (static SVG export). |
| `nutllwhy/hyperframes-motion-library` @ `98c40ca1` | MIT | 27 parameterised info templates (the README says 27, your note said 23) (charts, counters, chapter titles, explainers) in 4 house styles, landscape and portrait | `hyperframes-motion-library` | C | Docs and Skill in Chinese (the agent copes). Local only. |
| `tugrawork-creator/saas-motion-kit` @ `bc7a414d` | MIT | A 7-stage process for software promos, 101 themes, a 24-transition atlas, and a **variety audit** that catches repeated effects before building | `saas-motion-video` | C | Python tools (`breakdown.py`, `variety_audit.py`, `pick_themes.py`) run through `uv run`. Its "human layer" with generated people uses HeyGen/Seedance/Kling: **B, hidden.** Its rule to credit every reference by name fits our originality rules. |
| `AbubakrChan/product-launch-motion` @ `edbfb105` | MIT | v2: a launch film from a website URL in plain HTML with closed-form springs, a visible cursor, Playwright sub-frames, ffmpeg motion blur and grain, sounds placed on measured peaks | `product-launch-motion` (v2) | C / D | Does not need HyperFrames (v2); `legacy/` v1 does. The user brings the music. The README links a paid done-for-you service, which we ignore. |
| `nateherkai/hyperframes-student-kit` @ `10511e5a` | MIT | 15 editing Skills for talking-head footage: `cut-silences`, `cut-mistakes`, `edit-video`, `short-form-edit`, `motion-showreel`, `style-library`, `make-a-video`, `video-storytelling`, …; 406 draft motion cards in two styles | the editing Skills and `style-library` | C, transcripts via B | Word timings come from **ElevenLabs Scribe** (B); a local Whisper path is mentioned and should be the default here. Kie.ai and Kling asset generation: **B, hidden.** Its copies of HeyGen's Skills are skipped in favour of the maker's. Some templates load from a CDN: swap to the project's pinned copy. |
| `alchaincyf/huashu-design` @ `59065698` | MIT (since 2026-05-14) | HTML prototypes, decks, infographics and launch animations exported to MP4/GIF (your note mentions a seek-safe camera rig; not checked in its files) | `huashu-design` | C | **Mostly design and image work**; video is one export. Prompts in Chinese. Core runs locally; cloud TTS and review live in `scripts/cloud/`: **B, hidden.** Its bundled SFX and BGM (43 files) state no licence: do not reuse them in client work. |
| `AgentsORG/design-engineering` @ `a79af5c5` | MIT | A UI design-engineering Skill graph (motion, easing, type, colour, a11y), with a `sound` verb and `sound-designer` agent that map sounds to motion contact frames | `design-engineering` (motion and film verbs only) | C | **Suits UI/image and sound more than video.** Sound generation uses ElevenLabs' text-to-SFX API: **B**; passed to the sound work. Never run its `curl … \| bash` installer; fetch the Skill folder only. |
| `gkurt/tegaki` @ `bf185569` | MIT | A library and CLI that turns any font into stroke-by-stroke handwriting (SVG; React, Remotion and other renderers) | none as a Skill (it has no product Skill) | C / D tool | Listed as a **tool** for handwriting titles in Remotion, HyperFrames or `native-motion-production`: `npx tegaki@<pin> "text" -o title.svg`. **Also suits image work.** Bundled fonts: check each font's licence before client use. |
| `sirioberati/ai-filmmaking-camera-control-seedance-2-5` @ `602aa2348b0ae67589ce533fff571adced724811` (added 2026-11-29 at your request) | MIT | 137 camera moves (dolly, crane, orbit, whip pan, FPV, one-takes) as small three.js template files, rendered as grey "pill" previs clips where people are faceless capsules; camera language, prompt anatomy and failure notes | `cinematic-previs` | C (previs), B (generation) | Previs and camera vocabulary work for any route and sit beside Blockout (2.1). The engine is three.js inside **Remotion 4.0.522**, so Remotion's company licence review applies (`remotion-production`); Remotion fetches a headless Chrome on first render. The generation step is **Seedance 2.5 through Tein** (own paid key; about 1,000 credits per 7 s draft, finals about 5.5 times that, per its `docs/costs.md`): **B, hidden.** Feeding pill clips to a local open model would need a reference-video model (Wan VACE-Fun, no stack yet): untested. |

**Guards for all of them** (as for the other sources): fetch only the chosen Skill folder at the pinned commit; read every script before running it; Python through `uv run`; Node packages from each project's own lockfile, never a global install or a piped installer; Three.js and GSAP from the project's pinned copies, not a CDN; anything that calls a paid API (ElevenLabs, HeyGen, Kie.ai, Kling, Seedance, Doubao) is B and hidden until paid services reopen; bundled music and SFX are used only where a licence is stated.

**Passed on:** `AgentsORG/design-engineering`'s sound rules to the sound work; `huashu-design`, `tegaki` and `animated-diagrams` (static SVG) also to the image work.


## 11. Asset source: Poly Haven (3D thread, checked 2026-11-29)

You asked how the 3D Designer can use Poly Haven, both on the coding route now and on a Blender route later. Read: `ahujasid/mcp-for-blender@3b8cb5d` (v2.4.0: README Poly Haven section, the add-on's Poly Haven code, licence files, terms, installer), Poly Haven's [API terms](https://github.com/Poly-Haven/Public-API/blob/master/ToS.md) and README at `Poly-Haven/Public-API@cd62b89`, and PyPI. The live API (`api.polyhaven.com`) is blocked from this research machine, so the file layout comes from the API docs and the add-on's code, not from a live call.

### 11.1 What Poly Haven gives, and on what terms

- About 2,400 **HDRIs, textures and models**, all **CC0**: no credit is needed on the finished work, commercial or not.
- **The live API is free for everyone, commercial use included, with no key or account** (terms 2.1 to 2.3). Two rules apply to software that uses it:
  1. **Every call carries a unique User-Agent or Referer naming the software** (2.4). Ours would be `agents-united-3d/<version>`, with nothing about the user or their project, in line with our privacy rule.
  2. **Where the software shows Poly Haven content to its users, it says where it comes from** (2.5). A light "from Poly Haven" label on the options or thumbnails is enough. This applies only while browsing the live API, never to the downloaded assets.
- No uptime promise (4.2), so a project keeps its downloaded copies and never hot-links Poly Haven's CDN.

### 11.2 The coding route now (C and D): straight into Three.js, no Blender, no MCP

**No MCP is needed.** Same reasoning as the Hugging Face route: the specialist calls the public API with plain HTTPS through one small helper (`fetch-polyhaven.mjs`, in our own `threejs-scene-production` or this catalog's `scripts/`), so nothing extra gets installed.

1. **Search:** `GET /assets?t=hdris|textures|models&c=<category>`. The asset list may be cached for 12 hours (Poly Haven sends `max-age=43200`).
2. **Preview first:** show 3 thumbnails, labelled as from Poly Haven, before downloading any large files.
3. **Pick the files:** `GET /files/<id>`, then take the files Three.js reads:
   - **HDRI:** `.hdr` at 1k or 2k for the web, loaded with `HDRLoader` or `RGBELoader` and run through PMREM for lighting. `.exr` only if asked. The tone-mapped JPG can serve as a cheap background.
   - **Texture:** JPG maps `Diffuse` (sRGB), `nor_gl` (the OpenGL normal convention Three.js uses), `Rough`, `Metal`, `Displacement`, or the packed **`arm`** map. `arm` holds AO, roughness and metalness in red, green and blue, which are the channels `MeshStandardMaterial` reads for `aoMap`, `roughnessMap` and `metalnessMap`, so one file drives all three. 1k or 2k by default.
   - **Model:** the **glTF** package (`.gltf` plus its `include` files: `.bin` and textures), loaded with `GLTFLoader`, or packed to one GLB with `gltf-transform`, which the CloudAI-X asset-pipeline Skill covers. Poly Haven builds its glTF from the artist's `.blend`, so some material detail is lost (mcp-for-blender's claim, not checked).
4. **Download safely:** check the asset id against `^[A-Za-z0-9_-]{1,80}$`, refuse `include` paths that are absolute or contain `..` (both checks copied from mcp-for-blender), compare each file's MD5 with the one `/files` lists, and save under `<project>/media/assets/polyhaven/<id>/<resolution>/`.
5. **Record** the id, page URL, authors, resolution, `licence: CC0` and file hashes in the project's asset manifest, so `3d-asset-review` can show the rights at once.

The rules we already have still apply: nothing is downloaded until the user picks the route; 4k files only on request; and the specialist states the download size when it is over about 50 MB.

**Catalog entry:** `polyhaven` with `kind: "asset-source"`, `modality: "3d"` (HDRI and texture backgrounds also suit image work), `option: "C"`, `visible: true`, `needs: []`, plus the `userAgent` and `credit` rules. There is no Skill to fetch and no pin, because the API is not versioned. `follow-pins` instead re-reads `ToS.md` on each run and holds the entry if the terms change.

### 11.3 The Blender route later (when Blender reopens, or a user picks the `mcp-setup` Blender card)

Two ways in. They are not equal.

| | **A. Official Blender Lab MCP plus our Poly Haven helper** (recommended) | B. Community `mcp-for-blender` with its built-in Poly Haven option |
|---|---|---|
| How Poly Haven works | Our helper downloads the asset, preferring the **`.blend`** for Blender (the file the artist made), into the project. Then the Lab MCP appends or imports it with Blender's Python API. | Tick "Poly Haven" in its sidebar; `search_assets(source="polyhaven")` and `import_asset(...)` do the rest, including materials from the maps and HDRIs packed into the file. |
| Licence | GPL-3.0, Blender's own project | **Unclear:** the repo says GPL-3.0 from v2.4.0 (MIT up to 2.3.4), while PyPI still lists 2.4.0 as MIT. We use it, not ship it, so this matters little, but the bump PR should note it. |
| Risks | Runs model-written code in Blender with no guards (Blender's own warning). It is already planned as an opt-in card. | The same unguarded `execute_blender_code`, plus: a minimal anonymous usage record **sent by default** unless `DISABLE_TELEMETRY=true` (the earlier "telemetry on by default" is now opt-in for content); content telemetry, if switched on, "may be used… to train AI models"; a `curl … \| sh` installer; and many paid integrations in one add-on (Tripo, Meshy, Rodin/Hyper3D, fal, World Labs; Poly Pizza and Sketchfab with keys). |
| Setup | The `mcp-setup` card as planned (Desktop "Blender" connector or the pinned `.mcpb`), plus nothing extra for Poly Haven | `uvx --from mcp-for-blender==2.4.0 mcp-for-blender` with `DISABLE_TELEMETRY=true`, never the piped installer. In Blender: add-on installed from the pinned version, telemetry consent off, **only Poly Haven ticked**, every paid integration off (B, hidden). |

**Decided: A only (your answer, 2026-11-29).** One Blender MCP across the project, the official one. Poly Haven reaches Blender through our helper. `mcp-for-blender` gets no `mcp-setup` card; the B column stays here as the record of why.

Either way, the arjun988 Blender Skills (section 2.2) would see Poly Haven through whichever MCP the user picked. Their `mcp-tools.md` is written for B's tool names, so A needs a short mapping note.


## 12. General entries (merged from the gap thread, 2026-11-29)

The gap thread ("Map existing Skills and find gaps") wrote **13 sources and 29 entries** in this file's schema: [skill-catalog/catalog.json](skill-catalog/catalog.json), with notes in [skill-catalog/README.md](skill-catalog/README.md). Those two files stay the source for these entries; this section and the pins in 6.1 bring them into the shared catalog.

- `modality` values used there: `agent-authoring`, `ai-ml`, `backend`, `business`, `cloud`, `compliance`, `engineering`, `frontend`, `mobile`, `research`, `security`, `sre`. There is no `option` field.
- **Pins:** the 13 sources are 13 `git-commit` rows in section 6.1, all full SHAs (verified by the gap thread on 2026-11-29).
- **Held:** the two `marketingskills` entries wait on the person's answer to the provenance question (do any in-house marketing Skills derive from that repo?). The gap thread has set them to `visible: false` in the draft JSON, with `hiddenReason: "pending provenance check (report Q6)"`.
- **Licence notes carried over:** Trail of Bits is CC-BY-SA-4.0 and HashiCorp is MPL-2.0, so attribution travels with fetched files. Vercel's `agent-skills` is "MIT claimed, no LICENSE file", and its entries say exactly that. `hf-mem` says MIT in its frontmatter inside an Apache-2.0 repo, and the repo licence applies.
- **Steps for general entries:** the same as section 5, without the media routes. Show the licence from `sources` first, fetch only the `fetch` list at the pinned commit, read every `scripts.readBeforeRun` file before running it, run Python through uv and Node from the project's lockfile, and record what was used.

**Building the real `catalog.json`:** when a build thread writes `registry/skills/external-skill-catalog/catalog.json`, it starts from the gap thread's JSON. It then adds the media entries: the JSON blocks in sections 9 and 10, and the 3D entries described in sections 2 to 4 and 11. All sources go into one `sources` block.

## 13. Frontend entries (Vercel UI thread, 2026-11-29)

Added by the thread "Add Vercel UI to frontend subagents". Full reasoning: [vercel-ui-sdk-frontend-research.md](vercel-ui-sdk-frontend-research.md). One source, one entry, in the section 3 schema with `modality: "frontend"` and no `option` field (the section 12 convention).

```json
{
  "sources": { "vercel-ui": { "repo": "vercel-labs/ui", "commit": "308522b1be92bde6d0137a5058ccd264a88e5f57", "tag": "@ui-sdk/core@0.1.0-beta.20", "licence": "Apache-2.0" } },
  "entries": [{
    "id": "vercel-ui/ui-sdk",
    "source": "vercel-ui",
    "path": "packages/core/skills/ui-sdk",
    "modality": "frontend",
    "visible": true,
    "useWhen": "Interactive components (select, combobox, dialog, menu, tree, date picker, drag and drop) in React 19+, Vue 3.5+, Svelte 5.33+, Solid 2 or plain HTML, opened through the in-house Skill ui-sdk-on-demand.",
    "notFor": "React Native; React 18 or older; projects already on another headless layer (warn once, proceed only if the user confirms).",
    "fetch": ["SKILL.md", "references/", "LICENSE (repo root)"],
    "preferLocal": "node_modules/@ui-sdk/core/skills/ui-sdk/",
    "needs": ["@ui-sdk/core and one adapter at the current tested pin (npm entry `ui-sdk`)"],
    "overrides": "registry/skills/ui-sdk-on-demand/references/overrides.md",
    "scripts": { "readBeforeRun": [] }
  }]
}
```

- **Two new optional fields.** `preferLocal`: when the package is installed, read that copy, which matches the installed version, instead of fetching. `overrides`: upstream's Skill installs test packages without pins, loads unpinned `ui-sdk.dev` files, and runs `gh issue create`. Our rules win, and the file lists each replacement.
- **Not opened directly.** `ui-sdk-on-demand` decides whether the job fits, asks the user before any install, and then hands over to this entry.
- **Pins:** one `git-commit` row (section 6.1), plus the `ui-sdk` npm entry in the tested-pins list, which covers six packages in lockstep.

## 14. Catalog and 3D decisions, round 1 (your answers, 2026-11-29 19:04 CET)

1. **Layout:** one `sources.json` plus one entries file per `modality` (`entries/3d.json`, `entries/image.json`, `entries/video.json`, `entries/frontend.json`, …). Every Bundle can read all of them, and a job opens only the file it needs.
2. **Blender Skills:** not in version 1. The 94 entries stay in this doc (section 2.2) and go in when Blender reopens. The five Blender-free reference files are in version 1.
3. **Hidden paid-service entries** (Tripo, Meshy, Fil, Seedance, HeyGen, Kling and others): in version 1 with `visible: false`, so `follow-pins` keeps tracking them.
4. **Fetching without git:** git is never required. Text files come as plain downloads from `raw.githubusercontent.com/<repo>/<sha>/<path>`. A Skill with assets comes from GitHub's archive of that exact commit (`codeload.github.com/<repo>/tar.gz/<sha>`), and only that folder is unpacked. The sparse git checkout is used when git is there.
5. **Fetched copies stay** in `<project>/.agents-united/external-skills/<source>@<short-sha>/`, so the next job at the same commit reuses them.
6. **What the user sees before a fetch:** one line with the name, licence and pinned version for permissive licences (MIT, Apache-2.0, BSD); a yes/no question only for share-alike or file-level copyleft (CC-BY-SA-4.0, MPL-2.0). A "no" skips that Skill.
7. **Version checks for Skill repos:** monthly, as a `git-commit` policy (`cadence: monthly`, `autoMerge: false`). A bump that changes scripts, CDN links, hooks or lockfiles always waits for a person's review.
8. **TripoSG without the CUDA toolkit or a C++ compiler:** the specialist does not install them. It offers trellis.cpp instead and says in one line what TripoSG would need.
9. **The Poly Haven helper** lives in `threejs-scene-production` (`scripts/fetch-polyhaven.mjs`), next to the local Three.js and asset handling. The catalog entry points to it.
10. **Blockout pass:** offered when the brief has camera moves or will be handed to video, and not otherwise.

**Round 2 (19:08 CET):**
11. **Old copies after a pin moves:** a fetched folder is deleted once no record in the project's `media/project.json` (or the asset manifest) still names that commit.
12. **Who writes the entries files at build time:** the thread that researched each type writes its own file (3D, image, video, frontend, and the gap thread's general types). The 3D thread writes `sources.json`, checks the layout, and makes sure every source has its `git-commit` pin row.
