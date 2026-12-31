import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';

it('finds the accents of finished music at known times and refuses wrong input', () => {
  const run = spawnSync(process.execPath, ['--test', 'tests/skill-scripts/music-accents.cases.mjs'], {
    encoding: 'utf8', windowsHide: true, timeout: 20000,
  });
  expect(run.status, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n')).toBe(0);
});
