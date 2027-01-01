/**
 * ADR 0156 — the TOML of a Codex role file: written for our roles, and read just far enough to learn what a user's own role
 * file calls itself. Pure string work, no dependency.
 */

export interface CodexRole {
  name: string;
  description: string;
  instructions: string;
  /** The managed marker, written as a comment on line 1. */
  marker: string;
}

const lf = (text: string): string => text.replace(/\r\n?/g, '\n');
const unicodeEscape = (char: string): string => `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const basic = (text: string): string => `"${lf(text).replace(/[\\"]/g, '\\$&').replace(/[\x00-\x08\x0a-\x1f\x7f]/g, unicodeEscape)}"`;

/** The body of a `"""` string: no three quotes in a row, and no quote against the closing delimiter. */
function multiline(text: string): string {
  const source = lf(text);
  let out = '';
  let quotes = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (char === '"') {
      const escape = quotes === 2 || i === source.length - 1;
      out += escape ? '\\"' : '"';
      quotes = escape ? 0 : quotes + 1;
      continue;
    }
    quotes = 0;
    out += char === '\\' ? '\\\\' : char.replace(/[\x00-\x08\x0b-\x1f\x7f]/, unicodeEscape);
  }
  return out;
}

export function renderCodexRole({ name, description, instructions, marker }: CodexRole): string {
  // With the `u` flag a paired surrogate is one code point, so only a lone one matches.
  if ([name, description, instructions, marker].some(text => /\p{Surrogate}/u.test(text))) {
    throw new Error(`Codex role "${name}": the text has a lone surrogate, which TOML cannot hold.`);
  }
  if (/[\x00-\x08\x0a-\x1f\x7f]/.test(marker)) throw new Error(`Codex role "${name}": the marker must be one line without control characters.`);
  // TOML drops the line break right after `"""`, so one of the text's own survives.
  return `# ${marker}\nname = ${basic(name)}\ndescription = ${basic(description)}\ndeveloper_instructions = """\n${multiline(instructions)}"""\n`;
}

/** The index behind the string that starts at `start`, or -1 when it does not end. */
function stringEnd(text: string, start: number): number {
  const quote = text[start]!;
  const delimiter = text.startsWith(quote.repeat(3), start) ? quote.repeat(3) : quote;
  for (let i = start + delimiter.length; i < text.length; i++) {
    if (quote === '"' && text[i] === '\\') i++;
    else if (delimiter === quote && text[i] === '\n') return -1;
    else if (text.startsWith(delimiter, i)) {
      let end = i + delimiter.length;
      // A multi-line string may end in up to two quotes of its own.
      while (delimiter !== quote && end < i + 5 && text[end] === quote) end++;
      return end;
    }
  }
  return -1;
}

const ESCAPES: Record<string, string> = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };

/** The value of a string (with its quotes), or undefined when an escape in it is not TOML. */
function decode(raw: string): string | undefined {
  const multi = raw.length >= 6 && raw.startsWith(raw[0]!.repeat(3));
  // TOML drops the line break right after an opening delimiter of three.
  const inner = multi ? raw.slice(3, -3).replace(/^\n/, '') : raw.slice(1, -1);
  if (raw.startsWith("'")) return inner;
  let valid = true;
  // A backslash at the end of a line of a multi-line string takes the white space behind it away.
  const joined = multi ? inner.replace(/\\(?:[ \t]*\n[ \t\n]*|[\s\S])/g, part => (part.includes('\n') ? '' : part)) : inner;
  const value = joined.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[\s\S])/g, (_all, escape: string) => {
    const code = escape.length > 1 ? Number.parseInt(escape.slice(1), 16) : undefined;
    const char = code === undefined ? ESCAPES[escape] : code <= 0x10ffff ? String.fromCodePoint(code) : undefined;
    if (char === undefined) valid = false;
    return char ?? '';
  });
  return valid ? value : undefined;
}

/** The index behind the value that starts at `start`: the next line break outside every string, array and table. -1 when a string does not end. */
function valueEnd(text: string, start: number): number {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const char = text[i]!;
    if (char === '"' || char === "'") {
      i = stringEnd(text, i);
      if (i < 0) return -1;
      continue;
    }
    if (char === '#') {
      const lineEnd = text.indexOf('\n', i);
      i = lineEnd < 0 ? text.length : lineEnd;
      continue;
    }
    if (char === '[' || char === '{') depth++;
    else if (char === ']' || char === '}') depth--;
    else if (char === '\n' && depth <= 0) break;
    i++;
  }
  return i;
}

/** The top-level `name` of a TOML text, before the first table header; undefined when it cannot tell. Never throws. */
export function codexRoleName(text: string): string | undefined {
  const source = lf(text.replace(/^\ufeff/, ''));
  let at = 0;
  const take = (pattern: RegExp): string | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(source)?.[0];
    if (found !== undefined) at = pattern.lastIndex;
    return found;
  };
  const takeKey = (): string | undefined => {
    const bare = take(/[A-Za-z0-9_-]+/y);
    if (bare !== undefined) return bare;
    if (source[at] !== '"' && source[at] !== "'") return undefined;
    const end = stringEnd(source, at);
    if (end < 0) return undefined;
    const raw = source.slice(at, end);
    at = end;
    return decode(raw);
  };

  for (;;) {
    take(/(?:[ \t\n]|#[^\n]*)*/y);
    if (at >= source.length || source[at] === '[') return undefined;
    let key = takeKey();
    if (key === undefined) return undefined;
    while (take(/[ \t]*\.[ \t]*/y) !== undefined) {
      if (takeKey() === undefined) return undefined;
      key = '';
    }
    if (take(/[ \t]*=[ \t]*/y) === undefined) return undefined;
    if (key === 'name') {
      if (source[at] !== '"' && source[at] !== "'") return undefined;
      const end = stringEnd(source, at);
      if (end < 0) return undefined;
      const value = decode(source.slice(at, end));
      at = end;
      return take(/[ \t]*(?:#[^\n]*)?(?:\n|$)/y) === undefined ? undefined : value;
    }
    at = valueEnd(source, at);
    if (at < 0) return undefined;
  }
}
