import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CODEX_GUARD_FILE, CODEX_GUARD_HOOK, CODEX_HOOKS_FILE, everySessionOf } from '../src/core/codex-guard-entry.js';
import { codexConfigHooks, inspectCodexGuard, planCodexGuard, planCodexGuardRemoval, readCodexPlace } from '../src/core/codex-guard-install.js';
import { assertLockfileUsable, isCodexGuardRecord, isCodexProjectionPath } from '../src/core/lockfile-check.js';
import type { CodexPlace, CodexGuardRecord } from '../src/core/types.js';

const SHIPPED = Buffer.from("const everySession=false;\n// agents-universe guard\n", 'utf8');
const ON = Buffer.from("const everySession=true;\n// agents-universe guard\n", 'utf8');
const NOTHING: CodexPlace = { kind: 'nothing' };
const LINK: CodexPlace = { kind: 'link' };
const FOLDER: CodexPlace = { kind: 'folder' };
const file = (text: string | Buffer): CodexPlace => ({ kind: 'file', bytes: Buffer.from(text) });
const NOW = '2027-01-02T00:00:00.000Z';
const sha = (bytes: Buffer): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const USER = '{\n  "hooks": {\n    "PreToolUse": [\n      {\n        "matcher": "Bash",\n        "hooks": [\n          {\n            "type": "command",\n            "command": "my-log"\n          }\n        ]\n      }\n    ]\n  }\n}\n';

type Input = Parameters<typeof planCodexGuard>[0];
const plan = (more: Partial<Input> = {}) => planCodexGuard({ shipped: SHIPPED, hooks: NOTHING, script: NOTHING, recorded: {}, now: NOW, ...more });
const written = (result: ReturnType<typeof plan>, rel: string): Buffer | undefined => result.writes.find(write => write.rel === rel)?.content;

/** What a run leaves: the input of the next one. */
function after(first: ReturnType<typeof plan>, before: { hooks?: CodexPlace; script?: CodexPlace } = {}) {
  const hooks = written(first, CODEX_HOOKS_FILE);
  const script = written(first, CODEX_GUARD_FILE);
  return {
    hooks: hooks ? file(hooks) : before.hooks ?? NOTHING,
    script: script ? file(script) : before.script ?? NOTHING,
    recorded: { entry: first.entry, guard: first.guard },
  };
}
const fresh = (more: Partial<Input> = {}) => after(plan(more), more);
const textOf = (place: CodexPlace): string => (place.kind === 'file' ? place.bytes.toString('utf8') : '');
const group = (text: string): unknown[] => (JSON.parse(text) as { hooks: { PreToolUse: unknown[] } }).hooks.PreToolUse;

describe('the plan of an install or update', () => {
  it('writes the script first and the entry second, and records both', () => {
    const result = plan();
    expect(result.writes.map(write => write.rel)).toEqual([CODEX_GUARD_FILE, CODEX_HOOKS_FILE]);
    expect(result.writes[0]!.content).toEqual(SHIPPED);
    expect(result.entry).toEqual({
      host: 'codex', kind: 'hook', canonical: 'hosts/codex/hooks/agents-universe-guard.cjs', owners: ['software-engineering'],
      hash: sha(SHIPPED), installedAt: NOW, managedMarker: false,
    });
    expect(result.guard).toMatchObject({ everySession: false, group: CODEX_GUARD_HOOK.group, hooks: { made: ['file', 'hooks', 'PreToolUse'] } });
    expect(result.definitionNew).toBe(true);
    expect(result.scriptChanged).toBe(false);
    expect([result.inTheWay, result.held, result.notes, result.deletes]).toEqual([[], [], [], []]);
  });

  it('puts our group behind the user\'s own', () => {
    const result = plan({ hooks: file(USER) });
    const text = written(result, CODEX_HOOKS_FILE)!.toString('utf8');
    expect(group(text)).toHaveLength(2);
    expect(group(text)[1]).toEqual(CODEX_GUARD_HOOK.group);
    expect(result.guard!.hooks.made).toEqual([]);
  });

  it('writes nothing a second time', () => {
    const state = fresh({ hooks: file(USER) });
    const again = plan(state);
    expect([again.writes, again.deletes, again.notes, again.inTheWay]).toEqual([[], [], [], []]);
    expect(again.entry).toEqual(state.recorded.entry);
    expect(again.guard).toEqual(state.recorded.guard);
    expect(again.definitionNew).toBe(false);
  });

  it('keeps the recorded switch, sets the asked one, and does not ask for new trust', () => {
    const on = plan({ everySession: true });
    expect(written(on, CODEX_GUARD_FILE)).toEqual(ON);
    expect(on.everySession).toBe(true);
    const state = after(on);
    expect(plan(state).writes).toEqual([]);
    expect(plan(state).everySession).toBe(true);
    const off = plan({ ...state, everySession: false });
    expect(off.writes.map(write => write.rel)).toEqual([CODEX_GUARD_FILE]);
    expect(off.guard!.everySession).toBe(false);
    expect([off.definitionNew, off.scriptChanged]).toEqual([false, true]);
  });

  it('writes a missing script again and says so', () => {
    const state = fresh();
    const result = plan({ ...state, script: NOTHING });
    expect(result.writes.map(write => write.rel)).toEqual([CODEX_GUARD_FILE]);
    expect(result.notes.join(' ')).toContain('guard script was missing');
  });

  it('brings an older script of ours up to date', () => {
    const old = Buffer.from('const everySession=false;\n// an older guard\n');
    const state = fresh({ shipped: old });
    const result = plan(state);
    expect(written(result, CODEX_GUARD_FILE)).toEqual(SHIPPED);
    expect(result.entry!.hash).toBe(sha(SHIPPED));
    expect([result.definitionNew, result.scriptChanged]).toEqual([false, true]);
  });

  it('takes a script that only changed its line endings as ours', () => {
    const state = fresh();
    const result = plan({ ...state, script: file('const everySession=false;\r\n// agents-universe guard\r\n') });
    expect(result.writes).toEqual([]);
    expect(result.entry).toEqual(state.recorded.entry);
  });

  const edited = file('const everySession=false;\n// mine now\n');

  it('names an edited script on add, and writes over it with --force', () => {
    const state = { ...fresh(), script: edited };
    expect(plan(state).inTheWay).toEqual([{ path: CODEX_GUARD_FILE, kind: 'edited' }]);
    const forced = plan({ ...state, force: true });
    expect(forced.inTheWay).toEqual([]);
    expect(written(forced, CODEX_GUARD_FILE)).toEqual(SHIPPED);
  });

  it('leaves an edited script at an update, and does not change its switch', () => {
    const state = { ...fresh(), script: edited };
    const result = plan({ ...state, keepEdited: true, force: true, everySession: true });
    expect(result.writes).toEqual([]);
    expect(result.held).toEqual([CODEX_GUARD_FILE]);
    expect(result.entry).toEqual(state.recorded.entry);
    expect(result.guard!.everySession).toBe(false);
    expect(result.notes.join(' ')).toContain('switch was not changed');
  });

  it('finds a file of the same name that is not ours in the way', () => {
    const result = plan({ script: file('// theirs\n') });
    expect(result.inTheWay).toEqual([{ path: CODEX_GUARD_FILE, kind: 'foreign' }]);
    expect(plan({ script: file('// theirs\n'), force: true }).inTheWay).toEqual([]);
  });

  it('takes a write of ours that broke off as ours', () => {
    const result = plan({ script: file(SHIPPED.subarray(0, 10)) });
    expect(written(result, CODEX_GUARD_FILE)).toEqual(SHIPPED);
  });

  // A checkout that changed the line endings, then lost its end.
  const CRLF = SHIPPED.toString('utf8').replace(/\n/g, '\r\n');
  it.each([
    ['after the first line', CRLF.slice(0, CRLF.indexOf('\n') + 1)],
    ['between CR and LF', CRLF.slice(0, CRLF.indexOf('\n'))],
    ['inside the second line', CRLF.slice(0, -6)],
  ])('takes a script with CRLF that is cut off %s as one of ours that broke off', (_what, text) => {
    const state = { ...fresh(), script: file(text) };
    expect(inspectCodexGuard({ ...state, shipped: SHIPPED }).states).toEqual(['script-unfinished']);
    expect(written(plan(state), CODEX_GUARD_FILE)).toEqual(SHIPPED);
    expect(planCodexGuardRemoval({ ...state, shipped: SHIPPED }).deletes.map(one => one.rel)).toContain(CODEX_GUARD_FILE);
  });

  it('does not take a whole script with CRLF as cut off', () => {
    const state = { ...fresh(), script: file(CRLF) };
    expect(inspectCodexGuard({ ...state, shipped: SHIPPED }).states).toEqual(['healthy']);
    expect(plan(state).writes).toEqual([]);
  });

  it('finds a folder in the place of the script or of hooks.json in the way', () => {
    expect(plan({ script: FOLDER }).inTheWay).toEqual([{ path: CODEX_GUARD_FILE, kind: 'folder' }]);
    expect(plan({ hooks: FOLDER }).inTheWay).toEqual([{ path: CODEX_HOOKS_FILE, kind: 'folder' }]);
  });

  const editedEntry = (state: ReturnType<typeof fresh>): ReturnType<typeof fresh> =>
    ({ ...state, hooks: file(textOf(state.hooks).replace('"timeout": 30', '"timeout": 3')) });

  it.each([{}, { keepEdited: true, force: true }])('leaves an edited entry and names it: %j', more => {
    const state = editedEntry(fresh({ hooks: file(USER) }));
    const result = plan({ ...state, ...more });
    expect(result.writes).toEqual([]);
    expect(result.held).toEqual([CODEX_HOOKS_FILE]);
    expect(result.guard).toEqual(state.recorded.guard);
    expect(result.definitionNew).toBe(false);
    expect(result.notes.join(' ')).toContain('-t codex --force');
  });

  it('restores an edited entry with --force, byte for byte', () => {
    const state = fresh({ hooks: file(USER) });
    const result = plan({ ...editedEntry(state), force: true });
    expect(written(result, CODEX_HOOKS_FILE)!.toString('utf8')).toBe(textOf(state.hooks));
    expect(result.definitionNew).toBe(true);
  });

  it('leaves an entry that is no longer last', () => {
    const state = fresh({ hooks: file(USER) });
    const data = JSON.parse(textOf(state.hooks));
    data.hooks.PreToolUse.reverse();
    const result = plan({ ...state, hooks: file(JSON.stringify(data)) });
    expect([result.writes, result.notes, result.held]).toEqual([[], [], []]);
  });

  it('names an entry under another event, and --force puts it back', () => {
    const state = fresh();
    const moved = file(textOf(state.hooks).replace('PreToolUse', 'PostToolUse'));
    const left = plan({ ...state, hooks: moved });
    expect(left.writes).toEqual([]);
    expect(left.notes.join(' ')).toContain('another event');
    const forced = plan({ ...state, hooks: moved, force: true });
    const data = JSON.parse(written(forced, CODEX_HOOKS_FILE)!.toString('utf8'));
    expect(data.hooks.PreToolUse).toEqual([CODEX_GUARD_HOOK.group]);
    expect(data.hooks.PostToolUse ?? []).toEqual([]);
  });

  it('names a doubled entry and leaves both', () => {
    const state = fresh();
    const data = JSON.parse(textOf(state.hooks));
    data.hooks.PreToolUse.push(data.hooks.PreToolUse[0]);
    const result = plan({ ...state, hooks: file(JSON.stringify(data)) });
    expect(result.writes).toEqual([]);
    expect(result.notes.join(' ')).toContain('more than once');
  });

  it.each([['the entry', file(USER)], ['the whole file', NOTHING]])('adds %s again after the user deleted it, and says so', (_what, hooks) => {
    const state = fresh({ hooks: file(USER) });
    const result = plan({ ...state, hooks });
    expect(result.writes.map(write => write.rel)).toEqual([CODEX_HOOKS_FILE]);
    expect(result.notes.join(' ')).toContain('was missing');
    expect(result.definitionNew).toBe(true);
  });

  it('replaces the entry of an earlier version, and the user\'s file stays removable', () => {
    const old = { matcher: '*', hooks: [{ type: 'command', command: `node ${CODEX_GUARD_FILE}`, timeout: 5 }] };
    const state = fresh({ hooks: file(USER) });
    const data = JSON.parse(textOf(state.hooks));
    data.hooks.PreToolUse[1] = old;
    const guard: CodexGuardRecord = { ...state.recorded.guard!, group: old, hooks: { piece: '', made: [] } };
    const result = plan({ ...state, hooks: file(`${JSON.stringify(data, null, 2)}\n`), recorded: { entry: state.recorded.entry, guard } });
    expect(result.definitionNew).toBe(true);
    expect(group(written(result, CODEX_HOOKS_FILE)!.toString('utf8'))[1]).toEqual(CODEX_GUARD_HOOK.group);
    expect(result.guard!.group).toEqual(CODEX_GUARD_HOOK.group);
  });

  it.each([
    ['text that is no JSON', file('{ // no'), 'JSON'],
    ['a doubled key', file('{"hooks":{},"hooks":{}}'), 'twice'],
    ['bytes that are no UTF-8', { kind: 'file', bytes: Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d]) } as CodexPlace, 'UTF-8'],
    ['a link', LINK, 'link'],
  ])('stops at %s in hooks.json and names the file', (_what, hooks, part) => {
    expect(() => plan({ hooks })).toThrow('Nothing was changed. .codex/hooks.json');
    expect(() => plan({ hooks })).toThrow(part);
  });

  it('stops at a link in the place of the script, also with --force', () => {
    expect(() => plan({ script: LINK, force: true })).toThrow(`Nothing was changed. ${CODEX_GUARD_FILE} is a link`);
  });

  it('stops at a guard record that cannot be used', () => {
    const guard = { hooks: { piece: '', made: [] }, group: { matcher: '*' }, everySession: false };
    expect(() => plan({ recorded: { guard } })).toThrow('Nothing was changed.');
  });
});

describe('the plan of a removal', () => {
  const remove = (state: Partial<ReturnType<typeof fresh>>, force?: boolean) =>
    planCodexGuardRemoval({ hooks: NOTHING, script: NOTHING, recorded: {}, force, ...state });

  it('deletes the file we made first and the script second', () => {
    const result = remove(fresh());
    expect(result.writes).toEqual([]);
    expect(result.deletes.map(entry => entry.rel)).toEqual([CODEX_HOOKS_FILE, CODEX_GUARD_FILE]);
    expect(result.deletes[1]!.hashes).toEqual([sha(SHIPPED)]);
  });

  it('gives the user\'s file back byte for byte', () => {
    const result = remove(fresh({ hooks: file(USER) }));
    expect(result.writes).toMatchObject([{ rel: CODEX_HOOKS_FILE, content: Buffer.from(USER), keepsUsers: true }]);
    expect(result.deletes.map(entry => entry.rel)).toEqual([CODEX_GUARD_FILE]);
    expect(result.userGroupsAfter).toBe(false);
  });

  it('keeps a file that we made and the user added to', () => {
    const state = fresh();
    const data = JSON.parse(textOf(state.hooks));
    data.hooks.PreToolUse.push({ matcher: 'Bash', hooks: [] });
    const result = remove({ ...state, hooks: file(JSON.stringify(data)) });
    expect(result.writes.map(write => write.rel)).toEqual([CODEX_HOOKS_FILE]);
    expect(result.userGroupsAfter).toBe(true);
    expect(result.deletes.map(entry => entry.rel)).toEqual([CODEX_GUARD_FILE]);
  });

  it('stops at an edited entry without --force, and takes it out with it', () => {
    const state = fresh({ hooks: file(USER) });
    const edited = { ...state, hooks: file(textOf(state.hooks).replace('"timeout": 30', '"timeout": 3')) };
    expect(() => remove(edited)).toThrow('.codex/hooks.json has user modifications');
    expect(remove(edited, true).writes[0]!.content.toString('utf8')).toBe(USER);
  });

  it('stops at an edited script without --force, in the words of the other files', () => {
    const state = { ...fresh(), script: file('// mine\n') };
    expect(() => remove(state)).toThrow(`Projection ${CODEX_GUARD_FILE} has user modifications. Use --force to remove.`);
    expect(remove(state, true).deletes.map(entry => entry.rel)).toContain(CODEX_GUARD_FILE);
  });

  it('removes what is still there', () => {
    const state = fresh();
    expect(remove({ ...state, script: NOTHING }).deletes.map(entry => entry.rel)).toEqual([CODEX_HOOKS_FILE]);
    expect(remove({ ...state, hooks: NOTHING }).deletes.map(entry => entry.rel)).toEqual([CODEX_GUARD_FILE]);
    const gone = remove({ ...state, hooks: file(USER) });
    expect(gone.writes).toEqual([]);
  });

  it('touches nothing that no record names', () => {
    const result = remove({ hooks: file(USER), script: file('// theirs\n') });
    expect([result.writes, result.deletes]).toEqual([[], []]);
  });

  it.each([['hooks.json', { hooks: LINK }], ['hooks.json', { hooks: file('{') }], ['the script', { script: LINK }], ['the script', { script: FOLDER }]])(
    'stops where %s cannot be used: %j', (_what, more) => {
      expect(() => remove({ ...fresh(), ...more }, true)).toThrow(/Nothing was changed|has user modifications/);
    });
});

describe('what doctor is told', () => {
  const inspect = (state: ReturnType<typeof fresh>) => inspectCodexGuard(state);

  it('is healthy after an install, with the switch of the script', () => {
    expect(inspect(fresh())).toEqual({ states: ['healthy'], everySession: false });
    expect(inspect(fresh({ everySession: true }))).toEqual({ states: ['healthy'], everySession: true });
  });

  it('names each thing that is off', () => {
    const state = fresh();
    expect(inspect({ ...state, script: NOTHING }).states).toEqual(['script-missing']);
    expect(inspect({ ...state, script: file('// mine\n') }).states).toEqual(['script-changed']);
    expect(inspect({ ...state, hooks: NOTHING }).states).toEqual(['entry-missing']);
    expect(inspect({ ...state, hooks: file(USER) }).states).toEqual(['entry-missing']);
    expect(inspect({ ...state, hooks: file('{') }).states).toEqual(['unreadable']);
    expect(inspect({ ...state, hooks: file(textOf(state.hooks).replace('"timeout": 30', '"timeout": 3')) }).states).toEqual(['entry-edited']);
    expect(inspect({ ...state, hooks: file(textOf(state.hooks).replace('PreToolUse', 'Stop')) }).states).toEqual(['entry-elsewhere']);
    expect(inspect({ ...state, hooks: NOTHING, script: NOTHING }).states).toEqual(['script-missing', 'entry-missing']);
    expect(inspectCodexGuard({ hooks: NOTHING, script: NOTHING, recorded: {} }).states).toEqual(['not-installed']);
  });
});

describe('what stands at a place', () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-place-'));
    fs.writeFileSync(path.join(dir, 'a'), 'text');
    fs.mkdirSync(path.join(dir, 'folder'));
    fs.symlinkSync(path.join(dir, 'folder'), path.join(dir, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('is a file with its bytes, a folder, a link or nothing', async () => {
    expect(await readCodexPlace(path.join(dir, 'a'))).toEqual(file('text'));
    expect(await readCodexPlace(path.join(dir, 'folder'))).toEqual(FOLDER);
    expect(await readCodexPlace(path.join(dir, 'link'))).toEqual(LINK);
    expect(await readCodexPlace(path.join(dir, 'none'))).toEqual(NOTHING);
    expect(await readCodexPlace(path.join(dir, 'a', 'below'))).toEqual(NOTHING);
  });
});

describe('hooks in the project\'s config.toml', () => {
  it.each([
    '[hooks]\n',
    '[hooks.state]\n',
    'model = "x"\n\n[[hooks.PreToolUse]]\nmatcher = "*"\n',
    'hooks = { PreToolUse = [] }\n',
    'hooks.PreToolUse = []\n',
    '  [[ hooks . Stop ]]  # note\r\n',
    '"hooks" = { PreToolUse = [] }\n',
    "'hooks'.PreToolUse = []\n",
    '["hooks"]\n',
  ])('are found in %j', text => {
    expect(codexConfigHooks(text)).toEqual({ holds: true, off: false });
  });

  it.each([
    '[features]\nhooks = false\n',
    '[features] # x\r\nweb = true\r\nhooks = false # no\r\n',
    'features.hooks = false\n',
    'features = { web = true, hooks = false }\n',
    '[features]\n"hooks" = false\n',
    "[features]\n'hooks' = false\n",
    '["features"]\nhooks = false\n',
    'features."hooks" = false\n',
    '"features".hooks = false\n',
    'features = { "hooks" = false }\n',
    '"features" = { \'hooks\' = false }\n',
    'features = { x = { hooks = true }, y = [1, 2], hooks = false }\n',
  ])('are switched off by %j', text => {
    expect(codexConfigHooks(text)).toEqual({ holds: false, off: true });
  });

  it.each([
    '',
    '# [hooks]\n',
    'text = """\n[hooks]\nhooks = {\n"""\n',
    "text = '''\n[features]\nhooks = false\n'''\n",
    'name = "[hooks]"\n',
    '[features]\nhooks = true\n',
    '[other]\nhooks = false\n',
    '[mcp_servers.hooks]\n',
    'name = "features = { \\"hooks\\" = false }"\n',
    'features = { note = "hooks = false" }\n',
    'x = 1 # "hooks" = false\n',
    '[features]\nnote = \'"hooks" = false\'\n',
    // Only the key `hooks` of `features` itself.
    'features = { hooks = true, other-hooks = false }\n',
    'features = { other-hooks = false }\n',
    'features = { hooks-x = false }\n',
    'features = { x.hooks = false }\n',
    'features = { x = { hooks = false } }\n',
    'features = { x = { a = 1 }, y = [1, 2], hooks = true }\n',
    '[features]\nother-hooks = false\n',
    '[features]\nhooks-x = false\n',
    // Contradicting or unclear.
    'features.hooks = true\n[features]\nhooks = false\n',
    'features = { hooks = false }\nfeatures.hooks = true\n',
    '[features]\nhooks = false\nhooks = "on"\n',
    '[features]\nhooks = false\n[features.hooks]\nx = 1\n',
    '[features]\nhooks = false or not\n',
    'features = { hooks = false\n',
  ])('are neither in %j', text => {
    expect(codexConfigHooks(text)).toEqual({ holds: false, off: false });
  });
});

describe('the record', () => {
  const guard = (): CodexGuardRecord => ({ hooks: { piece: 'x', made: ['file', 'hooks', 'PreToolUse'] }, group: CODEX_GUARD_HOOK.group, everySession: true });

  it('accepts exactly the new path beside the roles and the Skills', () => {
    expect(['.codex/agents/a.toml', '.agents/skills/a/SKILL.md', CODEX_GUARD_FILE].map(isCodexProjectionPath)).toEqual([true, true, true]);
    for (const other of [CODEX_HOOKS_FILE, '.codex/hooks/other.cjs', `${CODEX_GUARD_FILE}/x`, '.codex/config.toml', '../a', '.codex/hooks/../agents/a.toml']) {
      expect(isCodexProjectionPath(other), other).toBe(false);
    }
  });

  it('accepts a guard record of ours', async () => {
    expect(isCodexGuardRecord(guard())).toBe(true);
    await expect(assertLockfileUsable({ codexGuard: guard() }, 'x')).resolves.toBeUndefined();
  });

  it.each<[string, unknown]>([
    ['no object', 'yes'],
    ['a group that does not carry our name', { ...guard(), group: { matcher: 'Bash', hooks: [{ type: 'command', command: 'my-log' }] } }],
    ['no group', { ...guard(), group: undefined }],
    ['another container', { ...guard(), hooks: { piece: '', made: ['other'] } }],
    ['no text', { ...guard(), hooks: { made: [] } }],
    ['a switch that is no boolean', { ...guard(), everySession: 'yes' }],
  ])('refuses %s', async (_what, record) => {
    expect(isCodexGuardRecord(record)).toBe(false);
    await expect(assertLockfileUsable({ codexGuard: record }, 'x')).rejects.toThrow('x has an entry that cannot be used: codexGuard');
  });
});
