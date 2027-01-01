import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { readToml } from './helpers/toml-reader.js';

// Every expected value is worked out by hand from TOML 1.0.0.
const Q = '"""';
const A = "'''";

type Valid = [title: string, doc: string, expected: Record<string, string>];

const VALID: Valid[] = [
  ['an empty document', '', {}],
  ['comments and blank lines', '# one\n\n \t# two\ttab, é and 😀\r\n\r\n#', {}],
  ['a bare key', 'a-B_9 = "x"', { 'a-B_9': 'x' }],
  ['a key of digits', '1234 = "x"', { '1234': 'x' }],
  ['quoted keys', '"a b.c" = "1"\n\'d"e\' = "2"\n"\\u0066" = "3"\n"" = "4"\n', { 'a b.c': '1', 'd"e': '2', f: '3', '': '4' }],
  ['a key named __proto__', '__proto__ = "x"', Object.fromEntries([['__proto__', 'x']])],
  ['no spaces, then spaces, a comment and CRLF', 'a="1"\r\n\tb\t=\t"2" \t# c\r\nc = "3"#d', { a: '1', b: '2', c: '3' }],

  ['basic: empty', 'k = ""', { k: '' }],
  ['basic: every short escape', 'k = "\\b\\t\\n\\f\\r\\"\\\\"', { k: '\b\t\n\f\r"\\' }],
  ['basic: \\u and \\U', 'k = "\\u00e9\\u00C9\\U0001F600\\U0010FFFF\\u0000\\u007F"', { k: 'éÉ😀\u{10FFFF}\u0000\u007f' }],
  ['basic: escaped delimiter at the end', 'k = "a\\""', { k: 'a"' }],
  ['basic: escaped backslash at the end', 'k = "a\\\\"', { k: 'a\\' }],
  ['basic: raw tab, hash, apostrophes, emoji, C1', 'k = "\t# \'\'\' 😀 \u0085"', { k: "\t# ''' 😀 \u0085" }],

  ['literal: empty', "k = ''", { k: '' }],
  ['literal: nothing is escaped', "k = 'C:\\new\\u0041\\'", { k: 'C:\\new\\u0041\\' }],
  ['literal: tab, quotes, hash', "k = '\t\"\"\" #'", { k: '\t""" #' }],

  ['multi-line basic: empty, six quotes', `k = ${Q}${Q}`, { k: '' }],
  ['multi-line basic: seven quotes hold one', `k = ${Q}"${Q}`, { k: '"' }],
  ['multi-line basic: eight quotes hold two', `k = ${Q}""${Q}`, { k: '""' }],
  ['multi-line basic: four quotes at the end', `k = ${Q}a"${Q}`, { k: 'a"' }],
  ['multi-line basic: five quotes at the end', `k = ${Q}a""${Q}`, { k: 'a""' }],
  ['multi-line basic: four quotes at the start', `k = ${Q}"a${Q}`, { k: '"a' }],
  ['multi-line basic: five quotes at the start', `k = ${Q}""a${Q}`, { k: '""a' }],
  ['multi-line basic: one and two quotes inside', `k = ${Q}a"b""c${Q}`, { k: 'a"b""c' }],
  ['multi-line basic: an escaped quote breaks a run', `k = ${Q}""\\"""\\"${Q}`, { k: '""""""' }],
  ['multi-line basic: a comment after the closing quotes', `k = ${Q}a""${Q} # "`, { k: 'a""' }],
  ['multi-line basic: first newline trimmed', `k = ${Q}\na\n${Q}`, { k: 'a\n' }],
  ['multi-line basic: only the first newline trimmed', `k = ${Q}\n\na${Q}`, { k: '\na' }],
  ['multi-line basic: first CRLF trimmed, later CRLF kept', `k = ${Q}\r\na\r\nb${Q}`, { k: 'a\r\nb' }],
  ['multi-line basic: a space stops the trim', `k = ${Q} \na${Q}`, { k: ' \na' }],
  ['multi-line basic: an escaped newline is not trimmed', `k = ${Q}\\na${Q}`, { k: '\na' }],
  ['multi-line basic: trailing spaces kept', `k = ${Q}a  \n  b  ${Q}`, { k: 'a  \n  b  ' }],
  ['multi-line basic: line-ending backslash', `k = ${Q}a \\\n\n \t b${Q}`, { k: 'a b' }],
  ['multi-line basic: line-ending backslash with spaces and CRLF', `k = ${Q}a\\ \t\r\n\r\n  b${Q}`, { k: 'ab' }],
  ['multi-line basic: line-ending backslash up to the delimiter', `k = ${Q}a\\\n  ${Q}`, { k: 'a' }],
  ['multi-line basic: line-ending backslash right after opening', `k = ${Q}\\\n  a${Q}`, { k: 'a' }],
  ['multi-line basic: escaped backslash before a newline', `k = ${Q}a\\\\\n b${Q}`, { k: 'a\\\n b' }],
  ['multi-line basic: three backslashes before a newline', `k = ${Q}a\\\\\\\n b${Q}`, { k: 'a\\b' }],

  ['multi-line literal: empty', `k = ${A}${A}`, { k: '' }],
  ['multi-line literal: seven quotes hold one', `k = ${A}'${A}`, { k: "'" }],
  ['multi-line literal: eight quotes hold two', `k = ${A}''${A}`, { k: "''" }],
  ['multi-line literal: five quotes at the end', `k = ${A}a''${A}`, { k: "a''" }],
  ['multi-line literal: quotes at the start and inside', `k = ${A}''a'b''c${Q}${A}`, { k: `''a'b''c${Q}` }],
  ['multi-line literal: first newline trimmed, backslashes kept', `k = ${A}\r\na\\\n  b\\${A}`, { k: 'a\\\n  b\\' }],

  ['text that looks like TOML', `k = ${Q}\n[table]\nk = 1\n# not a comment${Q}\nj = "2"`, { k: '[table]\nk = 1\n# not a comment', j: '2' }],
];

type Invalid = [title: string, doc: string, line: number, reason: RegExp];

const INVALID: Invalid[] = [
  ['unknown escape', 'a = "1"\nk = "\\q"', 2, /unknown escape/],
  ['\\e, which 1.0.0 does not have', 'k = "\\e"', 1, /unknown escape/],
  ['\\x, which 1.0.0 does not have', 'k = "\\x41"', 1, /unknown escape/],
  ["an escaped apostrophe", 'k = "\\\'"', 1, /unknown escape/],
  ['a line-ending backslash in a one-line string', 'k = "a\\\n"', 1, /unknown escape/],
  ['a backslash and space inside a line', `k = ${Q}\na\\ b${Q}`, 2, /unknown escape/],
  ['a short \\u', 'k = "\\u41"', 1, /hex digits/],
  ['a short \\U', 'k = "\\U0041"', 1, /hex digits/],
  ['\\u with a non-hex digit', 'k = "\\u00g1"', 1, /hex digits/],
  ['a low surrogate', 'k = "\\uDFFF"', 1, /not a Unicode scalar value/],
  ['a surrogate pair written as two escapes', 'k = "\\uD83D\\uDE00"', 1, /not a Unicode scalar value/],
  ['a surrogate through \\U', 'k = "\\U0000D800"', 1, /not a Unicode scalar value/],
  ['beyond U+10FFFF', 'k = "\\U00110000"', 1, /not a Unicode scalar value/],
  ['a raw lone surrogate', 'k = "\ud800"', 1, /surrogate/],

  ['DEL in basic', 'k = "\u007f"', 1, /control character U\+007F/],
  ['DEL in literal', "k = '\u007f'", 1, /control character U\+007F/],
  ['DEL in multi-line basic', `k = ${Q}\n\u007f${Q}`, 2, /control character U\+007F/],
  ['DEL in multi-line literal', `k = ${A}\n\n\u007f${A}`, 3, /control character U\+007F/],
  ['DEL in a comment', '# \u007f', 1, /control character U\+007F/],
  ['NUL in a comment', '\n# \u0000', 2, /control character U\+0000/],
  ['form feed in a comment', 'k = "a" # \f', 1, /control character U\+000C/],
  ['vertical tab in basic', 'k = "\u000b"', 1, /control character U\+000B/],
  ['unit separator in multi-line literal', `k = ${A}\u001f${A}`, 1, /control character U\+001F/],
  ['backspace in multi-line basic', `k = ${Q}\b${Q}`, 1, /control character U\+0008/],
  ['bare CR between pairs', 'a = "1"\rb = "2"', 1, /bare CR/],
  ['bare CR on its own line', '\n\r', 2, /bare CR/],
  ['bare CR in a comment', '# a\rb', 1, /bare CR/],
  ['bare CR in basic', 'k = "\r"', 1, /bare CR/],
  ['bare CR in multi-line basic', `k = ${Q}a\rb${Q}`, 1, /bare CR/],
  ['bare CR right after the opening delimiter', `k = ${A}\ra${A}`, 1, /bare CR/],
  ['bare CR after a line-ending backslash', `k = ${Q}a\\\n\rb${Q}`, 2, /bare CR/],

  ['unclosed basic', 'k = "a', 1, /unclosed string/],
  ['a newline in basic', '\nk = "a\nb"', 2, /unclosed string/],
  ['a newline in literal', "k = 'a\r\nb'", 1, /unclosed string/],
  ['unclosed multi-line basic, named by its first line', `\nk = ${Q}a\nb""`, 2, /unclosed string/],
  ['unclosed multi-line literal', `k = ${A}a''`, 1, /unclosed string/],
  ['an escaped quote does not close', 'k = "a\\"', 1, /unclosed string/],
  ['an escaped quote leaves only two to close', `k = ${Q}a\\${Q}`, 1, /unclosed string/],
  ['six quotes after content', `k = ${Q}a${Q}${Q}`, 1, /too many quotes/],
  ['nine quotes', `k = ${Q}${Q}${Q}`, 1, /too many quotes/],
  ['six apostrophes after content', `k = ${A}a${A}${A}`, 1, /too many quotes/],
  ['three quotes in the middle end the string', `k = ${Q}a${Q}b${Q}`, 1, /text after/],
  ['text after an empty multi-line string', `k = ${Q}${Q}a`, 1, /text after/],
  ['text after a value', 'k = "a" b', 1, /text after/],
  ['a second quote after a value', 'k = "a""', 1, /text after/],
  ['two pairs on one line', 'a = "1" b = "2"', 1, /text after/],

  ['a duplicate key', 'k = "1"\n\nk = "2"', 3, /duplicate key/],
  ['a duplicate through another spelling', 'k = "1"\n"\\u006b" = "2"', 2, /duplicate key/],
  ['a multi-line string as a key', `${Q}k${Q} = "1"`, 1, /key/],
  ['no key', '= "1"', 1, /invalid key/],
  ['a non-ASCII bare key', 'é = "1"', 1, /invalid key/],
  ['a byte order mark', '\ufeffk = "1"', 1, /invalid key/],
  ['no equals sign', 'k "1"', 1, /expected "="/],
  ['no value', 'k =\n"1"', 1, /missing value/],
  ['only a comment as the value', 'k = # "1"', 1, /missing value/],

  ['a table', '[t]', 1, /not supported by this reader/],
  ['an array of tables', 'a = "1"\n[[t]]', 2, /not supported by this reader/],
  ['a dotted key', 'a . b = "1"', 1, /not supported by this reader/],
  ['a number', 'k = 1', 1, /not supported by this reader/],
  ['a boolean', 'k = true', 1, /not supported by this reader/],
  ['a date', 'k = 1979-05-27', 1, /not supported by this reader/],
  ['an array', 'k = ["a"]', 1, /not supported by this reader/],
  ['an inline table', 'k = { a = "1" }', 1, /not supported by this reader/],
];

const PYTHON = ['python3', 'python', 'py'].find(cmd => spawnSync(cmd, ['-c', 'import sys; sys.exit(sys.version_info < (3, 11))']).status === 0);

const TOMLLIB = `
import json, sys, tomllib
print(json.dumps([tomllib.loads(doc) for doc in json.loads(sys.stdin.buffer.read())]))
`;

describe('readToml', () => {
  it.each(VALID)('reads %s', (_title, doc, expected) => {
    expect(readToml(doc)).toStrictEqual(expected);
  });

  it.each(INVALID)('refuses %s', (_title, doc, line, reason) => {
    expect(() => readToml(doc)).toThrow(new RegExp(`^line ${line}: .*${reason.source}`));
  });

  it.skipIf(!PYTHON)('agrees with tomllib on every valid case', () => {
    // tomllib turns CRLF into LF in the whole document first, so both get the same LF text.
    const docs = VALID.map(([, doc]) => doc.replace(/\r\n/g, '\n'));
    const run = spawnSync(PYTHON!, ['-I', '-c', TOMLLIB], { input: JSON.stringify(docs), encoding: 'utf8' });
    expect(run.status, run.stderr).toBe(0);
    const theirs = JSON.parse(run.stdout) as Record<string, string>[];
    expect(theirs).toHaveLength(docs.length);
    docs.forEach((doc, i) => expect(readToml(doc), VALID[i]![0]).toStrictEqual(theirs[i]));
  });
});
