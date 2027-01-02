const everySession=false;
/**
 * agents-universe guard for Codex. agents-universe wrote this file, and "agents doctor" compares it with the one the package ships.
 * Codex runs it before a tool call, through the entry in .codex/hooks.json. Three rules:
 *   1. No destructive command without a human: for our specialists and our lead, or for every session when line 1 says true.
 *   2. Our specialists start no further agent, and our lead starts no agent without a named role.
 *   3. code-reviewer and repo-index only read: their commands are checked against a list of readers.
 * The guard is no full lock; a reviewer's commands are checked against a list.
 * To restore this file, run in your own terminal, in the folder that holds this .codex folder:
 *   npx agents-universe update software-engineering -t codex --force
 */
(() => {
const SPECIALISTS = new Set(['backend-architect', 'frontend-architect', 'code-reviewer', 'repo-index']);
const READ_ONLY = new Set(['code-reviewer', 'repo-index']);
// Codex's own tools that only read or wait, by their exact names. The resource tools reach every connected service (ADR 0155).
const ONLY_READ = new Set(['update_plan', 'view_image', 'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource',
  'get_context_remaining', 'current_time', 'sleep', 'environment_info', 'wait_for_environment', 'list_agent_models']);
const NO_ROLE = new Set(['', 'default', 'worker', 'explorer']);
const LEAD_WORDS = ['Loading this Skill makes', 'this session the lead'].join(' ');
const ALWAYS_CHECKED = 6000;
const SLOW_ABOVE = 1000000000;

// The destructive rules, the same text as in the guard for Claude Code. ps: PowerShell, c: the command, f: a file path.
const destructiveReason = (ps, c, f) => {
const AS=/^[A-Za-z_]\w*=/;
const KW=new Set(["{","!","then","do","else","if","while","until"]),W=new Set(["env","command","exec","nohup","time","builtin","xargs","nice","timeout",...KW]),A=new Set(["sudo","doas","pkexec","runas"]),S=new Set(["shutdown","reboot","halt","poweroff","stop-computer","restart-computer"]),SH=new Set(["bash","sh","zsh","dash","ksh","fish","pwsh","powershell","cmd","eval"]);
const B=w=>(/^([\/\\]|[A-Za-z]:[\/\\])/.test(w)?w.replace(/^.*[\/\\]/,""):w).replace(/\.exe$/i,"").toLowerCase();
const K=s=>{const o=[];let t="",q="";for(let i=0;i<s.length;i++){const h=s[i];if(q){if(h===q)q="";else t+=h}else if(h==='"'||h==="'")q=h;else if(/\s/.test(h)){if(t){o.push(t);t=""}}else t+=h}if(t)o.push(t);return o.map(h=>h.replace(/\u0002/g,"(").replace(/\u0003/g,")"))};
const Z=(k,a)=>{while(a<k.length){const w=B(k[a]);if(AS.test(k[a])){a++;continue}if(!W.has(w))return a;if(w==="command"&&/^-[vV]$/.test(k[a+1]||""))return a;a++;if(KW.has(w))continue;const v=w==="env"?/^-[uSCP]$/:w==="timeout"?/^-[sk]$/:w==="nice"?/^-n$/:w==="xargs"?/^-[IJnPLdEsa]$/:null;while(a<k.length&&k[a][0]==="-")a+=v&&v.test(k[a])?2:1;if(w==="timeout")a++}return a};
const Y=h=>{h=h.slice(Math.max(h.lastIndexOf(";"),h.lastIndexOf("&"),h.lastIndexOf("|"),h.lastIndexOf("\n"),h.lastIndexOf("("))+1);const k=K(h);return SH.has(B(k[Z(k,0)]||""))};
const F=h=>h.length<64&&/^-[a-z]*r[a-z]*$/i.test(h);
const X=x=>{if(x.length>4096)return false;let p=x.replace(/\\/g,"/").replace(/\/\*+$/,""),e=p.length;while(e>0&&p[e-1]==="/")e--;p=e?p.slice(0,e):"/";return /^(\/|~|\$home|\$\{home\}|\$env:userprofile|%userprofile%|\.\.?|\*|\.git|[a-z]:|\/(bin|boot|dev|etc|home|lib\w*|opt|root|sbin|usr|var)|[a-z]:\/(windows|users|program files( \(x86\))?|programdata))$/.test(p.toLowerCase())};
const U=b=>{let o="",d=0;for(let k=0;k<b.length;k++){const h=b[k];if(!ps&&h==="\\"&&k+1<b.length){const g=b[++k];o+=h+(";&|\n\`()$\"".includes(g)?(g==="("?"\u0002":g===")"?"\u0003":"\u0001"):g)}else if(h==="$"&&b[k+1]==="("){o+="$(";k++;d++}else if(h==="("&&d>0){o+=h;d++}else if(h===")"&&d>0){o+=h;d--}else if(d===0&&";&|\n()".includes(h))o+=h==="("?"\u0002":h===")"?"\u0003":"\u0001";else o+=h}return o};
const Hd=(x,Q)=>{const re=/(?<!<)<<(?!<)(-?)[ \t]*(?:"([^"\n]*)"|'([^'\n]*)'|([A-Za-z_][\w.-]*))/g;let o="",p=0,m,le=-2,bud=200000;
while((m=re.exec(x))!==null){const dl=m[2]??m[3]??m[4];if(le<re.lastIndex)le=x.indexOf("\n",re.lastIndex);const eo=le;if(eo<0)break;
let s=eo+1,e=s,f=-1,c=0;while(e<=x.length&&c<5000&&bud>0){c++;bud--;const ne=x.indexOf("\n",e),ln=x.slice(e,ne<0?x.length:ne).replace(/\r$/,"");if((m[1]?ln.replace(/^\t+/,""):ln)===dl){f=e;break}if(ne<0)break;e=ne+1}
if(f<0)continue;const be=f,pre=x.slice(Math.max(0,m.index-200),m.index),cut=Math.max(pre.lastIndexOf(";"),pre.lastIndexOf("&"),pre.lastIndexOf("|"),pre.lastIndexOf("("),pre.lastIndexOf("\`"),pre.lastIndexOf("\n")),k=K(pre.slice(cut+1)),a=Z(k,0);
const sh=(a<k.length&&SH.has(B(k[a])))||/\|\s*(?:[^\s|;&]*[\/\\])?(?:bash|sh|zsh|dash|ksh|fish|pwsh|powershell|cmd)(?:\.exe)?(?=\s|$)/i.test(x.slice(re.lastIndex,eo));
o+=x.slice(p,s);if(sh)Q.push(x.slice(s,be));p=be;re.lastIndex=be}
return o+x.slice(p)};
const D=(x,d)=>{const Q=[];x=Hd(x,Q).replace(/\\\r?\n/g," ").replace(/\`\r?\n/g," ").replace(/\r/g,"");const n=x.length;let z="",j=0;
while(j<n){const q=x[j];
if(q==="#"&&(j===0||/\s/.test(x[j-1]))){const e=x.indexOf("\n",j);j=e<0?n:e;continue}
if(q!=='"'&&q!=="'"){z+=q;j++;continue}
let e=j+1;while(e<n&&x[e]!==q)e+=q==='"'&&x[e]==="\\"&&!ps?2:1;
const b=x.slice(j+1,Math.min(e,n));
if(/(?:^|\s)(?:-[a-z]*c|-command|\/[ck])\s*$|(?:^|\s)eval\s*$/i.test(x.slice(Math.max(0,j-60),j))&&Y(x.slice(Math.max(0,j-200),j)))Q.push(q==='"'&&!ps?b.replace(/\\(.)/g,"$1"):b);
z+=q+(q==="'"?b.replace(/[;&|\n\`()]/g,h=>h==="("?"\u0002":h===")"?"\u0003":"\u0001"):U(b))+(e<n?q:"");j=e+1}
if(d<3)for(const p of Q){const y=D(p,d+1);if(y)return y}
for(const g of z.split(/[;&|\n\`()]|\$\(/)){const k=K(g),a=Z(k,0);if(a>=k.length)continue;
const v=B(k[a]),R=k.slice(a+1),N=R.filter(h=>h[0]!=="-").map(h=>h.toLowerCase());
if(d<3&&SH.has(v)){const ix=v==="eval"?-1:R.findIndex(h=>h.length<64&&/^(?:-[a-z]*c|-command|\/[ck])$/i.test(h));if(v==="eval"||(ix>=0&&ix<R.length-1)){const y=D(R.slice(ix+1).join(" "),d+1);if(y)return y}}
if(A.has(v)||v==="su"||(/^(start-process|saps|start)$/.test(v)&&/(^|\s)-verb[\s:=]+runas/i.test(R.join(" "))))return "sudo or another privilege escalation";
if(S.has(v)||(v==="init"&&/^[06]$/.test(N[0]||""))||(v==="systemctl"&&/^(poweroff|reboot|halt)$/.test(N[0]||"")))return "a shutdown or reboot";
const G=(u,w)=>{const o=N.indexOf(u);return o>=0&&N[o+1]===w};
if((v==="az"&&G("group","delete"))||(v==="gcloud"&&G("projects","delete"))||(v==="aws"&&/^(close-account|delete-organization)$/.test(N[N.indexOf("organizations")+1]||"")&&N.includes("organizations")))return "a cloud resource-group, project or account deletion";
if(/^mkfs(\.\w+)?$/.test(v)||v==="wipefs"||v==="diskpart"||/^(format-volume|clear-disk|initialize-disk)$/.test(v)||(v==="format"&&R.some(h=>/^[a-z]:$/i.test(h)))||(v==="dd"&&R.some(h=>h.startsWith("of=/dev/")&&!/^of=\/dev\/(null|zero|stdout|stderr|tty|fd\/\d+)$/.test(h)))||(v==="shred"&&R.some(h=>h.startsWith("/dev/"))))return "a disk or filesystem format";
if(/^(rm|rmdir|rd|del|erase|ri|remove-item|rimraf)$/.test(v)&&(v==="rimraf"||R.some(h=>F(h)||h==="--recursive"||h.toLowerCase()==="/s"))&&R.some(h=>h[0]!=="-"&&!/^\/[a-z]$/i.test(h)&&X(h)))return "a recursive delete of a root, home or project folder"}
return ""};
let r="";if(/\bgit\b[^;&|]*\bpush\b[^;&|]*(--force(?!-with-lease)\b|(^|\s)-f\b)/.test(c))r="git push --force";else if(/\bvercel\b[^;&|]*--prod\b/.test(c))r="vercel --prod";else if(/(^|\/)\.env(\.(?!example$)[^\/]+)?$/.test(f)||/>\s*(\S*\/)?\.env(\.(?!example\b)\S+)?(\s|$)/.test(c))r="a .env write";else if(c){try{r=D(c,0)}catch(e){r="a command the guard could not analyse"}}
return r;
};

// A connected server's tool, judged as the read-only guard for Claude Code judges it.
const mcpReason = (n, i) => {
  const t = n.split('__').pop();
  if ((/^mcp__/.test(n)&&/^(create|update|delete|push|merge|write|edit|fork|add|remove|set|run|execute|apply|deploy|upload|reset|rebase|restore|cancel|approve|issue_write|sub_issue_write|request|call|send|submit|abort|start|firecrawl_(?!(search|scrape|map)$)|alexandria_library_read|fetch-actor-mcp-tool-list|apify-)/.test(t))) return n + ' would change state, and this role only reads and reports.';
  const v=/^mcp__/.test(n)?n.split("__").slice(1,-1).join("__"):"";
  if ((/firecrawl/i.test(v)&&!/^firecrawl_(search|scrape|map)$/.test(t))||(/apify/i.test(v)&&!/^(search-actors|fetch-actor-details|search-apify-docs|fetch-apify-docs|get-actor-run|get-dataset|get-dataset-items|get-key-value-store|get-key-value-store-keys|get-key-value-store-record)$/.test(t))) return n + ' is not one of the search and read tools of this server that this role may use.';
  if (/^mcp__.*__firecrawl_/.test(n)&&[i,i.scrapeOptions||{}].some(o=>["actions","profile","webhook","alexandria"].some(k=>o[k]!=null))) return n + ' with actions, a profile, a webhook or a data provider call would do more than read.';
  return '';
};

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

// Splits a command into statements; each part of a pipe is one. A statement is a list of words. Returns null for anything besides
// running commands one after another (a write, a substitution, a background job) and for text that could be read in two ways.
const splitCommand = (source, ps, windows) => {
  // Bash keeps the carriage return of a Windows line ending, so a backslash before one does not join the lines.
  if (!ps && source.includes('\\\r')) return null;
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
  // Can this character start a variable's name? PowerShell takes letters of any language, ^ and : too.
  const variable = at => /^[\p{L}\p{N}_?^:*@#!$-]/u.test(text.slice(at, at + 2));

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
      // For PowerShell on Windows /dev/null is a path.
      if (!target || (target === '&1' && stream !== '2') || (target === '/dev/null' && ps && (windows || stream !== '2'))) return null;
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
const PLAIN = /\s+|\$_(?:\.[A-Za-z_]\w*)*|\$(?:true|false|null)(?![\w:])|\[\d+(?:\.\.\d+)?\](?:\.[A-Za-z_]\w*)*|'[^']*'|"[^"$\x60\\]*"|-[ci]?(?:eq|ne|lt|gt|le|ge|like|notlike|match|notmatch|contains|notcontains|in|notin|replace|split|join|and|or|not|xor|f)(?![\w-])|\d+(?:\.\d+)?(?:kb|mb|gb)?|[!+\-*\/%,]/iy;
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

// compare and write are left out: Bash has programs of those names.
const CMDLETS = new Set(['get-content', 'gc', 'get-childitem', 'gci', 'get-item', 'gi', 'get-command', 'gcm', 'get-location', 'gl', 'get-filehash',
  'test-path', 'resolve-path', 'rvpa', 'join-path', 'split-path', 'select-string', 'sls', 'select-object', 'select', 'where-object', '?',
  'foreach-object', 'foreach', '%', 'sort-object', 'group-object', 'group', 'measure-object', 'measure', 'compare-object',
  'format-table', 'ft', 'format-list', 'fl', 'out-string', 'write-output', 'set-location', 'sl', 'convertfrom-json', 'convertto-json']);
// Readers whose names PowerShell on Windows takes for cmdlets of its own.
const ALIASES = new Set(['echo', 'cd', 'pwd', 'type', 'dir', 'ls', 'cat']);
// The parameters every cmdlet has that set a variable, whole, shortened or by their short names.
const setsVariable = arg => {
  const name = /^-([A-Za-z]+)(?::|$)/.exec(arg);
  if (!name) return false;
  const given = name[1].toLowerCase();
  return ['ov', 'pv', 'ev', 'wv', 'iv'].includes(given) || SETTERS.some(([one, least]) => given.length >= least && one.startsWith(given));
};
const SETTERS = [['outvariable', 3], ['pipelinevariable', 2], ['errorvariable', 3], ['warningvariable', 3], ['informationvariable', 3]];
// A variable can hold a script block, which a cmdlet then runs. These variables cannot.
const OTHER_VARIABLE = /\$(?!(?:_|true|false|null|HOME|PWD)(?![\p{L}\p{N}_?:])|env:)[\p{L}\p{N}_?^:*@#!$-]/iu;
// Does Bash expand a brace in this word, into several words?
// A comma or .. anywhere from the first { to the last } counts: a brace in between does not surely end the group for Bash.
const expandsBraces = value => {
  const first = value.indexOf('{');
  return first >= 0 && /,|\.\./.test(value.slice(first + 1, Math.max(first + 1, value.lastIndexOf('}'))));
};
const BLOCK_CMDLETS = new Set(['where-object', 'where', '?', 'foreach-object', 'foreach', '%', 'select-object', 'select', 'sort-object', 'sort',
  'group-object', 'group', 'measure-object', 'measure', 'format-table', 'ft', 'format-list', 'fl']);
const FOREACH = new Set(['foreach-object', 'foreach', '%']);

// May this statement run for a role that only reads? windows: the machine, ps: the shell the text is read for.
const readingStatement = (words, ps, windows, depth) => {
  const [head, ...args] = words;
  if (head.quoted || head.expands || head.block !== undefined) return false;
  const name = head.value.toLowerCase().replace(/^(rg|git|grep|where|node|python|python3|pwsh|powershell|bash)\.exe$/, '$1');

  if (/^(pwsh|powershell|bash|sh)$/.test(name)) {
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

  // where is Where-Object in PowerShell everywhere; sort and diff are aliases of cmdlets on Windows.
  const alias = ps && (name === 'where' || (windows && (name === 'sort' || name === 'diff')));
  const cmdlet = CMDLETS.has(name) || alias;
  if (ps && (cmdlet || (windows && ALIASES.has(name)))
    && args.some(one => one.block === undefined && (setsVariable(one.value) || (one.expands && OTHER_VARIABLE.test(one.value))))) return false;
  if (cmdlet) {
    // Bash has no cmdlets. On Windows the command itself is most often PowerShell, and that reading decides; inside bash -c it is Bash.
    if (!ps) return windows && depth === 0;
    if (FOREACH.has(name) && args.some(one => one.block === undefined && !/^-(process|begin|end)$/i.test(one.value))) return false;
    return args.every(one => one.block === undefined
      || (BLOCK_CMDLETS.has(name) && (plainExpression(one.block) || (depth < 5 && readingCommand(one.block, ps, windows, depth + 1)))));
  }

  if (!PROGRAMS.has(name) || args.some(one => one.block !== undefined)) return false;
  const check = PROGRAMS.get(name);
  if (!check) return true;
  // For these the options decide, so no argument may turn into an option after this check.
  // PowerShell hands the parts of a,b to a program one by one. A pattern like *.ts may stand for a file named like an option.
  // PowerShell on Linux expands such a pattern for a program too.
  if (args.some(one => one.expands || (ps ? one.comma && /^,|,$|,-/.test(one.value) : one.brace && expandsBraces(one.value))
    || (!(ps && windows) && one.glob && /^[-*?\[]/.test(one.value)))) return false;
  const values = args.map(one => one.value);
  // For git and uniq the position of an argument decides, so no double quote at all.
  if (ps && windows && (splitsOnWindows(values) || ((name === 'git' || name === 'uniq') && values.some(value => value.includes('"'))))) return false;
  return check(values, args);
};

// Windows PowerShell may drop an empty argument, and does not protect a double quote inside one, or a backslash at the end of one with
// white space: the program can then see more, or other, arguments than were written.
const splitsOnWindows = values => values.includes('') || values.some(value => /\s/.test(value) && value.endsWith('\\'))
  || (values.some(value => value.includes('"')) && values.some(value => /\s-/.test(value.replace(/"/g, ''))));

const readingCommand = (text, ps, windows, depth) => {
  const statements = splitCommand(text, ps, windows);
  return statements !== null && statements.every(one => readingStatement(one, ps, windows, depth));
};

// Is our lead loaded in this session? true or false, or null when the transcript cannot be read.
const leadState = file => {
  try {
    const fs = require('node:fs');
    if (typeof file !== 'string' || !fs.statSync(file).isFile()) return null;
    const handle = fs.openSync(file, 'r');
    try {
      const words = Buffer.from(LEAD_WORDS);
      const piece = Buffer.alloc(65536 + words.length);
      let kept = 0;
      for (;;) {
        const read = fs.readSync(handle, piece, kept, 65536, null);
        if (!read) return false;
        const end = kept + read;
        if (piece.subarray(0, end).includes(words)) return true;
        // The words may begin in one piece and end in the next.
        kept = Math.min(words.length - 1, end);
        piece.copy(piece, 0, end - kept, end);
      }
    } finally {
      fs.closeSync(handle);
    }
  } catch (error) {
    return null;
  }
};

const refuse = reason => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
};
// The guard cannot judge: it refuses, and says what to do.
const failed = what => {
  // The script stands in .codex/hooks of the folder to restore it in; a worktree with its own copy runs that one.
  const folder = typeof __dirname === 'string' ? require('node:path').resolve(__dirname, '..', '..') : 'the folder that holds this .codex folder';
  const line = 'agents-universe guard: ' + what + ' The call is refused. To restore the guard, run in your own terminal, in ' + folder + ': npx agents-universe update software-engineering -t codex --force';
  process.stderr.write(line + '\n');
  refuse(line);
};

// About how many steps the patterns for a forced push, vercel --prod and a redirect to .env take: each reads on from every place it may start.
const slowSteps = command => {
  let steps = 0;
  for (const part of command.split(/[;&|]/)) {
    let gits = 0;
    for (const found of part.matchAll(/\b(git|push|vercel)\b/g)) {
      const rest = part.length - found.index;
      steps += found[1] === 'push' ? gits * rest : rest;
      if (found[1] === 'git') gits += 1;
    }
  }
  for (const [word] of command.matchAll(/\S+/g)) {
    for (let at = word.indexOf('>'); at >= 0; at = word.indexOf('>', at + 1)) steps += word.length - at;
  }
  return steps;
};

const judge = input => {
  const tool = String(input.tool_name || '');
  const given = input.tool_input;
  const args = given && typeof given === 'object' && !Array.isArray(given) ? given : null;
  const role = input.agent_type;
  const main = role === undefined || role === null;
  const deny = reason => refuse('agents-universe guard: ' + reason);
  const server = tool.startsWith('mcp__');

  const start = !server && tool.endsWith('spawn_agent');
  // A new agent, or new work for one.
  if (!server && SPECIALISTS.has(role) && (start || /(followup_task|send_input|resume_agent)$/.test(tool))) {
    return deny('a specialist starts no further agent. Delegation is the job of the lead; report back to it.');
  }
  if (start && main) {
    const asked = args && args.agent_type;
    if ((typeof asked !== 'string' || NO_ROLE.has(asked.trim().toLowerCase())) && leadState(input.transcript_path) === true) {
      return deny('the lead starts a specialist by its name (agent_type), not a built-in or unnamed agent.');
    }
  }

  const windows = process.platform === 'win32';
  const shell = tool === 'Bash';
  const command = (shell || tool === 'apply_patch') && args && typeof args.command === 'string' ? args.command : null;
  const held = () => everySession || SPECIALISTS.has(role) || (main && leadState(input.transcript_path) !== false);
  let reason = '';
  if (shell && command !== null && command.length > ALWAYS_CHECKED && slowSteps(command) > SLOW_ABOVE) {
    return held() ? deny('a command too long for the guard to check. Split it into shorter ones, or write files with apply_patch.') : undefined;
  }
  if (command !== null && shell) {
    reason = destructiveReason(false, command, '') || (windows ? destructiveReason(true, command, '') : '');
  } else if (command !== null) {
    // A patch is judged by the files it names, never by its content.
    for (const header of command.matchAll(/^[ \t]*\*\*\* (?:Add File|Update File|Delete File|Move to):(.*)$/gm)) {
      reason = reason || destructiveReason(false, '', header[1].trim().replace(/\\/g, '/'));
    }
  }
  if (reason && held()) {
    const needs = reason === 'a command the guard could not analyse' ? '.' : ' requires explicit human approval outside the agent session.';
    return deny(reason + needs + ' Do not try another form. Ask the user to run it in their own terminal if they mean it.');
  }

  if (READ_ONLY.has(role)) {
    if (shell) {
      const reads = command !== null && readingCommand(command, false, windows, 0) && (!windows || readingCommand(command, true, windows, 0));
      if (!reads) return deny('this role only reads: use readers such as rg, grep, find, cat, sed -n, Get-Content, Select-String and reading git commands, joined by pipes, writing no file and running no code. No variables or parentheses outside quotes; quote braces and patterns such as \'*.md\'; in PowerShell use 2>$null; ";" and "&&" are fine.');
    } else if (server) {
      const why = mcpReason(tool, args || {});
      if (why) return deny(why);
    } else if (!ONLY_READ.has(tool) && !/(wait_agent|list_agents|send_message)$/.test(tool)) {
      return deny(tool + ' is not a tool of a role that only reads and reports. Report back instead.');
    }
    return;
  }
  if (command === null && (shell || tool === 'apply_patch')) {
    process.stdout.write(JSON.stringify({ systemMessage: 'agents-universe guard: the input of a ' + tool + ' call could not be read, so it was not checked.' }));
  }
};

try {
  let text = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', piece => { text += piece; });
  process.stdin.on('error', () => failed('the input of this tool call could not be read.'));
  process.stdin.on('end', () => {
    try {
      let input;
      try { input = JSON.parse(text.trim()); } catch (error) { input = null; }
      if (input === null || typeof input !== 'object' || Array.isArray(input)) failed('the input of this tool call could not be read.');
      else judge(input);
    } catch (error) {
      failed('its script failed.');
    }
  });
} catch (error) {
  failed('its script failed.');
}
})();
// The entry in hooks.json refuses the call unless it gets this value, so an empty or cut-off file never counts. Keep it the last line.
module.exports = 'whole';
