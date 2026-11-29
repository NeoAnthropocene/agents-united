# Tested pins

Generated from `registry/tested-pins.json` by `node scripts/tested-pins.mjs`. Do not edit by hand.

## npm

| Id | Name | Pinned value | Status | Licence | Published | Checked on | Next review | Used by |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ai-figma-mcp | ai-figma-mcp | 1.0.8 | current | MIT | 2025-06-01 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| chrome-devtools-mcp | chrome-devtools-mcp | 1.10.1 | current | Apache-2.0 | 2026-09-23 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| context7-mcp | @upstash/context7-mcp | 4.1.1 | current | MIT | 2026-09-14 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| executeautomation-playwright-mcp-server | @executeautomation/playwright-mcp-server | 1.0.12 | current | MIT | 2025-12-12 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| firecrawl-mcp | firecrawl-mcp | 3.27.3 | current | MIT | 2026-10-02 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| gltf-validator | gltf-validator | 2.0.0-dev.3.10 | current | Apache-2.0 | 2024-10-22 | 2026-11-29 | 2026-12-06 | registry/skills/threejs-scene-production/scripts/shared-3d-runtime.mjs<br>registry/skills/3d-asset-review/scripts/inspect-glb.mjs<br>registry/skills/3d-design-direction/assets/3d.example.json |
| mcp-image | mcp-image | 0.18.0 | current | MIT | 2026-10-08 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md<br>registry/skills/mcp-setup/assets/claude-desktop-image-gen.mcp.template.json<br>registry/skills/image-generation/references/parameters.md<br>registry/skills/image-generation/references/providers.md |
| playwright-1-57 | playwright | 1.57.0 | current | Apache-2.0 | 2025-11-25 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| playwright-1-62 | playwright | 1.62.1 | current | Apache-2.0 | 2026-07-30 | 2026-11-29 | 2026-12-06 | registry/skills/native-motion-production/scripts/render-native.mjs<br>registry/skills/native-motion-production/references/runtime.md<br>registry/skills/threejs-scene-production/scripts/shared-3d-runtime.mjs<br>registry/skills/3d-design-direction/assets/3d.example.json |
| playwright-mcp | @playwright/mcp | 0.0.83 | current | Apache-2.0 | 2026-09-28 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |
| react-19-0-0 | react, react-dom | 19.0.0 | current | MIT | 2024-12-05 | 2026-11-29 | 2026-12-06 | registry/skills/remotion-production/scripts/project.mjs<br>registry/skills/remotion-production/references/preflight.md<br>registry/skills/remotion-production/references/runtime.md |
| remotion-4-0-539 | remotion, @remotion/bundler, @remotion/renderer, @remotion/cli | 4.0.539 | current | LicenseRef-Remotion (Remotion licence (LICENSE.md at the tag); company use may need a paid licence) | 2026-10-26 | 2026-11-29 | 2026-12-06 | registry/skills/remotion-production/scripts/project.mjs<br>registry/skills/remotion-production/references/preflight.md<br>registry/skills/remotion-production/references/runtime.md |
| remotion-4-0-540 | remotion, @remotion/bundler, @remotion/renderer, @remotion/cli | 4.0.540 | current | LicenseRef-Remotion (Remotion licence (LICENSE.md at the tag); company use may need a paid licence) | 2026-11-02 | 2026-11-29 | 2026-12-06 | registry/skills/remotion-production/scripts/project.mjs<br>registry/skills/remotion-production/assets/license-review.example.json<br>registry/skills/remotion-production/references/runtime.md<br>registry/skills/remotion-production/references/preflight.md |
| remotion-4-0-541 | remotion, @remotion/bundler, @remotion/renderer, @remotion/cli | 4.0.541 | current | LicenseRef-Remotion (Remotion licence (LICENSE.md at the tag); company use may need a paid licence) | 2026-11-05 | 2026-11-29 | 2026-12-06 | registry/skills/remotion-production/scripts/project.mjs<br>registry/skills/remotion-production/references/runtime.md<br>registry/skills/remotion-production/references/preflight.md |
| three-0-180-0 | three | 0.180.0 | current | MIT | 2025-09-03 | 2026-11-29 | 2026-12-06 | registry/skills/threejs-scene-production/scripts/shared-3d-runtime.mjs<br>registry/skills/threejs-scene-production/references/contract.md<br>registry/skills/3d-design-direction/assets/3d.example.json |

## pypi

| Id | Name | Pinned value | Status | Licence | Published | Checked on | Next review | Used by |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| markitdown-mcp | markitdown-mcp | 0.0.1a7 | current | MIT | 2026-09-14 | 2026-11-29 | 2026-12-06 | registry/skills/mcp-setup/references/claude-code.md |

## Exemptions

| Path | Text | Reason |
| --- | --- | --- |
| registry/skills/modal-serverless-python/SKILL.md | .pip_install("vllm==0.6.3", "torch==2.4.0", "transformers") | Illustrative code for the user's own Modal image; not a download this repository tested or recommends. |
| registry/skills/supply-chain-risk-audit/scripts/collect.py | django==v3.2.0 | A comment about how version strings are parsed; not a pin. |
| registry/skills/native-motion-production/references/runtime.md | Its isolated tools were &#96;@ffmpeg-installer/win32-x64@4.1.0&#96; and &#96;@ffprobe-installer/win32-x64@5.1.0&#96; | Recorded proof dependencies of one Windows fixture, which the Skill says are not platform recommendations. |
