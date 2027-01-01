/**
 * A strict reader for a small part of TOML 1.0.0, for tests only: comments, blank lines and top-level `key = string`.
 * Everything else throws, so nothing passes unread.
 */

const SHORT_ESCAPES = new Map<string, string>([['b', '\b'], ['t', '\t'], ['n', '\n'], ['f', '\f'], ['r', '\r'], ['"', '"'], ['\\', '\\']]);

export function readToml(text: string): Record<string, string> {
  let pos = 0;
  const entries = new Map<string, string>();

  function fail(message: string, at: number = pos): never {
    throw new Error(`line ${text.slice(0, at).split('\n').length}: ${message}`);
  }

  /** Length of the newline at `at`: LF or CRLF, else 0. */
  function newlineAt(at: number): number {
    if (text[at] === '\n') return 1;
    return text.startsWith('\r\n', at) ? 2 : 0;
  }

  /** Takes one character that may stand in a comment or a string: tab, or anything but a control character. */
  function readChar(): string {
    const code = text.codePointAt(pos)!;
    const name = `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
    if (code === 0x0d && !newlineAt(pos)) fail('bare CR');
    if ((code < 0x20 && code !== 0x09) || code === 0x7f) fail(`control character ${name}`);
    // codePointAt gives a surrogate only when it is unpaired, which UTF-8 cannot hold.
    if (code >= 0xd800 && code <= 0xdfff) fail(`lone surrogate ${name}`);
    const char = String.fromCodePoint(code);
    pos += char.length;
    return char;
  }

  function skipSpace(): void {
    while (text[pos] === ' ' || text[pos] === '\t') pos++;
  }

  function skipComment(): void {
    if (text[pos] !== '#') return;
    while (pos < text.length && !newlineAt(pos)) readChar();
  }

  /** At a backslash in a basic string. */
  function readEscape(multiline: boolean): string {
    pos++;
    const kind = text[pos] ?? '';
    const short = SHORT_ESCAPES.get(kind);
    if (short !== undefined) {
      pos++;
      return short;
    }
    if (kind === 'u' || kind === 'U') {
      const length = kind === 'u' ? 4 : 8;
      const hex = text.slice(pos + 1, pos + 1 + length);
      if (hex.length !== length || !/^[0-9A-Fa-f]+$/.test(hex)) fail(`\\${kind} needs ${length} hex digits`);
      const code = Number.parseInt(hex, 16);
      if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) fail(`\\${kind}${hex} is not a Unicode scalar value`);
      pos += 1 + length;
      return String.fromCodePoint(code);
    }
    if (multiline) {
      // Line-ending backslash: only spaces and tabs up to the newline, then all blank space is dropped.
      let end = pos;
      while (text[end] === ' ' || text[end] === '\t') end++;
      if (newlineAt(end)) {
        pos = end;
        while (text[pos] === ' ' || text[pos] === '\t' || newlineAt(pos)) pos += newlineAt(pos) || 1;
        return '';
      }
    }
    return fail('unknown escape');
  }

  /** At the opening quote of any of the four string forms. */
  function readString(): string {
    const start = pos;
    const quote = text[pos]!;
    const multiline = text.startsWith(quote.repeat(3), pos);
    pos += multiline ? 3 : 1;
    if (multiline) pos += newlineAt(pos); // A newline right after the opening delimiter is trimmed.
    let value = '';
    while (pos < text.length) {
      if (text[pos] === quote) {
        if (!multiline) {
          pos++;
          return value;
        }
        let run = 1;
        while (text[pos + run] === quote) run++;
        // Three close the string; one or two more before them belong to it.
        if (run > 5) fail('too many quotes');
        pos += run;
        if (run >= 3) return value + quote.repeat(run - 3);
        value += quote.repeat(run);
      } else if (quote === '"' && text[pos] === '\\') {
        value += readEscape(multiline);
      } else if (newlineAt(pos)) {
        if (!multiline) break;
        // TOML lets a parser normalise CRLF here. This one keeps it as it is, so a test sees what was written.
        const length = newlineAt(pos);
        value += text.slice(pos, pos + length);
        pos += length;
      } else {
        value += readChar();
      }
    }
    return fail('unclosed string', start);
  }

  function readKey(): string {
    if (text[pos] === '"' || text[pos] === "'") {
      if (text.startsWith(text[pos]!.repeat(3), pos)) fail('a multi-line string cannot be a key');
      return readString();
    }
    const bare = /[A-Za-z0-9_-]+/y;
    bare.lastIndex = pos;
    const match = bare.exec(text);
    if (!match) fail('invalid key');
    pos = bare.lastIndex;
    return match[0];
  }

  function readPair(): void {
    if (text[pos] === '[') fail('a table is not supported by this reader');
    const start = pos;
    const key = readKey();
    skipSpace();
    if (text[pos] === '.') fail('a dotted key is not supported by this reader');
    if (text[pos] !== '=') fail('expected "="');
    pos++;
    skipSpace();
    if (text[pos] !== '"' && text[pos] !== "'") {
      if (pos >= text.length || text[pos] === '#' || text[pos] === '\r' || text[pos] === '\n') fail('missing value');
      fail('a value that is not a string is not supported by this reader');
    }
    if (entries.has(key)) fail(`duplicate key ${JSON.stringify(key)}`, start);
    entries.set(key, readString());
  }

  while (pos < text.length) {
    skipSpace();
    if (pos < text.length && text[pos] !== '#' && text[pos] !== '\r' && text[pos] !== '\n') {
      readPair();
      skipSpace();
    }
    skipComment();
    if (pos >= text.length) break;
    const length = newlineAt(pos);
    if (!length) fail(text[pos] === '\r' ? 'bare CR' : 'text after a value');
    pos += length;
  }
  return Object.fromEntries(entries);
}
