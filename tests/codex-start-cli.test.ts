import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { ADD_ANTIGRAVITY, ADD_CLAUDE, ADD_CODEX, useHarnesses, type Run } from './helpers/fake-harness.js';
import { alive } from './helpers/alive.js';
import { npmShim } from './helpers/cmd-shim-fixtures.js';
import { fakeAppServer } from './helpers/fake-app-server.js';

/** `agents start --host codex` through the built program, with a fake Codex that writes down what it receives. */

const box = useHarnesses();
const SE = 'software-engineering';
const START = ['start', SE, '--host', 'codex'];
const LEAD = '$software-engineering-lead\n\n';
const NO_TASK = 'I have not named a task yet. Ask me what to work on, and run nothing before I answer.';
const MARKER = 'zq7marker';
const TASK = `${MARKER} fix the login`;

const HOOKS = '.codex/hooks.json';
const GUARD = '.codex/hooks/agents-universe-guard.cjs';
const LEAD_SKILL = '.agents/skills/software-engineering-lead/SKILL.md';
const ROLE = '.codex/agents/code-reviewer.toml';
const RECORD = '.codex/.agents-universe/agents-universe.json';
const at = (rel: string): string => path.join(box.dir, rel);

function install(...args: readonly string[]): void {
  const run = box.agents(args.length > 0 ? args : ADD_CODEX);
  expect(run.status, run.all).toBe(0);
  box.forget();
}

const QUESTION = ['-c', 'features.plugins=false', 'app-server'];
/** What the fake app server lists: our entry with these fields over it, one a change. */
const codexSays = (...changes: Record<string, unknown>[]): Promise<void> => fs.writeFile(path.join(box.bin, 'codex.server.cjs'), fakeAppServer(changes));
const version = (said: string): Promise<void> => fs.writeFile(path.join(box.bin, 'codex.version'), said);
const removeFake = async (): Promise<void> => {
  for (const name of ['codex', 'codex.cmd', 'node_modules/@openai']) await fs.remove(path.join(box.bin, name));
};

/** The one session that was started: its arguments. Every start is of the same program in the project folder. */
function given(args: readonly string[]): string[] {
  box.forget();
  const run = box.agents(args);
  expect(run.status, run.all).toBe(0);
  expect(box.sessions().map(call => call.program)).toEqual(['codex']);
  expect(box.sessions()[0]!.cwd).toBe(box.dir);
  return box.sessions()[0]!.args;
}

/** Exit code 1, the sentence, no session and nothing of the task. */
function refused(args: readonly string[], said: string, options?: Parameters<typeof box.agents>[1]): Run {
  box.forget();
  const run = box.agents(args, options);
  expect(run.status, run.all).toBe(1);
  expect(run.all).toContain(said);
  expect(run.raw).not.toContain(MARKER);
  expect(box.sessions()).toEqual([]);
  return run;
}

describe('a normal start', () => {
  it.each([
    'fix the login', 'line one\nline "two" with $HOME and %PATH%\n- a third', 'review', 'resume',
    ' - fix it', 'it\'s a & b | c > d ^ e', 'back\\slash at the end\\',
  ])('hands Codex one argument that holds %j exactly', task => {
    install();
    expect(given([...START, task])).toEqual([`${LEAD}${task}`]);
  });

  it.each([[[]], [['']], [['   ']]])('without a task (%j) says so to Codex', words => {
    install();
    expect(given([...START, ...words])).toEqual([`${LEAD}${NO_TASK}`]);
  });

  it('takes one task after --, also one that begins with a dash', () => {
    install();
    expect(given([...START, '--', '- fix it'])).toEqual([`${LEAD}- fix it`]);
    expect(given([...START, '--', '--bg'])).toEqual([`${LEAD}--bg`]);
  });

  it('needs no --host where Codex is the only install', () => {
    install();
    expect(given(['start', SE, 'fix it'])).toEqual([`${LEAD}fix it`]);
  });

  it('asks Codex about the guards, prints no task and closes', () => {
    install();
    const run = box.agents([...START, TASK]);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('Codex reports our guard as trusted.');
    expect(box.calls().map(call => call.args)).toEqual([['--version'], QUESTION, [`${LEAD}${TASK}`]]);
    expect(run.all).toContain('Codex session finished.');
    expect(run.raw).not.toContain(MARKER);
    expect(alive(box.sessions()[0]!.pid)).toBe(false);
  });

  it('is Codex with --host codex also beside Claude Code', () => {
    install(...ADD_CLAUDE);
    install();
    expect(given([...START, 'fix it'])).toEqual([`${LEAD}fix it`]);
  });

  it('--dry-run checks the same and prints the program, the folder and the argument, and starts nothing', () => {
    install();
    const run = box.agents([...START, '--dry-run', 'line one\nsay "agents add x"']);
    expect(run.status, run.all).toBe(0);
    expect(run.raw).toContain(box.dir);
    expect(run.raw).toContain(process.platform === 'win32' ? 'codex.js' : path.join(box.bin, 'codex'));
    expect(run.raw).toContain(JSON.stringify(`${LEAD}line one\nsay "agents add x"`));
    expect(run.all).toContain('Dry run complete. No session was opened.');
    expect(run.all).not.toContain('No processes launched');
    expect(box.calls().map(call => call.args)).toEqual([['--version'], QUESTION]);
    expect(box.sessions()).toEqual([]);
  });

  it('a task typed before --dry-run, or after it, is the same task, and an empty word does not start anything', () => {
    install();
    const before = box.agents([...START, 'fix it', '--dry-run']);
    expect(before.raw).toContain(JSON.stringify(`${LEAD}fix it`));
    const empty = box.agents([...START, '--dry-run', '']);
    expect(empty.status, empty.all).toBe(0);
    expect(empty.all).toContain('Dry run complete.');
    refused([...START, TASK, '--dry-run', 'more'], 'There are extra words without quotes.');
    expect(box.sessions()).toEqual([]);
  });

  it('--dry-run is refused as the real start would be', async () => {
    install();
    await version('codex-cli 0.1.0\n');
    refused([...START, '--dry-run', TASK], 'is too old for this team');
  });
});

describe('the end of the session', () => {
  it.each([1, 7, 130])('exit code %i of Codex is ours, said in one line', code => {
    install();
    const run = box.agents([...START, TASK], { env: { FAKE_EXIT: String(code) } });
    expect(run.status, run.all).toBe(code);
    expect(run.all).toContain(`Codex ended with exit code ${code}.`);
    expect(run.raw).not.toContain(MARKER);
    expect(run.all).not.toContain('session finished');
    expect(alive(box.sessions()[0]!.pid)).toBe(false);
  });

  it.runIf(process.platform === 'win32')('the code of Ctrl+C on Windows is handed on as it is', () => {
    install();
    const run = box.agents(START, { env: { FAKE_EXIT: String(0xC000013A) } });
    expect(run.status, run.all).toBe(0xC000013A);
  });

  describe.runIf(process.platform !== 'win32')('by a signal', () => {
    const behaviour = (code: string): Promise<void> => fs.writeFile(path.join(box.bin, 'codex.run.cjs'), code);

    it('of Codex gives 128 and the number of the signal', async () => {
      install();
      await behaviour("process.kill(process.pid, 'SIGTERM'); setInterval(() => {}, 1000);");
      expect(box.agents(START).status).toBe(143);
    });

    it.each(['SIGTERM', 'SIGHUP'])('%s to us is handed on to Codex', async signal => {
      install();
      await behaviour(`process.on('${signal}', () => process.exit(5)); process.kill(process.ppid, '${signal}'); setInterval(() => {}, 1000);`);
      expect(box.agents(START).status).toBe(5);
      expect(alive(box.sessions()[0]!.pid)).toBe(false);
    });

    it('Ctrl+C to us is ignored while Codex runs', async () => {
      install();
      await behaviour("process.kill(process.ppid, 'SIGINT'); process.exit(0);");
      expect(box.agents(START).status).toBe(0);
    });
  });
});

describe('Codex itself', () => {
  it.each(['0.179.0', '0.180.0-alpha.1'])('version %s is too old', async found => {
    install();
    await version(`codex-cli ${found}\n`);
    refused([...START, TASK], `Codex ${found} is too old for this team. It needs 0.180.0 or later. Update Codex, then run the command again.`);
    expect(box.calls().map(call => call.args)).toEqual([['--version']]);
  });

  it.each(['0.180.0', '0.181.0-alpha.1', '1.2.0'])('version %s starts', async found => {
    install();
    await version(`codex-cli ${found}\n`);
    expect(given(START)).toHaveLength(1);
  });

  it('a version that cannot be read stops, and the program does not get the task', async () => {
    install();
    await version('hello\n');
    refused([...START, TASK], 'The version of Codex could not be read. Try: codex --version');
    expect(box.calls().map(call => call.args)).toEqual([['--version']]);
  });

  it('not found', async () => {
    install();
    await removeFake();
    refused([...START, TASK], 'Codex was not found on PATH.');
  });

  it.runIf(process.platform === 'win32')('a .cmd shim that cannot be read is not started', async () => {
    install();
    await removeFake();
    await fs.writeFile(path.join(box.bin, 'codex.cmd'), `@echo off\r\necho ran> "${path.join(box.temp, 'ran.txt')}"\r\n`);
    refused([...START, TASK], 'which is not started through cmd.exe');
    expect(await fs.pathExists(path.join(box.temp, 'ran.txt'))).toBe(false);
  });

  it.runIf(process.platform === 'win32')('a .cmd shim of npm without the script beside it is read', async () => {
    install();
    await fs.move(path.join(box.bin, 'node_modules/@openai/codex/bin/codex.js'), path.join(box.bin, 'lib/codex.js'));
    await fs.writeFile(path.join(box.bin, 'codex.cmd'), npmShim('lib\\codex.js'));
    expect(given([...START, 'two\nlines'])).toEqual([`${LEAD}two\nlines`]);
  });
});

describe('what is refused before Codex is looked for', () => {
  it.each([
    [['-g'], '-g does not work with Codex: its team is installed for one project only, not in your home folder.'],
    [['--headless'], '--headless does not work with Codex: nobody could answer its question about trusting the guards.'],
    [['--bg'], '--bg does not work with Codex.'],
    [['--teams'], '--teams does not work with Codex.'],
    [['--no-teams'], '--no-teams does not work with Codex.'],
    [['--plugin'], '--plugin does not work with Codex.'],
    [['--team', 'blue'], '--team does not work with Codex.'],
    [['--allow-addons'], '--allow-addons does not work with Codex.'],
  ])('%j, with and without --host', (flags, said) => {
    install();
    refused([...START, ...flags, TASK], said);
    expect(box.calls()).toEqual([]);
    refused(['start', SE, ...flags, TASK], said);
    expect(box.calls()).toEqual([]);
  });

  it.each([[['fix', 'the']], [[TASK, 'more']], [['one', '--', TASK]]])('extra words without quotes: %j', words => {
    install();
    refused([...START, ...words], 'There are extra words without quotes. Put the whole task in quotes:');
    expect(box.calls()).toEqual([]);
  });

  it('a task too long for the system', () => {
    install();
    const long = `${MARKER}${'x'.repeat(process.platform === 'win32' ? 32_100 : 131_040)}`;
    refused([...START, long], 'The task is too long to hand to Codex on the command line.');
    expect(box.calls().map(call => call.args)).toEqual([['--version']]);
  });

  it.each([
    [[...START, `--fix the ${MARKER}`]], [[...START, `- fix the ${MARKER}`]], [['start', SE, `-g ${MARKER} now`]],
    [[...START, `--no-fix the ${MARKER}`]], [[...START, `-h ${MARKER}`]], [['start', SE, `--fix=the ${MARKER} now`]],
  ])('a task that begins with a dash: %j', args => {
    install();
    refused(args, 'A task that begins with "-" needs a space before it.');
    expect(box.calls()).toEqual([]);
  });

  it('a value with spaces of a real option is no task', () => {
    install();
    refused([...START, '--team=my team'], '--team does not work with Codex.');
  });

  it('a task where the name of the Bundle belongs is not repeated', () => {
    install();
    refused(['start', '--host', 'codex', `fix the ${MARKER}`], 'agents start needs the name of a Bundle.');
    expect(box.calls()).toEqual([]);
  });
});

describe('--host given more than once', () => {
  it.each([
    [['--host', 'codex', '--host', 'codex']],
    [['--host=codex', '--host', 'claude']],
    [['--host', 'claude', '--host=claude']],
    [['--host=agy', '--host=zq7marker']],
  ])('is refused and starts nothing: %j', hosts => {
    install(...ADD_CLAUDE);
    install();
    refused(['start', SE, ...hosts, TASK], '--host is given more than once. Name one harness.');
    expect(box.calls()).toEqual([]);
    // Before anything else is looked at: the name of the Bundle too.
    refused(['start', 'zq7marker', ...hosts], '--host is given more than once. Name one harness.');
    expect(box.calls()).toEqual([]);
  });
});

describe('which install', () => {
  const ADD = 'agents add software-engineering -t codex --allow-tba-hosts';

  it('none: exit code 1 and the command that installs', () => {
    refused([...START, TASK], `The native Codex package is not installed in this project. Install it: ${ADD}`);
  });

  it('Claude Code only: --host codex does not start it', () => {
    install(...ADD_CLAUDE);
    refused([...START, TASK], `Install it: ${ADD}`);
  });

  it('the files of --no-native only: names the two commands, which then work', () => {
    install(...ADD_CODEX, '--no-native');
    refused([...START, TASK], 'This project has the Codex files of --no-native, which agents start cannot open.');
    expect(box.agents(['remove', SE, '-t', 'codex', '-y']).status).toBe(0);
    install();
    expect(given(START)).toHaveLength(1);
  });

  it('another Bundle', () => {
    install();
    refused(['start', 'frontend', '--host', 'codex', TASK], 'A Codex team exists for the Bundle software-engineering only.');
  });

  it.each([[START], [['start', SE]]])('a folder below the install: %j names that folder and stops', async args => {
    install();
    await fs.ensureDir(at('sub/deeper'));
    const run = refused([...args, TASK], 'The Codex team is installed in ', { cwd: at('sub/deeper') });
    expect(run.raw.replace(/[\s│]+/g, '')).toContain(box.dir.replace(/\s+/g, ''));
    expect(box.calls()).toEqual([]);
  });

  it.each(['folder', 'file'])('never looks above the folder that holds a .git %s, so a worktree does not name its main checkout', async kind => {
    install();
    await fs.ensureDir(at('inner/sub'));
    if (kind === 'folder') await fs.ensureDir(at('inner/.git'));
    else await fs.writeFile(at('inner/.git'), 'gitdir: /somewhere/.git/worktrees/inner\n');
    for (const cwd of ['inner', 'inner/sub']) {
      const run = refused([...START, TASK], 'The native Codex package is not installed in this project.', { cwd: at(cwd) });
      expect(run.all).not.toContain('The Codex team is installed in ');
    }
  });

  it('names the install of the Git top, from a folder below it', async () => {
    await fs.ensureDir(at('.git'));
    install();
    await fs.ensureDir(at('sub/deeper'));
    refused([...START, TASK], 'The Codex team is installed in ', { cwd: at('sub/deeper') });
  });

  it('the home folder', () => {
    refused([...START, TASK], 'and this is your home folder.', { cwd: box.home });
  });

  it('a linked worktree that holds the install starts, with the sentence on worktrees', async () => {
    await fs.writeFile(at('.git'), 'gitdir: /somewhere/.git/worktrees/mine\n');
    install();
    const run = box.agents(START);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('This is a linked Git worktree.');
    expect(box.sessions()).toHaveLength(1);
    // There is no main checkout here, so nothing holds the guard that Codex would read.
    const held = box.agents([...START, TASK]);
    expect(held.all).toContain(`${KEPT} ${NOT_INSTALLED} In the main checkout, run: agents doctor`);
    expect(held.all).not.toContain('--force');
    expect(held.raw).not.toContain(MARKER);
  });

  it('without --host, -g means the home folder: Codex never starts from there', () => {
    install();
    refused(['start', SE, '-g', TASK], '-g does not work with Codex');
  });

  it.each([['claude', ADD_CLAUDE], ['agy', ADD_ANTIGRAVITY]] as const)('without --host, %s beside Codex keeps starting %s', (program, add) => {
    install(...add);
    install();
    expect(box.agents(['start', SE, 'fix it']).status).toBe(0);
    expect(box.sessions().map(call => call.program)).toEqual([program]);
  });

  it('without --host, an install in the home folder for Claude Code keeps starting', () => {
    const run = box.agents([...ADD_CLAUDE, '-g']);
    expect(run.status, run.all).toBe(0);
    install();
    expect(box.agents(['start', SE]).status).toBe(0);
    expect(box.sessions().map(call => call.program)).toEqual(['claude']);
  });
});

/** Rewrites hooks.json, which holds our one group under PreToolUse. */
async function hooks(change: (events: Record<string, Array<{ hooks: Array<{ timeout: number }> }>>) => void): Promise<void> {
  const data = await fs.readJson(at(HOOKS)) as { hooks: Record<string, Array<{ hooks: Array<{ timeout: number }> }>> };
  change(data.hooks);
  await fs.writeJson(at(HOOKS), data, { spaces: 2 });
}

const DAMAGE: ReadonlyArray<readonly [string, string, () => Promise<unknown>]> = [
  ['the record cannot be read', 'Corrupt lockfile at ', () => fs.writeFile(at(RECORD), '{ broken')],
  ['the record is gone and the roles are left', 'No lockfile found at ', () => fs.remove(at(RECORD))],
  ['the lead Skill is missing', `Missing installed file ${LEAD_SKILL}. Run: agents update software-engineering`, () => fs.remove(at(LEAD_SKILL))],
  ['the guard script is missing', 'The guard script is missing.', () => fs.remove(at(GUARD))],
  ['the guard script is cut off', 'The guard script was not written to its end.', async () => fs.writeFile(at(GUARD), (await fs.readFile(at(GUARD))).subarray(0, 300))],
  ['a folder stands for the guard script', 'A folder stands where the guard script belongs.', async () => { await fs.remove(at(GUARD)); await fs.ensureDir(at(GUARD)); }],
  ['the guard entry is missing', 'The guard entry is missing from .codex/hooks.json', () => fs.writeJson(at(HOOKS), { hooks: {} })],
  ['hooks.json is gone', 'The guard entry is missing from .codex/hooks.json', () => fs.remove(at(HOOKS))],
  ['the guard entry stands under another event', 'stands under another event than PreToolUse', () => hooks(events => { events.PostToolUse = events.PreToolUse!; delete events.PreToolUse; })],
  ['hooks.json cannot be read', '.codex/hooks.json cannot be read as a hooks file', () => fs.writeFile(at(HOOKS), '{ broken')],
  ['the guards were never installed', 'The Codex guards are not installed. Run: agents update software-engineering', async () => {
    const record = await fs.readJson(at(RECORD));
    delete record.codexGuard;
    delete record.projections[GUARD];
    await fs.writeJson(at(RECORD), record);
  }],
];

describe('what keeps Codex closed', () => {
  it.each(DAMAGE)('%s', async (_name, said, damage) => {
    install();
    await damage();
    refused([...START, TASK], said);
    expect(box.calls()).toEqual([]);
  });

  it('without --host a record that cannot be read is answered the same way', async () => {
    install();
    await fs.writeFile(at(RECORD), '{ broken');
    refused(['start', SE, TASK], 'Corrupt lockfile at ');
  });

  it.runIf(process.platform !== 'win32')('the guard script is a link', async () => {
    install();
    await fs.move(at(GUARD), at('elsewhere.cjs'));
    await fs.symlink(at('elsewhere.cjs'), at(GUARD));
    refused([...START, TASK], 'The guard script is a link.');
  });
});

const ASK_AGAIN = 'When Codex asks, choose "Review hooks" and trust the entry that names agents-universe-guard. Do not choose "Trust all": that also trusts hooks we did not write.';
const KEPT = 'Your task was not handed over. Give it to Codex once the guard is trusted.';
const NOT_INSTALLED = 'The hooks file that Codex reads here does not hold our guard as we install it.';
/** Another hook of the user's, of which nothing may be shown. */
const FOREIGN = { command: 'run-zq7foreign-hook', sourcePath: path.join(path.parse(process.cwd()).root, 'zq7elsewhere', 'hooks.json') };

describe('whether Codex trusts the guard', () => {
  type Row = readonly [string, () => Promise<unknown>, string];
  const configOff = async (): Promise<void> => {
    await fs.outputFile(at('.codex/config.toml'), '[features]\nhooks = false\n');
    await codexSays();
  };
  const HANDED: Row[] = [
    ['trusted', () => codexSays({}), 'Codex reports our guard as trusted.'],
    ['managed', () => codexSays({ trustStatus: 'managed' }), 'Codex reports our guard as trusted.'],
    ['switched off in Codex', () => codexSays({ enabled: false }), 'Our guard is switched off in Codex, so it does not run.'],
    ['switched off by config.toml', configOff, 'Your .codex/config.toml switches hooks off, so Codex runs no guard of ours.'],
  ];
  const NOT_TRUSTED: Row = ['not trusted', () => codexSays(FOREIGN, { trustStatus: 'untrusted' }), 'Codex reports that our guard is not trusted yet.'];
  const NOT_SAID: Row = ['not said', () => fs.writeFile(path.join(box.bin, 'codex.server.cjs'), "console.log('run-zq7foreign-hook'); process.exit(1);"), 'Codex did not tell us whether our guard is trusted.'];
  const HELD: Row[] = [
    NOT_TRUSTED,
    ['changed since it was trusted', () => codexSays({ trustStatus: 'modified' }, FOREIGN), 'Codex reports that our guard is not trusted yet.'],
    ['not named', () => codexSays(FOREIGN), 'Codex does not name our guard for this folder. It may not trust the folder yet, or hooks are switched off in your Codex settings.'],
    NOT_SAID,
  ];
  /** The one session: one argument, and no option of the question. */
  function session(message: string): void {
    expect(box.sessions().map(call => call.args)).toEqual([[message]]);
    expect(box.sessions()[0]!.args).not.toContain('-c');
    expect(box.calls().map(call => call.args)).toEqual([['--version'], QUESTION, [message]]);
  }

  it.each(HANDED)('%s: the task is handed over', async (_name, arrange, said) => {
    install();
    await arrange();
    box.forget();
    const run = box.agents([...START, TASK]);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(said);
    expect(run.all).not.toContain(KEPT);
    expect(run.all).not.toContain('When Codex asks');
    expect(run.raw).not.toContain(MARKER);
    session(`${LEAD}${TASK}`);
  });

  it('switched off by config.toml is not also said to be switched off in Codex', async () => {
    install();
    await configOff();
    expect(box.agents([...START, TASK]).all).not.toContain('switched off in Codex');
  });

  it.each(HELD)('%s: the task is kept back', async (_name, arrange, said) => {
    install();
    await arrange();
    box.forget();
    const run = box.agents([...START, TASK]);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(`${KEPT} ${said} ${ASK_AGAIN}`);
    expect(run.raw).not.toContain('zq7');
    session(`${LEAD}${NO_TASK}`);
  });

  it.each([NOT_TRUSTED, NOT_SAID])('%s without a task: the same message, and no word of a task', async (_name, arrange, said) => {
    install();
    await arrange();
    box.forget();
    const run = box.agents(START);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(`${said} ${ASK_AGAIN}`);
    expect(run.all).not.toContain('was not handed over');
    expect(run.raw).not.toContain('zq7');
    session(`${LEAD}${NO_TASK}`);
  });

  it('a dry run asks too, and shows the message that would really go, without the task', async () => {
    install();
    await codexSays({ trustStatus: 'untrusted' });
    box.forget();
    const run = box.agents([...START, TASK, '--dry-run']);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(KEPT);
    // The box folds the argument after a space.
    expect(run.raw.replace(/ +│\r?\n│ +/g, ' ')).toContain(JSON.stringify(`${LEAD}${NO_TASK}`));
    expect(run.raw).not.toContain(MARKER);
    expect(box.calls().map(call => call.args)).toEqual([['--version'], QUESTION]);
  });

  // The paths stay whole, so the box can be wider than the argument.
  it('a dry run without a terminal draws no box as wide as the task', () => {
    install();
    const run = box.agents([...START, '--dry-run', 'one more word '.repeat(60)]);
    expect(run.status, run.all).toBe(0);
    const argument = run.raw.split('\n').filter(line => line.includes('word'));
    expect(argument.length).toBeGreaterThan(5);
    for (const line of argument) expect(line.replace(/^[│|]\s*|\s*[│|]?\s*$/g, '').length).toBeLessThanOrEqual(97);
  });
});

describe('a project below a Git top that holds a guard script: Codex runs that one', () => {
  const app = (): string => at('app');
  const topSays = 'Codex would run the guard script of ';
  const inTop = (rel: string): string => at(rel);

  /** The team in `app`, below a Git top that `above` prepares. */
  async function below(above: () => unknown): Promise<void> {
    await fs.ensureDir(at('.git'));
    await fs.ensureDir(app());
    await above();
    const run = box.agents(ADD_CODEX, { cwd: app() });
    expect(run.status, run.all).toBe(0);
    box.forget();
  }
  const start = (): Run => {
    const run = box.agents([...START, TASK], { cwd: app() });
    expect(run.status, run.all).toBe(0);
    expect(run.raw).not.toContain(MARKER);
    return run;
  };
  /** The box of the output breaks a long path anywhere. */
  const named = (run: Run, before: string, after: string): void => {
    expect(run.raw.replace(/[\s│]+/g, '')).toContain(`${before}${box.dir}${after}`.replace(/\s+/g, ''));
  };
  const handed = (): void => expect(box.sessions().map(call => call.args)).toEqual([[`${LEAD}${TASK}`]]);
  const kept = (): void => expect(box.sessions().map(call => call.args)).toEqual([[`${LEAD}${NO_TASK}`]]);

  it('one of ours, unchanged: the task is handed over', async () => {
    await below(() => install());
    const run = start();
    expect(run.all).not.toContain(topSays);
    handed();
  });

  it('one of ours, edited after the install: said with the folder, and accepted', async () => {
    await below(() => install());
    await fs.appendFile(inTop(GUARD), '\n// mine\n');
    const run = start();
    named(run, topSays, ', which was changed after installation.');
    expect(run.all).toContain('In that folder, run: agents doctor');
    handed();
  });

  const NOT_OURS: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
    ['no record of ours', () => fs.outputFile(inTop(GUARD), "module.exports='whole'\n")],
    ['a folder in its place', () => fs.ensureDir(inTop(GUARD))],
    ['ours, cut off', async () => { install(); await fs.writeFile(inTop(GUARD), (await fs.readFile(inTop(GUARD))).subarray(0, 300)); }],
    ['ours, with its record gone', async () => { install(); await fs.remove(inTop(RECORD)); }],
  ];
  it.each(NOT_OURS)('%s: the task is kept back', async (_name, above) => {
    await below(above);
    const run = start();
    expect(run.all).toContain(KEPT);
    named(run, topSays, ', which is not as we install it.');
    expect(run.all).toContain('In that folder, run: agents doctor. If our team is not installed there, move .codex/hooks/agents-universe-guard.cjs away.');
    expect(run.all).not.toContain('--force');
    expect(run.all).not.toContain('When Codex asks');
    kept();
  });

  it.runIf(process.platform !== 'win32')('a link: the task is kept back', async () => {
    await below(async () => {
      await fs.outputFile(at('elsewhere.cjs'), "module.exports='whole'\n");
      await fs.ensureDir(path.dirname(inTop(GUARD)));
      await fs.symlink(at('elsewhere.cjs'), inTop(GUARD));
    });
    expect(start().all).toContain(topSays);
    kept();
  });

  it('a switched-off guard and an answer that says nothing decide as before', async () => {
    await below(() => fs.outputFile(inTop(GUARD), "module.exports='whole'\n"));
    await codexSays({ enabled: false });
    expect(start().all).not.toContain(topSays);
    handed();
    box.forget();
    await fs.writeFile(path.join(box.bin, 'codex.server.cjs'), 'process.exit(1);');
    const run = start();
    expect(run.all).toContain('Codex did not tell us whether our guard is trusted.');
    expect(run.all).not.toContain(topSays);
    kept();
  });
});

describe('what is said, and Codex starts', () => {
  it.each([
    ['the lead Skill was edited', `Content drift ${LEAD_SKILL}`, () => fs.appendFile(at(LEAD_SKILL), '\nmine\n')],
    ['a role was edited', `Content drift ${ROLE}`, () => fs.appendFile(at(ROLE), '# mine\n')],
    ['a role is missing', `Missing installed file ${ROLE}. Run: agents update software-engineering`, () => fs.remove(at(ROLE))],
    ['the guard script was edited', 'The guard script was changed after installation.', () => fs.appendFile(at(GUARD), '\n// mine\n')],
    ['the guard entry is there twice', '.codex/hooks.json holds the guard entry more than once.', async () => {
      await hooks(events => { events.PreToolUse!.push(events.PreToolUse![0]!); });
      await codexSays({}, {});
    }],
    ['hooks are switched off', 'Your .codex/config.toml switches hooks off, so Codex runs no guard of ours.', () => fs.outputFile(at('.codex/config.toml'), '[features]\nhooks = false\n')],
  ])('%s', async (_name, said, change) => {
    install();
    await change();
    box.forget();
    const run = box.agents([...START, TASK]);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(said);
    expect(run.raw).not.toContain(MARKER);
    expect(box.sessions().map(call => call.args)).toEqual([[`${LEAD}${TASK}`]]);
  });

  // The fake still says trusted, as Codex would after the user trusted the changed entry.
  it('the guard entry was edited: Codex starts without the task', async () => {
    install();
    await hooks(events => { events.PreToolUse![0]!.hooks[0]!.timeout = 99; });
    const run = box.agents([...START, TASK]);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('The guard entry in .codex/hooks.json was changed by hand');
    expect(run.all).toContain(`${KEPT} ${NOT_INSTALLED} Restore it: agents update software-engineering -t codex --force`);
    expect(run.all).not.toContain('In the main checkout');
    expect(run.all).not.toContain('When Codex asks');
    expect(run.all).not.toContain('Trust all');
    expect(run.raw).not.toContain(MARKER);
    expect(box.sessions().map(call => call.args)).toEqual([[`${LEAD}${NO_TASK}`]]);
  });
});
