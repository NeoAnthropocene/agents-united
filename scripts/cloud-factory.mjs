#!/usr/bin/env node
// Puts the agent-factory Bundle into a Claude Code cloud session (ADR 0124, docs/agent-factory-in-the-cloud.md).
//
//   node scripts/cloud-factory.mjs setup --home <home>                          the setup script of the cloud environment, before Claude starts
//   node scripts/cloud-factory.mjs session --home <home> --checkout <checkout>  every session start, after the build
//
// `setup` writes only under <home>/.claude. It adds a main agent and guards; it grants nothing: no allow rule, no trust, no server.
// `session` does nothing without the marker that `setup` leaves, so other cloud sessions and local ones stay as they are.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUNDLE = 'agent-factory';
const LEAD = 'orchestrator-agent-factory';
const MARKER = 'agents-universe-cloud.json';
// the launcher sets the same two values when it starts the lead on a computer
const ENV = { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1', CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '0' };

class Refused extends Error {}

const read = file => fs.readFileSync(file, 'utf8');
const slashed = file => file.split(path.sep).join('/');

/** The normal installer of this checkout. `home` keeps it away from the real home folder. */
function install(workspace, home, extra = []) {
  const { CLAUDE_CONFIG_DIR: _, ...env } = process.env;
  const result = spawnSync(process.execPath, [path.join(REPOSITORY, 'dist/cli.js'), 'add', BUNDLE, '-t', 'claude', '--native', '--copy', '--allow-under-construction', '-y', '--force', ...extra],
    { cwd: workspace, env: { ...env, HOME: home, USERPROFILE: home }, encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error(`the installer ended with ${result.status ?? result.error?.message}\n${(result.stdout + result.stderr).slice(-2000)}`);
}

/** Runs `use` with a throwaway workspace that holds a fresh install, session guard included. */
function withInstall(use) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-universe-cloud-'));
  try {
    const workspace = path.join(folder, 'workspace');
    fs.mkdirSync(workspace);
    install(workspace, folder, ['--session-guard', 'project']);
    return use(path.join(workspace, '.claude'));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** A guard named in a file under the home folder must not depend on the checkout: the start of the session fills the checkout only later. */
const atHome = (text, home) => text.replaceAll('${CLAUDE_PROJECT_DIR}/.claude/hooks/', `${slashed(home)}/.claude/hooks/`);

function agentsOf(from, home) {
  return fs.readdirSync(path.join(from, 'agents')).filter(name => name.endsWith('.md')).map(name => ({ name, text: atHome(read(path.join(from, 'agents', name)), home) }));
}

function currentSettings(file) {
  if (!fs.existsSync(file)) return {};
  let settings;
  try { settings = JSON.parse(read(file)); } catch { throw new Refused(`${file} is no valid JSON; nothing was written`); }
  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) throw new Refused(`${file} holds no settings object; nothing was written`);
  if (settings.agent !== undefined && settings.agent !== LEAD) throw new Refused(`${file} already names the main agent ${settings.agent}; nothing was written`);
  return settings;
}

function setup({ home }) {
  const target = path.join(home, '.claude'), file = path.join(target, 'settings.json');
  const settings = currentSettings(file);
  withInstall(from => {
    for (const folder of ['agents', 'hooks', 'workflows']) fs.mkdirSync(path.join(target, folder), { recursive: true });
    for (const name of fs.readdirSync(path.join(from, 'hooks'))) fs.copyFileSync(path.join(from, 'hooks', name), path.join(target, 'hooks', name));
    for (const name of fs.readdirSync(path.join(from, 'workflows'))) fs.copyFileSync(path.join(from, 'workflows', name), path.join(target, 'workflows', name));
    for (const { name, text } of agentsOf(from, home)) fs.writeFileSync(path.join(target, 'agents', name), text);
    const guards = JSON.parse(atHome(read(path.join(from, 'settings.json')), home)).hooks.PreToolUse;
    const others = (settings.hooks?.PreToolUse ?? []).filter(item => !JSON.stringify(item).includes('/.claude/hooks/agents-universe-'));
    const next = { ...settings, agent: LEAD, env: { ...settings.env, ...ENV }, hooks: { ...settings.hooks, PreToolUse: [...others, ...guards] } };
    fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
    fs.writeFileSync(path.join(target, MARKER), `${JSON.stringify({ version: 1, bundle: BUNDLE }, null, 2)}\n`);
  });
  process.stdout.write(`${LEAD} is the main agent of new sessions in this environment.\n`);
}

function session({ home, checkout }) {
  const target = path.join(home, '.claude');
  if (!fs.existsSync(path.join(target, MARKER))) return;
  install(checkout, home);
  const stale = agentsOf(path.join(checkout, '.claude'), home).filter(({ name, text }) => {
    const file = path.join(target, 'agents', name);
    return !fs.existsSync(file) || read(file) !== text;
  });
  // Claude Code watches this folder: a changed worker is used at its next start, the lead only in a new session
  for (const { name, text } of stale) fs.writeFileSync(path.join(target, 'agents', name), text);
  const lead = stale.some(item => item.name === `${LEAD}.md`)
    ? 'The lead of this session is not the one in this checkout. Tell the user in one line: the environment still holds an older copy; it is replaced when its setup script changes or after about two days.'
    : 'The lead is current.';
  process.stdout.write(`Agents Universe: the ${BUNDLE} Bundle of this checkout is installed. ${lead}\n`);
}

function options(argv) {
  const [command, ...rest] = argv, wanted = { setup: ['--home'], session: ['--home', '--checkout'] }[command];
  if (!wanted || rest.length !== wanted.length * 2) return null;
  const found = { command };
  for (let i = 0; i < rest.length; i += 2) {
    if (!wanted.includes(rest[i]) || !path.isAbsolute(rest[i + 1]) || !fs.existsSync(rest[i + 1])) return null;
    found[rest[i].slice(2)] = path.resolve(rest[i + 1]);
  }
  return wanted.every(name => found[name.slice(2)]) ? found : null;
}

const chosen = options(process.argv.slice(2));
if (!chosen) {
  process.stderr.write('usage: cloud-factory.mjs setup --home <absolute folder> | session --home <absolute folder> --checkout <absolute folder>\n');
  process.exitCode = 2;
} else {
  try {
    (chosen.command === 'setup' ? setup : session)(chosen);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
