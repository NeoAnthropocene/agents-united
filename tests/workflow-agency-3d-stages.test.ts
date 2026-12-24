// Plan 053: the 3D chain stages of workflow-agency-3d-production. Seven stages from side pictures to a hand-off record,
// each a stage card in references/stages.md. Text and file checks only: no ComfyUI, no network, no render.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const skills = path.resolve(__dirname, '..', 'registry', 'skills');
const read = (rel: string): string => fs.readFileSync(path.join(skills, rel), 'utf8').replace(/\r\n/g, '\n');
const skill = read('workflow-agency-3d-production/SKILL.md');
const stages = read('workflow-agency-3d-production/references/stages.md');
const evals = JSON.parse(read('workflow-agency-3d-production/evals/evals.json')) as {
  status: string;
  evals: { id: number; prompt: string; expected_output: string; status: string }[];
};
const stack = JSON.parse(read('creative-tech-triage/references/stacks/3d.json')) as {
  entries: { id: string; tasks: string[] }[];
};

/** The text of one stage card: from its "## Stage N" heading to the next "## " heading. */
function card(n: number): string {
  const start = stages.indexOf(`## Stage ${n}:`);
  expect(start, `stage ${n} card exists`).toBeGreaterThanOrEqual(0);
  const next = stages.indexOf('\n## ', start + 4);
  return stages.slice(start, next === -1 ? undefined : next);
}

const ENTRIES: Record<number, { id: string; need: string }> = {
  1: { id: '3d.a.pixal3d-multiview.comfy', need: '3d-from-views' },
  2: { id: '3d.a.direct3d-v3-1.comfy', need: '3d-refine' },
  3: { id: '3d.a.ultratex.comfy', need: '3d-texture' },
};

describe('Tier 1: the seven stages are named', () => {
  it('has a stage card for stages 0 to 6, in order', () => {
    const headings = [...stages.matchAll(/^## Stage (\d):/gm)].map(m => Number(m[1]));
    expect(headings).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('gives every card the same fields', () => {
    for (let n = 0; n <= 6; n++) {
      const c = card(n);
      for (const field of ['Need:', 'Entry:', 'Run:', 'Input:', 'Output:', 'Check:', 'Owner:', 'Verified on:']) {
        expect(c, `stage ${n} has ${field}`).toContain(`- **${field.slice(0, -1)}:**`);
      }
    }
  });

  it('names the need and the entry of the ComfyUI stages, and each exists in the 3D stack', () => {
    for (const [n, want] of Object.entries(ENTRIES)) {
      const c = card(Number(n));
      expect(c).toContain(`\`${want.need}\``);
      expect(c).toContain(`\`${want.id}\``);
      const entry = stack.entries.find(e => e.id === want.id);
      expect(entry, `${want.id} is in 3d.json`).toBeDefined();
      expect(entry!.tasks).toContain(want.need);
    }
    expect(card(2)).toContain('`3d.a.direct3d-v3.comfy`');
    expect(stack.entries.find(e => e.id === '3d.a.direct3d-v3.comfy')!.tasks).toContain('3d-refine');
  });

  it('names stage 0 as an image-edit job for the creative designer, unverified', () => {
    const c = card(0);
    expect(c).toContain('`image-edit`');
    expect(c).toMatch(/creative designer/i);
    expect(c).toMatch(/Verified on:\*\* unverified/);
  });

  it('maps each stage to its own shipped workflow files, and stage 0 has none', () => {
    const wf = (n: number): string[] => [...card(n).matchAll(/`(3d_[a-z0-9_]+\.json)`/g)].map(m => m[1]).sort();
    expect(wf(0)).toEqual([]);
    expect(wf(1)).toEqual(['3d_pixal3d_front_back.json']);
    expect(wf(2)).toEqual(['3d_direct3d_v3_refine_four_views.json', '3d_direct3d_v3_refine_front_back.json']);
    expect(wf(3)).toEqual(['3d_ultratex_one_image.json', '3d_ultratex_views.json']);
    for (const n of [4, 5, 6]) expect(wf(n)).toEqual([]);
    for (const f of [...wf(1), ...wf(2), ...wf(3)]) {
      expect(fs.existsSync(path.join(skills, 'creative-tech-triage/references/workflows', f)), `${f} exists`).toBe(true);
    }
  });

  it('passes --sheet to fetch-stack, and no development-build flag now that ComfyUI 0.49.0 is released', () => {
    const run = stages.slice(stages.indexOf('## How a ComfyUI stage runs'), stages.indexOf('## Stage 0:'));
    expect(run).toMatch(/fetch-stack\.mjs" --stack <stack> --sheet <sheet> --project/);
    expect(run).not.toMatch(/--comfyui-patch/);
    expect(run).toMatch(/older than 0\.49\.0, the triage offers Direct3D-V3 1\.1 for `3d-refine` behind an "update ComfyUI" step/);
  });

  it('says what to set in the refine workflow, and what the node titles are', () => {
    const c = card(2);
    expect(c).toContain('CLIPVisionLoader');
    expect(c).toContain('dino_v3_vit_h_bf16.safetensors');
    expect(c).toContain('UNETLoader');
    expect(c).toContain('direct3d_v3_1.1_');
    expect(c).toMatch(/_1024/);
    expect(c).toMatch(/bypass the stage-3 group/);
    expect(c).toMatch(/remesh resolution to 1024/i);
    for (const f of ['3d_direct3d_v3_refine_front_back.json', '3d_direct3d_v3_refine_four_views.json']) {
      const types = JSON.stringify(JSON.parse(read(`creative-tech-triage/references/workflows/${f}`)).nodes.map((n: { type: string }) => n.type));
      for (const t of ['CLIPVisionLoader', 'UNETLoader', 'RemeshMesh']) expect(types).toContain(t);
    }
  });

  it('qualifies the front image: normal or clay recommended, colour picture accepted by the maker and untried', () => {
    const c = card(2);
    expect(c).toMatch(/normal map or clay image recommended/);
    expect(c).toMatch(/colour picture accepted by the maker, untried here/);
    expect(c).toMatch(/separate image job asked through the lead/);
  });

  it('does not hard-code an image-edit model on stage 0', () => {
    expect(card(0)).not.toMatch(/first choice/);
    expect(card(0)).toMatch(/chosen by the creative designer's triage/);
  });

  it('states the hand-off preconditions: 2,000 frame cap, timebase, range, runtime, proof, format report', () => {
    const c5 = card(5), c6 = card(6);
    expect(c5).toMatch(/2,000 frames/);
    expect(c5).toMatch(/the final GLB/);
    expect(c5).toMatch(/fps, width and height equal the timeline/);
    expect(c5).toMatch(/inside the scene's range/);
    expect(c6).toMatch(/runtime equals the project record's renderer/);
    expect(c6).toMatch(/viewer and the PNG proof equal the project record/);
    expect(c6).toMatch(/ok format report/);
  });

  it('hands the record back to the lead by default, to Motion only in team mode', () => {
    expect(card(6)).toMatch(/lead \(relay mode, the default\)/);
    expect(card(6)).toMatch(/team mode/);
  });

  it('names the helpers of stages 4 to 6 and each script exists', () => {
    expect(card(4)).toContain('inspect-glb.mjs');
    expect(card(5)).toContain('render-three.mjs');
    for (const flag of ['--rotation', '--fps', '--start-frame', '--frame-count']) expect(card(5)).toContain(flag);
    expect(card(6)).toContain('shot-handoff.mjs');
    expect(card(6)).toMatch(/capture/);
    expect(card(6)).toMatch(/validate/);
    expect(fs.existsSync(path.join(skills, '3d-asset-review/scripts/inspect-glb.mjs'))).toBe(true);
    expect(fs.existsSync(path.join(skills, 'threejs-scene-production/scripts/render-three.mjs'))).toBe(true);
    expect(fs.existsSync(path.join(skills, 'threejs-scene-production/scripts/shot-handoff.mjs'))).toBe(true);
  });
});

describe('Tier 2: the stated limits and gaps', () => {
  it('says the texture stage is personal use only and what a company job does', () => {
    const c = card(3);
    expect(c).toMatch(/personal use only/i);
    expect(c).toMatch(/company/i);
    expect(c).toMatch(/route C or D|untextured/);
  });

  it('states the company normal-map gap on the refine stage', () => {
    const c = card(2);
    expect(c).toMatch(/normal map/i);
    expect(c).toMatch(/no local route makes/);
    expect(c).toMatch(/Qwen-Image 2\.1/);
    expect(c).toMatch(/MoGe/);
    expect(c).toMatch(/colour picture as the front image was not tried/);
  });

  it('says version 1.1 needs ComfyUI 0.49.0 or newer', () => {
    expect(card(2)).toMatch(/Version 1\.1 needs ComfyUI 0\.49\.0 or newer/);
    expect(card(2)).not.toMatch(/waits for its ComfyUI release/);
  });

  it('says ran, never accepted, for the pilot of stages 1 to 3', () => {
    for (const n of [1, 2, 3]) expect(card(n)).toMatch(/2026-12-14/);
    expect(stages).toMatch(/not (yet )?judged/);
    expect(stages).not.toMatch(/\baccepted by the maintainer\b/);
  });

  it('keeps the render limits to what the source states', () => {
    const c = card(5);
    expect(c).toMatch(/unverified/);
    expect(c).toMatch(/4096/);
  });

  it('uses no cost or USD figures', () => {
    expect(stages + skill).not.toMatch(/\$\s?\d|USD|\bdollars?\b/i);
  });

  it('does not define a hand-over format or link a file that is not on this branch', () => {
    expect(skill + stages).toMatch(/hand-over record of the creative-peers protocol when `audiovisual-review` carries it/);
    expect(skill + stages).not.toContain('creative-peers.md');
  });
});

describe('Tier 3: the Skill carries the phases, the gates and the rollback', () => {
  it('has version 1.2.0', () => {
    expect(skill).toMatch(/^\s+version: 1\.2\.0$/m);
  });

  it('keeps the Phase 1 route section the designer tests read', () => {
    expect(skill).toContain('## Phase 1: Consultation');
    expect(skill).toContain('## Phase 2: Production');
    expect(skill.indexOf('## Phase 1: Consultation')).toBeLessThan(skill.indexOf('## Phase 2: Production'));
  });

  it('puts the stage order and the link in Phase 2', () => {
    const p2 = skill.slice(skill.indexOf('## Phase 2: Production'), skill.indexOf('## Phase 3:'));
    expect(p2).toContain('[stage cards](references/stages.md)');
    for (let n = 0; n <= 3; n++) expect(p2).toContain(`Stage ${n}`);
  });

  it('puts the check, render and hand-off in Phase 3', () => {
    const p3 = skill.slice(skill.indexOf('## Phase 3:'));
    for (let n = 4; n <= 6; n++) expect(p3).toContain(`Stage ${n}`);
    expect(p3).toContain('inspect-glb.mjs');
    expect(p3).toContain('render-three.mjs');
    expect(p3).toContain('shot-handoff.mjs');
  });

  it('has the four gate rows by name, and scopes the timeline gate to Motion jobs', () => {
    const rows = skill.split('\n').filter(l => l.startsWith('| Phase'));
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const key of ['Phase 1 -> 2', 'between stages', 'before render', 'before hand-off']) {
      expect(rows.some(r => r.includes(key)), key).toBe(true);
    }
    expect(rows.find(r => r.includes('before render'))).toMatch(/when the job is for Motion/);
    expect(rows.find(r => r.includes('before render'))).toMatch(/inspect-glb returns ok: true on the GLB that will be delivered/);
  });

  it('has a rollback line: a changed timeline reopens stages 5 and 6 only, a changed picture every later stage', () => {
    const line = skill.split('\n').find(l => l.startsWith('Rollback protocol:'));
    expect(line).toBeDefined();
    expect(line).toMatch(/timeline/);
    expect(line).toMatch(/stages 5 and 6 only/);
    expect(line).toMatch(/picture/);
    expect(line).toMatch(/every stage after it/);
  });

  it('links stages.md, and the file is listed under References', () => {
    expect(skill).toMatch(/- \[Stage cards\]\(references\/stages\.md\)/);
  });
});

describe('Tier 4: the evals', () => {
  it('are all prepared-not-run, with the three new cases', () => {
    expect(evals.status).toBe('prepared-not-run');
    expect(evals.evals.length).toBeGreaterThanOrEqual(8);
    for (const e of evals.evals) expect(e.status).toBe('prepared-not-run');
    const ids = evals.evals.map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const text = evals.evals.map(e => e.prompt).join('\n');
    expect(text).toMatch(/company/i);
    expect(text).toMatch(/turntable/i);
    expect(text).toMatch(/back/i);
    const by = (id: number): string => evals.evals.find(e => e.id === id)?.expected_output ?? '';
    expect(by(6)).toMatch(/before the user accepts a revised scope/);
    expect(by(6)).not.toMatch(/route C or D can texture/);
    expect(by(7)).toMatch(/before the timeline fingerprint is approved/);
    expect(by(8)).toMatch(/cannot repair a wrong back/);
    expect(by(9)).toMatch(/Reopen stages 5 and 6 only/);
  });
});
