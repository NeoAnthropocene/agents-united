import { describe, expect, it } from 'vitest';
import { codexRoleName, renderCodexRole, type CodexRole } from '../src/core/codex-toml.js';

/** ADR 0156 — the TOML of a Codex role file. Every expected string is derived by hand from the TOML 1.0 rules. */

const role = (over: Partial<CodexRole> = {}): CodexRole => ({ name: 'code-reviewer', description: 'Reviews.', instructions: 'Review.\n', marker: 'managed', ...over });
const HEAD = '# managed\nname = "code-reviewer"\ndescription = "Reviews."\ndeveloper_instructions = """\n';
const body = (instructions: string): string => {
  const out = renderCodexRole(role({ instructions }));
  expect(out.startsWith(HEAD)).toBe(true);
  expect(out.endsWith('"""\n')).toBe(true);
  return out.slice(HEAD.length, -'"""\n'.length);
};
const BS = '\\';
const Q = '"';

describe('renderCodexRole', () => {
  it('writes the marker as a comment, two basic strings and one multi-line string', () => {
    const out = renderCodexRole(role({ description: `Reviews ${Q}code${Q} in C:${BS}x`, instructions: 'Line one.\nLine two.\n' }));
    expect(out).toBe(`# managed\nname = "code-reviewer"\ndescription = "Reviews ${BS}"code${BS}" in C:${BS}${BS}x"\ndeveloper_instructions = """\nLine one.\nLine two.\n"""\n`);
  });

  it('turns CRLF and a lone CR into LF in every input', () => {
    const out = renderCodexRole(role({ name: 'a', description: 'x\r\ny\rz', instructions: 'one\r\ntwo\rthree\r\n' }));
    expect(out).toBe(`# managed\nname = "a"\ndescription = "x${BS}u000Ay${BS}u000Az"\ndeveloper_instructions = """\none\ntwo\nthree\n"""\n`);
    expect(out).not.toContain('\r');
  });

  it.each([
    ['one and two quotes stay', 'a "b" ""c', 'a "b" ""c'],
    ['three in a row', 'a """ b', `a ""${BS}" b`],
    ['four in a row', 'a """" b', `a ""${BS}"" b`],
    ['five in a row', 'a """"" b', `a ""${BS}""" b`],
    ['six in a row', 'a """""" b', `a ""${BS}"""${BS}" b`],
    ['a quote at the end', 'say "hi"', `say "hi${BS}"`],
    ['two quotes at the end', 'x""', `x"${BS}"`],
    ['three quotes at the end', 'x"""', `x""${BS}"`],
    ['a backslash before three quotes', `${BS}"""`, `${BS}${BS}""${BS}"`],
  ])('escapes quotes: %s', (_label, source, written) => {
    expect(body(source)).toBe(written);
  });

  it('doubles every backslash, also the one at the end of a line and of the text', () => {
    expect(body(`a ${BS}n b ${BS}\nc ${BS}`)).toBe(`a ${BS}${BS}n b ${BS}${BS}\nc ${BS}${BS}`);
  });

  it('writes control characters and DEL as \\uXXXX and leaves TAB and LF', () => {
    expect(body('\u0000\u0008\t\u000b\u000c\u001f\u007f\n')).toBe(`${BS}u0000${BS}u0008\t${BS}u000B${BS}u000C${BS}u001F${BS}u007F\n`);
  });

  it('keeps a text that starts with a line break: TOML drops only the one after the delimiter', () => {
    expect(renderCodexRole(role({ instructions: '\nx' }))).toBe(`${HEAD}\nx"""\n`);
  });

  it('keeps characters outside the basic plane as they are', () => {
    expect(body('ok 😀 é')).toBe('ok 😀 é');
  });

  it.each(['name', 'description', 'instructions', 'marker'] as const)('refuses a lone surrogate in %s', field => {
    expect(() => renderCodexRole(role({ [field]: 'a\ud800b' }))).toThrow(/surrogate/i);
    expect(() => renderCodexRole(role({ [field]: '\udc00' }))).toThrow(/surrogate/i);
  });

  it.each(['a\nb', 'a\rb', 'a\r\nb'])('refuses a marker with a line break: %j', marker => {
    expect(() => renderCodexRole(role({ marker }))).toThrow(/marker/i);
  });
});

describe('codexRoleName', () => {
  it.each([
    ['a basic string', 'name = "code-reviewer"\n'],
    ['a literal string', "name = 'code-reviewer'\n"],
    ['a quoted key', '"name" = "code-reviewer"\n'],
    ['a literal key', "'name'=\"code-reviewer\""],
    ['spaces, tabs and comments', '# a\n\n  name\t=\t"code-reviewer"   # the role\n'],
    ['a BOM and CRLF', '\ufeff# c\r\nname = "code-reviewer"\r\n'],
    ['an escape', `name = "code${BS}u002Dreviewer"\n`],
    ['after other keys of every kind', `model = "x"\nflags = [\n  "a", # ]\n  [1, 2],\n]\nt = { a = "}" }\nd = 1979-05-27\na.name = "no"\nname = "code-reviewer"\n`],
    ['after a multi-line string that says otherwise', 'developer_instructions = """\nname = "other"\n[x]\n\\""" still inside\n"""\nname = "code-reviewer"\n'],
    ['after a literal multi-line string', "x = '''\nname = \"other\"\n'''\nname = \"code-reviewer\"\n"],
    ['after a multi-line string that ends in quotes', 'x = """a"""""\nname = "code-reviewer"\n'],
    ['a multi-line name', 'name = """code-reviewer"""\n'],
    ['a literal multi-line name', "name = '''code-reviewer''' # c\n"],
    ['a multi-line name that starts on the next line', 'name = """\ncode-reviewer"""\n'],
    ['a multi-line name with a line-ending backslash', `name = """code-${BS}  \n   reviewer"""\n`],
    ['a multi-line name with an escape', `name = """code${BS}u002Dreviewer"""\n`],
  ])('finds the name: %s', (_label, text) => {
    expect(codexRoleName(text)).toBe('code-reviewer');
  });

  it.each([
    ['empty', ''],
    ['no name', 'description = "x"\n'],
    ['inside a table', '[agent]\nname = "x"\n'],
    ['inside an array of tables', '[[skills.config]]\nname = "x"\n'],
    ['inside a multi-line string', 'x = """\nname = "a"\n"""\n'],
    ['a dotted key', 'name.first = "x"\n'],
    ['not a string', 'name = 3\n'],
    ['an unterminated multi-line name', 'name = """code-reviewer\n'],
    ['text after a multi-line name', 'name = """a""" "b"\n'],
    ['an unknown escape in a multi-line name', `name = """a${BS}q"""\n`],
    ['an unterminated string', 'name = "x\n'],
    ['an unterminated multi-line string before it', 'x = """\nname = "a"\n'],
    ['text after the value', 'name = "a" "b"\n'],
    ['an unknown escape', `name = "a${BS}q"\n`],
    ['a code point out of range', `name = "${BS}UFFFFFFFF"\n`],
    ['a broken line before it', 'this is no toml\nname = "x"\n'],
  ])('says nothing when it cannot tell: %s', (_label, text) => {
    expect(codexRoleName(text)).toBeUndefined();
  });

  it('never throws, whatever it is given', () => {
    const pieces = ['name', '=', '"', "'", '"""', "'''", '[', ']', '{', '}', '#', BS, '\n', '\r', ' ', '.', '\ud800', 'a', '\u0000', ','];
    let seed = 1;
    for (let run = 0; run < 3000; run++) {
      let text = '';
      for (let i = 0; i < 12; i++) {
        seed = (seed * 48271) % 2147483647;
        text += pieces[seed % pieces.length];
      }
      expect(() => codexRoleName(text), JSON.stringify(text)).not.toThrow();
    }
    expect(() => codexRoleName(`x = ${'['.repeat(200000)}`)).not.toThrow();
    expect(() => codexRoleName(`x = """${'a'.repeat(2_000_000)}`)).not.toThrow();
  });
});
