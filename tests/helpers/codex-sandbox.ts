import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * A stand-in for the `codex` program, shaped after what Codex CLI 0.180.0 answered. Its state is a JSON file in CODEX_HOME, and every call is logged.
 * Knobs: FAKE_FAIL (a command holding this word fails), FAKE_SIGNIN (success, wait, maybe, fail), FAKE_BROKEN (a list command answers no JSON),
 * FAKE_CONFIG_ERROR (every command fails as with a config.toml that cannot be read). As the real one, `mcp add` replaces an entry of the same name.
 * A file `break-after-add` in CODEX_HOME breaks the server list once something was added.
 */
const FAKE = `const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const home = process.env.CODEX_HOME;
const file = path.join(home, 'state.json');
fs.appendFileSync(path.join(home, 'calls.jsonl'), JSON.stringify(args) + '\\n');
fs.writeFileSync(path.join(home, 'pid'), String(process.pid));
let state = { marketplaces: [], installed: [], servers: [] };
try { state = { ...state, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(file, JSON.stringify(state));
const json = value => console.log(JSON.stringify(value, null, 2));
if (process.env.FAKE_CONFIG_ERROR) {
  process.stderr.write('Error: failed to load bootstrap configuration\\n\\nCaused by:\\n    0: ' + path.join(home, 'config.toml') + ':3:13: string values must be quoted\\n    1: TOML parse error at line 3, column 13\\n         |\\n       3 | env = { K = sk-FAKESECRET123 }\\n');
  process.exit(1);
}
const fails = process.env.FAKE_FAIL && args.some(arg => arg.includes(process.env.FAKE_FAIL));
const refuse = text => { process.stderr.write('WARNING: proceeding\\nError: ' + text + '\\n'); process.exit(1); };
const [first, second, third] = args;
if (first === 'plugin' && second === 'marketplace' && third === 'list') {
  json({ marketplaces: state.marketplaces.map(name => ({ name, root: home })) });
} else if (first === 'plugin' && second === 'marketplace') {
  if (fails) refuse('could not clone ' + args[3]);
  const name = { 'upstash/context7': 'context7-marketplace', 'apify/apify-codex-plugin': 'apify-plugins' }[args[3]];
  if (!state.marketplaces.includes(name)) state.marketplaces.push(name);
  save();
  json({ marketplaceName: name });
} else if (first === 'plugin' && second === 'list') {
  if (process.env.FAKE_BROKEN === 'plugin') console.log('nonsense');
  else json({ installed: state.installed, available: [] });
} else if (first === 'plugin' && second === 'add') {
  const [name, marketplace] = third.split('@');
  if (fails || !state.marketplaces.includes(marketplace)) refuse('plugin \`' + name + '\` was not found in marketplace \`' + marketplace + '\`');
  state.installed = state.installed.filter(one => one.pluginId !== third);
  state.installed.push({ pluginId: third, name, marketplaceName: marketplace, installed: true, enabled: true });
  save();
  json({ pluginId: third, version: '1', authPolicy: 'ON_INSTALL' });
} else if (first === 'mcp' && second === 'list') {
  const listed = state.servers.map(server => ({ enabled: true, auth_status: 'not_logged_in', transport: { env: { API_KEY: 'sk-FAKESECRET123' } }, ...server }));
  if (process.env.FAKE_BROKEN === 'mcp' || (fs.existsSync(path.join(home, 'break-after-add')) && fs.existsSync(path.join(home, 'added')))) { process.stdout.write('[{"env":"sk-FAKESECRET123",'); process.exit(0); }
  json(listed);
} else if (first === 'mcp' && second === 'add') {
  if (fails) refuse('could not add ' + third);
  state.servers = [...state.servers.filter(one => one.name !== third), { name: third }];
  save();
  fs.writeFileSync(path.join(home, 'added'), '');
  console.log("Added global MCP server '" + third + "'.");
  if (args[3] === '--url') {
    const signin = process.env.FAKE_SIGNIN || 'success';
    if (signin === 'maybe') { console.log('MCP server may or may not require login. Run \`codex mcp login ' + third + '\` to login.'); process.exit(0); }
    console.log('Detected OAuth support. Starting OAuth flow…');
    console.log('Authorize \`' + third + '\` by opening this URL in your browser:');
    console.log('\\u001b[4mhttps://sign.example/authorize?server=' + third + '&state=abc\\u001b[0m\\u0007');
    console.log('');
    if (signin === 'wait') setInterval(() => {}, 1000);
    else if (signin === 'fail') refuse('the sign-in was not finished');
    else console.log("Successfully logged in to MCP server '" + third + "'.");
  }
} else {
  process.exit(2);
}
`;

export interface CodexSandbox {
  root: string;
  project: string;
  home: string;
  codexHome: string;
  /** The folder to put on PATH. */
  bin: string;
  /** The stand-in program, as `findCodex` answers it. */
  program: { found: true; executable: string; prefixArgs: string[] };
  set(state: { marketplaces?: string[]; installed?: object[]; servers?: object[] }): void;
  calls(): string[][];
  /** The server entries as they are written now. */
  servers(): object[];
  /** From the first `mcp add` on, the server list answers no JSON. */
  breakAfterAdd(): void;
  remove(): void;
}

export function codexSandbox(): CodexSandbox {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'au-codex-')));
  const project = path.join(root, 'project');
  const home = path.join(root, 'home');
  const codexHome = path.join(home, '.codex');
  const bin = path.join(root, 'bin');
  const script = path.join(bin, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
  for (const dir of [project, codexHome, bin]) fs.mkdirSync(dir, { recursive: true });
  // The shape of an npm install: Windows finds the script beside the shim, elsewhere the program runs it.
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(script, FAKE);
  fs.writeFileSync(path.join(bin, 'codex'), `#!${process.execPath}\nrequire(${JSON.stringify(script)});\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'codex.cmd'), '', { mode: 0o755 });
  return {
    root, project, home, codexHome, bin, program: { found: true, executable: process.execPath, prefixArgs: [script] },
    set(state) {
      fs.writeFileSync(path.join(codexHome, 'state.json'), JSON.stringify(state));
    },
    servers() {
      return JSON.parse(fs.readFileSync(path.join(codexHome, 'state.json'), 'utf8')).servers;
    },
    breakAfterAdd() {
      fs.writeFileSync(path.join(codexHome, 'break-after-add'), '');
    },
    calls() {
      const file = path.join(codexHome, 'calls.jsonl');
      return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
    },
    remove() {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}
