import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, it } from 'vitest';
const run = promisify(execFile);
describe('built-to-glb converter', () => {
  it('turns a --built export into a GLB and refuses what it does not know', async () => {
    await run(process.execPath, ['--test', 'tests/skill-scripts/built-to-glb.cases.mjs'], { timeout: 120_000 });
  }, 150_000);
});
