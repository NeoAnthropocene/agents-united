import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
it('word check and word times of spoken takes, with a faked engine', () => {
  const run = spawnSync(process.execPath, ['--test', 'tests/skill-scripts/speech-words.cases.mjs'], {
    encoding: 'utf8', windowsHide: true, timeout: 60000,
  });
  expect(run.status, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n')).toBe(0);
}, 70000);
