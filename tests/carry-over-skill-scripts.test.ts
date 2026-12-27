import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, describe, expect, it } from 'vitest';

/** ADR 0132: what an earlier version wrote in a project is still read by the Skills' scripts, and only the new place is written. */
const SKILLS = path.resolve('registry/skills');
const made: string[] = [];
const workspace = async (files: Record<string, string>): Promise<string> => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'former-'));
  made.push(dir);
  for (const [rel, text] of Object.entries(files)) await fs.outputFile(path.join(dir, rel), text);
  return dir;
};
const node = (cwd: string, script: string, args: string[]) => spawnSync(process.execPath, [path.join(SKILLS, script), ...args], { cwd, encoding: 'utf8' });

afterEach(async () => {
  await Promise.all(made.splice(0).map(dir => fs.remove(dir)));
});

describe('the Skill scripts after the rename', () => {
  it('system-specs check reads a sheet in .agents-united/ while there is no new one', async () => {
    const cwd = await workspace({ '.agents-united/system-specs.md': '# System specs\n', '.agents-united/system-specs.json': '{"schemaVersion": 3}' });
    const former = node(cwd, 'system-specs/scripts/specs.mjs', ['check']);
    expect(former.stderr).toContain('another format'); // it was read: an absent sheet says "no usable sheet"
    await fs.outputFile(path.join(cwd, '.agents-universe', 'system-specs.md'), '# System specs\n');
    expect(node(cwd, 'system-specs/scripts/specs.mjs', ['check']).stderr).toContain('no usable sheet');
  });

  it('ui-libraries verify-copy reads the record of copied files in .agents-united/ while there is no new one', async () => {
    const record = JSON.stringify({ schema: 'ui-library-copies/1', files: { 'button.tsx': '0'.repeat(64) } });
    const cwd = await workspace({ 'button.tsx': 'export const x = 1;\n', '.agents-united/ui-libraries/copied.json': record });
    const run = node(cwd, 'ui-library-triage/scripts/ui-libraries.mjs', ['verify-copy', 'button.tsx']);
    expect(run.stdout).toContain('changed'); // the recorded hash is compared, so the record was found
  });

  it.runIf(process.platform === 'win32')('fframes uses tools installed in .agents-united/ while there is no new folder', async () => {
    const cwd = await workspace({ '.agents-united/fframes/setup.json': '{}' });
    const run = node(cwd, 'external-skill-catalog/scripts/fframes.mjs', ['plan', '--project', cwd]);
    expect(run.stdout).toContain(path.join('.agents-united', 'fframes'));
  });
});
