# ADR 0089: Reopen the deferred 3D routes one by one

- **Status**: Accepted, 2026-11-29, the maintainer's decision D34 in Plan 053; implementation pending in steps 3D-1 to 3D-4.
- **Amends**:
  - [ADR 0062](0062-agency-3d-designer.md): the deferred routes reopen, one by one.
  - [Plan 045](../../plans/045-agency-3d-designer.md) Phase F: its "never reopen all deferred integrations as one prerequisite" rule stands, and now has an order.
- **Builds on**:
  - [Plan 053](../../plans/053-creative-triage-catalog-pins-and-gap-skills.md): decisions D19 to D30, decision D34, steps 3D-0 to 3D-4, and the "Route by route" and "Pilot" release gates. This ADR is step 3D-0.
  - [ADR 0073](0073-system-specs-sheet.md): the System Specs sheet, which the reopened route A reads for the machine's real capacity.

## Context

ADR 0062 and Plan 045 shipped an optional `agency-3d-production` Bundle whose 3D designer codes Three.js only: supplied or locally procedural glTF GLB, one project-local Three.js viewer, a PNG proof. Blender, AR, provider adapters and paid generation remained deferred, and Plan 045's Phase F ruled that the deferred integrations are never reopened all at once; each needs its own evidence and its own pull request.

Plan 053 makes the reopening planned work, and its step 3D-0 is this ADR. The maintainer's answer D34, settled on 2026-11-29, decides which routes reopen and in which order. The research reports under `docs/research/2026-11-skill-gap/` are the background; where a report and Plan 053 differ, Plan 053 wins.

The route letters are the four options of D19, in the user's words: route A, open models on this computer; route B, connected services; route C, external Skills and tools (for 3D: `img2threejs`, and Blockout); route D, native coding (Three.js). Only route D is open to the 3D designer today.

## Decision

1. **Which routes reopen, and in which order.** Route C reopens: `img2threejs`. Route A reopens: `trellis.cpp` is the native route A, and TripoSR, SF3D and TripoSG are the Python tier. Python runs through `uv` only (D25). Route B reopens later, with one service first. Blender stays deferred for the 3D designer. The build order is fixed: 3D-1 (route C and the Bundle wiring, where `agency-3d-production` gains `system-specs`, `creative-tech-triage` and `external-skill-catalog`), then 3D-2 (trellis.cpp), then 3D-3 (the Python tier). Step 3D-4, the Blender Lab MCP card, depends on none of them.

2. **Coding comes first.** Route C (`img2threejs`) when there is a reference image. Route D for a text brief, as today. Route A only for a realistic or organic shape from a photo, for photo-matched textures, for batches, or after the user has rejected a coded draft.

3. **Poly Haven is an asset source, not an integration.** A small helper script, `scripts/fetch-polyhaven.mjs` in the `threejs-scene-production` Skill, planned in 3D-1, fetches assets into the project. No MCP, no key. A named User-Agent, and a "from Poly Haven" label on every asset.

4. **Blockout is a route C tool for camera work.** It is offered when the brief has camera moves or a video hand-off. It is a pinned checkout, with no plugin and no hooks.

5. **The Blender Lab MCP is separate from the 3D designer.** The official Blender Lab MCP becomes an opt-in card in `mcp-setup`. It must not change the 3D designer's contract. There is no card for the community Blender server.

6. **One reopened route per pull request.** Each step lands as its own pull request, and Plan 045's required test matrix must still pass on each one. This is Plan 053's "Route by route" gate.

7. **What stays deferred.** Route B services, Blender for the 3D designer, the 94 Blender Skills, Hunyuan3D, and rigging. AR stays as ADR 0062 left it: deferred.

8. **The gates for every reopened route**, by reference to Plan 053, whose decisions and "Release gates" table hold the exact values. For every route:
   - nothing is installed or downloaded before the user picks an option; a machine-wide item gets its own follow-up question (D20);
   - anything users are told to download or install gets its row in `registry/tested-pins.json` in the same pull request (the Pin rule, from PIN-1 on);
   - every route is labelled unverified for a machine class until a maintainer pilot passes on that class (O9, the Pilot gate).

   For a route that downloads models (route A, and route B when it opens):
   - models live inside the project folder (D21);
   - files come only from the sources D23 allows, each pinned as D23 requires, with a mirror checked live as ungated before each download;
   - no pickle files, with the one exception D26 names, TripoSR's `model.ckpt`, under D26's conditions;
   - the 3D smoke test of D29 (one lowest-resolution run with a 10-minute cap);
   - a very large download needs its own go-ahead before it starts (O2 sets the threshold).

## Consequences

- For ADR 0062: route C and route A of its deferral reopen. Route B, Blender for the 3D designer and AR stay deferred, as do the 94 Blender Skills, Hunyuan3D and rigging. Its first implementation contract is unchanged; a generated mesh enters through the same intake and the same review as a coded or a supplied one.
- For Plan 045: Phase F's rule stands, and now has an order: 3D-1, then 3D-2, then 3D-3, with 3D-4 free-standing, one route per pull request.
- This ADR adds no Skill, wires no Bundle, adds no test and changes no pin. It names the projects; each build step re-reads its pins upstream, routes C and A become real only in steps 3D-1 to 3D-3, and step 3D-4 adds the opt-in Blender Lab MCP card on its own.
- **Not verified.** Nothing was installed, downloaded or run to write this record; the research behind it was read-only. Every reopened route stays **unverified** on every machine class until its step lands and its maintainer pilot passes.
