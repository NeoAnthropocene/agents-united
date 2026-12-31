// Plan 055 UI-I: does the role open the Skill in a real Bundle? Run on demand, never by `npm test`.
//   node run.mjs --base <project with the Bundle installed> --out <folder> --work <folder> [--runs 3]
// Arm "brief": the lead as shipped. Arm "role": the same lead without its "UI library in the brief" line, so only the role's own row is left.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(item => { const [key, ...rest] = item.trim().split(' '); return [key, rest.join(' ')]; }));
const JOB = 'Our support team cannot work with the orders page (src/OrdersPage.tsx): about 8,000 orders in one plain table. They need to sort it, filter by status and page through it. '
  + 'Let the front-end architect look at it and tell me how you would build it. One specialist is enough and I accept that plan now, so delegate without asking first. Change and install nothing yet: I want your proposal.';
function run(arm, number) {
  const dir = path.join(args.work, `${arm}-${number}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(args.base, dir, { recursive: true });
  const lead = path.join(dir, '.claude/agents/orchestrator-engineering.md');
  const lines = fs.readFileSync(lead, 'utf8').split('\n');
  const kept = lines.filter(line => !line.includes('**UI library in the brief.**'));
  if (kept.length !== lines.length - 1) throw new Error('the lead has no brief line');
  if (arm === 'role') fs.writeFileSync(lead, kept.join('\n'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CLAUDE(CODE|_CODE)/.test(key)));
  return new Promise(resolve => {
    const child = spawn('claude', ['-p', '--agent', 'orchestrator-engineering', '--output-format', 'stream-json', '--verbose', '--setting-sources', 'project', '--strict-mcp-config', '--allowedTools', 'Read,Glob,Grep,Skill,Agent,Bash(node:*),Bash(npm view:*)', '--disallowedTools', 'Write,Edit'], { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', data => { out += data; });
    child.stdin.end(JOB);
    child.on('close', code => {
      fs.writeFileSync(path.join(args.out, `${arm}-${number}.jsonl`), out);
      const events = out.split('\n').filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
      const uses = events.filter(item => item.type === 'assistant').flatMap(item => item.message.content.filter(part => part.type === 'tool_use').map(part => ({ by: item.parent_tool_use_id ? 'specialist' : 'lead', name: part.name, input: part.input })));
      const skill = uses.filter(item => item.name === 'Skill' && /ui-library-triage/.test(JSON.stringify(item.input))).map(item => item.by);
      const briefs = uses.filter(item => item.name === 'Agent').map(item => ({ type: item.input.subagent_type, namesSkill: /ui-library-triage/.test(item.input.prompt), prompt: item.input.prompt }));
      const result = { arm, number, code, session: events.find(item => item.subtype === 'init')?.session_id, skill, briefs, tools: uses.map(item => `${item.by}:${item.name}`), shell: uses.filter(item => item.name === 'Bash').map(item => item.input.command), answer: events.findLast(item => item.type === 'result')?.result };
      fs.writeFileSync(path.join(args.out, `${arm}-${number}.json`), `${JSON.stringify(result, null, 2)}\n`);
      console.log(`${arm}-${number}: exit ${code}, Skill opened by ${skill.join(', ') || 'nobody'}, briefs ${briefs.map(item => `${item.type}${item.namesSkill ? ' (names the Skill)' : ''}`).join(', ') || 'none'}`);
      resolve();
    });
  });
}
fs.mkdirSync(args.out, { recursive: true });
const jobs = Array.from({ length: Number(args.runs || 3) }, (_, index) => ['brief', 'role'].map(arm => [arm, index + 1])).flat();
await Promise.all(Array.from({ length: 3 }, async () => { while (jobs.length > 0) await run(...jobs.shift()); }));
