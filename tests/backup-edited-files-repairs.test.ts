/**
 * Saved edits in the places where a command does more than write over a file: the move of an install under the former name, a command
 * that stops halfway and is run again, and the folders that go with the last Bundle. The commands run in a temporary folder with a
 * temporary home; where a save has to fail, it fails inside the built CLI.
 */
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupRun } from '../src/core/backup.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { UpdateEngine } from '../src/core/updater.js';
import { libraryText } from '../src/core/sidecar.js';
import { EARLIER_SESSION_SCRIPTS } from '../src/core/session-guard.js';
import { ADD_ARGS, BUNDLE as FORMER_BUNDLE, formerInstall, tree, type Kind } from './helpers/former-name.js';

const builtCli = path.resolve('dist/cli.js');
const BUNDLE = 'software-engineering';
const BACKUP = '.agents-universe-backup';
const SIDECAR = '.claude/.agents-universe/agents-universe.json';
const ROLE = '.claude/agents/code-reviewer.md';

let root = '';
let dir = '';
let home = '';

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-repairs-')));
  dir = path.join(root, 'ws');
  home = path.join(root, 'home');
  await fs.ensureDir(dir);
  await fs.ensureDir(home);
  // Fails the write of any path that holds AU_FAIL, as a full disk would.
  await fs.writeFile(path.join(root, 'fail.cjs'), `const fs = require('fs');
for (const api of [fs, fs.promises]) {
  const write = api.writeFile;
  api.writeFile = function (file, ...rest) {
    if (process.env.AU_FAIL && String(file).includes(process.env.AU_FAIL)) {
      const error = new Error('no space left on device');
      const done = rest[rest.length - 1];
      return typeof done === 'function' ? done(error) : Promise.reject(error);
    }
    return write.call(this, file, ...rest);
  };
}
require('module').syncBuiltinESMExports();
`);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(root);
});

interface Where { cwd: string; home: string; fail?: string }
function spawn(args: string[], where: Partial<Where> = {}): { status: number | null; output: string; lines: string[] } {
  const at = { cwd: dir, home, ...where };
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: at.home, USERPROFILE: at.home, CI: 'true', ...(at.fail ? { AU_FAIL: at.fail } : {}) };
  delete env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS;
  const res = spawnSync(process.execPath, [...(at.fail ? ['--require', path.join(root, 'fail.cjs')] : []), builtCli, ...args], { cwd: at.cwd, encoding: 'utf8', env });
  // eslint-disable-next-line no-control-regex
  const plain = `${res.stdout}\n${res.stderr}`.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  return { status: res.status, output: plain.replace(/[│├╮╯╰╭─|+]/g, ' ').replace(/\s+/g, ' '), lines: plain.split('\n') };
}
function ok(args: string[], where: Partial<Where> = {}): ReturnType<typeof spawn> {
  const res = spawn(args, where);
  expect(res.status, res.output).toBe(0);
  return res;
}
const add = (...extra: string[]): ReturnType<typeof spawn> => ok(['add', BUNDLE, '-y', '--copy', ...extra]);
const read = (rel: string, base = dir): Promise<string> => fs.readFile(path.join(base, rel), 'utf8');
const sha = (text: string): string => `sha256:${crypto.createHash('sha256').update(text).digest('hex')}`;
const MINE = 'My own rule: keep this line.';
const edit = async (rel: string, base = dir): Promise<string> => {
  const text = `${await read(rel, base)}\n${MINE}\n`;
  await fs.writeFile(path.join(base, rel), text);
  return text;
};
/** Every saved copy: the run folder, the path it was saved from, and its text. */
async function copies(base = dir): Promise<{ run: string; rel: string; text: string }[]> {
  const out: { run: string; rel: string; text: string }[] = [];
  for (const [file, text] of await tree(path.join(base, BACKUP))) {
    const [run, ...rest] = file.split('/');
    if (rest.length > 0) out.push({ run: run!, rel: rest.join('/'), text });
  }
  return out;
}
const listed = (lines: string[]): string[] => lines.filter((_line, index) => lines[index + 1]?.startsWith('    saved as ')).map(line => line.trim()).sort();

/** Every file of an old install that holds text of its own, edited with a mark that names it. Settings and MCP files are merged, not managed. */
async function editFormer(base: string): Promise<Record<string, string>> {
  const marks: Record<string, string> = {};
  for (const [rel, text] of await tree(base)) {
    if (/(?:settings(?:\.local)?|mcp_config|hooks)\.json$|agents-united\.json$/.test(rel)) continue;
    // A number and no path: a mark with the former name in it would be rewritten by the move, and so hide a text that is only moved.
    const mark = `kept by me [${Object.keys(marks).length}]`;
    const next = rel.endsWith('.json') ? `${JSON.stringify({ ...JSON.parse(text), mine: mark }, null, 2)}\n`
      : `${text}\n${/\.(?:js|mjs)$/.test(rel) ? `// ${mark}` : /\.ya?ml$/.test(rel) ? `# ${mark}` : mark}\n`;
    await fs.writeFile(path.join(base, rel), next);
    marks[rel] = mark;
  }
  return marks;
}
/** Each mark is still in the file that holds it or in a copy, and no run saved one twice. */
async function expectNoneLost(base: string, marks: Record<string, string>): Promise<void> {
  const live = [...(await tree(base))].filter(([rel]) => !rel.startsWith(`${BACKUP}/`)).map(([, text]) => text);
  const saved = await copies(base);
  expect(Object.values(marks).filter(mark => !live.some(text => text.includes(mark)) && !saved.some(copy => copy.text.includes(mark)))).toEqual([]);
  const twice = Object.values(marks).flatMap(mark => [...new Set(saved.map(copy => copy.run))]
    .filter(run => saved.filter(copy => copy.run === run && copy.text.includes(mark)).length > 1).map(() => mark));
  expect(twice).toEqual([]);
}

describe('a text the user wrote stays theirs when an install moves from the former name', () => {
  const formerCommands = (kind: Kind): [string, string[]][] => [
    ['update --force', ['update', '--all', '-y', '--force']],
    ['remove --force', ['remove', FORMER_BUNDLE, '-y', '--force']],
    ...(kind === 'cline' ? [] : [['add --force', ['add', FORMER_BUNDLE, '-y', '--copy', '--force', '--allow-missing-prereqs', ...ADD_ARGS[kind]]] as [string, string[]]]),
  ];
  const cases = (['claude', 'cline', 'agy', 'global'] as Kind[]).flatMap(kind => formerCommands(kind).map(([name, args]) => [kind, name, args] as const));

  it('a file without the former name in it, which the move carries over unchanged', async () => {
    const install = await formerInstall(path.join(root, 'former'), 'claude');
    const skill = '.claude/.agents-united/skills/handoff/SKILL.md';
    const mine = await edit(skill, install.base);
    ok(['update', '-y', '--force'], { cwd: install.ws, home: install.home });
    expect((await copies(install.base)).filter(copy => copy.text === mine).map(copy => copy.rel)).toEqual([skill]);
  });

  it.each(cases)('%s install, %s: every file edited', async (kind, _name, args) => {
    const install = await formerInstall(path.join(root, 'former'), kind);
    const marks = await editFormer(install.base);
    const where = { cwd: install.ws, home: install.home };
    const command = [...args, ...(args[0] === 'add' ? [] : install.scope)];
    const planned = listed(ok([...command, '--dry-run'], where).lines);
    const res = ok(command, where);
    await expectNoneLost(install.base, marks);
    // The former guard scripts of a forced move are the one save a dry run does not list.
    const real = listed(res.lines).filter(file => !/hooks\/agents-united-session-/.test(file));
    expect(planned).toEqual(real);
  });

  it.each([
    ['before a file is moved', `${path.join('.claude', '.agents-universe', 'skills', 'handoff', 'SKILL.md')}.tmp`],
    ['before a file is rewritten in place', `${path.join('.claude', 'agents', 'orchestrator-universal.md')}.tmp`],
    ['at a save', path.join('.claude', 'rules', 'git-guardrails.md')],
  ])('a move that stopped %s is resumed with every text kept', async (_name, fail) => {
    const install = await formerInstall(path.join(root, 'former'), 'claude');
    const marks = await editFormer(install.base);
    const where = { cwd: install.ws, home: install.home };
    const stopped = spawn(['update', '--all', '-y', '--force'], { ...where, fail });
    expect(stopped.output).toContain('no space left on device');
    await expectNoneLost(install.base, marks);
    ok(['remove', FORMER_BUNDLE, '-y', '--force'], where);
    await expectNoneLost(install.base, marks);
  });
});

/** The copy an earlier release kept beside the record of a Claude-only install (ADR 0153). */
async function oldCopy(key: string): Promise<void> {
  await fs.outputFile(path.join(dir, '.claude/.agents-universe', key), (await libraryText(path.resolve('registry'), key))!);
}

/** As if an earlier release had written these files: their text and recorded hash differ from what this one ships. */
async function fakeOlderRelease(lockRel: string, stateDir: string): Promise<string[]> {
  const record = await fs.readJson(path.join(dir, lockRel));
  const changed: string[] = [];
  for (const [base, entries] of [[stateDir, record.files], ['', record.projections ?? {}]] as const) {
    for (const [key, value] of Object.entries(entries as Record<string, { hash: string }>)) {
      const rel = path.posix.join(base, key);
      if (!/agents\/[^/]+\.md$/.test(rel)) continue;
      if (base === '.claude/.agents-universe' && !await fs.pathExists(path.join(dir, rel))) await oldCopy(key);
      const text = `${await read(rel)}\nan older line\n`;
      await fs.writeFile(path.join(dir, rel), text);
      value.hash = sha(text);
      changed.push(rel);
    }
  }
  await fs.writeJson(path.join(dir, lockRel), record, { spaces: 2 });
  return changed;
}

describe('a command that stops at a failed save can be run again', () => {
  it.each([
    ['update', ['update', '--all', '-y']],
    ['add', ['add', BUNDLE, '-y', '--copy']],
  ])('%s', async (_name, command) => {
    add();
    const older = await fakeOlderRelease(SIDECAR, '.claude/.agents-universe');
    const mine = await edit(ROLE);
    const before = await fs.readJson(path.join(dir, SIDECAR));
    const stopped = spawn(command, { fail: path.join(BACKUP) });
    expect(stopped.status, stopped.output).toBe(1);
    expect(await read(ROLE)).toBe(mine);
    // Files before the role were written already: their records say what they hold now, and nothing else in the record changed.
    const after = await fs.readJson(path.join(dir, SIDECAR));
    expect(older.some(rel => !rel.startsWith('.claude/agents/'))).toBe(true);
    expect(after.installed).toEqual(before.installed);
    expect(Object.keys(after.files)).toEqual(Object.keys(before.files));
    const again = ok(command);
    expect(again.output).not.toContain('User modifications detected');
    expect((await copies()).map(copy => copy.text)).toEqual([mine]);
    for (const rel of older) {
      // The old copies are taken out; every other file is the shipped one again.
      if (rel.startsWith('.claude/.agents-universe/')) expect(await fs.pathExists(path.join(dir, rel))).toBe(false);
      else expect(await read(rel)).not.toContain('an older line');
    }
  });

  /** A copy of the registry, and a command on this folder with it: stopped by a failing save, then run again. */
  async function newRelease(change: (registry: string) => Promise<void>, command: 'update' | 'add' = 'update') {
    const registry = path.join(root, 'registry');
    await fs.copy(path.resolve('registry'), registry);
    await change(registry);
    const resolver = new RegistryResolver(registry);
    const run = async (): Promise<{ skipped?: unknown[]; projections?: { warnings: string[] }[] }> => command === 'update'
      ? new UpdateEngine(resolver).update('__all__', { cwd: dir, scope: 'project' })
      : new InstallEngine(resolver).install(BUNDLE, { scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['claude'], nativeLane: false, targetDir: path.join(dir, '.claude/.agents-universe') });
    return async () => {
      const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
      vi.spyOn(fs, 'writeFile').mockImplementation((async (file: string, ...rest: unknown[]) => {
        if (String(file).includes(BACKUP) && !String(file).endsWith('.gitignore')) throw new Error('no space left on device');
        return write(file, ...rest);
      }) as never);
      await expect(run()).rejects.toThrow('no space left on device');
      vi.restoreAllMocks();
      return new BackupRun().run(run);
    };
  }

  it.each(['update', 'add'] as const)('a release with a new file in a Skill, stopped after it was written: %s runs again', async command => {
    add('--no-native');
    const skills = Object.keys((await fs.readJson(path.join(dir, SIDECAR))).projections)
      .filter(rel => rel.startsWith('.claude/skills/') && rel.endsWith('/SKILL.md'));
    const first = path.posix.dirname(skills[0]!);
    const added = `${first}/references/zz-new.md`;
    const stopThenRun = await newRelease(registry => fs.outputFile(path.join(registry, 'skills', path.posix.basename(first), 'references', 'zz-new.md'), 'new in this release\n'), command);
    // A Skill written after the one with the new file, so that the run stops with that file written and not recorded.
    const mine = await edit(skills.at(-1)!);
    const result = await stopThenRun();
    expect(result.skipped ?? []).toEqual([]);
    expect(await read(added)).toBe('new in this release\n');
    expect((await copies()).map(copy => copy.text)).toEqual([mine]);
  });

  it('a release with a new Skill that is rewritten for the main library, stopped after it was written, runs again', async () => {
    add('-t', 'claude,agents', '--allow-tba-hosts', '--no-native');
    const stopThenRun = await newRelease(async registry => {
      await fs.outputFile(path.join(registry, 'skills', 'zz-new', 'SKILL.md'), '---\nname: zz-new\ndescription: Use when new.\ninvocation: user-only\n---\n\n# New\n');
      const manifest = await fs.readJson(path.join(registry, 'bundles.json'));
      manifest.bundles[BUNDLE].skills.push('zz-new');
      await fs.writeJson(path.join(registry, 'bundles.json'), manifest, { spaces: 2 });
    });
    await edit(ROLE);
    const result = await stopThenRun();
    expect(result.skipped).toEqual([]);
    expect((result.projections ?? []).flatMap(projection => projection.warnings).filter(line => line.includes('User modifications'))).toEqual([]);
  });

  it('an edit of the user stops the command before its first write, and is still held the next time', async () => {
    add('-t', 'claude,agents', '--allow-tba-hosts');
    const older = await fakeOlderRelease('.agents/agents-universe.json', '.agents');
    const store = older.filter(rel => rel.startsWith('.agents/agents/'));
    const held = store.at(-1)!;
    const mine = await edit(held);
    const before = await fs.readJson(path.join(dir, '.agents/agents-universe.json'));
    const other = await read(store[0]!);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = spawn(['add', BUNDLE, '-y', '--copy', '-t', 'claude,agents', '--allow-tba-hosts']);
      expect(res.status).toBe(1);
      expect(res.output).toMatch(/This file has user modifications:[^]*nothing was changed/);
      expect(res.output).toContain(held);
    }
    expect(await fs.readJson(path.join(dir, '.agents/agents-universe.json'))).toEqual(before);
    expect(await read(store[0]!)).toBe(other);
    expect(await read(held)).toBe(mine);
  });

  it('a save that fails before a delete leaves the file, and remove can be run again', async () => {
    add();
    const mine = await edit(ROLE);
    const stopped = spawn(['remove', BUNDLE, '-y'], { fail: BACKUP });
    expect(stopped.status, stopped.output).toBe(1);
    expect(await read(ROLE)).toBe(mine);
    ok(['remove', BUNDLE, '-y']);
    expect((await copies()).map(copy => copy.text)).toEqual([mine]);
    expect(await fs.pathExists(path.join(dir, ROLE))).toBe(false);
  });

  it('a save of an edited old copy that fails: the record stays, and remove of the last Bundle can be run again', async () => {
    add();
    const key = 'agents/orchestrator-engineering.md';
    await oldCopy(key);
    const mine = await edit(`.claude/.agents-universe/${key}`);
    const stopped = spawn(['remove', BUNDLE, '-y'], { fail: BACKUP });
    expect(stopped.status, stopped.output).toBe(1);
    expect(await read(`.claude/.agents-universe/${key}`)).toBe(mine);
    ok(['remove', BUNDLE, '-y']);
    expect(await fs.pathExists(path.join(dir, '.claude/.agents-universe'))).toBe(false);
    expect((await copies()).map(copy => copy.text)).toEqual([mine]);
  });
});

describe('other places', () => {
  it('a move into the main library onto a file proven ours does not hide the edit that comes with it', async () => {
    add('--no-native');
    const record = await fs.readJson(path.join(dir, SIDECAR));
    const key = Object.keys(record.files).find(name => name.startsWith('agents/'))!;
    await oldCopy(key);
    await fs.outputFile(path.join(dir, '.agents', key), await read(`.claude/.agents-universe/${key}`));
    const mine = await edit(`.claude/.agents-universe/${key}`);
    ok(['add', BUNDLE, '-y', '--copy', '--force', '-t', 'claude,agents', '--allow-tba-hosts']);
    expect((await copies()).map(copy => copy.text)).toContain(mine);
  });

  it('a guard script put back after a refused move is not taken for an edit', async () => {
    add('--session-guard');
    const script = path.join(home, '.claude/hooks/agents-universe-session-guard.js');
    await fs.outputFile(script, `${EARLIER_SESSION_SCRIPTS.at(-1)}\n`);
    await fs.outputJson(path.join(home, '.claude/settings.json'), {
      hooks: { PreToolUse: [{ matcher: 'Bash|PowerShell', hooks: [{ type: 'command', command: 'node', args: [script], onFailure: 'block', timeout: 5 }] }] },
    });
    const res = ok(['update', '-y', '--session-guard', 'user']);
    expect(res.output).toContain('Session guard not moved');
    expect(await fs.pathExists(path.join(home, BACKUP))).toBe(false);
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });

  it.each([
    ['to the folder of the install', '.'],
    ['to the state folder', '.claude/.agents-universe'],
  ])('a backup folder that is a link %s is refused', async (_name, target) => {
    add();
    await edit(ROLE);
    await fs.symlink(path.join(dir, target), path.join(dir, BACKUP), 'junction');
    const res = spawn(['update', '-y']);
    expect(res.status, res.output).toBe(1);
    expect(res.output).toContain('is a link. Edited files are saved there');
    expect(await fs.pathExists(path.join(dir, '.gitignore'))).toBe(false);
  });

  // Root writes into any folder whatever its mode says, and Windows does not take a mode: there the refusal cannot be provoked.
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('a backup folder that cannot be written is refused before the first write', async () => {
    add();
    const mine = await edit(ROLE);
    await fs.ensureDir(path.join(dir, BACKUP));
    await fs.chmod(path.join(dir, BACKUP), 0o500);
    try {
      const res = spawn(['update', '-y']);
      expect(res.status, res.output).toBe(1);
      expect(res.output).toContain('cannot be written');
      expect(await read(ROLE)).toBe(mine);
    } finally {
      await fs.chmod(path.join(dir, BACKUP), 0o700);
    }
  });
});

describe('a dry run lists what the real run saves', () => {
  const same = (command: string[]): void => {
    const planned = listed(ok([...command, '--dry-run']).lines);
    const saved = listed(ok(command).lines);
    expect(saved.length).toBeGreaterThan(0);
    expect(planned).toEqual(saved);
  };

  it('the edited old copies that the last remove takes out', async () => {
    add();
    const key = 'agents/orchestrator-engineering.md';
    await oldCopy(key);
    await edit(`.claude/.agents-universe/${key}`);
    same(['remove', BUNDLE, '-y']);
  });

  it('the guard scripts of a domain install', async () => {
    ok(['add', 'domain:engineering', '-y', '--copy']);
    const hooks = (await fs.readdir(path.join(dir, '.claude/hooks'))).map(name => `.claude/hooks/${name}`);
    for (const rel of hooks) await edit(rel);
    same(['add', 'domain:engineering', '-y', '--copy', '--force']);
  });

  it.each(['agents', 'skills'])('a file of the user in place of a link in a linked main library (%s)', async (kind) => {
    ok(['add', BUNDLE, '-y', '-t', 'agents', '--allow-tba-hosts', '--no-native']);
    const folder = path.join(dir, '.agents', kind);
    let rel = '';
    for (const name of (await fs.readdir(folder)).sort()) {
      if ((await fs.lstat(path.join(folder, name))).isSymbolicLink()) { rel = `.agents/${kind}/${name}`; break; }
    }
    expect(rel).not.toBe('');
    await fs.remove(path.join(dir, rel));
    await fs.outputFile(path.join(dir, rel, ...(kind === 'skills' ? ['notes.md'] : [])), 'mine\n');
    const planned = listed(ok(['update', '-y', '--dry-run']).lines);
    const saved = listed(ok(['update', '-y']).lines);
    expect(planned).toEqual(saved);
    if (kind === 'agents') expect(saved).toEqual([rel]);
  });
});
