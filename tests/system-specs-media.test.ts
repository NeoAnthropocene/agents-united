import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';

it('system-specs media cases (schema 5, ComfyUI, addendum, and schema 3 and 4 compatibility)', () => {
  const run = spawnSync(process.execPath, ['--test', 'tests/skill-scripts/system-specs-media.cases.mjs'], {
    encoding: 'utf8', windowsHide: true, timeout: 120000,
  });
  expect(run.status, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n')).toBe(0);
}, 130000);
