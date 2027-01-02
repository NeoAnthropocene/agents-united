/**
 * ADR 0156, the read-only rule of Codex's guard: the programs a role that only reads may run, and for each the options that would run
 * another program or write a file. The text becomes part of the guard script (`codex-guard.ts`); see `codex-guard-shell.ts` for its rules.
 */
export const CODEX_PROGRAMS = String.raw`
// Is --name the start of one of these long options? Git and the GNU programs accept a shortened long option.
const longOption = (arg, refused) => {
  if (!arg.startsWith('--')) return false;
  const name = arg.slice(2).split('=')[0];
  return name !== '' && refused.some(one => one.startsWith(name));
};
// Short options may be joined (-ro) and may carry their value (-ofile): look at each letter up to the first that takes a value.
const shortOption = (arg, refused, takesValue) => {
  if (!/^-[^-]/.test(arg)) return false;
  for (const letter of arg.slice(1)) {
    if (refused.includes(letter)) return true;
    if (takesValue.includes(letter)) return false;
  }
  return false;
};
const without = (refusedLong, refusedShort, takesValue) => args =>
  !args.some(arg => longOption(arg, refusedLong) || shortOption(arg, refusedShort, takesValue));

const BRANCH_FLAG = /^(-[arv]+|--all|--remotes|--verbose|--list|--show-current|--no-color|--color(=.*)?|--sort=.*|--format=.*|--(no-)?contains(=.*)?|--(no-)?merged(=.*)?|--points-at(=.*)?|--abbrev(=.*)?|--no-abbrev|--column(=.*)?|--no-column)$/;
const TAG_FLAG = /^(-l|-i|-n\d*|--list|--ignore-case|--sort=.*|--format=.*|--(no-)?contains(=.*)?|--(no-)?merged(=.*)?|--points-at(=.*)?|--column(=.*)?|--no-column|--color(=.*)?)$/;
const LISTS = /^(-l|--list|--(no-)?contains(=.*)?|--(no-)?merged(=.*)?|--points-at(=.*)?)$/;
// A name after branch or tag creates one, unless the call lists.
const listing = (args, flag) => args.every(arg => !arg.startsWith('-') || flag.test(arg))
  && (args.every(arg => arg.startsWith('-')) || args.some(arg => LISTS.test(arg)));

const GIT_READS = new Set(['status', 'diff', 'log', 'show', 'blame', 'grep', 'ls-files', 'ls-tree', 'cat-file', 'rev-parse', 'rev-list', 'merge-base',
  'describe', 'shortlog', 'name-rev', 'for-each-ref']);
const GIT_LISTS = new Map([
  ['branch', args => listing(args, BRANCH_FLAG)],
  ['tag', args => listing(args, TAG_FLAG)],
  ['remote', args => args.every(arg => arg === '-v' || arg === '--verbose')
    || (args[0] === 'get-url' && args.slice(1).every(arg => arg === '--all' || arg === '--push' || !arg.startsWith('-')))
    || (args[0] === 'show' && args[1] === '-n' && args.length === 3 && !args[2].startsWith('-'))],
  ['worktree', args => args[0] === 'list' && args.slice(1).every(arg => /^(--porcelain|-v|--verbose|-z)$/.test(arg))],
  ['stash', args => args[0] === 'list' || args[0] === 'show'],
]);
// The short options that surely take the rest of a joined group as their value, for each command: after any other letter the group goes on.
const DIFF_VALUES = 'SGUlIL';
const GIT_VALUES = new Map([['grep', 'efmABC'], ['diff', DIFF_VALUES], ['log', DIFF_VALUES], ['show', DIFF_VALUES], ['stash', DIFF_VALUES],
  ['blame', 'LS'], ['ls-files', 'xX'], ['status', 'u'], ['shortlog', 'w']]);
// A signature in a format or a sort key makes git run gpg.
const signs = (arg, before) => /%\(\*?signature/.test(arg) || (arg.includes('signature') && (/^--so[a-z]*=/.test(arg) || /^--so[a-z]*$/.test(before)));
const git = args => {
  let at = 0;
  for (; at < args.length && args[at].startsWith('-'); at++) {
    if (args[at] === '-C') at++;
    else if (args[at] !== '--no-pager' && args[at] !== '--no-optional-locks') return false;
  }
  const name = args[at];
  const rest = args.slice(at + 1);
  if (rest.some((arg, index) => longOption(arg, ['output', 'ext-diff', 'ext-grep', 'textconv', 'filters', 'open-files-in-pager', 'show-signature', 'help'])
    || shortOption(arg, 'O', GIT_VALUES.get(name) || '') || /%[-+ ]?G/.test(arg) || signs(arg, rest[index - 1] || ''))) return false;
  if (GIT_READS.has(name)) return true;
  const lists = GIT_LISTS.get(name);
  return lists !== undefined && lists(rest);
};

// Only printing lines by number.
const SED_LINES = /^(?:\d+|\$)(?:,(?:\d+|\$))?p(?:;(?:\d+|\$)(?:,(?:\d+|\$))?p)*$/;
const sed = args => args[0] === '-n' && SED_LINES.test(args[1] || '') && !args.slice(2).some(arg => arg.startsWith('-'));

// A second file name is the file uniq writes, and a pattern may stand for two.
const uniq = (args, words) => {
  let files = 0;
  for (let at = 0; at < args.length; at++) {
    if (args[at] === '--') { files += args.length - at - 1; break; }
    if (/^-[fsw]$/.test(args[at])) at++;
    else if (!/^-./.test(args[at])) files++;
  }
  return files <= 1 && !words.some(one => one.glob);
};

const VERSIONS = new Map([['node', ['--version', '-v']], ['npm', ['--version', '-v']], ['git', ['--version', '-v']], ['rg', ['--version', '-V']],
  ['python', ['--version', '-V']], ['python3', ['--version', '-V']]]);

// The programs that read. null: no option of theirs writes or runs anything.
const PROGRAMS = new Map([
  ...['grep', 'cat', 'head', 'tail', 'wc', 'ls', 'dir', 'pwd', 'cd', 'cut', 'tr', 'nl', 'jq', 'echo', 'stat', 'du', 'basename', 'dirname',
    'realpath', 'which', 'where', 'type', 'true', 'false'].map(name => [name, null]),
  ['rg', without(['pre', 'pre-glob', 'hostname-bin', 'search-zip'], 'z', 'ABCEMTdefgjmrt')],
  ['git', git],
  // find takes whole words only.
  ['find', args => !args.some(arg => /^-(exec|ok|delete|fprint|fls)/.test(arg))],
  ['sed', sed],
  ['sort', without(['output', 'compress-program', 'temporary-directory'], 'oT', 'ktS')],
  ['uniq', uniq],
  ['tree', without(['output'], 'oR', '')],
  ['diff', without(['paginate'], 'l', 'UCWIxXFSL')],
  // The shell's own printf and test can set a variable or evaluate a subscript.
  ['printf', args => !args.some(arg => arg.startsWith('-v') || /%[-+ #0-9.*'hlLjztqI]*n/.test(arg))],
  ['test', args => !args.some(arg => arg === '-v' || arg === '-R' || arg.includes('['))],
]);
`;
