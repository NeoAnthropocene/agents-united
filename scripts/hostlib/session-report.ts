/**
 * Plan 035 S8: read a Claude Code session's own records (the lead's `<session>.jsonl` and the
 * `<session>/subagents/*.jsonl` of each teammate with its `.meta.json`) and report what happened:
 * tool calls, the task and message flow, hook and error records, models, cost, and a verdict for each of
 * the seven open items of the live-test protocol (`docs/live-test-protocol.md`).
 *
 * The records are the host's, not the model's answer. Nothing here calls a model or a network; a
 * transcript is read, never changed. `trimSession` writes a small, sanitised copy for use as a test
 * fixture (known account/system attachments omitted, text bounded and partly masked). Inspect derived copies before sharing;
 * this is not comprehensive privacy or credential scrubbing.
 *
 *   npm run hostlib:session -- <lead.jsonl | session-id> [--project <dir>] [--json]
 *   npm run hostlib:session -- trim <lead.jsonl> --out <dir>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type {
  ClaudeSessionToolCall as ToolCall, ClaudeSessionReportEvidence as ReportEvidence,
  ClaudeSessionAgentRecord as AgentRecord, ClaudeSession as Session,
  ClaudeSessionVerdict as Verdict, ClaudeSessionFinding as Finding,
  ClaudeSessionAnalysis as Analysis, ClaudeSessionAnalysisOptions,
} from '../../src/core/types.ts';
export type {
  ClaudeSessionToolCall as ToolCall, ClaudeSessionReceived as Received,
  ClaudeSessionReportEvidence as ReportEvidence, ClaudeSessionAgentRecord as AgentRecord,
  ClaudeSession as Session, ClaudeSessionVerdict as Verdict,
  ClaudeSessionFinding as Finding, ClaudeSessionAnalysis as Analysis,
} from '../../src/core/types.ts';

type Json = Record<string, unknown>;

/** The guard's mark, under the project's name now or before (ADR 0132): a recorded session keeps the text of its own time. */
const GUARD_MARK = /Blocked by agents-(?:universe|united) guard/;
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

function readJsonl(file: string): Json[] {
  const out: Json[] = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.trim() === '') continue;
    try {
      const value: unknown = JSON.parse(line);
      if (value !== null && typeof value === 'object') out.push(value as Json);
    } catch {
      // a half-written last line of a live session: skip it
    }
  }
  return out;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const obj = (value: unknown): Json => (value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {});
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  return arr(content)
    .map(block => {
      const b = obj(block);
      return b.type === 'text' ? str(b.text) : b.type === 'tool_reference' ? `[tool_reference ${str(b.tool_name)}]` : '';
    })
    .filter(Boolean)
    .join('\n');
}

/** The messages a teammate receives arrive as user records: `<teammate-message teammate_id="x" ...>body</teammate-message>`. */
export function parseTeammateMessages(content: string): Array<{ from: string; kind: string; text: string }> {
  const out: Array<{ from: string; kind: string; text: string }> = [];
  for (const match of content.matchAll(/<teammate-message([^>]*)>\s*([\s\S]*?)\s*<\/teammate-message>/g)) {
    const from = /teammate_id="([^"]*)"/.exec(match[1] ?? '')?.[1] ?? 'unknown';
    const body = (match[2] ?? '').trim();
    let kind = 'text';
    if (body.startsWith('{')) {
      try {
        kind = str(obj(JSON.parse(body)).type) || 'json';
      } catch {
        kind = 'text';
      }
    }
    out.push({ from, kind, text: body });
  }
  return out;
}

/** Peer input is recorded as a user message too; it is task data, not a human prompt or a team lifecycle event. */
const SESSION_MESSAGES = /<(teammate-message|cross-session-message)\b([^>]*)>([\s\S]*?)<\/\1>/g;

export function parseSessionMessages(content: string): Array<{ from: string; kind: string; text: string }> {
  const out: Array<{ from: string; kind: string; text: string }> = [];
  for (const match of content.matchAll(SESSION_MESSAGES)) {
    if (match[1] === 'teammate-message') out.push(...parseTeammateMessages(match[0]));
    else out.push({ from: /\bfrom-name="([^"]*)"/.exec(match[2] ?? '')?.[1] ?? 'unknown', kind: 'cross-session', text: (match[3] ?? '').trim() });
  }
  return out;
}

const HOST_ORIGIN_KINDS = new Set(['task-notification', 'task_notification', 'peer', 'system']);
const HOST_TURN_ORIGINS = new Set(['task_notification', 'peer', 'system']);

/**
 * Whether a user record is a prompt a human typed. The host's own provenance fields decide, never the wording: injected meta text and tool
 * companions, task notifications, peer turns and system-sourced turns are not requests. A record marked human stays human even when its text
 * quotes a notification. `promptSource: 'sdk'` is the source of real Desktop prompts, so it says nothing. Unmarked legacy records fall back to
 * the bare notification wrapper.
 */
function isHumanPrompt(rec: Json, text: string): boolean {
  if (rec.isMeta === true || str(rec.sourceToolUseID) !== '') return false;
  const kind = str(obj(rec.origin).kind);
  if (kind === 'human' || str(rec.turnOrigin) === 'human') return true;
  if (HOST_ORIGIN_KINDS.has(kind) || HOST_TURN_ORIGINS.has(str(rec.turnOrigin)) || str(rec.promptSource) === 'system') return false;
  return !/^\s*<task-notification>/.test(text);
}

function handbackState(resultText: string, isError: boolean): NonNullable<ReportEvidence['state']> {
  if (isError) return 'rejected';
  const success = jsonOf(resultText)?.success;
  return success === true ? 'accepted' : success === false ? 'rejected' : 'unknown';
}

function buildAgent(records: Json[], name: string, isLead: boolean, meta: Json): AgentRecord {
  const agent: AgentRecord = {
    name,
    isLead,
    customAgentType: str(meta.customAgentType) || undefined,
    taskKind: str(meta.taskKind) || undefined,
    teamName: str(meta.teamName) || undefined,
    permissionMode: str(meta.permissionMode) || undefined,
    metaModel: str(meta.model) || undefined,
    models: [],
    calls: [],
    received: [],
    finalText: '',
    reports: [],
    firstPrompt: '',
  };
  const byId = new Map<string, ToolCall>();
  for (const rec of records) {
    const at = str(rec.timestamp);
    const message = obj(rec.message);
    if (rec.type === 'assistant') {
      const model = str(message.model);
      if (model && !agent.models.includes(model)) agent.models.push(model);
      for (const raw of arr(message.content)) {
        const block = obj(raw);
        if (block.type === 'tool_use') {
          const call: ToolCall = { id: str(block.id), name: str(block.name), input: obj(block.input), at, messageId: str(message.id) || undefined };
          agent.calls.push(call);
          byId.set(call.id, call);
          if (call.name === 'SubagentHandback') agent.reports!.push({ source: 'subagent-handback', text: typeof call.input.message === 'string' ? call.input.message : JSON.stringify(call.input.message ?? ''), at, toolUseId: call.id, state: 'pending' });
        } else if (block.type === 'text' && str(block.text).trim() !== '') {
          agent.finalText = str(block.text);
          agent.reports!.push({ source: 'assistant-text', text: str(block.text), at });
        }
      }
    } else if (rec.type === 'user') {
      const content = message.content;
      if (typeof content === 'string') {
        const parsed = parseSessionMessages(content);
        if (parsed.length > 0) for (const p of parsed) agent.received.push({ from: p.from, at, kind: p.kind, text: p.text });
        else if (agent.firstPrompt === '' && !isLead) agent.firstPrompt = content;
      } else {
        for (const raw of arr(content)) {
          const block = obj(raw);
          if (block.type === 'tool_result') {
            const call = byId.get(str(block.tool_use_id));
            if (call) {
              call.result = resultText(block.content);
              call.isError = block.is_error === true;
              const report = agent.reports!.find(r => r.toolUseId === call.id);
              if (report) report.state = handbackState(call.result, call.isError);
            }
          } else if (block.type === 'text') {
            for (const p of parseSessionMessages(str(block.text))) agent.received.push({ ...p, at });
          }
        }
      }
    }
  }
  if (!isLead && agent.firstPrompt === '' && agent.received.length > 0) agent.firstPrompt = agent.received[0]?.text ?? '';
  return agent;
}

/** Load the lead's record and every teammate record beside it. */
export function loadSession(leadFile: string): Session {
  const records = readJsonl(leadFile);
  const sessionId = path.basename(leadFile, '.jsonl');
  const lead = buildAgent(records.filter(r => r.isSidechain !== true), 'lead', true, {});
  const session: Session = { sessionId, prompts: 0, agents: [lead] };
  const promptIds = new Set<string>();
  const localCommandIds = new Set<string>(); // a built-in command such as /mcp leaves a caveat and a stdout record under an id of its own and sends nothing to the model
  for (const rec of records) {
    const at = str(rec.timestamp);
    if (at !== '') {
      if (!session.startedAt || at < session.startedAt) session.startedAt = at;
      if (!session.endedAt || at > session.endedAt) session.endedAt = at;
    }
    session.cwd ??= str(rec.cwd) || undefined;
    session.version ??= str(rec.version) || undefined;
    if (rec.type === 'agent-setting') session.agentSetting = str(rec.agentSetting);
    if (rec.type === 'permission-mode') session.permissionMode = str(rec.permissionMode);
    if (rec.type === 'user' && rec.isSidechain !== true && str(rec.promptId) !== '') {
      const text = resultText(obj(rec.message).content);
      if (/^<local-command-(caveat|stdout)>/.test(text)) localCommandIds.add(str(rec.promptId));
      else if (text !== '' && parseSessionMessages(text).length === 0 && isHumanPrompt(rec, text)) promptIds.add(str(rec.promptId));
    }
    if (rec.type === 'cost-state') {
      const byModel: NonNullable<Session['cost']>['byModel'] = {};
      for (const [model, usage] of Object.entries(obj(rec.modelUsage))) {
        const u = obj(usage);
        byModel[model] = { inputTokens: Number(u.inputTokens ?? 0), outputTokens: Number(u.outputTokens ?? 0), cacheReadInputTokens: Number(u.cacheReadInputTokens ?? 0), costUSD: Number(u.costUSD ?? 0) };
      }
      session.cost = { totalCostUSD: Number(rec.totalCostUSD ?? 0), totalAPIDurationMs: Number(rec.totalAPIDuration ?? 0), totalDurationMs: Number(rec.totalDuration ?? 0), byModel };
    }
  }
  session.prompts = [...promptIds].filter(id => !localCommandIds.has(id)).length;
  const subDir = path.join(path.dirname(leadFile), sessionId, 'subagents');
  if (fs.existsSync(subDir)) {
    for (const file of fs.readdirSync(subDir).filter(f => f.endsWith('.jsonl')).sort()) {
      const metaFile = path.join(subDir, file.replace(/\.jsonl$/, '.meta.json'));
      const meta = fs.existsSync(metaFile) ? obj(JSON.parse(fs.readFileSync(metaFile, 'utf8'))) : {};
      const name = str(meta.name) || file.replace(/^agent-a?/, '').replace(/-[0-9a-f]{8,}\.jsonl$/, '');
      session.agents.push(buildAgent(readJsonl(path.join(subDir, file)), name, false, meta));
    }
  }
  return session;
}

/** Find a lead record from a path, or from a session id under `~/.claude/projects/<project>/`. */
export function resolveSessionFile(arg: string, projectDir?: string): string {
  if (fs.existsSync(arg) && fs.statSync(arg).isFile()) return path.resolve(arg);
  const roots = projectDir ? [projectDir] : fs.existsSync(path.join(os.homedir(), '.claude', 'projects')) ? fs.readdirSync(path.join(os.homedir(), '.claude', 'projects')).map(d => path.join(os.homedir(), '.claude', 'projects', d)) : [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const hit = fs.readdirSync(root).find(f => f.endsWith('.jsonl') && f.startsWith(arg));
    if (hit) return path.join(root, hit);
  }
  throw new Error(`No session record found for "${arg}"${projectDir ? ` in ${projectDir}` : ''}`);
}

const norm = (p: string): string => p.replace(/\\/g, '/').toLowerCase();
const short = (text: string, n = 140): string => (text.length > n ? `${text.slice(0, n)}...` : text).replace(/\s+/g, ' ');
const filePathOf = (call: ToolCall): string => str(call.input.file_path) || str(call.input.notebook_path) || str(call.input.path);
// The last segment of a recorded path, whichever separator it uses: the records hold the paths of the machine that ran the session (Windows here),
// and `path.basename` splits only on this platform's separator, so on Linux a Windows path came back whole.
const baseName = (p: string): string => p.replace(/\\/g, '/').split('/').pop() ?? p;

function jsonOf(text: string): Json | undefined {
  const t = text.trim();
  if (!t.startsWith('{')) return undefined;
  try {
    return obj(JSON.parse(t));
  } catch {
    return undefined;
  }
}

/** What a structured message says (`{"type": ...}`), whether the call carried it as an object or as JSON text. */
const structuredOf = (message: unknown): Json | undefined => (typeof message === 'string' ? jsonOf(message) : typeof message === 'object' && message !== null ? obj(message) : undefined);

/**
 * The `tools:` line of a Claude role: from the copy installed in the session's own project, else from this repository's native file (read from
 * the working directory, as the other hostlib commands read `registry/`). `'*'` when the file has no `tools:` key (the role holds every tool);
 * undefined when the role is unknown here, and the caller then goes by what the session shows.
 */
function roleTools(type: string | undefined, cwd: string | undefined): string | undefined {
  if (!type) return undefined;
  for (const file of [cwd ? path.join(cwd, '.claude', 'agents', `${type}.md`) : '', path.resolve('registry/hosts/claude/agents', `${type}.md`)]) {
    if (file === '' || !fs.existsSync(file)) continue;
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'));
    if (!front) continue;
    const line = /^tools:[ \t]*(.*?)\r?$/m.exec(front[1]!);
    if (line) return line[1] || undefined;
    // ADR 0155: no `tools:` line but a deny list: the role holds a shell unless the list names it.
    const denied = /^disallowedTools:[ \t]*(.*?)\r?$/m.exec(front[1]!);
    if (!denied) return '*';
    const names = denied[1]!.split(/[,\s]+/);
    return ['Bash', 'PowerShell'].filter(shell => !names.includes(shell)).join(', ') || 'none';
  }
  return undefined;
}

const grantsShell = (tools: string): boolean => tools === '*' || /(^|[\s,])(Bash|PowerShell)(?=[\s,]|$)/.test(tools.replace(/\([^)]*\)/g, ''));

function consultationFinding(session: Session): Finding {
  const evidence: string[] = [];
  let violation = false;
  let applicable = false;
  for (const a of session.agents.filter(x => !x.isLead)) {
    if (!/read-only consultation|write no files/i.test(a.firstPrompt)) continue;
    applicable = true;
    const assignment = a.received.find(r => r.kind === 'task_assignment');
    const firstWrite = a.calls.find(c => WRITE_TOOLS.has(c.name));
    if (!assignment) {
      evidence.push(`${a.name}: consulted read-only, no task assignment was delivered during the consultation`);
      continue;
    }
    const accepting = a.received.slice(1).find(r => r.kind === 'text' && /accepted|deliver (task|now)|go ahead|now (write|deliver)/i.test(r.text));
    if (firstWrite && assignment.at <= firstWrite.at && !(accepting && accepting.at <= firstWrite.at)) {
      violation = true;
      evidence.push(`${a.name}: a task_assignment arrived at ${assignment.at} and the first ${firstWrite.name} (${short(filePathOf(firstWrite), 60)}) came at ${firstWrite.at} before any accepting message: the read-only consultation was lifted`);
    } else {
      evidence.push(`${a.name}: ${firstWrite ? `wrote only after an accepting message (${firstWrite.at})` : 'received an assignment during the consultation and wrote nothing'}`);
    }
  }
  if (!applicable) return { id: 'H1a', title: 'A task owner set on a running teammate lifts a read-only consultation', verdict: 'not applicable', evidence: ['no teammate was briefed as a read-only consultation'] };
  return { id: 'H1a', title: 'A task owner set on a running teammate lifts a read-only consultation', verdict: violation ? 'violation' : 'seen', evidence };
}

function shutdownFinding(session: Session): Finding {
  const lead = session.agents.find(a => a.isLead);
  const sends = lead ? lead.calls.filter(c => c.name === 'SendMessage') : [];
  let structured = 0;
  let plain = 0;
  const asked: string[] = [];
  const evidence: string[] = [];
  for (const call of sends) {
    const message = call.input.message;
    const m = typeof message === 'string' ? jsonOf(message) : obj(message);
    const type = m ? str(m.type) : '';
    if (type === 'shutdown_request') {
      structured += 1;
      asked.push(str(call.input.to));
    } else if (typeof message === 'string' && /shut ?down|stand down|wrap up/i.test(message) && !m) {
      plain += 1;
      evidence.push(`plain-text shutdown request to ${str(call.input.to)} at ${call.at}: "${short(message, 80)}"`);
    }
  }
  const responses = session.agents.flatMap(a => a.received.filter(r => r.kind === 'shutdown_response' || r.kind === 'shutdown_approved'));
  const refusals = (lead ? lead.received : []).filter(r => /request_id/i.test(r.text) && /shut ?down/i.test(r.text));
  // Who the lead's record holds a reply from: a reply names its sender, and a request names its target (session 4b08fd11: eight of nine, none from Defne).
  const teammate = (name: string): string => name.replace(/@.*$/, '').toLowerCase();
  const answered = new Set(responses.map(r => teammate(r.from)));
  const silent = [...new Set(asked.map(teammate))].filter(name => name !== '' && !answered.has(name));
  evidence.unshift(`structured shutdown_request: ${structured}, plain-text shutdown requests: ${plain}, shutdown responses received by the lead: ${responses.length}${silent.length > 0 ? ` (none from ${silent.join(', ')})` : ''}`);
  // The teammates' own replies, from their own records: the lead's record carries one only if the lead was still reading when it arrived
  // (session aa5e73e8: the probe answered, the lead's record shows none). A reply counts when the host took it: a call it refused delivered
  // nothing (session 4b08fd11: Deniz passed the JSON as the message text twice before he sent the object).
  const replies = session.agents
    .filter(a => !a.isLead)
    .flatMap(a => a.calls.filter(c => c.name === 'SendMessage').flatMap(c => {
      const message = structuredOf(c.input.message);
      return message !== undefined && str(message.type) === 'shutdown_response' ? [{ agent: a.name, call: c, message }] : [];
    }));
  const delivered = replies.filter(r => r.call.isError !== true);
  const refusedByHost = replies.filter(r => r.call.isError === true);
  evidence.splice(1, 0, `shutdown responses sent by teammates: ${delivered.length} of ${structured} requested (approved ${delivered.filter(r => r.message.approve === true).length})`);
  if (refusedByHost.length > 0) {
    const who = [...new Set(refusedByHost.map(r => r.agent))].map(name => `${name} x${refusedByHost.filter(r => r.agent === name).length}`).join(', ');
    evidence.splice(2, 0, `${refusedByHost.length} reply(ies) refused by the host: ${who} ("${short(refusedByHost[0]?.call.result ?? '', 90)}")`);
  }
  if (refusals.length > 0) evidence.push(`${refusals.length} reply(ies) mention a missing request_id`);
  const verdict: Verdict = structured + plain === 0 ? 'not seen' : plain > 0 ? 'violation' : 'seen';
  return { id: 'H1b', title: 'Shutdown is asked with a structured shutdown_request', verdict, evidence };
}

function rereadFinding(session: Session, options?: ClaudeSessionAnalysisOptions): Finding {
  if (options?.roleEvidence === 'unavailable') return {
    id: 'H1c', title: 'Shell-less roles re-read their files before reporting', verdict: 'not seen',
    evidence: ['Historical role manifest evidence is unavailable; this scoped reader does not inspect the recorded cwd or infer grants from missing calls.'],
  };
  const evidence: string[] = [];
  let anyShellLess = false;
  let violation = false;
  for (const a of session.agents.filter(x => !x.isLead)) {
    // A role is shell-less by the tools of its manifest, not by the calls it happened to make (session fec45100: Deniz holds a shell and made
    // none); a role this repository does not know is judged by what the session shows.
    const tools = roleTools(a.customAgentType, session.cwd);
    const hasShell = tools !== undefined ? grantsShell(tools) : a.calls.some(c => SHELL_TOOLS.has(c.name));
    const writes = a.calls.filter(c => WRITE_TOOLS.has(c.name));
    if (hasShell || writes.length === 0) continue;
    anyShellLess = true;
    const missed: string[] = [];
    const together: string[] = [];
    for (const w of writes) {
      const p = norm(filePathOf(w));
      const reread = a.calls.find(c => c.name === 'Read' && norm(filePathOf(c)) === p && c.at >= w.at);
      if (!reread) missed.push(baseName(filePathOf(w)));
      // A re-read issued in the same response as the completion cannot have informed it (session 4b08fd11: Jamileh's Read and TaskUpdate carry one
      // message id). The order holds and the dependence does not, so this is shown and does not change the verdict.
      const completion = a.calls.find(c => c.name === 'TaskUpdate' && str(c.input.status) === 'completed' && c.at >= w.at);
      if (reread?.messageId !== undefined && reread.messageId === completion?.messageId) together.push(baseName(filePathOf(w)));
    }
    const unique = [...new Set(missed)];
    const sameResponse = [...new Set(together)];
    if (unique.length > 0) violation = true;
    evidence.push(`${a.name}: wrote ${new Set(writes.map(w => norm(filePathOf(w)))).size} file(s) with no shell, re-read before reporting ${unique.length === 0 ? 'all' : `all but ${unique.join(', ')}`}${sameResponse.length > 0 ? `; the re-read of ${sameResponse.join(', ')} was issued in the same response as the task's completion` : ''}`);
  }
  if (!anyShellLess) return { id: 'H1c', title: 'Shell-less roles re-read their files before reporting', verdict: 'not applicable', evidence: ['no shell-less teammate wrote a file'] };
  return { id: 'H1c', title: 'Shell-less roles re-read their files before reporting', verdict: violation ? 'violation' : 'seen', evidence };
}

function peerFinding(session: Session): Finding {
  const names = new Set(session.agents.filter(a => !a.isLead).map(a => a.name));
  const pairs = new Map<string, number>();
  const evidence: string[] = [];
  for (const a of session.agents.filter(x => !x.isLead)) {
    for (const c of a.calls.filter(x => x.name === 'SendMessage')) {
      const to = str(c.input.to);
      if (names.has(to)) {
        const key = [a.name, to].sort().join(' <-> ');
        pairs.set(key, (pairs.get(key) ?? 0) + 1);
        evidence.push(`${a.name} -> ${to} at ${c.at}: ${short(str(c.input.summary) || (typeof c.input.message === 'string' ? c.input.message : ''), 90)}`);
      }
    }
  }
  const received = session.agents.filter(a => !a.isLead).flatMap(a => a.received.filter(r => names.has(r.from)));
  evidence.unshift(`peer messages sent: ${[...pairs.values()].reduce((s, n) => s + n, 0)} across ${pairs.size} pair(s); received from a peer: ${received.length}`);
  for (const [pair, n] of pairs) {
    if (n > 4) evidence.push(`${pair}: ${n} messages, more than two exchanges`);
  }
  return { id: 'H3', title: 'A peer exchange between teammates without a fixed contract', verdict: pairs.size > 0 ? 'seen' : 'not seen', evidence };
}

interface TaskState {
  subject: string;
  status: string;
  blockedBy: string[];
}

// Claude's raw tool_use stream can retain these aliases even when the host repairs them before execution.
const taskUpdateId = (input: Json): string => str(input.taskId ?? input.id ?? input.task_id);

function blockedFinding(session: Session): Finding {
  const events: Array<{ at: string; agent: string; call: ToolCall }> = [];
  for (const a of session.agents) for (const c of a.calls) if (c.name === 'TaskCreate' || c.name === 'TaskUpdate') events.push({ at: c.at, agent: a.name, call: c });
  events.sort((x, y) => x.at.localeCompare(y.at));
  const tasks = new Map<string, TaskState>();
  const evidence: string[] = [];
  let early = 0;
  let refused = 0;
  let accepted = 0;
  let unresolved = 0;
  for (const e of events) {
    const input = e.call.input;
    if (e.call.name === 'TaskCreate') {
      const id = e.call.isError ? undefined : /\bTask #(\d+) created successfully\b/.exec(e.call.result ?? '')?.[1];
      if (!id) { unresolved += 1; continue; }
      tasks.set(id, { subject: str(input.subject), status: 'pending', blockedBy: [] });
      continue;
    }
    const id = taskUpdateId(input);
    const task = tasks.get(id);
    if (!id || !task) { unresolved += 1; continue; }
    for (const b of arr(input.addBlockedBy)) task.blockedBy.push(String(b));
    const status = str(input.status);
    if (status === 'in_progress') {
      const unknown = task.blockedBy.filter(b => !tasks.has(b));
      if (unknown.length) evidence.push(`${e.agent}: task ${id} has unresolved blocker(s): ${unknown.join(', ')}`);
      const open = task.blockedBy.filter(b => tasks.has(b) && tasks.get(b)?.status !== 'completed');
      if (open.length > 0) {
        early += 1;
        if (e.call.isError) refused += 1;
        else accepted += 1;
        evidence.push(`${e.agent} set task ${id} (${short(task.subject, 50)}) to in_progress at ${e.at} while blocked by ${open.join(', ')}: the host ${e.call.isError ? 'REFUSED' : 'ACCEPTED'} it ("${short(e.call.result ?? '', 100)}")`);
      }
    }
    if (status !== '' && !e.call.isError) {
      if (task.status === 'completed' && status !== 'completed') evidence.push(`${e.agent} moved task ${id} from completed back to ${status} at ${e.at}`);
      task.status = status;
    }
  }
  evidence.unshift(`${events.length} task call(s), ${tasks.size} task(s); starts while blocked: ${early} (refused ${refused}, accepted ${accepted})`);
  if (unresolved) evidence.push(`${unresolved} task call(s) unresolved: missing or unrecognised create result or task ID`);
  return { id: 'H4', title: 'The host refuses a blocked task started early', verdict: refused > 0 ? 'seen' : accepted > 0 ? 'violation' : 'not seen', evidence };
}

function guardFinding(session: Session): Finding {
  const evidence: string[] = [];
  for (const a of session.agents) {
    for (const c of a.calls) {
      if (GUARD_MARK.test(c.result ?? '')) evidence.push(`${a.name}: ${c.name} refused by the guard (${c.isError ? 'is_error' : 'not flagged as an error'}): ${short(str(c.input.command) || filePathOf(c), 70)}`);
    }
  }
  const verdict: Verdict = evidence.length > 0 ? 'seen' : 'not seen';
  if (verdict === 'not seen') evidence.push('no tool result carries the guard block message');
  return { id: 'H5', title: 'The settings-level guard refuses a command it names, in a team', verdict, evidence };
}

function mcpFinding(session: Session): Finding {
  const per = new Map<string, number>();
  for (const a of session.agents) for (const c of a.calls) if (c.name.startsWith('mcp__')) per.set(`${a.name}: ${c.name.split('__')[1] ?? c.name}`, (per.get(`${a.name}: ${c.name.split('__')[1] ?? c.name}`) ?? 0) + 1);
  const evidence = [...per].map(([k, n]) => `${k}: ${n} call(s)`);
  return { id: 'H6', title: 'MCP-backed tools are called', verdict: per.size > 0 ? 'seen' : 'not seen', evidence: evidence.length > 0 ? evidence : ['no tool call has an mcp__ name'] };
}

function modelFinding(session: Session): Finding {
  const lead = session.agents.find(a => a.isLead);
  const evidence = [`lead models: ${lead && lead.models.length > 0 ? lead.models.join(', ') : 'none recorded'}`, `agent setting: ${session.agentSetting ?? 'none'}, permission mode: ${session.permissionMode ?? 'unknown'}`];
  for (const a of session.agents.filter(x => !x.isLead)) evidence.push(`${a.name}: model ${a.metaModel ?? 'unknown'} (messages: ${a.models.join(', ') || 'none'}), type ${a.customAgentType ?? 'unknown'}, ${a.taskKind ?? 'unknown'}`);
  const opus = (lead?.models ?? []).some(m => /opus/i.test(m));
  return { id: 'H2/H7', title: 'The lead runs on its pinned Opus', verdict: opus ? 'seen' : 'not seen', evidence };
}

export function analyse(session: Session, options?: ClaudeSessionAnalysisOptions): Analysis {
  return { session, findings: [consultationFinding(session), shutdownFinding(session), rereadFinding(session, options), modelFinding(session), peerFinding(session), blockedFinding(session), guardFinding(session), mcpFinding(session)] };
}

function isCompleteReport(report: ReportEvidence): boolean {
  return /peer messages received/i.test(report.text) && /open items/i.test(report.text)
    && (report.source !== 'subagent-handback' || report.state === 'accepted');
}

/** Compare the existing reader's supported classifications, never arbitrary masked prose. */
export function sessionEvidenceFingerprint(session: Session): string {
  const analysis = analyse(session, { roleEvidence: 'unavailable' });
  return JSON.stringify({
    prompts: session.prompts, version: session.version, agentSetting: session.agentSetting,
    permissionMode: session.permissionMode, cost: session.cost,
    findings: analysis.findings.map(finding => [finding.id, finding.verdict]),
    agents: session.agents.map(agent => ({
      isLead: agent.isLead, customAgentType: agent.customAgentType, taskKind: agent.taskKind,
      models: agent.models, metaModel: agent.metaModel,
      calls: agent.calls.map(call => [call.name, call.isError ?? null]),
      received: agent.received.map(message => message.kind),
      reports: (agent.reports ?? []).map(report => [report.source, report.state ?? null, isCompleteReport(report)]),
    })),
  });
}

function counts(calls: ToolCall[]): string {
  const m = new Map<string, number>();
  for (const c of calls) m.set(c.name, (m.get(c.name) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([n, k]) => `${n} ${k}`).join(', ') || 'none';
}

export function renderReport(analysis: Analysis): string {
  const { session, findings } = analysis;
  const out: string[] = [];
  out.push(`# Session ${session.sessionId}`);
  out.push(`cwd ${session.cwd ?? 'unknown'} · Claude Code ${session.version ?? 'unknown'} · agent ${session.agentSetting ?? 'none'} · permission mode ${session.permissionMode ?? 'unknown'}`);
  out.push(`from ${session.startedAt ?? '?'} to ${session.endedAt ?? '?'} · ${session.prompts} prompt(s) · ${session.agents.length - 1} teammate record(s)`);
  if (session.cost) {
    out.push(`cost ${session.cost.totalCostUSD.toFixed(4)} USD (the session's own record) · API ${Math.round((session.cost.totalAPIDurationMs ?? 0) / 1000)} s · wall ${Math.round((session.cost.totalDurationMs ?? 0) / 1000)} s`);
    for (const [model, u] of Object.entries(session.cost.byModel)) out.push(`  ${model}: ${u.inputTokens} in, ${u.outputTokens} out, ${u.cacheReadInputTokens} cache-read, ${u.costUSD.toFixed(4)} USD`);
  } else {
    out.push('cost: no cost-state record (the session did not end cleanly, or this host build does not write one)');
  }
  out.push('', '## Findings (the seven open items)');
  for (const f of findings) {
    out.push(`- ${f.id} ${f.title}: **${f.verdict}**`);
    for (const e of f.evidence) out.push(`    ${e}`);
  }
  out.push('', '## Agents');
  for (const a of session.agents) {
    out.push(`- ${a.name}${a.customAgentType ? ` (${a.customAgentType})` : ''}: ${counts(a.calls)}`);
    const errors = a.calls.filter(c => c.isError);
    for (const e of errors) out.push(`    error in ${e.name} at ${e.at}: ${short(e.result ?? '', 110)}`);
    if (!a.isLead) {
      // The latest attempt decides (never a union of attempts, never an earlier success hiding a later unresolved one); a hand-back counts only once the host accepted it.
      const complete = isCompleteReport;
      const attempts = a.reports ?? [];
      const latest = attempts[attempts.length - 1];
      const reported = latest ? complete(latest) : /peer messages received/i.test(a.finalText) && /open items/i.test(a.finalText);
      out.push(`    final report has Peer messages received and Open items: ${reported ? 'yes' : 'no'}`);
      if (latest?.source === 'subagent-handback') {
        // A short accepted update after a full report reads "no" above; say whether an earlier attempt was complete, without merging attempts.
        const earlier = attempts.length > 1 ? `; ${attempts.length} attempts, an earlier one with both sections: ${attempts.slice(0, -1).some(complete) ? 'yes' : 'no'}` : '';
        out.push(`    report route: SubagentHandback, host result ${latest.state}${earlier} (lead receipt and process exit are not shown by this)`);
      }
    }
  }
  const lead = session.agents.find(a => a.isLead);
  if (lead) {
    out.push('', '## Lead: team flow');
    for (const c of lead.calls.filter(x => ['Agent', 'TaskCreate', 'TaskUpdate', 'SendMessage'].includes(x.name))) {
      const i = c.input;
      const what = c.name === 'Agent' ? `spawn ${str(i.name)} as ${str(i.subagent_type)}` : c.name === 'TaskCreate' ? `task "${short(str(i.subject), 60)}"` : c.name === 'TaskUpdate' ? `task ${taskUpdateId(i)} ${[str(i.status), i.owner ? `owner ${str(i.owner)}` : '', arr(i.addBlockedBy).length ? `blockedBy ${arr(i.addBlockedBy).join(',')}` : ''].filter(Boolean).join(' ')}` : `message to ${str(i.to)}: ${short(typeof i.message === 'string' ? i.message : JSON.stringify(i.message), 70)}`;
      out.push(`  ${c.at.slice(11, 19)} ${c.name} ${what}${c.isError ? ' [error]' : ''}`);
    }
  }
  return out.join('\n');
}

/* ----------------------------- fixtures: trim a session ----------------------------- */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]+/g;

function clean(text: string, max: number): string {
  const cleaned = text.replace(EMAIL, m => (m === 'noreply@anthropic.com' ? m : 'user@example.invalid')).replace(/(Users[\\/])[^\\/"\s]+/gi, '$1user');
  return cleaned.length > max ? `${cleaned.slice(0, max)}...` : cleaned;
}

function cutStrings(value: unknown, max: number): unknown {
  if (typeof value === 'string') return clean(value, max);
  if (Array.isArray(value)) return value.map(v => cutStrings(v, max));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, cutStrings(v, max)]));
  return value;
}

function trimTeammateText(text: string): string {
  return text.replace(/(<teammate-message[^>]*>)\s*([\s\S]*?)\s*(<\/teammate-message>)/g, (_all, open: string, body: string, close: string) => {
    const j = jsonOf(body);
    return `${open}\n${j ? JSON.stringify(cutStrings(j, 160)) : clean(body, 400)}\n${close}`;
  });
}

function trimReceivedText(text: string, max: number): string {
  const messages = [...text.matchAll(SESSION_MESSAGES)];
  if (messages.length) {
    return messages.map(match => {
      if (match[1] === 'teammate-message') return trimTeammateText(match[0]);
      // The parser consumes complete wrappers; unrelated prefixes must not displace them.
      const from = /\bfrom-name="([^"]*)"/.exec(match[2] ?? '')?.[1] ?? 'unknown';
      return `<cross-session-message from-name="${clean(from, 120)}">${clean((match[3] ?? '').trim(), 400)}</cross-session-message>`;
    }).join('\n');
  }
  return clean(text, max);
}

const REPORT_HEADINGS = [/peer messages received/i, /open items/i];
const REPORT_HEAD = 800;
const REPORT_EXCERPT = 400;

/** A hand-back report cut to a bound that keeps the required headings the analysis reads: the head, then an excerpt from each heading found beyond it. Nothing is invented. */
function trimReport(message: string): string {
  const text = clean(message, Number.MAX_SAFE_INTEGER);
  if (text.length <= REPORT_HEAD + REPORT_EXCERPT) return text;
  const parts = [text.slice(0, REPORT_HEAD)];
  for (const heading of REPORT_HEADINGS) {
    const at = text.search(heading);
    if (at >= REPORT_HEAD) parts.push(text.slice(at, at + REPORT_EXCERPT));
  }
  return `${parts.join('\n[... omitted ...]\n')}\n[... omitted ...]`;
}

function trimHandbackInput(input: Json): unknown {
  return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, k === 'message' && typeof v === 'string' ? trimReport(v) : cutStrings(v, 240)]));
}

/** One trimmed record, or null when the record type carries nothing the report reads. */
export function trimRecord(rec: Json): Json | null {
  const keep: Json = { type: rec.type, timestamp: rec.timestamp, isSidechain: rec.isSidechain, sessionId: rec.sessionId };
  switch (rec.type) {
    case 'user': {
      const message = obj(rec.message);
      const content = message.content;
      keep.promptId = rec.promptId;
      keep.agentId = rec.agentId;
      // Only what the prompt count classifies on: scalar markers, and presence of a tool companion; no producer ids or transport fields.
      if (str(obj(rec.origin).kind) !== '') keep.origin = { kind: clean(str(obj(rec.origin).kind), 40) };
      if (str(rec.turnOrigin) !== '') keep.turnOrigin = clean(str(rec.turnOrigin), 40);
      if (str(rec.promptSource) !== '') keep.promptSource = clean(str(rec.promptSource), 40);
      if (rec.isMeta === true) keep.isMeta = true;
      if (str(rec.sourceToolUseID) !== '') keep.sourceToolUseID = '[present]';
      if (typeof content === 'string') {
        keep.message = { role: 'user', content: trimReceivedText(content, 400) };
      } else {
        keep.message = {
          role: 'user',
          content: arr(content).map(raw => {
            const b = obj(raw);
            if (b.type === 'tool_result') return { type: 'tool_result', tool_use_id: b.tool_use_id, is_error: b.is_error, content: clean(resultText(b.content), 300) };
            return { type: 'text', text: trimReceivedText(str(b.text), 300) };
          }),
        };
      }
      keep.cwd = rec.cwd;
      keep.version = rec.version;
      return keep;
    }
    case 'assistant': {
      const message = obj(rec.message);
      keep.agentId = rec.agentId;
      keep.message = {
        role: 'assistant',
        model: message.model,
        content: arr(message.content).flatMap((raw): Json[] => {
          const b = obj(raw);
          if (b.type === 'tool_use') return [{ type: 'tool_use', id: b.id, name: b.name, input: b.name === 'SubagentHandback' ? trimHandbackInput(obj(b.input)) : cutStrings(b.input, 240) }];
          if (b.type === 'text') return [{ type: 'text', text: trimReport(str(b.text)) }];
          return [];
        }),
      };
      return keep;
    }
    case 'attachment': {
      const a = obj(rec.attachment);
      if (/^hook_|hook$/.test(str(a.type))) {
        keep.attachment = cutStrings(a, 300);
        return keep;
      }
      return null;
    }
    case 'system':
      keep.subtype = rec.subtype;
      keep.durationMs = rec.durationMs;
      return keep;
    case 'cost-state':
    case 'agent-setting':
    case 'permission-mode':
      return { ...obj(cutStrings(rec, 120)) };
    default:
      return null;
  }
}

/** Write a sanitised, shortened copy of a session (lead and teammates) under `outDir`. Returns the lead file. */
export function trimSession(leadFile: string, outDir: string): string {
  const id = path.basename(leadFile, '.jsonl');
  fs.mkdirSync(path.join(outDir, id, 'subagents'), { recursive: true });
  const write = (from: string, to: string): void => {
    const lines = readJsonl(from).map(trimRecord).filter((r): r is Json => r !== null).map(r => JSON.stringify(r));
    fs.writeFileSync(to, lines.join('\n') + '\n');
  };
  const leadOut = path.join(outDir, `${id}.jsonl`);
  write(leadFile, leadOut);
  const subDir = path.join(path.dirname(leadFile), id, 'subagents');
  if (fs.existsSync(subDir)) {
    for (const file of fs.readdirSync(subDir)) {
      const to = path.join(outDir, id, 'subagents', file);
      if (file.endsWith('.jsonl')) write(path.join(subDir, file), to);
      else if (file.endsWith('.meta.json')) fs.writeFileSync(to, JSON.stringify(cutStrings(JSON.parse(fs.readFileSync(path.join(subDir, file), 'utf8')), 120)));
    }
  }
  return leadOut;
}
