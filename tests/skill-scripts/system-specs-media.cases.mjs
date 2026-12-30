import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import * as specs from '../../registry/skills/system-specs/scripts/specs.mjs';

const GiB = 1024 ** 3;
const COLLECTED_AT = '2026-11-29T11:00:00Z';
const MEASURED_AT = '2026-11-29T10:00:00Z';
const BY = 'subagent-sound-designer';
const WIN_HOME = 'C:\\Users\\fakeuser';
const LINUX_HOME = '/home/fakeuser';
const WIN_APPDATA = path.win32.join(WIN_HOME, 'AppData', 'Roaming');
const VULKAN_LOADER = '/usr/lib/x86_64-linux-gnu/libvulkan.so.1';
const UNKNOWN_COMFY = { status: 'not determined', via: null, version: null };
const UNKNOWN_GPU = { name: 'not determined', vramGiB: null, kind: 'not determined', driver: null };
const BACKENDS_NA = { cuda: 'not applicable', rocm: 'not applicable', vulkan: 'not applicable', metal: 'not applicable' };
const NEW_TOOLS = ['fluidsynth', 'chromium', 'cmake', 'c compiler'];
const TOOLS_V3 = [
  'node', 'npm', 'pnpm', 'yarn', 'bun', 'deno', 'python', 'pip', 'uv', 'git', 'gh', 'docker', 'docker compose',
  'podman', 'kubectl', 'helm', 'terraform', 'az', 'aws', 'gcloud', 'vercel', 'supabase', 'java', 'dotnet',
  'go', 'rustc', 'cargo', 'ruby', 'php', 'ffmpeg', 'claude', 'codex', 'cline', 'agy',
];
const TOOLS_V4 = [...TOOLS_V3, ...NEW_TOOLS];
const TOOLS_V5 = TOOLS_V4.filter(name => name !== 'cline');
const FINGERPRINT_TAIL = ['shell pwsh', 'shell powershell', 'shell bash', 'shell zsh', 'shell cmd', 'PATH', 'os release', 'architecture', 'memory'];
const KEYS_V3 = [...TOOLS_V3, ...FINGERPRINT_TAIL];
const KEYS_V4 = [...TOOLS_V4, ...FINGERPRINT_TAIL];
const KEYS_V5 = [...TOOLS_V5, ...FINGERPRINT_TAIL];
const SHEET_KEYS = [
  'schemaVersion', 'collectedAt', 'os', 'cpu', 'memoryGiB', 'freeMemoryGiB', 'unifiedMemory',
  'gpus', 'gpuBackends', 'freeDiskGiB', 'shells', 'tools', 'comfyui', 'addendum', 'fingerprint',
];

const fixture = name => fs.readFileSync(new URL(`../fixtures/system-specs/${name}`, import.meta.url), 'utf8');
function fileError(code) {
  throw Object.assign(new Error(`fake filesystem: ${code}`), { code });
}
const missing = () => fileError('ENOENT');
const ok = out => ({ status: 'ok', code: 0, out });
const timedOut = { status: 'timeout', code: null, out: '' };
const commandKey = (cmd, args) => JSON.stringify([cmd, args]);
const commandName = cmd => path.win32.basename(cmd).replace(/\.exe$/i, '');
const NVIDIA_ARGS = ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'];
const PS_ARGS = ['-NoProfile', '-NonInteractive', '-Command'];
const CIM_SCRIPT = "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name + '|' + $_.DriverVersion }";
const PROFILER_ARGS = ['SPDisplaysDataType'];
const ARM_SYSCTL_ARGS = ['hw.optional.AdvSIMD', 'hw.optional.arm.FEAT_DotProd', 'hw.optional.arm.FEAT_I8MM', 'hw.optional.arm.FEAT_BF16'];
const X64_SYSCTL_ARGS = ['-n', 'machdep.cpu.features', 'machdep.cpu.leaf7_features'];

function fakeMachine({
  platform = 'linux', arch = 'x64', cwd, freeGiB = 11.6, cpuinfo,
  files = {}, dirs = {}, unreadable = [], resolved = {}, commands = [], env = {}, overrides = {},
} = {}) {
  const win = platform === 'win32';
  const home = win ? WIN_HOME : platform === 'darwin' ? '/Users/fakeuser' : LINUX_HOME;
  const work = cwd ?? (win ? 'C:\\fake\\project' : '/fake/project');
  const executableNames = new Set(Object.values(resolved));
  const output = new Map(commands.map(([cmd, args, result]) => [commandKey(cmd, args), result]));
  const calls = [];
  // The only real files available through deps are inputs in the CLI test's own temporary project.
  function inProject(file) {
    if (!cwd) return false;
    const rel = path.relative(cwd, file);
    return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`));
  }
  function statInProject(file) {
    if (!inProject(file)) return null;
    try {
      return fs.lstatSync(file);
    } catch {
      return null;
    }
  }
  const deps = {
    platform, arch,
    release: win ? '10.0.26100' : platform === 'darwin' ? '24.1.0' : '6.8.0-48-generic',
    osVersion: win ? 'Windows 11 Pro' : 'Fake OS',
    cpus: () => Array.from({ length: 4 }, () => ({ model: 'Fake CPU 9000' })),
    totalmem: () => 31.6 * GiB,
    freemem: () => freeGiB === null ? undefined : freeGiB * GiB,
    freeBytes: () => 120 * GiB,
    constrainedMemory: () => 0,
    cwd: () => work,
    homedir: () => home,
    username: () => 'fakeuser',
    hostname: () => 'FAKE-HOST',
    env: { PATH: win ? 'C:\\fake\\bin' : '/fake/bin', ...env },
    now: () => Date.parse(COLLECTED_AT),
    monotonic: () => 0,
    concurrency: 4,
    resolve: cmd => Object.hasOwn(resolved, cmd) ? resolved[cmd] : null,
    statFile: file => {
      if (executableNames.has(file) || Object.hasOwn(files, file)) return { size: 4096, mtimeMs: 123456 };
      return statInProject(file) ?? missing();
    },
    readFile: file => {
      if (unreadable.includes(file)) return fileError('EACCES');
      if (Object.hasOwn(files, file)) return files[file];
      if (file === '/proc/cpuinfo' && cpuinfo) return fixture(cpuinfo);
      if (file === '/etc/os-release' && platform === 'linux') return fixture('linux/os-release');
      if (statInProject(file)?.isFile()) return fs.readFileSync(file, 'utf8');
      return missing();
    },
    readDir: dir => Object.hasOwn(dirs, dir) ? dirs[dir] : missing(),
    isFile: file => Object.hasOwn(files, file) || executableNames.has(file) || Boolean(statInProject(file)?.isFile()),
    isDir: dir => Object.hasOwn(dirs, dir) || Boolean(statInProject(dir)?.isDirectory()),
    run: async (cmd, args, options) => {
      calls.push({ cmd, args, options });
      if (typeof cmd !== 'string' || !Array.isArray(args)) return { status: 'error', code: null, out: '' };
      const name = commandName(cmd);
      // The implementation owns the fixed PowerShell script body. Match the literal invocations around it.
      if (win && name === 'pwsh' && args.length === 4 && args.slice(0, 3).every((arg, i) => arg === PS_ARGS[i])
        && /System\.Runtime\.Intrinsics/.test(args[3]) && /IsSupported/.test(args[3])) {
        return output.get(commandKey('pwsh', PS_ARGS)) ?? { status: 'missing', code: null, out: '' };
      }
      return output.get(commandKey(cmd, args)) ?? output.get(commandKey(name, args)) ?? { status: 'missing', code: null, out: '' };
    },
    ...overrides,
  };
  return { deps, calls };
}

const fixtureCommand = (cmd, args, name) => [cmd, args, ok(fixture(name))];
const tool = (sheet, name) => sheet.tools.find(entry => entry.name === name);
const gpu = (name, vramGiB, kind, driver = null) => ({ name, vramGiB, kind, driver });

function useProject(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'system-specs-media-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const sheetPath = (dir, ext) => path.join(dir, '.agents-universe', `system-specs.${ext}`);
const writtenJson = dir => JSON.parse(fs.readFileSync(sheetPath(dir, 'json'), 'utf8'));
const writtenMarkdown = dir => fs.readFileSync(sheetPath(dir, 'md'), 'utf8');
const listing = dir => fs.readdirSync(dir, { recursive: true }).sort();

function placeOldSheet(dir) {
  fs.mkdirSync(path.dirname(sheetPath(dir, 'json')));
  for (const ext of ['json', 'md']) fs.writeFileSync(sheetPath(dir, ext), fixture(`old/system-specs-v3.${ext}`));
}

function placeAddendum(dir, contents = fixture('addendum/valid.json'), name = 'measurement.json') {
  fs.writeFileSync(path.join(dir, name), contents);
  return name;
}

const addendumWith = fields => JSON.stringify({ format: 'system-specs-addendum/1', by: BY, measuredAt: MEASURED_AT, fields });
const collectAddendum = (deps, name = 'measurement.json', ...options) => specs.runCli(['collect', '--addendum', name, ...options], deps);
const metadata = (...fields) => ({ by: BY, measuredAt: MEASURED_AT, fields });
const addendumMachine = cwd => fakeMachine({ cwd, freeGiB: 18.4, files: { [VULKAN_LOADER]: '' } });
const linuxNvidia = (options = {}) => fakeMachine({
  ...options, cpuinfo: 'linux/cpuinfo-x86.txt',
  commands: [
    fixtureCommand('nvidia-smi', NVIDIA_ARGS, 'linux/nvidia-smi.txt'),
    fixtureCommand('vulkaninfo', ['--summary'], 'linux/vulkaninfo-summary.txt'),
  ],
});

test('schema 5 writes the exact top-level key order and validates a collected sheet', async () => {
  const sheet = await specs.collectSpecs(fakeMachine().deps);
  assert.equal(specs.SCHEMA_VERSION, 5);
  assert.equal(sheet.schemaVersion, 5);
  assert.deepEqual(Object.keys(sheet), SHEET_KEYS);
  assert.equal(sheet.addendum, null);
  assert.deepEqual(specs.validateSheet(JSON.parse(JSON.stringify(sheet))), sheet);
});

test('validateSheet rejects a tool reading whose name is not a string', async () => {
  const sheet = JSON.parse(JSON.stringify(await specs.collectSpecs(fakeMachine().deps)));
  sheet.tools[0].name = 5;
  assert.equal(specs.validateSheet(sheet), null);
});

test('validateSheet accepts only a lowercase ComfyUI tool reading that agrees with the separate field', async () => {
  const sheet = JSON.parse(JSON.stringify(await specs.collectSpecs(fakeMachine().deps)));
  sheet.comfyui = { status: 'found', via: 'folder', version: null };
  sheet.tools.push({ name: 'comfyui', status: 'present', version: null });
  assert.ok(specs.validateSheet(sheet));

  const wrongCase = structuredClone(sheet);
  wrongCase.tools.at(-1).name = 'ComfyUI';
  assert.equal(specs.validateSheet(wrongCase), null);

  const contradictory = structuredClone(sheet);
  contradictory.comfyui = { status: 'not found', via: null, version: null };
  assert.equal(specs.validateSheet(contradictory), null);
});

test('the probe names and fingerprint keys are pinned in schema order', () => {
  assert.deepEqual(specs.PROBES.map(probe => probe.name), TOOLS_V5);
  assert.deepEqual(specs.FINGERPRINT_KEYS, KEYS_V5);
  assert.deepEqual(specs.FINGERPRINT_KEYS_V4, KEYS_V4);
  assert.deepEqual(specs.FINGERPRINT_KEYS_V3, KEYS_V3);
  const fp = specs.computeFingerprint(fakeMachine().deps);
  assert.deepEqual(Object.keys(fp.parts), KEYS_V5);
  assert.equal(fp.hash, specs.fingerprintHash(fp.parts));
});

test('the CPU flag allowlist is pinned in its canonical order', () => {
  assert.deepEqual(specs.CPU_FLAGS, [
    'sse4_2', 'avx', 'avx2', 'fma', 'f16c', 'avx512f', 'avx512_bf16', 'avx512_vnni', 'avx_vnni',
    'amx_tile', 'neon', 'dotprod', 'i8mm', 'bf16', 'sve',
  ]);
});

test('Linux x64 uses only the first flags line and reads the NVIDIA driver and CUDA and Vulkan backends', async () => {
  const sheet = await specs.collectSpecs(linuxNvidia().deps);
  assert.deepEqual(sheet.cpu.flags, ['sse4_2', 'avx', 'avx2', 'fma', 'f16c', 'avx_vnni']);
  assert.deepEqual(sheet.gpus, [gpu('NVIDIA GeForce RTX 3070', 8, 'dedicated', '560.94')]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, cuda: 'present', rocm: 'absent', vulkan: 'present' });
  assert.equal(sheet.os.distribution, 'Ubuntu 24.04.1 LTS');
  assert.equal(sheet.unifiedMemory, false);
  assert.equal(sheet.freeMemoryGiB, 12);
});

test('Linux arm64 maps Features and reports the Radeon PCI GPU and ROCm backend', async () => {
  const { deps } = fakeMachine({
    arch: 'arm64', cpuinfo: 'linux/cpuinfo-arm.txt', freeGiB: 5.4,
    commands: [
      fixtureCommand('lspci', [], 'linux/lspci.txt'),
      fixtureCommand('rocminfo', [], 'linux/rocminfo.txt'),
    ],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.cpu.flags, ['neon', 'dotprod', 'i8mm', 'bf16', 'sve']);
  assert.deepEqual(sheet.gpus, [gpu('Advanced Micro Devices, Inc. [AMD/ATI] Navi 23 [Radeon RX 6600]', null, 'dedicated')]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, cuda: 'absent', rocm: 'present', vulkan: 'absent' });
  assert.equal(sheet.unifiedMemory, false);
  assert.equal(sheet.freeMemoryGiB, 5);
});

test('a CPU flags line with no allowlisted flags gives an empty list while a missing file gives null', async () => {
  const known = fakeMachine({ files: { '/proc/cpuinfo': 'flags\t: fpu vme de pse\n' } });
  assert.deepEqual((await specs.collectSpecs(known.deps)).cpu.flags, []);
  assert.equal((await specs.collectSpecs(fakeMachine().deps)).cpu.flags, null);
});

test('NVIDIA CSV still accepts two columns and reports an unknown driver', async () => {
  const { deps } = fakeMachine({
    commands: [['nvidia-smi', NVIDIA_ARGS, ok('NVIDIA GeForce RTX 3070, 8192\n')]],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.gpus, [gpu('NVIDIA GeForce RTX 3070', 8, 'dedicated')]);
  assert.equal(sheet.gpuBackends.cuda, 'present');
});

test('an unanswered NVIDIA probe, CPU-only rocminfo, and a Vulkan loader alone leave backends not determined', async () => {
  const { deps } = fakeMachine({
    files: { [VULKAN_LOADER]: '' },
    commands: [['nvidia-smi', NVIDIA_ARGS, timedOut], ['rocminfo', [], ok('  Name: AMD CPU\n')]],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.gpus, [UNKNOWN_GPU]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, cuda: 'not determined', rocm: 'not determined', vulkan: 'not determined' });
});

test('Windows reads .NET flags and NVIDIA CSV and detects the System32 Vulkan loader', async () => {
  const { deps, calls } = fakeMachine({
    platform: 'win32', freeGiB: 7.6, env: { sYsTeMrOoT: 'D:\\FakeWindows' },
    files: { 'D:\\FakeWindows\\System32\\vulkan-1.dll': '' },
    commands: [
      fixtureCommand('nvidia-smi', NVIDIA_ARGS, 'windows/nvidia-smi.txt'),
      fixtureCommand('pwsh', PS_ARGS, 'windows/pwsh-cpu-flags.txt'),
    ],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.cpu.flags, ['sse4_2', 'avx', 'avx2', 'fma', 'avx_vnni']);
  assert.deepEqual(sheet.gpus, [gpu('NVIDIA GeForce RTX 4060 Laptop GPU', 8, 'dedicated', '566.36')]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, cuda: 'present', vulkan: 'not determined' });
  assert.equal(sheet.unifiedMemory, false);
  assert.equal(sheet.freeMemoryGiB, 8);
  assert.ok(!calls.some(({ cmd, args }) => commandName(cmd) === 'powershell' && /IsSupported/.test(args[3] ?? '')));
});

test('Windows falls back to CIM and reads integrated and dedicated GPU drivers when NVIDIA SMI is missing', async () => {
  const { deps } = fakeMachine({
    platform: 'win32', freeGiB: null,
    commands: [fixtureCommand('powershell', [...PS_ARGS, CIM_SCRIPT], 'windows/cim-video.txt')],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.gpus, [
    gpu('Intel(R) UHD Graphics 770', null, 'integrated', '31.0.101.5590'),
    gpu('NVIDIA GeForce RTX 4060 Laptop GPU', null, 'dedicated', '32.0.15.6636'),
  ]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, cuda: 'absent', vulkan: 'absent' });
  assert.equal(sheet.cpu.flags, null);
  assert.equal(sheet.freeMemoryGiB, null);
});

test('macOS arm64 maps enabled sysctls and reports Apple silicon, Metal, and unified memory', async () => {
  const { deps } = fakeMachine({
    platform: 'darwin', arch: 'arm64', freeGiB: 21.4,
    commands: [
      fixtureCommand('/usr/sbin/sysctl', ARM_SYSCTL_ARGS, 'macos/sysctl-arm.txt'),
      fixtureCommand('system_profiler', PROFILER_ARGS, 'macos/system_profiler-arm.txt'),
    ],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.cpu.flags, ['neon', 'dotprod', 'i8mm']);
  assert.deepEqual(sheet.gpus, [gpu('Apple M3 Pro', null, 'integrated')]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, metal: 'present' });
  assert.equal(sheet.unifiedMemory, true);
  assert.equal(sheet.freeMemoryGiB, 21);
});

test('macOS x64 maps sysctl words and reports discrete VRAM and Metal Family support', async () => {
  const { deps } = fakeMachine({
    platform: 'darwin', freeGiB: 10.4,
    commands: [
      fixtureCommand('/usr/sbin/sysctl', X64_SYSCTL_ARGS, 'macos/sysctl-x64.txt'),
      fixtureCommand('system_profiler', PROFILER_ARGS, 'macos/system_profiler-x64.txt'),
    ],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.cpu.flags, ['sse4_2', 'avx', 'avx2', 'fma', 'f16c', 'avx512f', 'avx512_vnni']);
  assert.deepEqual(sheet.gpus, [gpu('AMD Radeon Pro 5500M', 8, 'dedicated')]);
  assert.deepEqual(sheet.gpuBackends, { ...BACKENDS_NA, metal: 'present' });
  assert.equal(sheet.unifiedMemory, false);
  assert.equal(sheet.freeMemoryGiB, 10);
});

test('the four media tools report their versions and try the named Chromium and compiler fallbacks', async () => {
  const { deps } = fakeMachine({
    commands: [
      ['fluidsynth', ['--version'], ok('FluidSynth runtime version 2.4.3\nCopyright (C) 2000-2025\n')],
      ['chromium-browser', ['--version'], ok('Chromium 131.0.6778.85 built on Ubuntu 24.04\n')],
      ['cmake', ['--version'], ok('cmake version 3.31.2\n')],
      ['gcc', ['--version'], ok('gcc (Ubuntu 13.3.0-6ubuntu2) 13.3.0\n')],
    ],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.tools.slice(-4), [
    { name: 'fluidsynth', status: 'present', version: '2.4.3' },
    { name: 'chromium', status: 'present', version: '131.0.6778.85' },
    { name: 'cmake', status: 'present', version: '3.31.2' },
    { name: 'c compiler', status: 'present', version: '13.3.0' },
  ]);
});

test('Windows Chromium uses the first installed browser and highest numeric version folder without running it', async () => {
  const chrome = 'C:\\Fake Programs\\Google\\Chrome\\Application';
  const edge = 'C:\\Fake Programs x86\\Microsoft\\Edge\\Application';
  const env = { pRoGrAmFiLeS: 'C:\\Fake Programs', 'pRoGrAmFiLeS(x86)': 'C:\\Fake Programs x86' };
  const chromeEntries = ['99.0.9.9', '100.0.9.9', '100.0.10.1', '999.0.0', 'Setup'];
  const { deps, calls } = fakeMachine({
    platform: 'win32', env,
    files: { [path.win32.join(chrome, 'chrome.exe')]: '', [path.win32.join(edge, 'msedge.exe')]: '' },
    dirs: {
      [chrome]: chromeEntries,
      ...Object.fromEntries(chromeEntries.map(name => [path.win32.join(chrome, name), []])),
      [edge]: ['199.0.0.1'], [path.win32.join(edge, '199.0.0.1')]: [],
    },
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(tool(sheet, 'chromium'), { name: 'chromium', status: 'present', version: '100.0.10.1' });
  assert.ok(!calls.some(({ cmd }) => /^(chromium|chromium-browser|google-chrome(?:-stable)?|chrome|msedge)$/i.test(commandName(cmd))));
  const absent = specs.computeFingerprint(fakeMachine({ platform: 'win32', env }).deps);
  assert.notEqual(sheet.fingerprint.parts.chromium, absent.parts.chromium);
});

test('macOS reports the compiler stubs absent and never runs them without developer tools', async () => {
  const { deps, calls } = fakeMachine({
    platform: 'darwin',
    resolved: { cc: '/usr/bin/cc', gcc: '/usr/bin/gcc', clang: '/usr/bin/clang' },
    commands: [['xcode-select', ['-p'], { status: 'ok', code: 2, out: '' }]],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(tool(sheet, 'c compiler'), { name: 'c compiler', status: 'absent', version: null });
  assert.ok(calls.some(({ cmd }) => commandName(cmd) === 'xcode-select'));
  assert.ok(!calls.some(({ cmd }) => ['cc', 'gcc', 'clang'].includes(commandName(cmd))));
});

test('ComfyUI picks a complete working folder before the home and Documents folders', async () => {
  const folders = ['/fake/project/ComfyUI', `${LINUX_HOME}/ComfyUI`, `${LINUX_HOME}/Documents/ComfyUI`];
  const { deps } = fakeMachine({
    files: Object.fromEntries(folders.flatMap((dir, i) => [
      [`${dir}/main.py`, ''], [`${dir}/comfyui_version.py`, `__version__ = "0.3.${40 + i}"\n`],
    ])),
    dirs: Object.fromEntries(folders.map(dir => [`${dir}/comfy`, []])),
  });
  assert.deepEqual((await specs.collectSpecs(deps)).comfyui, { status: 'found', via: 'folder', version: '0.3.40' });
});

test('ComfyUI skips an incomplete folder and finds Desktop through an existing basePath', async () => {
  const basePath = `${LINUX_HOME}/FAKE-HOST/ComfyUI Desktop Data`;
  const { deps, calls } = fakeMachine({
    files: { '/fake/project/ComfyUI/main.py': '', [`${LINUX_HOME}/.config/ComfyUI/config.json`]: JSON.stringify({ basePath }) },
    dirs: { [basePath]: [] },
    resolved: { comfy: '/fake/bin/comfy' },
  });
  assert.deepEqual((await specs.collectSpecs(deps)).comfyui, { status: 'found', via: 'desktop app', version: null });
  assert.ok(!calls.some(({ cmd }) => commandName(cmd) === 'comfy'));
});

test('ComfyUI finds comfy-cli on PATH without running it when the Desktop basePath is missing', async () => {
  const { deps, calls } = fakeMachine({
    files: { [`${LINUX_HOME}/.config/ComfyUI/config.json`]: JSON.stringify({ basePath: '/fake/gone' }) },
    resolved: { comfy: '/fake/bin/comfy' },
  });
  assert.deepEqual((await specs.collectSpecs(deps)).comfyui, { status: 'found', via: 'comfy-cli', version: null });
  assert.ok(!calls.some(({ cmd }) => commandName(cmd) === 'comfy'));
});

test('ComfyUI is not found when the folder, Desktop install, and CLI are missing', async () => {
  assert.deepEqual((await specs.collectSpecs(fakeMachine().deps)).comfyui, { status: 'not found', via: null, version: null });
});

test('ComfyUI is not determined when reading a Desktop config is denied', async () => {
  const { deps } = fakeMachine({ unreadable: [`${LINUX_HOME}/.config/ComfyUI/config.json`] });
  assert.deepEqual((await specs.collectSpecs(deps)).comfyui, UNKNOWN_COMFY);
});

test('both sheet files keep planted user, host, home and ComfyUI paths private for Linux and Windows', async t => {
  for (const [platform, flavor, home, desktop] of [
    ['linux', path.posix, LINUX_HOME, `${LINUX_HOME}/.config/ComfyUI/config.json`],
    ['win32', path.win32, WIN_HOME, path.win32.join(WIN_APPDATA, 'ComfyUI', 'config.json')],
  ]) {
    const dir = useProject(t);
    const folder = flavor.join(home, 'Documents', 'ComfyUI');
    const basePath = flavor.join(home, 'FAKE-HOST', 'PRIVATE-DESKTOP-DATA');
    const privacyOptions = {
      cwd: dir, platform, env: { APPDATA: WIN_APPDATA },
      overrides: { cpus: () => [{ model: 'Fake CPU for fakeuser on FAKE-HOST' }] },
    };
    const scenarios = [
      {
        files: { [flavor.join(folder, 'main.py')]: '', [flavor.join(folder, 'comfyui_version.py')]: '__version__ = "0.3.40"\n' },
        dirs: { [flavor.join(folder, 'comfy')]: [] },
        expected: { status: 'found', via: 'folder', version: '0.3.40' },
      },
      {
        files: { [desktop]: JSON.stringify({ basePath }) }, dirs: { [basePath]: [] },
        expected: { status: 'found', via: 'desktop app', version: null },
      },
    ];
    for (const { files, dirs, expected } of scenarios) {
      const { deps } = fakeMachine({ ...privacyOptions, files, dirs });
      const result = await specs.runCli(['collect', '--refresh'], deps);
      assert.equal(result.code, 0, result.err);
      for (const ext of ['md', 'json']) {
        const output = fs.readFileSync(sheetPath(dir, ext), 'utf8');
        for (const token of ['fakeuser', 'FAKE-HOST', WIN_HOME, LINUX_HOME, folder, basePath, 'PRIVATE-DESKTOP-DATA']) {
          assert.ok(!output.toLowerCase().includes(token.toLowerCase()), `${platform} ${expected.via} ${ext}: leaked ${token}`);
        }
      }
      assert.deepEqual(writtenJson(dir).comfyui, expected, platform);
    }
  }
});

test('Markdown renders the new machine facts compactly', async () => {
  const folder = '/fake/project/ComfyUI';
  const { deps } = linuxNvidia({
    files: { [`${folder}/main.py`]: '', [`${folder}/comfyui_version.py`]: '__version__ = "0.3.40"\n' },
    dirs: { [`${folder}/comfy`]: [] },
  });
  const markdown = specs.renderMarkdown(await specs.collectSpecs(deps));
  const lines = markdown.split('\n');
  for (const line of [
    '- CPU: Fake CPU 9000, 4 logical cores; flags: sse4_2, avx, avx2, fma, f16c, avx_vnni',
    '- Memory: 32 GiB (free at collection: 12 GiB; unified with the GPU: no)',
    '- GPU: NVIDIA GeForce RTX 3070 (8 GiB VRAM, dedicated, driver 560.94)',
    '- GPU backends: CUDA present, Vulkan present, ROCm absent, Metal not applicable',
    '- ComfyUI: found (folder, 0.3.40)',
  ]) assert.ok(lines.includes(line), line);
  assert.ok(markdown.length < 2500, `Markdown has ${markdown.length} characters`);
});

test('the legacy fixture has the SHA-256 fingerprint of its ordered schema-3 parts', () => {
  const { schemaVersion, fingerprint: { hash, parts } } = JSON.parse(fixture('old/system-specs-v3.json'));
  assert.equal(schemaVersion, 3);
  assert.deepEqual(Object.keys(parts), KEYS_V3);
  const orderedParts = KEYS_V3.map(key => [key, parts[key]]);
  assert.equal(hash, createHash('sha256').update(JSON.stringify(orderedParts)).digest('hex'));
});

test('readSheet recognizes a valid current sheet', async () => {
  const sheet = await specs.collectSpecs(fakeMachine().deps);
  assert.deepEqual(specs.readSheet(JSON.parse(JSON.stringify(sheet))), { schema: 5, sheet });
  assert.equal(specs.readSheet(null), null);
});

test('readSheet upgrades a valid schema-3 fixture to a renderable view with unknown new fields', () => {
  const old = JSON.parse(fixture('old/system-specs-v3.json'));
  const decoded = specs.readSheet(old);
  assert.equal(decoded?.schema, 3);
  const { sheet } = decoded;
  assert.deepEqual(Object.keys(sheet), SHEET_KEYS);
  assert.deepEqual(sheet.os, old.os);
  assert.deepEqual(sheet.cpu, { ...old.cpu, flags: null });
  assert.equal(sheet.freeMemoryGiB, null);
  assert.equal(sheet.unifiedMemory, false);
  assert.deepEqual(sheet.gpus, old.gpus.map(entry => ({ ...entry, kind: 'not determined', driver: null })));
  assert.deepEqual(sheet.gpuBackends, { cuda: 'not determined', rocm: 'not determined', vulkan: 'not determined', metal: 'not determined' });
  assert.deepEqual(sheet.tools, [...old.tools, ...NEW_TOOLS.map(name => ({ name, status: 'not determined', version: null }))]);
  assert.deepEqual(sheet.comfyui, UNKNOWN_COMFY);
  assert.equal(sheet.addendum, null);
  assert.deepEqual(sheet.fingerprint, old.fingerprint);
  assert.equal(specs.readSheet({ ...old, fingerprint: { ...old.fingerprint, hash: '0'.repeat(64) } }), null);
  const markdown = specs.renderMarkdown(sheet);
  assert.match(markdown, /^# System specs\n/);
  assert.match(markdown, /flags not determined/);
  assert.match(markdown, /^- ComfyUI: not determined$/m);
  assert.ok(markdown.length < 2500, `Markdown has ${markdown.length} characters`);
});

/** A sheet as schema 4 wrote it: the current facts plus the `cline` program, hashed with that schema's key list. */
async function schema4Sheet(deps) {
  const now = await specs.collectSpecs(deps);
  const at = TOOLS_V4.indexOf('cline');
  const tools = now.tools.toSpliced(at, 0, { name: 'cline', status: 'present', version: '3.0.75' });
  const parts = Object.fromEntries(KEYS_V4.map(key => [key, now.fingerprint.parts[key] ?? '0123abcd']));
  const hash = createHash('sha256').update(JSON.stringify(KEYS_V4.map(key => [key, parts[key]]))).digest('hex');
  return { ...now, schemaVersion: 4, tools, fingerprint: { hash, parts } };
}

test('a schema-4 sheet that lists the cline program stays readable, with what it recorded', async () => {
  const old = JSON.parse(JSON.stringify(await schema4Sheet(fakeMachine().deps)));
  assert.deepEqual(specs.readSheet(old), { schema: 4, sheet: old });
  const measured = { ...old, addendum: { by: 'specialist', measuredAt: old.collectedAt, fields: ['tools.cline'] } };
  assert.deepEqual(specs.readSheet(measured)?.sheet.addendum, measured.addendum);
  assert.equal(specs.validateSheet(old), null);
  assert.match(specs.renderMarkdown(specs.readSheet(old).sheet), /\(schema 4\)/);
  assert.equal(specs.readSheet({ ...old, fingerprint: { ...old.fingerprint, hash: '0'.repeat(64) } }), null);
});

test('collect replaces a schema-4 sheet and says which schema it replaced', async t => {
  const dir = useProject(t);
  const old = await schema4Sheet(fakeMachine({ cwd: dir }).deps);
  fs.mkdirSync(path.join(dir, '.agents-universe'));
  fs.writeFileSync(sheetPath(dir, 'json'), `${JSON.stringify(old, null, 2)}\n`);
  fs.writeFileSync(sheetPath(dir, 'md'), specs.renderMarkdown(old));
  const result = await specs.runCli(['collect'], fakeMachine({ cwd: dir }).deps);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /replaced a schema 4 sheet/);
  assert.equal(writtenJson(dir).schemaVersion, 5);
});

test('check refuses the schema-3 fixture with exit 1 and leaves both files untouched', async t => {
  const dir = useProject(t);
  placeOldSheet(dir);
  const { deps, calls } = fakeMachine({ cwd: dir });
  const result = await specs.runCli(['check'], deps);
  assert.equal(result.code, 1);
  assert.match(result.out + result.err, /another format, run collect/);
  assert.deepEqual(calls, []);
  for (const ext of ['json', 'md']) {
    assert.equal(fs.readFileSync(sheetPath(dir, ext), 'utf8'), fixture(`old/system-specs-v3.${ext}`));
  }
});

test('collect replaces the schema-3 fixture and says which schema it replaced', async t => {
  const dir = useProject(t);
  placeOldSheet(dir);
  const result = await specs.runCli(['collect'], fakeMachine({ cwd: dir }).deps);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /replaced a schema 3 sheet/);
  assert.equal(writtenJson(dir).schemaVersion, 5);
  assert.match(writtenMarkdown(dir), /\bschema 5\b/);
});

test('collect refuses a higher schema even with --refresh and preserves both files', async t => {
  const dir = useProject(t);
  placeOldSheet(dir);
  const higher = JSON.stringify({ ...writtenJson(dir), schemaVersion: 6 });
  fs.writeFileSync(sheetPath(dir, 'json'), higher);
  const { deps, calls } = fakeMachine({ cwd: dir });
  const result = await specs.runCli(['collect', '--refresh'], deps);
  assert.equal(result.code, 2);
  assert.match(result.err, /newer|higher/i);
  assert.deepEqual(calls, []);
  assert.equal(fs.readFileSync(sheetPath(dir, 'json'), 'utf8'), higher);
  assert.equal(writtenMarkdown(dir), fixture('old/system-specs-v3.md'));
});

test('the addendum field allowlist is pinned in merge order', () => {
  assert.deepEqual(specs.ADDENDUM_FIELDS, [
    'freeMemoryGiB', 'unifiedMemory', 'cpu.flags', 'gpuBackends.cuda', 'gpuBackends.rocm', 'gpuBackends.vulkan',
    'gpuBackends.metal', 'comfyui', 'gpus', ...TOOLS_V5.map(name => `tools.${name}`),
  ]);
});

test('collect merges unknown addendum fields in allowlist order, names kept values, and preserves the fingerprint', async t => {
  const dir = useProject(t);
  const { deps } = addendumMachine(dir);
  const before = await specs.collectSpecs(deps);
  const result = await collectAddendum(deps, placeAddendum(dir));
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /kept the collector's value: freeMemoryGiB/);
  const after = writtenJson(dir);
  assert.equal(after.freeMemoryGiB, 18);
  assert.deepEqual(after.cpu.flags, ['avx2', 'fma']);
  assert.deepEqual(after.gpuBackends, { ...before.gpuBackends, vulkan: 'present' });
  assert.deepEqual(after.addendum, metadata('cpu.flags', 'gpuBackends.vulkan'));
  assert.deepEqual(after.fingerprint, before.fingerprint);
  assert.deepEqual(specs.validateSheet(after), after);
  const markdown = writtenMarkdown(dir);
  assert.ok(markdown.split('\n').includes(
    `Measured by ${BY} at ${MEASURED_AT} (specialist probe; replaced by the next collection): cpu.flags, gpuBackends.vulkan`,
  ));
  assert.ok(markdown.length < 2500, `Markdown has ${markdown.length} characters`);
});

test('collect can update a reusable sheet with an addendum, and later reuse retains the merged fields', async t => {
  const dir = useProject(t);
  const initial = await specs.runCli(['collect'], addendumMachine(dir).deps);
  assert.equal(initial.code, 0, initial.err);
  const before = writtenJson(dir);
  const { deps, calls } = addendumMachine(dir);
  const merged = await collectAddendum(deps, placeAddendum(dir));
  assert.equal(merged.code, 0, merged.err);
  assert.deepEqual(calls, []);
  const after = writtenJson(dir);
  assert.deepEqual(after.addendum, metadata('cpu.flags', 'gpuBackends.vulkan'));
  assert.deepEqual(after.fingerprint, before.fingerprint);
  const check = await specs.runCli(['check'], deps);
  assert.equal(check.code, 0, check.err);
  const reused = await specs.runCli(['collect'], deps);
  assert.equal(reused.code, 0, reused.err);
  assert.match(reused.out, /reused/);
  assert.deepEqual(calls, []);
  assert.deepEqual(writtenJson(dir), after);
});

test('an addendum with only determined values keeps the previous metadata', async t => {
  const dir = useProject(t);
  const { deps } = addendumMachine(dir);
  const first = await collectAddendum(deps, placeAddendum(dir));
  assert.equal(first.code, 0, first.err);
  const before = writtenJson(dir);
  const second = await collectAddendum(deps, placeAddendum(dir, addendumWith({ freeMemoryGiB: 5 })));
  assert.equal(second.code, 0, second.err);
  assert.match(second.out, /kept the collector's value: freeMemoryGiB/);
  assert.deepEqual(writtenJson(dir), before);
});

test('collect --refresh drops the old addendum when it recollects', async t => {
  const dir = useProject(t);
  const merged = await collectAddendum(addendumMachine(dir).deps, placeAddendum(dir));
  assert.equal(merged.code, 0, merged.err);
  const { deps, calls } = addendumMachine(dir);
  const refreshed = await specs.runCli(['collect', '--refresh'], deps);
  assert.equal(refreshed.code, 0, refreshed.err);
  assert.ok(calls.length > 0);
  const after = writtenJson(dir);
  assert.equal(after.addendum, null);
  assert.equal(after.cpu.flags, null);
  assert.equal(after.gpuBackends.vulkan, 'not determined');
  assert.doesNotMatch(writtenMarkdown(dir), /Measured by/);
});

test('an addendum can fill an undetermined GPU, ComfyUI result, and tool result without changing its fingerprint', async t => {
  const dir = useProject(t);
  const { deps } = fakeMachine({
    cwd: dir,
    commands: [['cmake', ['--version'], timedOut]],
    unreadable: [`${LINUX_HOME}/.config/ComfyUI/config.json`],
  });
  const before = await specs.collectSpecs(deps);
  const gpus = [gpu('Intel Arc A770', 16, 'dedicated', '31.0.101.5590')];
  const comfyui = { status: 'found', via: 'comfy-cli', version: null };
  const cmake = { status: 'present', version: '3.31.2' };
  const addendum = placeAddendum(dir, addendumWith({ 'tools.cmake': cmake, gpus, comfyui }));
  const result = await collectAddendum(deps, addendum);
  assert.equal(result.code, 0, result.err);
  const after = writtenJson(dir);
  assert.deepEqual(after.gpus, gpus);
  assert.deepEqual(after.comfyui, comfyui);
  assert.deepEqual(tool(after, 'cmake'), { name: 'cmake', ...cmake });
  assert.deepEqual(after.addendum, metadata('comfyui', 'gpus', 'tools.cmake'));
  assert.deepEqual(after.fingerprint, before.fingerprint);
});

test('collect --addendum --json prints a merged sheet and writes nothing', async t => {
  const dir = useProject(t);
  const { deps } = addendumMachine(dir);
  const addendum = placeAddendum(dir);
  const result = await collectAddendum(deps, addendum, '--json');
  assert.equal(result.code, 0, result.err);
  const sheet = JSON.parse(result.out);
  assert.deepEqual(sheet.addendum, metadata('cpu.flags', 'gpuBackends.vulkan'));
  assert.deepEqual(sheet.cpu.flags, ['avx2', 'fma']);
  assert.equal(sheet.gpuBackends.vulkan, 'present');
  assert.deepEqual(listing(dir), [addendum]);
});

test('validateSheet rejects invalid addendum metadata', async () => {
  const sheet = await specs.collectSpecs(fakeMachine().deps);
  assert.deepEqual(specs.validateSheet({ ...sheet, addendum: metadata('cpu.flags') })?.addendum, metadata('cpu.flags'));
  for (const addendum of [
    { ...metadata('cpu.flags'), by: '' },
    { ...metadata('cpu.flags'), by: 'x'.repeat(61) },
    { ...metadata('cpu.flags'), measuredAt: 'yesterday' },
    metadata(),
    metadata('cpu.flags', 'cpu.flags'),
    metadata('cpu.model'),
  ]) assert.equal(specs.validateSheet({ ...sheet, addendum }), null, JSON.stringify(addendum));
});

const SENTINEL = 'PRIVATE-ADDENDUM-VALUE';
const addendumJson = ({ format = 'system-specs-addendum/1', by = BY, fields }) => JSON.stringify({ format, by, measuredAt: MEASURED_AT, fields });
const tooManyFields = Object.fromEntries(TOOLS_V4.slice(0, 21).map(name => [`tools.${name}`, { status: 'absent', version: SENTINEL }]));

for (const [reason, makeContents, diagnostic] of [
  ['the file is missing', null, /missing|not found|does not exist|enoent/i],
  ['the file exceeds 64 KB', () => fixture('addendum/valid.json') + ' '.repeat(65536) + SENTINEL, /size|large|64\s*(?:kib|kb)|65536/i],
  ['the file is malformed JSON', () => `{"fields": ${SENTINEL}`, /\bjson\b|syntax/i],
  ['the format is wrong', () => addendumJson({ format: `system-specs-addendum/${SENTINEL}`, fields: { freeMemoryGiB: 5 } }), /\bformat\b/i],
  ['a field name is unknown', () => fixture('addendum/unknown-field.json'), /cpu\.model/],
  ['a field value is invalid', () => fixture('addendum/bad-value.json'), /gpuBackends\.vulkan/],
  ['a list field holds an invalid entry', () => addendumJson({ fields: { 'cpu.flags': [SENTINEL] } }), /cpu\.flags/],
  ['a tool reading carries a version although it is absent', () => addendumJson({ fields: { 'tools.cmake': { status: 'absent', version: SENTINEL } } }), /tools\.cmake/],
  ['a value is itself unknown', () => addendumJson({ by: SENTINEL, fields: { 'cpu.flags': null } }), /invalid --addendum value for cpu\.flags/],
  ['there are more than 20 fields', () => addendumJson({ fields: tooManyFields }), /\b20\b|too many/i],
  ['the fields object is empty', () => addendumJson({ by: SENTINEL, fields: {} }), /\bfields\b/i],
  ['the fields entry is not an object', () => addendumJson({ fields: SENTINEL }), /\bfields\b/i],
]) {
  test(`collect --addendum refuses when ${reason} and writes nothing`, async t => {
    const dir = useProject(t);
    const addendum = makeContents ? placeAddendum(dir, makeContents()) : 'missing.json';
    const before = listing(dir);
    const result = await collectAddendum(addendumMachine(dir).deps, addendum);
    assert.equal(result.code, 2);
    assert.doesNotMatch(result.err, /unknown option/i);
    assert.match(result.err, diagnostic);
    assert.doesNotMatch(result.out + result.err, new RegExp(SENTINEL));
    assert.deepEqual(listing(dir), before);
  });
}

const UNKNOWN_VALUES = [
  ['freeMemoryGiB', null], ['unifiedMemory', null], ['cpu.flags', null], ['gpuBackends.vulkan', 'not determined'],
  ['gpus', [UNKNOWN_GPU]], ['comfyui', UNKNOWN_COMFY], ['tools.cmake', { status: 'not determined', version: null }],
];

for (const [field, value] of UNKNOWN_VALUES) {
  test(`collect --addendum refuses the unknown value of ${field} and keeps earlier provenance`, async t => {
    const dir = useProject(t);
    const { deps } = addendumMachine(dir);
    const first = await collectAddendum(deps, placeAddendum(dir));
    assert.equal(first.code, 0, first.err);
    const before = writtenJson(dir);
    const second = await collectAddendum(deps, placeAddendum(dir, addendumJson({ by: 'subagent-other', fields: { [field]: value } })));
    assert.equal(second.code, 2);
    assert.equal(second.err.trim(), `invalid --addendum value for ${field}`);
    assert.deepEqual(writtenJson(dir), before);
  });
}

test('a tool or shell reading must have a null version unless it is present', async () => {
  const sheet = JSON.parse(JSON.stringify(await specs.collectSpecs(fakeMachine().deps)));
  assert.ok(specs.validateSheet(sheet));
  for (const status of ['absent', 'not determined']) {
    const tools = sheet.tools.map((entry, i) => (i === 0 ? { ...entry, status, version: '9.9.9' } : entry));
    assert.equal(specs.validateSheet({ ...sheet, tools }), null, `tool ${status}`);
    const shells = sheet.shells.map((entry, i) => (i === 0 ? { ...entry, status, version: '9.9.9' } : entry));
    assert.equal(specs.validateSheet({ ...sheet, shells }), null, `shell ${status}`);
  }
  const present = sheet.tools.map((entry, i) => (i === 0 ? { ...entry, status: 'present', version: '9.9.9' } : entry));
  assert.ok(specs.validateSheet({ ...sheet, tools: present }));
});

test('addendum metadata allows at most 20 fields and only in allowlist order', async () => {
  const sheet = await specs.collectSpecs(fakeMachine().deps);
  const accepted = specs.ADDENDUM_FIELDS.slice(0, 20);
  assert.ok(specs.validateSheet({ ...sheet, addendum: metadata(...accepted) }));
  assert.equal(specs.validateSheet({ ...sheet, addendum: metadata(...specs.ADDENDUM_FIELDS.slice(0, 21)) }), null);
  assert.equal(specs.validateSheet({ ...sheet, addendum: metadata('gpuBackends.vulkan', 'cpu.flags') }), null);
  assert.equal(specs.validateSheet({ ...sheet, addendum: metadata(...[...accepted].reverse()) }), null);
});

test('version strings are capped at 32 characters and four parts everywhere', async t => {
  const sheet = JSON.parse(JSON.stringify(await specs.collectSpecs(fakeMachine().deps)));
  const long = '1'.repeat(33);
  const edge = '1'.repeat(32);
  const withTool = version => ({ ...sheet, tools: sheet.tools.map((entry, i) => (i === 0 ? { ...entry, status: 'present', version } : entry)) });
  assert.ok(specs.validateSheet(withTool(edge)));
  assert.equal(specs.validateSheet(withTool(long)), null);
  const withDriver = driver => ({ ...sheet, gpus: [{ ...sheet.gpus[0], driver }] });
  assert.ok(specs.validateSheet(withDriver(edge)));
  assert.equal(specs.validateSheet(withDriver(long)), null);
  const withComfy = version => ({ ...sheet, comfyui: { status: 'found', via: 'folder', version } });
  assert.ok(specs.validateSheet(withComfy('0.3.40.1')));
  assert.ok(specs.validateSheet(withComfy(edge)));
  for (const version of [long, '1.2.3.4.5', '1.'.repeat(5000) + '1']) assert.equal(specs.validateSheet(withComfy(version)), null, version.slice(0, 20));
  const dir = useProject(t);
  for (const version of [long, '1.2.3.4.5']) {
    const result = await collectAddendum(addendumMachine(dir).deps, placeAddendum(dir, addendumJson({ fields: { comfyui: { status: 'found', via: 'folder', version } } })));
    assert.equal(result.code, 2);
    assert.equal(result.err.trim(), 'invalid --addendum value for comfyui');
  }
  const folder = '/fake/project/ComfyUI';
  for (const [text, expected] of [['0.3.40.1', '0.3.40.1'], ['1.2.3.4.5', null], [edge, edge], [long, null]]) {
    const { deps } = fakeMachine({ files: { [`${folder}/main.py`]: '', [`${folder}/comfyui_version.py`]: `__version__ = "${text}"\n` }, dirs: { [`${folder}/comfy`]: [] } });
    const comfyui = (await specs.collectSpecs(deps)).comfyui;
    assert.deepEqual(comfyui, { status: 'found', via: 'folder', version: expected }, text);
    assert.ok(specs.validateSheet(JSON.parse(JSON.stringify(await specs.collectSpecs(deps)))));
  }
});

test('Windows Chromium detection never throws when the directory check is missing or fails', async () => {
  const chrome = 'C:\\Fake Programs\\Google\\Chrome\\Application';
  const env = { ProgramFiles: 'C:\\Fake Programs' };
  const files = { [path.win32.join(chrome, 'chrome.exe')]: '' };
  const dirs = { [chrome]: ['100.0.1.2'], [path.win32.join(chrome, '100.0.1.2')]: [] };
  const expected = { name: 'chromium', status: 'present', version: null };
  for (const [label, isDir] of [['missing', undefined], ['throwing', () => fileError('EIO')]]) {
    const { deps } = fakeMachine({ platform: 'win32', env, files, dirs, overrides: { isDir } });
    assert.deepEqual(tool(await specs.collectSpecs(deps), 'chromium'), expected, label);
  }
});

test('Radeon names written with a trademark mark are dedicated GPUs', async () => {
  const { deps } = fakeMachine({
    platform: 'win32',
    commands: [['powershell', [...PS_ARGS, CIM_SCRIPT], ok('AMD Radeon(TM) RX 6700 XT|31.0.24033.1003\nAMD Radeon(TM) Pro W6800|31.0.24033.1004\nAMD Radeon(TM) Graphics|31.0.24033.1005\n')]],
  });
  const sheet = await specs.collectSpecs(deps);
  assert.deepEqual(sheet.gpus.map(entry => entry.kind), ['dedicated', 'dedicated', 'integrated']);
});

test('the schema-3 view keeps schemaVersion 3 and renders as schema 3', () => {
  const decoded = specs.readSheet(JSON.parse(fixture('old/system-specs-v3.json')));
  assert.equal(decoded.schema, 3);
  assert.equal(decoded.sheet.schemaVersion, 3);
  assert.match(specs.renderMarkdown(decoded.sheet), /\(schema 3\)/);
  assert.equal(specs.readSheet(decoded.sheet), null);
});

test('addendum author, GPU name and field names are scrubbed and never reach the files or the refusal message', async t => {
  const tokens = ['fakeuser', 'FAKE-HOST', LINUX_HOME];
  const leaks = text => tokens.filter(token => text.toLowerCase().includes(token.toLowerCase()));
  const dir = useProject(t);
  const merged = await collectAddendum(addendumMachine(dir).deps, placeAddendum(dir, addendumJson({
    by: `fakeuser@FAKE-HOST ${LINUX_HOME}/probe`,
    fields: { gpus: [gpu(`NVIDIA fakeuser@FAKE-HOST ${LINUX_HOME}/RTX 9000`, 8, 'dedicated')] },
  })));
  assert.equal(merged.code, 0, merged.err);
  assert.equal(writtenJson(dir).addendum.fields[0], 'gpus');
  for (const ext of ['json', 'md']) assert.deepEqual(leaks(fs.readFileSync(sheetPath(dir, ext), 'utf8')), [], ext);
  assert.deepEqual(leaks(merged.out + merged.err), []);
  const refusedDir = useProject(t);
  const refused = await collectAddendum(addendumMachine(refusedDir).deps, placeAddendum(refusedDir, addendumJson({
    fields: { [`${LINUX_HOME}/FAKE-HOST/fakeuser@field`]: 1 },
  })));
  assert.equal(refused.code, 2);
  assert.match(refused.err, /unknown --addendum field/);
  assert.deepEqual(leaks(refused.out + refused.err), []);
  assert.deepEqual(listing(refusedDir), ['measurement.json']);
});

test('a Windows Chromium under a LocalAppData inside the planted home leaves no path in either file', async t => {
  const dir = useProject(t);
  const localAppData = path.win32.join(WIN_HOME, 'AppData', 'Local');
  const app = path.win32.join(localAppData, 'Google', 'Chrome', 'Application');
  const { deps } = fakeMachine({
    cwd: dir, platform: 'win32', env: { LocalAppData: localAppData },
    files: { [path.win32.join(app, 'chrome.exe')]: '' },
    dirs: { [app]: ['120.0.1.2'], [path.win32.join(app, '120.0.1.2')]: [] },
    overrides: { cpus: () => [{ model: 'Fake CPU for fakeuser on FAKE-HOST' }] },
  });
  const result = await specs.runCli(['collect', '--refresh'], deps);
  assert.equal(result.code, 0, result.err);
  assert.deepEqual(tool(writtenJson(dir), 'chromium'), { name: 'chromium', status: 'present', version: '120.0.1.2' });
  for (const ext of ['json', 'md']) {
    const output = fs.readFileSync(sheetPath(dir, ext), 'utf8').toLowerCase();
    for (const token of ['fakeuser', 'FAKE-HOST', WIN_HOME, 'appdata', 'chrome.exe', 'google\\chrome']) assert.ok(!output.includes(token.toLowerCase()), `${ext}: leaked ${token}`);
  }
});

test('collect --addendum refuses a file outside the project and writes nothing', async t => {
  const dir = useProject(t);
  const outside = useProject(t);
  const name = placeAddendum(outside);
  const input = path.relative(dir, path.join(outside, name));
  const result = await collectAddendum(addendumMachine(dir).deps, input);
  assert.equal(result.code, 2);
  assert.doesNotMatch(result.err, /unknown option/i);
  assert.match(result.err, /working folder|outside|inside/i);
  assert.deepEqual(listing(dir), []);
  assert.deepEqual(listing(outside), [name]);
});

test('collect --addendum refuses a symlink even to an input inside the project and writes nothing', async t => {
  const dir = useProject(t);
  const name = placeAddendum(dir);
  const link = 'linked-measurement.json';
  try {
    fs.symlinkSync(name, path.join(dir, link), 'file');
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) throw error;
    t.skip('this Windows account cannot create file symlinks');
    return;
  }
  const before = listing(dir);
  const result = await collectAddendum(addendumMachine(dir).deps, link);
  assert.equal(result.code, 2);
  assert.doesNotMatch(result.err, /unknown option/i);
  assert.match(result.err, /link/i);
  assert.deepEqual(listing(dir), before);
});

test('every runner invocation uses a command, an argument array, and a bounded timeout on every platform', async () => {
  const machines = {
    'linux NVIDIA': () => linuxNvidia(),
    'linux without NVIDIA': () => fakeMachine({
      cpuinfo: 'linux/cpuinfo-x86.txt', files: { [VULKAN_LOADER]: '' },
      commands: [fixtureCommand('lspci', [], 'linux/lspci.txt'), fixtureCommand('rocminfo', [], 'linux/rocminfo.txt')],
    }),
    'windows NVIDIA': () => fakeMachine({
      platform: 'win32',
      commands: [fixtureCommand('nvidia-smi', NVIDIA_ARGS, 'windows/nvidia-smi.txt'), fixtureCommand('pwsh', PS_ARGS, 'windows/pwsh-cpu-flags.txt')],
    }),
    'windows CIM': () => fakeMachine({ platform: 'win32', commands: [fixtureCommand('powershell', [...PS_ARGS, CIM_SCRIPT], 'windows/cim-video.txt')] }),
    'macOS arm64': () => fakeMachine({
      platform: 'darwin', arch: 'arm64',
      commands: [fixtureCommand('/usr/sbin/sysctl', ARM_SYSCTL_ARGS, 'macos/sysctl-arm.txt'), fixtureCommand('system_profiler', PROFILER_ARGS, 'macos/system_profiler-arm.txt')],
    }),
    'macOS x64': () => fakeMachine({
      platform: 'darwin',
      commands: [fixtureCommand('/usr/sbin/sysctl', X64_SYSCTL_ARGS, 'macos/sysctl-x64.txt'), fixtureCommand('system_profiler', PROFILER_ARGS, 'macos/system_profiler-x64.txt')],
    }),
  };
  for (const [label, make] of Object.entries(machines)) {
    const { deps, calls } = make();
    await specs.collectSpecs(deps, { budgetMs: 1500 });
    assert.ok(calls.length > 0, label);
    for (const { cmd, args, options } of calls) {
      assert.equal(typeof cmd, 'string', label);
      // Only a macOS app-bundle binary ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome") may hold spaces; any other
      // command with whitespace or a shell character would be a shell string.
      assert.doesNotMatch(cmd, /[;&|$`<>"']/, `${label}: ${cmd}`);
      if (!/^\/Applications\/[^/]+\.app\/Contents\/MacOS\/[^/]+$/.test(cmd)) assert.doesNotMatch(cmd, /\s/, `${label}: ${cmd}`);
      assert.ok(Array.isArray(args) && args.every(arg => typeof arg === 'string'), `${label}: ${cmd}`);
      assert.ok(options.timeoutMs > 0 && options.timeoutMs <= 1500, `${label}: ${cmd}`);
    }
  }
});

test('the collector source imports no HTTP or network module and calls no fetch', () => {
  const source = fs.readFileSync(new URL('../../registry/skills/system-specs/scripts/specs.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:(?:https?|net)\b|\bfetch\s*\(/);
  assert.doesNotMatch(source, /(?:(?:from|import)\s*|(?:import|require)\s*\(\s*)['"](?:https?|net)['"]/);
});

// Plan 053, detection decided 2026-12-11 ("B with A"): a ComfyUI folder the user names (collect --comfyui, or COMFYUI_PATH the
// user set), recorded as via "named folder" with no path in the sheet, plus folders whose name starts with "ComfyUI" and the
// portable layout in the three usual places (via "folder"). The schema number stays 4.
const NAMED = '/opt/fake-tools/ComfyUI_custom';
const comfyFiles = (folder, version = '0.48.2') => ({
  files: { [`${folder}/main.py`]: '', [`${folder}/comfyui_version.py`]: `__version__ = "${version}"\n` },
  dirs: { [`${folder}/comfy`]: [] },
});
const merge = (...parts) => ({ files: Object.assign({}, ...parts.map(p => p.files)), dirs: Object.assign({}, ...parts.map(p => p.dirs)) });
const NAMED_FOUND = { status: 'found', via: 'named folder', version: '0.48.2' };

test('N1. collect --comfyui finds a folder with another name, records via "named folder" with its version, and writes no path', async t => {
  const dir = useProject(t);
  const { deps } = fakeMachine({ cwd: dir, ...comfyFiles(NAMED) });
  const result = await specs.runCli(['collect', '--comfyui', NAMED], deps);
  assert.equal(result.code, 0, result.err);
  assert.deepEqual(writtenJson(dir).comfyui, NAMED_FOUND);
  assert.ok(writtenMarkdown(dir).split('\n').includes('- ComfyUI: found (named folder, 0.48.2)'));
  for (const ext of ['md', 'json']) {
    const text = fs.readFileSync(sheetPath(dir, ext), 'utf8');
    for (const token of [NAMED, 'fake-tools', 'ComfyUI_custom']) assert.ok(!text.includes(token), `${ext}: leaked ${token}`);
  }
  assert.ok(!`${result.out}${result.err}`.includes('fake-tools'), 'the output line names no path');
});

test('N2. collect --comfyui refuses a folder that is not ComfyUI, writes nothing, and names no path', async t => {
  for (const [name, layout] of [
    ['missing', { files: {}, dirs: {} }],
    ['no main.py', { files: {}, dirs: { [`${NAMED}/comfy`]: [] } }],
    ['no comfy folder', { files: { [`${NAMED}/main.py`]: '' }, dirs: {} }],
  ]) {
    const dir = useProject(t);
    const { deps } = fakeMachine({ cwd: dir, ...layout });
    const result = await specs.runCli(['collect', '--comfyui', NAMED], deps);
    assert.equal(result.code, 2, name);
    assert.match(result.err, /--comfyui/, name);
    assert.ok(!result.err.includes('fake-tools') && !result.out.includes('fake-tools'), `${name}: no path`);
    assert.ok(!fs.existsSync(sheetPath(dir, 'json')), `${name}: nothing written`);
  }
  const usage = await specs.runCli(['collect', '--comfyui'], fakeMachine().deps);
  assert.equal(usage.code, 2);
  assert.match(usage.err, /--comfyui needs a value/);
  const onCheck = await specs.runCli(['check', '--comfyui', NAMED], fakeMachine().deps);
  assert.equal(onCheck.code, 2, 'check takes no --comfyui');
});

test('N3. COMFYUI_PATH set by the user is honoured; one that holds no ComfyUI is ignored with a note and the usual places are searched', async t => {
  const found = await specs.collectSpecs(fakeMachine({ env: { COMFYUI_PATH: NAMED }, ...comfyFiles(NAMED) }).deps);
  assert.deepEqual(found.comfyui, NAMED_FOUND);
  const usual = `${LINUX_HOME}/ComfyUI`;
  const dir = useProject(t);
  const { deps } = fakeMachine({ cwd: dir, env: { COMFYUI_PATH: NAMED }, ...comfyFiles(usual, '0.47.0') });
  const result = await specs.runCli(['collect'], deps);
  assert.equal(result.code, 0, result.err);
  assert.deepEqual(writtenJson(dir).comfyui, { status: 'found', via: 'folder', version: '0.47.0' });
  assert.match(result.out, /COMFYUI_PATH holds no ComfyUI folder, so it was ignored/);
  assert.ok(!result.out.includes('fake-tools'), 'the note names no path');
  const none = await specs.collectSpecs(fakeMachine({ env: { COMFYUI_PATH: NAMED } }).deps);
  assert.deepEqual(none.comfyui, { status: 'not found', via: null, version: null });
});

test('N4. --comfyui wins over COMFYUI_PATH, and a named folder wins over the usual places', async t => {
  const other = '/opt/fake-tools/ComfyUI_other';
  const dir = useProject(t);
  const { deps } = fakeMachine({ cwd: dir, env: { COMFYUI_PATH: other }, ...merge(comfyFiles(NAMED), comfyFiles(other, '0.40.0'), comfyFiles(`${LINUX_HOME}/ComfyUI`, '0.47.0')) });
  assert.equal((await specs.runCli(['collect', '--comfyui', NAMED], deps)).code, 0);
  assert.deepEqual(writtenJson(dir).comfyui, NAMED_FOUND);
  const viaEnv = await specs.collectSpecs(fakeMachine({ env: { COMFYUI_PATH: other }, ...merge(comfyFiles(other, '0.40.0'), comfyFiles(`${LINUX_HOME}/ComfyUI`, '0.47.0')) }).deps);
  assert.deepEqual(viaEnv.comfyui, { status: 'found', via: 'named folder', version: '0.40.0' });
});

test('N5. --comfyui collects again even when the sheet is reusable, and a later plain collect reuses the named-folder result', async t => {
  const dir = useProject(t);
  const plain = fakeMachine({ cwd: dir }).deps;
  assert.equal((await specs.runCli(['collect'], plain)).code, 0);
  assert.deepEqual(writtenJson(dir).comfyui, { status: 'not found', via: null, version: null });
  const named = fakeMachine({ cwd: dir, ...comfyFiles(NAMED) }).deps;
  const again = await specs.runCli(['collect', '--comfyui', NAMED], named);
  assert.equal(again.code, 0, again.err);
  assert.doesNotMatch(again.out, /reused/);
  assert.deepEqual(writtenJson(dir).comfyui, NAMED_FOUND);
  const reuse = await specs.runCli(['collect'], fakeMachine({ cwd: dir }).deps);
  assert.match(reuse.out, /reused/);
  assert.deepEqual(writtenJson(dir).comfyui, NAMED_FOUND);
});

test('N6. A: a folder whose name starts with "ComfyUI", or the portable layout, in the three usual places is found as via "folder"', async () => {
  const exp = `${LINUX_HOME}/ComfyUI_custom`;
  const found = await specs.collectSpecs(fakeMachine({ ...comfyFiles(exp), dirs: { ...comfyFiles(exp).dirs, [LINUX_HOME]: ['ComfyUI_custom', 'Documents'] } }).deps);
  assert.deepEqual(found.comfyui, { status: 'found', via: 'folder', version: '0.48.2' });
  const portable = `${LINUX_HOME}/Documents/ComfyUI_windows_portable/ComfyUI`;
  const p = comfyFiles(portable, '0.46.0');
  const viaPortable = await specs.collectSpecs(fakeMachine({ files: p.files, dirs: { ...p.dirs, [`${LINUX_HOME}/Documents`]: ['ComfyUI_windows_portable'] } }).deps);
  assert.deepEqual(viaPortable.comfyui, { status: 'found', via: 'folder', version: '0.46.0' });
  const inWork = comfyFiles('/fake/project/ComfyUI-0.45', '0.45.0');
  const viaWork = await specs.collectSpecs(fakeMachine({ files: inWork.files, dirs: { ...inWork.dirs, '/fake/project': ['ComfyUI-0.45'] } }).deps);
  assert.deepEqual(viaWork.comfyui, { status: 'found', via: 'folder', version: '0.45.0' }, 'the working folder is the first of the three places');
});

test('N7. A keeps the exact name first, takes prefixed names in sorted order, and never matches a folder without main.py and comfy', async () => {
  const exact = `${LINUX_HOME}/Documents/ComfyUI`;
  const both = merge(comfyFiles(exact, '0.47.0'), comfyFiles(`${LINUX_HOME}/ComfyUI_custom`));
  const exactFirst = await specs.collectSpecs(fakeMachine({ files: both.files, dirs: { ...both.dirs, [LINUX_HOME]: ['ComfyUI_custom', 'Documents'] } }).deps);
  assert.deepEqual(exactFirst.comfyui, { status: 'found', via: 'folder', version: '0.47.0' }, 'the exact name, even in a later place, wins');
  const sorted = merge(comfyFiles(`${LINUX_HOME}/ComfyUI_b`, '0.2.0'), comfyFiles(`${LINUX_HOME}/ComfyUI_a`, '0.1.0'));
  const first = await specs.collectSpecs(fakeMachine({ files: sorted.files, dirs: { ...sorted.dirs, [LINUX_HOME]: ['ComfyUI_b', 'ComfyUI_a'] } }).deps);
  assert.equal(first.comfyui.version, '0.1.0');
  const manager = await specs.collectSpecs(fakeMachine({
    files: { [`${LINUX_HOME}/ComfyUI-Manager/__init__.py`]: '', [`${LINUX_HOME}/comfyui-lower/main.py`]: '' },
    dirs: { [LINUX_HOME]: ['ComfyUI-Manager', 'comfyui-lower'], [`${LINUX_HOME}/ComfyUI-Manager`]: [], [`${LINUX_HOME}/comfyui-lower/comfy`]: [] },
  }).deps);
  assert.deepEqual(manager.comfyui, { status: 'not found', via: null, version: null }, 'a custom node folder or another case is not ComfyUI');
  const denied = await specs.collectSpecs(fakeMachine({ overrides: { readDir: () => fileError('EACCES') } }).deps);
  assert.deepEqual(denied.comfyui, { status: 'not found', via: null, version: null }, 'an unreadable place is skipped, not "not determined"');
});

test('N8. the sheet keeps its schema: "named folder" may carry a version, and any via value outside the list is refused (what an older reader relies on)', async () => {
  const sheet = await specs.collectSpecs(fakeMachine().deps);
  assert.equal(sheet.schemaVersion, 5);
  const withComfy = comfyui => JSON.parse(JSON.stringify({ ...sheet, comfyui }));
  assert.ok(specs.validateSheet(withComfy(NAMED_FOUND)));
  assert.ok(specs.validateSheet(withComfy({ status: 'found', via: 'named folder', version: null })));
  assert.equal(specs.readSheet(withComfy(NAMED_FOUND))?.schema, 5);
  for (const comfyui of [
    { status: 'found', via: 'named folder', version: '1.2.3.4.5' },
    { status: 'found', via: 'future via', version: null },
    { status: 'found', via: 'Named folder', version: null },
    { status: 'found', via: 'desktop app', version: '0.48.2' },
  ]) {
    assert.equal(specs.validateSheet(withComfy(comfyui)), null, JSON.stringify(comfyui));
    assert.equal(specs.readSheet(withComfy(comfyui)), null, JSON.stringify(comfyui));
  }
});

test('N9. an addendum cannot record a named folder: only collect checks a folder the user names', async t => {
  const dir = useProject(t);
  const result = await collectAddendum(addendumMachine(dir).deps, placeAddendum(dir, addendumWith({ comfyui: NAMED_FOUND })));
  assert.equal(result.code, 2);
  assert.equal(result.err.trim(), 'invalid --addendum value for comfyui');
});

test('N11. no malformed argument echoes a folder: --comfyui=<folder>, a stray path piece, an unknown option with a value', async () => {
  for (const argv of [['collect', `--comfyui=${NAMED}`], ['collect', '--comfyui', NAMED, 'fake-tools/rest'], ['collect', `--oops=${NAMED}`]]) {
    const result = await specs.runCli(argv, fakeMachine({ ...comfyFiles(NAMED) }).deps);
    assert.equal(result.code, 2, argv.join(' '));
    for (const token of ['fake-tools', 'ComfyUI_custom', 'rest']) assert.ok(!`${result.out}${result.err}`.includes(token), `${argv.join(' ')}: ${result.err}`);
  }
  const whitespace = await specs.runCli(['collect', '--comfyui', '   '], fakeMachine().deps);
  assert.equal(whitespace.code, 2);
  assert.match(whitespace.err, /--comfyui needs a value/);
});

test('N12. an unreadable version file keeps a folder the user named, or a prefixed folder, as found with no version; the exact name keeps "not determined" as before', async () => {
  const named = await specs.collectSpecs(fakeMachine({ ...comfyFiles(NAMED), unreadable: [`${NAMED}/comfyui_version.py`], env: { COMFYUI_PATH: NAMED } }).deps);
  assert.deepEqual(named.comfyui, { status: 'found', via: 'named folder', version: null });
  const pre = `${LINUX_HOME}/ComfyUI_custom`;
  const p = comfyFiles(pre);
  const prefixed = await specs.collectSpecs(fakeMachine({ files: p.files, dirs: { ...p.dirs, [LINUX_HOME]: ['ComfyUI_custom'] }, unreadable: [`${pre}/comfyui_version.py`] }).deps);
  assert.deepEqual(prefixed.comfyui, { status: 'found', via: 'folder', version: null });
  const exact = comfyFiles(`${LINUX_HOME}/ComfyUI`);
  const before = await specs.collectSpecs(fakeMachine({ ...exact, unreadable: [`${LINUX_HOME}/ComfyUI/comfyui_version.py`] }).deps);
  assert.equal(before.comfyui.status, 'not determined');
});

test('N13. collect --comfyui records the reading it checked: a folder gone before the collection does not fall through to another source', async t => {
  const dir = useProject(t);
  let checks = 0;
  const { deps } = fakeMachine({ cwd: dir, ...comfyFiles(NAMED), resolved: { comfy: '/usr/bin/comfy' } });
  const isFile = deps.isFile;
  deps.isFile = file => (file === `${NAMED}/main.py` ? ++checks === 1 : isFile(file));
  const result = await specs.runCli(['collect', '--comfyui', NAMED], deps);
  assert.equal(result.code, 0, result.err);
  assert.equal(checks, 1, 'the folder is checked once');
  assert.deepEqual(writtenJson(dir).comfyui, NAMED_FOUND);
});

test('N10. the help names --comfyui and COMFYUI_PATH', async () => {
  const help = (await specs.runCli(['help'], fakeMachine().deps)).out;
  assert.match(help, /--comfyui <folder>/);
  assert.match(help, /COMFYUI_PATH/);
});
