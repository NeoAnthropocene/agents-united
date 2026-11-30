# stable-diffusion.cpp server recipes at the pinned tag

Unchanged copies of eleven recipe files from `examples/server/recipes/` of leejet/stable-diffusion.cpp at tag `master-1117-0d71f96`, commit `0d71f963af9c94941f4a67e8ea145935651dd756`:
`https://github.com/leejet/stable-diffusion.cpp/tree/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes`

Licence: MIT (the runtime's licence; see `registry/skills/creative-tech-triage/references/runtimes/stable-diffusion-cpp.md`). Read 2026-11-30.

They are test fixtures for `generative-media-prompting/scripts/check-params.mjs` (Plan 053 PRM-1): the checker's block rules must never fire on the runtime's own defaults, and must fire when the frame count or size breaks the recipe's constraints. When the runtime pin moves, these files are fetched again at the new commit (D51).
