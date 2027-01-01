import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderCodexRole } from '../src/core/codex-toml.js';
import { readToml } from './helpers/toml-reader.js';

type Role = { name: string; description: string; instructions: string; marker: string };
type Case = [title: string, role: Role];

const MARKER = 'managed-by: agents-universe';
const SOURCES = 'registry/hosts/codex/agents';

/** What the writer must store: every CRLF or lone CR turned into LF. */
const lf = (text: string): string => text.replace(/\r\n?/g, '\n');

const role = (text: string): Role => ({ name: 'role-name', description: text, instructions: text, marker: MARKER });

function hardTexts(): [string, string][] {
  const texts: [string, string][] = [
    ['an empty text', ''],
    ['one backslash', '\\'],
    ['backslashes inside', 'C:\\new\\table\\u0041 \\U0001F600 \\" \\\\ end'],
    ['backslashes at line ends', 'a\\\nb\\\\\n  c\\ \n\nd\\\\\\'],
    ['backslash before CRLF and CR', 'a\\\r\nb\\\rc'],
    ['line breaks at the start', '\n\n\ntext'],
    ['line breaks at the end', 'text\n\n\n'],
    ['only line breaks', '\n\n'],
    ['CRLF and lone CR', '\r\na\r\nb\rc\r\r\nd\r'],
    ['trailing spaces', 'a   \nb\t\n   '],
    ['tab', '\ta\tb\t'],
    ['DEL', 'a\u007fb\u007f'],
    ['C1 and separators', '\u0080\u0085\u009f\u2028\u2029\ufeff\uffff'],
    ['emoji', '😀 👩‍👩‍👧 \u{10FFFF}'],
    ['text that looks like TOML', '# comment\nname = "x"\n[agents]\ndeveloper_instructions = """\nk = \'\'\'v\'\'\'\n"""'],
    ['triple quotes in code', '```python\ndef f():\n    """Docs."""\n    return """a\\n"""\n```'],
    ['both delimiters', '""" and \'\'\''],
  ];
  for (let code = 0; code < 0x20; code++) {
    const char = String.fromCharCode(code);
    texts.push([`C0 U+${code.toString(16).padStart(4, '0')} alone`, char], [`C0 U+${code.toString(16).padStart(4, '0')} at both ends and inside`, `${char}a${char}b${char}`]);
  }
  for (const quote of ['"', "'"]) {
    for (let count = 1; count <= 7; count++) {
      const run = quote.repeat(count);
      texts.push(
        [`${count} ${quote} alone`, run],
        [`${count} ${quote} in the middle`, `a${run}b`],
        [`${count} ${quote} at the start`, `${run}a`],
        [`${count} ${quote} at the end`, `a${run}`],
        [`${count} ${quote} after a backslash at the end`, `a\\${run}`],
        [`${count} ${quote} before a final newline`, `a${run}\n`],
      );
    }
  }
  return texts;
}

/** Seeded (mulberry32), so a failure comes back on the next run. */
function randomTexts(count: number, seed: number): [string, string][] {
  let state = seed;
  const below = (limit: number): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) % limit);
  };
  const alphabet = ['"', '"', '"', "'", '\\', '\\', '\n', '\n', '\r', '\r\n', ' ', '\t', '#', '=', '[', ']', '.', 'a', 'u', 'U', '0', '\u0000', '\b', '\f', '\u000b', '\u001b', '\u001f', '\u007f', '\u0085', 'é', '😀', '"""', "'''"];
  return Array.from({ length: count }, (_, i): [string, string] => [
    `random text ${i} of seed ${seed}`,
    Array.from({ length: below(40) }, () => alphabet[below(alphabet.length)]!).join(''),
  ]);
}

const CASES: Case[] = [...hardTexts(), ...randomTexts(400, 20270101)].map(([title, text]): Case => [title, role(text)]);
CASES.push(['a different text in each field', { name: 'a"b\\c', description: 'one """ line\\', instructions: 'two\nlines', marker: MARKER }]);

function expected(input: Role): Record<string, string> {
  return { name: lf(input.name), description: lf(input.description), developer_instructions: lf(input.instructions) };
}

function check(input: Role, title: string): void {
  const doc = renderCodexRole(input);
  expect(doc.split(/\r?\n/)[0], title).toBe(`# ${input.marker}`);
  expect(readToml(doc), `${title}: ${JSON.stringify(doc)}`).toStrictEqual(expected(input));
}

const sourceFiles: string[] = existsSync(SOURCES) ? readdirSync(SOURCES).filter(file => file.endsWith('.md')) : [];

const PYTHON = ['python3', 'python', 'py'].find(cmd => spawnSync(cmd, ['-c', 'import sys; sys.exit(sys.version_info < (3, 11))']).status === 0);

const TOMLLIB = `
import json, sys, tomllib
def load(doc):
    try:
        return tomllib.loads(doc)
    except tomllib.TOMLDecodeError as error:
        return {"error": str(error)}
print(json.dumps([load(doc) for doc in json.loads(sys.stdin.buffer.read())]))
`;

describe('renderCodexRole', () => {
  it.each(CASES)('gives back %s', (title, input) => {
    check(input, title);
  });

  it.skipIf(!PYTHON)('is read the same by tomllib', () => {
    const docs = CASES.map(([, input]) => renderCodexRole(input));
    const run = spawnSync(PYTHON!, ['-I', '-c', TOMLLIB], { input: JSON.stringify(docs), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(run.status, run.stderr).toBe(0);
    const theirs = JSON.parse(run.stdout) as Record<string, string>[];
    expect(theirs).toHaveLength(CASES.length);
    CASES.forEach(([title, input], i) => expect(theirs[i], title).toStrictEqual(expected(input)));
  });

  // No Codex role sources yet in every branch.
  it.skipIf(sourceFiles.length === 0)('gives back the body of every Codex role source', () => {
    for (const file of sourceFiles) {
      const body = readFileSync(`${SOURCES}/${file}`, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
      check(role(body), file);
    }
  });
});
