import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const catalog = 'registry/skills/external-skill-catalog';
const sourcesPath = `${catalog}/sources.json`;
const helper = 'threejs-scene-production/scripts/fetch-polyhaven.mjs';
const read = (file: string): string => fs.readFileSync(file, 'utf8');

interface Entry {
  id: string;
  source: string;
  path: string;
  useWhen: string;
  notFor: string;
  needs: string[];
  fetch: string[];
  skip: string[];
  scripts: { readBeforeRun: string[] };
}

const file3d = path.join(catalog, 'entries/3d.json');
const file = fs.existsSync(file3d)
  ? JSON.parse(read(file3d)) as { domain: string; schema: string; entries: Entry[] }
  : undefined;
const [image, camera, assets] = file?.entries ?? [];
const sources = JSON.parse(read(sourcesPath)).sources as Record<string, { repo: string; commit: string }>;
const pins = JSON.parse(read('registry/tested-pins.json')).entries as { id: string; name: string }[];
const pinned = [
  ['img2threejs', 'img2threejs/img2threejs', '0c0c49bc168e648dbaf9c8c080474de0b3a941b6', 'Apache-2.0'],
  ['polyhaven-public-api', 'Poly-Haven/Public-API', 'cd62b89dcc8a5e2d854a8670e36629259b437ac7', 'AGPL-3.0-only'],
];

describe('3D route C', () => {
  it('offers its visible picks in the 3D Bundle, in recommendation order, the exporter companion last', () => {
    expect(file).toMatchObject({ domain: '3d', schema: 'external-skill-entries/1' });
    expect(file?.entries.map(entry => entry.id)).toEqual([
      'img2threejs/img2threejs', 'blockout/blockout-3d', 'polyhaven', 'shader-skills/shader-art-coding-3d', 'img2threejs/mesh-exporter',
    ]);
    for (const entry of file!.entries) {
      expect(entry).toMatchObject({ modality: '3d', option: 'C', visible: true, bundles: ['agency-3d-production'] });
      expect(entry.fetch.join(' ')).not.toMatch(/(?:\.claude|hooks|plugins|(?:^| )\.(?:\/| |$))/i);
    }
  });

  it('codes from the reference image first and routes text briefs to native Three.js', () => {
    expect(image).toMatchObject({
      source: 'img2threejs', path: '.',
      neighbours: ['threejs-scene-production', '3d-asset-review', '3d-design-direction'],
    });
    expect(image.useWhen).toMatch(/first[^.]*reference image/i);
    expect(image.useWhen).toMatch(/text brief.*route D.*threejs-scene-production/i);
    expect(image.needs.join(' ')).toMatch(/Python[^,]*through uv/i);
    expect(image.needs.join(' ')).toMatch(/project[^,]*pinned Three\.js[^,]*, no CDN/i);
  });

  it('includes the image-to-code gates and their local evidence, and excludes host setup', () => {
    expect([...image.fetch].sort()).toEqual([
      'SKILL.md', 'grimoire/', 'docs/HAIR_PIPELINE.md', 'docs/integrations/reference_fidelity_tooling.md',
      'docs/materials/material-reference.json', 'docs/specs/render-profile.v2.schema.json',
      'docs/specs/render-profile.v2.example.json', 'docs/specs/vocabulary/', 'forge/state.py', 'forge/next.py',
      'forge/_shared/', 'forge/materials/', 'forge/stage1_intake/', 'forge/stage2_spec/', 'forge/stage3_build/',
      'forge/stage4_review/', 'forge/stage5_rig/rig_spec.py', 'forge/stage5_rig/validate_rig_payload.py',
      'scripts/capture_threejs_playwright.py',
    ].sort());
    expect([...image.skip].sort()).toEqual([
      '.github/', 'assets/', 'CLAUDE.md', 'bin/', 'integrations/', 'skills/', 'docs/INSTALL.md', 'docs/PLUGINS.md',
      'docs/RESEARCH_TRELLIS2_TO_IMG2THREEJS.md', 'docs/raw/', 'forge/tests/', 'forge/stage1_intake/bind_detail_properties.py',
      'forge/stage1_intake/label_glb_nodes.py', 'forge/stage1_intake/run_vision_adapter.py', 'forge/stage2_spec/derive_geometry.py',
      'forge/stage2_spec/humanoid_proportions.py', 'forge/stage3_build/module_cache.py', 'forge/stage4_review/calibrate_eye.py',
      'grimoire/readiness/animation_contract.md', 'grimoire/readiness/procedural_rigging_contract.md',
    ].sort());
    expect(image.notFor).toMatch(/export_mesh_geometry\.mjs[^.]*absent/i);
    expect(image.notFor).toContain('img2threejs/mesh-exporter');
  });

  it('requires review of the pinned command-line scripts before use', () => {
    const stages: Record<string, string[]> = {
      forge: ['state', 'next'],
      'forge/_shared': ['chirality', 'color_metrics', 'feature_acceptance_policy', 'jpeg', 'material_physics', 'scalp_field'],
      'forge/materials': ['compatibility', 'reference'],
      'forge/stage1_intake': [
        'analyze_texture', 'build_detail_inventory', 'check_intake_correctness', 'check_reference_admission',
        'delight_albedo', 'detect_reference_effects', 'extract_gradient_stops', 'extract_hair_evidence',
        'extract_landmarks', 'extract_part_color_recipe', 'extract_pbr_evidence', 'material_region_analysis',
        'probe_glb', 'probe_image', 'search_specs', 'semantic_decomposition', 'solve_camera_pose',
      ],
      'forge/stage2_spec': ['apply_material_analysis', 'hair_profile', 'new_pre_spec_assessment', 'new_sculpt_spec', 'validate_sculpt_spec'],
      'forge/stage3_build': [
        'bake_projected_texture', 'decimate', 'emit_target', 'generate_threejs_factory', 'morph_targets',
        'orchestrate_passes', 'run_gates', 'uv_unwrap', 'visual_hull',
      ],
      'forge/stage4_review': [
        'append_review', 'attachment_anchor', 'check_part_coverage', 'compare_region_passes', 'correction_loop',
        'diagnose_render', 'diagnose_render_multi_angle', 'divine_eye', 'fit_params', 'hair_gate', 'interior_difference',
        'joint_loops', 'make_comparison_sheet', 'material_comparator', 'material_feedback', 'material_gate',
        'material_views', 'mesh_reference_compare', 'multi_pass', 'objectness', 'pairwise_penetration', 'per_feature',
        'render_bridge', 'scalp_exposure', 'self_intersection', 'swept_arc_gate', 'turntable_gate',
        'validate_render_profile', 'vertex_region_gate', 'vlm_gate',
      ],
      'forge/stage5_rig': ['validate_rig_payload'],
      scripts: ['capture_threejs_playwright'],
    };
    const expected = Object.entries(stages).flatMap(([dir, names]) => names.map(name => `${dir}/${name}.py`));
    expect([...image.scripts.readBeforeRun].sort()).toEqual(expected.sort());
  });

  it('uses the video source once, with the locked camera app and no host hooks', () => {
    const video = JSON.parse(read(path.join(catalog, 'entries/video.json'))).entries as Entry[];
    expect(video.find(entry => entry.id === 'blockout/blockout')?.source).toBe('blockout');
    expect(camera.source).toBe('blockout');
    expect(sources[camera.source].commit).toBe('b46d06f5a0568f1776321aaeb0af67aae8f5cd94');
    expect(pins.filter(pin => pin.name === 'shrimbly/blockout')).toHaveLength(1);
    expect(camera.useWhen).toMatch(/camera moves.*video hand-off/i);
    expect(camera.notFor).toMatch(/sparse checkout.*pinned archive/i);
    expect(camera.notFor).toMatch(/Stop and UserPromptSubmit/);
    expect(camera.needs.join(' ')).toMatch(/CANVAS_DATA.*inside the project/);
    expect([...camera.fetch].sort()).toEqual(['skills/blockout/SKILL.md', 'skills/blockout/references/', 'package.json', 'package-lock.json', 'bin/canvas.mjs', 'app/', 'core/', 'server/'].sort());
    expect([...camera.skip].sort()).toEqual(['.agents/', '.claude/', '.claude-plugin/', 'hooks/', 'CLAUDE.md', 'AGENTS.md', 'docs/', 'test/'].sort());
    // At b46d06f5 (read 2026-12-29) the checkout brings a PreToolUse hook and paid modes: the entry names both.
    expect(camera.notFor).toMatch(/PreToolUse hook[^.]*AskUserQuestion[^.]*browser tab/);
    expect(camera.notFor).toMatch(/image mode, \/render and \/upscale[^.]*paid[^.]*hidden recipe/i);
    expect(camera.notFor).toMatch(/no other paid tool/i);
    expect(camera.scripts.readBeforeRun).toEqual(expect.arrayContaining(['bin/canvas.mjs', 'server/index.mjs']));
  });

  it('uses the in-house helper for CC0 assets under the pinned terms', () => {
    expect(assets).toMatchObject({
      source: 'polyhaven-public-api', kind: 'asset-source', helper, path: '.', licence: 'CC0-1.0',
      licenceFile: 'ToS.md', licenceClass: 'permissive', needs: [], fetch: [], scripts: { readBeforeRun: [] },
      licenceNote: expect.stringMatching(/named User-Agent.*from Poly Haven/i),
    });
    expect(fs.statSync(path.resolve('registry/skills', helper)).isFile()).toBe(true);
    const runbook = read(path.join(catalog, 'SKILL.md'));
    expect(runbook).toMatch(/asset-source[^\n]*helper[^\n]*User-Agent[^\n]*from Poly Haven/);
  });

  it.each(pinned)('ties %s to the reviewed source, exact commit and candidate pin', (id, repo, commit, spdx) => {
    expect(commit).toMatch(/^[a-f0-9]{40}$/);
    expect(sources[id]).toMatchObject({ repo, commit, licence: spdx, licenceFile: 'LICENSE', readOn: '2026-11-30', cadence: 'monthly' });
    expect((sources[id] as { licenceClass?: string }).licenceClass).toBe(spdx.startsWith('AGPL') ? 'strong-copyleft' : 'permissive');
    expect(pins.filter(pin => pin.id === id)).toHaveLength(1);
    expect(pins.find(pin => pin.id === id)).toMatchObject({
      kind: 'git-commit', name: repo, pin: { commit }, licence: { spdx }, status: 'candidate',
      policy: { cadence: 'monthly', humanReview: true }, usedBy: [{ path: sourcesPath, match: commit }],
    });
    expect(read(path.join(catalog, 'references/sources.md'))).toContain(commit);
  });
});
