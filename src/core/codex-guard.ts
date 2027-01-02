/**
 * ADR 0156 — the guard script of Codex: `.codex/hooks/agents-universe-guard.cjs`, one PreToolUse script with three rules (destructive
 * commands, no further agent from a specialist, only reading for `code-reviewer` and `repo-index`).
 *
 * The destructive rules are the text of Claude's guard (`guard.ts`), and a connected server's tool is judged with the text of Claude's
 * read-only guard (`readonly-guard.ts`). Only tests import this module, so none of it is in the built program: the registry file is
 * generated from it (`UPDATE_NATIVE=1 npx vitest run tests/codex-guard.test.ts`) and a test ties the two.
 *
 * The installer changes only the first line of the file, `const everySession=false;`, and the recorded hash covers the choice.
 */
import { CODEX_PROGRAMS } from './codex-guard-programs.js';
import { CODEX_SHELL_READER } from './codex-guard-shell.js';
import { GUARD_RULES } from './guard.js';
import { MCP_JUDGEMENT } from './readonly-guard.js';

export const CODEX_READ_ONLY_ROLES: readonly string[] = ['code-reviewer', 'repo-index'];
export const CODEX_SPECIALISTS: readonly string[] = ['backend-architect', 'frontend-architect', ...CODEX_READ_ONLY_ROLES];
/** The words of the lead Skill by which a session's transcript shows that our lead is loaded. */
export const CODEX_LEAD_SENTENCE = 'Loading this Skill makes this session the lead';

/** Every shell command up to this length is judged. */
export const CODEX_ALWAYS_CHECKED_LENGTH = 6_000;
// A longer one is judged too, unless the patterns would take more than about this many steps: a second or so for each reading.
const SLOW_ABOVE = 1_000_000_000;

const list = (names: readonly string[]): string => `[${names.map(name => `'${name}'`).join(', ')}]`;
// The script must not hold the sentence in one piece, or a session that reads the script would count as the lead.
const halves = [CODEX_LEAD_SENTENCE.split(' ').slice(0, 4).join(' '), CODEX_LEAD_SENTENCE.split(' ').slice(4).join(' ')];

const HEADER = `const everySession=false;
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
const SPECIALISTS = new Set(${list(CODEX_SPECIALISTS)});
const READ_ONLY = new Set(${list(CODEX_READ_ONLY_ROLES)});
// Codex's own tools that only read or wait, by their exact names. The resource tools reach every connected service (ADR 0155).
const ONLY_READ = new Set(['update_plan', 'view_image', 'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource',
  'get_context_remaining', 'current_time', 'sleep', 'environment_info', 'wait_for_environment', 'list_agent_models']);
const NO_ROLE = new Set(['', 'default', 'worker', 'explorer']);
const LEAD_WORDS = ${list(halves)}.join(' ');
const ALWAYS_CHECKED = ${CODEX_ALWAYS_CHECKED_LENGTH};
const SLOW_ABOVE = ${SLOW_ABOVE};
`;

const DESTRUCTIVE = [
  '',
  '// The destructive rules, the same text as in the guard for Claude Code. ps: PowerShell, c: the command, f: a file path.',
  'const destructiveReason = (ps, c, f) => {',
  'const ' + GUARD_RULES,
  'return r;',
  '};',
  '',
].join('\n');

const SERVER_TOOLS = `
// A connected server's tool, judged as the read-only guard for Claude Code judges it.
const mcpReason = (n, i) => {
  const t = n.split('__').pop();
  if (${MCP_JUDGEMENT.changes}) return n + ' would change state, and this role only reads and reports.';
  ${MCP_JUDGEMENT.server}
  if (${MCP_JUDGEMENT.outsideGrant}) return n + ' is not one of the search and read tools of this server that this role may use.';
  if (${MCP_JUDGEMENT.doesMore}) return n + ' with actions, a profile, a webhook or a data provider call would do more than read.';
  return '';
};
`;

const MAIN = String.raw`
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
`;

/** The whole script file, byte for byte with `registry/hosts/codex/hooks/agents-universe-guard.cjs`. */
export const CODEX_GUARD_SCRIPT: string = [HEADER, DESTRUCTIVE, SERVER_TOOLS, CODEX_PROGRAMS, CODEX_SHELL_READER, MAIN].join('');
