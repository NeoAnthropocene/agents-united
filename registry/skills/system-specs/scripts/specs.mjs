#!/usr/bin/env node
/**
 * system-specs: collect the machine facts an agent plans against (OS, CPU, memory, GPU, free disk, shells, developer tools)
 * into a small Markdown sheet and a JSON twin. Node 20+, built-ins only.
 *
 *   node specs.mjs collect [--out <path.md>] [--refresh] [--addendum <file.json>] [--comfyui <folder>] [--json]
 *   node specs.mjs check [--out <path.md>]
 *   node specs.mjs help
 *
 * `collect` collects once: it writes `.agents-universe/system-specs.md` and `.json` beside it (relative to the working folder;
 * `--out` names the Markdown file, which must end in .md and stay inside the working folder; the JSON goes next to it). A valid
 * sheet of this machine is reused when its environment fingerprint is identical or differs only in PATH, whatever its age (the
 * Markdown is rewritten from the validated JSON); any other difference collects again. `--refresh` always collects again. `--json` prints the JSON to stdout and writes nothing.
 * `check` is a read-only, tool-free test of whether the environment changed since the sheet was collected: it re-resolves each
 * probed tool on PATH and compares a fingerprint (hashes only) stored in the JSON. It runs no tool and writes nothing.
 *
 * Exit codes: collect 0 written, reused or printed, 1 the sheet could not be written; check 0 unchanged, 3 changed (names of the
 * tools that differ), 1 no usable sheet; both 2 for a usage error or a refused --out or --addendum.
 * A tool that is missing, slow or broken never fails the run: it is "absent" (not found) or "not determined" (found, but it
 * timed out or failed).
 *
 * Privacy: the sheet is built from an allowlist (see references/sheet-format.md). It never holds the user name, the machine
 * name, the home folder or any absolute path, an environment value, a git remote, or any account or credential state.
 *
 * Every command and every os/fs read of the collector goes through one `deps` object, so tests run it with a fake runner.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

export const SCHEMA_VERSION = 5;
export const DEFAULT_OUT = path.join('.agents-universe', 'system-specs.md');
export const SHEET_HEADER = '# System specs';
const DEFAULT_TIMEOUT_MS = 5000;
const SLOW_TIMEOUT_MS = 12000;
const DEFAULT_BUDGET_MS = 45000;
const OUTPUT_CAP = 65536;
const GiB = 1024 ** 3;

/**
 * The fixed table of tools (`cmd` may be a list of candidates or a function of deps). Adding a tool also changes the fingerprint.
 * No entry asks for an account, a login, a remote or a configuration value: only a version.
 * `parse` is a regular expression with the version in group 1 where the first line is not enough; `needVersion` makes a run that
 * prints no version count as absent (the Windows Store python stub); `macStub` marks a tool whose /usr/bin file on macOS is a stub
 * that opens an install dialog when no developer tools are installed.
 */
const PROBES_V3 = [
  { name: 'node', cmd: 'node', args: ['--version'] },
  { name: 'npm', cmd: 'npm', args: ['--version'] },
  { name: 'pnpm', cmd: 'pnpm', args: ['--version'] },
  { name: 'yarn', cmd: 'yarn', args: ['--version'] },
  { name: 'bun', cmd: 'bun', args: ['--version'] },
  { name: 'deno', cmd: 'deno', args: ['--version'] },
  { name: 'python', cmd: ['python', 'python3'], args: ['--version'], needVersion: true, macStub: true },
  { name: 'pip', cmd: ['pip', 'pip3'], args: ['--version'], needVersion: true, macStub: true },
  { name: 'uv', cmd: 'uv', args: ['--version'] },
  { name: 'git', cmd: 'git', args: ['--version'], macStub: true },
  { name: 'gh', cmd: 'gh', args: ['--version'] },
  { name: 'docker', cmd: 'docker', args: ['--version'] },
  { name: 'docker compose', cmd: 'docker', args: ['compose', 'version'] },
  { name: 'podman', cmd: 'podman', args: ['--version'] },
  { name: 'kubectl', cmd: 'kubectl', args: ['version', '--client'] },
  { name: 'helm', cmd: 'helm', args: ['version', '--short'] },
  { name: 'terraform', cmd: 'terraform', args: ['version'] },
  { name: 'az', cmd: 'az', args: ['version'], timeoutMs: SLOW_TIMEOUT_MS, parse: /"azure-cli"\s*:\s*"(\d+(?:\.\d+){1,3})"/ },
  { name: 'aws', cmd: 'aws', args: ['--version'], timeoutMs: SLOW_TIMEOUT_MS },
  { name: 'gcloud', cmd: 'gcloud', args: ['--version'], timeoutMs: SLOW_TIMEOUT_MS },
  { name: 'vercel', cmd: 'vercel', args: ['--version'] },
  { name: 'supabase', cmd: 'supabase', args: ['--version'] },
  { name: 'java', cmd: 'java', args: ['-version'], macStub: true, parse: /\bversion\s+"(\d+(?:\.\d+){0,3})/ },
  { name: 'dotnet', cmd: 'dotnet', args: ['--version'] },
  { name: 'go', cmd: 'go', args: ['version'] },
  { name: 'rustc', cmd: 'rustc', args: ['--version'] },
  { name: 'cargo', cmd: 'cargo', args: ['--version'] },
  { name: 'ruby', cmd: 'ruby', args: ['--version'] },
  { name: 'php', cmd: 'php', args: ['--version'] },
  { name: 'ffmpeg', cmd: 'ffmpeg', args: ['-version'] },
  { name: 'claude', cmd: 'claude', args: ['--version'] },
  { name: 'codex', cmd: 'codex', args: ['--version'] },
  { name: 'agy', cmd: 'agy', args: ['--version'] },
];

const PROBES_ADDED_V4 = [
  { name: 'fluidsynth', cmd: 'fluidsynth', args: ['--version'] },
  { name: 'chromium', cmd: chromiumCandidates, args: ['--version'], fileOnly: 'win32' },
  { name: 'cmake', cmd: 'cmake', args: ['--version'] },
  { name: 'c compiler', cmd: ['cc', 'gcc', 'clang'], args: ['--version'], macStub: true },
];

export const PROBES = [...PROBES_V3, ...PROBES_ADDED_V4];

/** The shells; `only` limits an entry to one platform (Windows PowerShell and cmd exist on Windows only). */
export const SHELLS = [
  { name: 'pwsh', cmd: 'pwsh', args: ['--version'] },
  { name: 'powershell', cmd: 'powershell', args: ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.ToString()'], only: 'win32', timeoutMs: 8000 },
  { name: 'bash', cmd: 'bash', args: ['--version'] },
  { name: 'zsh', cmd: 'zsh', args: ['--version'] },
  { name: 'cmd', cmd: 'cmd', args: ['/d', '/c', 'ver'], only: 'win32' },
];

const SHELL_NAMES = new Set([...SHELLS.map(s => s.name), 'bash (WSL launcher)', 'bash (Git Bash/MSYS)']);
const STATUSES = new Set(['present', 'absent', 'not determined']);
const FAMILIES = new Set(['windows', 'linux', 'macos', 'other']);
const ENVIRONMENTS = new Set(['windows', 'wsl', 'linux', 'macos', 'other']);
const WSL_STATES = new Set(['present', 'absent', 'installed, no distribution', 'not determined', 'not applicable']);
const BACKENDS = ['cuda', 'rocm', 'vulkan', 'metal'];
const BACKEND_STATES = new Set([...STATUSES, 'not applicable']);
const GPU_KINDS = new Set(['dedicated', 'integrated', 'not determined']);
// "named folder": a folder the user named (collect --comfyui, or COMFYUI_PATH the user set). The path itself is never stored.
const COMFY_SOURCES = new Set(['folder', 'named folder', 'desktop app', 'comfy-cli']);
const COMFY_FOLDER_SOURCES = new Set(['folder', 'named folder']);
const COMFY_PREFIX = 'ComfyUI';
const COMFY_PATH_IGNORED = 'COMFYUI_PATH holds no ComfyUI folder, so it was ignored';
const UNKNOWN_GPU = { name: 'not determined', vramGiB: null, kind: 'not determined', driver: null };
const UNKNOWN_COMFY = { status: 'not determined', via: null, version: null };
const TOOL_NAMES = PROBES.map(probe => probe.name);
// Older schemas, kept so their sheets stay readable: both also listed `cline`, between `codex` and `agy`.
const TOOL_NAMES_V3 = PROBES_V3.map(probe => probe.name).toSpliced(-1, 0, 'cline');
const TOOL_NAMES_V4 = [...TOOL_NAMES_V3, ...PROBES_ADDED_V4.map(probe => probe.name)];

export const CPU_FLAGS = [
  'sse4_2', 'avx', 'avx2', 'fma', 'f16c', 'avx512f', 'avx512_bf16', 'avx512_vnni', 'avx_vnni',
  'amx_tile', 'neon', 'dotprod', 'i8mm', 'bf16', 'sve',
];

const ARM_SYSCTL_FLAGS = {
  'hw.optional.AdvSIMD': 'neon',
  'hw.optional.arm.FEAT_DotProd': 'dotprod',
  'hw.optional.arm.FEAT_I8MM': 'i8mm',
  'hw.optional.arm.FEAT_BF16': 'bf16',
};
const X64_SYSCTL_FLAGS = {
  'SSE4.2': 'sse4_2', 'AVX1.0': 'avx', AVX2: 'avx2', FMA: 'fma', F16C: 'f16c', AVX512F: 'avx512f', AVX512VNNI: 'avx512_vnni',
};
const DOTNET_FLAGS = { Sse42: 'sse4_2', Avx: 'avx', Avx2: 'avx2', Fma: 'fma', Avx512F: 'avx512f', AvxVnni: 'avx_vnni', AdvSimd: 'neon', Dp: 'dotprod' };
const CPU_FLAGS_PS = `foreach ($name in 'Sse42','Avx','Avx2','Fma','Avx512F','AvxVnni','AdvSimd','Dp') {
  try {
    $family = if ($name -in 'AdvSimd','Dp') { 'Arm' } else { 'X86' }
    $type = "System.Runtime.Intrinsics.$family.$name" -as [type]
    if ($type -and $type::IsSupported) { $name }
  } catch {}
}`;
const PS_ARGS = ['-NoProfile', '-NonInteractive', '-Command'];

// ------------------------------------------------------------------------------------------------ small helpers

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function safely(fn, fallback) {
  try { return fn(); } catch { return fallback; }
}

/**
 * The version in a tool's output: with no `pattern`, the first dotted number (at most four parts) of the first non-empty line,
 * else a bare integer after the word "version" ("openjdk version "21""), else null. Only digits are kept, never the rest of the line;
 * a build id such as ffmpeg's `N-12345-g...` is not a version.
 */
export function parseVersion(text, pattern) {
  const all = String(text ?? '');
  if (pattern) return pattern.exec(all)?.[1] ?? null;
  const line = all.split(/\r?\n/).map(l => l.trim()).find(Boolean) ?? '';
  const dotted = /(?<![\d.])(?:v|go)?(\d+(?:\.\d+){1,3})(?!\d)/.exec(line);
  if (dotted) return dotted[1];
  return /\bversion\s+"?(\d+)"?(?![\w.-])/i.exec(line)?.[1] ?? null;
}

/** Free text as the sheet keeps it: one line, a small safe character set, at most 100 characters. */
export function cleanText(text) {
  return String(text ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/[^\p{L}\p{N} .()@+,/:_#'&%[\]~<>\u00ae\u2122-]/gu, '')
    .replace(/\s+/g, ' ').trim().slice(0, 100).trim();
}

/** The private values to scrub, from the same `deps` the collector reads. Environment values are matched, never emitted. */
export function scrubContext(deps) {
  const env = deps.env ?? {};
  const home = safely(() => deps.homedir(), '');
  const host = safely(() => deps.hostname(), '');
  const user = safely(() => deps.username(), '');
  const homeBase = home ? home.replace(/[\\/]+$/, '').split(/[\\/]/).pop() : '';
  const tokens = [
    [homeBase, '<user>'],
    [String(host).split('.')[0], '<host>'],
    [env.USERNAME, '<user>'], [env.USER, '<user>'], [env.LOGNAME, '<user>'],
    [env.COMPUTERNAME, '<host>'], [env.USERDOMAIN, '<host>'],
  ].filter(([v]) => typeof v === 'string' && v !== '').map(([value, mark]) => ({ value, mark }));
  return { home, user, host, tokens };
}

/** OS and vendor words that legitimately occur in the free text; an account named like one of them is not removed from plain words. */
const PLAIN_WORD_STOPLIST = new Set(['ubuntu', 'debian', 'fedora', 'centos', 'rocky', 'alma', 'alpine', 'arch', 'kali', 'windows', 'server', 'linux', 'intel', 'nvidia', 'apple', 'microsoft', 'admin', 'user', 'root', 'runner']);


/**
 * Remove private values from a free-text string: the home folder (any separator, any case) becomes `~`, UNC and drive paths and
 * other absolute paths `<path>`. An account-derived token (user name, machine name and the environment values) is replaced when the
 * whole string equals it, when it touches a path separator or an `@` (`user@host`, `/user/`), and, when it has five or more
 * characters, as a whole word anywhere in plain text, except OS and vendor words (the stoplist): a user named ubuntu leaves
 * "Ubuntu 24.04" intact, and a short or stoplisted name inside plain text is not removed. A token shorter than three characters is
 * replaced only as a whole string.
 */
export function scrub(text, ctx = {}) {
  let s = String(text ?? '');
  const home = ctx.home ?? '';
  if (home.length >= 2) {
    const forms = new Set([home, home.replace(/\\/g, '/'), home.replace(/\//g, '\\')]);
    for (const form of forms) s = s.replace(new RegExp(escapeRe(form), 'gi'), '~');
  }
  s = s.replace(/\\\\[^\s\\/]+(?:\\[^\s\\/]*)*/g, '<path>');
  s = s.replace(/\b[A-Za-z]:[\\/][^"'\r\n]*/g, '<path>');
  s = s.replace(/(?<![\w.:~<-])\/(?:[\w.@+-]+\/)+[\w.@+-]*/g, '<path>');
  const tokens = [
    ...(ctx.tokens ?? []),
    ...(ctx.user ? [{ value: ctx.user, mark: '<user>' }] : []),
    ...(ctx.host ? [{ value: ctx.host, mark: '<host>' }] : []),
  ].sort((a, b) => b.value.length - a.value.length);
  for (const { value, mark } of tokens) {
    if (s.trim().toLowerCase() === value.toLowerCase()) return mark;
    if (value.length < 3) continue;
    const body = escapeRe(value);
    // Next to a path separator or an @, any token of three or more characters goes.
    s = s.replace(new RegExp(`(?<=[\\\\/@~])${body}|${body}(?=[\\\\/@])`, 'gi'), mark);
    // Inside plain words only a token of five or more characters goes, as a whole word, unless it is an ordinary OS or vendor word.
    if (value.length >= 5 && !PLAIN_WORD_STOPLIST.has(value.toLowerCase())) {
      s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`, 'giu'), mark);
    }
  }

  return s;
}

/** Run `fn` over `items` with at most `cap` in flight; results keep the order of `items`. */
async function pool(items, cap, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(cap, items.length)) }, worker));
  return results;
}

const positiveInt = n => (Number.isFinite(n) && Math.round(n) > 0 ? Math.round(n) : null);

/** Case-insensitive lookup for Windows environment keys. */
function envValue(env, name) {
  const key = Object.keys(env ?? {}).find(k => k.toLowerCase() === name);
  return key ? env[key] : undefined;
}

/** Read an optional file, distinguishing a missing file from other read failures. */
function optionalFile(deps, file) {
  try { return deps.readFile(file); } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

// ------------------------------------------------------------------------------------------------ the collector

/** A command that never throws: the runner's result, or `error` when the runner itself broke. */
async function safeRun(deps, cmd, args, timeoutMs) {
  try {
    const r = await deps.run(cmd, args, { timeoutMs });
    return r && typeof r === 'object' ? r : { status: 'error', code: null, out: '' };
  } catch {
    return { status: 'error', code: null, out: '' };
  }
}

/** Start a probe only while the collection budget has time left. */
async function gatedRun(deps, gate, cmd, args, wanted = DEFAULT_TIMEOUT_MS) {
  const timeoutMs = gate.timeoutFor(wanted);
  return timeoutMs ? safeRun(deps, cmd, args, timeoutMs) : { status: 'timeout', code: null, out: '' };
}

/** Reading just stdout avoids confusing tool diagnostics with machine facts. */
const probeOutput = result => result.stdout ?? result.out;
const answered = result => result.status === 'ok' && result.code === 0;

/** absent = not found on PATH; not determined = found but timed out or failed. A `needVersion` tool that prints no version is a stub: absent. */
function interpret(result, entry) {
  if (result.status === 'missing') return { status: 'absent', version: null };
  if (result.status !== 'ok') return { status: 'not determined', version: null };
  const parsed = parseVersion(result.out, entry.parse);
  const version = validVersion(parsed) ? parsed : null; // the sheet's own bound, so a collected sheet always validates
  if (result.code === 0) return entry.needVersion && !version ? { status: 'absent', version: null } : { status: 'present', version };
  return entry.needVersion ? { status: 'absent', version: null } : { status: 'not determined', version: null };
}

const resolveCmd = (deps, cmd) => (typeof deps.resolve === 'function' ? safely(() => deps.resolve(cmd), null) : null);

/** Browser candidates in probe and fingerprint order. Windows candidates are files, never commands. */
function chromiumCandidates(deps) {
  if (deps.platform === 'win32') {
    return [
      ['programfiles', 'Google', 'Chrome', 'chrome.exe'],
      ['programfiles(x86)', 'Google', 'Chrome', 'chrome.exe'],
      ['localappdata', 'Google', 'Chrome', 'chrome.exe'],
      ['programfiles(x86)', 'Microsoft', 'Edge', 'msedge.exe'],
      ['programfiles', 'Microsoft', 'Edge', 'msedge.exe'],
    ].flatMap(([key, vendor, product, executable]) => {
      const root = envValue(deps.env, key);
      return root && path.win32.isAbsolute(root) ? [path.win32.join(root, vendor, product, 'Application', executable)] : [];
    });
  }
  const cmds = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'];
  if (deps.platform === 'darwin') cmds.push('/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  return cmds;
}

/** Resolve the candidate list for this machine. */
function probeCandidates(deps, entry) {
  return typeof entry.cmd === 'function' ? entry.cmd(deps) : [].concat(entry.cmd);
}

/** Find the first candidate file. Windows browser candidates are already absolute. */
function firstProbeFile(deps, entry) {
  for (const cmd of probeCandidates(deps, entry)) {
    if (entry.fileOnly === deps.platform) {
      if (deps.isFile?.(cmd)) return cmd;
    } else {
      const file = resolveCmd(deps, cmd);
      if (file) return file;
    }
  }
  return null;
}

/** Compare the four numeric components of version-named browser folders. */
function compareBrowserVersions(a, b) {
  const left = a.split('.').map(BigInt);
  const right = b.split('.').map(BigInt);
  const index = left.findIndex((part, i) => part !== right[i]);
  return index === -1 ? 0 : left[index] > right[index] ? 1 : -1;
}

/** Detect the Windows browser version from its sibling directories without starting it. */
function probeBrowserFiles(deps, entry) {
  const file = firstProbeFile(deps, entry);
  if (!file) return { status: 'absent', version: null };
  const dir = path.win32.dirname(file);
  const siblings = safely(() => deps.readDir(dir), []);
  const versions = safely(() => siblings.filter(name => /^\d+(?:\.\d+){3}$/.test(name) && validVersion(name) && Boolean(deps.isDir?.(path.win32.join(dir, name)))), []);
  return { status: 'present', version: versions.sort(compareBrowserVersions).at(-1) ?? null };
}

/**
 * On macOS: 'stub' when the tool is a /usr/bin stub that would open an install dialog (it is never run), 'unknown' when the question
 * itself timed out or could not run (the tool is then "not determined"), else false.
 */
async function macStubState(deps, gate, entry, cmd) {
  if (deps.platform !== 'darwin' || !entry.macStub) return false;
  const file = resolveCmd(deps, cmd);
  if (!file || !file.replace(/\\/g, '/').startsWith('/usr/bin/')) return false;
  const stubState = r => (r.status === 'ok' ? (r.code === 0 ? false : 'stub') : 'unknown');
  if (entry.name === 'java') return stubState(await gatedRun(deps, gate, '/usr/libexec/java_home', [], 3000));
  gate.devTools ??= gatedRun(deps, gate, 'xcode-select', ['-p'], 3000).then(stubState);
  return gate.devTools;
}

/** Try each candidate until one is found, skipping macOS install stubs. */
async function probeOne(deps, entry, gate) {
  if (entry.fileOnly === deps.platform) return probeBrowserFiles(deps, entry);
  for (const cmd of probeCandidates(deps, entry)) {
    const stub = await macStubState(deps, gate, entry, cmd);
    if (stub === 'unknown') return { status: 'not determined', version: null };
    if (stub) continue;
    const res = interpret(await gatedRun(deps, gate, cmd, entry.args, entry.timeoutMs), entry);
    if (res.status !== 'absent') return res;
  }
  return { status: 'absent', version: null };
}

async function probeShell(deps, entry, gate) {
  let name = entry.name;
  if (entry.name === 'bash' && deps.platform === 'win32') {
    const file = (resolveCmd(deps, 'bash') ?? '').replace(/\\/g, '/');
    if (/\/windows\/system32\/bash(\.exe)?$/i.test(file)) {
      // The launcher is never run; it is only as present as the WSL distribution behind it.
      const state = await wslState(deps, gate);
      return { name: 'bash (WSL launcher)', status: state === 'present' ? 'present' : state === 'absent' ? 'absent' : 'not determined', version: null };
    }
    if (/\/(git|msys\d*|mingw\d*)\//i.test(file)) name = 'bash (Git Bash/MSYS)';
  }
  return { name, ...(await probeOne(deps, entry, gate)) };
}

/** Read the first Linux flags or Features line and normalize the arm aliases. */
function linuxCpuFlags(deps) {
  const text = safely(() => deps.readFile('/proc/cpuinfo'), '');
  const match = /^(flags|Features)[^\S\r\n]*:[^\S\r\n]*([^\r\n]*)/m.exec(text);
  if (!match) return null;
  const names = match[2].trim().split(/\s+/);
  return match[1] === 'Features' ? names.map(name => ({ asimd: 'neon', asimddp: 'dotprod' })[name] ?? name) : names;
}

/** Read allowlisted CPU features from the platform's read-only source. */
async function readCpuFlags(deps, gate) {
  let flags = null;
  if (deps.platform === 'linux') flags = linuxCpuFlags(deps);
  if (deps.platform === 'win32') {
    const r = await gatedRun(deps, gate, 'pwsh', [...PS_ARGS, CPU_FLAGS_PS]);
    if (answered(r)) flags = lines(probeOutput(r)).map(name => DOTNET_FLAGS[name]);
  }
  if (deps.platform === 'darwin' && deps.arch === 'x64') {
    const r = await gatedRun(deps, gate, '/usr/sbin/sysctl', ['-n', 'machdep.cpu.features', 'machdep.cpu.leaf7_features']);
    if (answered(r)) flags = String(probeOutput(r)).trim().split(/\s+/).map(name => X64_SYSCTL_FLAGS[name]);
  }
  if (deps.platform === 'darwin' && deps.arch === 'arm64') {
    const r = await gatedRun(deps, gate, '/usr/sbin/sysctl', Object.keys(ARM_SYSCTL_FLAGS));
    // Older macOS releases can return data for some options and report the others as unknown.
    const options = lines(probeOutput(r)).map(line => /^(\S+):\s*([01])$/.exec(line)).filter(m => m && Object.hasOwn(ARM_SYSCTL_FLAGS, m[1]));
    if (answered(r) || (r.status === 'ok' && options.length)) flags = options.filter(m => m[2] === '1').map(m => ARM_SYSCTL_FLAGS[m[1]]);
  }
  return flags === null ? null : CPU_FLAGS.filter(name => flags.includes(name));
}

/** Apple silicon shares memory with the GPU. Other supported families report false. */
function unifiedMemoryOf(family, arch) {
  return family === 'other' ? null : family === 'macos' && arch === 'arm64';
}

/** Classify familiar GPU model names without inferring a kind for unfamiliar hardware. */
function gpuKind(name) {
  if (/\b(?:NVIDIA|GeForce|Quadro|RTX|Tesla|Radeon(?:\(TM\))? (?:RX|Pro)|FirePro|Instinct|Intel(?:\(R\)| Corporation)? Arc)\b/i.test(name)) return 'dedicated';
  if (/\b(?:Intel(?:\(R\)| Corporation)? (?:UHD|Iris|HD Graphics)|Radeon(?:\(TM\))? Graphics|Vega \d+ Graphics|Adreno|Mali|Apple M\d+)\b/i.test(name)) return 'integrated';
  return 'not determined';
}

/** Parse NVIDIA CSV with an optional driver column, keeping only standard output. */
function parseNvidia(out) {
  const gpus = [];
  const rowWithDriver = /^(.+),\s*(\d+|\[(?:N\/A|Not Supported)\])\s*,\s*([^,]*)$/i;
  const row = /^(.+),\s*(\d+|\[(?:N\/A|Not Supported)\])$/i;
  for (const line of lines(out)) {
    const m = rowWithDriver.exec(line) ?? row.exec(line);
    if (m) gpus.push({ name: m[1].trim(), vramGiB: positiveInt(Number(m[2]) / 1024), driver: m[3]?.trim() });
  }
  return gpus;
}

/** Read names from the Linux PCI display-class entries. */
function parseLspci(out) {
  return String(out).split(/\r?\n/)
    .map(l => /(?:VGA compatible controller|3D controller|Display controller):\s*(.+)$/.exec(l))
    .filter(Boolean).map(m => ({ name: m[1].replace(/\s*\(rev [^)]*\)\s*$/, '').trim(), vramGiB: null }));
}

/** Read chipset and dedicated VRAM from the macOS graphics report. */
function parseProfiler(out) {
  const gpus = [];
  for (const line of String(out).split(/\r?\n/)) {
    const chip = /Chipset Model:\s*(.+)$/.exec(line);
    if (chip) gpus.push({ name: chip[1].trim(), vramGiB: null });
    const vram = /VRAM[^:]*:\s*(\d+)\s*(GB|MB)/i.exec(line);
    if (vram && gpus.length) gpus[gpus.length - 1].vramGiB = positiveInt(vram[2].toUpperCase() === 'GB' ? Number(vram[1]) : Number(vram[1]) / 1024);
  }
  return gpus;
}

const lines = out => String(out).split(/\r?\n/).map(l => l.trim()).filter(Boolean);

/** Read the display devices along with CUDA and Metal evidence from the same calls. */
async function readGpus(deps, gate) {
  let cuda = 'not applicable';
  let metal = 'not applicable';
  if (deps.platform === 'darwin') {
    const r = await gatedRun(deps, gate, 'system_profiler', ['SPDisplaysDataType'], 8000);
    const out = answered(r) ? probeOutput(r) : '';
    const profilerReportsMetal = deps.arch === 'x64' && /^[ \t]*Metal (?:Support|Family):/m.test(out);
    metal = deps.arch === 'arm64' || profilerReportsMetal ? 'present' : 'not determined';
    return { gpus: parseProfiler(out).slice(0, 4), cuda, metal };
  }

  const nvidia = await gatedRun(deps, gate, 'nvidia-smi', ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'], 8000);
  let gpus = answered(nvidia) ? parseNvidia(probeOutput(nvidia)) : [];
  cuda = gpus.length ? 'present' : nvidia.status === 'missing' ? 'absent' : 'not determined';
  if (gpus.length) return { gpus: gpus.slice(0, 4), cuda, metal };

  if (deps.platform === 'win32') {
    const script = "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name + '|' + $_.DriverVersion }";
    const r = await gatedRun(deps, gate, 'powershell', [...PS_ARGS, script], 8000);
    if (answered(r)) {
      gpus = lines(probeOutput(r)).map(line => line.split('|', 2).map(value => value.trim()))
        .filter(([name]) => name).map(([name, driver]) => ({ name, driver, vramGiB: null }));
    }
  } else {
    const r = await gatedRun(deps, gate, 'lspci', [], 8000);
    if (answered(r)) gpus = parseLspci(probeOutput(r));
  }
  return { gpus: gpus.slice(0, 4), cuda, metal };
}

/** Check for a working Linux ROCm agent. */
async function readRocm(deps, gate) {
  if (deps.platform !== 'linux') return 'not applicable';
  const r = await gatedRun(deps, gate, 'rocminfo', []);
  if (r.status === 'missing') return 'absent';
  return answered(r) && /gfx/i.test(probeOutput(r)) ? 'present' : 'not determined';
}

/** Check Vulkan support and distinguish an unverified loader from a missing installation. */
async function readVulkan(deps, gate) {
  if (deps.platform === 'darwin') return 'not applicable';
  const r = await gatedRun(deps, gate, 'vulkaninfo', ['--summary']);
  if (answered(r)) return 'present';
  if (r.status !== 'missing') return 'not determined';
  let loaders = [];
  if (deps.platform === 'win32') loaders = [systemToolPath(deps.env, 'vulkan-1.dll')];
  if (deps.platform === 'linux') {
    loaders = ['/usr/lib/x86_64-linux-gnu', '/usr/lib/aarch64-linux-gnu', '/usr/lib64', '/usr/lib'].map(dir => `${dir}/libvulkan.so.1`);
  }
  return loaders.some(file => deps.isFile?.(file)) ? 'not determined' : 'absent';
}

/** The platform's ComfyUI Desktop config path, kept out of the returned facts. */
function comfyDesktopConfig(deps, home) {
  if (deps.platform === 'win32') {
    const roaming = envValue(deps.env, 'appdata');
    return roaming ? path.win32.join(roaming, 'ComfyUI', 'config.json') : null;
  }
  if (!home) return null;
  if (deps.platform === 'darwin') return path.posix.join(home, 'Library', 'Application Support', 'ComfyUI', 'config.json');
  return deps.platform === 'linux' ? path.posix.join(home, '.config', 'ComfyUI', 'config.json') : null;
}

const pathFlavor = deps => (deps.platform === 'win32' ? path.win32 : path.posix);

/**
 * The version of a ComfyUI folder (main.py and a comfy directory), null when it has none, or undefined when it is not one.
 * `strict` (the exact name, as before) lets a version-file read error through, so the result is "not determined"; otherwise the
 * folder is confirmed by its two entries and an unreadable version file gives a null version.
 */
function comfyFolderVersion(deps, folder, strict = false) {
  const flavor = pathFlavor(deps);
  if (!(deps.isFile?.(flavor.join(folder, 'main.py')) && deps.isDir?.(flavor.join(folder, 'comfy')))) return undefined;
  const read = () => optionalFile(deps, flavor.join(folder, 'comfyui_version.py'));
  const text = strict ? read() : safely(read, null);
  const version = /^\s*__version__\s*=\s*(['"])([\d.]+)\1/m.exec(text ?? '')?.[2] ?? null;
  return validVersion(version) ? version : null;
}

/** A folder the user named, as a sheet reading, or null when it is not ComfyUI. The value is used as given, never trimmed. */
function namedReading(deps, folder) {
  const version = comfyFolderVersion(deps, pathFlavor(deps).resolve(deps.cwd(), folder));
  return version === undefined ? null : { status: 'found', via: 'named folder', version };
}

/** Folder names in `dir`, or none when it cannot be listed (the prefix search is a best effort). */
function folderNames(deps, dir) {
  try {
    const names = deps.readDir?.(dir);
    return Array.isArray(names) ? names.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Detect ComfyUI without starting it: a folder the user named (`named.folder`, then COMFYUI_PATH), a folder named `ComfyUI`
 * in the working folder, home or Documents, then one whose name starts with `ComfyUI` there (or its `ComfyUI` subfolder, the
 * portable layout), the Desktop config, then CLI resolution. A COMFYUI_PATH that holds no ComfyUI adds a note and is ignored.
 * `named.reading` is the reading `collect --comfyui` already checked; it is used as it is, never probed twice.
 */
function readComfyUi(deps, home, named = {}) {
  const flavor = pathFlavor(deps);
  if (named.reading) return { ...named.reading };
  const fromEnv = envValue(deps.env, 'comfyui_path');
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    const hit = namedReading(deps, fromEnv);
    if (hit) return hit;
    named.notes?.push(COMFY_PATH_IGNORED);
  }
  const roots = [...new Set([deps.cwd(), home, home && flavor.join(home, 'Documents')].filter(Boolean))];
  for (const root of roots) {
    const version = comfyFolderVersion(deps, flavor.join(root, COMFY_PREFIX), true);
    if (version !== undefined) return { status: 'found', via: 'folder', version };
  }
  const prefixed = roots.flatMap(root => folderNames(deps, root).filter(name => name.startsWith(COMFY_PREFIX) && name !== COMFY_PREFIX).sort()
    .flatMap(name => [flavor.join(root, name), flavor.join(root, name, COMFY_PREFIX)]));
  for (const folder of prefixed) {
    const version = comfyFolderVersion(deps, folder);
    if (version !== undefined) return { status: 'found', via: 'folder', version };
  }
  const config = comfyDesktopConfig(deps, home);
  const text = config ? optionalFile(deps, config) : null;
  if (text !== null) {
    const basePath = JSON.parse(text)?.basePath;
    if (typeof basePath === 'string' && basePath && deps.isDir?.(basePath)) return { status: 'found', via: 'desktop app', version: null };
  }
  if (deps.resolve?.('comfy')) return { status: 'found', via: 'comfy-cli', version: null };
  return { status: 'not found', via: null, version: null };
}

async function readWsl(deps, gate) {
  if (deps.platform !== 'win32') return 'not applicable';
  const timeoutMs = gate.timeoutFor(5000);
  if (timeoutMs === 0) return 'not determined';
  const r = await safeRun(deps, 'wsl', ['--list', '--quiet'], timeoutMs);
  if (r.status === 'missing') return 'absent';
  if (r.status !== 'ok') return 'not determined';
  if (r.code !== 0) return 'absent';
  return String(r.stdout ?? r.out).replace(/[\0\s]/g, '') ? 'present' : 'installed, no distribution';
}

/** WSL is asked once per collect; the `wsl` fact and the launcher shell share the answer. */
const wslState = (deps, gate) => (gate.wsl ??= readWsl(deps, gate));

async function readOs(deps, gate) {
  const family = { win32: 'windows', darwin: 'macos', linux: 'linux' }[deps.platform] ?? 'other';
  let environment = family;
  let distribution = null;
  let release = String(deps.release);
  let name = family === 'windows' ? (deps.osVersion || 'Windows') : family === 'linux' ? 'Linux' : String(deps.platform);
  if (family === 'linux') {
    const procVersion = safely(() => String(deps.readFile('/proc/version')), '');
    if (deps.env?.WSL_DISTRO_NAME || /microsoft/i.test(deps.release) || /microsoft/i.test(procVersion)) environment = 'wsl';
    const m = /^PRETTY_NAME="?([^"\n]+)"?/m.exec(safely(() => String(deps.readFile('/etc/os-release')), ''));
    distribution = m ? m[1].trim() : null;
    if (distribution) name = distribution;
  }
  if (family === 'macos') {
    const timeoutMs = gate.timeoutFor(3000);
    const r = timeoutMs ? await safeRun(deps, 'sw_vers', ['-productVersion'], timeoutMs) : { status: 'error' };
    const product = r.status === 'ok' && r.code === 0 ? String(r.stdout ?? r.out).trim() : '';
    if (/^\d+(\.\d+){0,2}$/.test(product)) { release = product; name = `macOS ${product}`; } else { release = `Darwin kernel ${deps.release}`; name = 'macOS'; }
  }
  return { family, environment, name, distribution, release, architecture: String(deps.arch) };
}

const shortHash = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 8);
const FINGERPRINT_TAIL = [...SHELLS.map(s => `shell ${s.name}`), 'PATH', 'os release', 'architecture', 'memory'];

/** The parts of the fingerprint, in the order that is hashed: each probed tool, each shell, the PATH, OS release, architecture, memory. */
export const FINGERPRINT_KEYS = [...TOOL_NAMES, ...FINGERPRINT_TAIL];
export const FINGERPRINT_KEYS_V3 = [...TOOL_NAMES_V3, ...FINGERPRINT_TAIL];
export const FINGERPRINT_KEYS_V4 = [...TOOL_NAMES_V4, ...FINGERPRINT_TAIL];
/** The tool names and fingerprint keys each readable schema wrote. */
const SCHEMAS = {
  3: { tools: TOOL_NAMES_V3, keys: FINGERPRINT_KEYS_V3 },
  4: { tools: TOOL_NAMES_V4, keys: FINGERPRINT_KEYS_V4 },
  [SCHEMA_VERSION]: { tools: TOOL_NAMES, keys: FINGERPRINT_KEYS },
};

/** Total memory in whole GiB, or the container limit when `constrainedMemory` is above 0 and below the total. */
export function memoryGiBOf(deps) {
  const total = safely(() => deps.totalmem(), 0);
  const limit = typeof deps.constrainedMemory === 'function' ? safely(() => deps.constrainedMemory(), 0) : 0;
  return positiveInt((limit > 0 && limit < total ? limit : total) / GiB);
}

/** Found or not, and the size and modification time of the first candidate file. */
function fileState(deps, entry) {
  const file = firstProbeFile(deps, entry);
  if (!file) return 'absent';
  const st = safely(() => deps.statFile(file), null);
  return st ? `found:${st.size}:${Math.round(st.mtimeMs)}` : 'found:?';
}

/** The ordered absolute PATH entries, hashed. */
function pathPart(deps) {
  const win = deps.platform === 'win32';
  const flavor = win ? path.win32 : path.posix;
  const env = deps.env ?? {};
  const key = Object.keys(env).find(k => k.toLowerCase() === 'path') ?? 'PATH';
  const entries = String(env[key] ?? '').split(win ? ';' : ':').map(e => e.replace(/^"|"$/g, '')).filter(e => e && flavor.isAbsolute(e));
  return shortHash(`PATH|${entries.join('\n')}`);
}

/** Hash the ordered parts using the key list for the sheet's schema. */
export const fingerprintHash = (parts, keys = FINGERPRINT_KEYS) => crypto.createHash('sha256').update(JSON.stringify(keys.map(k => [k, parts[k]]))).digest('hex');

/** The names of the parts that differ between two fingerprints' `parts`. */
export const diffParts = (now, then) => FINGERPRINT_KEYS.filter(k => now[k] !== then[k]);

/**
 * A fingerprint of the environment, with no process started: per probed tool and shell, whether it resolves on PATH and, when it
 * does, the size and modification time of the resolved file; the PATH entries; OS release, architecture and memory. Only hashes are
 * kept (one short hash per part, one SHA-256 over all), never a path, so a changed part can be named and nothing private is stored.
 */
export function computeFingerprint(deps) {
  const parts = {};
  for (const entry of PROBES) parts[entry.name] = shortHash(`${entry.name}|${fileState(deps, entry)}`);
  for (const shell of SHELLS) parts[`shell ${shell.name}`] = shortHash(`shell ${shell.name}|${fileState(deps, shell)}`);
  parts.PATH = pathPart(deps);
  parts['os release'] = shortHash(`os release|${deps.release}`);
  parts.architecture = shortHash(`architecture|${deps.arch}`);
  parts.memory = shortHash(`memory|${memoryGiBOf(deps)}`);
  return { hash: fingerprintHash(parts), parts };
}

/**
 * Collect the sheet. `opts.budgetMs` bounds the whole collect: a probe that would start after the budget is "not determined",
 * and a running probe is given no more than the time left.
 */
export async function collectSpecs(deps, opts = {}) {
  // opts.comfyuiReading: the reading of a folder the user named with --comfyui, already checked; opts.notes collects notes.
  const budgetMs = opts.budgetMs ?? DEFAULT_BUDGET_MS;
  const t0 = deps.monotonic();
  const gate = {
    devTools: null,
    wsl: null,
    timeoutFor(wanted) {
      const left = budgetMs - (deps.monotonic() - t0);
      return Math.max(0, Math.floor(Math.min(wanted, left)));
    },
  };
  const cap = Math.max(1, deps.concurrency ?? 6);

  const tasks = [
    ...PROBES.map(p => ({ kind: 'tool', entry: p })),
    ...SHELLS.filter(s => !s.only || s.only === deps.platform).map(s => ({ kind: 'shell', entry: s })),
    { kind: 'wsl' },
    { kind: 'gpu' },
    { kind: 'os' },
    { kind: 'flags' },
    { kind: 'rocm' },
    { kind: 'vulkan' },
  ];
  const results = await pool(tasks, cap, async task => {
    if (task.kind === 'wsl') return wslState(deps, gate);
    if (task.kind === 'gpu') return readGpus(deps, gate);
    if (task.kind === 'os') return readOs(deps, gate);
    if (task.kind === 'flags') return readCpuFlags(deps, gate);
    if (task.kind === 'rocm') return readRocm(deps, gate);
    if (task.kind === 'vulkan') return readVulkan(deps, gate);
    if (task.kind === 'shell') return probeShell(deps, task.entry, gate);
    return { name: task.entry.name, ...(await probeOne(deps, task.entry, gate)) };
  });
  const of = kind => results.filter((_, i) => tasks[i].kind === kind);
  const one = kind => results[tasks.findIndex(t => t.kind === kind)];

  const ctx = scrubContext(deps);
  const free = text => cleanText(scrub(text, ctx));
  const cpus = safely(() => deps.cpus(), []);
  const parallel = deps.parallelism ? safely(() => deps.parallelism(), 0) : cpus.length;
  const freeBytes = safely(() => deps.freeBytes(deps.cwd()), null);
  const freeMemoryGiB = positiveInt(safely(() => deps.freemem() / GiB, null));
  const osFacts = one('os');
  const { gpus, cuda, metal } = one('gpu');

  return {
    schemaVersion: SCHEMA_VERSION,
    collectedAt: new Date(deps.now()).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    os: {
      family: osFacts.family,
      environment: osFacts.environment,
      name: free(osFacts.name) || 'not determined',
      distribution: osFacts.distribution ? free(osFacts.distribution) || null : null,
      release: free(osFacts.release) || 'not determined',
      architecture: cleanText(osFacts.architecture) || 'not determined',
      wsl: one('wsl'),
    },
    cpu: { model: free(cpus[0]?.model) || 'not determined', logicalCores: positiveInt(parallel), flags: one('flags') },
    memoryGiB: memoryGiBOf(deps),
    freeMemoryGiB,
    unifiedMemory: unifiedMemoryOf(osFacts.family, deps.arch),
    gpus: gpus.length ? gpus.map(g => ({
      name: free(g.name) || 'not determined', vramGiB: g.vramGiB, kind: gpuKind(g.name), driver: validVersion(g.driver) ? g.driver : null,
    })) : [{ ...UNKNOWN_GPU }],
    gpuBackends: { cuda, rocm: one('rocm'), vulkan: one('vulkan'), metal },
    freeDiskGiB: typeof freeBytes === 'number' ? positiveInt(freeBytes / GiB) : null,
    shells: of('shell'),
    tools: of('tool'),
    comfyui: safely(() => readComfyUi(deps, ctx.home, { reading: opts.comfyuiReading, notes: opts.notes }), { ...UNKNOWN_COMFY }),
    addendum: null,
    fingerprint: computeFingerprint(deps),
  };
}

// ------------------------------------------------------------------------------------------------ validation of a cached sheet

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const sameKeys = (v, keys) => isObject(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const isClean = v => typeof v === 'string' && v !== '' && v === cleanText(v);
const nullOrInt = (v, max) => v === null || (Number.isInteger(v) && v >= 1 && v <= max);
const validVersion = v => v === null || (typeof v === 'string' && v.length <= 32 && /^\d+(\.\d+){0,3}$/.test(v));
const validTimestamp = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) && Number.isFinite(Date.parse(v));
const validBy = v => isClean(v) && v.length <= 60;
const validFreeMemory = v => nullOrInt(v, 1 << 20);
const validUnifiedMemory = v => v === null || typeof v === 'boolean';

/** Tool and shell readings share the same status and version rules. */
function validReading(value) {
  return STATUSES.has(value.status) && (value.status === 'present' ? validVersion(value.version) : value.version === null);
}

/** A known flags list is a subset of CPU_FLAGS in allowlist order. */
function validCpuFlags(value) {
  if (value === null) return true;
  if (!Array.isArray(value) || value.length > CPU_FLAGS.length) return false;
  const canonical = CPU_FLAGS.filter(flag => value.includes(flag));
  return value.length === canonical.length && canonical.every((flag, i) => value[i] === flag);
}

/** Validate the one-to-four GPU entries using the schema's field list. */
function validGpus(value, legacy = false) {
  const keys = legacy ? ['name', 'vramGiB'] : ['name', 'vramGiB', 'kind', 'driver'];
  return Array.isArray(value) && value.length >= 1 && value.length <= 4
    && Array.from(value).every(g => sameKeys(g, keys) && isClean(g.name) && nullOrInt(g.vramGiB, 4096)
      && (legacy || (GPU_KINDS.has(g.kind) && validVersion(g.driver))));
}

/** ComfyUI versions are known only when read from a detected folder. */
function validComfyUi(value) {
  if (!sameKeys(value, ['status', 'via', 'version'])) return false;
  if (value.status !== 'found') return ['not found', 'not determined'].includes(value.status) && value.via === null && value.version === null;
  return COMFY_SOURCES.has(value.via) && (value.version === null || (COMFY_FOLDER_SOURCES.has(value.via) && validVersion(value.version)));
}

/** Metadata records distinct allowlisted fields and the specialist's display name and measurement time. */
function validAddendumMetadata(value, tools) {
  const allowed = [...ADDENDUM_FIELDS.filter(name => !name.startsWith('tools.')), ...tools.map(name => `tools.${name}`)];
  return value === null || (sameKeys(value, ['by', 'measuredAt', 'fields']) && validBy(value.by) && validTimestamp(value.measuredAt)
    && Array.isArray(value.fields) && value.fields.length > 0 && value.fields.length <= 20 && new Set(value.fields).size === value.fields.length
    && Array.from(value.fields).every(name => allowed.includes(name))
    && value.fields.every((name, i) => i === 0 || allowed.indexOf(value.fields[i - 1]) < allowed.indexOf(name)));
}

const SHEET_KEYS_V3 = ['schemaVersion', 'collectedAt', 'os', 'cpu', 'memoryGiB', 'gpus', 'freeDiskGiB', 'shells', 'tools', 'fingerprint'];
const SHEET_KEYS = [
  'schemaVersion', 'collectedAt', 'os', 'cpu', 'memoryGiB', 'freeMemoryGiB', 'unifiedMemory',
  'gpus', 'gpuBackends', 'freeDiskGiB', 'shells', 'tools', 'comfyui', 'addendum', 'fingerprint',
];

/** Check and rebuild the fingerprint with the keys used by the writer. */
function readFingerprint(fp, keys) {
  if (!sameKeys(fp, ['hash', 'parts']) || !sameKeys(fp.parts, keys)) return null;
  if (!keys.every(name => typeof fp.parts[name] === 'string' && /^[0-9a-f]{8}$/.test(fp.parts[name])) || fp.hash !== fingerprintHash(fp.parts, keys)) return null;
  return { hash: fp.hash, parts: Object.fromEntries(keys.map(name => [name, fp.parts[name]])) };
}

/**
 * A cached sheet is untrusted input. Returns a rebuilt copy when every key, enum, number and text matches what the collector
 * writes, else null. A valid older sheet is rebuilt in the current shape, with its recorded tools and original fingerprint.
 */
function decodeSheet(x, schema) {
  const legacy = schema === 3;
  if (!sameKeys(x, legacy ? SHEET_KEYS_V3 : SHEET_KEYS) || x.schemaVersion !== schema || !validTimestamp(x.collectedAt)) return null;
  const fingerprint = readFingerprint(x.fingerprint, SCHEMAS[schema].keys);
  if (!fingerprint) return null;
  const o = x.os;
  if (!sameKeys(o, ['family', 'environment', 'name', 'distribution', 'release', 'architecture', 'wsl'])) return null;
  if (!FAMILIES.has(o.family) || !ENVIRONMENTS.has(o.environment) || !WSL_STATES.has(o.wsl)) return null;
  if (!isClean(o.name) || !isClean(o.release) || !isClean(o.architecture) || !(o.distribution === null || isClean(o.distribution))) return null;
  if (!sameKeys(x.cpu, legacy ? ['model', 'logicalCores'] : ['model', 'logicalCores', 'flags'])
    || !isClean(x.cpu.model) || !nullOrInt(x.cpu.logicalCores, 4096)) return null;
  if (!nullOrInt(x.memoryGiB, 1 << 20) || !nullOrInt(x.freeDiskGiB, 1 << 30)) return null;
  if (!validGpus(x.gpus, legacy)) return null;
  if (!Array.isArray(x.shells) || x.shells.length > SHELL_NAMES.size
    || !Array.from(x.shells).every(s => sameKeys(s, ['name', 'status', 'version']) && SHELL_NAMES.has(s.name) && validReading(s))) return null;
  const toolNames = SCHEMAS[schema].tools;
  if (!Array.isArray(x.tools) || !x.tools.every(t => sameKeys(t, ['name', 'status', 'version']) && validReading(t))) return null;
  // Some sheets declare ComfyUI as an additional tool alongside the standard probes.
  const standardTools = legacy ? x.tools : x.tools.filter(t => t.name !== 'comfyui');
  if (x.tools.length - standardTools.length > 1 || standardTools.length !== toolNames.length
    || !standardTools.every((t, i) => t.name === toolNames[i])) return null;
  if (!legacy && (!validCpuFlags(x.cpu.flags) || !validFreeMemory(x.freeMemoryGiB) || !validUnifiedMemory(x.unifiedMemory)
    || !sameKeys(x.gpuBackends, BACKENDS) || !BACKENDS.every(name => BACKEND_STATES.has(x.gpuBackends[name]))
    || !validComfyUi(x.comfyui) || !validAddendumMetadata(x.addendum, toolNames))) return null;
  if (!legacy) {
    const comfyTool = x.tools.find(t => t.name === 'comfyui');
    const matchingStatus = { present: 'found', absent: 'not found', 'not determined': 'not determined' };
    if (comfyTool && matchingStatus[comfyTool.status] !== x.comfyui.status) return null;
  }
  // The sheet fields that the fingerprint hashes must agree with it.
  if (fingerprint.parts.memory !== shortHash(`memory|${x.memoryGiB}`) || fingerprint.parts.architecture !== shortHash(`architecture|${o.architecture}`)) return null;
  const entry = e => ({ name: e.name, status: e.status, version: e.version });
  const tools = x.tools.map(entry);
  if (legacy) tools.push(...PROBES_ADDED_V4.map(({ name }) => ({ name, status: 'not determined', version: null })));
  return {
    schemaVersion: schema,
    collectedAt: x.collectedAt,
    os: { family: o.family, environment: o.environment, name: o.name, distribution: o.distribution, release: o.release, architecture: o.architecture, wsl: o.wsl },
    cpu: { model: x.cpu.model, logicalCores: x.cpu.logicalCores, flags: legacy || x.cpu.flags === null ? null : [...x.cpu.flags] },
    memoryGiB: x.memoryGiB,
    freeMemoryGiB: legacy ? null : x.freeMemoryGiB,
    unifiedMemory: legacy ? unifiedMemoryOf(o.family, o.architecture) : x.unifiedMemory,
    gpus: x.gpus.map(g => ({ name: g.name, vramGiB: g.vramGiB, kind: legacy ? 'not determined' : g.kind, driver: legacy ? null : g.driver })),
    gpuBackends: Object.fromEntries(BACKENDS.map(name => [name, legacy ? 'not determined' : x.gpuBackends[name]])),
    freeDiskGiB: x.freeDiskGiB,
    shells: x.shells.map(entry),
    tools,
    comfyui: legacy ? { ...UNKNOWN_COMFY } : { status: x.comfyui.status, via: x.comfyui.via, version: x.comfyui.version },
    addendum: legacy || x.addendum === null ? null : { by: x.addendum.by, measuredAt: x.addendum.measuredAt, fields: [...x.addendum.fields] },
    fingerprint,
  };
}

/** Validate a sheet for reuse under the current schema. */
export function validateSheet(x) {
  return decodeSheet(x, SCHEMA_VERSION);
}

/** Read any supported schema without treating a legacy view as reusable. */
export function readSheet(parsed) {
  return safely(() => {
    const schema = parsed?.schemaVersion;
    if (!Object.hasOwn(SCHEMAS, schema) || typeof schema !== 'number') return null;
    const sheet = decodeSheet(parsed, schema);
    return sheet ? { schema, sheet } : null;
  }, null);
}

// ------------------------------------------------------------------------------------------------ the Markdown sheet

const showVersion = t => (t.version ? `${t.name} ${t.version}` : `${t.name} (version not determined)`);
const orUnknown = (v, unit) => (v === null || v === undefined ? 'not determined' : `${v}${unit}`);

/** Format the known parts of each graphics device on one compact line. */
function renderGpu(gpu) {
  const details = [gpu.vramGiB && `${gpu.vramGiB} GiB VRAM`, gpu.kind !== 'not determined' && gpu.kind, gpu.driver && `driver ${gpu.driver}`].filter(Boolean);
  return details.length ? `${gpu.name} (${details.join(', ')})` : gpu.name;
}

/** Render the sheet, including legacy views, as compact Markdown. */
export function renderMarkdown(sheet) {
  const o = sheet.os;
  const wsl = o.wsl && o.wsl !== 'not applicable' ? `, WSL ${o.wsl}` : '';
  const env = o.environment === 'wsl' ? ', running inside WSL' : '';
  const gpu = sheet.gpus.map(renderGpu).join('; ');
  const flags = sheet.cpu.flags === null ? 'flags not determined' : `flags: ${sheet.cpu.flags.join(', ') || 'none'}`;
  const unified = sheet.unifiedMemory === null ? 'not determined' : sheet.unifiedMemory ? 'yes' : 'no';
  const { cuda, rocm, vulkan, metal } = sheet.gpuBackends;
  const { status, via, version } = sheet.comfyui;
  const comfy = status === 'found' ? `found (${via}${version ? `, ${version}` : ''})` : status;
  const group = (list, status) => list.filter(t => t.status === status);
  const present = list => group(list, 'present').map(showVersion);
  const names = (list, status) => group(list, status).map(t => t.name).join(', ');
  const out = [
    SHEET_HEADER,
    '',
    `Machine facts, not project facts. Collected ${sheet.collectedAt} (schema ${sheet.schemaVersion}). Absent means not found in the probe locations; not determined means unknown. Neither is ever guessed.`,
    '',
    `- OS: ${o.name}, release ${o.release}, ${o.architecture} (${o.family}${env}${wsl})`,
    `- CPU: ${sheet.cpu.model}, ${orUnknown(sheet.cpu.logicalCores, '')} logical cores; ${flags}`,
    `- Memory: ${orUnknown(sheet.memoryGiB, ' GiB')} (free at collection: ${orUnknown(sheet.freeMemoryGiB, ' GiB')}; unified with the GPU: ${unified})`,
    `- GPU: ${gpu}`,
    `- GPU backends: CUDA ${cuda}, Vulkan ${vulkan}, ROCm ${rocm}, Metal ${metal}`,
    `- ComfyUI: ${comfy}`,
    `- Free disk (workspace volume): ${orUnknown(sheet.freeDiskGiB, ' GiB')}`,
    `- Shells: ${present(sheet.shells).join(', ') || 'none found'}${names(sheet.shells, 'absent') ? `; absent: ${names(sheet.shells, 'absent')}` : ''}`,
    '',
    '## Tools',
    '',
    ...present(sheet.tools).map(t => `- ${t}`),
    '',
    `Absent: ${names(sheet.tools, 'absent') || 'none'}`,
  ];
  const unknown = [...group(sheet.tools, 'not determined'), ...group(sheet.shells, 'not determined')].map(t => t.name).join(', ');
  if (unknown) out.push(`Not determined (found, but timed out or failed): ${unknown}`);
  if (sheet.addendum) {
    const { by, measuredAt, fields } = sheet.addendum;
    out.push('', `Measured by ${by} at ${measuredAt} (specialist probe; replaced by the next collection): ${fields.join(', ')}`);
  }
  return `${out.join('\n')}\n`;
}

// ------------------------------------------------------------------------------------------------ real dependencies

function pathKey(env) {
  return Object.keys(env).find(k => k.toLowerCase() === 'path') ?? 'PATH';
}

/**
 * The file a command resolves to: an absolute path as given, else a search of the absolute entries of PATH (with PATHEXT on
 * Windows). The working folder is never searched; a relative PATH entry is skipped.
 */
export function resolveOnPath(cmd, env, platform) {
  const win = platform === 'win32';
  const flavor = win ? path.win32 : path.posix;
  const isFile = file => {
    try { return fs.statSync(file).isFile(); } catch {
      // A Windows app-execution alias cannot be followed by stat; its link entry still names a launchable file.
      if (!win) return false; // a dangling symlink on POSIX is not a tool
      try { const l = fs.lstatSync(file); return l.isFile() || l.isSymbolicLink(); } catch { return false; }
    }
  };
  if (flavor.isAbsolute(cmd)) return isFile(cmd) ? cmd : null;
  if (/[\\/]/.test(cmd)) return null;
  const exts = win ? (env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  const hasExt = win && flavor.extname(cmd) !== '';
  for (const raw of String(env[pathKey(env)] ?? '').split(win ? ';' : ':')) {
    const dir = raw.replace(/^"|"$/g, '');
    if (!dir || !flavor.isAbsolute(dir)) continue;
    for (const ext of hasExt ? [''] : exts) {
      const file = flavor.join(dir, cmd + ext);
      if (isFile(file)) return file;
    }
  }
  return null;
}

/** The command interpreter, found by a case-insensitive key (Windows spells it COMSPEC or ComSpec) with a fixed absolute fallback. */
export function comSpec(env) {
  return envValue(env, 'comspec') || systemToolPath(env, 'cmd.exe');
}

/** A Windows system tool by absolute path under SystemRoot, never by a bare name that the working folder could shadow. */
export function systemToolPath(env, name) {
  return path.win32.join(envValue(env, 'systemroot') || 'C:\\Windows', 'System32', name);
}

/** Bytes to text: UTF-16LE when the stream holds NUL bytes (wsl.exe), else UTF-8. */
function decode(buffer) {
  if (buffer.includes(0)) return buffer.toString('utf16le').replace(/^\ufeff/, '');
  return buffer.toString('utf8');
}

/** End a child and everything it started. Resolves when the process is gone or after a short grace period. */
export function killTree(child, platform, env = process.env, spawnFn = spawn) {
  return new Promise(resolve => {
    const finish = () => { clearTimeout(grace); resolve(); };
    const grace = setTimeout(resolve, 2000);
    child.once('close', finish);
    try {
      if (platform === 'win32') {
        const t = spawnFn(systemToolPath(env, 'taskkill.exe'), ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true, cwd: os.tmpdir() });
        t.on('error', () => { try { child.kill('SIGKILL'); } catch { /* gone */ } });
      } else {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
      }
    } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } }
  });
}

/**
 * Run a command with no shell string: an argument array, a hard timeout that ends the whole process tree, a capped output.
 * Never throws. Result: `{ status: 'ok'|'missing'|'timeout'|'error', code, out, stdout }` (`out` is stdout then stderr).
 */
export function realRunner(env, platform) {
  const childEnv = {
    ...env,
    NO_COLOR: '1',
    // Corepack (documented: github.com/nodejs/corepack, configuration) blocks every network fetch with COREPACK_ENABLE_NETWORK=0, so a
    // pnpm or yarn shim that is not cached fails instead of downloading. COREPACK_ENABLE_DOWNLOAD_PROMPT=0 would only hide the URL.
    COREPACK_ENABLE_NETWORK: '0',
    DOTNET_NOLOGO: '1',
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
  };
  return (cmd, args, { timeoutMs }) => new Promise(resolve => {
    const file = resolveOnPath(cmd, env, platform);
    if (!file) { resolve({ status: 'missing', code: null, out: '', stdout: '' }); return; }
    let command = file;
    let argv = args;
    let verbatim = false;
    if (platform === 'win32' && /\.(cmd|bat)$/i.test(file)) {
      // Node cannot start a batch shim directly. The arguments are the fixed constants of the probe table, never user input.
      command = comSpec(env);
      argv = ['/d', '/s', '/c', `"${file}" ${args.join(' ')}`];
      verbatim = true;
    }
    const chunks = { out: [], err: [] };
    const sizes = { out: 0, err: 0 };
    let settled = false;
    let timer;
    const text = () => {
      const stdout = decode(Buffer.concat(chunks.out));
      return { stdout, out: `${stdout}\n${decode(Buffer.concat(chunks.err))}`.slice(0, OUTPUT_CAP) };
    };
    const done = result => { if (!settled) { settled = true; clearTimeout(timer); resolve(result); } };
    let child;
    try {
      child = spawn(command, argv, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, windowsVerbatimArguments: verbatim, env: childEnv, cwd: os.tmpdir(), detached: platform !== 'win32' });
    } catch (error) {
      resolve({ status: error?.code === 'ENOENT' ? 'missing' : 'error', code: null, out: '', stdout: '' });
      return;
    }
    const take = which => chunk => {
      if (sizes[which] < OUTPUT_CAP) { chunks[which].push(chunk.subarray(0, OUTPUT_CAP - sizes[which])); sizes[which] += chunk.length; }
    };
    child.stdout.on('data', take('out'));
    child.stderr.on('data', take('err'));
    timer = setTimeout(async () => {
      settled = true;
      await killTree(child, platform, env);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      resolve({ status: 'timeout', code: null, out: '', stdout: '' });
    }, timeoutMs);
    child.on('error', error => done({ status: error?.code === 'ENOENT' ? 'missing' : 'error', code: null, out: '', stdout: '' }));
    child.on('close', code => done({ status: 'ok', code, ...text() }));
  });
}

/** Read a small regular input file, even when its size changes after the initial path check. */
function readBoundedFile(file, maxBytes) {
  const { O_RDONLY, O_NONBLOCK, O_NOFOLLOW } = fs.constants;
  const fd = fs.openSync(file, O_RDONLY | (process.platform === 'win32' ? 0 : (O_NONBLOCK | O_NOFOLLOW)));
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error('not a regular file');
    const buf = Buffer.alloc(maxBytes + 1);
    let size = 0;
    while (size < buf.length) {
      const count = fs.readSync(fd, buf, size, buf.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size > maxBytes) throw Object.assign(new Error('file too large'), { code: 'EFBIG' });
    return buf.toString('utf8', 0, size);
  } finally {
    fs.closeSync(fd);
  }
}

/** Workspace I/O shared by the CLI and fake probe dependencies that use a temporary workspace. */
const workspaceFs = {
  readText: file => safely(() => fs.readFileSync(file, 'utf8'), null),
  realpath: file => fs.realpathSync(file),
  lstat: file => fs.lstatSync(file),
  mkdir: dir => fs.mkdirSync(dir, { recursive: true }),
  writeNew: (file, text) => fs.writeFileSync(file, text, { flag: 'wx' }),
  rename: (from, to) => fs.renameSync(from, to),
  unlink: file => fs.unlinkSync(file),
};

/** Real system, filesystem and process dependencies used by the command line. */
export function defaultDeps() {
  const env = process.env;
  return {
    platform: process.platform,
    arch: os.arch(),
    release: os.release(),
    osVersion: safely(() => os.version(), ''),
    cpus: () => os.cpus(),
    parallelism: () => (typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length),
    totalmem: () => os.totalmem(),
    freemem: () => os.freemem(),
    freeBytes: dir => { const s = fs.statfsSync(dir); return s.bavail * s.bsize; },
    homedir: () => os.homedir(),
    hostname: () => os.hostname(),
    username: () => os.userInfo().username,
    env,
    cwd: () => process.cwd(),
    now: () => Date.now(),
    monotonic: () => performance.now(),
    readFile: (file, maxBytes) => maxBytes === undefined ? fs.readFileSync(file, 'utf8') : readBoundedFile(file, maxBytes),
    readDir: dir => fs.readdirSync(dir),
    isFile: file => safely(() => fs.statSync(file).isFile(), false),
    isDir: dir => safely(() => fs.statSync(dir).isDirectory(), false),
    resolve: cmd => resolveOnPath(cmd, env, process.platform),
    constrainedMemory: () => (typeof process.constrainedMemory === 'function' ? process.constrainedMemory() : 0),
    statFile: file => { const st = fs.statSync(file); return { size: st.size, mtimeMs: st.mtimeMs }; },
    concurrency: 6,
    run: realRunner(env, process.platform),
    workspaceFs,
  };
}

// ------------------------------------------------------------------------------------------------ the command line

const HELP = `system-specs: collect the machine facts of this computer into a small sheet.

  node specs.mjs collect [--out <path.md>] [--refresh] [--addendum <file.json>] [--comfyui <folder>] [--json]
  node specs.mjs check [--out <path.md>]
  node specs.mjs help

  --out <path.md>     the Markdown file (default ${DEFAULT_OUT.replace(/\\/g, '/')}); must end in .md and stay inside the working folder;
                      the JSON sheet is written beside it
  --refresh           collect again even when the sheet is reusable (collect reuses a valid sheet whose fingerprint is identical, or differs only in PATH)
  --addendum <file>   merge a specialist's measured values into unknown fields; the input must stay inside the working folder
  --comfyui <folder>  a ComfyUI folder the user named (it must hold main.py and a comfy folder); collects again, records
                      "named folder" and the version, never the path. Without it, a COMFYUI_PATH the user set is tried first
  --json              print the JSON to stdout and write nothing

check runs no tool and writes nothing: it compares what is on the PATH now with the fingerprint stored in the sheet.

Exit codes: collect 0 written, reused or printed, 1 the sheet could not be written; check 0 unchanged, 3 changed (the names of the
tools that differ), 1 no usable sheet; both 2 for a usage error or a refused --out, --addendum or --comfyui.
`;

const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const refuse = message => ({ code: 2, out: '', err: `${message}\n` });

/** An unknown argument is named only when it is an option, and never with a value after "=": it may hold a private path. */
function unknownArgument(a) {
  if (!a.startsWith('-')) return 'unexpected argument (put a folder that has spaces in quotes)';
  if (a.startsWith('--comfyui=')) return '--comfyui takes the folder as the next argument, not after "="';
  return `unknown option "${a.split('=')[0]}"`;
}

/** Parse collect and check options without opening any file. */
function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command === undefined) return { error: 'missing command' };
  if (['help', '--help', '-h'].includes(command)) return { command: 'help' };
  if (command !== 'collect' && command !== 'check') return { error: `unknown command "${command}"` };
  const opts = { out: DEFAULT_OUT, refresh: false, json: false, addendum: null, comfyui: null };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--refresh' && command === 'collect') opts.refresh = true;
    else if (a === '--json' && command === 'collect') opts.json = true;
    else if (a === '--out' || ((a === '--addendum' || a === '--comfyui') && command === 'collect')) {
      const value = rest[++i];
      if (value === undefined || (a === '--comfyui' && !value.trim())) return { error: `${a} needs a value` };
      if (a === '--out') opts.out = value;
      else if (a === '--comfyui') opts.comfyui = value;
      else opts.addendum = value;
    } else return { error: unknownArgument(a) };
  }
  return { command, opts };
}

const isSheetMarkdown = text => typeof text === 'string' && text.replace(/^\ufeff/, '').split(/\r?\n/, 1)[0].trim() === SHEET_HEADER;

/** The nearest existing ancestor of `dir`, as the real path (symbolic links and junctions resolved). */
function nearestRealpath(io, dir) {
  let d = dir;
  for (;;) {
    try { return io.realpath(d); } catch { const up = path.dirname(d); if (up === d) return d; d = up; }
  }
}

/** True when `target` is `base` or inside it. A name that merely starts with two dots (`..notes.md`) is inside. */
function isInside(base, target) {
  const rel = path.relative(base, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/** A workspace file may not be the work root or cross it lexically or through a linked parent. */
function isWorkspaceFile(io, cwd, file) {
  return file !== path.resolve(cwd) && isInside(path.resolve(cwd), file)
    && isInside(nearestRealpath(io, cwd), nearestRealpath(io, path.dirname(file)));
}

/** Recognize links before reading or overwriting a sheet file. */
const isLink = (io, file) => safely(() => io.lstat(file).isSymbolicLink(), false);

/** Where the sheet goes, or why not: inside the working folder (also by real path), a .md file, never over a file that is not a sheet. */
function planOutput(io, out, cwd, forWrite = true) {
  if (!/\.md$/i.test(out)) return { error: 'the --out file must end in .md' };
  const mdFile = path.resolve(cwd, out);
  const jsonFile = path.join(path.dirname(mdFile), `${path.basename(mdFile, path.extname(mdFile))}.json`);
  if (!isWorkspaceFile(io, cwd, mdFile)) {
    return { error: 'the --out file must stay inside the working folder' };
  }
  if (isLink(io, mdFile) || isLink(io, jsonFile)) return { error: 'the --out file, or the .json beside it, is a link; links are not followed' };
  const md = io.readText(mdFile);
  if (md !== null && md.trim() !== '' && !isSheetMarkdown(md)) {
    return { error: `refusing to overwrite ${path.basename(mdFile)}: its first line is not "${SHEET_HEADER}"${mdFile === path.resolve(cwd, DEFAULT_OUT) ? '. That file is not a sheet. Ask the user before removing or moving it, then run collect again.' : ''}` };
  }
  const json = io.readText(jsonFile);
  const parsed = safely(() => JSON.parse(json ?? ''), null);
  if (json !== null && json.trim() !== '') {
    const ours = isObject(parsed) ? typeof parsed.schemaVersion === 'number' : parsed === null && isSheetMarkdown(md);
    if (forWrite && isObject(parsed) && typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > SCHEMA_VERSION) {
      return { error: `refusing to overwrite ${path.basename(jsonFile)}: it was written by a newer system-specs (schema ${parsed.schemaVersion}); this script writes schema ${SCHEMA_VERSION}` };
    }
    if (!ours) return { error: `refusing to overwrite ${path.basename(jsonFile)}: the .json file beside the sheet is not a system-specs sheet` };
  }
  const rel = path.relative(cwd, mdFile);
  const shown = path.isAbsolute(out) ? rel.replace(/\\/g, '/') : out.replace(/\\/g, '/');
  return { mdFile, jsonFile, shown, md, parsed };
}

const ADDENDUM_MAX_BYTES = 64 * 1024;
const ADDENDUM_FORMAT = 'system-specs-addendum/1';
const ADDENDUM_VALIDATORS = {
  freeMemoryGiB: validFreeMemory,
  unifiedMemory: validUnifiedMemory,
  'cpu.flags': validCpuFlags,
  ...Object.fromEntries(BACKENDS.map(name => [`gpuBackends.${name}`, value => BACKEND_STATES.has(value)])),
  // Only collect checks a folder the user names, so a specialist's addendum cannot record one.
  comfyui: value => validComfyUi(value) && value.via !== 'named folder',
  gpus: validGpus,
  ...Object.fromEntries(TOOL_NAMES.map(name => [`tools.${name}`, value => sameKeys(value, ['status', 'version']) && validReading(value)])),
};

/** Field names in merge and provenance order. */
export const ADDENDUM_FIELDS = Object.keys(ADDENDUM_VALIDATORS);

/** Clean an addendum author or a diagnostic field name, with no path-like tokens. */
function addendumLabel(text, ctx) {
  return cleanText(scrub(text, ctx).replace(/\S*[\\/]\S*/g, '<path>'));
}

/** Scrub reported GPU names, including single-component absolute paths. */
function addendumGpuName(text, ctx) {
  return cleanText(scrub(text, ctx).replace(/(?<![\p{L}\p{N}_.:~<-])\/[\p{L}\p{N}_.@+\/-]+/gu, '<path>')) || 'not determined';
}

/** Refuse invalid addenda before collecting or writing, with no file contents in the error. */
function readAddendum(io, deps, cwd, input) {
  const file = path.resolve(cwd, input);
  if (!isWorkspaceFile(io, cwd, file)) return { error: 'the --addendum file must stay inside the working folder' };
  let value;
  try {
    const st = io.lstat(file);
    if (st.isSymbolicLink()) return { error: 'the --addendum file is a link; links are not followed' };
    if (!st.isFile()) return { error: 'the --addendum input must be a regular file' };
    if (st.size > ADDENDUM_MAX_BYTES) return { error: 'the --addendum file exceeds 64 KB' };
    const text = deps.readFile(file, ADDENDUM_MAX_BYTES);
    if (Buffer.byteLength(text) > ADDENDUM_MAX_BYTES) return { error: 'the --addendum file exceeds 64 KB' };
    value = JSON.parse(text);
  } catch (error) {
    if (error?.code === 'ENOENT') return { error: 'the --addendum file is missing' };
    if (error?.code === 'EFBIG') return { error: 'the --addendum file exceeds 64 KB' };
    if (error?.code === 'ELOOP') return { error: 'the --addendum file is a link; links are not followed' };
    if (error instanceof SyntaxError) return { error: 'the --addendum file is not valid JSON' };
    return { error: 'could not read the --addendum file' };
  }
  if (!sameKeys(value, ['format', 'by', 'measuredAt', 'fields']) || value.format !== ADDENDUM_FORMAT) {
    return { error: `the --addendum format must be ${ADDENDUM_FORMAT} with by, measuredAt and fields` };
  }
  if (!validBy(value.by)) return { error: 'invalid --addendum by (expected 1 to 60 characters of clean text)' };
  if (!validTimestamp(value.measuredAt)) return { error: 'invalid --addendum measuredAt (expected UTC collection time)' };
  const entries = isObject(value.fields) ? Object.entries(value.fields) : [];
  if (entries.length < 1 || entries.length > 20) return { error: 'the --addendum fields must be an object with 1 to 20 entries' };
  const ctx = scrubContext(deps);
  for (const [name, field] of entries) {
    if (!Object.hasOwn(ADDENDUM_VALIDATORS, name)) return { error: `unknown --addendum field "${addendumLabel(name, ctx)}"` };
    // A specialist only reports what it measured; an unknown value would overwrite earlier provenance for nothing.
    if (!ADDENDUM_VALIDATORS[name](field) || isUnknown(field)) return { error: `invalid --addendum value for ${name}` };
  }
  const { fields, measuredAt } = value;
  if (fields.gpus) fields.gpus = fields.gpus.map(g => ({ ...g, name: addendumGpuName(g.name, ctx) }));
  return { fields, by: addendumLabel(value.by, ctx).slice(0, 60).trim(), measuredAt };
}

/** Tell whether an allowlisted reading has yet to be determined. */
function isUnknown(value) {
  if (Array.isArray(value)) {
    return value.length === 1 && Object.entries(UNKNOWN_GPU).every(([key, unknown]) => value[0]?.[key] === unknown);
  }
  return value === null || value === 'not determined' || value?.status === 'not determined';
}

/** Merge only unknown readings and return a notice for the measured values the sheet already had. */
function mergeAddendum(sheet, addendum) {
  if (!addendum) return '';
  const merged = [];
  const kept = [];
  for (const field of ADDENDUM_FIELDS) {
    if (!Object.hasOwn(addendum.fields, field)) continue;
    const [group, name] = field.split('.');
    let target = sheet;
    let key = group;
    if (group === 'tools') {
      target = sheet.tools;
      key = TOOL_NAMES.indexOf(name);
    } else if (name) {
      target = sheet[group];
      key = name;
    }
    if (isUnknown(target[key])) {
      const value = addendum.fields[field];
      target[key] = group === 'tools' ? { name, ...value } : value;
      merged.push(field);
    } else kept.push(field);
  }
  if (merged.length) sheet.addendum = { by: addendum.by, measuredAt: addendum.measuredAt, fields: merged };
  return kept.length ? `kept the collector's value: ${kept.join(', ')}` : '';
}

/** Write through a temporary file in the same folder, then rename, so a reader never sees half a file. */
function writeAtomic(io, file, text) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    io.writeNew(tmp, text);
    io.rename(tmp, file);
  } catch (error) {
    try { io.unlink(tmp); } catch { /* not created */ }
    throw error;
  }
}

/** The cached sheet when it is valid (hash equals the hash of its parts) and from this machine, else null. */
function usableSheet(plan, deps) {
  if (!isSheetMarkdown(plan.md)) return null;
  const sheet = validateSheet(plan.parsed);
  if (!sheet) return null;
  const here = { family: { win32: 'windows', darwin: 'macos', linux: 'linux' }[deps.platform] ?? 'other', architecture: String(deps.arch) };
  if (sheet.os.family !== here.family || sheet.os.architecture !== here.architecture) return null;
  return sheet;
}

/** At most eight names; the rest as a count. */
const listNames = names => (names.length <= 8 ? names.join(', ') : `${names.slice(0, 8).join(', ')} ... and ${names.length - 8} more`);

/** Read-only: compare the PATH now with the fingerprint in the sheet. No tool is run and nothing is written. */
function checkSheet(plan, deps) {
  const stored = plan.parsed;
  if (isObject(stored) && typeof stored.schemaVersion === 'number' && stored.schemaVersion !== SCHEMA_VERSION) {
    return { code: 1, out: '', err: 'another format, run collect (the sheet has another schema number)\n' };
  }
  const sheet = usableSheet(plan, deps);
  if (!sheet) return { code: 1, out: '', err: 'no usable sheet: run collect first (it is missing, damaged, edited, or from another machine)\n' };
  const diff = diffParts(computeFingerprint(deps).parts, sheet.fingerprint.parts);
  const others = diff.filter(name => name !== 'PATH');
  if (!others.length) return { code: 0, out: `unchanged (sheet collected ${sheet.collectedAt})${diff.length ? PATH_NOTE : ''}\n`, err: '' };
  const lead = diff.includes('PATH') ? 'PATH differs from the collection, so the names may be a PATH effect: ' : '';
  return { code: 3, out: `changed: ${lead}${listNames(others)}\n`, err: '' };
}

const PATH_NOTE = ' (PATH differs from the collection)';

/** The default folder keeps its own files out of git: a `.gitignore` with `*`. Returns a note when one exists with other content. */
function ignoreOwnFolder(io, plan, cwd) {
  if (path.relative(cwd, path.dirname(plan.mdFile)) !== path.dirname(DEFAULT_OUT)) return '';
  const file = path.join(path.dirname(plan.mdFile), '.gitignore');
  let existing = io.readText(file);
  if (existing === null) {
    try {
      io.writeNew(file, '*\n');
      return '';
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      existing = io.readText(file) ?? '';
    }
  }
  return existing.trim() === '*' || existing.trim() === '' ? '' : ` Note: ${path.dirname(DEFAULT_OUT).replace(/\\/g, '/')}/.gitignore already has other content and was left alone, so check that the sheet is ignored.`;
}

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  const parsed = parseArgs(argv);
  if (parsed.error) return usage(parsed.error);
  if (parsed.command === 'help') return { code: 0, out: HELP, err: '' };
  const { opts } = parsed;
  const io = deps.workspaceFs ?? workspaceFs;
  const cwd = deps.cwd();
  const addendum = opts.addendum === null ? null : readAddendum(io, deps, cwd, opts.addendum);
  if (addendum?.error) return refuse(addendum.error);
  // A named folder is checked before anything is collected or written; its path is never printed.
  let comfyuiReading;
  if (opts.comfyui !== null) {
    comfyuiReading = safely(() => namedReading(deps, opts.comfyui), null);
    if (!comfyuiReading) return refuse('the folder given with --comfyui holds no ComfyUI (it needs main.py and a comfy folder); nothing was written');
    opts.refresh = true;
  }
  const notes = [];
  const collectOpts = { comfyuiReading, notes };

  if (opts.json) {
    const sheet = await collectSpecs(deps, collectOpts);
    const kept = mergeAddendum(sheet, addendum);
    const err = [kept, ...notes].filter(Boolean).join('; ');
    return { code: 0, out: `${JSON.stringify(sheet, null, 2)}\n`, err: err ? `${err}\n` : '' };
  }

  // `check` also reads a sheet made before the rename while there is no new one; `collect` writes only the new place.
  const former = path.join('.agents-united', 'system-specs.md');
  const missing = file => io.readText(path.resolve(cwd, file)) === null;
  const out = parsed.command === 'check' && opts.out === DEFAULT_OUT && missing(DEFAULT_OUT) && !missing(former) ? former : opts.out;
  const plan = planOutput(io, out, cwd, parsed.command === 'collect');
  if (plan.error) return refuse(plan.error);
  if (parsed.command === 'check') return checkSheet(plan, deps);

  const old = plan.parsed?.schemaVersion;
  let change = old === 3 || old === 4 ? `; replaced a schema ${old} sheet` : '';
  let reusable = null;
  let pathNote = '';
  if (!opts.refresh) {
    const previous = usableSheet(plan, deps);
    if (previous) {
      const diff = diffParts(computeFingerprint(deps).parts, previous.fingerprint.parts);
      // A PATH-only difference is a reuse, as in check: two agents with different PATHs must not overwrite each other's sheet.
      if (!diff.some(name => name !== 'PATH')) {
        reusable = previous;
        pathNote = diff.length ? PATH_NOTE : '';
      } else change = `; changed since the last sheet: ${listNames(diff)}`;
    }
  }

  const reuseMessage = reusable ? `System specs reused (collected ${reusable.collectedAt}): ${plan.shown}${pathNote}` : '';
  if (reusable && !addendum) {
    try {
      writeAtomic(io, plan.mdFile, renderMarkdown(reusable));
      return { code: 0, out: `${reuseMessage}\n`, err: '' };
    } catch { reusable = null; }
  }

  const sheet = reusable ?? await collectSpecs(deps, collectOpts);
  const kept = mergeAddendum(sheet, addendum);
  let note = '';
  try {
    io.mkdir(path.dirname(plan.mdFile));
    note = ignoreOwnFolder(io, plan, cwd);
    writeAtomic(io, plan.mdFile, renderMarkdown(sheet));
    writeAtomic(io, plan.jsonFile, `${JSON.stringify(sheet, null, 2)}\n`);
  } catch (error) {
    return { code: 1, out: '', err: `could not write the sheet (${error?.code ?? 'error'}); use --json to print it instead\n` };
  }
  const written = reusable ? reuseMessage : `System specs written: ${plan.shown} (and the .json beside it)${change}`;
  return { code: 0, out: `${written}${kept ? `; ${kept}` : ''}${notes.map(n => `; ${n}`).join('')}${note}\n`, err: '' };
}

const isMain = (() => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();

if (isMain) {
  Promise.resolve()
    .then(() => runCli(process.argv.slice(2), defaultDeps()))
    .then(r => {
      // Exit explicitly once the output is flushed: a probe that outlived its timeout must never keep the process alive.
      const finish = () => process.exit(r.code);
      const writeErr = () => (r.err ? process.stderr.write(r.err, finish) : finish());
      if (r.out) process.stdout.write(r.out, writeErr); else writeErr();
    })
    .catch(error => {
      // A short message only: no stack, no path.
      process.stderr.write(`system-specs failed (${typeof error?.code === 'string' ? error.code : 'error'}); nothing more was done\n`, () => process.exit(1));
    });
}

