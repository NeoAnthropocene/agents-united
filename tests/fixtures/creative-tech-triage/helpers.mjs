// Shared helpers of the creative-tech-triage case files: fixture paths, a temporary folder, and dependencies in which every
// process, network and download call is a trap that records the call (no real run, fetch or download can happen).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lib from '../../../registry/skills/creative-tech-triage/scripts/lib.mjs';

export const GiB = 1024 ** 3;
export const here = fileURLToPath(new URL('.', import.meta.url));
export const sheetPath = name => path.join(here, 'sheets', `${name}.json`);
export const stackPath = name => path.join(here, 'stacks', `${name}.json`);
export const recordedPath = name => path.join(here, 'recorded', `${name}.json`);
export const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

/**
 * A stack without its pinned archive listings. Tests hand fetch stand-in or fixture archives under a shipped build, and the
 * build's real listing pin would refuse them (fail closed), so a fetch test drops the pins it cannot meet. Changes `stack`.
 */
export function withoutListings(stack) {
  for (const runtime of stack.runtimes ?? []) {
    for (const build of runtime.builds ?? []) {
      delete build.listing;
      if (build.companion) delete build.companion.listing;
    }
  }
  return stack;
}
export const MIRROR = 'audio-cpp/audio.cpp-gguf';
export const CLASSES = ['cpu-only-16', 'nvidia-8', 'nvidia-24', 'nvidia-4', 'apple-silicon-16', 'amd-8'];

/** A real temporary folder (real path), removed after the test. */
export function useDir(t, prefix = 'cts-') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Everything below `dir`, sorted, to prove that a refusal wrote nothing. */
export const listing = dir => fs.readdirSync(dir, { recursive: true }).map(p => String(p).replace(/\\/g, '/')).sort();

/** Everything below `dir`, sorted as `[relativePath, sizeOrKind]`, to prove a refusal neither added nor modified bytes. */
export const byteListing = dir => fs.readdirSync(dir, { recursive: true })
  .map(p => String(p).replace(/\\/g, '/'))
  .sort()
  .map(rel => {
    const st = fs.lstatSync(path.join(dir, rel));
    return [rel, st.isDirectory() ? 'dir' : st.isSymbolicLink() ? 'link' : st.size];
  });

/** Write `value` as JSON (CRLF line ends when asked) and return the file path. */
export function writeJson(dir, name, value, { crlf = false } = {}) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = `${JSON.stringify(value, null, 2)}\n`;
  fs.writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text);
  return file;
}

export const ok = (stdout = '') => ({ status: 'ok', code: 0, out: stdout, stdout });

/**
 * Dependencies on a real temporary folder, with `run`, `fetch` and `download` as recording traps. Pass fakes in `over`; a fake is
 * wrapped so every call is recorded in `calls`. A call to a trap that has no fake throws.
 */
export function makeDeps(cwd, over = {}) {
  const calls = { run: [], fetch: [], download: [] };
  const wrap = (name, fake) => async (...args) => {
    calls[name].push(args);
    if (!fake) throw new Error(`unexpected ${name} call`);
    return fake(...args);
  };
  const deps = {
    ...lib.fsDeps(),
    cwd: () => cwd,
    platform: 'linux',
    arch: 'x64',
    env: { PATH: '/fake/bin' },
    now: () => Date.parse('2026-11-29T12:00:00Z'),
    freemem: () => 8 * GiB,
    homedir: () => '/home/fakeuser',
    hostname: () => 'FAKE-HOST',
    username: () => 'fakeuser',
    isFile: () => false,
    isDir: () => false,
    resolve: () => null,
    ...over,
    run: wrap('run', over.run),
    fetch: wrap('fetch', over.fetch),
    download: wrap('download', over.download),
  };
  return { deps, calls };
}

/** A path that would leak the machine: a drive path, a home folder, or the temporary folder. */
export const LEAK = /[A-Za-z]:[\\/]|\/home\/|\/Users\/|fakeuser|FAKE-HOST|sentinelname|SENTINELHOST/;
