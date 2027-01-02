import { describe, expect, it } from 'vitest';
import { CODEX_ALWAYS_CHECKED_LENGTH, CODEX_READ_ONLY_ROLES } from '../src/core/codex-guard.js';
import { hookInput, inProcess, inVm, shell } from './helpers/codex-guard.js';

/** The read-only rule of `code-reviewer` and `repo-index`: an allow-list of readers. */

const reviewer = { role: 'code-reviewer' };
const decide = (command: string, platform: NodeJS.Platform) => inVm(shell(command, reviewer), { platform });
const PLATFORMS = ['linux', 'win32'] as const;

/** Commands of programs both shells have. */
const REAL = [
  'git --no-optional-locks status --short --branch',
  "rg --files --hidden -g AGENTS.md -g '*.toml' -g agents-universe.json -g '!**/.git/**' -g '!**/node_modules/**' .",
  "rg --files --hidden --no-ignore -g 'AGENTS.md' .",
  'rg --files src',
  `rg -n '"\\.codex/agents/|"\\.agents/skills/(software-engineering-lead|workflow-review)/SKILL\\.md' .codex/.agents-universe/agents-universe.json`,
  "rg -n '^' src/price.js",
  'node --version',
];

/** Commands with PowerShell's cmdlets: they pass on Windows. Plain Bash on Linux has none of them. */
const REAL_CMDLETS = [
  "Get-Content -LiteralPath '.agents/skills/workflow-review/SKILL.md'",
  "Get-Content -LiteralPath 'a.toml','b.toml','c.json'",
  "Get-Content -LiteralPath 'package.json'",
  'Get-ChildItem Env:NODE_OPTIONS,Env:NODE_V8_COVERAGE -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name',
];

const READS = [
  'ls -la', 'dir', 'pwd', 'cd src && ls', 'cat a.txt | head -n 5 | wc -l', 'tail -n 20 a.log', 'tree src', 'tree -L 2', 'true', 'false || true', 'test -f a && true || false',
  "sed -n '1,120p' src/a.ts", "sed -n '5p;10,$p' a", 'grep -rn "foo$" src', 'rg "a$|b" src', 'find . -name "*.ts" -type f', 'find . -iname a -o -iname b -print',
  'sort a.txt | uniq -c | sort -rn', 'uniq -f 1 a.txt', 'cut -d: -f1 a | tr a-z A-Z | nl', 'diff a b', "jq '.scripts' package.json", 'echo hello', "printf '%s\\n' a", 'test -f a && echo yes || echo no',
  'stat a', 'du -sh .', 'basename a/b', 'dirname a/b', 'realpath a', 'which rg', 'where git', 'where.exe git', 'rg.exe --files',
  'git status 2>&1', 'rg foo >$null 2>&1', 'rg -n "a|b;c && d" src # a note; with rm',
  'node -v', 'npm --version', 'npm -v', 'git --version', 'rg -V', 'python --version', 'python -V',
  'git diff --stat HEAD~1', 'git log -p -n 3 --oneline', "git log --format='%h %s' -5", 'git show HEAD:src/a.ts', 'git blame -L 1,20 a', 'git grep -n foo', 'git ls-files', 'git ls-tree -r HEAD', 'git cat-file -p HEAD', 'git rev-parse --abbrev-ref HEAD', 'git rev-list --count HEAD', 'git merge-base main HEAD', 'git describe --tags', 'git shortlog -sn', 'git name-rev HEAD', 'git for-each-ref refs/heads', 'git -C ../other status', 'git --no-pager log -1',
  'git grep signature src', 'rg signature src/signature.ts', 'git log --grep=signature', 'git log -- src/signature.ts', 'git grep -e Oh src', 'git grep -n -C2 foo', 'git log -SOld -p', 'git diff -GOld', 'git for-each-ref --sort=-committerdate',
  'git branch', 'git branch -a -v', 'git branch -vv', 'git branch --show-current', "git branch --list 'feat/*'", 'git branch --contains HEAD', 'git tag', "git tag -l 'v*'", 'git remote', 'git remote -v', 'git remote get-url origin', 'git worktree list', 'git stash list', 'git stash show -p',
];

const CMDLET_READS = [
  'Set-Location src; Get-ChildItem', 'Get-Content a 2>$null', 'Get-Command node', 'Get-Location', 'Get-Item a', 'Get-FileHash a', 'Test-Path a', 'Resolve-Path a', 'Join-Path a b', 'Split-Path a/b', 'Select-String -Path a.txt -Pattern "x y"',
  'gc a | select -First 3', 'gci -Recurse -Filter *.ts | Measure-Object', 'sls -Pattern x a | Format-Table', 'Get-ChildItem | Sort-Object Length | Group-Object Extension | Format-List',
  'Compare-Object a b', 'Get-Content a | Out-String | Write-Output', 'Get-Content a.json | ConvertFrom-Json | ConvertTo-Json -Depth 5',
  'Get-ChildItem -ErrorAction SilentlyContinue', 'Get-Content $HOME/x', 'Get-ChildItem $env:TEMP', 'gci | Where-Object PSIsContainer -eq $false', 'Get-Content -Path a -Encoding utf8',
];

const REFUSED = [
  // run code
  'node --test', 'node tools/count-lines.mjs', "@'\nconsole.log(1)\n'@ | node --input-type=module -", 'npm test', 'npx prettier --check .', 'python -c "print(1)"', 'python -v', 'awk "{print}" a', 'make', './rg foo', '/tmp/cat a', 'Invoke-Expression "ls"', 'iex ls', '& rm a', '. ./a.ps1', 'env ls', 'time ls', 'xargs rm', 'Start-Process node', 'export A=1', 'A=1 ls', 'PATH=. rg foo', '$x = Get-Content a', '$env:A="1"; ls', 'rm a', 'Remove-Item a', 'Set-Content a x', 'Out-File a', 'Get-Content a | Set-Content b', 'Tee-Object a', 'tee a', 'mkdir x', 'git push', 'git commit -m x', 'git checkout .', 'git add -A', 'git fetch', 'git', 'git config a.b c',
  // names that are other programs in Bash
  'compare a b', 'write a',
  // write into a file
  'echo x > a', 'echo x >> a', 'ls >a', 'ls 2> a', 'ls &> a', 'ls >| a', 'ls *> a', 'rg foo 2>&1 > a', 'ls > /dev/sda', 'ls 2>/dev/nullx', 'ls >$nul', 'cat < a',
  // substitution, background, methods, assignment
  'echo $(rm a)', 'echo "$(rm a)"', 'echo `rm a`', 'echo "`rm a`"', 'cat <(rm a)', 'cat >(rm a)', 'ls & rm a', 'ls &', 'echo ${x:=1}', 'echo $((x=1))', "find . $'-delete'", '[System.IO.File]::Delete("a")', '(Get-Item a).Delete()', "Get-Item a | ForEach-Object Delete", 'gci | % -MemberName Delete', 'gci | ForEach-Object { $_.Delete() }', 'gci | % { Remove-Item $_ }', 'gci | Where-Object { Remove-Item a }', 'gci | % { [IO.File]::Delete($_) }', 'gci | % { $_.Length = 0 }', 'gci | % { $_.Length++ }', 'gci | Select-Object @{n="x";e={rm a}}', 'cat <<EOF\nx\nEOF', 'ls\nrm a', 'ls; rm a', 'ls | rm a', 'ls && rm a', 'ls || rm a', 'ls \r rm a',
  // a variable that may hold a script block, and a cmdlet that sets a variable
  'gci | Where-Object $function:mkdir', 'gci | % $function:mkdir', 'gc a | select $x', 'Get-Content -Path $function:prompt',
  'Get-Content a -OutVariable x', 'gc a -ov x', 'Get-ChildItem -PipelineVariable x', 'gci -pv:x', 'Get-Item a -ErrorVariable x', 'Get-Item a -ev x', 'Select-Object -WarningVariable x', 'Get-Item a -wv x',
  'Get-Item a -InformationVariable x', 'Get-Item a -iv x', 'Get-Item a -OutVa x', 'Get-Item a -errorv x', 'gci | Where-Object Name -eq x -ov y', "pwsh -c 'gc a -ov x'",
  // any $ that can start a PowerShell name
  'rg foo $é', 'rg "$é" x', 'rg "a$^b" x', 'rg $:x', 'rg "$ünv" x',
  // forms that could be read in two ways
  'echo \u201Ca\u201D', 'rg \u2018a', 'find . \u2013delete', 'find . -name x\u00A0-delete',
  // printf and test that assign or evaluate
  'printf -v PATH .', 'printf -vPATH .', "printf '%n' PATH", "printf '%ln' PATH", "printf '%hhn' PATH", "printf '%lln' PATH", "test -v 'a[$(rm a)]'",
  // readers' own ways to run a program or write a file
  'rg --pre sh foo', 'rg --pre=sh foo', "rg '--pre=sh' foo", 'rg --hostname-bin x foo', 'rg --hostname-bin=x foo', 'rg --search-zip foo', 'rg -z foo', 'rg -nz foo', 'echo --pre=x; rg $_ foo', 'rg foo --p*',
  'git grep -lOless foo', 'git grep -GOecho foo', 'git grep -2Oecho foo', 'git grep -EOless foo', 'git -c core.pager=x log', 'git -ccore.pager=x log', 'git --config-env=core.pager=X log', 'git --exec-path=. status', 'git -p log', 'git --paginate log', 'git diff --ext-diff', 'git diff --ext', 'git show --textconv HEAD:a', 'git cat-file --textconv HEAD:a', 'git cat-file --filters HEAD:a', 'git diff --output=a', 'git log --output a', 'git diff --outp=a', 'git grep -O foo', 'git grep -Oless foo', 'git grep -nOless foo', 'git grep --open-files-in-pager=x foo', 'git grep --open foo', 'git diff -Oorder', 'git grep --ext-grep foo', 'git log --show-signature', 'git log --format=%G?', 'git log --help', 'git --git-dir=x log',
  "git for-each-ref --format='%(signature)'", "git for-each-ref --format '%(*signature:grade)'", 'git for-each-ref --sort=signature', 'git for-each-ref --sort -signature',
  'git branch new', 'git branch -d x', 'git branch -D x', 'git branch -m a b', 'git branch --list -d x', 'git tag v1', 'git tag -d v1', 'git tag -a v1 -m x', 'git remote add a b', 'git remote show origin', 'git remote prune origin', 'git worktree add ../x', 'git stash', 'git stash pop', 'git stash push', 'git stash list --output=a',
  'git diff @{1..3}', 'git log {a,b}', 'find . -{delete,{}}',
  'find . -exec rm {} ;', 'find . -execdir rm {} +', 'find . -ok rm {} ;', 'find . -okdir rm {} ;', 'find . -delete', 'find . -de""lete', "find . '-delete'", 'find . -fprint a', 'find . -fprint0 a', 'find . -fprintf a x', 'find . -fls a', 'find . -{delete,print}', 'find . $x',
  'sed -i s/a/b/ a', 'sed -n -i 1p a', 'sed -n 1p -i a', 'sed -n "w out" a', "sed -n '1w out' a", "sed -n 'e rm a' a", "sed -n '1e' a", 'sed -n -f s.sed a', 'sed -n 1p -f s.sed', 'sed s/a/b/ a', 'sed 1p a', "sed -n 's/a/b/p' a", "sed -n -e '1p' a",
  'sort -o a b', 'sort -oa b', 'sort -ro a b', 'sort --output=a b', 'sort --outp=a b', 'sort --compress-program=sh a', 'sort --comp=sh a', 'sort -T . a', 'sort -T. a', 'sort --temporary-directory=. a', 'sort.exe /o a b',
  'uniq a b', 'uniq -c a b', 'uniq -- a b', 'uniq a*',
  // a name pattern that may turn into an option
  'rg foo *', 'find * -name a', 'sed -n 1p *', 'sort ?x', 'git diff [a-z]*',
  'tree -o a', 'tree -oa', 'tree -ao a', 'tree -Lo a', 'tree -Io a', 'tree -R -H .', 'tree --output=a',
  'diff -l a b', 'diff --paginate a b', 'diff --pag a b',
];

describe('the read-only rule', () => {
  describe.each(PLATFORMS)('on %s', platform => {
    it.each([...REAL, ...READS])('passes %j', command => {
      const answer = decide(command, platform);
      expect(answer.reason).toBe('');
      expect(answer.stdout).toBe('');
    });

    it.each(REFUSED)('refuses %j', command => {
      const answer = decide(command, platform);
      expect(answer.decision, command).toBe('deny');
      expect(answer.reason.startsWith('agents-universe guard:')).toBe(true);
    });
  });

  it.each([...REAL_CMDLETS, ...CMDLET_READS])('passes %j on Windows, and refuses it in plain Bash on Linux', command => {
    expect(decide(command, 'win32').reason).toBe('');
    expect(decide(command, 'linux').decision, command).toBe('deny');
  });

  it.each([
    'Get-Content --% a', "find . '-name'-delete", 'find . -name x,-delete', 'find . -name x, -delete', "find . -name 'a','-delete'", 'rg foo a,--pre=sh',
    'rg \'a" --pre=sh "\' x', 'find . -name \'a" -delete "\'', "git -C '' status push", 'pwsh -c \'Write-Output "a; ls"\'', 'bash -lc \'echo "a"\'',
    "rg 'a b\\' x", "find . -name 'a b\\' -o -name c", 'ls 2>/dev/null', 'rg -n foo 2> /dev/null', "pwsh -c 'ls 2>/dev/null'",
    'echo a -ov x', 'ls -ov x', 'cat a -OutVariable x', 'git show stash@{0}', 'git log @{u}',
    "git -C 'x\"' status '\"' a", "uniq 'a\" b'", 'gci | % { $_\n.other }',
  ])('on Windows refuses %j, which PowerShell reads its own way', command => {
    expect(decide(command, 'win32').decision, command).toBe('deny');
  });

  it.each(['rg -n foo 2>/dev/null', 'git stash show stash@{0}', 'git log @{u}..HEAD --oneline', 'git diff @{u}', "pwsh -c 'ls 2>/dev/null'", 'rg -n foo \\\n src'])(
    'passes %j on Linux, as Bash reads it', command => {
      expect(decide(command, 'linux').reason).toBe('');
    });

  it.each(["pwsh -c 'rg foo *'", "pwsh -c 'gci | % { $_\n.other }'"])('on Linux refuses %j, judged as PowerShell', command => {
    expect(decide(command, 'linux').decision, command).toBe('deny');
  });

  it('judges a command that continues on the next line', () => {
    expect(decide('rg -n foo \\\n src', 'win32').decision).toBe('deny');
  });

  it('names the allowed readers in its refusal', () => {
    const { reason } = decide('npm test', 'linux');
    for (const name of ['rg', 'sed -n', 'Get-Content', 'git']) expect(reason).toContain(name);
  });

  describe('a PowerShell script block', () => {
    const PASS = [
      "Get-ChildItem | Where-Object { $_.Name -like '*.ts' }", 'gci | ? { $_.Length -gt 100 -and -not $_.PSIsContainer }', 'Get-Content a | ForEach-Object { $_ -replace "a", "b" }',
      'gci | % { $_.FullName }', 'gci | Sort-Object { $_.Length }', 'gci | % { Get-Content $_ | Select-Object -First 1 }', 'gci | Where-Object -FilterScript { $_.Name -match \'x\' }', 'gc a | foreach { $_.Length + 1 }',
    ];
    it.each(PASS)('passes %j on Windows', command => { expect(decide(command, 'win32').reason).toBe(''); });
    it.each(['gci | Where-Object { Remove-Item a', 'gci | % { $_ } }', 'gci | % { $_.Name; Remove-Item a }', 'gci | % { "$(rm a)" }', 'gci | % { $_ > a }', 'gci | % { & $_ }', 'Get-Content a | Invoke-Command { $_ }'])('refuses %j', command => {
      for (const platform of PLATFORMS) expect(decide(command, platform).decision, command).toBe('deny');
    });
  });

  describe('a wrapper is judged by what is inside', () => {
    it.each(['pwsh -Command "Get-Content a"', "pwsh -NoProfile -NonInteractive -c 'rg foo | Select-Object -First 1'", "bash -lc 'git status && ls'", "sh -c 'cat a'", 'powershell -NoProfile -Command "ls"'])('passes %j', command => {
      for (const platform of PLATFORMS) expect(decide(command, platform).reason).toBe('');
    });
    it.each(['pwsh -Command "rm a"', "bash -lc 'ls; rm a'", "bash -c \"echo x > a\"", "pwsh -Command \"bash -c 'rm a'\"", 'pwsh -File a.ps1', 'pwsh -EncodedCommand AAAA', 'pwsh -c ls a', 'bash a.sh', 'bash', 'cmd /c dir', 'pwsh -Command "gc $env:X"',
      "bash -c 'Get-Content a'", "sh -c 'gc a'", "bash -lc 'select a'", "zsh -c 'ls'"])('refuses %j', command => {
      for (const platform of PLATFORMS) expect(decide(command, platform).decision, command).toBe('deny');
    });
  });

  describe('the other tools', () => {
    it.each([...CODEX_READ_ONLY_ROLES])('%s: apply_patch is refused', role => {
      expect(inVm(hookInput({ tool: 'apply_patch', input: { command: '*** Begin Patch\n*** Add File: a\n+x\n*** End Patch' }, role })).decision).toBe('deny');
    });

    it.each(['update_plan', 'view_image', 'collaborationwait_agent', 'collaborationlist_agents', 'collaborationsend_message'])('%s passes', tool => {
      expect(inVm(hookInput({ tool, input: {}, ...reviewer })).stdout).toBe('');
    });

    describe.each([...CODEX_READ_ONLY_ROLES])('%s and the tools that only read', role => {
      const NAMES = ['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource', 'get_context_remaining', 'current_time', 'sleep', 'environment_info', 'wait_for_environment', 'list_agent_models'];
      it.each(NAMES)('passes %s', tool => {
        expect(inVm(hookInput({ tool, input: {}, role })).stdout).toBe('');
      });
      it.each(NAMES.flatMap(name => [`${name}_now`, `x${name}`]))('refuses %s, which is another name', tool => {
        expect(inVm(hookInput({ tool, input: {}, role })).decision).toBe('deny');
      });
    });

    it.each(['brand_new_tool', 'write_file', 'web_search', 'collaborationclose_agent'])('the unknown tool %s is refused', tool => {
      expect(inVm(hookInput({ tool, input: {}, ...reviewer })).decision).toBe('deny');
    });

    it.each([['Bash', {}], ['Bash', undefined]])('%s whose command cannot be read is refused', (tool, input) => {
      expect(inVm(hookInput({ tool, input, ...reviewer })).decision).toBe('deny');
    });

    it.each(['mcp__github__get_issue', 'mcp__github__list_pull_requests', 'mcp__firecrawl__firecrawl_search', 'mcp__a1b2__firecrawl_scrape', 'mcp__apify__search-actors'])('%s passes', tool => {
      expect(inVm(hookInput({ tool, input: { q: 'x' }, ...reviewer })).stdout).toBe('');
    });

    it.each(['mcp__github__create_issue', 'mcp__db__execute_sql', 'mcp__firecrawl__firecrawl_crawl', 'mcp__firecrawl__anything', 'mcp__apify__call-actor', 'mcp__apify__fetch-actor-mcp-tool-list'])('%s is refused', tool => {
      expect(inVm(hookInput({ tool, input: {}, ...reviewer })).decision).toBe('deny');
    });

    it('a scrape with actions is refused', () => {
      expect(inVm(hookInput({ tool: 'mcp__a1b2__firecrawl_scrape', input: { url: 'https://example.com', actions: [] }, ...reviewer })).decision).toBe('deny');
    });
  });

  it('holds only the two read-only roles', () => {
    for (const role of ['backend-architect', 'my-own-role']) expect(inVm(shell('node --test', { role })).stdout).toBe('');
  });

  describe('braces, as Bash reads them', () => {
    it.each(["find . -name x{'}',y}", 'find . -name {a},b}', 'rg foo x{a}..c}'])('refuses %j on Linux', command => {
      expect(decide(command, 'linux').decision, command).toBe('deny');
    });
    it.each(['git stash show stash@{0}', 'git log @{u}..HEAD --oneline'])('passes %j on Linux', command => {
      expect(decide(command, 'linux').reason).toBe('');
    });
    it('reads a long word of braces quickly', () => {
      const started = Date.now();
      decide(`rg ${'{,'.repeat(100_000)}`, 'linux');
      expect(Date.now() - started).toBeLessThan(5000);
    });
  });

  it('refuses an unusual line end', () => {
    expect(decide('rg -n foo \\\r\nsrc', 'linux').decision).toBe('deny');
    expect(decide('rg -n foo\r\nrg bar', 'linux').reason).toBe('');
  });

  it.each(["git log --format='%+G?'", "git log --format='%-GS'", "git log --format='% GK'"])('refuses %j', command => {
    for (const platform of PLATFORMS) expect(decide(command, platform).decision, command).toBe('deny');
  });

  describe('what a refusal says', () => {
    it('says how to write a command that passes', () => {
      expect(decide('npm test', 'linux').reason).toContain('No variables or parentheses outside quotes; quote braces and patterns such as \'*.md\'; in PowerShell use 2>$null; ";" and "&&" are fine.');
    });
    it('names a quoted pattern that passes', () => {
      for (const platform of PLATFORMS) expect(decide("rg -g '*.md' foo", platform).reason).toBe('');
    });
    it('tells a role with the wrong tool to report back', () => {
      expect(inVm(hookInput({ tool: 'write_file', input: {}, ...reviewer })).reason).toContain('only reads and reports. Report back instead.');
    });
  });

  it('passes the everyday reading commands of a reviewer, in a real process', () => {
    const commands = ['rg -n foo src', "rg -g '*.md' foo", 'git status --short', 'git log --oneline -5', 'git log "@{u}..HEAD" --oneline', 'git diff', 'git diff origin/dev...HEAD --stat',
      'git show HEAD --stat', 'git blame src/a.ts', "sed -n '1,40p' src/a.ts", 'cat a.txt b.txt', 'ls',
      // Plain Bash has no cmdlets.
      ...(process.platform === 'win32' ? ['Get-Content a.txt | Select-Object -First 5'] : [])];
    for (const command of commands) expect(inProcess(shell(command, reviewer)).stdout, command).toBe('');
  });

  it('answers a command of the length it always checks quickly', () => {
    const repeated = (part: string, end = ''): string => part.repeat(Math.floor((CODEX_ALWAYS_CHECKED_LENGTH - end.length - 8) / part.length)) + end;
    for (const command of [repeated('ls '), repeated(';'), repeated('echo "'), repeated('gci | % { '), `sed -n '${repeated('1p;', "x'")}`]) {
      const started = Date.now();
      decide(command, 'win32');
      expect(Date.now() - started).toBeLessThan(2000);
    }
  });
});
