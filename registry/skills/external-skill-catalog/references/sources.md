# Pinned sources

Cite the upstream repository and full commit. Keep the licence file and any applicable notices with the fetched files.

| Source | Repository | Commit | Commit date | Read on | Licence | Licence file | Citation and notices |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `trailofbits-skills` | `trailofbits/skills` | `149d7b21f4067765b82e67029730b42d228ef4b4` | 2026-11-12 | 2026-11-29 | CC-BY-SA-4.0 | `LICENSE` | Credit Trail of Bits and keep the attribution and CC-BY-SA-4.0 notice with the files. Mark changes and share adaptations under the same licence. |
| `stripe-ai` | `stripe/ai` | `d4b19a989bf12bdbd4d42de1f9bfd3aec56fd9da` | 2026-11-25 | 2026-11-29 | MIT | `LICENSE` | Keep the copyright and licence notices with the files. |
| `mattpocock-skills` | `mattpocock/skills` | `255351f0a1d3a3a1b6fcf87200c1110f5e8c5777` | 2026-11-29 | 2026-11-29 | MIT | `LICENSE` | Keep the copyright and licence notices with the files. |
| `anthropics-skills` | `anthropics/skills` | `e4bb5d960d87126ff3b3a8af1a104b7db67560ba` | 2026-11-16 | 2026-11-29 | per-skill (no top-level LICENSE) | None at root | `skills/mcp-builder/LICENSE.txt` is Apache-2.0. Keep the licence and applicable notices with mcp-builder. |
| `awslabs-agent-plugins` | `awslabs/agent-plugins` | `75bc18083908882369791b98b2ae9a855cc5e4b0` | 2026-11-26 | 2026-11-29 | Apache-2.0 | `LICENSE` | Keep the copyright and licence notices with the files. |
| `cloudflare-skills` | `cloudflare/skills` | `ff191de7d903788eceaf516a514ae7d3b56b924a` | 2026-11-24 | 2026-11-29 | Apache-2.0 | `LICENSE` | Keep the copyright and licence notices with the files. |
| `hashicorp-agent-skills` | `hashicorp/agent-skills` | `5e30fa5c867ba6777c37e4206babfd08049c396f` | 2026-11-04 | 2026-11-29 | MPL-2.0 | `LICENSE` | Keep the licence and copyright notices. Covered files stay under MPL-2.0. |
| `huggingface-skills` | `huggingface/skills` | `aafb3adfb80951cc90836cc6fd17bb345aa49eef` | 2026-11-26 | 2026-11-29 | Apache-2.0 | `LICENSE` | Keep the copyright and licence notices with the files. The repository’s Apache-2.0 licence applies to hf-mem, whose frontmatter says MIT. |
| `expo-skills` | `expo/skills` | `8f2b6c0c65533e695243aa401eaa1cb6f1fe86c2` | 2026-11-27 | 2026-11-29 | MIT | `LICENSE` | Keep the copyright and licence notices with the files. |
| `vercel-agent-skills` | `vercel-labs/agent-skills` | `5a37a6329fbad3666c3207392a6a7c0110e92efb` | 2026-11-20 | 2026-11-29 | MIT (claimed in frontmatter; no LICENSE file in repo) | None at root | Credit Vercel Labs and keep the frontmatter. MIT claimed in frontmatter; no LICENSE file in repo. |
| `grafana-skills` | `grafana/skills` | `8fb72a527961f05e708f53d2a0500709e12d7970` | 2026-10-27 | 2026-11-29 | Apache-2.0 | `LICENSE` | Keep the copyright and licence notices with the files. |
| `marketingskills` | `coreyhaines31/marketingskills` | `2bf95edb4ebd37198ab7fd18b99ba95c2145ec64` | 2026-11-26 | 2026-11-29 | MIT | `LICENSE` | Keep the copyright and licence notices with the files. |
| `anthropic-knowledge-work` | `anthropics/knowledge-work-plugins` | `5e504ae11498f2b8daa30d86b7dab97b2ecd8092` | 2026-11-23 | 2026-11-29 | Apache-2.0 | `LICENSE` | Keep the copyright and licence notices with the files. |
| `vercel-ui` | `vercel-labs/ui` | `308522b1be92bde6d0137a5058ccd264a88e5f57` | 2026-11-29 | 2026-11-29 | Apache-2.0 | `LICENSE` | Copyright 2026 Vercel, Inc. Keep the licence and notices with the files. The package's own Skill is read from `node_modules` or fetched at this commit, never copied. The entry is hidden until UI-2 (D35). |
| `mengto-skills` | `MengTo/Skills` | `93b6c196a1c0511128a82be7d23ed25f0e7a1d6b` | 2026-11-29 | 2026-11-29 | MIT | `LICENSE` | Credit Meng To and keep the copyright and licence notices with the files. The fourteen illustration Skills only; the upstream files are fetched at this commit and never edited. |
| `bfl-skills` | `black-forest-labs/skills` | `8907d515b0ac270a988ec7a239add81ee13d6cba` | 2026-08-26 | 2026-11-29 | MIT | `LICENSE` | Copyright (c) 2026 Black Forest Labs Inc. Keep the licence and notices with the files. Both entries describe the paid BFL API and stay hidden (D9, D46). |

## Build check, 2026-11-29

The team lead verified the pins with the GitHub API at 20:16 UTC on 2026-11-29. All 13 pinned commits existed, and each default branch HEAD equalled its pin, unchanged since the research read earlier that day. All 29 entry paths existed at their pins, including every item in each `fetch` and `scripts.readBeforeRun` list. This was a build-time check. CI uses only local catalog files.

The team lead re-read `vercel-ui` at about 22:50 UTC on 2026-11-29. The release tag of `0.1.0-beta.20` points at the pinned commit, which is not the default-branch HEAD: `main` is 12 commits ahead, none touching `packages/core/skills/`. The entry path and its `SKILL.md` and `references/` exist at the pin, and the repository `LICENSE` is Apache-2.0 (11,343 bytes).

The team lead read `MengTo/Skills` and `black-forest-labs/skills` with the GitHub API between 23:30 and 23:59 UTC on 2026-11-29. Each pinned commit was the default-branch HEAD (`main` and `master`), both repositories carry an MIT `LICENSE`, the 16 image entry paths and their listed files exist at the pins, and he read all 46 MengTo scripts: the kits and `lint.mjs` import only `node:fs`, `node:path`, `node:url` and sibling kits, and `render.mjs` needs Playwright and calls only `npm root -g`.
