import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as specs from '../../registry/skills/system-specs/scripts/specs.mjs';
import * as probe from '../../registry/skills/creative-tech-triage/scripts/probe-extra.mjs';
import {
  GiB, LEAK, listing, makeDeps, ok, readJson, sheetPath, useDir, writeJson,
} from '../fixtures/creative-tech-triage/helpers.mjs';

const UNKNOWN_FIELDS = 'freeMemoryGiB,unifiedMemory,cpu.flags,gpuBackends.vulkan,tools.fluidsynth';
const CPUINFO = 'processor\t: 0\nflags\t\t: fpu vme avx avx2 fma notaflag\nprocessor\t: 1\nflags\t\t: sse4_2\n';

/** The cpu-only sheet with five readings turned back to unknown, written into `dir`. */
function unknownSheet(dir, mutate = () => {}) {
  const sheet = readJson(sheetPath('cpu-only-16'));
  sheet.freeMemoryGiB = null;
  sheet.unifiedMemory = null;
  sheet.cpu.flags = null;
  sheet.gpuBackends.vulkan = 'not determined';
  sheet.tools.find(x => x.name === 'fluidsynth').status = 'not determined';
  mutate(sheet);
  return writeJson(dir, 'sheet.json', sheet);
}

const realText = file => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };

const linuxOver = (extra = {}) => ({
  platform: 'linux', arch: 'x64', freemem: () => 12.4 * GiB,
  readText: file => (file === '/proc/cpuinfo' ? CPUINFO : realText(file)),
  readDir: dir => { if (dir === '/usr/lib/x86_64-linux-gnu') return ['libc.so.6', 'libvulkan.so.1']; throw Object.assign(new Error('x'), { code: 'ENOENT' }); },
  resolve: cmd => (cmd === 'fluidsynth' ? '/usr/bin/fluidsynth' : null),
  run: async (cmd, args) => (cmd === '/usr/bin/fluidsynth' && args[0] === '--version' ? ok('FluidSynth runtime version 2.3.4\n') : { status: 'missing', code: null, out: '' }),
  ...extra,
});

const args = (sheet, fields = UNKNOWN_FIELDS, out = 'media/specs/specs-addendum.json') => ['--sheet', sheet, '--fields', fields, '--by', 'sound-designer', '--out', out];

test('probe-extra measures the unknown fields and writes an addendum in the exact format', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps, calls } = makeDeps(cwd, linuxOver());
  const run = await probe.runCli(args(sheet), deps);
  assert.equal(run.code, 0, run.err);
  const file = path.join(cwd, 'media', 'specs', 'specs-addendum.json');
  const addendum = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(addendum, {
    format: 'system-specs-addendum/1', by: 'sound-designer', measuredAt: '2026-11-29T12:00:00Z',
    fields: {
      freeMemoryGiB: 12, unifiedMemory: false, 'cpu.flags': ['avx', 'avx2', 'fma'],
      'tools.fluidsynth': { status: 'present', version: '2.3.4' },
    },
  });
  assert.match(run.err, /gpuBackends\.vulkan/);
  assert.deepEqual(Object.keys(addendum.fields), specs.ADDENDUM_FIELDS.filter(f => f in addendum.fields), 'allowlist order');
  assert.match(run.out, /addendum written: media\/specs\/specs-addendum\.json/);
  assert.match(run.out, /system-specs collect --addendum media\/specs\/specs-addendum\.json/);
  assert.equal(calls.run.length, 1);
  assert.deepEqual(calls.run[0].slice(0, 2), ['/usr/bin/fluidsynth', ['--version']]);
  assert.ok(calls.run.every(([, a, o]) => Array.isArray(a) && o.timeoutMs <= 5000));
  assert.equal(calls.fetch.length + calls.download.length, 0);
});

/** A minimal system-specs collector on fake dependencies whose cwd is the temporary folder. */
function specsMachine(cwd) {
  const missing = () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); };
  return {
    platform: 'linux', arch: 'x64', release: '6.8.0-48-generic', osVersion: 'Fake OS',
    cpus: () => Array.from({ length: 4 }, () => ({ model: 'Fake CPU 9000' })), totalmem: () => 16 * GiB, freemem: () => undefined,
    freeBytes: () => 100 * GiB, constrainedMemory: () => 0, cwd: () => cwd, homedir: () => '/home/fakeuser', username: () => 'fakeuser',
    hostname: () => 'FAKE-HOST', env: { PATH: '/fake/bin' }, now: () => Date.parse('2026-11-29T13:00:00Z'), monotonic: () => 0, concurrency: 4,
    resolve: () => null, statFile: missing,
    readFile: file => { if (file === '/etc/os-release') return 'PRETTY_NAME="Ubuntu 24.04.1 LTS"\n'; if (file.startsWith(cwd)) return fs.readFileSync(file, 'utf8'); return missing(); },
    readDir: missing, isFile: file => file === '/usr/lib/x86_64-linux-gnu/libvulkan.so.1', isDir: () => false,
    run: async () => ({ status: 'missing', code: null, out: '' }),
  };
}

test('system-specs accepts the written addendum and merges the readings the collector left unknown', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps } = makeDeps(cwd, linuxOver());
  assert.equal((await probe.runCli(args(sheet), deps)).code, 0);
  const merged = await specs.runCli(['collect', '--addendum', 'media/specs/specs-addendum.json', '--json'], specsMachine(cwd));
  assert.equal(merged.code, 0, merged.err);
  const out = JSON.parse(merged.out);
  assert.deepEqual(out.addendum.fields, ['freeMemoryGiB', 'cpu.flags']);
  assert.equal(out.addendum.by, 'sound-designer');
  assert.equal(out.freeMemoryGiB, 12);
  assert.deepEqual(out.cpu.flags, ['avx', 'avx2', 'fma']);
  assert.equal(out.gpuBackends.vulkan, 'not determined');
  assert.ok(specs.readSheet(out));
});

test('only the listed fields that the sheet holds as unknown are measured and written', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps, calls } = makeDeps(cwd, linuxOver());
  const run = await probe.runCli(args(sheet, 'freeMemoryGiB,gpuBackends.cuda,tools.ffmpeg,cpu.flags'), deps);
  assert.equal(run.code, 0, run.err);
  const addendum = JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8'));
  assert.deepEqual(Object.keys(addendum.fields), ['freeMemoryGiB', 'cpu.flags']);
  assert.match(run.out, /already known in the sheet, not probed: gpuBackends\.cuda, tools\.ffmpeg/);
  assert.equal(calls.run.length, 0, 'a known tool is not run');
});

test('a reading that stays unknown is not written, and with nothing determined no file is written (exit 1)', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps } = makeDeps(cwd, linuxOver({
    freemem: () => 0, readText: file => (file === '/proc/cpuinfo' ? null : realText(file)), readDir: () => [], resolve: () => '/usr/bin/fluidsynth',
    run: async () => ({ status: 'timeout', code: null, out: '' }),
  }));
  const run = await probe.runCli(args(sheet, 'freeMemoryGiB,cpu.flags,tools.fluidsynth'), deps);
  assert.equal(run.code, 1);
  assert.match(run.err, /nothing could be determined; still not determined: freeMemoryGiB, cpu\.flags, tools\.fluidsynth/);
  assert.ok(!fs.existsSync(path.join(cwd, 'media')));
});

test('a tool that is not on the PATH is absent, and the lookup starts no process', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps, calls } = makeDeps(cwd, linuxOver({ resolve: () => null }));
  assert.equal((await probe.runCli(args(sheet, 'tools.fluidsynth'), deps)).code, 0);
  const addendum = JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8'));
  assert.deepEqual(addendum.fields, { 'tools.fluidsynth': { status: 'absent', version: null } });
  assert.equal(calls.run.length, 0);
});

test('Linux: no loader file in the standard folders leaves the backend out, never absent (WSL and NixOS keep it elsewhere)', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd, s => { s.gpuBackends.cuda = 'not determined'; s.gpuBackends.vulkan = 'not determined'; s.gpuBackends.rocm = 'not determined'; });
  const { deps } = makeDeps(cwd, { platform: 'linux', arch: 'x64', isFile: () => false, isDir: () => false, readdir: () => [] });
  const ran = await probe.runCli(args(sheet, 'gpuBackends.cuda,gpuBackends.vulkan,gpuBackends.rocm'), deps);
  assert.ok([0, 1].includes(ran.code), ran.err);
  const file = path.join(cwd, 'media', 'specs', 'specs-addendum.json');
  const fields = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).fields : {};
  for (const key of ['gpuBackends.cuda', 'gpuBackends.vulkan', 'gpuBackends.rocm']) assert.equal(key in fields, false, key);
  assert.match(ran.err, /left out/);
});

test('Windows: loaders are looked up by file presence, and a browser is never started', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd, s => {
    s.gpuBackends.cuda = 'not determined';
    s.tools.find(x => x.name === 'chromium').status = 'not determined';
  });
  const files = new Set([path.win32.join('C:\\Windows', 'System32', 'nvcuda.dll')]);
  const { deps, calls } = makeDeps(cwd, {
    platform: 'win32', arch: 'x64', env: { SystemRoot: 'C:\\Windows' }, isFile: f => files.has(f),
    resolve: () => 'C:\\Program Files\\Google\\Chrome\\chrome.exe',
  });
  const ran = await probe.runCli(args(sheet, 'gpuBackends.cuda,gpuBackends.vulkan,tools.chromium'), deps);
  assert.equal(ran.code, 0, ran.err);
  const addendum = JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8'));
  assert.deepEqual(addendum.fields, { 'gpuBackends.vulkan': 'absent' });
  assert.match(ran.err, /gpuBackends\.cuda/);
  assert.match(ran.out, /still not determined: .*tools\.chromium/);
  assert.equal(calls.run.length, 0);
});

test('macOS on Apple silicon: unified memory, Metal and the flags from sysctl through an argument array', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd, s => { s.gpuBackends.metal = 'not determined'; });
  const sysctl = ['hw.optional.AdvSIMD: 1', 'hw.optional.arm.FEAT_DotProd: 1', 'hw.optional.arm.FEAT_I8MM: 0', 'hw.optional.arm.FEAT_BF16: 1'].join('\n');
  const { deps, calls } = makeDeps(cwd, {
    platform: 'darwin', arch: 'arm64', freemem: () => 6.2 * GiB,
    run: async (cmd, a) => (cmd === '/usr/sbin/sysctl' ? ok(sysctl) : { status: 'missing', code: null, out: '' }),
  });
  const run = await probe.runCli(args(sheet, 'unifiedMemory,gpuBackends.metal,cpu.flags,freeMemoryGiB'), deps);
  assert.equal(run.code, 0, run.err);
  const { fields } = JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8'));
  assert.deepEqual(fields, { freeMemoryGiB: 6, unifiedMemory: true, 'cpu.flags': ['neon', 'dotprod', 'bf16'], 'gpuBackends.metal': 'present' });
  assert.deepEqual(calls.run[0].slice(0, 2), ['/usr/sbin/sysctl', ['hw.optional.AdvSIMD', 'hw.optional.arm.FEAT_DotProd', 'hw.optional.arm.FEAT_I8MM', 'hw.optional.arm.FEAT_BF16']]);
});

test('privacy: no user name, host name, home folder or path reaches the file or the output', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps } = makeDeps(cwd, linuxOver({
    homedir: () => 'C:\\Users\\sentinelname', username: () => 'sentinelname', hostname: () => 'SENTINELHOST',
    env: { PATH: '/fake/bin', USERNAME: 'sentinelname', COMPUTERNAME: 'SENTINELHOST' },
  }));
  const run = await probe.runCli(['--sheet', sheet, '--fields', UNKNOWN_FIELDS, '--by', 'designer sentinelname C:\\Users\\sentinelname\\notes', '--out', 'media/specs/specs-addendum.json'], deps);
  assert.equal(run.code, 0, run.err);
  const text = fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8');
  for (const value of [text, run.out, run.err]) {
    assert.doesNotMatch(value, LEAK);
    assert.ok(!value.includes(cwd));
  }
  assert.equal(JSON.parse(text).by, 'designer <user> <path>');
});

test('the sheet is never written, and an existing addendum written by the probe is replaced', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const before = fs.readFileSync(sheet, 'utf8');
  const { deps } = makeDeps(cwd, linuxOver());
  assert.equal((await probe.runCli(args(sheet), deps)).code, 0);
  assert.equal((await probe.runCli(args(sheet, 'freeMemoryGiB'), deps)).code, 0);
  assert.equal(fs.readFileSync(sheet, 'utf8'), before);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8')).fields), ['freeMemoryGiB']);
  assert.deepEqual(listing(cwd).filter(p => p.endsWith('.tmp')), []);
});

test('refusals: a file it did not write, a path outside the folder, a link, a wrong extension (exit 2, nothing written)', async t => {
  const cwd = useDir(t);
  const outside = useDir(t, 'cts-out-');
  const sheet = unknownSheet(cwd);
  const { deps, calls } = makeDeps(cwd, linuxOver());
  fs.writeFileSync(path.join(cwd, 'mine.json'), '{"mine": true}\n');
  for (const out of ['mine.json', '../escape.json', path.join(outside, 'x.json'), 'addendum.txt', '.']) {
    const run = await probe.runCli(args(sheet, UNKNOWN_FIELDS, out), deps);
    assert.equal(run.code, 2, out);
    assert.doesNotMatch(run.err, LEAK);
  }
  assert.equal(fs.readFileSync(path.join(cwd, 'mine.json'), 'utf8'), '{"mine": true}\n');
  assert.deepEqual(fs.readdirSync(outside), []);
  try { fs.symlinkSync(outside, path.join(cwd, 'linked'), 'junction'); } catch { /* no link here */ }
  if (fs.existsSync(path.join(cwd, 'linked'))) {
    assert.equal((await probe.runCli(args(sheet, UNKNOWN_FIELDS, 'linked/x.json'), deps)).code, 2);
    assert.deepEqual(fs.readdirSync(outside), []);
  }
  assert.equal(calls.run.length, 0, 'refused before any probe');
});

test('usage errors: unknown or unprobeable fields and missing options exit 2', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd);
  const { deps } = makeDeps(cwd, linuxOver());
  for (const argv of [args(sheet, 'comfyui'), args(sheet, 'gpus'), args(sheet, 'nonsense'), args(sheet, 'tools.nonsense'), ['--sheet', sheet], [], args(sheet, '')]) {
    assert.equal((await probe.runCli(argv, deps)).code, 2, argv.join(' '));
  }
  assert.ok(!fs.existsSync(path.join(cwd, 'media')));
});

test('an unreadable sheet exits 1 and a CRLF sheet is read', async t => {
  const cwd = useDir(t);
  const { deps } = makeDeps(cwd, linuxOver());
  fs.writeFileSync(path.join(cwd, 'bad.json'), '{ no');
  assert.equal((await probe.runCli(args(path.join(cwd, 'bad.json')), deps)).code, 1);
  const crlf = path.join(cwd, 'crlf.json');
  fs.writeFileSync(crlf, fs.readFileSync(unknownSheet(cwd), 'utf8').replace(/\n/g, '\r\n'));
  assert.equal((await probe.runCli(args(crlf), deps)).code, 0);
});

// ------------------------------------------------------------------------------------------------ review findings regressions

test('parses versions from stderr-only output (r.out), honours needVersion stubs and per-probe timeoutMs', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd, s => {
    s.tools.find(x => x.name === 'java').status = 'not determined';
    s.tools.find(x => x.name === 'python').status = 'not determined';
    s.tools.find(x => x.name === 'aws').status = 'not determined';
  });
  const { deps, calls } = makeDeps(cwd, linuxOver({
    resolve: cmd => (['java', 'python', 'aws'].includes(cmd) ? `/usr/bin/${cmd}` : null),
    run: async cmd => {
      if (cmd === '/usr/bin/java') return { status: 'ok', code: 0, stdout: '', out: '\nopenjdk version "21.0.2"\n' };
      if (cmd === '/usr/bin/python') return { status: 'ok', code: 0, stdout: 'Python was not found', out: 'Python was not found' };
      if (cmd === '/usr/bin/aws') return ok('aws-cli/2.15.0 Python/3.11.6\n');
      return { status: 'missing', code: null, out: '' };
    },
  }));
  const res = await probe.runCli(args(sheet, 'tools.java,tools.python,tools.aws'), deps);
  assert.equal(res.code, 0, res.err);
  const { fields } = JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8'));
  assert.deepEqual(fields['tools.java'], { status: 'present', version: '21.0.2' });
  assert.deepEqual(fields['tools.python'], { status: 'absent', version: null });
  assert.deepEqual(fields['tools.aws'], { status: 'present', version: '2.15.0' });
  const awsCall = calls.run.find(([cmd]) => cmd === '/usr/bin/aws');
  assert.equal(awsCall[2].timeoutMs, 12000);
});

test('refuses more than 20 fields with exit 2 and leaves /opt/rocm out with explanation on stderr', async t => {
  const cwd = useDir(t);
  const sheet = unknownSheet(cwd, s => { s.gpuBackends.rocm = 'not determined'; });
  const { deps, calls } = makeDeps(cwd, linuxOver({ isDir: d => d === '/opt/rocm' }));
  const twentyOne = specs.ADDENDUM_FIELDS.filter(f => f !== 'comfyui' && f !== 'gpus').slice(0, 21).join(',');
  const tooMany = await probe.runCli(args(sheet, twentyOne), deps);
  assert.equal(tooMany.code, 2);
  assert.equal(calls.run.length, 0);

  const rocm = await probe.runCli(args(sheet, 'freeMemoryGiB,gpuBackends.rocm'), deps);
  assert.equal(rocm.code, 0, rocm.err);
  const { fields } = JSON.parse(fs.readFileSync(path.join(cwd, 'media', 'specs', 'specs-addendum.json'), 'utf8'));
  assert.equal(Object.hasOwn(fields, 'gpuBackends.rocm'), false);
  assert.match(rocm.err, /gpuBackends\.rocm/);
});
