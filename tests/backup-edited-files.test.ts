/**
 * No command of the tool loses text that a user edited in a managed file: it is saved under `.agents-universe-backup/<run>/` before the
 * file is written over or deleted. The commands run as the user runs them (the built CLI), in a temporary folder with a temporary home.
 */
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupRun } from '../src/core/backup.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { FORMER_LOCKFILE } from '../src/core/former-name.js';
import { formerInstall } from './helpers/former-name.js';

const builtCli = path.resolve('dist/cli.js');
const BUNDLE = 'software-engineering';
const BACKUP = '.agents-universe-backup';
const SIDECAR = '.claude/.agents-universe/agents-universe.json';
const ROLE = '.claude/agents/code-reviewer.md';
const MINE = '\nMy own rule: keep this line.\n';
const RUN_NAME = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ(-\d+)?$/;

let root = '';
let dir = '';
let home = '';

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-backup-')));
  dir = path.join(root, 'ws');
  home = path.join(root, 'home');
  await fs.ensureDir(dir);
  await fs.ensureDir(home);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(root);
});

const FAILING_WRITES = `import fs from 'node:fs';
for (const name of ['writeFile', 'copyFile', 'open']) {
  const real = fs[name];
  fs[name] = (...args) => {
    const target = name === 'copyFile' ? args[1] : args[0];
    const writes = name !== 'open' || !['r', undefined].includes(args[1]);
    if (writes && String(target) === process.env.AU_FAIL) return args.at(-1)(Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' }));
    return real(...args);
  };
}`;
const run = (...args: string[]): ReturnType<typeof runWith> => runWith({}, ...args);
/** With `AU_FAIL`, every write to that path fails inside the built CLI. */
function runWith(extra: NodeJS.ProcessEnv, ...args: string[]): { status: number | null; output: string; lines: string[] } {
  const hook = `data:text/javascript,${encodeURIComponent(FAILING_WRITES)}`;
  const res = spawnSync(process.execPath, [...(extra.AU_FAIL ? ['--import', hook] : []), builtCli, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CI: 'true', ...extra } });
  // eslint-disable-next-line no-control-regex
  const plain = `${res.stdout}\n${res.stderr}`.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  return { status: res.status, output: plain.replace(/[│├╮╯╰╭─|+]/g, ' ').replace(/\s+/g, ' '), lines: plain.split('\n') };
}
function ok(...args: string[]): ReturnType<typeof run> {
  const res = run(...args);
  expect(res.status, res.output).toBe(0);
  return res;
}
const add = (...extra: string[]): ReturnType<typeof run> => ok('add', BUNDLE, '-y', '--copy', ...extra);

const read = (rel: string, base = dir): Promise<string> => fs.readFile(path.join(base, rel), 'utf8');
const lock = (rel = SIDECAR, base = dir): Promise<any> => fs.readJson(path.join(base, rel));
const edit = async (rel: string, base = dir): Promise<string> => {
  const text = `${await read(rel, base)}${MINE}`;
  await fs.writeFile(path.join(base, rel), text);
  return text;
};
/** Without the managed marker an update holds the file. */
const takeOver = async (rel: string): Promise<string> => {
  const text = `My own file.\n`;
  await fs.writeFile(path.join(dir, rel), text);
  return text;
};
const runs = async (base = dir): Promise<string[]> =>
  (await fs.readdir(path.join(base, BACKUP)).catch(() => [] as string[])).filter(name => name !== '.gitignore').sort();
/** Every saved copy, by the path it was saved from. */
async function copies(base = dir): Promise<Record<string, string[]>> {
  const found: Record<string, string[]> = {};
  const walk = async (folder: string, rel: string): Promise<void> => {
    for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path.join(folder, entry.name), child);
      else (found[child] ??= []).push(await fs.readFile(path.join(folder, entry.name), 'utf8'));
    }
  };
  for (const name of await runs(base)) await walk(path.join(base, BACKUP, name), '');
  return found;
}
/** The names and bytes of everything below a folder. */
async function snapshot(folder: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const walk = async (rel: string): Promise<void> => {
    for (const entry of await fs.readdir(path.join(folder, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name);
      if (entry.isDirectory()) await walk(child);
      else out[child] = entry.isSymbolicLink() ? `-> ${await fs.readlink(path.join(folder, child))}` : await fs.readFile(path.join(folder, child), 'base64');
    }
  };
  await walk('');
  return out;
}

describe('an edit that leaves the managed marker is saved before the file is replaced or deleted', () => {
  it.each([
    ['update', ['update', '-y']],
    ['add again', ['add', BUNDLE, '-y', '--copy']],
    ['update --no-native', ['update', '-y', '--no-native']],
    ['init again', ['init', '--copy']],
  ])('%s', async (_name, command) => {
    add();
    const shipped = await read(ROLE);
    const mine = await edit(ROLE);
    const res = ok(...command);
    expect(await copies()).toEqual({ [ROLE]: [mine] });
    expect(await read(ROLE)).not.toContain('My own rule');
    if (!command.includes('--no-native')) expect(await read(ROLE)).toBe(shipped);
    const [name] = await runs();
    expect(name).toMatch(RUN_NAME);
    expect(await read(`${BACKUP}/.gitignore`)).toBe('*\n');
    expect(res.lines).toContain(`  ${ROLE}`);
    expect(res.lines).toContain(`    saved as ${BACKUP}/${name}/${ROLE}`);
    expect(res.output).toContain('A change that should last belongs in a file under a name of your own.');
  });

  it('update --native, back from translated copies', async () => {
    add('--no-native');
    const mine = await edit(ROLE);
    ok('update', '-y', '--native');
    expect(await copies()).toEqual({ [ROLE]: [mine] });
    expect(await read(ROLE)).not.toContain('My own rule');
  });

  it('remove', async () => {
    add();
    const mine = await edit(ROLE);
    ok('remove', BUNDLE, '-y');
    expect(await fs.pathExists(path.join(dir, ROLE))).toBe(false);
    expect(await copies()).toEqual({ [ROLE]: [mine] });
    // The folder is not part of the install record, which is gone with the last bundle.
    expect(await fs.pathExists(path.join(dir, '.claude/.agents-universe'))).toBe(false);
  });

  it('a .gitignore that is there is never changed, and earlier copies stay', async () => {
    add();
    const first = await edit(ROLE);
    ok('update', '-y');
    await fs.writeFile(path.join(dir, BACKUP, '.gitignore'), 'mine\n');
    await fs.writeFile(path.join(dir, ROLE), `${await read(ROLE)}second\n`);
    const second = await read(ROLE);
    ok('update', '-y');
    expect(await read(`${BACKUP}/.gitignore`)).toBe('mine\n');
    expect(await runs()).toHaveLength(2);
    expect((await copies())[ROLE].sort()).toEqual([first, second].sort());
  });

  it('a home install saves below the home folder and says so in full', async () => {
    add('-g');
    const mine = await edit(ROLE, home);
    const res = ok('update', '-y', '-g');
    expect(await copies(home)).toEqual({ [ROLE]: [mine] });
    expect(await runs()).toEqual([]);
    expect(res.lines).toContain(`  ${path.join(home, ROLE)}`);
  });

  it('a guard script', async () => {
    add();
    const script = '.claude/hooks/agents-universe-guard.js';
    const mine = await edit(script);
    ok('update', '-y');
    expect(await copies()).toEqual({ [script]: [mine] });
  });

  it('a session guard script that was edited is not written over or deleted', async () => {
    add('--session-guard');
    const script = '.claude/hooks/agents-universe-session-guard.js';
    const mine = await edit(script);
    ok('update', '-y');
    ok('remove', BUNDLE, '-y');
    expect(await read(script)).toBe(mine);
    expect(await runs()).toEqual([]);
  });

  it('a file of the main library, under remove --force and update --force', async () => {
    add('-t', 'claude,agents', '--allow-tba-hosts', '--no-native');
    const store = '.agents/agents/subagent-code-reviewer.md';
    const stored = (await fs.pathExists(path.join(dir, store))) ? store : `.agents/agents/${(await fs.readdir(path.join(dir, '.agents/agents')))[0]}`;
    const mine = await edit(stored);
    expect(run('update', '-y').output).toContain('User modifications detected');
    expect(await runs()).toEqual([]);
    ok('update', '-y', '--force');
    expect(await copies()).toEqual({ [stored]: [mine] });
    await fs.remove(path.join(dir, BACKUP));
    const again = await edit(stored);
    ok('remove', BUNDLE, '-y', '--force');
    expect(await copies()).toEqual({ [stored]: [again] });
  });

  it('two bundles that share the edited file: saved once, with the user text', async () => {
    add();
    ok('add', 'universal-orchestration', '-y', '--copy');
    const shared = Object.entries((await lock()).projections as Record<string, { owners: string[] }>)
      .find(([rel, record]) => record.owners.length > 1 && rel.endsWith('SKILL.md'))![0];
    const mine = await edit(shared);
    const res = ok('update', '--all', '-y');
    expect(await copies()).toEqual({ [shared]: [mine] });
    expect(res.lines.filter(line => line === `  ${shared}`)).toHaveLength(1);
  });
});

describe('what was held stays held, and --force saves it', () => {
  it('a file without the marker is kept without --force and saved with it', async () => {
    add();
    const mine = await takeOver(ROLE);
    expect(ok('update', '-y').output).toContain('Your version is saved under .agents-universe-backup/ first.');
    expect(await read(ROLE)).toBe(mine);
    expect(await runs()).toEqual([]);
    expect(run('remove', BUNDLE, '-y').output).toContain('Use --force to remove. Your version is saved under .agents-universe-backup/ first.');
    expect(await read(ROLE)).toBe(mine);
    ok('update', '-y', '--force');
    expect(await copies()).toEqual({ [ROLE]: [mine] });
  });

  it('a switch names the held files and says --force saves them', async () => {
    add();
    await takeOver(ROLE);
    const res = run('update', '-y', '--no-native');
    expect(res.status).toBe(1);
    expect(res.output).toContain('Your version is saved under .agents-universe-backup/ first.');
    expect(await runs()).toEqual([]);
  });

  it.each([['remove', ['remove', BUNDLE, '-y', '--force']], ['add --force', ['add', BUNDLE, '-y', '--copy', '--force']]])('%s', async (_name, command) => {
    add();
    const mine = await takeOver(ROLE);
    ok(...command);
    expect(await copies()).toEqual({ [ROLE]: [mine] });
  });

  it('a file of the user in a Skill folder: add --force deletes the folder, so it is saved first; remove leaves it', async () => {
    add('-t', 'claude,agents', '--allow-tba-hosts');
    const skill = (await fs.readdir(path.join(dir, '.agents/skills'))).sort()[0];
    const extra = `.agents/skills/${skill}/my-notes.md`;
    await fs.writeFile(path.join(dir, extra), 'notes\n');
    ok('add', BUNDLE, '-y', '--copy', '-t', 'claude,agents', '--allow-tba-hosts', '--force');
    expect(await copies()).toEqual({ [extra]: ['notes\n'] });
    await fs.remove(path.join(dir, BACKUP));
    await fs.writeFile(path.join(dir, extra), 'notes again\n');
    ok('remove', BUNDLE, '-y');
    expect(await read(extra)).toBe('notes again\n');
    expect(await runs()).toEqual([]);
  });
});

describe('nothing is saved, and nothing is said, when nothing was edited', () => {
  it('add, add of another bundle, update, a switch both ways and remove of everything', async () => {
    const outputs = [
      add(),
      ok('add', 'universal-orchestration', '-y', '--copy'),
      add(),
      ok('update', '--all', '-y'),
      ok('update', '-y', '--no-native'),
      ok('update', '-y', '--native'),
      ok('remove', 'universal-orchestration', '-y'),
      ok('remove', BUNDLE, '-y'),
    ];
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
    for (const res of outputs) expect(res.output).not.toContain(BACKUP);
  });

  it('a main library install with the root AGENTS.md and translated copies of other harnesses', async () => {
    const targets = ['-t', 'claude,agents,codex,cursor', '--allow-tba-hosts', '--no-native'];
    add(...targets);
    const recorded = await lock('.agents/agents-universe.json');
    expect(recorded.writtenHashes['AGENTS.md']).toMatch(/^sha256:/);
    ok('add', 'universal-orchestration', '-y', '--copy', ...targets);
    ok('update', '--all', '-y');
    ok('remove', 'universal-orchestration', '-y');
    ok('remove', BUNDLE, '-y');
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });

  it('an update to other shipped text', async () => {
    const registry = path.join(root, 'registry');
    await fs.copy(path.resolve('registry'), registry);
    const install = (): Promise<unknown> => new InstallEngine(new RegistryResolver(registry)).install(BUNDLE, {
      scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['claude', 'codex', 'cursor'], targetDir: path.join(dir, '.agents'), force: true, keepEdited: true,
    });
    await install();
    for (const folder of ['agents', 'rules']) {
      for (const name of await fs.readdir(path.join(registry, folder))) {
        if (name.endsWith('.md')) await fs.appendFile(path.join(registry, folder, name), '\nA new shipped line.\n');
      }
    }
    for (const name of await fs.readdir(path.join(registry, 'skills'))) await fs.appendFile(path.join(registry, 'skills', name, 'SKILL.md'), '\nA new shipped line.\n').catch(() => undefined);
    const backups = new BackupRun();
    await backups.run(install);
    expect(await read('.claude/agents/code-reviewer.md')).toContain('A new shipped line.');
    expect(backups.saved).toEqual([]);
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });

  it('only the line endings differ', async () => {
    add();
    await fs.writeFile(path.join(dir, ROLE), (await read(ROLE)).replace(/\n/g, '\r\n'));
    ok('update', '-y');
    ok('add', BUNDLE, '-y', '--copy', '--force');
    await fs.writeFile(path.join(dir, ROLE), (await read(ROLE)).replace(/\n/g, '\r\n'));
    ok('remove', BUNDLE, '-y', '--force');
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });

  const addWithStore = async (): Promise<string> => {
    add('-t', 'claude,agents', '--allow-tba-hosts', '--no-native');
    return `.agents/agents/${(await fs.readdir(path.join(dir, '.agents/agents'))).sort()[0]}`;
  };

  it('only the line endings of a main-library copy differ: the bundle is updated and removed as unedited, and nothing is saved', async () => {
    const store = await addWithStore();
    await fs.writeFile(path.join(dir, store), (await read(store)).replace(/\n/g, '\r\n'));
    expect(ok('update', '-y').output).not.toContain('User modifications detected');
    await fs.writeFile(path.join(dir, store), (await read(store)).replace(/\r?\n/g, '\r\n'));
    expect(ok('remove', BUNDLE, '-y').output).not.toContain('Use --force to remove.');
    expect(await fs.pathExists(path.join(dir, store))).toBe(false);
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });

  it('a text change in a main-library copy is still held when the line endings differ too', async () => {
    const store = await addWithStore();
    await fs.writeFile(path.join(dir, store), `${await read(store)}\nA line of mine.\n`.replace(/\n/g, '\r\n'));
    const mine = await read(store);
    expect(ok('update', '-y').output).toContain('User modifications detected');
    expect(run('remove', BUNDLE, '-y').output).toContain('Use --force to remove.');
    expect(await read(store)).toBe(mine);
  });

  it('a link at the item is only unlinked, and its target is not touched', async () => {
    add();
    const target = path.join(dir, 'notes.md');
    await fs.writeFile(target, 'mine\n');
    await fs.remove(path.join(dir, ROLE));
    await fs.symlink(target, path.join(dir, ROLE));
    ok('update', '-y', '--force');
    expect(await read('notes.md')).toBe('mine\n');
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });
});

describe('a dry run writes nothing and lists what would be saved', () => {
  it.each([
    ['update', ['update', '-y', '--dry-run']],
    ['switch', ['update', '-y', '--no-native', '--dry-run']],
    ['add', ['add', BUNDLE, '-y', '--copy', '--dry-run']],
    ['remove', ['remove', BUNDLE, '-y', '--dry-run']],
  ])('%s', async (_name, command) => {
    add();
    await edit(ROLE);
    const before = await snapshot(dir);
    const res = ok(...command);
    expect(await snapshot(dir)).toEqual(before);
    expect(res.output).toContain('would save each one before it replaces or deletes it (dry run, nothing was written)');
    expect(res.lines).toContain(`  ${ROLE}`);
    expect(res.lines.filter(line => line.startsWith('  .')).length).toBe(1);
  });

  it('lists a held file only under --force, and nothing for an install nobody edited', async () => {
    add();
    expect(ok('update', '-y', '--dry-run').output).not.toContain(BACKUP);
    expect(ok('remove', BUNDLE, '-y', '--dry-run').output).not.toContain(BACKUP);
    await takeOver(ROLE);
    expect(ok('update', '-y', '--dry-run').output).not.toContain('would save each one');
    expect(ok('update', '-y', '--dry-run', '--force').lines).toContain(`  ${ROLE}`);
    expect(await fs.pathExists(path.join(dir, BACKUP))).toBe(false);
  });
});

describe('a save that cannot be made stops the command before it loses anything', () => {
  it.each([
    ['is a file', async () => fs.writeFile(path.join(dir, BACKUP), 'x')],
    ['is a link that leads out', async () => { await fs.ensureDir(path.join(root, 'outside')); await fs.symlink(path.join(root, 'outside'), path.join(dir, BACKUP), 'junction'); }],
    ['is a link that leads nowhere', async () => fs.symlink(path.join(root, 'gone'), path.join(dir, BACKUP), 'junction')],
  ])('the backup folder %s: nothing is written', async (_name, plant) => {
    add();
    await edit(ROLE);
    await plant();
    const before = await snapshot(dir);
    for (const command of [['update', '-y'], ['update', '-y', '--follow-links'], ['add', BUNDLE, '-y', '--copy'], ['remove', BUNDLE, '-y'], ['update', '-y', '--dry-run']]) {
      const res = run(...command);
      expect(res.status, res.output).toBe(1);
      expect(res.output).toContain(BACKUP);
      expect(res.output).toContain('nothing was changed');
    }
    expect(await snapshot(dir)).toEqual(before);
    expect(await fs.pathExists(path.join(root, 'outside'))).toBe(_name === 'is a link that leads out');
    if (_name === 'is a link that leads out') expect(await fs.readdir(path.join(root, 'outside'))).toEqual([]);
  });

  it('two runs of the same second get two folders', async () => {
    add();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const names: string[] = [];
      for (let number = 0; number < 2; number += 1) {
        await edit(ROLE);
        const backups = new BackupRun();
        await backups.run(() => new InstallEngine(new RegistryResolver()).install(BUNDLE, {
          scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['claude'], targetDir: path.join(dir, '.claude/.agents-universe'),
        }));
        names.push(backups.saved[0].copy.split('/')[1]);
      }
      expect(names[1]).toBe(`${names[0]}-2`);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('around the backup folder', () => {
  it('agents doctor says a repair saves first, and takes the folder for nothing of its own', async () => {
    add();
    await edit(ROLE);
    const before = ok('doctor');
    expect(before.output).toContain('The repair writes the shipped text over your change. Your version is saved under .agents-universe-backup/ first.');
    ok('update', '-y');
    const after = run('doctor');
    expect(after.output).not.toContain(BACKUP);
    expect(run('update', '--all', '-y').output).not.toContain(BACKUP);
  });

  it('the move of an install under the former name, with --force, saves the edited file', async () => {
    const install = await formerInstall(path.join(root, 'former'), 'claude');
    const record = await fs.readJson(path.join(install.base, '.claude/.agents-united', FORMER_LOCKFILE));
    const rel = Object.keys(record.projections).find(key => key.startsWith('.claude/agents/'))!;
    const mine = await edit(rel, install.base);
    const spawn = (...args: string[]) => spawnSync(process.execPath, [builtCli, ...args], {
      cwd: install.ws, encoding: 'utf8', env: { ...process.env, HOME: install.home, USERPROFILE: install.home, CI: 'true' },
    });
    const refused = spawn('update', '-y');
    expect(refused.stdout).toContain('agents-universe-backup');
    const res = spawn('update', '-y', '--force');
    expect(res.status, res.stdout).toBe(0);
    expect((await copies(install.base))[rel]).toEqual([mine]);
    expect(Object.keys(await copies(install.base))).toEqual([rel]);
  });
});

describe('with every installed file edited, no command loses a text, and the dry run lists what the real run saves', () => {
  const OTHERS = ['-t', 'claude,agents,codex,cursor', '--allow-tba-hosts', '--no-native'];
  /** Every file a lockfile names, but the settings files that entries are merged into. */
  async function managed(): Promise<string[]> {
    const found = new Set<string>();
    for (const [state, rel] of [['.agents', '.agents/agents-universe.json'], ['.claude/.agents-universe', SIDECAR]]) {
      if (!(await fs.pathExists(path.join(dir, rel)))) continue;
      const record = await lock(rel);
      for (const key of Object.keys(record.files)) found.add(`${state}/${key}`);
      for (const key of [...Object.keys(record.projections ?? {}), ...Object.keys(record.writtenHashes ?? {})]) found.add(key);
    }
    const out: string[] = [];
    for (const rel of found) if ((await fs.lstat(path.join(dir, rel)).catch(() => null))?.isFile()) out.push(rel);
    return out;
  }

  it.each<[string, string[], string[]]>([
    ['update', [], ['update', '--all', '-y']],
    ['update --force', [], ['update', '--all', '-y', '--force']],
    ['switch', [], ['update', '--all', '-y', '--no-native', '--force']],
    ['add --force', [], ['add', BUNDLE, '-y', '--copy', '--force']],
    ['remove --force', [], ['remove', BUNDLE, '-y', '--force']],
    ['main library: update --force', OTHERS, ['update', '--all', '-y', '--force']],
    ['main library: add --force', OTHERS, ['add', BUNDLE, '-y', '--copy', '--force', ...OTHERS]],
    ['main library: remove --force', OTHERS, ['remove', BUNDLE, '-y', '--force']],
    ['Antigravity native: switch', ['-t', 'agents', '--allow-tba-hosts', '--native'], ['add', BUNDLE, '-y', '--copy', '--force', '-t', 'agents', '--allow-tba-hosts', '--no-native']],
  ])('%s', async (_name, installed, command) => {
    add(...installed);
    const mine: Record<string, string> = {};
    for (const rel of await managed()) mine[rel] = await edit(rel);
    expect(Object.keys(mine).length).toBeGreaterThan(20);
    const listed = (lines: string[]): string[] => lines.filter((line, index) => lines[index + 1]?.startsWith('    saved as ')).map(line => line.trim()).sort();
    const planned = listed(ok(...command, '--dry-run').lines);
    const saved = listed(ok(...command).lines);
    const copied = await copies();
    const lost: string[] = [];
    for (const [rel, text] of Object.entries(mine)) {
      const now = await read(rel).catch(() => undefined);
      if (now !== text && !copied[rel]?.includes(text)) lost.push(rel);
    }
    expect(lost).toEqual([]);
    expect(Object.keys(copied).sort()).toEqual(saved);
    expect(planned).toEqual(saved);
  });
});

describe('the list of saved files stands directly above the closing line, where it is still on screen', () => {
  /** What follows the block, without the empty lines of the frame. */
  const afterBlock = (lines: string[]): string[] => {
    const end = lines.findIndex(line => line.startsWith('A change that should last belongs'));
    expect(end).toBeGreaterThan(-1);
    return lines.slice(end + 1).filter(line => !/^[\s|│]*$/.test(line));
  };

  it.each<[string, string[], string]>([
    ['update --all', ['update', '--all', '-y'], 'Successfully processed update'],
    ['add again', ['add', BUNDLE, '-y', '--copy'], 'Software Engineering Team is installed.'],
    ['init again', ['init', '--copy'], 'Software Engineering Team is installed.'],
    ['remove', ['remove', BUNDLE, '-y'], `Removed "${BUNDLE}"`],
    ['a dry run of update', ['update', '--all', '-y', '--dry-run'], '[DRY RUN] Would update'],
    ['a dry run of add', ['add', BUNDLE, '-y', '--copy', '--dry-run'], '[DRY RUN] Would install'],
    ['a dry run of remove', ['remove', BUNDLE, '-y', '--dry-run'], '[DRY RUN] Would delete'],
  ])('%s', async (_name, command, closing) => {
    add();
    await edit(ROLE);
    const { lines } = ok(...command);
    expect(lines.filter(line => line.startsWith('You edited these files.'))).toHaveLength(1);
    const after = afterBlock(lines);
    expect(after).toHaveLength(1);
    expect(after[0]).toContain(closing);
  });

  it('a command that fails after a save', async () => {
    add();
    await edit(ROLE);
    // A later write that fails stops the run after the role was saved.
    const written = Object.keys((await lock()).projections);
    const later = written.filter(rel => rel.startsWith('.claude/skills/') && rel.endsWith('SKILL.md')).at(-1)!;
    expect(written.indexOf(later)).toBeGreaterThan(written.indexOf(ROLE));
    await fs.remove(path.join(dir, later));
    const res = runWith({ AU_FAIL: path.join(dir, later) }, 'add', BUNDLE, '-y', '--copy');
    expect(res.status, res.output).toBe(1);
    const after = afterBlock(res.lines);
    expect(after).toHaveLength(1);
    expect(after[0]).toContain('Error:');
  });
});
