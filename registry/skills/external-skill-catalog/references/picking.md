# Pick a Skill by Bundle

Prefer the in-house neighbour when it covers the job. Use these hints to find the job’s domain, then open only that domain’s entries file. In `full`, use the job’s domain and the same hints below.

Two entry shapes need care at the fetch step. A `fetch` item with a `<placeholder>` such as `<collection>` or `<study>` is a template: fill it from the user’s pick and fetch that one file, never the parent directory (`glsl-studies/study`). An entry whose `useWhen` begins “Companion of” rides with its parent entry and does not count toward the two-entry limit (`img2threejs/mesh-exporter`).

## `agency-3d-production`

| Job | Domain file | Entry |
| --- | --- | --- |
| Rebuild a reference image as editable Three.js. Offer this first. For a text brief, use route D with the in-house `threejs-scene-production` Skill. | `entries/3d.json` | `img2threejs/img2threejs` |
| Plan camera moves or hand an animatic to video. | `entries/3d.json` | `blockout/blockout-3d` |
| Light a scene with an HDRI, texture a surface or place a CC0 glTF model. | `entries/3d.json` | `polyhaven` via the in-house helper |
| A procedural surface, sky or backdrop for a Three.js scene, written as a GLSL fragment and ported to a ShaderMaterial. | `entries/3d.json` | `shader-skills/shader-art-coding-3d` |
| The img2threejs mesh review gate needs `export_mesh_geometry.mjs`, which is absent at its pin. | `entries/3d.json` | `img2threejs/mesh-exporter`, fetched with `img2threejs/img2threejs` and not a pick of its own |

## `agent-factory`

| Job | Domain file | Entry |
| --- | --- | --- |
| Writing or reviewing a Skill, AGENTS.md or CLAUDE.md. | `entries/agent-authoring.json` | `mattpocock/writing-for-agents` |
| Build an MCP server (Python FastMCP, TypeScript SDK v1/v2) and evaluate it. | `entries/agent-authoring.json` | `anthropics/mcp-builder` |

## `ai-ml-engineering`

| Job | Domain file | Entry |
| --- | --- | --- |
| Build an MCP server (Python FastMCP, TypeScript SDK v1/v2) and evaluate it. | `entries/agent-authoring.json` | `anthropics/mcp-builder` |
| Will this model fit on this GPU, at what context or quantisation, without downloading it. | `entries/ai-ml.json` | `huggingface/hf-mem` |
| SFT, DPO, GRPO, KTO or reward-model training with TRL. | `entries/ai-ml.json` | `huggingface/trl-training` |

## `backend-distributed-systems`

| Job | Domain file | Entry |
| --- | --- | --- |
| Any Stripe integration choice: Checkout vs PaymentIntents, Billing, Connect, Tax, Treasury. | `entries/backend.json` | `stripe/stripe-best-practices` |
| Production Cloudflare Workers code and configuration. | `entries/cloud.json` | `cloudflare/workers-best-practices` |

## `business-financial-modeling`

| Job | Domain file | Entry |
| --- | --- | --- |
| Pricing model, tier structure and pricing-page teardown. | `entries/business.json` | `marketingskills/pricing` |
| Budget versus actual variance with a narrative. | `entries/business.json` | `anthropic-kw/variance-analysis` |

## `business-market-intelligence`

| Job | Domain file | Entry |
| --- | --- | --- |
| Dated competitor profiles from public sources. | `entries/business.json` | `marketingskills/competitor-profiling` |

## `deep-research-analytics`

| Job | Domain file | Entry |
| --- | --- | --- |
| Choose and run a statistical test; report effect sizes and intervals. | `entries/research.json` | `anthropic-kw/statistical-analysis` |

## `design-systems-ops`

| Job | Domain file | Entry |
| --- | --- | --- |
| Theme, tokens and style-drift audit in an Expo app. | `entries/mobile.json` | `expo/expo-design-system` |

## `devops-engineering`

| Job | Domain file | Entry |
| --- | --- | --- |
| GitHub Actions workflows that run an AI agent (Claude Code Action, Codex, Gemini CLI): check for prompt injection via issues, PRs and env vars. | `entries/security.json` | `trailofbits/agentic-actions-auditor` |
| Pick an AWS architecture for a codebase, estimate cost and generate IaC. | `entries/cloud.json` | `awslabs/deploy-on-aws` |
| Production Cloudflare Workers code and configuration. | `entries/cloud.json` | `cloudflare/workers-best-practices` |
| Split monolithic Terraform into modules. | `entries/cloud.json` | `hashicorp/refactor-module` |
| Author Terraform Stacks. | `entries/cloud.json` | `hashicorp/terraform-stacks` |
| EAS workflow YAML for Expo builds and deploys. | `entries/mobile.json` | `expo/eas-workflows` |

## `digital-agency`

| Job | Domain file | Entry |
| --- | --- | --- |
| Vector spot illustration → MengTo style, any machine: empty state, onboarding, 404, blog header, feature spot or marketing card. Pick the style that fits the brief and use one style per page. | `entries/image.json` | `mengto/illustration-<style>` (14 styles: flat, outlined-cartoon, bold-pop, line-interior, flat-with-black, framed-panel, grainy-gouache, ink-sketch, vintage-emblem, halftone-line, one-line, isometric-mono, teal-spot, two-colour-brush) |
| Wide header, banner, square or portrait version of such an illustration. | `references/svg-illustration-variants.md` | The same entry plus `scripts/check-variant.mjs` |
| Composed video (titles, captions, data scenes, product films) written as HTML. | `entries/video.json` | `hyperframes/hyperframes` (read `references/hyperframes.md`) or, when Remotion's licence review is done, `remotion-production`. Motion sources: `reelforge/reelforge`, `animated-diagrams/animated-svg`, `hyperframes-motion-library/hyperframes-motion-library`, `saas-motion-kit/saas-motion-video`, `product-launch-motion/product-launch-motion` |
| Many versions of one film (about ten or more), drawn in shapes and words, after the user's yes to its own question. | `entries/video.json` | `fframes/fframes-video` (read `references/fframes.md` first) |
| Talking-head edit: cut silences, cut flubs, short-form vertical. | `entries/video.json` | `hyperframes-student-kit/cut-silences`, `cut-mistakes`, `short-form-edit` (local Whisper first) |
| A picture made with code: a procedural GLSL still, poster, texture or SDF scene. Look in the studies first. | `entries/image.json` | `glsl-studies/study` (one study file per use), then `shader-skills/shader-art-coding` to write, fix or port a shader |
| An animated procedural background, plate or loop from a shader. | `entries/video.json` | `glsl-studies/study-video`, then `shader-skills/shader-art-coding-video`. In an fframes series: as a loop or a picture, see [fframes.md](fframes.md) |
| Explainer film, 9:16 reel or browser screen recording from the HTML route. | `entries/video.json` | `mengto/html-explainer-video`, `mengto/html-reel`, `mengto/browser-video-recording` |
| Previs or first and last frames before a long download or a paid video run. | `entries/video.json` | `blockout/blockout`, or `seedance-camera-control/cinematic-previs` to pick a named camera move |
| Original instrumental music composed locally (editable notes, sampled instruments, stems, MIDI, game loops, no generation model). | `entries/sound.json` | `owoevan/music-production` (hand stems to `audio-post-production`) |
| Layered game or app sound effects (editable layers, variants, loops, audition page, engine exports, CPU only). | `entries/sound.json` | `owoevan/sound-effects` |

Photoreal or painterly images are not this route: use `image-creation`. Generated people, avatars, cloud voices and the Seedance step are option B and hidden. The `bfl/` entries and the video entries with a paid service are hidden (paid hosted service) and never offered.

## `frontend-engineering`

These are Skills, not libraries. To choose an outside UI library, load `ui-library-triage` when it is installed.

| Job | Domain file | Entry |
| --- | --- | --- |
| Core Web Vitals and render-blocking resource audit. | `entries/frontend.json` | `cloudflare/web-perf` |
| Review UI code against the Web Interface Guidelines (fetches guideline text live). | `entries/frontend.json` | `vercel/web-design-guidelines` |
| React composition: compound components, no boolean-prop sprawl, React 19 APIs. | `entries/frontend.json` | `vercel/composition-patterns` |
| View Transition API in React and Next.js. | `entries/frontend.json` | `vercel/react-view-transitions` |

## `marketing-media-production`

| Job | Domain file | Entry |
| --- | --- | --- |
| Composed video (titles, captions, data scenes, product films) written as HTML. | `entries/video.json` | `hyperframes/hyperframes` (read `references/hyperframes.md`) |
| Many versions of one film (about ten or more), drawn in shapes and words, after the user's yes to its own question. | `entries/video.json` | `fframes/fframes-video` (read `references/fframes.md` first) |

## `mobile-development`

| Job | Domain file | Entry |
| --- | --- | --- |
| EAS workflow YAML for Expo builds and deploys. | `entries/mobile.json` | `expo/eas-workflows` |
| Theme, tokens and style-drift audit in an Expo app. | `entries/mobile.json` | `expo/expo-design-system` |

## `product-design`

| Job | Domain file | Entry |
| --- | --- | --- |
| Review UI code against the Web Interface Guidelines (fetches guideline text live). | `entries/frontend.json` | `vercel/web-design-guidelines` |
| View Transition API in React and Next.js. | `entries/frontend.json` | `vercel/react-view-transitions` |

## `product-led-growth`

| Job | Domain file | Entry |
| --- | --- | --- |
| Any Stripe integration choice: Checkout vs PaymentIntents, Billing, Connect, Tax, Treasury. | `entries/backend.json` | `stripe/stripe-best-practices` |
| Pricing model, tier structure and pricing-page teardown. | `entries/business.json` | `marketingskills/pricing` |

## `secops-application-security`

| Job | Domain file | Entry |
| --- | --- | --- |
| A scanner or reviewer flagged a possible security bug; decide true or false positive with evidence before reporting. | `entries/security.json` | `trailofbits/fp-check` |
| GitHub Actions workflows that run an AI agent (Claude Code Action, Codex, Gemini CLI): check for prompt injection via issues, PRs and env vars. | `entries/security.json` | `trailofbits/agentic-actions-auditor` |

## `secops-compliance-grc`

| Job | Domain file | Entry |
| --- | --- | --- |
| Score a confirmed vulnerability as a CVSS v4.0 vector with justifications. | `entries/security.json` | `trailofbits/cvss-scoring` |
| SOX 404 control testing and sample selection. | `entries/compliance.json` | `anthropic-kw/audit-support` |

## `security-operations`

| Job | Domain file | Entry |
| --- | --- | --- |
| A scanner or reviewer flagged a possible security bug; decide true or false positive with evidence before reporting. | `entries/security.json` | `trailofbits/fp-check` |
| Score a confirmed vulnerability as a CVSS v4.0 vector with justifications. | `entries/security.json` | `trailofbits/cvss-scoring` |
| Accept, dismiss or ask for more on an incoming vulnerability report. | `entries/security.json` | `trailofbits/vulnerability-triage-brocards` |

## `software-engineering`

| Job | Domain file | Entry |
| --- | --- | --- |
| Inbound issues and outside PRs need sorting and agent-ready briefs. | `entries/engineering.json` | `mattpocock/triage` |
| Find deep-module refactors and produce an HTML report; fetch together with mattpocock/codebase-design. | `entries/engineering.json` | `mattpocock/improve-codebase-architecture` |
| Shared design vocabulary (deepening, design it twice) used by improve-codebase-architecture. | `entries/engineering.json` | `mattpocock/codebase-design` |

## `sysops-sre`

| Job | Domain file | Entry |
| --- | --- | --- |
| Write or speed up PromQL, including SLO burn-rate queries. | `entries/sre.json` | `grafana/promql` |
| Loki label cardinality and cost audit. | `entries/sre.json` | `grafana/loki-label-analyzer` |

## `system-architecture`

| Job | Domain file | Entry |
| --- | --- | --- |
| Find deep-module refactors and produce an HTML report; fetch together with mattpocock/codebase-design. | `entries/engineering.json` | `mattpocock/improve-codebase-architecture` |
| Shared design vocabulary (deepening, design it twice) used by improve-codebase-architecture. | `entries/engineering.json` | `mattpocock/codebase-design` |

## `system-architecture-cloud`

| Job | Domain file | Entry |
| --- | --- | --- |
| Pick an AWS architecture for a codebase, estimate cost and generate IaC. | `entries/cloud.json` | `awslabs/deploy-on-aws` |
| Author Terraform Stacks. | `entries/cloud.json` | `hashicorp/terraform-stacks` |

## `system-architecture-finops`

| Job | Domain file | Entry |
| --- | --- | --- |
| Pick an AWS architecture for a codebase, estimate cost and generate IaC. | `entries/cloud.json` | `awslabs/deploy-on-aws` |
| Loki label cardinality and cost audit. | `entries/sre.json` | `grafana/loki-label-analyzer` |

## `universal-skills`

| Job | Domain file | Entry |
| --- | --- | --- |
| Writing or reviewing a Skill, AGENTS.md or CLAUDE.md. | `entries/agent-authoring.json` | `mattpocock/writing-for-agents` |
