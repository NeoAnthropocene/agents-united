import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readPackageVersion } from '../src/core/package-version.js';

const checkout = process.cwd();
const cli = path.resolve(checkout, 'dist/cli.js');
const ownVersion = (JSON.parse(fs.readFileSync(path.resolve(checkout, 'package.json'), 'utf8')) as { version: string }).version;
const DECOY_VERSION = '9.8.7-decoy';

const folders: string[] = [];
function makeFolder(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'au-version-'));
  folders.push(folder);
  return folder;
}
afterEach(() => { for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true, force: true }); });

describe('the version the real built CLI prints', () => {
  /** A working directory that holds another project's package.json, which the CLI must never read. */
  let elsewhere: string;
  beforeEach(() => {
    elsewhere = makeFolder();
    fs.writeFileSync(path.join(elsewhere, 'package.json'), JSON.stringify({ name: 'someone-else', version: DECOY_VERSION }));
  });

  function run(flag: string): string {
    const actual = spawnSync(process.execPath, [cli, flag], { cwd: elsewhere, encoding: 'utf8', shell: false, timeout: 20_000 });
    expect(actual.error).toBeUndefined();
    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout).not.toContain(DECOY_VERSION);
    return actual.stdout;
  }

  for (const flag of ['--version', '-v']) {
    it(`${flag} prints the version of its own package.json`, () => {
      expect(run(flag)).toContain(`agents-universe/${ownVersion} `);
    });
  }

  it('--help starts with the same version', () => {
    expect(run('--help').split(/\r?\n/)[0]).toBe(`agents-universe/${ownVersion}`);
  });
});

describe('the size of the built CLI', () => {
  it('stays within what a review job of the factory may pin as one input', () => {
    const schema = JSON.parse(fs.readFileSync(path.resolve(checkout, 'registry/skills/evaluate-artifact/assets/job.schema.json'), 'utf8')) as {
      properties: { inputs: { items: { properties: { bytes: { maximum: number } } } } };
    };
    const limit = schema.properties.inputs.items.properties.bytes.maximum;
    expect(limit).toBeGreaterThan(0);
    expect(fs.statSync(cli).size).toBeLessThanOrEqual(limit);
  });
});

describe('readPackageVersion', () => {
  function packageFile(content: string): string {
    const file = path.join(makeFolder(), 'package.json');
    fs.writeFileSync(file, content);
    return file;
  }

  it('reads the version of this package', () => {
    expect(readPackageVersion([packageFile(JSON.stringify({ name: 'agents-universe', version: '2.3.4' }))])).toBe('2.3.4');
  });

  it('takes the first candidate that is this package', () => {
    const other = packageFile(JSON.stringify({ name: 'someone-else', version: DECOY_VERSION }));
    const own = packageFile(JSON.stringify({ name: 'agents-universe', version: '2.3.4' }));
    expect(readPackageVersion([other, own])).toBe('2.3.4');
  });

  it('answers unknown for a missing file', () => {
    expect(readPackageVersion([path.join(makeFolder(), 'package.json')])).toBe('unknown');
  });

  const refused: ReadonlyArray<readonly [string, string]> = [
    ['malformed JSON', '{ "name": '],
    ['a JSON value that is no object', 'null'],
    ['the package of another name', JSON.stringify({ name: 'someone-else', version: DECOY_VERSION })],
    ['no version', JSON.stringify({ name: 'agents-universe' })],
    ['an empty version', JSON.stringify({ name: 'agents-universe', version: '' })],
    ['a version that is no text', JSON.stringify({ name: 'agents-universe', version: 1 })],
  ];
  for (const [what, content] of refused) {
    it(`answers unknown for ${what}`, () => {
      expect(readPackageVersion([packageFile(content)])).toBe('unknown');
    });
  }
});
