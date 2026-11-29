#!/usr/bin/env node
/**
 * probe-extra: measure only the listed sheet fields that the system-specs sheet holds as unknown, and write them as a
 * `system-specs-addendum/1` file for the lead to merge (`system-specs collect --addendum <file>`). Never writes the sheet.
 * Node 20+, built-ins only.
 *
 *   node probe-extra.mjs --sheet <json> --fields freeMemoryGiB,unifiedMemory,cpu.flags,gpuBackends.vulkan,tools.fluidsynth
 *                        --by sound-designer --out media/specs/specs-addendum.json
 *
 * Methods: freeMemoryGiB from the OS free memory; unifiedMemory from the platform and architecture; cpu.flags from /proc/cpuinfo
 * (Linux) or sysctl (macOS), allowlisted names only; gpuBackends.* by looking for the loader files only (no process is started);
 * tools.<name> by a PATH lookup without a shell and the tool's own version flag with an argument array and a 5-second timeout
 * (never a browser on Windows, never a macOS install stub). A reading that stays unknown is not written. No path, user name or
 * host name enters the output.
 *
 * Exit codes: 0 written, 1 nothing could be determined or the sheet could not be read, 2 usage error or a refused --out.
 */
import path from 'node:path';
import { ADDENDUM_FIELDS, CPU_FLAGS, PROBES, cleanText, parseVersion, scrub, scrubContext } from '../../system-specs/scripts/specs.mjs';
import { GIB, loadSheet, parseArgv, planWrite, runMain, splitList, writeAtomic, cleanLabel } from './lib.mjs';

export const ADDENDUM_FORMAT = 'system-specs-addendum/1';
const PROBE_TIMEOUT_MS = 5000;
const PROBEABLE = field => ['freeMemoryGiB', 'unifiedMemory', 'cpu.flags'].includes(field) || /^gpuBackends\.(cuda|rocm|vulkan|metal)$/.test(field) || field.startsWith('tools.');
const ARM_SYSCTL_FLAGS = {
  'hw.optional.AdvSIMD': 'neon', 'hw.optional.arm.FEAT_DotProd': 'dotprod', 'hw.optional.arm.FEAT_I8MM': 'i8mm', 'hw.optional.arm.FEAT_BF16': 'bf16',
};
const X64_SYSCTL_FLAGS = {
  'SSE4.2': 'sse4_2', 'AVX1.0': 'avx', AVX2: 'avx2', FMA: 'fma', F16C: 'f16c', AVX512F: 'avx512f', AVX512VNNI: 'avx512_vnni',
};
const LINUX_LIB_DIRS = ['/usr/lib/x86_64-linux-gnu', '/usr/lib/aarch64-linux-gnu', '/usr/lib64', '/usr/lib', '/usr/local/cuda/lib64'];

/** Whether the sheet holds a field as unknown (null, `not determined`, or a tool with status `not determined`). */
export function isUnknownField(sheet, field) {
  if (field === 'freeMemoryGiB') return sheet.freeMemoryGiB === null;
  if (field === 'unifiedMemory') return sheet.unifiedMemory === null;
  if (field === 'cpu.flags') return sheet.cpu.flags === null;
  if (field.startsWith('gpuBackends.')) return sheet.gpuBackends[field.split('.')[1]] === 'not determined';
  const tool = sheet.tools.find(t => t.name === field.slice('tools.'.length));
  return tool ? tool.status === 'not determined' : false;
}

const readDirSafe = (deps, dir) => { try { return deps.readDir(dir); } catch { return []; } };
const envValue = (env, name) => env[Object.keys(env ?? {}).find(k => k.toLowerCase() === name)];

function libraryPresent(deps, windowsName, prefix) {
  if (deps.platform === 'win32') {
    const root = envValue(deps.env, 'systemroot') || 'C:\\Windows';
    return Boolean(deps.isFile(path.win32.join(root, 'System32', windowsName)));
  }
  return LINUX_LIB_DIRS.some(dir => readDirSafe(deps, dir).some(name => name.startsWith(prefix)));
}

async function cpuFlags(deps) {
  let flags = null;
  if (deps.platform === 'linux') {
    const text = deps.readText('/proc/cpuinfo') ?? '';
    const m = /^(flags|Features)[^\S\r\n]*:[^\S\r\n]*([^\r\n]*)/m.exec(text);
    if (m) flags = m[2].trim().split(/\s+/).map(n => (m[1] === 'Features' ? ({ asimd: 'neon', asimddp: 'dotprod' })[n] ?? n : n));
  } else if (deps.platform === 'darwin') {
    if (deps.arch === 'arm64') {
      const r = await deps.run('/usr/sbin/sysctl', Object.keys(ARM_SYSCTL_FLAGS), { timeoutMs: PROBE_TIMEOUT_MS });
      const rows = String(r?.stdout ?? r?.out ?? '').split(/\r?\n/).map(l => /^(\S+):\s*([01])$/.exec(l.trim())).filter(m => m && ARM_SYSCTL_FLAGS[m[1]]);
      if (r?.status === 'ok' && (r.code === 0 || rows.length)) flags = rows.filter(m => m[2] === '1').map(m => ARM_SYSCTL_FLAGS[m[1]]);
    } else if (deps.arch === 'x64') {
      const r = await deps.run('/usr/sbin/sysctl', ['-n', 'machdep.cpu.features', 'machdep.cpu.leaf7_features'], { timeoutMs: PROBE_TIMEOUT_MS });
      if (r?.status === 'ok' && r.code === 0) flags = String(r.stdout ?? r.out).trim().split(/\s+/).map(n => X64_SYSCTL_FLAGS[n]);
    }
  }
  return flags === null ? undefined : CPU_FLAGS.filter(name => flags.includes(name));
}

async function toolReading(deps, name) {
  const probe = PROBES.find(p => p.name === name);
  if (!probe) return { value: undefined };
  if (probe.fileOnly === deps.platform) return { value: undefined }; // never start a Windows browser
  if (probe.macStub && deps.platform === 'darwin') return { value: undefined }; // a macOS install stub could open a dialog
  const candidates = typeof probe.cmd === 'function' ? probe.cmd(deps) : [].concat(probe.cmd);
  for (const cmd of candidates) {
    const file = deps.resolve(cmd);
    if (!file) continue;
    const r = await deps.run(file, probe.args, { timeoutMs: probe.timeoutMs ?? PROBE_TIMEOUT_MS });
    if (r?.status === 'missing') continue;
    if (r?.status === 'ok') {
      const version = parseVersion(r.out ?? r.stdout, probe.parse);
      const valid = version && /^\d+(\.\d+){0,3}$/.test(version) && version.length <= 32 ? version : null;
      if (r.code === 0) {
        if (probe.needVersion && !valid) continue;
        return { value: { status: 'present', version: valid } };
      }
      if (probe.needVersion) continue;
    }
    return { value: undefined }; // found but it timed out or failed: still unknown
  }
  return { value: { status: 'absent', version: null } };
}

async function measureDetailed(deps, field) {
  if (field === 'freeMemoryGiB') {
    const gib = Math.round((deps.freemem?.() ?? 0) / GIB);
    return { value: gib >= 1 ? gib : undefined };
  }
  if (field === 'unifiedMemory') {
    return { value: ['win32', 'darwin', 'linux'].includes(deps.platform) ? deps.platform === 'darwin' && deps.arch === 'arm64' : undefined };
  }
  if (field === 'cpu.flags') return { value: await cpuFlags(deps) };
  if (field.startsWith('gpuBackends.')) {
    const backend = field.split('.')[1];
    const { platform } = deps;
    if (backend === 'metal') return { value: platform === 'darwin' ? (deps.arch === 'arm64' ? 'present' : undefined) : 'not applicable' };
    if (platform === 'darwin') return { value: 'not applicable' };
    if (backend === 'rocm') {
      if (platform !== 'linux') return { value: 'not applicable' };
      if (deps.isDir('/opt/rocm')) {
        return { value: undefined, note: `${field}: /opt/rocm exists, but a loader directory alone does not prove a working ROCm runtime; left out` };
      }
      return { value: undefined, note: `${field}: no /opt/rocm, but ROCm can live elsewhere on Linux; left out` };
    }
    if (!['win32', 'linux'].includes(platform)) return { value: undefined };
    const found = backend === 'cuda' ? libraryPresent(deps, 'nvcuda.dll', 'libcuda.so') : libraryPresent(deps, 'vulkan-1.dll', 'libvulkan.so');
    if (found) {
      return { value: undefined, note: `${field}: loader file found, but a loader alone does not prove a working ${backend.toUpperCase()} runtime; left out` };
    }
    // Only System32 is authoritative; Linux keeps driver libraries in places this probe cannot list (WSL, NixOS).
    if (platform === 'win32') return { value: 'absent' };
    return { value: undefined, note: `${field}: no loader file in the standard library folders, but Linux can keep it elsewhere; left out` };
  }
  return toolReading(deps, field.slice('tools.'.length));
}

/** Measure one field; returns the value, or `undefined` when it stays unknown. */
export async function measureField(deps, field) {
  return (await measureDetailed(deps, field)).value;
}

const HELP = `probe-extra: measure unknown sheet fields and write a system-specs addendum.

  node probe-extra.mjs --sheet <json> --fields <list> --by <name> --out <file.json>

Fields: freeMemoryGiB, unifiedMemory, cpu.flags, gpuBackends.cuda|rocm|vulkan|metal, tools.<name>.
Exit codes: 0 written, 1 nothing could be determined or the sheet could not be read, 2 usage error or a refused --out.
`;
const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, { sheet: 'value', fields: 'value', by: 'value', out: 'value' });
  if (parsed.error) return usage(parsed.error);
  const { opts } = parsed;
  if (parsed.positionals.length) return usage('unexpected argument');
  if (!opts.sheet || !opts.fields || !opts.by || !opts.out) return usage('--sheet, --fields, --by and --out are required');
  const fields = [...new Set(splitList(opts.fields))];
  const bad = fields.filter(f => !ADDENDUM_FIELDS.includes(f) || !PROBEABLE(f));
  if (!fields.length || bad.length) return usage(`cannot probe: ${bad.map(cleanLabel).join(', ') || '(no field given)'}`);
  if (fields.length > 20) return usage('at most 20 fields may be probed at once');
  if (!/\.json$/i.test(opts.out)) return usage('--out must end in .json');

  const plan = planWrite(deps, opts.out, ADDENDUM_FORMAT);
  if (plan.error) return { code: 2, out: '', err: `${plan.error}\n` };
  const sheet = loadSheet(deps, path.resolve(deps.cwd(), opts.sheet));
  if (sheet.error) return { code: 1, out: '', err: `${sheet.error}\n` };

  const ctx = scrubContext(deps);
  const by = cleanText(scrub(opts.by, ctx).replace(/\S*[\\/]\S*/g, '<path>')).slice(0, 60).trim();
  if (!by) return usage('--by needs a name');

  const known = fields.filter(f => !isUnknownField(sheet.sheet, f));
  const values = {};
  const unresolved = [];
  const stderrNotes = [];
  for (const field of ADDENDUM_FIELDS.filter(f => fields.includes(f) && isUnknownField(sheet.sheet, f))) {
    const measured = await measureDetailed(deps, field);
    if (measured.note) stderrNotes.push(measured.note);
    if (measured.value === undefined) unresolved.push(field); else values[field] = measured.value;
  }
  const written = Object.keys(values);
  const report = [
    known.length ? `already known in the sheet, not probed: ${known.join(', ')}` : null,
    unresolved.length ? `still not determined: ${unresolved.join(', ')}` : null,
  ].filter(Boolean);
  const errNotes = stderrNotes.length ? `${stderrNotes.join('\n')}\n` : '';
  if (!written.length) return { code: 1, out: '', err: `${errNotes}nothing could be determined${report.length ? `; ${report.join('; ')}` : ''}\n` };

  const measuredAt = new Date(deps.now()).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const addendum = { format: ADDENDUM_FORMAT, by, measuredAt, fields: values };
  try { writeAtomic(deps, plan.file, `${JSON.stringify(addendum, null, 2)}\n`); } catch (error) {
    return { code: 1, out: '', err: `${errNotes}could not write the addendum (${error?.code ?? 'error'})\n` };
  }
  return {
    code: 0,
    out: `addendum written: ${plan.rel} (${written.join(', ')}). Ask the lead to run: system-specs collect --addendum ${plan.rel}${report.length ? `\n${report.join('; ')}` : ''}\n`,
    err: errNotes,
  };
}

runMain(import.meta.url, runCli);
