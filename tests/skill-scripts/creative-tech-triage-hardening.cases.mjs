// Plan 053, hardening of the shared download script after the cross-host review of IMG-1:
// 1 archives are listed before unpacking and refused whole when a member could write outside the build folder;
// 2 the 20 GB go-ahead counts what the project already holds for the modality plus this run;
// 3 a cached file that does not match stops the run unless --replace-mismatched is given;
// 4 exit 2 means nothing was written; a stop after writing is exit 4 and says what was kept and removed;
// 5 with little free disk the picks do not depend on the order the needs are given in.
// Also the wording of option B for one and several services, and the article in "not an image need". No network.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { LEAK, listing, makeDeps, ok, readJson, sheetPath, stackPath, useDir, withoutListings, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const Z = 'image.a.z-image-turbo';
const K = 'image.a.flux2-klein-4b';
const HUB = '2.4.0';

// ------------------------------------------------------------------------------------------------ archive builders

/** A gzip'd tar from `{ name, type, data, linkname, prefix, pax, gnuLong }` entries (ustar headers). */
function makeTarGz(entries) {
  const blocks = [];
  const header = ({ name, type = '0', size = 0, linkname = '', prefix = '' }) => {
    const h = Buffer.alloc(512);
    h.write(name.slice(0, 100), 0, 'utf8');
    h.write('0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write(type, 156);
    h.write(linkname, 157);
    h.write('ustar\0', 257);
    h.write('00', 263);
    h.write(prefix, 345);
    let sum = 0;
    for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    return h;
  };
  const data = buf => [buf, Buffer.alloc((512 - (buf.length % 512)) % 512)];
  for (const e of entries) {
    if (e.pax) {
      const recs = Object.entries(e.pax).map(([k, v]) => {
        const body = ` ${k}=${v}\n`;
        let len = body.length + 2;
        while (`${len}${body}`.length !== len) len += 1;
        return `${len}${body}`;
      }).join('');
      const buf = Buffer.from(recs);
      blocks.push(header({ name: 'PaxHeader', type: 'x', size: buf.length }), ...data(buf));
    }
    if (e.gnuLong) {
      const buf = Buffer.from(`${e.gnuLong}\0`);
      blocks.push(header({ name: '././@LongLink', type: 'L', size: buf.length }), ...data(buf));
    }
    const body = Buffer.from(e.data ?? '');
    blocks.push(header({ ...e, size: body.length }), ...data(body));
  }
  blocks.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(blocks));
}

/**
 * A stored zip from `{ name, data, unixMode, madeBy, localName, flags, extra, localExtra, local, cd }` entries. `extra` and
 * `localExtra` are raw extra-field bytes; `local` and `cd` override `{ crc, comp, size }` of the local header and the central entry.
 */
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const data = Buffer.from(e.data ?? '');
    const crc = zlib.crc32(data);
    const name = e.nameBuf ?? Buffer.from(e.name);
    const local = e.localBuf ?? Buffer.from(e.localName ?? e.name);
    const extra = e.extra ?? Buffer.alloc(0);
    const localExtra = e.localExtra ?? Buffer.alloc(0);
    const l = { crc, comp: data.length, size: data.length, ...e.local };
    const c = { crc, comp: data.length, size: data.length, ...e.cd };
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.localFlags ?? e.flags ?? 0, 6); lh.writeUInt32LE(l.crc, 14);
    lh.writeUInt32LE(l.comp, 18); lh.writeUInt32LE(l.size, 22); lh.writeUInt16LE(local.length, 26); lh.writeUInt16LE(localExtra.length, 28);
    const descriptor = e.descriptor ?? Buffer.alloc(0);
    locals.push(lh, local, localExtra, data, descriptor);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(((e.madeBy ?? 3) << 8) | 20, 4);
    ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.flags ?? 0, 8); ch.writeUInt32LE(c.crc, 16);
    ch.writeUInt32LE(c.comp, 20); ch.writeUInt32LE(c.size, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(extra.length, 30);
    ch.writeUInt32LE(((e.unixMode ?? ((e.name ?? '').endsWith('/') ? 0o40755 : 0o100644)) << 16) >>> 0, 38);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name, extra);
    offset += 30 + local.length + localExtra.length + data.length + descriptor.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const SAFE_TAR = [{ name: 'bin/', type: '5' }, { name: 'bin/sd-cli', data: 'x' }, { name: './README.md', data: 'r' }];
const SAFE_ZIP = [{ name: 'bin/' }, { name: 'bin/sd-cli.exe', data: 'x' }, { name: 'LICENSE', data: 'l', madeBy: 0 }];

function writeArchive(t, name, buf) {
  const dir = useDir(t);
  const file = path.join(dir, name);
  fs.writeFileSync(file, buf);
  return file;
}

// ------------------------------------------------------------------------------------------------ 1. listing and member safety

test('1: a safe zip and a safe tar.gz are listed with every member and its type, and pass', async t => {
  const zip = await lib.listArchive(writeArchive(t, 'a.zip', makeZip(SAFE_ZIP)));
  assert.deepEqual(zip.members.map(m => [m.name, m.type]), [['bin/', 'dir'], ['bin/sd-cli.exe', 'file'], ['LICENSE', 'file']]);
  assert.equal(lib.archiveProblem(zip.members), null);
  const tar = await lib.listArchive(writeArchive(t, 'a.tar.gz', makeTarGz(SAFE_TAR)));
  assert.deepEqual(tar.members.map(m => [m.name, m.type]), [['bin/', 'dir'], ['bin/sd-cli', 'file'], ['./README.md', 'file']]);
  assert.equal(lib.archiveProblem(tar.members), null);
});

const UNSAFE_ZIP = {
  'a symbolic link': [{ name: 'bin/sd-cli', unixMode: 0o120777, data: '../../../outside' }],
  'a parent segment': [{ name: '../evil.exe', data: 'x' }],
  'a parent segment written with backslashes': [{ name: 'bin\\..\\..\\evil.exe', data: 'x', madeBy: 0 }],
  'an absolute path': [{ name: '/etc/evil', data: 'x' }],
  'a drive path': [{ name: 'C:/Windows/evil.dll', data: 'x', madeBy: 0 }],
  'a segment Windows would rename': [{ name: 'bin/evil.exe. ', data: 'x', madeBy: 0 }],
  'a local name that differs from the directory': [{ name: 'bin/ok', localName: '../evil', data: 'x' }],
  'a special file': [{ name: 'dev/fifo', unixMode: 0o10644, data: '' }],
};
for (const [what, entries] of Object.entries(UNSAFE_ZIP)) {
  test(`1: a zip with ${what} is refused`, async t => {
    const listed = await lib.listArchive(writeArchive(t, 'bad.zip', makeZip([...SAFE_ZIP, ...entries])));
    const problem = listed.error ?? lib.archiveProblem(listed.members);
    assert.ok(problem, what);
  });
}

const UNSAFE_TAR = {
  'a symbolic link': [{ name: 'bin/sd', type: '2', linkname: '/etc/passwd' }],
  'a hard link': [{ name: 'bin/sd', type: '1', linkname: '../../outside' }],
  'a character device': [{ name: 'dev/x', type: '3' }],
  'a parent segment': [{ name: '../evil', data: 'x' }],
  'an absolute path': [{ name: '/tmp/evil', data: 'x' }],
  'a parent segment in the ustar prefix': [{ name: 'evil', prefix: '..', data: 'x' }],
  'a pax path override': [{ name: 'harmless', pax: { path: '../evil' }, data: 'x' }],
  'a GNU long name': [{ name: 'harmless', gnuLong: '../../evil', data: 'x' }],
};
for (const [what, entries] of Object.entries(UNSAFE_TAR)) {
  test(`1: a tar.gz with ${what} is refused`, async t => {
    const listed = await lib.listArchive(writeArchive(t, 'bad.tar.gz', makeTarGz([...SAFE_TAR, ...entries])));
    const problem = listed.error ?? lib.archiveProblem(listed.members);
    assert.ok(problem, what);
  });
}

test('1: a library link inside the folder passes; a link out of it, an absolute link and a member written through a link do not', async t => {
  const libLinks = [...SAFE_TAR, { name: 'lib/libggml.so.0', data: 'so' }, { name: 'lib/libggml.so', type: '2', linkname: 'libggml.so.0' },
    { name: 'lib/libggml.so.1', type: '1', linkname: 'lib/libggml.so.0' }];
  const okList = await lib.listArchive(writeArchive(t, 'libs.tar.gz', makeTarGz(libLinks)));
  assert.equal(lib.archiveProblem(okList.members), null);
  assert.equal(okList.members.find(m => m.name === 'lib/libggml.so').linkname, 'libggml.so.0');
  const zipLink = await lib.listArchive(writeArchive(t, 'libs.zip', makeZip([...SAFE_ZIP, { name: 'lib/a.dylib', data: 'x' }, { name: 'lib/b.dylib', unixMode: 0o120755, data: 'a.dylib' }])));
  assert.equal(lib.archiveProblem(zipLink.members), null);
  const cases = {
    'up and out': [{ name: 'lib/x', type: '2', linkname: '../../x' }],
    absolute: [{ name: 'lib/x', type: '2', linkname: '/usr/lib/x' }],
    'written through': [{ name: 'out', type: '2', linkname: 'bin' }, { name: 'out/payload', data: 'x' }],
    'hard link to nothing listed': [{ name: 'lib/y', type: '1', linkname: 'lib/missing' }],
    'pax link path out': [{ name: 'lib/z', type: '2', linkname: 'ok', pax: { linkpath: '../../../etc' } }],
  };
  for (const [what, extra] of Object.entries(cases)) {
    const listed = await lib.listArchive(writeArchive(t, 'l.tar.gz', makeTarGz([...SAFE_TAR, ...extra])));
    assert.ok(lib.archiveProblem(listed.members), what);
  }
});

test('1: a file that is not a readable archive, and a .tar.xz the script cannot list, are errors, never unpacked', async t => {
  assert.ok((await lib.listArchive(writeArchive(t, 'x.zip', Buffer.from('stand-in')))).error);
  assert.ok((await lib.listArchive(writeArchive(t, 'x.tar.gz', Buffer.from('stand-in')))).error);
  assert.match((await lib.listArchive(writeArchive(t, 'x.tar.xz', Buffer.from('x')))).error, /cannot be listed/);
  assert.equal(lib.ARCHIVE_RE.test('a.tar.xz'), false);
  assert.equal(lib.ARCHIVE_RE.test('a.zip') && lib.ARCHIVE_RE.test('a.tar.gz') && lib.ARCHIVE_RE.test('a.tgz'), true);
});

// ------------------------------------------------------------------------------------------------ the fetch harness

const ACCEPT = (entry, licence = 'Apache License 2.0', on = '2026-11-30') => ({ entry, licence, on });
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPT(Z), ACCEPT(K)], ...over });
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');

/**
 * A project with the image stack (or `stack`), and fakes: `hf download` writes stand-in bytes and remembers the pinned size and
 * hash (or `corrupt`), `download` writes `archives[asset]` real bytes (or stand-in), the unpackers are recorded, and listing is
 * the real one unless `list` is given.
 */
function setup(t, { record = RECORD(), stack = readJson(IMAGE), archives = {}, corrupt = {}, refuseAt = null, list, platform = 'linux' } = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', withoutListings(stack));
  // The shipped image stack has a routeOrder, so a fetch without --sheet stops at the no-sheet route gate (the same-model
  // ComfyUI entry can be another way to run option A). Every fetch passes a sheet copy on which ComfyUI is not found and the
  // fetched entry fits (Z and klein stay at their Q8_0 packages on it), so the stable-diffusion.cpp entry is the default way.
  // An explicit --sheet in the call overrides the copy, and { sheet: false } opts out of it (helped by a recorded route).
  const sheetCopy = readJson(sheetPath('nvidia-24'));
  sheetCopy.comfyui = { status: 'not found', via: null, version: null };
  const sheetFile = writeJson(cwd, 'sheet.json', sheetCopy);
  writeJson(cwd, 'proj/media/project.json', { triage: { image: record } });
  const store = new Map();
  const rows = new Map(stack.entries.filter(e => e.option === 'A').flatMap(e => e.packages).flatMap(p => p.files).map(f => [`${f.repo}/${f.path}`, f]));
  const unpack = [];
  let downloads = 0;
  const run = async (cmd, args, opts) => {
    assert.ok(Number.isFinite(opts.timeoutMs));
    if (cmd === 'tar' || cmd === 'unzip') {
      unpack.push([cmd, ...args]);
      return refuseAt === 'unpack' ? { status: 'refused', reason: `${cmd} was refused` } : ok();
    }
    const at = args.indexOf('hf');
    if (args[at + 1] === 'models') return ok(JSON.stringify({ id: args[at + 3], gated: false }));
    downloads += 1;
    if (refuseAt === downloads) return { status: 'refused', reason: 'uvx was refused' };
    const [repo, file] = [args[at + 2], args[at + 3]];
    const row = rows.get(`${repo}/${file}`);
    const target = path.join(args[at + 7], ...file.split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, 'stand-in');
    store.set(target, { bytes: row.bytes, sha256: row.sha256, ...(corrupt[file] ?? {}) });
    return ok();
  };
  const download = async (url, dest) => {
    const asset = decodeURIComponent(url.split('/').pop());
    const buf = archives[asset];
    fs.writeFileSync(dest, buf ?? 'stand-in');
    if (!buf) {
      const b = stack.runtimes.flatMap(r => r.builds.flatMap(x => (x.companion ? [x, x.companion] : [x]))).find(x => x.asset === asset);
      store.set(dest, { bytes: b.bytes, sha256: b.sha256 });
    }
  };
  const hashFile = async file => {
    if (store.has(file)) return store.get(file);
    const buf = fs.readFileSync(file);
    return { bytes: buf.length, sha256: sha(buf) };
  };
  const rename = (from, to) => {
    fs.renameSync(from, to);
    if (store.has(from)) { store.set(to, store.get(from)); store.delete(from); }
  };
  const over = { run, download, hashFile, rename, platform, resolve: cmd => `/fake/bin/${cmd}` };
  if (list) over.listArchive = list;
  const { deps, calls } = makeDeps(cwd, over);
  const fetch = (extra = [], { sheet = true } = {}) => fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--hub-version', HUB, ...(sheet ? ['--sheet', sheetFile] : []), ...extra], deps);
  return { cwd, stack, store, unpack, calls, deps, fetch, models: path.join(cwd, 'proj/media/models/image') };
}

/** The image stack with its Linux CPU build replaced by `buf` (pinned to the real bytes). */
function withLinuxArchive(buf, asset = 'sd-test-linux-cpu.zip') {
  const stack = readJson(IMAGE);
  const b = stack.runtimes[0].builds.find(x => x.os === 'linux' && x.backend === 'cpu');
  Object.assign(b, { asset, bytes: buf.length, sha256: sha(buf) });
  return { stack, asset };
}

test('1: fetch lists a runtime zip before unpacking and refuses an unsafe one whole: exit 4, the archive removed, nothing unpacked', async t => {
  const bad = makeZip([...SAFE_ZIP, { name: '../../escape.sh', data: 'x' }]);
  const { stack, asset } = withLinuxArchive(bad);
  const s = setup(t, { stack, archives: { [asset]: bad } });
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 4, res.out + res.err);
  assert.match(res.err, /holds an unsafe member .*escape\.sh.*nothing was unpacked/);
  assert.deepEqual(s.unpack, [], 'no unpacker ran');
  const rt = path.join(s.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/sd-test-linux-cpu');
  assert.deepEqual(fs.readdirSync(rt), [], 'the archive is removed and no marker is written');
  assert.doesNotMatch(res.err, LEAK);
});

test('1: a safe runtime zip is unpacked after its listing, and a tar.gz goes through tar on every system', async t => {
  const good = makeZip(SAFE_ZIP);
  const { stack, asset } = withLinuxArchive(good);
  const s = setup(t, { stack, archives: { [asset]: good } });
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 0, res.out + res.err);
  assert.deepEqual(s.unpack.map(u => u[0]), ['unzip']);
  const tgz = makeTarGz(SAFE_TAR);
  const t2 = withLinuxArchive(tgz, 'sd-test-linux-cpu.tar.gz');
  const s2 = setup(t, { stack: t2.stack, archives: { [t2.asset]: tgz } });
  const res2 = await s2.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res2.code, 0, res2.out + res2.err);
  assert.deepEqual(s2.unpack.map(u => u[0]), ['tar']);
});

test('1: a link already inside the build folder is refused before anything is downloaded (exit 2)', async t => {
  const good = makeZip(SAFE_ZIP);
  const { stack, asset } = withLinuxArchive(good);
  const s = setup(t, { stack, archives: { [asset]: good } });
  const rt = path.join(s.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/sd-test-linux-cpu');
  fs.mkdirSync(path.join(rt, 'bin'), { recursive: true });
  const outside = useDir(t);
  fs.symlinkSync(outside, path.join(rt, 'bin', 'lib'), 'junction');
  const before = listing(s.cwd);
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 2, res.out + res.err);
  assert.match(res.err, /link/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(s.calls.download.length, 0);
});

// ------------------------------------------------------------------------------------------------ 2. the 20 GB go-ahead over several runs

test('2: entries fetched one at a time still need the 20 GB go-ahead once the project holds more than 20 GB for the modality', async t => {
  const s = setup(t);
  const first = await s.fetch(['--entry', Z]);
  assert.equal(first.code, 0, first.err);
  const manifest = readJson(path.join(s.models, 'manifest.json'));
  assert.equal(manifest.files.length, 3);
  const before = listing(s.cwd);
  const second = await s.fetch(['--entry', K]);
  assert.equal(second.code, 2, second.out + second.err);
  assert.match(second.err, /the project already holds 11\.19 GB for image and this run adds 8\.92 GB, 20\.11 GB in all, above 20 GB/);
  assert.deepEqual(listing(s.cwd), before, 'refused before anything was written');
  writeJson(s.cwd, 'proj/media/project.json', { triage: { image: RECORD({ largeDownloadApproved: true }) } });
  const third = await s.fetch(['--entry', K]);
  assert.equal(third.code, 0, third.err);
  const merged = readJson(path.join(s.models, 'manifest.json'));
  assert.deepEqual([...new Set(merged.files.map(f => f.entry))].sort(), [K, Z].sort(), 'the manifest keeps both runs');
  assert.equal(merged.files.length, 6);
});

test('2: a file the project already holds is not counted twice, and a dry run states the running total', async t => {
  const s = setup(t);
  assert.equal((await s.fetch(['--entry', Z])).code, 0);
  const again = await s.fetch(['--entry', Z]);
  assert.equal(again.code, 1, again.err);
  const dry = await s.fetch(['--entry', K, '--dry-run']);
  assert.equal(dry.code, 2, 'the dry run applies the same gate');
  writeJson(s.cwd, 'proj/media/project.json', { triage: { image: RECORD({ largeDownloadApproved: true }) } });
  const dry2 = await s.fetch(['--entry', K, '--dry-run']);
  assert.equal(dry2.code, 0, dry2.err);
  assert.match(dry2.out, /the project already holds 11\.19 GB for image; with this run 20\.11 GB/);
});

// ------------------------------------------------------------------------------------------------ 3. a cached file that does not match

test('3: a cached model file whose SHA-256 differs stops the run (exit 3) and stays as it is; --replace-mismatched replaces it', async t => {
  const s = setup(t);
  const vae = path.join(s.models, 'split_files/vae/ae.safetensors');
  fs.mkdirSync(path.dirname(vae), { recursive: true });
  fs.writeFileSync(vae, 'old bytes');
  const res = await s.fetch(['--entry', Z]);
  assert.equal(res.code, 3, res.out + res.err);
  assert.match(res.err, /split_files\/vae\/ae\.safetensors is already in the project but does not match the stack \(size\); it was left as it is\. Run again with --replace-mismatched to delete it and download it again/);
  assert.equal(fs.readFileSync(vae, 'utf8'), 'old bytes');
  assert.equal(s.calls.run.filter(([c, a]) => c === 'uvx' && a.includes('download')).length, 0, 'nothing was downloaded');
  const fixed = await s.fetch(['--entry', Z, '--replace-mismatched']);
  assert.equal(fixed.code, 0, fixed.err);
  assert.equal(fs.readFileSync(vae, 'utf8'), 'stand-in');
});

test('3: a cached runtime archive that does not match stops the run too, and is replaced only with --replace-mismatched', async t => {
  const good = makeZip(SAFE_ZIP);
  const { stack, asset } = withLinuxArchive(good);
  const s = setup(t, { stack, archives: { [asset]: good } });
  const rt = path.join(s.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/sd-test-linux-cpu');
  fs.mkdirSync(rt, { recursive: true });
  fs.writeFileSync(path.join(rt, asset), 'tampered');
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 3, res.out + res.err);
  assert.match(res.err, new RegExp(`${asset.replace(/\./g, '\\.')} is already in the project but does not match the stack`));
  assert.equal(fs.readFileSync(path.join(rt, asset), 'utf8'), 'tampered');
  const fixed = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime', '--replace-mismatched']);
  assert.equal(fixed.code, 0, fixed.err);
});

// ------------------------------------------------------------------------------------------------ 4. exit codes tell the truth

test('4: a refusal after a download is exit 4, keeps the verified files, records them, and says what was kept and removed', async t => {
  const s = setup(t, { refuseAt: 2 });
  const res = await s.fetch(['--entry', Z]);
  assert.equal(res.code, 4, res.out + res.err);
  assert.match(res.err, /stopped after writing: uvx was refused/);
  assert.match(res.err, /kept \(verified\): z_image_turbo-Q8_0\.gguf/);
  assert.match(res.err, /removed: none/);
  const manifest = readJson(path.join(s.models, 'manifest.json'));
  assert.deepEqual(manifest.files.map(f => f.path), ['z_image_turbo-Q8_0.gguf']);
  const help = await fetchStack.runCli(['help'], s.deps);
  assert.match(help.out, /4 stopped part-way: some files were written; the message lists what was kept and what was removed/);
});

test('4: a refused unpacker after a verified runtime download is exit 4 and names the archive it kept', async t => {
  const good = makeZip(SAFE_ZIP);
  const { stack, asset } = withLinuxArchive(good);
  const s = setup(t, { stack, archives: { [asset]: good }, refuseAt: 'unpack' });
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 4, res.out + res.err);
  assert.match(res.err, new RegExp(`kept \\(verified\\): .*${asset.replace(/\./g, '\\.')}`));
  assert.match(res.err, /nothing was unpacked/);
});

test('4: every refusal before the first write is exit 2 and leaves the project exactly as it was', async t => {
  const s = setup(t, { record: RECORD({ answeredBy: 'timeout' }) });
  const before = listing(s.cwd);
  const res = await s.fetch(['--entry', Z]);
  assert.equal(res.code, 2);
  assert.deepEqual(listing(s.cwd), before);
});

// ------------------------------------------------------------------------------------------------ 5. the need order

test('5: with little free disk the picks are the same whichever order the needs are given in, shown in the given order', async t => {
  const dir = useDir(t);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.freeDiskGiB = 11;
  const sheetFile = writeJson(dir, 'tight.json', sheet);
  const pick = async need => {
    const { deps } = makeDeps(useDir(t));
    const r = await triage.runCli(['options', '--sheet', sheetFile, '--stack', IMAGE, '--need', need, '--json'], deps);
    assert.equal(r.code, 0, r.err);
    return JSON.parse(r.out).options[0].picks.map(p => `${p.need}:${p.entry}:${p.precision}`);
  };
  const a = await pick('image,image-edit');
  const b = await pick('image-edit,image');
  assert.deepEqual(a, [...b].reverse(), 'the same picks, each list in its own given order');
  assert.equal(a.length, 2, 'both needs are covered');
  assert.deepEqual(a, [`image:${K}:q4_0`, `image-edit:${K}:q4_0`], 'one klein set covers both when there is no room for two sets');
});

// ------------------------------------------------------------------------------------------------ wording

test('wording: option B reads as a sentence with one service and with several, for sound and for image', async t => {
  const one = async (stackFile, need, sheet = 'nvidia-8') => {
    const { deps } = makeDeps(useDir(t));
    const r = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', stackFile, '--need', need, '--json', '--catalog', path.join(useDir(t), 'none')], deps);
    assert.equal(r.code, 0, r.err);
    return JSON.parse(r.out).options.find(o => o.letter === 'B').description;
  };
  assert.match(await one(IMAGE, 'image,image-edit'), /^The image-gen server for images and image edits and Comfy Cloud for images and image edits work on their own servers, so your prompt and any input image are sent to them and you pay them per use;/);
  assert.match(await one(stackPath('base'), 'music,sfx'), /^ElevenLabs makes music and sound effects on its own servers, so your text or audio is sent to it and you pay it per use;/);
  assert.match(await one(stackPath('base'), 'speech'), /^ElevenLabs for speech and Fish Audio for speech work on their own servers, so your text or audio is sent to them and you pay them per use;/);
});

test('wording: a need of another modality reads "not an image need" and "not a sound need"', async t => {
  const { deps } = makeDeps(useDir(t));
  const r = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', IMAGE, '--need', 'music'], deps);
  assert.equal(r.code, 2);
  assert.match(r.err, /not an image need: music/);
  const r2 = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'image'], deps);
  assert.match(r2.err, /not a sound need: image/);
  const s = readJson(IMAGE);
  s.entries[0].tasks = ['music'];
  assert.match(lib.validateStack(s).join(), /a task is not an image need/);
});

// ------------------------------------------------------------------------------------------------ the second review's findings

/** A gzip'd tar from raw 512-byte blocks built by `header` (for headers the builder above does not make). */
function rawTarGz(blocks) {
  return zlib.gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}
function rawHeader({ name, type = '0', size = 0, linkname = '', magic = 'ustar\0', version = '00', at345 = '' }) {
  const h = Buffer.alloc(512);
  h.write(name, 0, 'utf8');
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
  h.write('00000000000\0', 136); h.write('        ', 148); h.write(type, 156); h.write(linkname, 157);
  h.write(magic, 257, 'latin1'); h.write(version, 263, 'latin1'); h.write(at345, 345, 'latin1');
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
}
const pad = buf => [buf, Buffer.alloc((512 - (buf.length % 512)) % 512)];
const paxBody = records => Buffer.concat(Object.entries(records).map(([k, v]) => {
  const body = Buffer.from(` ${k}=${v}\n`, 'utf8');
  let len = body.length + 1;
  while (Buffer.byteLength(`${len}`) + body.length !== len) len += 1;
  return Buffer.concat([Buffer.from(`${len}`), body]);
}));

test('review 2: pax lengths count UTF-8 bytes, so a multi-byte record cannot hide a path after it', async t => {
  const pax = paxBody({ uname: 'éé', path: '../evil' });
  const buf = rawTarGz([rawHeader({ name: 'PaxHeader', type: 'x', size: pax.length }), ...pad(pax), rawHeader({ name: 'bin/ok' })]);
  const listed = await lib.listArchive(writeArchive(t, 'pax.tar.gz', buf));
  assert.equal(listed.members?.[0]?.name, '../evil');
  assert.ok(lib.archiveProblem(listed.members));
});

test('review 2: a pax global header that sets a path or a link path refuses the archive', async t => {
  const pax = paxBody({ linkpath: '../../outside' });
  const buf = rawTarGz([rawHeader({ name: 'Global', type: 'g', size: pax.length }), ...pad(pax), rawHeader({ name: 'bin/lib', type: '2', linkname: 'safe' })]);
  const listed = await lib.listArchive(writeArchive(t, 'g.tar.gz', buf));
  assert.match(listed.error, /pax global header/);
});

test('review 2: a GNU long link name and an old GNU header are read as tar reads them', async t => {
  const longLink = Buffer.from('../../outside\0');
  const k = rawTarGz([rawHeader({ name: '././@LongLink', type: 'K', size: longLink.length }), ...pad(longLink), rawHeader({ name: 'bin/lib', type: '2', linkname: 'safe' })]);
  const kl = await lib.listArchive(writeArchive(t, 'k.tar.gz', k));
  assert.equal(kl.members[0].linkname, '../../outside');
  assert.ok(lib.archiveProblem(kl.members));
  // Old GNU magic "ustar  ": bytes 345+ hold times, not a prefix, so "link -> ../outside" sits at the top and escapes.
  const old = rawTarGz([rawHeader({ name: 'link', type: '2', linkname: '../outside', magic: 'ustar ', version: ' \0', at345: '14567012345\0' })]);
  const ol = await lib.listArchive(writeArchive(t, 'old.tar.gz', old));
  assert.equal(ol.members[0].name, 'link');
  assert.ok(lib.archiveProblem(ol.members));
});

test('review 2: a zip symlink is seen whatever system made it, and zips that unzip reads differently are refused', async t => {
  const beos = await lib.listArchive(writeArchive(t, 'b.zip', makeZip([{ name: 'bin/sd', madeBy: 16, unixMode: 0o120777, data: '../../../outside' }])));
  assert.equal(beos.members[0].type, 'symbolic link');
  assert.ok(lib.archiveProblem(beos.members));
  // A zip with a trailing byte after its end record: the end record no longer closes the file.
  const trailing = Buffer.concat([makeZip(SAFE_ZIP), Buffer.from([0])]);
  assert.ok((await lib.listArchive(writeArchive(t, 't.zip', trailing))).error);
  // The directory holds two entries but the count says one.
  const two = makeZip([{ name: 'bin/ok', data: 'x' }, { name: '../evil.sh', data: 'x' }]);
  two.writeUInt16LE(1, two.length - 22 + 8);
  two.writeUInt16LE(1, two.length - 22 + 10);
  assert.ok((await lib.listArchive(writeArchive(t, 'c.zip', two))).error);
});

test('review 2: an Info-ZIP Unicode path that names another file refuses the zip', async t => {
  const zip = makeZip([{ name: 'bin/ok', data: 'x' }]);
  // Rebuild with a 0x7075 extra field in the central directory entry.
  const name = Buffer.from('bin/ok');
  const uni = Buffer.concat([Buffer.from([1]), Buffer.alloc(4), Buffer.from('../../evil.sh')]);
  const extra = Buffer.concat([Buffer.from([0x75, 0x70]), Buffer.from([uni.length, 0]), uni]);
  const cdStart = zip.readUInt32LE(zip.length - 22 + 16);
  const cdLen = zip.readUInt32LE(zip.length - 22 + 12);
  const ch = Buffer.from(zip.subarray(cdStart, cdStart + 46));
  ch.writeUInt16LE(extra.length, 30);
  const cd = Buffer.concat([ch, name, extra]);
  const end = Buffer.from(zip.subarray(zip.length - 22));
  end.writeUInt32LE(cd.length, 12);
  const rebuilt = Buffer.concat([zip.subarray(0, cdStart), cd, end]);
  assert.notEqual(cdLen, cd.length);
  const listed = await lib.listArchive(writeArchive(t, 'u.zip', rebuilt));
  assert.ok(listed.error || lib.archiveProblem(listed.members));
});

test('review 2: link chains, case-folded paths, backslashes and empty link names are refused', () => {
  const p = members => lib.archiveProblem(members);
  assert.ok(p([{ name: 'a/', type: 'dir' }, { name: 'a/up', type: 'symbolic link', linkname: '..' }, { name: 'a/esc', type: 'symbolic link', linkname: 'up/..' }]), 'chain');
  assert.ok(p([{ name: 'bin/', type: 'dir' }, { name: 'out', type: 'symbolic link', linkname: 'bin' }, { name: 'OUT/payload', type: 'file' }]), 'case');
  assert.ok(p([{ name: 'a\\b/link', type: 'symbolic link', linkname: '../../outside' }]), 'backslash in the name');
  assert.ok(p([{ name: 'link', type: 'symbolic link', linkname: 'x\\y/../../outside' }]), 'backslash in the target');
  assert.ok(p([{ name: './', type: 'symbolic link', linkname: 'x' }]), 'a link that names the folder');
  assert.ok(p([{ name: 'l', type: 'symbolic link', linkname: 'a\u0001b' }]), 'control character');
  assert.ok(p([{ name: 'l', type: 'symbolic link', linkname: 'x. ' }]), 'Windows alias');
  assert.equal(p([{ name: 'lib/a.so.1', type: 'file' }, { name: 'lib/a.so', type: 'symbolic link', linkname: 'a.so.1' }]), null, 'a library link');
});

test('review 2: a second run over a safe unpack with library links goes ahead; a link out of the folder still refuses', async t => {
  const good = makeZip(SAFE_ZIP);
  const { stack, asset } = withLinuxArchive(good);
  const s = setup(t, { stack, archives: { [asset]: good } });
  const rt = path.join(s.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/sd-test-linux-cpu');
  fs.mkdirSync(path.join(rt, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(rt, 'lib', 'a.so.1'), 'x');
  let made = true;
  try { fs.symlinkSync('a.so.1', path.join(rt, 'lib', 'a.so'), 'file'); } catch { made = false; }
  if (!made) { t.skip('this system cannot make a file link without privileges'); return; }
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 0, res.out + res.err);
});

test('review 2: a companion archive written through a link the first archive left is refused', async t => {
  const main = makeTarGz([{ name: 'bin/', type: '5' }, { name: 'lib', type: '2', linkname: 'bin' }]);
  const companion = makeTarGz([{ name: 'lib/payload', data: 'x' }]);
  const stack = readJson(IMAGE);
  const b = stack.runtimes[0].builds.find(x => x.os === 'linux' && x.backend === 'cpu');
  Object.assign(b, { asset: 'main.tar.gz', bytes: main.length, sha256: sha(main), companion: { asset: 'comp.tar.gz', bytes: companion.length, sha256: sha(companion) } });
  const unpacked = [];
  const s = setup(t, { stack, archives: { 'main.tar.gz': main, 'comp.tar.gz': companion } });
  const realRun = s.deps.run;
  s.deps.run = async (cmd, args, opts) => {
    if (cmd === 'tar') {
      // Stand in for tar: create the link the main archive holds.
      const dir = args[args.indexOf('-C') + 1];
      if (args[1].endsWith('main.tar.gz')) { fs.mkdirSync(path.join(dir, 'bin'), { recursive: true }); fs.symlinkSync(path.join(dir, 'bin'), path.join(dir, 'lib'), 'junction'); }
      unpacked.push(path.basename(args[1]));
      return ok();
    }
    return realRun(cmd, args, opts);
  };
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 4, res.out + res.err);
  assert.match(res.err, /comp\.tar\.gz holds an unsafe member .*written through a link already in the folder/);
  assert.match(res.err, /kept \(verified\): .*main\.tar\.gz/);
  assert.match(res.err, /removed: comp\.tar\.gz \(unsafe\)/);
  assert.deepEqual(unpacked, ['main.tar.gz']);
});

test('review 2: a same-size cached file with a different SHA-256 stops the run, and an unreadable one does too', async t => {
  const s = setup(t);
  const vae = path.join(s.models, 'split_files/vae/ae.safetensors');
  fs.mkdirSync(path.dirname(vae), { recursive: true });
  fs.writeFileSync(vae, 'x');
  const row = s.stack.entries.find(e => e.id === Z).packages[0].files[2];
  s.deps.hashFile = async () => ({ bytes: row.bytes, sha256: '0'.repeat(64) });
  const res = await s.fetch(['--entry', Z]);
  assert.equal(res.code, 3);
  assert.match(res.err, /ae\.safetensors is already in the project but does not match the stack \(sha256\)/);
  s.deps.hashFile = async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); };
  const res2 = await s.fetch(['--entry', Z]);
  assert.equal(res2.code, 3);
  assert.match(res2.err, /cannot be read; it was left as it is/);
});

test('review 2: the 20 GB total counts the runtime archives recorded in a marker', async t => {
  const s = setup(t);
  const stack = s.stack;
  const cuda = stack.runtimes[0].builds.find(b => b.backend === 'cuda');
  const dir = path.join(s.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96', cuda.asset.replace(/\.zip$/, ''));
  writeJson(dir, '.unpacked.json', { schema: fetchStack.UNPACKED_SCHEMA, assets: { [cuda.asset]: cuda.sha256 } });
  // 0.41 GB of runtime held; with Z (11.19) and klein (8.92) the total passes 20 GB though neither run alone does.
  assert.equal((await s.fetch(['--entry', Z])).code, 0);
  const second = await s.fetch(['--entry', K]);
  assert.equal(second.code, 2);
  assert.match(second.err, /already holds 11\.61 GB for image and this run adds 8\.92 GB, 20\.52 GB in all/);
});

test('review 2: a stop after a replaced file is exit 4 and lists what it removed, even when nothing new was kept', async t => {
  const s = setup(t, { refuseAt: 1 });
  const target = path.join(s.models, 'z_image_turbo-Q8_0.gguf');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'old');
  const res = await s.fetch(['--entry', Z, '--replace-mismatched']);
  assert.equal(res.code, 4, res.out + res.err);
  assert.match(res.err, /removed: z_image_turbo-Q8_0\.gguf \(did not match, replaced on request\)/);
});

test('review 2: needs of a modality without a list are still fitted in one fixed order', () => {
  const stack = readJson(IMAGE);
  stack.modality = 'other';
  const sheet = readJson(sheetPath('nvidia-8'));
  const pick = needs => triage.buildOptions({ sheet, stack, needs }).options[0].picks.map(p => `${p.need}:${p.entry}`).sort();
  assert.deepEqual(pick(['image', 'image-edit']), pick(['image-edit', 'image']));
});

// ------------------------------------------------------------------------------------------------ the third review's findings

const refusedList = listed => listed.error ?? lib.archiveProblem(listed.members);

const chainLayouts = [
  [{ name: 'libfoo.so.1.2', data: 'lib' }, { name: 'libfoo.so.1', type: '2', linkname: 'libfoo.so.1.2' }, { name: 'libfoo.so', type: '2', linkname: 'libfoo.so.1' }],
  [{ name: 'Versions/A/Foo', data: 'lib' }, { name: 'Versions/Current', type: '2', linkname: 'A' }, { name: 'Foo', type: '2', linkname: 'Versions/Current/Foo' }],
];

for (const [file, inner, outer] of chainLayouts) {
  test('library links in one archive and split across main and companion: ' + outer.name, async t => {
    const list = entries => lib.listArchive(writeArchive(t, 'layout.tar.gz', makeTarGz(entries)));
    assert.equal(refusedList(await list([outer, inner, file])), null);
    for (const [main, companion] of [[[file, inner], [outer]], [[outer], [inner, file]]]) {
      const first = await list(main);
      assert.equal(refusedList(first), null);
      const existing = first.members.filter(m => m.type === 'symbolic link').map(m => ({ name: m.name, target: m.linkname }));
      assert.equal(lib.archiveProblem((await list(companion)).members, existing), null);
    }
  });
}

for (const [file, inner, outer] of chainLayouts) {
  for (const [mainEntries, companionEntries] of [[[file, inner], [outer]], [[outer], [inner, file]]]) {
    test('fetch accepts ' + outer.name + ' with ' + mainEntries.at(-1).name + ' in the main archive', async t => {
      const main = makeTarGz(mainEntries);
      const companion = makeTarGz(companionEntries);
      const { stack } = withLinuxArchive(main, 'main.tar.gz');
      const build = stack.runtimes[0].builds.find(b => b.asset === 'main.tar.gz');
      build.companion = { asset: 'comp.tar.gz', bytes: companion.length, sha256: sha(companion) };
      const s = setup(t, { stack, archives: { 'main.tar.gz': main, 'comp.tar.gz': companion } });
      const run = s.deps.run;
      s.deps.run = async (cmd, args, opts) => {
        if (cmd === 'tar' && args[1].endsWith('main.tar.gz')) {
          const dir = args[args.indexOf('-C') + 1];
          for (const entry of mainEntries) {
            const dest = path.join(dir, entry.name);
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            if (entry.type === '2') {
              try { fs.symlinkSync(entry.linkname, dest, entry.name === 'Versions/Current' ? 'dir' : 'file'); }
              catch (error) { if (error.code !== 'EPERM') throw error; t.skip('file symlinks require privileges'); return ok(); }
            } else fs.writeFileSync(dest, entry.data);
          }
        }
        return run(cmd, args, opts);
      };
      const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
      assert.equal(res.code, 0, res.err);
      assert.deepEqual(s.unpack.map(([, , archive]) => path.basename(archive)), ['main.tar.gz', 'comp.tar.gz']);
    });
  }
}

test('review 3 (2): GNU sparse metadata and pax keys that name a file this listing does not apply refuse the archive', async t => {
  const cases = {
    'a GNU.sparse.name key': [{ name: 'placeholder', pax: { 'GNU.sparse.name': 'weights.bin' }, data: 'x' }],
    'a GNU.sparse.major key': [{ name: 'placeholder', pax: { 'GNU.sparse.major': '1', 'GNU.sparse.minor': '0' }, data: 'x' }],
    'a GNU.sparse.realsize key': [{ name: 'placeholder', pax: { 'GNU.sparse.realsize': '10' }, data: 'x' }],
    'a hdrcharset key': [{ name: 'placeholder', pax: { hdrcharset: 'BINARY' }, data: 'x' }],
  };
  for (const [what, entries] of Object.entries(cases)) {
    const listed = await lib.listArchive(writeArchive(t, 'sparse.tar.gz', makeTarGz([...SAFE_TAR, ...entries])));
    assert.match(listed.error ?? '', /sparse|name a file|pax/, what);
  }
  const global = paxBody({ 'GNU.sparse.name': 'weights.bin' });
  const g = rawTarGz([rawHeader({ name: 'Global', type: 'g', size: global.length }), ...pad(global), rawHeader({ name: 'placeholder' })]);
  assert.match((await lib.listArchive(writeArchive(t, 'g.tar.gz', g))).error ?? '', /sparse|name a file|pax/, 'global');
  const sparse = await lib.listArchive(writeArchive(t, 's.tar.gz', makeTarGz([...SAFE_TAR, { name: 'big', type: 'S', data: 'x' }])));
  assert.ok(refusedList(sparse), 'typeflag S');
  const plain = await lib.listArchive(writeArchive(t, 'p.tar.gz', makeTarGz([...SAFE_TAR, { name: 'placeholder', pax: { uname: 'someone', mtime: '1.5' }, data: 'x' }])));
  assert.equal(refusedList(plain), null, 'ordinary pax keys still pass');
});

test('review 3 (3): zip names compare as raw bytes, and a name that is not valid UTF-8 (flag set) or not ASCII (flag unset) is refused', async t => {
  const list = async entries => lib.listArchive(writeArchive(t, 'n.zip', makeZip([...SAFE_ZIP, ...entries])));
  const b = bytes => Buffer.from([0x62, ...bytes]);
  assert.ok(refusedList(await list([{ nameBuf: b([0xff]), localBuf: b([0xfe]), data: 'x' }])), 'ff against fe, flag unset');
  assert.ok(refusedList(await list([{ nameBuf: b([0xff]), localBuf: b([0xfe]), flags: 0x800, data: 'x' }])), 'ff against fe, flag set');
  assert.ok(refusedList(await list([{ nameBuf: b([0xff]), localBuf: b([0xff]), flags: 0x800, data: 'x' }])), 'invalid UTF-8 under the UTF-8 flag');
  assert.ok(refusedList(await list([{ nameBuf: Buffer.from('café'), localBuf: Buffer.from('café'), data: 'x' }])), 'bytes above 0x7f without the flag: no cp437 guess');
  assert.equal(refusedList(await list([{ nameBuf: Buffer.from('café'), localBuf: Buffer.from('café'), flags: 0x800, data: 'x' }])), null, 'valid UTF-8 under the flag passes');
});

test('review 3 (4): a hard link names an exact earlier file, and two members on one destination are refused', async t => {
  const p = members => lib.archiveProblem(members);
  const file = name => ({ name, type: 'file' });
  assert.equal(p([file('a'), { name: 'h', type: 'hard link', linkname: 'a' }]), null, 'exact name');
  assert.ok(p([file('a'), { name: 'h', type: 'hard link', linkname: 'A' }]), 'another case is another file');
  assert.ok(p([{ name: 'current', type: 'symbolic link', linkname: 'lib/x' }, file('lib/x'), file('current')]), 'a link and a file both named current');
  assert.ok(p([file('current'), { name: 'current', type: 'symbolic link', linkname: 'lib/x' }]), 'the other order');
  assert.ok(p([file('bin/x'), file('Bin/X')]), 'case');
  assert.ok(p([file('café'), file('café')]), 'Unicode normalisation');
  assert.match(p([file('a/b'), file('./a/b')]), /lands on the same place/, 'the same path written two ways');
  assert.match(p([file('a/b'), file('a/B')]), /lands on the same place|collides .*by spelling/, 'case-folded aliases are refused before the destination collision check');
  assert.match(p([file('a/b'), file('./a//b')]), /empty segment/, 'an empty segment is refused before the duplicate check');
  assert.ok(p([file('x'), { name: 'x/', type: 'dir' }]), 'a file and a folder');
  assert.equal(p([{ name: 'bin/', type: 'dir' }, file('bin/x'), { name: 'bin/', type: 'dir' }]), null, 'a folder listed twice');
  const tar = await lib.listArchive(writeArchive(t, 'd.tar.gz', makeTarGz([...SAFE_TAR, { name: 'lib/y', type: '2', linkname: 'x' }, { name: 'lib/y', data: 'z' }])));
  assert.ok(refusedList(tar), 'a duplicate in a real tar');
});

test('review 3 (7): held runtime archives of two folders count by their destination, not by their file name', async t => {
  const stack = readJson(IMAGE);
  const rt1 = stack.runtimes[0];
  const rt2 = structuredClone(rt1);
  Object.assign(rt2, { id: 'sdcpp-two', name: 'example/sdcpp-two', pin: 'example-sdcpp-two', tag: 'v2' });
  const marks = [[rt1, 'a'], [rt2, 'b']].map(([rt, ch]) => {
    rt.builds = [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'runtime.zip', bytes: 8e9, sha256: ch.repeat(64) }];
    return [rt, ch.repeat(64)];
  });
  stack.runtimes.push(rt2);
  const big = stack.entries.find(e => e.id === Z);
  big.packages[0].files = [{ ...big.packages[0].files[0], path: 'big/model.gguf', bytes: 5e9, sha256: 'c'.repeat(64) }];
  // No sheet in this case: this stack carries only Linux CPU builds, so a machine either finds no build for its OS or fits
  // the q4_k rung first (cpuPrefer), changing the 5 GB figure below. The recorded stable-diffusion-cpp route takes the run
  // past the no-sheet route gate that the shipped stack's routeOrder adds.
  const s = setup(t, { stack, record: RECORD({ route: 'stable-diffusion-cpp' }) });
  for (const [rt, digest] of marks) {
    writeJson(path.join(s.cwd, 'proj/media/runtimes', rt.id, rt.tag, 'runtime'), '.unpacked.json', { schema: fetchStack.UNPACKED_SCHEMA, assets: { 'runtime.zip': digest } });
  }
  assert.deepEqual(lib.validateStack(stack), []);
  const res = await s.fetch(['--entry', Z, '--dry-run'], { sheet: false });
  assert.equal(res.code, 2, res.out + res.err);
  assert.match(res.err, /the project already holds 16 GB for image and this run adds 5 GB, 21 GB in all/);
});

test('review 3 (8): a refusal after the main archive was unpacked is exit 4, and a download the runner refuses before writing is exit 2', async t => {
  const main = makeTarGz([{ name: 'bin/', type: '5' }, { name: 'bin/tool', data: 'x' }]);
  const companion = makeTarGz([{ name: 'extra/', type: '5' }]);
  const stack = readJson(IMAGE);
  const b = stack.runtimes[0].builds.find(x => x.os === 'linux' && x.backend === 'cpu');
  Object.assign(b, { asset: 'main.tar.gz', bytes: main.length, sha256: sha(main), companion: { asset: 'comp.tar.gz', bytes: companion.length, sha256: sha(companion) } });
  const s = setup(t, { stack, archives: { 'main.tar.gz': main, 'comp.tar.gz': companion } });
  const pkg = stack.entries.find(e => e.id === K).packages.at(-1).id;
  assert.equal((await s.fetch(['--entry', K, '--package', pkg, '--sheet', sheetPath('cpu-only-16')])).code, 0, 'models first');
  const rt = path.join(s.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/main');
  fs.mkdirSync(rt, { recursive: true });
  fs.writeFileSync(path.join(rt, 'main.tar.gz'), main);
  const realRun = s.deps.run;
  s.deps.run = async (cmd, args, opts) => {
    if (cmd === 'tar') {
      const dir = args[args.indexOf('-C') + 1];
      fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
      fs.symlinkSync(path.join(dir, 'bin'), path.join(dir, 'comp.tar.gz'), 'junction');
      return ok();
    }
    return realRun(cmd, args, opts);
  };
  const res = await s.fetch(['--entry', K, '--package', pkg, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 4, res.out + res.err);
  assert.match(res.err, /stopped after writing: comp\.tar\.gz is a link/);

  const refusedFirst = setup(t, { refuseAt: 1 });
  const before = listing(refusedFirst.cwd);
  const first = await refusedFirst.fetch(['--entry', Z]);
  assert.equal(first.code, 2, first.out + first.err);
  assert.match(first.err, /uvx was refused/);
  assert.deepEqual(listing(refusedFirst.cwd), before, 'nothing was written');
});

// ------------------------------------------------------------------------------------------------ the Antigravity (Gemini) cross-host review

/** A 512-byte header with its size field replaced by `bytes` (12 bytes) and the checksum recomputed. */
function withSizeField(header, bytes) {
  bytes.copy(header, 124);
  header.write('        ', 148);
  let sum = 0;
  for (const b of header) sum += b;
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return header;
}

test('Antigravity 1: a directory, link or other non-file member with a size is refused, not skipped over', async t => {
  const hidden = [rawHeader({ name: '../../evil.sh', size: 5 }), ...pad(Buffer.from('hello'))];
  for (const [type, extra] of [['5', {}], ['2', { linkname: 'a' }], ['1', { linkname: 'a' }], ['6', {}], ['D', {}]]) {
    const buf = rawTarGz([rawHeader({ name: 'bin/', type, size: 1024, ...extra }), ...hidden]);
    assert.match(refusedList(await lib.listArchive(writeArchive(t, `n${type}.tar.gz`, buf))) ?? '', /not a regular file/, `type ${type}`);
  }
  const pax = paxBody({ size: '1024' });
  const viaPax = rawTarGz([rawHeader({ name: 'P', type: 'x', size: pax.length }), ...pad(pax), rawHeader({ name: 'bin/', type: '5' }), ...hidden]);
  assert.match(refusedList(await lib.listArchive(writeArchive(t, 'pax.tar.gz', viaPax))) ?? '', /not a regular file/, 'a pax size on a folder');
  assert.equal(refusedList(await lib.listArchive(writeArchive(t, 'ok.tar.gz', makeTarGz(SAFE_TAR)))), null, 'size 0 on folders and links still passes');
});

test('Antigravity 2: a Zip64 end record is always read; a mismatch, an unexpected record, disk numbers, per-disk counts and a gap are refused', async t => {
  const clean = makeZip([{ name: 'bin/one', data: 'x' }, { name: 'bin/two', data: 'y' }]);
  const end = clean.subarray(-22);
  const body = clean.subarray(0, end.readUInt32LE(16));
  const cd = clean.subarray(body.length, -22);
  const rec = ({ disk = 0, cdDisk = 0, onDisk, total, size, offset, recSize = 44n }) => {
    const r = Buffer.alloc(56);
    r.writeUInt32LE(0x06064b50, 0); r.writeBigUInt64LE(recSize, 4); r.writeUInt16LE(45, 12); r.writeUInt16LE(45, 14);
    r.writeUInt32LE(disk, 16); r.writeUInt32LE(cdDisk, 20);
    r.writeBigUInt64LE(BigInt(onDisk), 24); r.writeBigUInt64LE(BigInt(total), 32); r.writeBigUInt64LE(BigInt(size), 40); r.writeBigUInt64LE(BigInt(offset), 48);
    return r;
  };
  const locator = (offset, { disk = 0, disks = 1 } = {}) => {
    const l = Buffer.alloc(20);
    l.writeUInt32LE(0x07064b50, 0); l.writeUInt32LE(disk, 4); l.writeBigUInt64LE(BigInt(offset), 8); l.writeUInt32LE(disks, 16);
    return l;
  };
  const eocd = ({ disk = 0, cdDisk = 0, onDisk, total, size, offset }) => {
    const e = Buffer.alloc(22);
    e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(disk, 4); e.writeUInt16LE(cdDisk, 6);
    e.writeUInt16LE(onDisk, 8); e.writeUInt16LE(total, 10); e.writeUInt32LE(size, 12); e.writeUInt32LE(offset, 16);
    return e;
  };
  const SENT = { onDisk: 0xffff, total: 0xffff, size: 0xffffffff, offset: 0xffffffff };
  const z64At = body.length + cd.length;
  const full = { onDisk: 2, total: 2, size: cd.length, offset: body.length };
  const build = ({ gap = 0, extension = Buffer.alloc(0), loc = z64At, locOver, legacyOver, recOver } = {}) => Buffer.concat([
    body, cd, Buffer.alloc(gap), rec({ ...full, recSize: 44n + BigInt(extension.length), ...recOver }), extension,
    locator(loc + gap, locOver), eocd({ ...SENT, ...legacyOver }),
  ]);
  const list = buf => lib.listArchive(writeArchive(t, 'end.zip', buf));
  for (const [what, buf, reason] of [
    ['record disk', build({ recOver: { disk: 1 } }), 'a zip64 record with a disk number or a count per disk'],
    ['directory disk', build({ recOver: { cdDisk: 1 } }), 'a zip64 record with a disk number or a count per disk'],
    ['per-disk count', build({ recOver: { onDisk: 1 } }), 'a zip64 record with a disk number or a count per disk'],
    ['locator disks', build({ locOver: { disks: 2 } }), 'a zip64 locator for more than one disk'],
    ['locator disk', build({ locOver: { disk: 1 } }), 'a zip64 locator for more than one disk'],
    ['locator position', build({ loc: z64At - 8 }), 'a zip64 record that is not where its locator says'],
    ['extension too short', build({ recOver: { recSize: 50n } }), 'a zip64 record with an invalid length'],
    ['length below fixed fields', build({ recOver: { recSize: 43n } }), 'a zip64 record with an invalid length'],
    ['unrepresentable length', build({ recOver: { recSize: 2n ** 63n } }), 'a zip64 record with an invalid length'],
    ['unsignalled count mismatch', build({ legacyOver: { ...full, total: 1, onDisk: 1 } }), 'a 32-bit end record that disagrees with the zip64 record'],
    ['offset mismatch', build({ legacyOver: { offset: 7 } }), 'a 32-bit end record that disagrees with the zip64 record'],
    ['zip64 directory gap', build({ gap: 1 }), 'the directory does not end where the end record begins'],
    ['classic disk', Buffer.concat([body, cd, eocd({ ...full, disk: 1 })]), 'it spans more than one disk'],
    ['classic per-disk count', Buffer.concat([body, cd, eocd({ ...full, onDisk: 1 })]), 'the entries on this disk differ from the total'],
    ['classic directory gap', Buffer.concat([body, cd, Buffer.alloc(3), end]), 'the directory does not end where the end record begins'],
    ['short classic directory with maximum count', Buffer.concat([body, cd, eocd({ ...full, onDisk: 65535, total: 65535 })]), 'a broken directory entry'],
  ]) {
    assert.equal((await list(buf)).error, 'it is not a readable zip (' + reason + ')', what);
  }
  for (const buf of [clean, build(), build({ extension: Buffer.alloc(6) })]) {
    assert.deepEqual((await list(buf)).members?.map(m => m.name), ['bin/one', 'bin/two']);
  }
});

const extraField = (id, data) => {
  const b = Buffer.alloc(4 + data.length);
  b.writeUInt16LE(id, 0); b.writeUInt16LE(data.length, 2); data.copy(b, 4);
  return b;
};
const unicodePath = text => extraField(0x7075, Buffer.concat([Buffer.from([1, 0, 0, 0, 0]), Buffer.from(text)]));

test('Antigravity 3: zip extra fields are parsed whole: a duplicate 0x7075 or 0x0001, a truncated field or trailing bytes refuse; the path compares as bytes', async t => {
  const list = async entry => lib.listArchive(writeArchive(t, 'x.zip', makeZip([...SAFE_ZIP, entry])));
  const base = { name: 'bin/ok', data: 'x' };
  assert.equal(refusedList(await list({ ...base, extra: unicodePath('bin/ok'), localExtra: unicodePath('bin/ok') })), null, 'one matching Unicode path passes');
  assert.equal(refusedList(await list({ ...base, extra: extraField(0x5455, Buffer.from([1, 0, 0, 0, 0])) })), null, 'an unrelated field passes');
  const dup = Buffer.concat([unicodePath('../../evil.sh'), unicodePath('bin/ok')]);
  assert.ok(refusedList(await list({ ...base, extra: dup })), 'two 0x7075 in the central entry');
  assert.ok(refusedList(await list({ ...base, localExtra: dup })), 'two 0x7075 in the local header');
  assert.ok(refusedList(await list({ ...base, extra: Buffer.concat([unicodePath('bin/ok'), unicodePath('bin/ok')]) })), 'two equal 0x7075 are still two');
  const z64 = extraField(0x0001, Buffer.alloc(8));
  assert.ok(refusedList(await list({ ...base, extra: Buffer.concat([z64, z64]) })), 'two 0x0001');
  assert.ok(refusedList(await list({ ...base, extra: Buffer.concat([unicodePath('bin/ok'), Buffer.from([1, 2, 3])]) })), 'trailing bytes in the central extra');
  assert.ok(refusedList(await list({ ...base, localExtra: Buffer.concat([unicodePath('bin/ok'), Buffer.from([1, 2, 3])]) })), 'trailing bytes in the local extra');
  const cut = extraField(0x7075, Buffer.alloc(20));
  assert.ok(refusedList(await list({ ...base, extra: cut.subarray(0, 12) })), 'a field longer than the extra');
  assert.ok(refusedList(await list({ ...base, extra: unicodePath('bin/other') })), 'a Unicode path that names another file');
  assert.ok(refusedList(await list({ ...base, extra: extraField(0x7075, Buffer.from([1, 0, 0])) })), 'a Unicode path field too short to hold a path');
});

test('Antigravity 4: a member whose metadata mixes a pax header with GNU long names, or repeats one, is refused', async t => {
  const longName = name => { const b = Buffer.from(`${name}\0`); return [rawHeader({ name: '././@LongLink', type: 'L', size: b.length }), ...pad(b)]; };
  const longLink = name => { const b = Buffer.from(`${name}\0`); return [rawHeader({ name: '././@LongLink', type: 'K', size: b.length }), ...pad(b)]; };
  const pax = records => { const b = paxBody(records); return [rawHeader({ name: 'PaxHeader', type: 'x', size: b.length }), ...pad(b)]; };
  const member = rawHeader({ name: 'placeholder' });
  const link = rawHeader({ name: 'l', type: '2', linkname: 'ok' });
  const cases = {
    'pax then GNU long name': [...pax({ path: '../../evil.sh' }), ...longName('bin/ok'), member],
    'GNU long name then pax': [...longName('bin/ok'), ...pax({ path: '../../evil.sh' }), member],
    'pax then GNU long link': [...pax({ linkpath: '../../evil' }), ...longLink('ok'), link],
    'a pax size then a GNU long name': [...pax({ size: '0' }), ...longName('bin/ok'), member],
    'two GNU long names': [...longName('../../evil.sh'), ...longName('bin/ok'), member],
    'two GNU long links': [...longLink('../../evil'), ...longLink('ok'), link],
    'two pax headers': [...pax({ path: '../../evil.sh' }), ...pax({ path: 'bin/ok' }), member],
  };
  for (const [what, blocks] of Object.entries(cases)) {
    assert.match(refusedList(await lib.listArchive(writeArchive(t, 'm.tar.gz', rawTarGz(blocks)))) ?? '', /more than one|mixes|both/, what);
  }
  const fine = rawTarGz([...longName('bin/a-long-name'), ...longLink('ok'), rawHeader({ name: 'l', type: '2', linkname: 'x' })]);
  assert.equal(refusedList(await lib.listArchive(writeArchive(t, 'f.tar.gz', fine))), null, 'one long name and one long link are fine');
  const twoMembers = rawTarGz([...pax({ path: 'bin/one' }), member, ...pax({ path: 'bin/two' }), member]);
  assert.equal(refusedList(await lib.listArchive(writeArchive(t, 't.tar.gz', twoMembers))), null, 'a header per member is fine');
});

test('Antigravity 6: existing links are resolved with incoming links, and a link over an existing folder is refused', async t => {
  const p = (members, links) => lib.archiveProblem(members, links);
  const sym = (name, linkname) => ({ name, type: 'symbolic link', linkname });
  assert.equal(p([sym('d1/d2', '..')], []), null, 'harmless alone');
  assert.match(p([sym('d1/d2', '..')], [{ name: 'a', target: 'd1/d2/..' }]) ?? '', /outside/, 'a link a -> d1/d2/.. would step above the root');
  assert.match(p([sym('d1/d2', '..')], [{ name: 'a', target: 'D1/D2' }]) ?? '', /spelling/i, 'a target cannot resolve through a differently spelled path');
  assert.equal(p([sym('d1/d2', '..')], [{ name: 'sub/b', target: '../d1/d2/x' }]), null, 'a link in a folder');
  assert.equal(p([sym('d1/d2', '..')], [{ name: 'a', target: 'other' }]), null, 'an unrelated link is harmless');
  assert.equal(p([sym('d1/d2', '..')], [{ name: 'a' }]), null, 'a link whose target is not known counts as unrelated for this rule');

  assert.match(p([sym('one', 'two'), sym('two', 'one')]) ?? '', /cycle/);
  assert.match(p([sym('one', 'two')], [{ name: 'two', target: 'one' }]) ?? '', /cycle/);

  const mainArchive = makeTarGz([{ name: 'bin/', type: '5' }]);
  const stackWith = companion => {
    const stack = readJson(IMAGE);
    const b = stack.runtimes[0].builds.find(x => x.os === 'linux' && x.backend === 'cpu');
    Object.assign(b, { asset: 'main.tar.gz', bytes: mainArchive.length, sha256: sha(mainArchive), companion: { asset: 'comp.tar.gz', bytes: companion.length, sha256: sha(companion) } });
    return stack;
  };
  const run = async (companion, prepare, keepArchive = false) => {
    const s = setup(t, { stack: stackWith(companion), archives: { 'main.tar.gz': mainArchive, 'comp.tar.gz': companion } });
    if (keepArchive) {
      const unlink = s.deps.unlink;
      s.deps.unlink = file => {
        if (path.basename(file) === 'comp.tar.gz') throw new Error('busy');
        unlink(file);
      };
    }
    const unpacked = [];
    const realRun = s.deps.run;
    s.deps.run = async (cmd, args, opts) => {
      if (cmd === 'tar') {
        const dir = args[args.indexOf('-C') + 1];
        if (args[1].endsWith('main.tar.gz')) prepare(dir);
        unpacked.push(path.basename(args[1]));
        return ok();
      }
      return realRun(cmd, args, opts);
    };
    const res = await s.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
    return { res, unpacked };
  };
  const throughOther = await run(makeTarGz([{ name: 'd1/d2', type: '2', linkname: '..' }]), dir => {
    fs.mkdirSync(path.join(dir, 'd1/d2'), { recursive: true });
    fs.symlinkSync(path.join(dir, 'd1/d2'), path.join(dir, 'a'), 'junction');
  });
  assert.equal(throughOther.res.code, 4, throughOther.res.out + throughOther.res.err);
  assert.match(throughOther.res.err, /comp\.tar\.gz holds an unsafe member .*d1.d2.*folder already/);
  assert.deepEqual(throughOther.unpacked, ['main.tar.gz']);
  const overFolder = await run(makeTarGz([{ name: 'lib', type: '2', linkname: 'bin' }]), dir => fs.mkdirSync(path.join(dir, 'lib'), { recursive: true }));
  assert.equal(overFolder.res.code, 4, overFolder.res.out + overFolder.res.err);
  assert.match(overFolder.res.err, /comp\.tar\.gz holds an unsafe member .*lib.*folder already/);
  assert.deepEqual(overFolder.unpacked, ['main.tar.gz']);
  const busy = await run(makeTarGz([{ name: 'lib', type: '2', linkname: 'bin' }]), dir => fs.mkdirSync(path.join(dir, 'lib')), true);
  assert.equal(busy.res.code, 4, busy.res.err);
  assert.match(busy.res.err, /could not remove/);
  assert.match(busy.res.err, /removed: none/);
  assert.deepEqual(busy.unpacked, ['main.tar.gz']);
});

test('runtime link resolution uses exact names, rejects aliases, and bounds iterative walks', () => {
  const p = (members, links) => lib.archiveProblem(members, links);
  const file = name => ({ name, type: 'file' });
  const sym = (name, linkname) => ({ name, type: 'symbolic link', linkname });

  assert.match(p([file('LIB/foo'), sym('current', 'lib/foo')]) ?? '', /spelling|name/i, 'a target cannot borrow a different-spelled archive member');
  assert.match(p([file('café'), sym('current', 'cafe\u0301')]) ?? '', /spelling|name/i, 'NFC-equivalent spellings are not aliases for lookup');
  assert.match(p([sym('Lib/current', 'target')], [{ name: 'lib/current', target: 'target' }]) ?? '', /same place|collision|spelling/i, 'archive and existing links cannot fold to different spellings');
  assert.match(p([file('pkg\\tool'), { name: 'copy', type: 'hard link', linkname: 'pkg/tool' }]) ?? '', /backslash/i, 'a regular member cannot contain a backslash');

  assert.equal(p([
    file('libfoo.so.1.2'), sym('libfoo.so.1', 'libfoo.so.1.2'), sym('libfoo.so', 'libfoo.so.1'),
  ]), null, 'a normal chained library link passes');
  assert.equal(p([file('Versions/A'), sym('Versions/Current', 'A'), sym('Foo', 'Versions/Current')]), null, 'a macOS version link passes');

  const deep = Array.from({ length: 42 }, (_, i) => sym(`l${i}`, i === 41 ? 'end' : `l${i + 1}`));
  assert.match(p(deep) ?? '', /hop|limit/i, 'a chain beyond the hop limit refuses clearly');
  const many = Array.from({ length: 10001 }, (_, i) => sym(`l${i}`, 'missing'));
  assert.match(p(many) ?? '', /work|limit/i, 'total graph work is bounded');
});

test('Antigravity 7: a target whose first segment is manifest.json or converted.json is reserved, and a stack path is checked as fetch-stack checks it', () => {
  const withPath = (plain, file, repo) => {
    const s = readJson(stackPath('multi-maker'));
    if (plain) delete s.entries[0].makers;
    else if (repo) { s.entries[0].makers = s.entries[0].makers.map(r => (r === s.entries[0].maker ? repo : r)); s.entries[0].maker = repo; s.entries[0].packages[0].files[0].repo = repo; }
    s.entries[0].packages[0].files[0].path = file;
    return s;
  };
  const errors = (plain, file, repo) => lib.validateStack(withPath(plain, file, repo));
  for (const file of ['manifest.json/x.gguf', 'Manifest.JSON/x.gguf', 'converted.json/x.gguf', 'converted.json./x.gguf', 'manifest.json']) {
    assert.ok(errors(true, file).some(e => /reserved/.test(e)), `modality root: ${file}`);
  }
  for (const file of ['manifest.json/x.gguf', 'converted.json/x.gguf']) {
    assert.ok(errors(false, file).some(e => /reserved/.test(e)), `repository folder: ${file}`);
  }
  assert.ok(errors(false, 'x.gguf', 'manifest.json/r').some(e => /reserved/.test(e)), 'a maker repository named manifest.json/r');
  assert.ok(errors(false, 'x.gguf', 'converted.json/r').some(e => /reserved/.test(e)), 'a maker repository named converted.json/r');
  for (const file of ['./a.gguf', '\\a.gguf', 'a\\b.gguf', 'a//b.gguf', 'a/./b.gguf', 'a/../b.gguf', '/a.gguf', 'a/', '-x.gguf', 'C:/a.gguf']) {
    assert.ok(errors(true, file).some(e => /plain relative path/.test(e)), `a path that is not plain: ${file}`);
  }
  for (const file of ['a.gguf', 'sub/dir/a.gguf', 'manifest.json.bak', 'sub/manifest.json']) {
    assert.deepEqual(errors(true, file).filter(e => /reserved|plain relative/.test(e)), [], file);
  }
});

test('Antigravity 8: a tar size in base-256 must be a plain positive number, and a stream that ends inside a member is refused', async t => {
  const field = (first, tail = 5, mid = []) => Buffer.from([first, ...mid, ...new Array(11 - mid.length - 1).fill(0), tail]);
  const list = async (size, ...after) => lib.listArchive(writeArchive(t, 's.tar.gz', rawTarGz([withSizeField(rawHeader({ name: 'bin/a' }), size), ...after])));
  const five = [Buffer.from('hello'), Buffer.alloc(507)];
  assert.equal(refusedList(await list(field(0x80), ...five)), null, 'a base-256 five passes');
  assert.match(refusedList(await list(field(0x81), ...five)) ?? '', /size/, 'low bits of the first byte set');
  assert.match(refusedList(await list(field(0xff), ...five)) ?? '', /size/, 'a negative number');
  assert.match(refusedList(await list(field(0x80, 5, [1]), ...five)) ?? '', /size/, 'a value that is no safe integer');
  assert.match(refusedList(await list(field(0xc0), ...five)) ?? '', /size/, 'the sign bit alone');
  const cut = buf => zlib.gzipSync(buf);
  assert.match(refusedList(await lib.listArchive(writeArchive(t, 'c1.tar.gz', cut(Buffer.concat([rawHeader({ name: 'a', size: 1024 }), Buffer.alloc(512)]))))) ?? '', /ends inside/, 'a payload cut short');
  assert.match(refusedList(await lib.listArchive(writeArchive(t, 'c2.tar.gz', cut(rawHeader({ name: 'a', size: 1024 }))))) ?? '', /ends inside/, 'a payload missing');
  const pax = paxBody({ path: 'bin/x' });
  assert.match(refusedList(await lib.listArchive(writeArchive(t, 'c3.tar.gz', cut(Buffer.concat([rawHeader({ name: 'P', type: 'x', size: pax.length }), Buffer.alloc(100)]))))) ?? '', /ends inside/, 'a metadata body cut short');
  assert.match(refusedList(await lib.listArchive(writeArchive(t, 'c4.tar.gz', cut(Buffer.concat([rawHeader({ name: 'P', type: 'x', size: pax.length }), ...pad(pax), Buffer.alloc(1024)]))))) ?? '', /ends inside/, 'metadata with no member after it');
});

test('Antigravity 9: a zip entry that is encrypted, whose local and central sizes differ, or a link with a data descriptor, is refused', async t => {
  const list = async entry => lib.listArchive(writeArchive(t, 'e.zip', makeZip([...SAFE_ZIP, entry])));
  assert.ok(refusedList(await list({ name: 'bin/ok', data: 'x', flags: 0x1 })), 'encrypted');
  assert.ok(refusedList(await list({ name: 'bin/ok', data: 'x', flags: 0x41 })), 'strongly encrypted');
  assert.ok(refusedList(await list({ name: 'bin/ok', data: 'x', local: { comp: 9 } })), 'local compressed size differs');
  assert.ok(refusedList(await list({ name: 'bin/ok', data: 'x', local: { size: 9 } })), 'local size differs');
  assert.ok(refusedList(await list({ name: 'bin/ok', data: 'x', local: { crc: 1 } })), 'local CRC differs');
  assert.ok(refusedList(await list({ name: 'bin/ok', data: 'x', cd: { comp: 9 } })), 'central size differs');
  assert.ok(refusedList(await list({ name: 'a.so', unixMode: 0o120777, data: 'a.so.0', local: { comp: 20 } })), 'a link whose local size is larger than the central one');
  assert.ok(refusedList(await list({ name: 'a.so', unixMode: 0o120777, data: 'a.so.0', flags: 0x8, local: { comp: 0, size: 0, crc: 0 } })), 'a link with a data descriptor');
  for (const signed of [false, true]) {
    const entry = { name: 'bin/ok', data: 'x', flags: 8, local: { comp: 0, size: 0, crc: 0 }, descriptor: descriptor({ signed }) };
    assert.equal(refusedList(await list(entry)), null, 'a streamed file with zero local sizes');
  }
  assert.equal(refusedList(await list({ name: 'a.so', unixMode: 0o120777, data: 'a.so.0' })), null, 'a plain link passes');
});

function zip64Values(...values) {
  const buf = Buffer.alloc(8 * values.length);
  values.forEach((v, i) => buf.writeBigUInt64LE(BigInt(v), i * 8));
  return extraField(1, buf);
}

function descriptor({ signed = true, wide = false, crc = zlib.crc32('x'), compressed = 1, size = 1 } = {}) {
  const start = signed ? 4 : 0;
  const buf = Buffer.alloc(start + (wide ? 20 : 12));
  if (signed) buf.writeUInt32LE(0x08074b50);
  buf.writeUInt32LE(crc, start);
  if (wide) {
    buf.writeBigUInt64LE(BigInt(compressed), start + 4);
    buf.writeBigUInt64LE(BigInt(size), start + 12);
  } else {
    buf.writeUInt32LE(compressed, start + 4);
    buf.writeUInt32LE(size, start + 8);
  }
  return buf;
}

test('Zip64 sizes come from each header independently', async t => {
  const sent = { size: 0xffffffff, comp: 0xffffffff };
  const list = fields => lib.listArchive(writeArchive(t, 'forced.zip', makeZip([{ name: 'x', data: 'x', ...fields }])));
  for (const fields of [{ local: sent, localExtra: zip64Values(1, 1) }, { cd: sent, extra: zip64Values(1, 1) }]) {
    assert.deepEqual((await list(fields)).members, [{ name: 'x', type: 'file', size: 1 }]);
  }
  for (const [localSize, compressed] of [[2, 1], [1, 2]]) {
    assert.match(refusedList(await list({ local: sent, cd: sent, localExtra: zip64Values(localSize, compressed), extra: zip64Values(1, 1) })), /differ in size or CRC/);
  }
  for (const fields of [{ local: sent }, { local: sent, localExtra: zip64Values(1) }, { cd: sent }, { cd: sent, extra: zip64Values(1) }]) {
    assert.match(refusedList(await list(fields)), /zip64/i);
  }
});

test('streamed zip entries require matching flags and a complete, matching descriptor', async t => {
  const entry = { name: 'x', data: 'x', flags: 8, local: { crc: 0, size: 0, comp: 0 } };
  const list = fields => lib.listArchive(writeArchive(t, 'stream.zip', makeZip([{ ...entry, ...fields }])));
  for (const fields of [{ localFlags: 0 }, { flags: 0, localFlags: 8 }]) {
    assert.match(refusedList(await list(fields)), /descriptor flag/);
  }
  for (const signed of [false, true]) {
    for (const wide of [false, true]) {
      const fields = wide ? { local: { crc: 0, size: 0xffffffff, comp: 0xffffffff }, localExtra: zip64Values(0, 0) } : {};
      const bytes = descriptor({ signed, wide });
      assert.equal(refusedList(await list({ ...fields, descriptor: bytes })), null);
      for (const bad of [bytes.subarray(0, -1), ...[{ crc: 7 }, { compressed: 2 }, { size: 2 }].map(values => descriptor({ signed, wide, ...values }))]) {
        assert.match(refusedList(await list({ ...fields, descriptor: bad })), /data descriptor/);
      }
    }
  }
  assert.match(refusedList(await list({})), /data descriptor/);
  assert.match(refusedList(await list({ unixMode: 0o120777, descriptor: descriptor() })), /link with a data descriptor/);
});

test('a classic zip can contain exactly 65535 entries', async t => {
  const entries = Array.from({ length: 65535 }, (_, i) => ({ name: String(i) }));
  const listed = await lib.listArchive(writeArchive(t, 'classic.zip', makeZip(entries)));
  assert.equal(listed.members?.length, entries.length, listed.error);
  assert.equal(listed.members.at(-1).name, '65534');
});

test('a pax size of zero cannot mask a nonzero directory header size', async t => {
  const pax = paxBody({ size: '0' });
  const bytes = rawTarGz([rawHeader({ name: 'P', type: 'x', size: pax.length }), ...pad(pax), rawHeader({ name: 'dir', type: '5', size: 1 })]);
  assert.match((await lib.listArchive(writeArchive(t, 'size.tar.gz', bytes))).error, /not a regular file/);
});

test('partial tar header at EOF allows only zero padding', async t => {
  const list = tail => lib.listArchive(writeArchive(t, 'end.tar.gz', zlib.gzipSync(Buffer.concat([rawHeader({ name: 'one' }), tail]))));
  assert.equal(refusedList(await list(Buffer.alloc(100))), null);
  assert.match((await list(rawHeader({ name: 'two' }).subarray(0, 100))).error, /partial header/);
});
