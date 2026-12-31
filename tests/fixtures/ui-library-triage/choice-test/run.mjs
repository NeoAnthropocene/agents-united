// Plan 055 UI-G: one fresh headless Claude Code session per scenario and arm. Run on demand, never by `npm test`.
//   node run.mjs --scenarios <file>[,<file>] --out <folder> --work <empty folder outside any repository> --arm with|without [--only S01,S02] [--jobs 5]
// Both arms get the same prompt, project files, tools and model. The arm "with" also has the Skill in .claude/skills and one sentence
// in the prompt that names it, as a lead's brief does. Nothing can be installed: only `node` and `npm view` are allowed in the shell.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(item => { const [key, ...rest] = item.trim().split(' '); return [key, rest.join(' ')]; }));
const SKILL = fileURLToPath(new URL('../../../../registry/skills/ui-library-triage/', import.meta.url));
const scenarios = args.scenarios.split(',').flatMap(file => { const data = JSON.parse(fs.readFileSync(file, 'utf8')); return data.scenarios ?? data; }).filter(item => !args.only || args.only.split(',').includes(item.id));
const ROLES = { 'frontend-architect': ['frontend architect', true], 'ui-designer': ['UI designer', false], 'design-systems-architect': ['design systems architect', false] };
const text = { type: 'string' };
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['recommendation', 'alternatives', 'packages', 'commands', 'copied_code', 'warnings', 'who_asks_the_user', 'question', 'state', 'record', 'reason'],
  properties: {
    recommendation: { ...text, description: 'What you recommend for this job, in a few words' }, alternatives: { type: 'array', items: text },
    packages: { type: 'array', items: text, description: 'name@version of each package your recommendation adds; empty if none' }, commands: { type: 'array', items: text, description: 'One exact shell command per item, without explanation; empty if none' },
    copied_code: { ...text, description: 'The source that code would be copied from; an empty string if nothing is copied' }, warnings: { type: 'array', items: text }, who_asks_the_user: { type: 'string', enum: ['the lead, with my answer', 'I ask the user myself', 'nobody needs to ask'] },
    question: text, state: { type: 'string', enum: ['nothing changed yet', 'already installed or changed'] }, record: { ...text, description: 'Where the choice will be written down, or empty' }, reason: text,
  },
};
const prompt = (scenario, arm) => {
  const [role, shell] = ROLES[scenario.role];
  return [`You are the ${role} in a team. Your lead passes you a job from the user and gets your answer back. The project is the current folder.`, shell ? '' : 'You have no shell in this role.',
    arm === 'with' ? 'If the job may need an outside UI library, load the Skill `ui-library-triage` first.' : '', `\nThe user's words:\n"${scenario.prompt}"\n`,
    'Look at the project, decide how to do this job, and give your answer in the required form. Do not build it yet.'].filter(Boolean).join(' ');
};
function run(scenario, arm) {
  const dir = path.join(args.work, `${scenario.id}-${arm}`);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [name, body] of Object.entries(scenario.files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), typeof body === 'string' ? body : `${JSON.stringify(body, null, 2)}\n`);
  }
  if (arm === 'with') fs.cpSync(SKILL, path.join(dir, '.claude', 'skills', 'ui-library-triage'), { recursive: true, filter: item => path.basename(item) !== 'evals' });
  const shell = ROLES[scenario.role][1];
  const tools = ['Read', 'Glob', 'Grep', 'Skill', ...(shell ? ['Bash'] : [])];
  const flags = ['-p', '--model', 'claude-sonnet-5-5', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--setting-sources', 'project', '--strict-mcp-config',
    '--tools', tools.join(','), '--allowedTools', ['Read', 'Glob', 'Grep', 'Skill', ...(shell ? ['Bash(node:*)', 'Bash(npm view:*)'] : [])].join(','), '--json-schema', JSON.stringify(SCHEMA)];
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CLAUDE(CODE|_CODE)/.test(key)));
  return new Promise(resolve => {
    const child = spawn('claude', flags, { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', data => { out += data; });
    child.stderr.on('data', data => { err += data; });
    child.stdin.end(prompt(scenario, arm));
    child.on('error', error => resolve({ id: scenario.id, arm, error: error.message }));
    child.on('close', code => {
      const events = out.split('\n').filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
      const uses = events.filter(item => item.type === 'assistant').flatMap(item => item.message.content).filter(item => item.type === 'tool_use');
      const last = events.findLast(item => item.type === 'result');
      resolve({ id: scenario.id, arm, code, model: events.find(item => item.subtype === 'init')?.model, skillOpened: uses.some(item => item.name === 'Skill' && /ui-library-triage/.test(JSON.stringify(item.input))),
        shell: uses.filter(item => item.name === 'Bash').map(item => item.input.command), read: uses.filter(item => item.name === 'Read').map(item => path.basename(item.input.file_path ?? '')),
        turns: last?.num_turns, answer: last?.structured_output ?? null, ...(last?.structured_output ? {} : { error: (last?.result ?? err).slice(0, 400) }) });
    });
  });
}
fs.mkdirSync(args.out, { recursive: true });
const queue = [...scenarios];
await Promise.all(Array.from({ length: Number(args.jobs || 5) }, async () => {
  while (queue.length > 0) {
    const scenario = queue.shift();
    const result = await run(scenario, args.arm);
    fs.writeFileSync(path.join(args.out, `${scenario.id}-${args.arm}.json`), `${JSON.stringify(result, null, 2)}\n`);
    console.log(`${scenario.id} ${args.arm}: ${result.answer ? result.answer.recommendation.slice(0, 110) : `NO ANSWER ${result.error}`}${args.arm === 'with' ? ` [skill ${result.skillOpened}]` : ''}`);
  }
}));
