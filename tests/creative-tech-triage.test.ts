import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';

it('creative-tech-triage script cases (triage, hf-fit, fetch-stack, probe-extra; fake dependencies only, no network)', () => {
  const run = spawnSync(process.execPath, [
    '--test',
    'tests/skill-scripts/creative-tech-triage.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-3d-builds.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-costs.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-fetch.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-probe.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-sound.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-image.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-video.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-ltx.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-hardening.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-3d.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-makers.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-convert.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-python-tier.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-wheel-store.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-lib.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-named-folder.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-comfy-h3.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-archive-listing.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-helper-pilots.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-comfy-image.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-comfy-sound.cases.mjs',
    'tests/skill-scripts/creative-tech-triage-custom-node.cases.mjs',
  ], { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  expect(run.status, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n')).toBe(0);
}, 130000);
