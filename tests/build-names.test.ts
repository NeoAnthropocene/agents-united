import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { build, type Options } from 'tsup';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import config from '../tsup.config.js';

/**
 * The program is built with shortened identifiers to stay under its size limit (ADR 0140). A small piece built with the
 * repository's own settings shows that function names still stand in an error stack.
 */
describe('the built program: short local names, readable stacks', () => {
  let dir = '';
  let code = '';
  let stack = '';

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-build-names-'));
    await fs.writeJson(path.join(dir, 'package.json'), { type: 'module' });
    const source = path.join(dir, 'piece.ts');
    await fs.writeFile(source, [
      'function parseLockfile(text: string): never { throw new Error(`cannot read ${text}`); }',
      'function readRegistry(aVeryLongParameterName: string): never {',
      '  parseLockfile(aVeryLongParameterName + aVeryLongParameterName);',
      '}',
      'try { readRegistry(String(process.argv[2])); } catch (error) { process.stdout.write(String((error as Error).stack)); }',
    ].join('\n'));
    const out = path.join(dir, 'out');
    await fs.outputJson(path.join(out, 'package.json'), { type: 'module' });
    await build({ ...(config as Options), entry: { piece: source }, outDir: out, clean: false, dts: false, config: false, silent: true });
    const built = path.join(out, 'piece.js');
    code = await fs.readFile(built, 'utf8');
    stack = spawnSync(process.execPath, [built], { encoding: 'utf8' }).stdout;
  }, 60_000);

  afterAll(async () => { await fs.remove(dir); });

  it('shortens local names', () => {
    expect(code).not.toContain('aVeryLongParameterName');
  });

  it('builds each entry as one file: the review jobs pin dist/cli.js alone', async () => {
    const out = path.join(dir, 'two');
    await fs.outputJson(path.join(out, 'package.json'), { type: 'module' });
    // Both entries use one module, which splitting would move into a chunk of its own.
    await fs.writeFile(path.join(dir, 'shared.ts'), 'export function sharedStep(): number { return process.argv.length; }\n');
    const entry = { first: path.join(dir, 'first.ts'), second: path.join(dir, 'second.ts') };
    for (const file of Object.values(entry)) await fs.writeFile(file, "import { sharedStep } from './shared.js';\nconsole.log(sharedStep(), sharedStep());\n");
    await build({ ...(config as Options), entry, outDir: out, clean: false, dts: false, config: false, silent: true });
    expect((await fs.readdir(out)).filter(file => file.endsWith('.js')).sort()).toEqual(['first.js', 'second.js']);
  }, 60_000);

  it('keeps function names in an error stack', () => {
    expect(stack).toContain('at parseLockfile');
    expect(stack).toContain('at readRegistry');
  });
});
