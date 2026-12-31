/**
 * Installs made under the former name carry over (ADR 0132). Commands that only read change no byte; `add`, `update` and `remove` move
 * the install to the new names first; a file the user edited is never rewritten without `--force`.
 */
import os from 'node:os';
import { createHash } from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mapOf } from '../src/core/session-team-guard.js';
import { TEAM_GUARD_MATCHER } from '../src/core/team-guard.js';
import { UpdateEngine } from '../src/core/updater.js';
import { libraryText } from '../src/core/sidecar.js';
import { add, ADD_ARGS, BUNDLE, cli, emptyInstall, FORMER, formerInstall, formerLeft, paths, tree, type Install, type Kind } from './helpers/former-name.js';
import { clineInstall } from './helpers/cline-install.js';

const ROOT = path.join(os.tmpdir(), `agents-universe-carry-over-${process.pid}`);
const KINDS: Kind[] = ['claude', 'cline', 'agy', 'global'];
const at = (name: string): string => path.join(ROOT, name);

beforeEach(async () => fs.remove(ROOT));
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(ROOT);
});

/** A fresh install under the new name, made with the options of the old one. */
async function freshInstall(name: string, kind: Kind): Promise<Install> {
  const install = await emptyInstall(at(name), kind);
  expect((await add(install, kind)).status).toBe(0);
  return install;
}

const ROLE = '.claude/agents/orchestrator-universal.md';
const SESSION_SCRIPT = '.claude/hooks/agents-united-session-guard.js';

const LEAD = 'orchestrator-universal';
const TEAM_SCRIPT = '.claude/hooks/agents-universe-session-team-guard.js';
/** What the removal of an old global install keeps: an earlier version recorded no owner, so another install may use the lead. */
const KEPT_GLOBAL = [TEAM_SCRIPT, '.claude/hooks/agents-universe-session-team-guard.owners.json', '.claude/settings.json'].map((file) => `home/${file}`);

/** The kept files hold the team guard of that one lead and nothing else, and the command says why it is still there. */
async function expectKeptTeamGuard(home: string, output: string): Promise<void> {
  expect(await fs.readJson(path.join(home, '.claude/settings.json'))).toEqual({
    hooks: { PreToolUse: [{ matcher: TEAM_GUARD_MATCHER, hooks: [{ type: 'command', command: 'node', args: [path.join(home, TEAM_SCRIPT)], onFailure: 'block' }] }] },
  });
  expect(Object.keys(mapOf(await fs.readFile(path.join(home, TEAM_SCRIPT), 'utf8'))!)).toEqual([LEAD]);
  // The command wraps its notes in a frame: read the words only.
  expect(output.replace(/[│├╮╯─]/g, ' ').replace(/\s+/g, ' '))
    .toContain(`still holds ${LEAD}: agents-universe cannot tell which installs use it (for example, an earlier version wrote it, the owners file was deleted, or it was installed while the script was edited by hand), so it never removes it by itself.`);
}

describe.each(KINDS)('an old %s install', (kind) => {
  it('is read, reported in one line and left byte for byte as it was', async () => {
    const install = await formerInstall(at('old'), kind);
    const before = await tree(install.root);

    const doctor = cli(install, ['doctor'], install.base);
    expect(doctor.status).toBe(0);
    const lines = doctor.text.split('\n').filter((line) => line.includes('agents-united'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('agents update');
    expect(doctor.text).not.toContain('No agents or bundles installed');
    expect(cli(install, ['update', '--all', '--dry-run', ...install.scope]).status).toBe(0);
    expect(cli(install, ['remove', BUNDLE, '--dry-run', ...install.scope]).status).toBe(0);
    expect(cli(install, ['list']).status).toBe(0);
    // A Cline install is no longer added to or started: both are refused, and like every read they change nothing.
    const ended = kind === 'cline' ? 1 : 0;
    expect(cli(install, ['add', 'universal-skills', '-y', '--copy', '--dry-run', '--allow-missing-prereqs', ...ADD_ARGS[kind]]).status).toBe(ended);
    const start = cli(install, ['start', BUNDLE, '--dry-run', ...install.scope]);
    expect(start.status, start.text).toBe(ended);
    if (kind !== 'agy') expect(start.text).not.toContain('not projected');

    const after = await tree(install.root);
    after.delete('home/.cline/cli-node-extra-ca-certs.pem'); // the Cline executable's own file, written when `start` asks it what it can do
    expect(after).toEqual(before);
  });
});

// Nothing writes a Cline file again, so a Cline install has no fresh install to compare with: its update and removal are tested below.
describe.each(KINDS.filter((kind) => kind !== 'cline'))('an old %s install', (kind) => {
  it('is updated into what a fresh install writes, and a second update finds nothing to move', async () => {
    const install = await formerInstall(at('old'), kind);
    const fresh = await freshInstall('fresh', kind);
    // The old sidecar can hold empty folders that no record names; a fixture in git cannot, so one is made here.
    if (kind === 'claude') await fs.ensureDir(path.join(install.ws, '.claude/.agents-united/workflows'));

    const update = cli(install, ['update', '--all', ...install.scope]);
    expect(update.text).not.toMatch(/Error:/);
    expect(update.status).toBe(0);
    expect(await formerLeft(install.root)).toEqual([]);
    expect(await fs.pathExists(path.join(install.base, '.claude/.agents-united'))).toBe(false);
    expect(await paths(install.root)).toEqual(await paths(fresh.root));
    expect(cli(install, ['doctor'], install.base).status).toBe(0);
    // ADR 0136: the old team guard held no `Workflow` call. It is ours, so it ends in the present form and is never listed as edited.
    if (kind === 'claude' || kind === 'global') {
      expect(update.text).not.toMatch(/by hand/);
      for (const rel of ['.claude/hooks/agents-universe-session-team-guard.js', '.claude/hooks/agents-universe-team-guard.js']) {
        expect(await fs.readFile(path.join(install.base, rel), 'utf8').catch(() => 'absent'), rel)
          .toBe(await fs.readFile(path.join(fresh.base, rel), 'utf8').catch(() => 'absent'));
      }
      expect(await fs.readFile(path.join(install.base, '.claude/settings.json'), 'utf8')).toContain('"Agent|Task|Workflow"');
      expect(await fs.readFile(path.join(install.base, '.claude/settings.json'), 'utf8')).not.toContain('"Agent|Task"');
    }

    const after = await paths(install.root);
    const again = cli(install, ['update', '--all', ...install.scope]);
    expect(again.status).toBe(0);
    expect(again.text).not.toMatch(FORMER);
    expect(await paths(install.root)).toEqual(after);
  });

  it('is removed as completely as a fresh install', async () => {
    const install = await formerInstall(at('old'), kind);
    const fresh = await freshInstall('fresh', kind);
    expect(cli(fresh, ['remove', BUNDLE, '-y', ...fresh.scope]).status).toBe(0);

    const removal = cli(install, ['remove', BUNDLE, '-y', ...install.scope]);
    expect(removal.text).not.toMatch(/Error:/);
    expect(removal.status).toBe(0);
    expect(await formerLeft(install.root)).toEqual([]);
    const kept = kind === 'global' ? KEPT_GLOBAL : [];
    expect(await paths(install.root)).toEqual([...await paths(fresh.root), ...kept].sort());
    if (kind === 'global') await expectKeptTeamGuard(install.home, removal.text);
  });
});

describe('the command line update of an old Cline install', () => {
  it('is removed completely by its record, without an update first', async () => {
    const install = await formerInstall(at('old'), 'cline');
    const removal = cli(install, ['remove', BUNDLE, '-y']);
    expect(removal.status, removal.text).toBe(0);
    expect(removal.text).not.toMatch(/Error:/);
    expect(await formerLeft(install.root)).toEqual([]);
    expect((await paths(install.ws)).filter(file => file !== '.agents/agents-universe.json')).toEqual([]);
  });

  it('exits 0, says that Cline is no longer supported, moves the names, leaves the Cline copies, and the named removal takes them', async () => {
    const install = await formerInstall(at('old'), 'cline');
    const cline = async (): Promise<Map<string, string>> => new Map([...await tree(path.join(install.ws, '.cline'))]);
    const before = await cline();

    const update = cli(install, ['update', '--all']);
    expect(update.status, update.text).toBe(0);
    expect(update.text).toContain('Cline is no longer supported');
    expect(update.text).toContain(`Its copies of ${BUNDLE} were left as they are.`);
    expect(update.text).toContain(`Remove that install with: agents remove ${BUNDLE}`);
    expect(update.text).toContain(`That removes ${BUNDLE} for every harness of the same install.`);
    expect(await formerLeft(install.root)).toEqual([]);
    const after = await cline();
    expect([...after.keys()].sort()).toEqual([...before.keys()].map((file) => file.replace('agents-united', 'agents-universe')).sort());
    for (const [file, text] of before) {
      // Only the name in the text moves: the copy is not rendered again.
      expect(after.get(file.replace('agents-united', 'agents-universe'))!.split('\n')).toHaveLength(text.split('\n').length);
    }

    expect(cli(install, ['doctor']).status).toBe(0);
    const again = cli(install, ['update', '--all']);
    expect(again.status).toBe(0);
    expect(again.text).not.toMatch(FORMER);
    expect(await cline()).toEqual(after);

    expect(cli(install, ['remove', BUNDLE, '-y']).status).toBe(0);
    expect(await tree(path.join(install.ws, '.cline'))).toEqual(new Map());
  });
});

// The default install method links into the package, so removing the old package first (as the README says) leaves links with no target.
describe('an old install whose links point into a package that is gone', () => {
  it('is still reported by doctor, and update writes it again', async () => {
    const install = await formerInstall(at('old'), 'agy');
    const agent = path.join(install.ws, '.agents/agents/orchestrator-universal.md');
    await fs.remove(agent);
    await fs.symlink(path.join(install.root, 'removed-package', 'orchestrator-universal.md'), agent, 'file');

    const doctor = cli(install, ['doctor']);
    expect(doctor.text).not.toContain('ENOENT');
    expect(doctor.text).toContain('agents update');
    expect(doctor.text).toContain('orchestrator-universal.md cannot be read');

    expect(cli(install, ['update', '--all']).status).toBe(0);
    await expect(fs.readFile(agent, 'utf8')).resolves.toContain('orchestrator-universal');
  });
});

describe('the update menu', () => {
  it('counts an old install as one to update, so that it is offered even when its versions are current', async () => {
    const install = await formerInstall(at('old'), 'claude');
    vi.spyOn(process, 'cwd').mockReturnValue(install.ws);
    vi.spyOn(os, 'homedir').mockReturnValue(install.home);
    const report = await new UpdateEngine().checkUpdates();
    expect(report.items.map((item) => [item.record.name, item.hasUpdate, item.reason])).toEqual([[BUNDLE, true, expect.stringContaining('agents-united')]]);
  });
});

describe('a bundle added to an old install', () => {
  it.each(['claude', 'cline'] as Kind[])('moves the %s install first', async (kind) => {
    const install = await formerInstall(at('old'), kind);
    const added = await add(install, kind, 'universal-skills');
    expect(added.text).not.toMatch(/Error:/);
    expect(added.status).toBe(0);
    expect(await formerLeft(install.root)).toEqual([]);
    expect(cli(install, ['doctor']).status).toBe(0);
  });
});

describe('a file the user edited', () => {
  it.each([ROLE, SESSION_SCRIPT, '.claude/hooks/agents-united-guard.js'])('%s stays, and nothing else is moved without --force', async (file) => {
    const install = await formerInstall(at('old'), 'claude');
    await fs.appendFile(path.join(install.ws, file), '\n// my note\n');
    const before = await tree(install.root);

    for (const args of [['update', '--all'], ['remove', BUNDLE, '-y'], ['add', 'universal-skills', '-y', '--copy', '-t', 'claude', '--allow-missing-prereqs']]) {
      const run = cli(install, args);
      expect(run.text).toContain(file);
      expect(run.text).toContain('--force');
      expect(await tree(install.root)).toEqual(before);
    }

    const forced = cli(install, ['update', '--all', '--force']);
    expect(forced.status).toBe(0);
    // The edited file was saved first, under the path it had; nothing else of the former name is left.
    const [run] = (await fs.readdir(path.join(install.ws, '.agents-universe-backup'))).filter(name => name !== '.gitignore');
    await expect(fs.readFile(path.join(install.ws, '.agents-universe-backup', run!, file), 'utf8')).resolves.toContain('// my note');
    expect((await formerLeft(install.root)).filter(left => !left.includes('.agents-universe-backup/'))).toEqual([]);
  });

  it('an edited Skill in the old private folder is not lost when an add moves it into .agents/ too', async () => {
    const install = await formerInstall(at('old'), 'claude');
    const lock = await fs.readJson(path.join(install.ws, '.claude/.agents-united/agents-united.json'));
    const key = Object.keys(lock.files).find(name => name.endsWith('/SKILL.md'))!;
    await fs.appendFile(path.join(install.ws, '.claude/.agents-united', key), '\nmy note\n');
    const before = await tree(install.root);
    const run = cli(install, ['add', BUNDLE, '-y', '-t', 'claude', '--canonical-store', '--allow-missing-prereqs']);
    expect(run.status, run.text).toBe(1);
    expect(run.text).toContain(`.claude/.agents-united/${key}`);
    expect(await tree(install.root)).toEqual(before);
  });

  it('a session guard entry changed by hand stops the carry-over too', async () => {
    const install = await formerInstall(at('old'), 'claude');
    const settings = path.join(install.ws, '.claude/settings.json');
    const value = await fs.readJson(settings);
    value.hooks.PreToolUse[0].hooks[0].timeout = 5;
    await fs.writeJson(settings, value, { spaces: 2 });
    const before = await tree(install.root);

    const run = cli(install, ['update', '--all']);
    expect(run.text).toContain('settings.json');
    expect(await tree(install.root)).toEqual(before);
  });

  it('a file of the user inside the old state folder is never deleted', async () => {
    const install = await formerInstall(at('old'), 'claude');
    const own = path.join(install.ws, '.claude/.agents-united/my-notes.md');
    await fs.writeFile(own, 'mine\n');
    expect(cli(install, ['update', '--all']).status).toBe(0);
    expect(cli(install, ['remove', BUNDLE, '-y']).status).toBe(0);
    expect(await fs.readFile(own, 'utf8')).toBe('mine\n');
  });
});

describe('an old and a new install side by side', () => {
  it('works on the new one, reports the old one and leaves it alone', async () => {
    const install = await clineInstall(at('both'), 'only');
    const oldLock = path.join(install.ws, '.agents/agents-united.json');
    await fs.copy(path.resolve('tests/fixtures/former-name/cline/ws/.agents/agents-united.json'), oldLock);
    const before = await fs.readFile(oldLock, 'utf8');

    const doctor = cli(install, ['doctor']);
    expect(doctor.text).toContain('agents-united.json');
    expect(cli(install, ['update', '--all']).status).toBe(0);
    expect(await fs.readFile(oldLock, 'utf8')).toBe(before);
  });
});

/**
 * The factory is far larger than a fixture should be, so this install is made by the current version and then put into the former
 * spelling: names, markers, guard file names and recorded hashes.
 */
describe('an agent-factory install made under the former name', () => {
  const former = (text: string): string => text.replaceAll('agents-universe', 'agents-united').replaceAll('Agents Universe', 'Agents United');

  async function intoFormer(ws: string): Promise<void> {
    const sidecar = path.join(ws, '.claude/.agents-universe');
    const lock = await fs.readJson(path.join(sidecar, 'agents-universe.json'));
    const records: Array<[string, Record<string, { hash?: string }>]> = [[sidecar, lock.files], [ws, lock.projections]];
    for (const [base, entries] of records) {
      for (const [key, record] of Object.entries(entries)) {
        const file = path.join(base, key);
        // An earlier release kept a copy of each of these beside the record (ADR 0153).
        if (base === sidecar && !await fs.pathExists(file)) await fs.outputFile(file, (await libraryText(path.resolve('registry'), key))!);
        const text = former(await fs.readFile(file, 'utf8'));
        await fs.remove(file);
        await fs.outputFile(path.join(base, former(key)), text);
        record.hash = `sha256:${createHash('sha256').update(text).digest('hex')}`;
      }
    }
    lock.files = Object.fromEntries(Object.entries(lock.files).map(([key, record]) => [former(key), record]));
    lock.projections = Object.fromEntries(Object.entries(lock.projections).map(([key, record]) => [former(key), record]));
    await fs.remove(path.join(sidecar, 'agents-universe.json'));
    await fs.outputFile(path.join(sidecar, 'agents-united.json'), former(JSON.stringify(lock, null, 2)));
    await fs.rename(sidecar, path.join(ws, '.claude/.agents-united'));
  }

  it('starts before and after it is moved, and the move leaves no former name in a file name', async () => {
    const install = await emptyInstall(at('factory'), 'claude');
    const added = cli(install, ['add', 'agent-factory', '-y', '--copy', '-t', 'claude', '--native', '--allow-missing-prereqs', '--allow-under-construction']);
    expect(added.status, added.text).toBe(0);
    await intoFormer(install.ws);

    const before = cli(install, ['start', 'agent-factory', '--dry-run']);
    expect(before.status, before.text).toBe(0);

    expect(cli(install, ['update', '--all']).status).toBe(0);
    expect((await paths(install.root)).filter((file) => FORMER.test(file))).toEqual([]);
    const after = cli(install, ['start', 'agent-factory', '--dry-run']);
    expect(after.status, after.text).toBe(0);
  });
});
