# Media provider and authentication cards

Official documentation retrieved **2026-10-24**; authored 2026-10-25. These are service capabilities and setup leads, not proof of account entitlement, prices, tool availability or generation. Live connections and outputs are **unverified**. Recheck the selected service's current model, terms, credit balance and costs before a paid job. Provider, underlying model, transport and billing account are separate fields. A model named ElevenLabs behind Kie is billed through Kie, not an ElevenLabs connection. No promotional credit/free-tier promise is part of this workflow.

## Higgsfield — hosted MCP

- Official endpoint: `https://mcp.higgsfield.ai/mcp`; stable manual server name `higgsfield`.
- Observed 2026-11-24: the bare host answers 404 (`https://mcp.higgsfield.ai`), while `/mcp` answers 401 without a sign-in, the vendor's protected-resource metadata names `https://mcp.higgsfield.ai/mcp` as its resource, and Antigravity CLI `agy` 1.5.16 connected to `/mcp` and not to the bare host. The vendor article below gives the bare host.
- Auth/setup: custom remote connector, human sign-in and access approval. The official article demonstrates Claude's connector flow; the exact Claude Code authorization handshake is **unverified** here. Never invent an API-key header for this endpoint.
- Capability: the service describes image/video generation and editing, references/characters and audio operations. Choose the exact model and inspect the connected tool schema before submitting; marketing coverage does not prove every tool is exposed to a restricted agent.
- Account/billing: Higgsfield account/workspace and its current credits/terms; other vendors' model subscriptions do not establish this entitlement. Reconcile job identity and download actual media from the workspace before handoff.
- Source: [official Higgsfield MCP article](https://higgsfield.ai/blog/Generate-AI-Videos-From-Claude-with-Higgsfield-MCP). Text/video claims are documentation only; no account connected or output played.

## Kling — hosted MCP

- Official endpoint: `https://kling.ai/mcp`; stable manual server name `klingai` (as the vendor's guide).
- Auth/setup: add remote HTTP server/connector, then human Connect/sign-in with the Kling account. The guide describes browser authorization; exact host-specific OAuth handling remains **unverified** here.
- Capability: official guide lists video/image generation, task queries/downloads and membership/credit queries. Use actual discovered tools and model/schema, then follow the returned task through completion. A successful submission or credit query is not a video.
- Account/billing: the retrieved guide limits MCP to **Personal paid credits**; Team workspace benefits, bonus credits and off-peak credits are unavailable on this route. Recheck that dated constraint and rights before uploading references. CLI login is a separate route and is not installed or run here.
- Sources: [official MCP landing page](https://kling.ai/app/mcp), [official MCP guide](https://kling.ai/app/mcp/guide).

## ElevenLabs — hosted OAuth MCP

- Official endpoint: `https://api.elevenlabs.io/v1/mcp`; stable manual server name `elevenlabs`.
- Auth/setup: remote HTTP plus human OAuth workspace sign-in through `/mcp` or the host's connector UI. This is the new hosted service, separate from the older local ElevenLabs API-key server; do not mix their configuration or tool names.
- Capability: documented speech, transcription, dubbing, music, sound effects, images and video, with results in ElevenCreative. Check the specific model, workspace tools and allowed use rather than inferring access from the endpoint.
- Account/billing: selected ElevenLabs/ElevenCreative workspace and current plan/credits. Kie usage of an ElevenLabs model is a different provider route. Save original local audio/video plus rights/take records, then listen/inspect before finishing.
- Sources: [official MCP setup](https://elevenlabs.io/mcp), [official generation announcement](https://elevenlabs.io/blog/introducing-voice-music-image-and-video-generation-in-the-elevenlabs-mcp). OAuth and tool execution remain **unverified** here.

## Fish Audio — hosted OAuth MCP; separate direct API

- Official MCP endpoint: `https://api.fish.audio/mcp`; stable manual server name `fish-audio`; streamable HTTP.
- Auth/setup: human OAuth sign-in selects the Fish team. Documented MCP abilities include narration, voice casting, transcription and image generation; discover the actual schema and choose approved voice permissions first.
- **MCP billing follows the web app, not the developer API.** A developer API key does not authorize the hosted MCP route. Source: [official MCP overview](https://docs.fish.audio/overview/mcp).
- Direct API is separately documented: `POST https://api.fish.audio/v1/tts`, bearer API token, explicit `model` header and JSON/MessagePack body; supported returned audio formats vary. A selected-project `FISH_API_KEY` placeholder can be prepared privately, but **this helper has no Fish create/status adapter**. Use authenticated MCP or a separately reviewed implementation of the official direct API; do not pass Fish to `runJob`.
- Source: [official direct TTS API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech). Developer quota, selected model/voice, billing, installation and actual inference are **unverified**. An unknown model can fall back server-side per the API docs: verify the accepted model, never rely on a typo.

## Kie — direct API, not a verified official generation MCP

- Endpoint/auth: `https://api.kie.ai`, bearer `KIE_API_KEY`, privately entered into the explicitly selected project's `.env`. The bundled helper implements `POST /api/v1/jobs/createTask` and `GET /api/v1/jobs/recordInfo?taskId=...`.
- Capability: model-specific `model` + `input`; this slice's audio example uses `elevenlabs/text-to-speech-multilingual-v2`. Kie also documents generation models for other modalities; select the exact model contract and returned format before a video job. No community Kie MCP is labelled official or installed.
- Account/billing: Kie's API credit balance and logs. Check both HTTP status and JSON `code`; HTTP 200 alone can contain a failure. Completion is `state: success` plus usable `resultJson.resultUrls`, followed by a validated local download. Queued/running, failure, timeout and no-output are distinct outcomes.
- Sources: [official API getting started](https://docs.kie.ai/), [official task status](https://docs.kie.ai/market/common/get-task-detail), [official multilingual TTS model](https://docs.kie.ai/market/elevenlabs/text-to-speech-multilingual-v2). [Runnable audio example](../../audio-generation/examples/kie-api-narration.md). Live model/voice entitlement, cost, output encoding and listening quality are **unverified**.

## BytePlus ModelArk — regional direct video API

- Exact documented data plane: `https://ark.ap-southeast.bytepluses.com/api/v3`; bearer `ARK_API_KEY`. Do not substitute a similar region/domain or send this key to a model aggregator.
- Helper contract: `POST /contents/generations/tasks` with selected `model` + `content`; `GET /contents/generations/tasks/{id}`; `succeeded` requires `content.video_url`. Other documented states include queued/running/failed/cancelled/expired. The helper resumes one observation per call and saves local media, not only a URL.
- Account/billing: BytePlus ModelArk account, enabled regional model/endpoint, its quota and current billing. ByteDance/Seedance model branding alone does not identify the provider or account. This research verified no suitable official generation MCP for this path; a whole Volcengine marketplace is not an official generation server.
- Sources: [official create task](https://docs.byteplus.com/docs/modelark/create-video-generation-task-api), [official get task](https://docs.byteplus.com/en/docs/modelark/get-video-generation-task-api), [official base URL/auth](https://docs.byteplus.com/en/docs/modelark/base-url-and-authentication). [Offline-shaped video job](../examples/byteplus-video-job.json) uses the model ID in the retrieved create example; account entitlement, parameter acceptance and actual output remain **unverified**.

## Comfy Cloud — hosted MCP

- Hosted MCP address: `https://cloud.comfy.org/mcp`. Use the server name `comfy-cloud` for triage.
- Auth/setup: the routes for each Host, the sign-in and the asking rules are in [comfy-cloud.md](comfy-cloud.md).
- Capability: run image and video workflows. Check which workflows the connected tools offer before submitting a job.
- Account/billing: new users who sign up with Google or GitHub get 5 free Standard runs, then need a paid plan (read 2026-12-01; the MCP page read 2026-12-29 names Google only). Running a workflow spends credits on active GPU time and Partner Nodes. The docs list `get_billing_status` (credit balance, tier and billing link), but it is off by default and hidden until billing reconciliation ships, so most connections will not expose it. For spend, the docs point to `get_usage_report` or `get_billing_activity`; read a balance through `get_billing_status` only when the connected server exposes it.
- Sources: [Comfy MCP documentation](https://docs.comfy.org/agent-tools/mcp), [Comfy Cloud pricing](https://comfy.org/pricing/).

## Dated costs (read 2026-12-01)

Use the price for the selected route and billing account. When figures are older than 90 days, show their read date and say “check the provider's page”.

### ElevenLabs

| Plan or use | Price and unit | Source |
|---|---|---|
| Free plan | USD 0/month for 10,000 credits/month. No commercial licence. | <https://elevenlabs.io/pricing> |
| Starter plan | USD 6/month for 30,000 credits/month. Includes a commercial licence. | <https://elevenlabs.io/pricing> |
| Creator plan | USD 22/month for 121,000 credits/month. | <https://elevenlabs.io/pricing> |
| Pro plan | USD 99/month for 600,000 credits/month. | <https://elevenlabs.io/pricing> |
| Scale plan | USD 299/month for 1.8 million credits/month. | <https://elevenlabs.io/pricing> |
| Business plan | USD 990/month for 6 million credits/month. | <https://elevenlabs.io/pricing> |
| Text to Speech API, Eleven v4, v3 and Multilingual v2 | USD 0.08 per 1,000 characters. | <https://elevenlabs.io/pricing/api> |
| Text to Speech API, Eleven v4 Turbo, v3 Conversational, Flash and Turbo | USD 0.04 per 1,000 characters. | <https://elevenlabs.io/pricing/api> |
| Eleven Music API | USD 0.15/minute plus USD 1.50 per finetune. | <https://elevenlabs.io/pricing/api> |
| Sound Effects, Voice Changer and Voice Isolator APIs | USD 0.12/minute each. | <https://elevenlabs.io/pricing/api> |

### Fish Audio

| Plan or use | Price and unit | Source |
|---|---|---|
| Free Tier | USD 0/month for 8,000 credits/month. | <https://fish.audio/plan/> |
| Plus | USD 15/month for 250,000 credits/month; first-year 50% off offer shown on 2026-12-01: USD 5.50/month billed at USD 66 annually. Commercial use allowed. | <https://fish.audio/plan/> |
| Pro | USD 100/month for 2,000,000 credits/month; first-year 50% off offer shown on 2026-12-01: USD 37.50/month billed at USD 450 annually. | <https://fish.audio/plan/> |
| drama-3 API | List price USD 50 per million UTF-8 bytes. The USD 10 launch price ended 2026-12-01 at 08:00 UTC. | <https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits> |
| s2.1-pro API | USD 15 per million UTF-8 bytes. | <https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits> |
| s2.1-pro-free API | USD 0 per million UTF-8 bytes. | <https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits> |
| s2-pro API | USD 15 per million UTF-8 bytes. | <https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits> |
| s1 API | USD 15 per million UTF-8 bytes. Deprecated, retiring 2026-12-31. | <https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits> |

### Kie

| Plan or use | Price and unit | Source |
|---|---|---|
| Pay as you go | About USD 0.005 per credit. No subscription. Credits never expire. | <https://kie.ai/pricing> |
| Top-up | USD 1,250 adds 10% in credits. | <https://kie.ai/pricing> |
| Suno Generate Music | 12 credits per request, about USD 0.06. | <https://kie.ai/suno-api> |

### Higgsfield

| Plan or use | Price and unit | Source |
|---|---|---|
| Starter | USD 19/month for 270 credits/month. Commercial use allowed. | <https://higgsfield.ai/blog/higgsfield-pricing-explained> |
| Plus | USD 59/month for 1,200 credits/month. | <https://higgsfield.ai/blog/higgsfield-pricing-explained> |
| Ultra | From USD 129/month. The listed monthly pools are 3,000, 6,000 and 9,000 credits. | <https://higgsfield.ai/blog/higgsfield-pricing-explained> |

### Kling API

| Plan or use | Price and unit | Source |
|---|---|---|
| Kling 3.0, 720p without native audio | 0.6 Units/second (USD 0.084/second). | <https://kling.ai/document-api/pricing/base/video.md> |
| Kling 3.0, 1080p without native audio | 0.8 Units/second (USD 0.112/second). | <https://kling.ai/document-api/pricing/base/video.md> |
| Kling 3.0, 720p with native audio | 0.9 Units/second (USD 0.126/second). | <https://kling.ai/document-api/pricing/base/video.md> |
| Kling 3.0, 1080p with native audio | 1.2 Units/second (USD 0.168/second). | <https://kling.ai/document-api/pricing/base/video.md> |
| Kling 3.0 Turbo, 720p with native audio | 0.8 Units/second (USD 0.112/second). | <https://kling.ai/document-api/pricing/base/video.md> |
| Kling 3.0 Turbo, 1080p with native audio | 1.0 Unit/second (USD 0.14/second). | <https://kling.ai/document-api/pricing/base/video.md> |

### Comfy Cloud

| Plan or use | Price and unit | Source |
|---|---|---|
| Free | USD 0 for 5 Standard runs for new users signing up with Google or GitHub. A paid plan is needed afterwards. | <https://comfy.org/pricing/> |
| Standard | USD 20/month or USD 192/year (USD 16/month), with 50,400 credits/year on the annual plan. | <https://comfy.org/pricing/> |
| Creator | USD 35/month or USD 336/year (USD 28/month), with 88,800 credits/year on the annual plan. | <https://comfy.org/pricing/> |
| Pro | USD 100/month or USD 960/year (USD 80/month), with 253,200 credits/year on the annual plan. Up to 1 hour per run. | <https://comfy.org/pricing/> |
| Team | USD 700/month. Included credits were not read. | <https://comfy.org/pricing/> |

Comfy Cloud refills monthly plans each month and grants annual credits up front. Active GPU time and Partner Nodes spend credits while the job runs.

Image services have their own [dated price table](../../image-generation/references/providers.md), read 2026-11-29 for Gemini and OpenAI and 2026-10-09 for Seedream.

### Not read

- Kling consumer plans and credit packs.
- Higgsfield credits per video. The charge depends on the selected model.
- Fish Audio and Kie balance endpoints.
- Whether a particular connected Comfy Cloud server exposes the documented `get_billing_status` tool.

## Shared exit and fallback

Registration, authentication, tool discovery, execution and local review are five separate results. If a selected service/tool/model is unavailable, the lead offers supplied/recorded audio, deterministic simple synthesis, Native, HyperFrames, Remotion or licensed stock via `commercial-stock-sourcer` as appropriate. Obtain a route decision before changing providers, uploading or installing. No silent fallback, automatic batching or blind retry after a possibly charged request.
