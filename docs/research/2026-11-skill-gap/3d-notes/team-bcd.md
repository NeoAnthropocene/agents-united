# Skill research: options B, C, D (read 2026-11-28)

VERIFIED = official pricing/docs/repo page read today. CLAIMED = third-party page or search snippet only.
Prices are USD unless noted. Many vendors run Black Friday sales (to ~Dec 1-2 2026); list prices below are the non-sale ones where shown.

## B. Connected services

| Service | Official MCP? | Price per model (credits / USD) | Free tier | Plans | Output licence | Status |
|---|---|---|---|---|---|---|
| Meshy (meshy.ai) | YES. Hosted `https://mcp.meshy.ai/mcp` (Streamable HTTP, OAuth or `Authorization: Bearer msy_...` API key; any plan incl. free can connect via OAuth). Local npm `@meshy-ai/meshy-mcp-server` (stdio, `MESHY_API_KEY`, 29 tools). Repo github.com/meshy-dev/meshy-mcp-server, MIT, 98 stars, latest v0.6.13 (2026-11-23). Local server's API key needs Pro or above. | API credits: text-to-3D preview mesh 20 (meshy-7.1/6), +10 refine texture (2K/4K), +15 at 8K. Image-to-3D textured 30 (35 at 8K). meshy-6-lite: 5 mesh / 15 textured. Retexture 10 (15 at 8K). Ultra geometry +5. Remesh 5, rig 5. 1 credit price in USD not stated on API page; web plans imply ~$0.02/credit (Pro $20/1000 credits). | 100 credits/month (~10 assets), 1 concurrent task, 10 Meshy-6-Lite downloads/month, no API | Pro $20/mo (1,000 cr), Premium $40 (3,000), Ultra $100 (8,000), Studio $70 (5,500 shared). Yearly cheaper; Black Friday up to 50% off to 2 Dec. | Free: CC BY 4.0 (commercial use with attribution to Meshy). Paid: private, customer-owned. | VERIFIED (pricing page, docs.meshy.ai/en/api/pricing, GitHub README) |
| Tripo (tripo3d.ai) | YES. "Tripo Studio MCP": OAuth browser sign-in, no API key; supports Claude Code, Codex, Cursor, Manus (setup at studio.tripo3d.ai/mcp). Older `Tripo-Developer/tripo-mcp` repo (Blender import, API key). Also `tripo-cli` npm. Credits come from Studio account. | Studio: ~15 credits per HD generate (+add-ons: Ultra +15, texture +10, HD texture +10, quad +5); Pro plan quoted "$0.16/model", Max "$0.09/model". Developer API: `1 credit = $0.01`; text-to-3D 10-20 cr ($0.10-0.20), image-to-3D 20-30 cr, texture 10-30 cr, retopo 10-40, auto-rig 25. Top-up: $10 = 1,000 cr, $100 = 12,000 cr. | 200 monthly credits (~13 models), 1 concurrent | Pro $20/mo billed annually (3,000 cr, ~200 models), Max $90/mo (25,000 cr), Team $44/seat/mo annual | Free: public models, NON-COMMERCIAL. Paid: private, commercial use. | VERIFIED (tripo3d.ai/pricing, developers.tripo3d.ai, tripo3d.ai/compare page for MCP; the credit-table columns in the FAQ were garbled in scrape, so per-feature numbers are partly inferred) |
| Hyper3D Rodin (Deemos, hyper3d.ai) | UNCLEAR. Tripo's comparison page (competitor, CLAIMED) lists a "Rodin MCP" with OAuth. Search shows a third-party `rodin-business-mcp` on glama. ahujasid Blender MCP integrates Rodin via API key. Not confirmed on hyper3d.ai itself. | Web: Gen-2.5 Medium and below preview free, charged on confirm; High 0.5 credit, Extreme High 1 credit. API: base 0.5 cr, +0.5 Extreme High, +2.0 extreme texture. Direct credit price $1.50/credit (so ~$0.75 base per generation by arithmetic; not stated as such). Replicate `hyper3d/rodin` exists (official org). | Free plan: free previews for some models, 10 private assets, legacy-model export | Creator $30/mo ($24 yearly, ~60 models), Business $120/mo ($96 yearly, ~416 models, API access) | Free plan: "unlimited export and any use" is listed only for paid plans; the free-tier licence text was not found. Paid: "broader export and usage rights"; ChatAvatar commercial licence on Business. | VERIFIED prices (hyper3d.ai/pricing + help article). Licence wording vague. MCP status CLAIMED |
| 3D AI Studio (3daistudio.com) | Plans list an "MCP Connector" feature (Basic, Studio, Pro). Details (repo, transport) not read. | Image-to-3D 20 cr, text-to-3D 20 cr, refine 5, rigging 20, animation 15; Texture AI, remesh, LOD free. Credit packs: 2,000 cr $34 (Black Friday $27), 5,000 $69, 35,000 $399 => ~$0.0114-0.017/credit list, so ~$0.23-0.34 per image/text-to-3D | "Free credits to start" (amount not shown), no card | Basic $19/mo (1,000 cr, 100 assets), Studio $39 (3,500 cr), Pro $149 (18,000 cr) | "Private and fully owned by you", commercial use allowed on all generated models | VERIFIED (pricing page). MCP details not verified |
| Hunyuan3D cloud, Tencent (tencentcloud.com "Tencent HY 3D Global") | No official MCP found. ahujasid Blender MCP supports Tencent official API (SecretId/SecretKey). | Credit-based, about $0.015/credit (CLAIMED, Tencent techpedia article); "Normal generation 25 credits" (CLAIMED) => ~$0.38. Billing overview page lists Professional, Express, part generation, smart topology, texture edit, UV unfold, rigging, convert APIs. | 200 free credits per user on first activation, valid 1 year, no auto-postpaid after use (VERIFIED billing page). Consumer site claims 20 free generations/day (CLAIMED, X post). | Postpaid API | Not read | Billing overview VERIFIED; per-credit and per-generation price CLAIMED |
| fal.ai (Hunyuan3D, TRELLIS) | No first-party 3D MCP read. (fal has general API/MCP; not verified for this.) Auth by API key. | Hunyuan 3D v3.1 Pro text/image-to-3D $0.50/generation; Rapid $0.30; part splitting $0.45 (fal.ai/hunyuan-3d). TRELLIS: "$0.02 per unit" (docs page; unit definition not read). Pricing page lists other 3D models from $0.01-0.05. | none shown | Pay as you go | Output licence follows the underlying model; not read | Hunyuan prices VERIFIED (fal page via search snippet); TRELLIS unit CLAIMED/unclear |
| Replicate (Hunyuan3D, TRELLIS) | No 3D MCP read. API token auth. | `tencent/hunyuan-3d-3.1` (official): $0.50 per run (20 runs for $10). `hyper3d/rodin` official on Replicate, `firtoz/trellis` (456k runs), `fishwowater/trellis2`: prices not read. | Replicate has no standing free tier I verified | Pay as you go | Model-dependent; not read | VERIFIED for Hunyuan 3.1 price only |
| Sloyd (sloyd.ai) | Search snippet (SourceForge, CLAIMED) says Pro/Studio include REST API and MCP server. Pricing page I read says "web app subscription and API access are separate; API on prepaid credits (sloyd.ai/api/pricing)". MCP not confirmed. | Text-to-3D and image-to-3D unlimited (no credits) on Plus/Pro. Credit features: multi-image-to-3D 20 cr, split to parts 20, ultra 500K tris 5, LLM-guided 10. Top-up $12 = 100 credits. | Guest: 1 AI generation per day, personal-use licence, GLB/OBJ | Plus $15/mo ($10 yearly, 50 cr), Pro $50/mo ($30 yearly, 350 cr) | Guest: personal-use only. Plus: commercial use, no reselling. Pro: commercial plus redistribution/marketplace resale. | VERIFIED (pricing page). MCP CLAIMED |

Other facts:
- Tripo free tier = non-commercial; Meshy free tier = CC BY 4.0 (attribution required). The Skill should warn before using free-tier output in a shipped/commercial project.
- Retries: Meshy MCP sends a `request_id` so retries never double-charge; create calls are never auto-resent.
- Meshy plan: "meshy-7" for 3D generation retires 2026-12-31 (use meshy-7.1 / latest).
- ahujasid MCP also offers a "Premium" mode that generates through Meshy/Tripo/Rodin/Hunyuan3D without the user's own keys (paid by that project, not by the vendors).

## C. External tools and Skills the agent could install

### Blender MCP servers
| Item | Facts | Status |
|---|---|---|
| Official Blender Lab MCP (blender.org/lab/mcp-server; source projects.blender.org/lab/blender_mcp) | Needs Blender 5.1+, a Blender add-on (v1.0.3 zip), an LLM client, and an MCP server (.mcpb bundle or from source). Natural-language access to Blender's Python API for scene analysis, renaming, docs, debugging. NOT a 3D generator. Security warning on the page: it "will execute LLM generated code in Blender without any guards ... recommended to use a virtual machine". Blender itself has no built-in LLM connector. | VERIFIED |
| ahujasid community Blender MCP (repo now `ahujasid/mcp-for-blender`, PyPI `mcp-for-blender`, formerly `blender-mcp`; old name still works via `uvx blender-mcp`) | MIT licence, 36.1k stars, 282 commits, last commit 2026-11-26, no GitHub releases. Run via `uvx mcp-for-blender`; add-on enabled in Blender. Tools include `execute_blender_code`, `generate_3d` (Tripo, Hunyuan3D, Hyper3D Rodin, Meshy), `search_assets`/`import_asset` (Poly Haven CC0, Sketchfab, Poly Pizza), World Labs worlds. Needs user's API keys for Sketchfab, Hyper3D, Hunyuan3D. Warning: `execute_blender_code` runs arbitrary Python; "ALWAYS save your work". Telemetry: minimal anonymous usage record is ON by default (install ID, tool names, versions, OS); content telemetry is opt-in; disable with `DISABLE_TELEMETRY=true`. Its install script is `curl ... | sh`, a supply-chain risk worth noting; prefer `uvx mcp-for-blender setup` or manual steps. Client-side it is a local stdio server plus a socket to the Blender add-on; Blender GUI must be running. | VERIFIED (GitHub README, 2026-11-28) |

### Public agent Skills (SKILL.md style)
| Repo | Licence | Stars / last activity | What it does | Status |
|---|---|---|---|---|
| img2threejs/img2threejs | Apache-2.0 | page showed 22.0k stars (a skills directory page showed 4.2k; discrepancy, treat as high but unverified); last commit 2026-11-05 | Rebuilds an object from one reference image as a code-only, procedural, quality-gated, animation-ready Three.js model (THREE.Group factory in TypeScript from primitives/shaders/generated geometry). Python 3.10+ stdlib-only tooling; installer needs Node 18+. Runs under Claude Code, Codex, OpenCode, Hermes. No model download, no GPU. Install: clone to `~/.claude/skills/img2threejs`. Fits D (native coding) well. | VERIFIED repo page; star count conflicting |
| CloudAI-X/threejs-skills | MIT | 4.5k stars, last commit 2026-10-19 | 13 skills: fundamentals, geometry, materials, lighting, textures, animation, loaders (glTF/Draco/meshopt/KTX2), shaders/TSL, postprocessing, interaction, performance, R3F, asset pipeline (gltf-transform). Install `npx skills add cloudai-x/threejs-skills`. | VERIFIED |
| EL4CTEO/blender-skills | not read | ~3.0k (third-party list), commit 2026-10-14 | 28 Blender skills (modeling, UVs, PBR, baking, rigging, export, QA, geometry nodes from JSON) for Blender 5.x via bpy/MCP. | CLAIMED (search snippet) |
| ozanzeng/blender-LPM-skill | not read | not read | Headless Blender (`bl.py`) low-poly game assets from a one-line brief; exports FBX/blend + renders + QA gates; Blender 4.2+ (tested 5.2). Directly relevant to D. | CLAIMED (search snippet) |
| czlonkowski/blender-web-3d-skill | not read | 12 stars (third-party list) | Headless Blender + Three.js, GLB export, draw-call optimisation. | CLAIMED |
| RobLe3/cc-blender-skill | not read | ~190 stars, updated 2026-10-12 | 10 chained Blender skills driving Blender via the Blender MCP `execute_blender_code`. | CLAIMED |
| ig-shadow-walker/BlenderXAlpha-3DGenSkill | not read | not read | Skill connecting Alpha3D/Tripo/Meshy MCP to a live Blender session. | CLAIMED |
| majidmanzarpour/threejs-game-skills, mintdotgg/mint-threejs-skills, linegel/threejs-complete-set-of-skill, cesartevisual/threejs-skills, impertio-studio/three.js-claude-skill-package, dgreenheck/webgpu-claude-skill | not read | not read | More Three.js skill packs (games, WebGPU/TSL, R3F). | CLAIMED (search snippets) |
| viettranx/3dviz-pro-max, Nyxera0x/cutaway, zhuyansen/awesome-3d-skills (index) | not read | 1.5k / 511 / index | 3D visualisation skills and a curated list (stars from the list, third-party). | CLAIMED |
| anthropics/skills | Mixed; Office skills moved to Apache-2.0 (2026-11-06) | n/a | Official skills repo; no 3D/Blender/Three.js skill seen in the snippets I read. skills.sh (Vercel) is a searchable directory; I did not find a 3D entry there. | partly VERIFIED |

Caution: skills are executable instructions plus scripts. Read SKILL.md and scripts before installing; the third-party star counts above come from a list page and were not each re-checked.

### Free asset libraries
| Library | Licence | Note |
|---|---|---|
| Poly Haven | CC0 (polyhaven.com/license, VERIFIED) | HDRIs, PBR textures, models; public keyless API; ~2,300+ assets (CLAIMED count) |
| ambientCG | CC0 1.0, commercial use OK (site statement via search snippet) | PBR materials, HDRIs, some models; has an API |
| Kenney | CC0, no attribution (CLAIMED via third-party summaries of kenney.nl/support) | 200+ game asset packs, free ZIPs |
| Sketchfab (download API) | Per model: Standard or CC BY / BY-NC / BY-ND / BY-SA / CC0 (CLAIMED via third-party; API reported still live Sept 2026) | Needs API token; must record licence and author per asset; NC means no commercial use |

## D. Native coding (no AI model download)

### Blender headless
| Item | Facts | Status |
|---|---|---|
| Blender current release | 5.3.0, released 2026-11-10. Download: Windows installer 366 MB (portable zip 406 MB, ARM installer 251 MB), macOS Apple Silicon 343 MB, Linux 388 MB. | VERIFIED (blender.org/download) |
| Licence and output ownership | Source GPL v2+ (binaries distributed under GPL v3+; Cycles Apache-2.0). "What you create with Blender is your sole property", including .blend and data files. Running scripts does not make your output GPL. | VERIFIED (blender.org/about/license) |
| CPU headless | `blender -b file.blend -P script.py` (or `blender -b -P script.py`) runs without a window. Cycles renders on CPU. | well-known, docs not re-read today |
| EEVEE headless | EEVEE needs OpenGL (GPU, or software GL such as Mesa llvmpipe, which is slow). Search results (forum posts, CLAIMED): EEVEE cannot render on CPU. On a GPU-less server prefer Cycles CPU for renders. Mesh generation/export (no rendering) needs no GPU at all. | CLAIMED, not tested here |
| `bpy` pip module | PyPI `bpy` 5.3.0 (2026-11-10), GPL-3.0, `Requires-Python ==3.13.*` (exact pin). Wheel sizes: Linux x86-64 427.5 MB, Windows x64 356.3 MB, Windows ARM64 236.3 MB, macOS ARM64 254.5 MB. Wheels exist only for those platforms (no Linux ARM, no macOS Intel listed). | VERIFIED (pypi.org/project/bpy) |

### Python and JS geometry libraries
| Tool | Licence | Install size | Best for | Status |
|---|---|---|---|---|
| Three.js (already in project) | MIT (well-known) | npm package, no extra download | Stylized/procedural props, runtime geometry, glTF export via GLTFExporter | not re-read |
| OpenSCAD | GPL-2.0 (well-known) | tens of MB installer (not read) | Parametric CAD/product parts, boolean modelling, STL/3MF export, CLI `openscad -o out.stl in.scad` | CLAIMED from memory; not verified today |
| CadQuery | Apache-2.0 (VERIFIED) | v2.8.0 (2026-06-21), wheel 0.2 MB but pulls `cadquery-ocp` (OpenCASCADE) wheels: ~48 MB Windows, ~67 MB Linux x86-64, ~63 MB macOS ARM (v8.0.1.1.0, VERIFIED) | Precise product/CAD parts, fillets, STEP/STL/GLB export | VERIFIED |
| build123d | Apache-2.0 (VERIFIED) | v0.13.0 (2026-09-21), wheel 0.4 MB, same OCP dependency (dependency not read on page), Python >=3.11,<3.15 | Pythonic CAD, same use as CadQuery | VERIFIED |
| trimesh | MIT (VERIFIED) | v5.2.2 (2026-11-21), wheel 0.76 MB, only numpy required | Load/process/analyse/export meshes (GLB, STL, OBJ), booleans via optional engines, quick procedural meshes | VERIFIED |
| manifold3d | Apache-2.0 (VERIFIED) | v3.5.5 (2026-11-12), wheels ~0.9-1.4 MB | Fast, robust mesh booleans; usable with trimesh | VERIFIED |

### glTF tooling
| Tool | Licence | Facts | Status |
|---|---|---|---|
| glTF-Transform | MIT | donmccurdy/glTF-Transform, 2.1k stars, SDK + CLI for JS/Node (optimise, Draco, meshopt, KTX2/WebP textures; CloudAI-X skill lists these). Release date not read. | licence/stars VERIFIED; feature list CLAIMED via skill page |
| Khronos glTF-Validator | Apache-2.0 | KhronosGroup/glTF-Validator, 483 stars, CLI `gltf_validator`, npm `gltf-validator`, web UI at github.khronos.org/glTF-Validator. | VERIFIED |

## Not verified / gaps
- Official MCP for Rodin/Hyper3D, 3D AI Studio (transport, repo), Sloyd, fal.ai, Replicate, Tencent Hunyuan3D: not confirmed from vendor docs.
- Meshy USD per credit for API credit packs (only plan prices read); Tripo per-feature credit table was garbled.
- Hunyuan3D per-credit price and 25-credit figure are from a Tencent techpedia article and an X post, not the billing page.
- Rodin free-plan output licence text; fal/Replicate per-model output licences.
- OpenSCAD licence/size and Three.js licence stated from general knowledge, not re-read today.
- Blender EEVEE-on-CPU claim comes from forum snippets; not tested.
- Star counts for several Blender/Three.js skills come from a third-party list; img2threejs star count conflicts between sources (22.0k vs 4.2k).
- Kenney, ambientCG and Sketchfab licence rows rest on search snippets and third-party summaries (Poly Haven's licence page was read directly).
