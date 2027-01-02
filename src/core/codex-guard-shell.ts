/**
 * ADR 0156, the read-only rule of Codex's guard: how a command line is split into statements, and which statements only read. The text
 * becomes part of `registry/hosts/codex/hooks/agents-universe-guard.cjs` (`codex-guard.ts`), so it is plain JavaScript a user can read.
 * It must hold no backtick and no dollar-brace, because it is written here as a raw template; a backtick is written as \x60.
 */
export const CODEX_SHELL_READER = String.raw`
// Splits a command into statements; each part of a pipe is one. A statement is a list of words. Returns null for anything besides
// running commands one after another (a write, a substitution, a background job) and for text that could be read in two ways.
const splitCommand = (source, ps) => {
  const text = source.replace(/\r\n/g, '\n');
  if (/[^\S \t\n]|[\x00-\x08\x0e-\x1f\x7f\x85\u2018-\u201f]/.test(text)) return null;
  const statements = [];
  let words = [];
  let word = null;
  let i = 0;
  const start = quoted => word || (word = { value: '', quoted });
  const endWord = () => { if (word) words.push(word); word = null; };
  const endStatement = () => { endWord(); if (words.length) statements.push(words); words = []; };
  const delimiter = at => at >= text.length || ' \t\n;|&>}'.includes(text[at]);
  const variable = at => /[A-Za-z0-9_?*@#!$-]/.test(text[at] || '');

  // A quoted part, from the quote at i. Leaves i behind the closing quote.
  const quotedPart = quote => {
    const opens = !word;
    start(opens);
    for (i++; i < text.length; i++) {
      const char = text[i];
      if (char === quote) {
        if (ps && text[i + 1] === quote) { word.value += quote; i++; continue; }
        i++;
        // PowerShell ends an argument that began with a quote at the closing quote; a comma carries on a list.
        return !(ps && opens && !delimiter(i) && text[i] !== ',');
      }
      if (quote === '"') {
        if (char === '\x60') return false;
        if (char === '$') {
          if ('({['.includes(text[i + 1] || ' ')) return false;
          if (variable(i + 1)) word.expands = true;
        }
        if (char === '\\' && !ps && '"\\$\x60\n'.includes(text[i + 1] || ' ')) { i++; if (text[i] !== '\n') word.value += text[i]; continue; }
      }
      word.value += char;
    }
    return false;
  };

  // Where the script block that opens at i ends, or -1.
  const blockEnd = () => {
    let depth = 0;
    let quote = '';
    for (let at = i; at < text.length; at++) {
      const char = text[at];
      if (quote) { if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === '#') return -1;
      else if (char === '{') depth++;
      else if (char === '}' && --depth === 0) return at;
    }
    return -1;
  };

  while (i < text.length) {
    const char = text[i];
    const next = text[i + 1] || '';
    if (char === ' ' || char === '\t') { endWord(); i++; }
    else if (char === '\n' || char === ';') { endStatement(); i++; }
    else if (char === '|') { if (next === '&') return null; endStatement(); i += next === '|' ? 2 : 1; }
    else if (char === '&') { if (next !== '&') return null; endStatement(); i += 2; }
    else if (char === '#' && !word) { const end = text.indexOf('\n', i); i = end < 0 ? text.length : end; }
    else if (char === '>') {
      // Only throwing output away, and sending errors to the normal output.
      const stream = word && !word.quoted && /^[12]$/.test(word.value) ? word.value : '';
      if (stream) word = null; else endWord();
      let at = i + 1;
      while (text[at] === ' ') at++;
      const target = ['$null', '/dev/null', '&1'].find(one => text.slice(at, at + one.length).toLowerCase() === one);
      if (!target || (target === '&1' && stream !== '2') || (target === '/dev/null' && ps && stream !== '2')) return null;
      i = at + target.length;
      if (!delimiter(i)) return null;
    }
    else if (char === '<' || char === '(' || char === ')' || char === '\x60') return null;
    else if (char === '"' || char === "'") { if (!quotedPart(char)) return null; }
    else if (char === '\\' && !ps) {
      if (next === '\n') { i += 2; continue; }
      start(false).value += next;
      i += 2;
    }
    else if (ps && char === '{') {
      const end = blockEnd();
      if (word || end < 0) return null;
      words.push({ value: '', block: text.slice(i + 1, end) });
      i = end + 1;
      if (!delimiter(i)) return null;
    }
    else if (ps && (char === '}' || (char === '@' && !word))) return null;
    else if (/[\u2013-\u2015]/.test(char)) return null;
    else {
      if (char === '$') {
        if (next && '({["\''.includes(next)) return null;
        if (variable(i + 1)) start(false).expands = true;
      }
      start(false).value += char;
      if (char === '{' || char === '}') word.brace = true;
      if (char === ',') word.comma = true;
      if (char === '*' || char === '?' || char === '[') word.glob = true;
      i++;
    }
  }
  endStatement();
  return ps && statements.some(one => one.some(part => part.value === '--%')) ? null : statements;
};

// A PowerShell expression on $_ that only compares, joins and reads properties: no method, no type, no assignment, no command.
const PLAIN = /\s+|\$_|\$(?:true|false|null)(?![\w:])|\.[A-Za-z_]\w*|\[\d+(?:\.\.\d+)?\]|'[^']*'|"[^"$\x60\\]*"|-[ci]?(?:eq|ne|lt|gt|le|ge|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split|join|and|or|not|xor|f)(?![\w-])|\d+(?:\.\d+)?(?:kb|mb|gb)?|[!+\-*\/%,]/iy;
const plainExpression = text => {
  PLAIN.lastIndex = 0;
  let before = '';
  while (PLAIN.lastIndex < text.length) {
    const found = PLAIN.exec(text);
    if (!found || (found[0] === before && (before === '+' || before === '-'))) return false;
    before = found[0];
  }
  return true;
};

const CMDLETS = new Set(['get-content', 'gc', 'get-childitem', 'gci', 'get-item', 'gi', 'get-command', 'gcm', 'get-location', 'gl', 'get-filehash',
  'test-path', 'resolve-path', 'rvpa', 'join-path', 'split-path', 'select-string', 'sls', 'select-object', 'select', 'where-object', '?',
  'foreach-object', 'foreach', '%', 'sort-object', 'group-object', 'group', 'measure-object', 'measure', 'compare-object', 'compare',
  'format-table', 'ft', 'format-list', 'fl', 'out-string', 'write-output', 'write', 'set-location', 'sl', 'convertfrom-json', 'convertto-json']);
const BLOCK_CMDLETS = new Set(['where-object', 'where', '?', 'foreach-object', 'foreach', '%', 'select-object', 'select', 'sort-object', 'sort',
  'group-object', 'group', 'measure-object', 'measure', 'format-table', 'ft', 'format-list', 'fl']);
const FOREACH = new Set(['foreach-object', 'foreach', '%']);

// May this statement run for a role that only reads? windows: the machine, ps: the shell the text is read for.
const readingStatement = (words, ps, windows, depth) => {
  const [head, ...args] = words;
  if (head.quoted || head.expands || head.block !== undefined) return false;
  const name = head.value.toLowerCase().replace(/^(rg|git|grep|where|node|python|python3|pwsh|powershell|bash)\.exe$/, '$1');

  if (/^(pwsh|powershell|bash|sh|zsh)$/.test(name)) {
    const powershell = name === 'pwsh' || name === 'powershell';
    let at = 0;
    while (powershell && args[at] && /^-(noprofile|noninteractive|nologo)$/i.test(args[at].value)) at++;
    const flag = powershell ? /^-(c|command)$/i : /^-l?c$/;
    const inner = args[at + 1];
    return depth < 3 && args.length === at + 2 && flag.test(args[at].value) && !inner.expands && inner.block === undefined
      && !(ps && windows && inner.value.includes('"')) && readingCommand(inner.value, powershell, windows, depth + 1);
  }

  const versions = VERSIONS.get(name);
  if (versions && args.length === 1 && versions.includes(args[0].value)) return true;

  // PowerShell's own sort and diff are aliases of cmdlets on Windows, and where is Where-Object there.
  const alias = ps && windows && (name === 'sort' || name === 'diff' || name === 'where');
  if (CMDLETS.has(name) || alias) {
    // A script block means something to PowerShell only.
    if (!ps) return windows || (!FOREACH.has(name) && !args.some(one => one.value.startsWith('{')));
    if (FOREACH.has(name) && args.some(one => one.block === undefined && !/^-(process|begin|end)$/i.test(one.value))) return false;
    return args.every(one => one.block === undefined
      || (BLOCK_CMDLETS.has(name) && (plainExpression(one.block) || (depth < 5 && readingCommand(one.block, ps, windows, depth + 1)))));
  }

  if (!PROGRAMS.has(name) || args.some(one => one.block !== undefined)) return false;
  const check = PROGRAMS.get(name);
  if (!check) return true;
  // For these the options decide, so no argument may turn into an option after this check.
  // PowerShell hands the parts of a,b to a program one by one. A pattern like *.ts may stand for a file named like an option.
  if (args.some(one => one.expands || (ps ? one.comma && /^,|,$|,-/.test(one.value) : one.brace || (one.glob && /^[*?\[]/.test(one.value))))) return false;
  const values = args.map(one => one.value);
  if (ps && windows && splitsOnWindows(values)) return false;
  return check(values, args);
};

// Windows PowerShell may drop an empty argument, and does not protect a double quote inside one: the program can then see more, or other,
// arguments than were written.
const splitsOnWindows = values => values.includes('')
  || (values.some(value => value.includes('"')) && values.some(value => /\s-/.test(value.replace(/"/g, ''))));

const readingCommand = (text, ps, windows, depth) => {
  const statements = splitCommand(text, ps);
  return statements !== null && statements.every(one => readingStatement(one, ps, windows, depth));
};
`;
