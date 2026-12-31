import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';

it('bakes physics and seeds hand-drawn shapes so the same time gives the same picture', () => {
  const run = spawnSync(process.execPath, ['--test', 'tests/skill-scripts/film-drivers.cases.mjs'], {
    encoding: 'utf8', windowsHide: true, timeout: 20000,
  });
  expect(run.status, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n')).toBe(0);
});
