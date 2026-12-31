/**
 * An old install reached through a link the user set up, as dotfiles often are (ADR 0132): a whole host folder, or one kind folder in it.
 * The installer writes through such a link, so the carry-over follows it too. The result matches a fresh install into the same layout.
 * A link at an item (a file, or a Skill's folder) is what the installer itself makes: it is never read through.
 */
import { realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mapOf } from '../src/core/session-team-guard.js';
import { TEAM_GUARD_MATCHER } from '../src/core/team-guard.js';
import { add, BUNDLE, cli, emptyInstall, FORMER, formerInstall, type Install, type Kind } from './helpers/former-name.js';

const ROOT = path.join(os.tmpdir(), `agents-universe-carry-over-linked-${process.pid}`);
const at = (name: string): string => path.join(ROOT, name);

beforeEach(async () => fs.remove(ROOT));
afterEach(async () => fs.remove(ROOT));

/** Put `base/rel` in the user's own folder outside the workspace and link to it from where it was; on a fresh install it starts empty. */
async function linked(install: Install, rel: string): Promise<void> {
  const here = path.join(install.base, ...rel.split('/'));
  const there = path.join(install.root, 'dotfiles');
  if (await fs.pathExists(here)) await fs.move(here, there);
  else await fs.ensureDir(there);
  await fs.ensureDir(path.dirname(here));
  await fs.symlink(there, here, 'junction');
}

/** Every file and folder below `dir`, links followed; dates and the place of the test run are blanked. */
async function seen(install: Install): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  const places = [install.root, install.root.replaceAll('\\', '/'), JSON.stringify(install.root).slice(1, -1)];
  const walk = async (dir: string, rel: string): Promise<void> => {
    for (const name of await fs.readdir(dir)) {
      const file = path.join(dir, name);
      const key = rel ? `${rel}/${name}` : name;
      if ((await fs.stat(file)).isDirectory()) {
        out[`${key}/`] = '';
        await walk(file, key);
        continue;
      }
      let text = await fs.readFile(file, 'utf8');
      for (const place of places) text = text.split(place).join('<root>');
      text = text.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, '<date>').replace(/"handlerHash": "[0-9a-f]+"/g, '"handlerHash": "<hash>"');
      const value = name.endsWith('.json') ? JSON.parse(text) : text;
      // The order of the installed names follows what was there first (the fixtures hold one Skill), and means nothing.
      for (const names of Object.values(value?.installed ?? {})) (names as string[]).sort();
      out[key] = value;
    }
  };
  await walk(install.base, '');
  return out;
}

const files = (tree: Record<string, unknown>): string[] => Object.keys(tree).filter(key => !key.endsWith('/')).sort();

/** The linked folder lies outside the workspace and is the user's own, so the commands are told to follow it. */
const FOLLOW = ['--follow-links'];

const LAYOUTS: Array<[Kind, string]> = [
  ['claude', '.claude'],
  ['claude', '.claude/skills'],
  ['claude', '.claude/agents'],
  ['claude', '.claude/hooks'],
  ['cline', '.agents'],
  ['cline', '.cline'],
  ['agy', '.agents/skills'],
  ['global', '.claude'],
];

const LEAD = 'orchestrator-universal';
const TEAM_SCRIPT = '.claude/hooks/agents-universe-session-team-guard.js';
const OWNERS = '.claude/hooks/agents-universe-session-team-guard.owners.json';
/** What the removal of an old global install keeps: an earlier version recorded no owner, so another install may use the lead. */
const KEPT_GLOBAL = [TEAM_SCRIPT, OWNERS, '.claude/settings.json'];

/** The whole owners file of an install; it names the install by the real path of its folder. */
async function expectOwners(install: Install, unknown: string[]): Promise<void> {
  const real = await realpath(install.base);
  const folder = process.platform === 'win32' ? real.toLowerCase() : real;
  expect(await fs.readJson(path.join(install.base, OWNERS))).toEqual({ version: 1, installs: { [folder]: [LEAD] }, unknown });
}

describe.each(LAYOUTS)('an old %s install with %s linked elsewhere', (kind, rel) => {
  async function both(): Promise<{ old: Install; fresh: Install }> {
    const old = await formerInstall(at('old'), kind);
    await linked(old, rel);
    const fresh = await emptyInstall(at('fresh'), kind);
    await linked(fresh, rel);
    expect((await add(fresh, kind, BUNDLE, FOLLOW)).status).toBe(0);
    return { old, fresh };
  }

  it('is updated into what a fresh install writes there', async () => {
    const { old, fresh } = await both();

    const update = cli(old, ['update', '--all', ...FOLLOW, ...old.scope]);

    expect(update.text).not.toMatch(/Error:/);
    expect(update.status).toBe(0);
    if (kind === 'cline') {
      // Nothing writes a Cline file again, so there is no fresh install to compare with: the copies move and stay.
      expect(update.text).toContain('Cline is no longer supported');
      const moved = files(await seen(old));
      expect(moved.filter(key => FORMER.test(key))).toEqual([]);
      expect(moved.some(key => key.startsWith('.cline/'))).toBe(true);
      expect((await fs.lstat(path.join(old.base, ...rel.split('/')))).isSymbolicLink()).toBe(true);
      return;
    }
    const [after, made] = [await seen(old), await seen(fresh)];
    expect(files(after)).toEqual(files(made));
    // Skills that read what an earlier version wrote name the former places in their own text, on both sides alike.
    expect(files(after).filter(key => FORMER.test(key))).toEqual([]);
    const own = kind === 'global' ? [OWNERS] : [];
    for (const key of files(after).filter(file => !own.includes(file))) expect(after[key], key).toEqual(made[key]);
    if (kind === 'global') {
      // An earlier version recorded no owner, so another install may use the lead: the moved install holds it as unknown too.
      await expectOwners(old, [LEAD]);
      await expectOwners(fresh, []);
    }
    expect((await fs.lstat(path.join(old.base, ...rel.split('/')))).isSymbolicLink()).toBe(true);
  });

  it('is removed as completely as a fresh install there', async () => {
    const { old, fresh } = await both();
    expect(cli(fresh, ['remove', BUNDLE, '-y', ...FOLLOW, ...fresh.scope]).status).toBe(0);

    const removal = cli(old, ['remove', BUNDLE, '-y', ...FOLLOW, ...old.scope]);

    expect(removal.text).not.toMatch(/Error:/);
    expect(removal.status).toBe(0);
    const [after, made] = [await seen(old), await seen(fresh)];
    const kept = kind === 'global' ? KEPT_GLOBAL : [];
    expect(files(after)).toEqual([...files(made), ...kept].sort());
    // The link is the user's own: only what we wrote behind it goes.
    if (rel === '.claude') for (const install of [old, fresh]) expect((await fs.lstat(path.join(install.base, rel))).isSymbolicLink()).toBe(true);
    if (kind !== 'global') return;
    expect(files(after).filter(key => FORMER.test(key) || FORMER.test(JSON.stringify(after[key])))).toEqual([]);
    expect(await fs.readJson(path.join(old.base, '.claude/settings.json'))).toEqual({
      hooks: { PreToolUse: [{ matcher: TEAM_GUARD_MATCHER, hooks: [{ type: 'command', command: 'node', args: [path.join(old.base, TEAM_SCRIPT)], onFailure: 'block' }] }] },
    });
    expect(Object.keys(mapOf(await fs.readFile(path.join(old.base, TEAM_SCRIPT), 'utf8'))!)).toEqual([LEAD]);
    // The command wraps its notes in a frame: read the words only.
    expect(removal.text.replace(/[│├╮╯─]/g, ' ').replace(/\s+/g, ' '))
      .toContain(`still holds ${LEAD}: agents-universe cannot tell which installs use it (for example, an earlier version wrote it, the owners file was deleted, or it was installed while the script was edited by hand), so it never removes it by itself.`);
  });
});

describe('a link that is not the user\'s arrangement', () => {
  it('to one Skill folder is left as it is, with what it points at', async () => {
    const install = await formerInstall(at('old'), 'claude');
    const here = path.join(install.ws, '.claude/skills/handoff');
    const there = path.join(install.root, 'package', 'handoff');
    await fs.move(here, there);
    await fs.appendFile(path.join(there, 'SKILL.md'), '\nagents-united\n');
    await fs.symlink(there, here, 'junction');
    const before = await fs.readFile(path.join(there, 'SKILL.md'), 'utf8');

    const { carryOver } = await import('../src/core/carry-over.js');
    await expect(carryOver(path.join(install.ws, '.claude/.agents-united'), { force: true })).resolves.toBe(true);

    await expect(fs.readFile(path.join(there, 'SKILL.md'), 'utf8')).resolves.toBe(before);
    expect((await fs.lstat(here)).isSymbolicLink()).toBe(true);
  });

  it('from a whole kind folder into a registry is never written through', async () => {
    const install = await formerInstall(at('old'), 'claude');
    const registry = path.join(install.root, 'registry');
    await fs.outputFile(path.join(registry, 'bundles.json'), '[]');
    await fs.ensureDir(path.join(registry, 'skills'));
    const here = path.join(install.ws, '.claude/rules');
    const there = path.join(registry, 'rules');
    await fs.move(here, there);
    await fs.appendFile(path.join(there, 'git-guardrails.md'), '\nagents-united\n');
    await fs.symlink(there, here, 'junction');
    const names = (await fs.readdir(there)).sort();
    const before = await Promise.all(names.map(name => fs.readFile(path.join(there, name), 'utf8')));

    const { carryOver } = await import('../src/core/carry-over.js');
    await carryOver(path.join(install.ws, '.claude/.agents-united'), { force: true });

    expect((await fs.readdir(there)).sort()).toEqual(names);
    expect(await Promise.all(names.map(name => fs.readFile(path.join(there, name), 'utf8')))).toEqual(before);
  });
});
