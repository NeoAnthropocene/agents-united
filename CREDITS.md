# Credits & Acknowledgments

The people and projects whose work, Skills and ideas Agents Universe builds on. The licence of this repository and of the Skills that keep their own licence is [at the end](#licences).

- **3D production:** four original MIT agents-universe Skills (`3d-design-direction`, `threejs-scene-production`, `3d-asset-review`, `workflow-agency-3d-production`) informed by the [3D source audit](docs/research/2026-11-03-3d-designer-source-audit.md); no upstream Skills are vendored. The selected project-local runtime pins Three.js 0.180.0, Playwright 1.62.1 and Khronos glTF Validator 2.0.0-dev.3.10; their own package licences apply. Actual visual acceptance and a live Host session remain **unverified**.

- **Motion technique library:** eight original agents-universe prompt cards and Native/Remotion mappings informed by [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar/tree/bebbbe1aa92a3cb4bb6f83500e61b23a17d1aa00), [JohnHeibel/ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase/tree/0ac8bf2b31942376cb6b8c4074715595d512acd2), [Vincentwei1021/mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15/tree/49052d80bfaf9fa8412cc9710530e5e95a3b8d8c), and [athemeroy/awesome-claude-5-5-videos](https://github.com/athemeroy/awesome-claude-5-5-videos/tree/87e5cbfaa4bf1f6516a6c69be58c42a9b85a1041). No upstream code, prompts or media are copied. [The source audit](docs/research/2026-11-03-motion-technique-sources.md) records distinct code, writing, demo and third-party rights; links and source counts do not prove creative quality.

- **Motion design direction:** original agents-universe Skill and ten parameterized blueprints informed by the supplied 2026-10-22 idea snapshots credited in [the prompt blueprint](registry/skills/motion-design-direction/references/prompt-blueprint.md) (twoclipping, tdinh_me, achxvi, RoundtableSpace, ajith_io and whrrari). No upstream prompts, code or reference media were copied; the dated metrics are not independently verified playback or quality results.

Agents Universe proudly builds upon, adapts, and integrates contributions from creators across the open AI agent, cloud platform, and developer tooling ecosystem:

- **Host agent router:** original agents-universe Skill (1.0.0, MIT). Its limit readouts and command shapes were observed on Claude Code, Codex and Antigravity installs (see [ADR 0065](docs/adr/0065-host-agent-router-cross-host-dispatch.md)); no third-party text or code is vendored.
- **Remotion production:** original agents-universe Skill, helper and React templates informed by the [Remotion API documentation](https://www.remotion.dev/docs/) and the reviewed [4.0.539 runtime licence](https://github.com/remotion-dev/remotion/blob/v4.0.539/LICENSE.md). Official Remotion Skills are obtained directly from [upstream](https://www.remotion.dev/docs/ai/skills) or an existing compatible plugin. The former twelve-Skill snapshot at `30d4553ecd46fbc5212fd0ff006ae43af522158b` was removed because its standalone redistribution scope remained unresolved; historical source credits and review evidence remain in ADR 0059 and Plan 041. This removal grants no upstream or runtime entitlement. [Plan 037](plans/037-agency-motion-sound.md) records accepted catalog/native authored contracts and isolated Windows project-scope Claude Native Lane copy evidence. Pre-headroom repository typecheck and full serial tests passed on 2026-10-26 (228 files; 4824 passed, 209 skipped). The 2026-10-27 headroom change has current typecheck, focused audio/shared/Native/Remotion and installed-helper mux proof; its fresh final full gate passed (228 files; 4824 passed, 209 unchanged skips), followed by the distinct narrated Claude regression. Original pilot outcomes remain4/6 and are not rescored.

<details>
<summary><strong>Matt Pocock (<a href="https://github.com/mattpocock">@mattpocock</a> / <a href="https://github.com/mattpocock/skills">mattpocock/skills</a>)</strong></summary>

- **`/grill-with-docs`** & **`/grill-me`**: Socratic alignment grilling, requirements clarification, and ADR authoring.
- **`/domain-modeling`**: Ubiquitous language definition and `CONTEXT.md` domain dictionary maintenance.
- **`/to-spec`** & **`/to-tickets`**: PRD/spec generation and task ticket decomposition.
- **`/diagnosing-bugs`**: Evidence-driven bug diagnosis and root-cause analysis.
- **`/git-guardrails`**: Version control safety rules and protection policies.
- **`/handoff`**: Session progress persistence and context handoff notes.
</details>

<details>
<summary><strong>Jesse Vincent (<a href="https://github.com/obra">@obra</a> / <a href="https://github.com/obra/superpowers">obra/superpowers</a>), Garry Tan (<a href="https://github.com/garrytan">@garrytan</a> / <a href="https://github.com/garrytan/gstack">garrytan/gstack</a>) and Affaan Mustafa (<a href="https://github.com/affaan-m">@affaan-m</a> / <a href="https://github.com/affaan-m/ECC">affaan-m/ECC</a>)</strong></summary>

Three MIT-licensed skill collections read as reference material (Plan 035): obra/superpowers at `8ca22db`, garrytan/gstack at `2db0b3a`, affaan-m/ECC at `ef648e0`. **Ideas and inspiration only; no text or file was copied.** The agency skills were rewritten in this project's own words after reading them:

- **`agency-brief-and-premises`**: classify the request first and say so, gate work on approval, state the client's words apart from assumptions, one question at a time (superpowers `brainstorming`); challenge premises and compare a minimal, an ideal and a lateral approach (gstack `office-hours`).
- **The growth, content, design, QA and SEO skills** (`growth-experiment-design`, `conversion-funnel-optimization`, `copywriting-frameworks`, `social-media-campaign`, `product-launch-playbook`, `accessibility-audit`, `seo-audit` and neighbours): habits taken from ECC's `growth-log`, `click-path-audit`, `content-engine`, `brand-voice`, `marketing-campaign`, `accessibility` and `seo` skills and gstack's `plan-design-review`, `design-review` and `qa`.
</details>

<details>
<summary><strong>MC Dean (<a href="https://github.com/Owl-Listener">@Owl-Listener</a> / <a href="https://github.com/Owl-Listener/designer-skills">designer-skills</a>)</strong></summary>

One MIT-licensed skill read as reference material (Plan 036 S15): Owl-Listener/designer-skills at `9a6930c`. **Ideas and inspiration only; no text or file was copied.**

- **`color-theory`**: written in this project's own words after reading its `color-system` skill (`ui-design/skills/color-system`): build a palette in layers (brand, neutral, semantic, extended) with tonal scales, name the roles before the hues, test every foreground and background pair. The catalog's own contrast table (`design-system-tokens`) and script (`accessibility-audit`) are reused, not copied.
</details>

<details>
<summary><strong>Shinpr (<a href="https://github.com/shinpr">@shinpr</a> / <a href="https://github.com/shinpr/mcp-image">shinpr/mcp-image</a>)</strong></summary>

The MIT-licensed `mcp-image` server, which the optional image route installs for the user (pinned, never vendored: the user runs it with `npx`), and its `skills/image-generation` prompt skill, read as reference material (Plan 036 S19): shinpr/mcp-image at `12ef66f`. **Ideas and inspiration only; no text or file was copied.**

- **`image-generation`**: written in this project's own words, and going beyond that skill (a prompt structure of subject, context and style): the nine rules a generated picture lives by, three providers, the parameters and their errors, a rule for the paths the server reads, and sixteen recipes whose calls a script checks.
</details>

<details>
<summary><strong>Gökay Aydoğan (<a href="https://github.com/gokayfem">@gokayfem</a> / <a href="https://github.com/gokayfem/imprint-glsl">imprint-glsl</a>, <a href="https://github.com/gokayfem/imprint-panels">imprint-panels</a>)</strong></summary>

Their printing code is bundled in `product-label-wrap`, with every change marked and listed in its [`NOTICE.md`](registry/skills/product-label-wrap/NOTICE.md); their clips, pictures and films are not copied.

- **`product-label-wrap`** (`scripts/imprint/`): imprint-glsl at `6e0b883`, treated as MIT by the maintainer's decision (the repository has no licence file; its `licenses/` holds two MIT notices, copied beside the code). Prints a label on a can or a box face in a clip.
- **`product-label-wrap`** (`scripts/panels/`): imprint-panels at `66e8d70`, MIT. Prints the controls and lettering of an appliance on a flat glass panel in a clip.
</details>

<details>
<summary><strong>Modal Labs (<a href="https://github.com/modal-labs">@modal-labs</a> / <a href="https://modal.com">modal.com</a>)</strong></summary>

- **`modal-serverless-python`**: Serverless Python execution, container image definition, and GPU acceleration patterns.
</details>

<details>
<summary><strong>Replicate (<a href="https://github.com/replicate">@replicate</a> / <a href="https://replicate.com">replicate.com</a>)</strong></summary>

- **`replicate-model-inference`**: Hosted machine learning model inference API, webhook callbacks, and prediction streaming.
</details>

<details>
<summary><strong>RunPod (<a href="https://github.com/runpod">@runpod</a> / <a href="https://runpod.io">runpod.io</a>)</strong></summary>

- **`runpod-gpu-orchestration`**: Serverless GPU handler architecture and containerized worker management.
</details>

<details>
<summary><strong>Ollama & vLLM Teams (<a href="https://ollama.com">ollama.com</a> / <a href="https://vllm.ai">vllm.ai</a>)</strong></summary>

- **`local-llm-inference`**: Self-hosted LLM execution, quantization formats, and high-throughput PagedAttention serving.
</details>

<details>
<summary><strong>LangChain & LlamaIndex (<a href="https://langchain.com">langchain.com</a> / <a href="https://llamaindex.ai">llamaindex.ai</a>)</strong></summary>

- **`rag-vector-pipeline`**: Retrieval-Augmented Generation architectures, hybrid retrieval, and re-ranking pipelines.
</details>

<details>
<summary><strong>Hugging Face (<a href="https://github.com/huggingface">@huggingface</a> / <a href="https://huggingface.co">huggingface.co</a>)</strong></summary>

- **`hf-model-evaluation`**: Model benchmarking, Evaluate metrics, and model scorecard methodologies.
- **`hf-model-training`**: TRL fine-tuning workflow (SFT/DPO/GRPO) and PEFT/LoRA, adapted from [huggingface/trl](https://github.com/huggingface/trl) (Apache-2.0).
- **`hf-managed-jobs`**: The `hf jobs` CLI for running training/inference/data workloads on managed cloud compute, adapted from [huggingface/skills](https://github.com/huggingface/skills) (Apache-2.0).
</details>

<details>
<summary><strong>Cloudflare (<a href="https://github.com/cloudflare">@cloudflare</a> / <a href="https://cloudflare.com">cloudflare.com</a>)</strong></summary>

- **`edge-security-audit`**: Coverage-led, hunt-then-verify security audit methodology for edge/Workers apps, adapted from [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) (MIT).
</details>

<details>
<summary><strong>Sentry (<a href="https://github.com/getsentry">@getsentry</a> / <a href="https://sentry.io">sentry.io</a>)</strong></summary>

- **`sentry-incident-triage`**: Alert setup, release/source-map hygiene, and issue triage using Sentry's CLI and Seer root-cause analysis, adapted from [getsentry/sentry-for-ai](https://github.com/getsentry/sentry-for-ai) (MIT).
</details>

<details>
<summary><strong>ClickHouse (<a href="https://github.com/ClickHouse">@ClickHouse</a> / <a href="https://clickhouse.com">clickhouse.com</a>)</strong></summary>

- **`clickhouse-architecture-advisor`**: MergeTree engine selection, `ORDER BY`/partition-key design, and compression codecs, adapted from [ClickHouse/agent-skills](https://github.com/ClickHouse/agent-skills) (Apache-2.0).
</details>

<details>
<summary><strong>Expo (<a href="https://github.com/expo">@expo</a> / <a href="https://expo.dev">expo.dev</a>)</strong></summary>

- **`expo-cicd-workflows`**: EAS Build/Submit CI pipelines, `eas.json` build profiles, and EAS Workflows YAML automation, adapted from [expo/skills](https://github.com/expo/skills) (MIT).
</details>

<details>
<summary><strong>HashiCorp (<a href="https://github.com/hashicorp">@hashicorp</a> / <a href="https://github.com/hashicorp/agent-skills">hashicorp/agent-skills</a>) — MPL-2.0</strong></summary>

These skill folders stay under MPL-2.0 and carry its text in `LICENSE`, with a `NOTICE.md` of what changed.

- **`terraform-test-patterns`**: Native `terraform test` suites, plan-mode unit tests, mock providers and CI wiring, adapted from HashiCorp's `terraform-test` skill.
- **`terraform-style-guide`**: HashiCorp's Terraform style conventions (layout, naming, variables, versions, secure defaults), adapted from HashiCorp's `terraform-style-guide` skill.
</details>

<details>
<summary><strong>Trail of Bits (<a href="https://github.com/trailofbits">@trailofbits</a> / <a href="https://github.com/trailofbits/skills">trailofbits/skills</a>) — CC-BY-SA-4.0</strong></summary>

These skill folders are adaptations released under CC-BY-SA-4.0 (ShareAlike), each with the licence in `LICENSE` and a `NOTICE.md` of what changed. They are separate works from the MIT-licensed rest of this repository.

- **`semgrep-scanning`**: Approval-gated Semgrep scans with third-party rulesets and merged SARIF, adapted from [`static-analysis/semgrep`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/semgrep).
- **`codeql-scanning`**: Quality-gated CodeQL databases, data extensions and explicit query suites, adapted from [`static-analysis/codeql`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/codeql).
- **`sarif-triage`**: SARIF severity resolution, deduplication and baseline diffs, adapted from [`static-analysis/sarif-parsing`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/sarif-parsing).
- **`supply-chain-risk-audit`**: Measured dependency risk reports for npm, PyPI and Go, adapted from [`supply-chain-risk-auditor`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/supply-chain-risk-auditor).
- **`variant-analysis`**: Finding every sibling of a confirmed bug, adapted from [`variant-analysis`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/variant-analysis).
- **`security-diff-review`**: Risk-first security review of a PR or diff, adapted from [`differential-review`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/differential-review).
- **`property-based-testing`**: Property-based tests across Hypothesis, fast-check, proptest and Echidna, adapted from [`property-based-testing`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/property-based-testing).
- **`mutation-testing`**: mewt/muton campaigns and surviving-mutant analysis, adapted from [`mutation-testing`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/mutation-testing).
</details>

<details>
<summary><strong>OpenAI, curated by Trail of Bits (<a href="https://github.com/trailofbits/skills-curated">trailofbits/skills-curated</a>) — Apache-2.0</strong></summary>

- **`threat-modeling`**: Repository-grounded threat models with ranked abuse paths, adapted from the `openai-security-threat-model` plugin (its own Apache-2.0 licence, not the repository's CC-BY-SA-4.0 root).
- **`security-best-practices`**: Framework-specific secure-coding guidance for Python, JS/TS and Go, adapted from the `openai-security-best-practices` plugin (Apache-2.0).
</details>

<details>
<summary><strong>Qdrant, Pinecone & Chroma (<a href="https://qdrant.tech">qdrant.tech</a> / <a href="https://pinecone.io">pinecone.io</a> / <a href="https://www.trychroma.com">trychroma.com</a>)</strong></summary>

- **`vector-database-design`**: Production vector indexing, HNSW graph tuning, and payload filtering.
</details>

<details>
<summary><strong>Vercel Engineering (<a href="https://github.com/vercel">@vercel</a> / <a href="https://vercel.com">vercel.com</a>)</strong></summary>

- **`vercel-deploy-best-practices`**: Edge Middleware routing, Server Actions, and Preview environments.
- **`react-best-practices`**: Next.js App Router, Server Components & Core Web Vitals optimization.
</details>

<details>
<summary><strong>Lovable, v0 (Vercel) & Bolt (StackBlitz) (<a href="https://lovable.dev">lovable.dev</a> / <a href="https://v0.dev">v0.dev</a> / <a href="https://bolt.new">bolt.new</a>)</strong></summary>

- **`ai-prototype-refactoring`**: Ingestion and modularization methodologies for rapid AI-generated frontend prototypes.
</details>

<details>
<summary><strong>Supabase (<a href="https://github.com/supabase">@supabase</a> / <a href="https://supabase.com">supabase.com</a>)</strong></summary>

- **`supabase-backend-architecture`**: PostgreSQL database design, Row Level Security (RLS), Edge Functions, and Realtime sync.
- **`postgres-best-practices`**: Postgres indexing, query-plan diagnosis, RLS policy design, and connection pooling, adapted from [supabase/agent-skills](https://github.com/supabase/agent-skills) (MIT).
</details>

<details>
<summary><strong>ChiselStrike & Turso Community (<a href="https://github.com/tursodatabase">@tursodatabase</a> / <a href="https://turso.tech">turso.tech</a>)</strong></summary>

- **`turso-distributed-sqlite`**: LibSQL distributed SQLite, embedded replicas with auto-sync, and database branching.
</details>

<details>
<summary><strong>Microsoft Azure Community (<a href="https://learn.microsoft.com/azure/bicep">learn.microsoft.com/azure/bicep</a>)</strong></summary>

- **`azure-infrastructure-bicep`**: Enterprise Bicep Infrastructure-as-Code, Azure Container Apps (ACA), and Azure OpenAI private networking.
</details>

<details>
<summary><strong>Currents & Microsoft Playwright Community (<a href="https://github.com/currents-dev/playwright-best-practices-skill">currents-dev/playwright-best-practices-skill</a>)</strong></summary>

- **`playwright-best-practices`**: Resilient Page Object Models and deterministic auto-waiting browser tests.
</details>

<details>
<summary><strong>wshobson (<a href="https://github.com/wshobson/agents">wshobson/agents</a>)</strong></summary>

- **`mobile-ios-design`** & **`mobile-android-design`**: SwiftUI & Jetpack Compose design system patterns.
</details>

<details>
<summary><strong>Salesforce (<a href="https://github.com/forcedotcom/sf-skills">forcedotcom/sf-skills</a>)</strong></summary>

- **`mobile-platform-offline-validate`**: Offline-first local database caching and conflict resolution.
</details>

<details>
<summary><strong>tovimx (<a href="https://github.com/tovimx/maestro-mobile-testing-skill">tovimx/maestro-mobile-testing-skill</a>)</strong></summary>

- **`maestro-mobile-testing`**: Declarative cross-platform mobile UI test automation.
</details>

<details>
<summary><strong>Anthropic & Community (<a href="https://github.com/anthropics/skills">anthropics/skills</a>)</strong></summary>

- **`frontend-design`**: Distinctive, intentional visual design guidance for distinctive typography, color, and anti-cliché aesthetics.
</details>

<details>
<summary><strong>Google Stitch Labs (<a href="https://labs.google/stitch">labs.google/stitch</a>)</strong></summary>

- **`stitch-design-taste`**: Semantic design system generator for Google Stitch screens, anti-generic design tokens, and motion parameters.
</details>

<details>
<summary><strong>Google DeepMind Antigravity (<a href="https://antigravity.google">antigravity.google</a>)</strong></summary>

- **`generative-ui`**: Inline rich interactive HTML/Tailwind widget and artifact rendering standards.
</details>

<details>
<summary><strong>Google Chrome DevTools Team (<a href="https://github.com/GoogleChrome/devtools-mcp">GoogleChrome/devtools-mcp</a>)</strong></summary>

- **`modern-web-guidance`**: Modern web platform APIs, CSS `:has()`, View Transitions, and Core Web Vitals best practices.
- **`a11y-debugging`**: Chrome DevTools accessibility auditing, ARIA verification, and WCAG AA guidelines.
- **`debug-optimize-lcp`**: Largest Contentful Paint (LCP) performance trace inspection and subpart latency optimization.
</details>

<details>
<summary><strong>nextlevelbuilder (<a href="https://github.com/nextlevelbuilder">@nextlevelbuilder</a> / <a href="https://github.com/nextlevelbuilder/ui-ux-pro-max-skill">ui-ux-pro-max-skill</a>)</strong></summary>

- **`banner-design`**: Multi-format creative banner system — platform size specs, 22 art-direction styles, and safe-zone/export rules for social, ad, hero, and print banners.
- **`brand-identity`** (renamed from upstream `brand`): Brand voice, visual identity, messaging framework, asset consistency, and a confirmation-gated brand-guidelines-to-design-tokens sync.
</details>

<details>
<summary><strong>mrstev3n (<a href="https://github.com/mrstev3n">@mrstev3n</a> / <a href="https://github.com/mrstev3n/balise-skills">balise-skills</a>)</strong></summary>

- **`ux-writing`** (renamed from upstream `balise-ux-writing`): Review, rewrite, generate, harmonize, and implement modes for user-centered interface copy, with severity-triaged findings and high-stakes-content safeguards.
</details>

## Licences

MIT © [NeoAnthropocene & Agents Universe Contributors](LICENSE)

Some third-party skill folders under `registry/skills/` carry their own licence (MPL-2.0 or CC-BY-SA-4.0) in a `LICENSE` file next to a `NOTICE.md` describing the changes; those folders stay under that licence, and everything else in this repository is MIT. The licence tiers are in [`docs/skill-intake.md`](docs/skill-intake.md).
