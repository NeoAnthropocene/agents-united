import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

it('creative-tech-triage script cases (triage, hf-fit, fetch-stack, probe-extra; fake dependencies only, no network)', () => {
  // Read from the folder: a hand-written list left new case files out of CI.
  const cases = readdirSync('tests/skill-scripts')
    .filter(name => name.startsWith('creative-tech-triage') && name.endsWith('.cases.mjs'))
    .sort()
    .map(name => `tests/skill-scripts/${name}`);
  expect(cases.length).toBeGreaterThan(0); // with no files, node --test would search on its own
  const run = spawnSync(process.execPath, ['--test', ...cases], { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  expect(run.status, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n')).toBe(0);
}, 130000);
