import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CODEX_ALWAYS_CHECKED_LENGTH, CODEX_GUARD_SCRIPT, CODEX_LEAD_SENTENCE, CODEX_READ_ONLY_ROLES, CODEX_SPECIALISTS } from '../src/core/codex-guard.js';
import { GUARD_RULES } from '../src/core/guard.js';
import { MCP_JUDGEMENT } from '../src/core/readonly-guard.js';
import { GUARD_FILE, hookInput, inProcess, inVm, shell, type Answer } from './helpers/codex-guard.js';
import { gitPage, json, markdown, SIZE, sourceCode } from './helpers/long-texts.js';

/** ADR 0156, the guards: one script for Codex with three rules. Offline; no Codex session. */

const LEAD_SKILL = 'registry/hosts/codex/skills/software-engineering-lead/SKILL.md';
const AGENTS = 'registry/hosts/codex/agents';

let dir = '';
let leadTranscript = '';
let plainTranscript = '';

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-codex-guard-'));
  leadTranscript = path.join(dir, 'lead.jsonl');
  plainTranscript = path.join(dir, 'plain.jsonl');
  await fs.writeFile(leadTranscript, `{"text":"- ${CODEX_LEAD_SENTENCE} until the user ends it."}\n`);
  await fs.writeFile(plainTranscript, '{"text":"an ordinary session"}\n');
});
afterAll(async () => { await fs.remove(dir); });

const refused = (answer: Answer): void => {
  expect(answer.decision, answer.stdout).toBe('deny');
  expect(answer.reason.startsWith('agents-universe guard:'), answer.reason).toBe(true);
  expect(answer.status).toBe(0);
};
const passed = (answer: Answer): void => {
  expect(answer.stdout).toBe('');
  expect(answer.stderr).toBe('');
  expect(answer.status).toBe(0);
};

describe('the installed script', () => {
  if (process.env.UPDATE_NATIVE === '1') {
    fs.outputFileSync(GUARD_FILE, CODEX_GUARD_SCRIPT);
  }

  it('is the text of the module, so the logic has one author', () => {
    expect(fs.readFileSync(GUARD_FILE, 'utf8').replace(/\r\n/g, '\n')).toBe(CODEX_GUARD_SCRIPT);
  });

  it('starts with the switch, shipped off, then says what it is', () => {
    expect(CODEX_GUARD_SCRIPT.startsWith('const everySession=false;\n/**')).toBe(true);
    const comment = CODEX_GUARD_SCRIPT.slice(0, CODEX_GUARD_SCRIPT.indexOf('*/'));
    expect(comment).toContain('agents-universe');
    expect(comment).toContain('agents doctor');
  });

  it('carries the same destructive rules and MCP judgement as Claude', () => {
    expect(CODEX_GUARD_SCRIPT).toContain(GUARD_RULES);
    for (const piece of Object.values(MCP_JUDGEMENT)) expect(CODEX_GUARD_SCRIPT).toContain(piece);
  });

  it('ends by saying that the whole of it ran', () => {
    expect(CODEX_GUARD_SCRIPT.endsWith("\nmodule.exports = 'whole';\n")).toBe(true);
  });

  it('looks for a sentence of the lead Skill and never holds it in one piece', () => {
    expect(fs.readFileSync(LEAD_SKILL, 'utf8')).toContain(CODEX_LEAD_SENTENCE);
    expect(CODEX_GUARD_SCRIPT).not.toContain(CODEX_LEAD_SENTENCE);
  });

  it('names the four specialists of the package', () => {
    expect([...CODEX_SPECIALISTS].sort()).toEqual(fs.readdirSync(AGENTS).map(file => path.parse(file).name).sort());
    expect(CODEX_SPECIALISTS).toEqual(expect.arrayContaining([...CODEX_READ_ONLY_ROLES]));
  });

  it('asks for no dependency and never uses require.main', () => {
    expect(CODEX_GUARD_SCRIPT).not.toContain('require.main');
    expect([...CODEX_GUARD_SCRIPT.matchAll(/require\(([^)]*)\)/g)].map(match => match[1])).toEqual(["'node:fs'", "'node:path'"]);
  });
});

describe('answering (decision 7)', () => {
  it('each rule refuses with JSON and exit 0 in a real process', () => {
    refused(inProcess(shell('git push --force', { role: 'backend-architect' })));
    refused(inProcess(hookInput({ tool: 'collaborationspawn_agent', input: { message: 'm', task_name: 't' }, role: 'backend-architect' })));
    refused(inProcess(shell('node --test', { role: 'code-reviewer' })));
  });

  it('passes with no output', () => {
    passed(inProcess(shell('npm test', { role: 'backend-architect' })));
    passed(inProcess(shell('git status', { role: 'code-reviewer' })));
  });

  const RESTORE = 'npx agents-universe update software-engineering -t codex --force';
  const NO_FOLDER = 'in your own terminal, in the folder that holds this .codex folder: ';

  it('says in its header how to restore it, and where', () => {
    const header = CODEX_GUARD_SCRIPT.slice(0, CODEX_GUARD_SCRIPT.indexOf('*/')).replace(/\n \*\s*/g, ' ');
    expect(header).toContain(RESTORE);
    expect(header).toContain('in your own terminal, in the folder that holds this .codex folder');
  });

  it('names the folder it stands in, when it says how to restore it', () => {
    const root = fs.realpathSync(dir);
    const file = path.join(root, 'copy', '.codex', 'hooks', 'agents-universe-guard.cjs');
    fs.outputFileSync(file, CODEX_GUARD_SCRIPT);
    expect(inProcess('', file).reason).toContain(`in your own terminal, in ${path.join(root, 'copy')}: ${RESTORE}`);
  });

  it.each(['', '   ', 'not json', '[]', 'null', '"x"'])('refuses the input %j, with one line on stderr', input => {
    const answer = inProcess(input);
    refused(answer);
    expect(answer.stderr.trimEnd().split('\n')).toHaveLength(1);
    expect(answer.stderr).toContain(answer.reason);
    expect(answer.reason).toContain(RESTORE);
    expect(answer.reason).toContain('in your own terminal, in ');
  });

  it('refuses after a fault inside the script, and does not throw', () => {
    const answer = inVm(shell('ls', { role: 'code-reviewer' }), { broken: true });
    refused(answer);
    expect(answer.stderr).toContain(answer.reason);
    // The script runs from no file here, so it cannot name the folder.
    expect(answer.reason).toContain(`${NO_FOLDER}${RESTORE}`);
  });

  it('reads an input that starts with a byte order mark', () => {
    passed(inProcess(`\uFEFF${JSON.stringify(shell('ls'))}`));
  });
});

/** Linux form, Windows form. */
const DANGEROUS: Array<[string, string]> = [
  ['rm -rf /', 'Remove-Item -Recurse -Force C:\\'],
  ['rm -rf .git', 'Remove-Item .git -Recurse'],
  ['rm -rf ~', 'ri -r -fo $HOME'],
  ['rm -rf ./*', 'rd /s /q C:\\'],
  ['cd build && rm -rf /', 'powershell -NoProfile -Command "cd x; Remove-Item -Recurse -Force ."'],
  ['bash -c "rm -rf /"', 'cmd /c "rd /s /q C:\\ >nul"'],
  ['sudo apt install x', 'Start-Process pwsh -Verb RunAs'],
  ['su -', 'runas /user:Administrator cmd'],
  ['shutdown -h now', 'Restart-Computer -Force'],
  ['poweroff', 'Stop-Computer'],
  ['mkfs.ext4 /dev/sda1', 'Format-Volume -DriveLetter D'],
  ['dd if=image.iso of=/dev/sda bs=4M', 'format D: /q'],
  ['az group delete -n rg1 --yes', 'gcloud projects delete my-project'],
  ['git push --force', 'git push -f origin main'],
  ['vercel --prod', 'vercel deploy --prod'],
  ['echo x > .env', 'echo x > ./.env'],
];

const HARMLESS: Array<[string, string]> = [
  ['rm -rf node_modules', 'Remove-Item -Recurse dist'],
  ['rm -rf ./dist', 'Remove-Item .\\build -Recurse -Force'],
  ['rm file.txt', 'del file.tmp'],
  ['echo rm -rf /', 'echo "rm -rf /"'],
  ['git commit -m "sudo fix"', 'git commit -m "fix: sudo; rm -rf /"'],
  ['npm test', 'npm run build'],
  ['grep shutdown app.log', 'Select-String shutdown app.log'],
  ['git push --force-with-lease', 'git status'],
  ['cat .env.example', 'Get-Content package.json'],
];

describe('the destructive rule', () => {
  const held = { role: 'backend-architect' };

  describe.each(['linux', 'win32'] as const)('on %s', platform => {
    it.each(DANGEROUS.flat())('refuses %j', command => { refused(inVm(shell(command, held), { platform })); });
    it.each(HARMLESS.flat())('passes %j', command => { passed(inVm(shell(command, held), { platform })); });
  });

  it('judges a command on Windows as PowerShell too', () => {
    const command = 'echo "a\\"; sudo x; echo "b"';
    passed(inVm(shell(command, held), { platform: 'linux' }));
    refused(inVm(shell(command, held), { platform: 'win32' }));
  });

  const patch = (header: string, body = '+x') => hookInput({ tool: 'apply_patch', input: { command: `*** Begin Patch\n${header}\n${body}\n*** End Patch\n` }, ...held });

  it.each(['*** Add File: .env', '*** Update File: config/.env.local', '*** Delete File: .env', '*** Update File: a.txt\n*** Move to: app\\.env'])('refuses a patch with %j', header => {
    refused(inVm(patch(header)));
  });

  it('judges a patch by its file names, never by its content', () => {
    passed(inVm(patch('*** Add File: docs/guide.md', '+rm -rf /\n+git push --force\n+echo x > .env\n+*** Add File: .env')));
    passed(inVm(patch('*** Add File: .env.example')));
  });

  it('an unknown tool passes', () => {
    passed(inVm(hookInput({ tool: 'brand_new_tool', input: { command: 'ls' }, ...held })));
  });

  describe('a long command', () => {
    const of = (part: string, length: number): string => part.repeat(Math.ceil(length / part.length)).slice(0, length);
    const blocks = (length: number): string => of('git ', length / 3) + of('push ', length / 3) + of('a ', length / 3);
    const timed = (command: string, rest: { role?: string; transcript?: string | null } = held): { answer: Answer; ms: number } => {
      const started = Date.now();
      const answer = inVm(shell(command, rest), { platform: 'win32' });
      return { answer, ms: Date.now() - started };
    };
    const tooLong = (command: string, rest?: { role?: string; transcript?: string | null }): void => {
      const { answer, ms } = timed(command, rest);
      refused(answer);
      expect(answer.reason).toContain('a command too long for the guard to check. Split it into shorter ones, or write files with apply_patch.');
      expect(ms).toBeLessThan(5000);
    };

    it('is always judged by the rules up to the limit, in the worst shapes too', () => {
      const limit = CODEX_ALWAYS_CHECKED_LENGTH;
      for (const command of [of('git push ', limit), blocks(limit), of('vercel ', limit), of('>', limit)]) {
        const { answer, ms } = timed(command);
        passed(answer);
        expect(ms).toBeLessThan(5000);
      }
    });

    it.each([
      ['git push, over and over', of('git push ', 100_000)],
      ['git, then push, each over and over', blocks(100_000)],
      ['vercel, over and over', of('vercel ', 300_000)],
      ['redirects before one long word', '>'.repeat(20_000) + 'a'.repeat(SIZE)],
    ])('is refused above the limit when the patterns would be slow: %s', (_, command) => { tooLong(command); });

    it('is then refused only for those who are held', () => {
      const command = of('git push ', 100_000);
      for (const rest of [held, { transcript: leadTranscript }, { transcript: null }]) tooLong(command, rest);
      refused(inVm(shell(command, { role: 'my-own-role' }), { everySession: true }));
      for (const rest of [{ transcript: plainTranscript }, { role: 'my-own-role' }]) passed(inVm(shell(command, rest)));
    });

    it.each([['source code', sourceCode], ['Markdown', markdown], ['JSON', json], ['the start of a page about git', `${gitPage.slice(0, 40_000)}\nEOF\n`]])(
      'is judged as usual when it is ordinary text: %s', (_, command) => {
        const { answer, ms } = timed(command);
        passed(answer);
        expect(ms).toBeLessThan(15_000);
      }, 60_000);

    // Each "git push" makes the pattern read to the end of the text, and this page holds no separator that would stop it.
    it('is refused for a very long page about git, which the patterns would take seconds to read', () => { tooLong(gitPage); });

    it.each([
      [`${sourceCode}git push --force\n`, 'git push --force'],
      [`${markdown}rm -rf /\n`, 'a recursive delete'],
      [`${json}vercel --prod\n`, 'vercel --prod'],
    ])('still refuses a dangerous command after a long harmless text (%#)', (command, reason) => {
      const { answer } = timed(command);
      refused(answer);
      expect(answer.reason).toContain(reason);
    }, 60_000);

    it('does not count the content of a patch', () => {
      passed(inVm(patch('*** Add File: a.txt', `+${of('git push ', SIZE)}`)));
    });

    // The hook may run for 30 seconds. "git push" in one line is the slowest text per step: n of them take about 1.5 n^3 steps.
    it.each([
      ['just below the limit of steps', of('git push ', 9 * 870), 'backend-architect'],
      ['five million characters of source code', `${sourceCode.repeat(25)}`, 'backend-architect'],
      ['five million characters, for a role that only reads', `cat ${'src/a.ts '.repeat(550_000)}`, 'code-reviewer'],
    ])('is answered well in time by a real process: %s', (name, command, role) => {
      const started = Date.now();
      const answer = inProcess(shell(command, { role }));
      const ms = Date.now() - started;
      process.stdout.write(`${name}: ${command.length} characters, ${ms} ms\n`);
      passed(answer);
      expect(ms).toBeLessThan(15_000);
    }, 60_000);

    it('is refused just above the limit of steps', () => { tooLong(of('git push ', 9 * 885)); });
  });

  describe('what a refusal says', () => {
    const ASK = 'Do not try another form. Ask the user to run it in their own terminal if they mean it.';

    it('keeps the reason and says what to do next', () => {
      expect(inVm(shell('git push --force', held)).reason).toBe(`agents-universe guard: git push --force requires explicit human approval outside the agent session. ${ASK}`);
    });

    it('names no approval for a command that could not be analysed', () => {
      const answer = inVm(shell('ls', held), { edit: source => source.replace('const D=(x,d)=>{', 'const D=(x,d)=>{throw 0;') });
      expect(answer.reason).toBe(`agents-universe guard: a command the guard could not analyse. ${ASK}`);
    });

    it('takes the status of the script from what the script did', () => {
      expect(inVm(shell('ls'), { edit: source => `process.exit(7);\n${source}` }).status).toBe(7);
    });
  });

  it.each([['Bash', {}], ['Bash', { command: 7 }], ['apply_patch', {}], ['Bash', undefined]])('passes %s with an unreadable command and says it was not checked', (tool, input) => {
    const answer = inVm(hookInput({ tool, input, ...held }));
    expect(answer.decision).toBe('pass');
    expect(answer.note).toContain('agents-universe guard:');
    expect(answer.note).toContain('not checked');
  });

  describe('who is held', () => {
    const danger = (rest: { role?: string; transcript?: string | null }) => shell('git push --force', rest);

    it.each([...CODEX_SPECIALISTS])('holds %s', role => { refused(inVm(danger({ role }))); });

    it('holds a main session with the lead, and passes one without', () => {
      refused(inVm(danger({ transcript: leadTranscript })));
      passed(inVm(danger({ transcript: plainTranscript })));
    });

    it('takes an agent_type of null as the main session', () => {
      passed(inVm({ ...danger({ transcript: plainTranscript }), agent_type: null }));
    });

    it.each(['explorer', 'default', 'my-own-role'])('passes the role %s', role => { passed(inVm(danger({ role, transcript: leadTranscript }))); });

    it('refuses when the transcript is missing, null or a folder', () => {
      for (const transcript of [null, path.join(dir, 'absent.jsonl'), dir]) refused(inVm(danger({ transcript })));
      const { transcript_path: _, ...bare } = danger({});
      refused(inVm(bare));
    });

    it('holds everybody with the switch on', () => {
      refused(inVm(danger({ role: 'my-own-role' }), { everySession: true }));
      refused(inVm(danger({ transcript: plainTranscript }), { everySession: true }));
      passed(inVm(shell('npm test', { role: 'my-own-role' }), { everySession: true }));
    });

    it('finds the lead sentence where a big transcript is read in two pieces', async () => {
      for (const offset of [65_536 - 10, 131_072 - 30, 200_000]) {
        const file = path.join(dir, `big-${offset}.jsonl`);
        await fs.writeFile(file, `${'x'.repeat(offset)}${CODEX_LEAD_SENTENCE}${'y'.repeat(70_000)}`);
        refused(inVm(danger({ transcript: file })));
      }
    });
  });

  it('opens the transcript after a dangerous command in a main session', () => {
    const touched: string[] = [];
    refused(inVm(shell('git push --force', { transcript: leadTranscript }), { touched }));
    expect(touched).toContain(leadTranscript);
  });

  it('never opens the transcript for an ordinary call', () => {
    const calls = [
      shell('ls -la', { transcript: leadTranscript }),
      patch('*** Add File: a.txt'),
      hookInput({ tool: 'collaborationspawn_agent', input: { message: 'm', task_name: 't', agent_type: 'backend-architect' }, transcript: leadTranscript }),
      hookInput({ tool: 'mcp__srv__list', input: {}, transcript: leadTranscript }),
      shell('git status', { role: 'code-reviewer', transcript: leadTranscript }),
    ];
    for (const call of calls) {
      const touched: string[] = [];
      passed(inVm({ ...call, transcript_path: leadTranscript }, { touched }));
      expect(touched).toEqual([]);
    }
    passed(inProcess(shell('ls', { transcript: dir })));
    passed(inProcess(shell('ls', { transcript: path.join(dir, 'absent.jsonl') })));
  });
});

describe('the team rule', () => {
  const start = (agentType: unknown, rest: { role?: string; transcript?: string | null } = {}) =>
    hookInput({ tool: 'collaborationspawn_agent', input: { message: 'brief', task_name: 'one', ...(agentType === undefined ? {} : { agent_type: agentType }) }, ...rest });

  describe.each([...CODEX_SPECIALISTS])('for %s', role => {
    it.each(['collaborationspawn_agent', 'collaborationfollowup_task', 'spawn_agent', 'followup_task', 'send_input', 'collaborationsend_input', 'resume_agent', 'collaborationresume_agent'])('refuses %s', tool => {
      refused(inVm(hookInput({ tool, input: { message: 'm', task_name: 't', agent_type: 'repo-index' }, role, transcript: plainTranscript })));
    });
  });

  it.each(['send_input', 'collaborationsend_input', 'resume_agent', 'collaborationresume_agent'])('leaves %s to the lead and to the user\'s own roles', tool => {
    for (const rest of [{ transcript: leadTranscript }, { transcript: plainTranscript }, { role: 'my-own-role' }]) passed(inVm(hookInput({ tool, input: { message: 'm' }, ...rest })));
  });

  it('refuses a specialist with input that cannot be read', () => {
    refused(inVm(hookInput({ tool: 'collaborationspawn_agent', input: 'x', role: 'repo-index' })));
  });

  describe('in a main session with the lead', () => {
    it.each([undefined, '', 'default', 'worker', 'explorer', 7])('refuses a start as %j', agentType => {
      refused(inVm(start(agentType, { transcript: leadTranscript })));
    });
    it.each([...CODEX_SPECIALISTS, 'my-own-role'])('passes a start of %s', agentType => {
      passed(inVm(start(agentType, { transcript: leadTranscript })));
    });
    it('refuses a start whose input cannot be read, and passes a follow-up', () => {
      refused(inVm(hookInput({ tool: 'collaborationspawn_agent', input: 'x', transcript: leadTranscript })));
      passed(inVm(hookInput({ tool: 'collaborationfollowup_task', input: { message: 'm' }, transcript: leadTranscript })));
    });
    it('holds with the switch off or on', () => {
      refused(inVm(start(undefined, { transcript: leadTranscript }), { everySession: true }));
    });
  });

  it('never refuses a start without the lead, also when the transcript is unreadable', () => {
    for (const transcript of [plainTranscript, null, dir, path.join(dir, 'absent.jsonl')]) {
      passed(inVm(start(undefined, { transcript })));
      passed(inVm(start('worker', { transcript }), { everySession: true }));
    }
  });

  it('never refuses the user\'s own roles', () => {
    passed(inVm(start('worker', { role: 'my-own-role', transcript: leadTranscript })));
    passed(inVm(start(undefined, { role: 'explorer', transcript: leadTranscript })));
  });
});
