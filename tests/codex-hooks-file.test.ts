import { describe, expect, it } from 'vitest';
import {
  addCodexHook,
  CodexHooksError,
  inspectCodexHooks,
  removeCodexHook,
  replaceCodexHook,
  type OurCodexHook
} from '../src/core/codex-hooks-file.js';

const OURS: OurCodexHook = {
  marker: 'agents-universe-guard',
  group: { matcher: '*', hooks: [{ type: 'command', command: 'run agents-universe-guard {"x"}', timeout: 30, onFailure: 'block' }] }
};
const G = JSON.stringify(OURS.group);
const USER = '{"matcher":"Bash","hooks":[{"type":"command","command":"echo \\"a } ] {\\" \\\\"}]}';
const EDITED = G.replace('"timeout":30', '"timeout":99');

const parse = (text: string): any => JSON.parse(text.replace(/^\uFEFF/, ''));
const pretty = (value: unknown, unit: string | number = 2): string => JSON.stringify(value, null, unit);
const user = JSON.parse(USER);

const DOC = {
  description: 'mentions agents-universe-guard and { [ " here',
  hooks: { PreToolUse: [user, user], PostToolUse: [user] },
  z: 'é {}'
};

const FORMS: Record<string, string> = {
  'empty file': '',
  'blank lines only': '\n\n',
  'empty object': '{}',
  'empty object and newline': '{}\n',
  'empty object over two lines': '{\n}\n',
  'empty object with spaces': '{   }',
  'other keys only': '{\n  "description": "x"\n}\n',
  'empty hooks': '{"hooks":{}}',
  'empty hooks over lines': '{\n  "hooks": {\n  }\n}\n',
  'no PreToolUse': pretty({ hooks: { PostToolUse: [user] } }),
  'empty array': '{"hooks":{"PreToolUse":[]}}',
  'empty array with spaces': '{\n  "hooks": {\n    "PreToolUse": [   ]\n  }\n}\n',
  'empty array over lines': '{\n  "hooks": {\n    "PreToolUse": [\n\n    ]\n  }\n}\n',
  'two spaces': pretty(DOC) + '\n',
  'four spaces': pretty(DOC, 4) + '\n',
  tabs: pretty(DOC, '\t') + '\n',
  'no newline at end': pretty(DOC),
  'CRLF': (pretty(DOC) + '\n').replace(/\n/g, '\r\n'),
  'BOM': '\uFEFF' + pretty(DOC) + '\n',
  'BOM, CRLF, tabs': '\uFEFF' + (pretty(DOC, '\t') + '\n').replace(/\n/g, '\r\n'),
  'one line': JSON.stringify(DOC),
  'one line with spaces': `{ "hooks": { "PreToolUse": [ ${USER}, ${USER} ] } }\n`,
  'array on one line in a long file': `{\n  "hooks": {\n    "PreToolUse": [ ${USER} ]\n  }\n}\n`,
  'escaped keys': `{"hook\\u0073":{"PreToolU\\u0073e":[${USER}]}}`,
  'user hooks in other events only': pretty({ hooks: { SessionStart: [user], PreToolUse: [] } })
};

const groups = (text: string): unknown[] => parse(text).hooks.PreToolUse;
const before = (text: string): unknown[] => (text.trim() ? (parse(text).hooks?.PreToolUse ?? []) : []);

describe('add then remove', () => {
  it.each(Object.entries(FORMS))('%s: same bytes', (_name, original) => {
    const added = addCodexHook(original, OURS);
    expect(groups(added.text)).toEqual([...before(original), OURS.group]);
    expect(added.text.startsWith('\uFEFF')).toBe(original.startsWith('\uFEFF'));
    if (original.includes('\r\n')) expect(added.text.replace(/\r\n/g, '')).not.toContain('\n');
    expect(inspectCodexHooks(added.text, OURS).state).toBe('exact');
    const again = addCodexHook(added.text, OURS);
    expect(again).toEqual({ text: added.text, record: null });
    const removed = removeCodexHook(added.text, added.record!, OURS);
    expect(removed.text).toBe(original);
    expect(removed.userGroupsAfter).toBe(false);
  });

  it('no file: a new file that removal empties', () => {
    const added = addCodexHook(undefined, OURS);
    expect(added.text).toBe(pretty({ hooks: { PreToolUse: [OURS.group] } }) + '\n');
    expect(added.record!.made).toEqual(['file', 'hooks', 'PreToolUse']);
    expect(removeCodexHook(added.text, added.record!, OURS)).toMatchObject({ nothingLeft: true, removed: 1 });
  });

  it('keeps the indentation of the file', () => {
    const added = addCodexHook(pretty({ hooks: { PreToolUse: [user] } }, '\t'), OURS).text;
    expect(added).toBe(pretty({ hooks: { PreToolUse: [user, OURS.group] } }, '\t'));
    const four = addCodexHook(pretty({ a: 1 }, 4), OURS).text;
    expect(four).toBe(pretty({ a: 1, hooks: { PreToolUse: [OURS.group] } }, 4));
  });

  it('says what it made', () => {
    expect(addCodexHook('{}', OURS).record!.made).toEqual(['hooks', 'PreToolUse']);
    expect(addCodexHook('{"hooks":{}}', OURS).record!.made).toEqual(['PreToolUse']);
    expect(addCodexHook('{"hooks":{"PreToolUse":[]}}', OURS).record!.made).toEqual([]);
  });
});

describe('remove after edits', () => {
  const start = pretty({ hooks: { PreToolUse: [user] } }) + '\n';
  const one = '{"name":"u"}';
  // The same edit is made to the file with and without our group.
  const EDITS: Array<[string, string, (text: string) => string]> = [
    ['a key before', start, (t) => t.replace('{\n  "hooks"', '{\n  "a": 1,\n  "hooks"')],
    ['another event', start, (t) => t.replace('"PreToolUse"', '"Stop": [],\n    "PreToolUse"')],
    ['a changed command of the user', start, (t) => t.replace('echo', 'printf')],
    ['a group before', start, (t) => t.replace('"PreToolUse": [', `"PreToolUse": [\n      ${one},`)],
    ['a key, after we made the containers', '{\n  "a": 1\n}\n', (t) => t.replace('"a": 1', '"a": 2')]
  ];
  it.each(EDITS)('%s', (_name, original, edit) => {
    const added = addCodexHook(original, OURS);
    expect(removeCodexHook(edit(added.text), added.record!, OURS).text).toBe(edit(original));
  });

  it.each(Object.entries(FORMS))('a group added after ours, %s', (_name, original) => {
    const added = addCodexHook(original, OURS);
    const doc = parse(added.text);
    doc.hooks.PreToolUse.push({ name: 'later' });
    const end = added.text.lastIndexOf('}]') >= 0 ? added.text : pretty(doc);
    const text = pretty(doc) + (end ? '\n' : '');
    const removed = removeCodexHook(text, added.record!, OURS);
    expect(removed.userGroupsAfter).toBe(true);
    expect(groups(removed.text)).toEqual([...before(original), { name: 'later' }]);
  });

  it('a group typed after ours keeps every byte of the user', () => {
    const added = addCodexHook(start, OURS);
    const at = added.text.lastIndexOf('\n    ]');
    const text = added.text.slice(0, at) + `,\n      ${one}` + added.text.slice(at);
    const removed = removeCodexHook(text, added.record!, OURS);
    expect(removed.text).toBe(start.replace('\n    ]', `,\n      ${one}\n    ]`));
    expect(removed.userGroupsAfter).toBe(true);
  });

  it('a group typed after ours in an array that was empty', () => {
    const added = addCodexHook('{"hooks":{"PreToolUse":[]}}', OURS);
    const text = added.text.replace(/\}\]\}\}$/, `},${one}]}}`).replace(/(\n\s*)\]/, `,${one}$1]`);
    expect(groups(removeCodexHook(text, added.record!, OURS).text)).toEqual([{ name: 'u' }]);
  });

  it('containers we made stay when the user filled them', () => {
    const added = addCodexHook('{}', OURS);
    const doc = parse(added.text);
    doc.hooks.PostToolUse = [user];
    const removed = removeCodexHook(pretty(doc), added.record!, OURS);
    expect(parse(removed.text)).toEqual({ hooks: { PostToolUse: [user] } });
    expect(removed.nothingLeft).toBe(false);
  });

  it('takes every exact copy, wherever it is', () => {
    const text = `{"hooks":{"PreToolUse":[${G},${USER},${G}],"PostToolUse":[${G}]}}`;
    const removed = removeCodexHook(text, { piece: '', made: [] }, OURS);
    expect(removed.text).toBe(`{"hooks":{"PreToolUse":[${USER}],"PostToolUse":[]}}`);
    expect(removed).toMatchObject({ removed: 3, userGroupsAfter: true });
  });

  it('leaves an edited group of ours', () => {
    const added = addCodexHook('{}', OURS);
    const text = added.text.replace('30', '99');
    expect(removeCodexHook(text, added.record!, OURS)).toMatchObject({ text, removed: 0 });
  });

  it('removes an empty container we made after the user took our group out', () => {
    const removed = removeCodexHook('{"hooks":{"PreToolUse":[]}}', { piece: 'x', made: ['file', 'hooks', 'PreToolUse'] }, OURS);
    expect(removed).toMatchObject({ text: '{}', nothingLeft: true });
  });
});

describe('inspect', () => {
  const doc = (pre: string, post = ''): string => `{"hooks":{"PreToolUse":[${pre}],"PostToolUse":[${post}]}}`;
  it.each([
    ['absent', doc(USER), 0, 0],
    ['absent', '{"description":"agents-universe-guard"}', 0, 0],
    ['absent', '', 0, 0],
    ['exact', doc(`${USER},${G}`), 1, 0],
    ['edited', doc(EDITED), 0, 1],
    ['moved', doc(`${G},${USER}`), 1, 0],
    ['moved', doc(USER, G), 1, 0],
    ['doubled', doc(`${G},${G}`), 2, 0],
    ['doubled', doc(G, EDITED), 1, 1]
  ])('%s: %s', (state, text, exact, edited) => {
    expect(inspectCodexHooks(text, OURS)).toEqual({ state, exact, edited });
  });

  it('no file is absent', () => {
    expect(inspectCodexHooks(undefined, OURS).state).toBe('absent');
  });

  it('add changes nothing where a group of ours already is', () => {
    for (const text of [doc(EDITED), doc(`${G},${USER}`), doc(USER, G)]) {
      expect(addCodexHook(text, OURS)).toEqual({ text, record: null });
    }
  });
});

describe('replace', () => {
  it.each(Object.entries(FORMS))('an edited group goes back to our bytes, %s', (_name, original) => {
    const added = addCodexHook(original, OURS);
    const edited = added.text.replace(/("timeout":\s*)30/, '$199');
    expect(edited).not.toBe(added.text);
    const replaced = replaceCodexHook(edited, OURS);
    expect(replaced).toBe(added.text);
    expect(removeCodexHook(replaced, added.record!, OURS).text).toBe(original);
  });

  it('keeps the position', () => {
    const text = `{"hooks":{"PreToolUse":[${EDITED},${USER}]}}`;
    expect(replaceCodexHook(text, OURS)).toBe(`{"hooks":{"PreToolUse":[${G},${USER}]}}`);
  });

  it('replaces by place in the file, whatever the events are called', () => {
    const longer = EDITED.replace('99', '999999');
    const text = `{"hooks":{"PreToolUse":[${longer}],"7":[${longer}]}}`;
    expect(replaceCodexHook(text, OURS)).toBe(`{"hooks":{"PreToolUse":[${G}],"7":[${G}]}}`);
  });

  it('changes nothing without an edited group', () => {
    const text = `{"hooks":{"PreToolUse":[${G}]}}`;
    expect(replaceCodexHook(text, OURS)).toBe(text);
  });
});

describe('errors', () => {
  it.each([
    ['a comment', '{ // x\n}'],
    ['a trailing comma', '{"a":1,}'],
    ['not JSON', 'hello'],
    ['a root that is no object', '[]'],
    ['hooks twice', '{"hooks":{},"hooks":{}}'],
    ['hooks twice, one escaped', '{"hooks":{},"hook\\u0073":{}}'],
    ['PreToolUse twice', '{"hooks":{"PreToolUse":[],"PreToolUse":[]}}'],
    ['a doubled key in our group', `{"hooks":{"PreToolUse":[${G.replace('"timeout":30', '"timeout":1,"timeout":30')}]}}`],
    ['hooks that is no object', '{"hooks":[]}'],
    ['hooks that is null', '{"hooks":null}'],
    ['PreToolUse that is no array', '{"hooks":{"PreToolUse":{}}}']
  ])('%s', (_name, text) => {
    for (const run of [
      () => addCodexHook(text, OURS),
      () => removeCodexHook(text, { piece: '', made: [] }, OURS),
      () => inspectCodexHooks(text, OURS),
      () => replaceCodexHook(text, OURS)
    ]) {
      expect(run).toThrow(CodexHooksError);
    }
  });

  it('a doubled key elsewhere is the user\'s own matter', () => {
    expect(() => addCodexHook('{"a":1,"a":2}', OURS)).not.toThrow();
  });
});

describe('random documents', () => {
  let seed = 20270102;
  const random = (n: number): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 8) % n;
  };
  const pick = <T>(list: T[]): T => list[random(list.length)]!;
  const word = (): string => pick(['a', '{', '}', '[', ']', '"', '\\', ',', ':', 'é', '\n', 'hooks', 'PreToolUse', 'agents-universe-guard']);
  const value = (depth: number): unknown => {
    const kind = random(depth > 2 ? 3 : 5);
    if (kind === 0) return random(100);
    if (kind === 1) return word() + word();
    if (kind === 2) return pick([true, null]);
    const list = Array.from({ length: random(3) }, () => value(depth + 1));
    return kind === 3 ? list : Object.fromEntries(list.map((v, i) => [`${word()}${i}`, v]));
  };
  const group = (): unknown => ({ matcher: word(), hooks: [{ type: 'command', command: word() === 'a' ? 'x' : 'echo', n: value(1) }] });
  const document = (): unknown => {
    const hooks: Record<string, unknown> = {};
    if (random(2)) hooks['PostToolUse'] = [group()];
    if (random(3)) hooks['PreToolUse'] = Array.from({ length: random(3) }, group);
    const root: Record<string, unknown> = {};
    if (random(2)) root['description'] = value(0);
    if (random(4)) root['hooks'] = hooks;
    if (random(2)) root['tail'] = value(0);
    return root;
  };
  const write = (v: unknown, gap: () => string): string => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    const parts = Array.isArray(v)
      ? v.map((item) => write(item, gap))
      : Object.entries(v).map(([k, item]) => `${JSON.stringify(k)}${gap()}:${gap()}${write(item, gap)}`);
    const inner = parts.map((part) => gap() + part + gap()).join(',') || gap();
    return Array.isArray(v) ? `[${inner}]` : `{${inner}}`;
  };

  it('add then remove gives the same bytes', () => {
    for (let round = 0; round < 500; round++) {
      const nl = pick(['\n', '\r\n']);
      const unit = pick(['  ', '    ', '\t']);
      const doc = document();
      const gap = (): string => pick(['', '', ' ', nl, nl + unit, nl + unit + unit]);
      const body = random(2) ? write(doc, gap) : pretty(doc, random(4) ? unit : 0).replace(/\n/g, nl);
      const original = pick(['', '\uFEFF']) + body + pick(['', nl]);
      const added = addCodexHook(original, OURS);
      expect(groups(added.text)).toEqual([...before(original), OURS.group]);
      expect(removeCodexHook(added.text, added.record!, OURS).text).toBe(original);
    }
  });
});
