// Plan 053, Team GAP's lib points: download redirects stay on GitHub's hosts, stdout is drained before exit, and uvx, tar and
// unzip get an allow-listed environment. Fake fetch and fake spawn; the one child process test only prints bytes. No network.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { useDir } from '../fixtures/creative-tech-triage/helpers.mjs';

// ------------------------------------------------------------------------------------------------ redirects

const redirect = (status, location) => ({ ok: false, status, headers: new Headers({ location }), body: null });
const GH = 'https://github.com/o/r/releases/download/b1/a.tar.gz';

/** A fake fetch that serves `routes[url]` (a response or a function) and records every url asked. */
function fakeFetch(routes) {
  const asked = [];
  const fn = async (url, init) => {
    asked.push({ url: String(url), init });
    const route = routes[String(url)];
    if (!route) throw new Error(`unexpected ${url}`);
    return typeof route === 'function' ? route() : route;
  };
  fn.asked = asked;
  return fn;
}

test('makeDownloader follows GitHub release redirects by hand and writes the file', async t => {
  const cwd = useDir(t);
  const f = fakeFetch({
    [GH]: redirect(302, 'https://release-assets.githubusercontent.com/x?sig=1'),
    'https://release-assets.githubusercontent.com/x?sig=1': () => new Response('PAYLOAD'),
  });
  const dest = path.join(cwd, 'a.part');
  await lib.makeDownloader(f, 5000)(GH, dest);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'PAYLOAD');
  assert.equal(f.asked.length, 2);
  for (const a of f.asked) assert.equal(a.init.redirect, 'manual');
});

test('makeDownloader accepts objects.githubusercontent.com and a relative redirect', async t => {
  const cwd = useDir(t);
  const f = fakeFetch({
    [GH]: redirect(301, '/o/r/releases/download/b1/b.tar.gz'),
    'https://github.com/o/r/releases/download/b1/b.tar.gz': redirect(307, 'https://objects.githubusercontent.com/y'),
    'https://objects.githubusercontent.com/y': () => new Response('OK'),
  });
  const dest = path.join(cwd, 'b.part');
  await lib.makeDownloader(f, 5000)(GH, dest);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'OK');
});

for (const [name, location] of [
  ['another host', 'https://evil.example/a.tar.gz'],
  ['a look-alike host', 'https://github.com.evil.example/a'],
  ['a sibling subdomain', 'https://uploads.githubusercontent.com/a'],
  ['plain http', 'http://release-assets.githubusercontent.com/a'],
  ['a user name in the url', 'https://github.com@evil.example/a'],
  ['another port', 'https://objects.githubusercontent.com:8443/a'],
  ['a non-http scheme', 'file:///etc/passwd'],
]) {
  test(`makeDownloader refuses a redirect to ${name} and leaves no file`, async t => {
    const cwd = useDir(t);
    const f = fakeFetch({ [GH]: redirect(302, location) });
    const dest = path.join(cwd, 'c.part');
    await assert.rejects(() => lib.makeDownloader(f, 5000)(GH, dest), /redirect|refused/);
    assert.equal(f.asked.length, 1, 'the refused hop is never fetched');
    assert.equal(fs.existsSync(dest), false);
  });
}

test('makeDownloader refuses a first url that is not https on an allowed host, before any request', async t => {
  const cwd = useDir(t);
  for (const url of ['http://github.com/a', 'https://example.com/a', 'https://huggingface.co/a']) {
    const f = fakeFetch({});
    await assert.rejects(() => lib.makeDownloader(f, 5000)(url, path.join(cwd, 'd.part')), /refused/);
    assert.equal(f.asked.length, 0);
  }
});

test('makeDownloader caps the hops and refuses a redirect without a location', async t => {
  const cwd = useDir(t);
  const loop = fakeFetch({ [GH]: redirect(302, GH) });
  await assert.rejects(() => lib.makeDownloader(loop, 5000)(GH, path.join(cwd, 'e.part')), /too many redirects/);
  assert.equal(loop.asked.length, lib.MAX_REDIRECTS + 1);
  const bare = fakeFetch({ [GH]: { ok: false, status: 302, headers: new Headers(), body: null } });
  await assert.rejects(() => lib.makeDownloader(bare, 5000)(GH, path.join(cwd, 'f.part')), /redirect/);
});

test('the redirect host list is exactly GitHub and its two release asset hosts', () => {
  assert.deepEqual([...lib.DOWNLOAD_HOSTS].sort(), ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
});

// ------------------------------------------------------------------------------------------------ stdout before exit

test('runMain delivers more than 1 MB on a piped stdout before the process ends, with the exit code kept', async t => {
  const dir = useDir(t);
  const libUrl = pathToFileURL(path.resolve('registry/skills/creative-tech-triage/scripts/lib.mjs')).href;
  const script = path.join(os.tmpdir(), `ctt-runmain-${process.pid}-${Date.now()}.mjs`);
  fs.writeFileSync(script, `import { runMain } from ${JSON.stringify(libUrl)};\nrunMain(import.meta.url, async () => ({ code: 3, out: 'x'.repeat(2 * 1024 * 1024) + '\\nEND\\n', err: 'e'.repeat(300000) + '\\nERREND\\n' }));\n`);
  t.after(() => fs.rmSync(script, { force: true }));
  const child = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'pipe'], cwd: dir });
  const bytes = { out: 0, err: 0 };
  const tail = { out: '', err: '' };
  // The close listener is attached first and the wait has a limit, so a regression fails the test instead of hanging it.
  const closed = new Promise(r => child.on('close', r));
  const limit = setTimeout(() => child.kill(), 20000);
  t.after(() => clearTimeout(limit));
  // Start reading late so the pipe is full when the script has finished writing.
  await new Promise(r => setTimeout(r, 300));
  for (const which of ['out', 'err']) {
    child[which === 'out' ? 'stdout' : 'stderr'].on('data', c => { bytes[which] += c.length; tail[which] = (tail[which] + c.toString('latin1')).slice(-12); });
  }
  const code = await closed;
  assert.equal(code, 3);
  assert.equal(bytes.out, 2 * 1024 * 1024 + 5);
  assert.equal(bytes.err, 300000 + 8);
  assert.match(tail.out, /END\n$/);
  assert.match(tail.err, /ERREND\n$/);
});

// ------------------------------------------------------------------------------------------------ child environment

function fakeSpawn() {
  const seen = {};
  seen.spawnFn = (file, args, opts) => {
    seen.opts = opts;
    seen.args = args;
    try { seen.cwdEntries = fs.readdirSync(opts.cwd); } catch { seen.cwdEntries = null; }
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.unref = () => {};
    setImmediate(() => { child.stdout.end('ok'); child.emit('close', 0); });
    return child;
  };
  return seen;
}

const HOSTILE = {
  HF_ENDPOINT: 'https://evil.example', HF_HUB_OFFLINE: '1', HF_HUB_ENABLE_HF_TRANSFER: '1', HF_TOKEN: 't', HUGGING_FACE_HUB_TOKEN: 't',
  UV_INDEX_URL: 'https://evil.example/simple', UV_EXTRA_INDEX_URL: 'x', UV_INDEX: 'x', UV_CONFIG_FILE: '/evil.toml', UV_PYTHON: '/evil/python', UV_DEFAULT_INDEX: 'x', UV_TOOL_DIR: '/x',
  PIP_INDEX_URL: 'x', PIP_CONFIG_FILE: 'x', PYTHONPATH: '/evil', PYTHONSTARTUP: '/evil.py', PYTHONHOME: '/evil', PYTHONUSERBASE: '/evil',
  TAR_OPTIONS: '--to-command=evil', UNZIP: '-o', UNZIPOPT: '-o', ZIPINFO: 'x', LD_PRELOAD: '/evil.so', LD_LIBRARY_PATH: '/evil', DYLD_INSERT_LIBRARIES: '/evil.dylib', DYLD_LIBRARY_PATH: '/evil',
  NODE_OPTIONS: '--require /evil.js', GITHUB_TOKEN: 'g', AWS_SECRET_ACCESS_KEY: 'a', SOME_OTHER: 'v',
};

async function runFor(cmd, args, env, platform) {
  const seen = fakeSpawn();
  const runner = lib.safeRunner(env, platform, { resolve: () => `/bin/${cmd}`, spawnFn: seen.spawnFn });
  await runner(cmd, args, { timeoutMs: 5000 });
  return seen;
}
const childEnvFor = async (env, platform) => (await runFor('uvx', ['--version'], env, platform)).opts.env;

test('safeRunner hands uvx, tar and unzip an allow-listed environment and drops every steering variable', async () => {
  const env = await childEnvFor({ PATH: '/usr/bin', HOME: '/home/u', LANG: 'C.UTF-8', LC_ALL: 'C', HF_HOME: '/data/hf', HF_TOKEN_PATH: '/data/hf/token', XDG_CACHE_HOME: '/c', HTTPS_PROXY: 'http://p:1', ...HOSTILE }, 'linux');
  for (const key of Object.keys(HOSTILE)) assert.equal(key in env, false, key);
  assert.deepEqual(
    { PATH: env.PATH, HOME: env.HOME, LANG: env.LANG, LC_ALL: env.LC_ALL, HF_HOME: env.HF_HOME, HF_TOKEN_PATH: env.HF_TOKEN_PATH, XDG_CACHE_HOME: env.XDG_CACHE_HOME, HTTPS_PROXY: env.HTTPS_PROXY },
    { PATH: '/usr/bin', HOME: '/home/u', LANG: 'C.UTF-8', LC_ALL: 'C', HF_HOME: '/data/hf', HF_TOKEN_PATH: '/data/hf/token', XDG_CACHE_HOME: '/c', HTTPS_PROXY: 'http://p:1' },
  );
  assert.equal(env.NO_COLOR, '1');
  assert.equal(env.COREPACK_ENABLE_NETWORK, '0');
});

test('safeRunner on Windows keeps the system and profile variables by any letter case, so hf finds its own login', async () => {
  const env = await childEnvFor({ Path: String.raw`C:\Windows\System32`, SystemRoot: String.raw`C:\Windows`, windir: String.raw`C:\Windows`, ComSpec: 'cmd.exe', PATHEXT: '.EXE', TEMP: 'T', TMP: 'T', USERPROFILE: String.raw`C:\Users\u`, APPDATA: 'A', LOCALAPPDATA: 'L', HF_ENDPOINT: 'x', UV_INDEX_URL: 'x', PIP_INDEX_URL: 'x', Pythonpath: 'x' }, 'win32');
  const keys = Object.keys(env).map(k => k.toLowerCase());
  for (const k of ['path', 'systemroot', 'windir', 'comspec', 'pathext', 'temp', 'tmp', 'userprofile', 'appdata', 'localappdata']) assert.ok(keys.includes(k), k);
  for (const k of ['hf_endpoint', 'uv_index_url', 'pip_index_url', 'pythonpath']) assert.equal(keys.includes(k), false, k);
});

// ------------------------------------------------------------------------------------------------ reserved targets

test('reserved targets: converted.json, gguf/ and .convert/ are refused like manifest.json and .cache/ (any case, NFC, trailing dot or space)', async () => {
  const { readJson, stackPath } = await import('../fixtures/creative-tech-triage/helpers.mjs');
  const withPath = (plain, file) => {
    const s = readJson(stackPath('multi-maker'));
    if (plain) delete s.entries[0].makers;
    s.entries[0].packages[0].files[0].path = file;
    return s;
  };
  const reserved = (plain, file) => lib.validateStack(withPath(plain, file)).filter(e => /reserved/.test(e));
  const hits = ['converted.json', 'Converted.JSON', 'converted.json.', 'converted.json ', 'gguf/x.gguf', 'GGUF/sub/x.gguf', 'gguf./x.gguf', '.convert/work/x', '.CONVERT/x', '.convert /x'];
  for (const file of hits) {
    assert.equal(reserved(true, file).length, 1, `modality root: ${file}`);
    assert.equal(reserved(false, file).length, 1, `repository folder: ${file}`);
  }
  for (const file of ['sub/converted.json', 'converted.json.bak', 'ggufs/x.gguf', 'sub/gguf/x.gguf', '.convert2/x', 'sub/.convert/x']) {
    assert.deepEqual(reserved(true, file), [], file);
    assert.deepEqual(reserved(false, file), [], file);
  }
});

// ------------------------------------------------------------------------------------------------ uv configuration and a smaller unpack environment

const WIDE = { PATH: '/usr/bin', HOME: '/home/u', LANG: 'C.UTF-8', HF_HOME: '/data/hf', HF_TOKEN_PATH: '/t', XDG_CONFIG_HOME: '/c', XDG_CACHE_HOME: '/c', XDG_DATA_HOME: '/d', APPDATA: 'A', LOCALAPPDATA: 'L', HTTPS_PROXY: 'http://p:1', http_proxy: 'http://p:1', NO_PROXY: 'x', TMPDIR: '/tmp' };

test('Antigravity 5: every uvx call carries --no-config and UV_NO_CONFIG=1, and runs in an empty private folder that is removed afterwards', async () => {
  for (const args of [['--from', 'huggingface_hub==2.4.0', 'hf', 'download', 'o/r', 'f'], ['--version']]) {
    const seen = await runFor('uvx', args, WIDE, 'linux');
    assert.equal(seen.args[0], '--no-config');
    assert.deepEqual(seen.args.slice(1), args);
    assert.equal(seen.opts.env.UV_NO_CONFIG, '1');
    assert.deepEqual(seen.cwdEntries, [], 'the folder is empty when the child starts');
    assert.notEqual(path.resolve(seen.opts.cwd), path.resolve(os.tmpdir()), 'not the shared temp folder, where a stray uv.toml could sit');
    assert.equal(fs.existsSync(seen.opts.cwd), false, 'removed after the run');
  }
  const twice = await runFor('uvx', ['--no-config', 'x'], WIDE, 'linux');
  assert.deepEqual(twice.args, ['--no-config', 'x'], 'an explicit --no-config is not doubled');
});

test('Antigravity 5: tar and unzip get a smaller environment than uvx: no Hugging Face, XDG, profile or proxy variables, and no uv setting', async () => {
  for (const cmd of ['tar', 'unzip']) {
    const seen = await runFor(cmd, ['-xf', 'a'], WIDE, 'linux');
    assert.deepEqual(seen.args, ['-xf', 'a'], 'no uv option for another program');
    const env = seen.opts.env;
    for (const key of ['HF_HOME', 'HF_TOKEN_PATH', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'APPDATA', 'LOCALAPPDATA', 'HTTPS_PROXY', 'http_proxy', 'NO_PROXY', 'HOME', 'UV_NO_CONFIG']) assert.equal(key in env, false, `${cmd}: ${key}`);
    assert.equal(env.PATH, '/usr/bin');
    assert.equal(env.LANG, 'C.UTF-8');
    assert.equal(env.TMPDIR, '/tmp');
    assert.equal(env.NO_COLOR, '1');
  }
  const uv = await runFor('uvx', ['--version'], WIDE, 'linux');
  for (const key of ['HF_HOME', 'HF_TOKEN_PATH', 'XDG_CACHE_HOME', 'HOME', 'HTTPS_PROXY']) assert.ok(key in uv.opts.env, `uvx keeps ${key}`);
});

test('Antigravity 5: on Windows two spellings of one variable leave one in the child environment', async () => {
  for (const cmd of ['uvx', 'tar']) {
    const seen = await runFor(cmd, ['x'], { Path: String.raw`C:\one`, PATH: String.raw`C:	wo`, path: String.raw`C:	hree`, SystemRoot: 'C:\Windows', SYSTEMROOT: 'C:\Windows', Temp: 'T', TEMP: 'T' }, 'win32');
    const keys = Object.keys(seen.opts.env).map(k => k.toLowerCase());
    for (const k of ['path', 'systemroot', 'temp']) assert.equal(keys.filter(x => x === k).length, 1, `${cmd}: ${k}`);
  }
  const posix = await runFor('uvx', ['x'], { Path: 'a', PATH: 'b' }, 'linux');
  assert.equal(posix.opts.env.PATH, 'b');
  assert.equal('Path' in posix.opts.env, false);
});
