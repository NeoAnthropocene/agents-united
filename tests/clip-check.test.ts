import { execFileSync } from 'node:child_process';
import { describe, it } from 'vitest';

describe('generated clip check', () => {
  it('finds black bars, straight lines and cuts in synthetic pictures, and runs the command', () => {
    execFileSync(process.execPath, ['--test', 'tests/skill-scripts/clip-check.cases.mjs'], { stdio: 'pipe' });
  }, 120_000);
});
