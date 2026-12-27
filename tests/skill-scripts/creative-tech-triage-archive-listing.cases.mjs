import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import * as collector from '../../scripts/runtime-archive-listings.mjs';
import * as applier from '../../scripts/apply-archive-listings.mjs';
import { LEAK, makeDeps, ok, readJson, sheetPath, useDir, withoutListings, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const Z = 'image.a.z-image-turbo';
const K = 'image.a.flux2-klein-4b';
const HUB = '2.4.0';

// ------------------------------------------------------------------------------------------------ archive builders (copied, not imported)

function makeTarGz(entries) {
  const blocks = [];
  const header = ({ name = '', nameBuf = null, type = '0', size = 0, linkname = '', linknameBuf = null, prefix = '' }) => {
    const h = Buffer.alloc(512);
    if (nameBuf) nameBuf.copy(h, 0, 0, Math.min(nameBuf.length, 100));
    else h.write(name.slice(0, 100), 0, 'utf8');
    h.write('0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write(type, 156);
    if (linknameBuf) linknameBuf.copy(h, 157, 0, Math.min(linknameBuf.length, 100));
    else h.write(linkname, 157);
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
      const recBufs = Object.entries(e.pax).map(([k, v]) => {
        const valBuf = Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8');
        const body = Buffer.concat([Buffer.from(` ${k}=`, 'utf8'), valBuf, Buffer.from('\n', 'utf8')]);
        let len = body.length + 2;
        while (Buffer.byteLength(String(len)) + body.length !== len) len = Buffer.byteLength(String(len)) + body.length;
        return Buffer.concat([Buffer.from(String(len), 'utf8'), body]);
      });
      const buf = Buffer.concat(recBufs);
      blocks.push(header({ name: 'PaxHeader', type: 'x', size: buf.length }), ...data(buf));
    }
    if (e.gnuLong) {
      const raw = Buffer.isBuffer(e.gnuLong) ? e.gnuLong : Buffer.from(e.gnuLong, 'utf8');
      const buf = Buffer.concat([raw, Buffer.from([0])]);
      blocks.push(header({ name: '././@LongLink', type: 'L', size: buf.length }), ...data(buf));
    }
    if (e.gnuLongLink) {
      const raw = Buffer.isBuffer(e.gnuLongLink) ? e.gnuLongLink : Buffer.from(e.gnuLongLink, 'utf8');
      const buf = Buffer.concat([raw, Buffer.from([0])]);
      blocks.push(header({ name: '././@LongLink', type: 'K', size: buf.length }), ...data(buf));
    }
    const body = Buffer.from(e.data ?? '');
    blocks.push(header({ ...e, size: e.headerSize ?? body.length }), ...data(body));
  }
  blocks.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(blocks));
}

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

const extraField = (id, data) => {
  const b = Buffer.alloc(4 + data.length);
  b.writeUInt16LE(id, 0); b.writeUInt16LE(data.length, 2); data.copy(b, 4);
  return b;
};

const zip64Values = (...values) => {
  const buf = Buffer.alloc(8 * values.length);
  values.forEach((v, i) => buf.writeBigUInt64LE(BigInt(v), i * 8));
  return extraField(1, buf);
};

const SAFE_TAR = [{ name: 'bin/', type: '5' }, { name: 'bin/sd-cli', data: 'x' }, { name: './README.md', data: 'r' }];
const SAFE_ZIP = [{ name: 'bin/' }, { name: 'bin/sd-cli.exe', data: 'x' }, { name: 'LICENSE', data: 'l', madeBy: 0 }];

function writeArchive(t, name, buf) {
  const dir = useDir(t);
  const file = path.join(dir, name);
  fs.writeFileSync(file, buf);
  return file;
}

const ACCEPT = (entry, licence = 'Apache License 2.0', on = '2026-11-30') => ({ entry, licence, on });
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPT(Z), ACCEPT(K)], ...over });
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');

function setup(t, { record = RECORD(), stack = readJson(IMAGE), archives = {}, corrupt = {}, refuseAt = null, list, platform = 'linux' } = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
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
  const fetch = (extra = []) => fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--hub-version', HUB, ...extra], deps);
  return { cwd, stack, store, unpack, calls, deps, fetch, models: path.join(cwd, 'proj/media/models/image') };
}

function withLinuxArchive(buf, asset = 'sd-test-linux-cpu.zip') {
  const stack = readJson(IMAGE);
  const b = stack.runtimes[0].builds.find(x => x.os === 'linux' && x.backend === 'cpu');
  Object.assign(b, { asset, bytes: buf.length, sha256: sha(buf) });
  delete b.listing; // the shipped pin lists the real archive, not this fixture
  return { stack, asset };
}

// ------------------------------------------------------------------------------------------------ 1. listingText, listingDigest, listingMismatch

test('listingText and listingDigest match a literal expected string and SHA-256 for a known three-member listing', () => {
  const members = [
    { name: 'bin/', type: 'dir', size: 0 },
    { name: 'bin/sd-cli', type: 'file', size: 12 },
    { name: 'lib/a.so', type: 'symbolic link', size: 0, linkname: 'a.so.0' },
  ];
  const expectedText = 'creative-tech-triage-listing/1\n'
    + '["dir","bin/",0,null]\n'
    + '["file","bin/sd-cli",12,null]\n'
    + '["symbolic link","lib/a.so",0,"a.so.0"]\n';
  const expectedSha = '3c3e371b8e0eb3f2d9ca7ff2b904114c512da0ecc6ca29face9f3bdd7684c091';
  assert.equal(lib.LISTING_SCHEMA, 'creative-tech-triage-listing/1');
  assert.equal(lib.listingText(members), expectedText);
  const digest = lib.listingDigest(members);
  assert.equal(digest.sha256, crypto.createHash('sha256').update(expectedText, 'utf8').digest('hex'));
  assert.deepEqual(digest, {
    schema: 'creative-tech-triage-listing/1',
    sha256: expectedSha,
    members: 3,
    links: 1,
  });
});

test('listingText and listingDigest depend on member order', () => {
  const a = [
    { name: 'bin/a', type: 'file', size: 1 },
    { name: 'bin/b', type: 'file', size: 2 },
  ];
  const b = [a[1], a[0]];
  assert.notEqual(lib.listingText(a), lib.listingText(b));
  const da = lib.listingDigest(a);
  const db = lib.listingDigest(b);
  assert.equal(da.members, db.members);
  assert.equal(da.links, db.links);
  assert.notEqual(da.sha256, db.sha256);
});

test('listArchive returns numeric size for every zip and tar.gz member', async t => {
  const zipBuf = makeZip([
    { name: 'bin/' },
    { name: 'bin/app', data: 'hello world' },
    { name: 'lib/a.so', unixMode: 0o120777, data: 'a.so.0' },
    { name: 'big64', data: 'x', cd: { size: 0xffffffff, comp: 0xffffffff }, extra: zip64Values(1, 1) },
  ]);
  const zipListed = await lib.listArchive(writeArchive(t, 'sizes.zip', zipBuf));
  assert.equal(zipListed.error, undefined);
  assert.deepEqual(zipListed.members.map(m => [m.name, m.type, m.size]), [
    ['bin/', 'dir', 0],
    ['bin/app', 'file', 11],
    ['lib/a.so', 'symbolic link', 6],
    ['big64', 'file', 1],
  ]);

  const tarBuf = makeTarGz([
    { name: 'bin/', type: '5' },
    { name: 'bin/app', data: 'hello' },
    { name: 'lib/a.so', type: '2', linkname: 'a.so.0' },
    { name: 'paxfile', pax: { size: '4' }, data: 'abcd' },
  ]);
  const tarListed = await lib.listArchive(writeArchive(t, 'sizes.tar.gz', tarBuf));
  assert.equal(tarListed.error, undefined);
  assert.deepEqual(tarListed.members.map(m => [m.name, m.type, m.size]), [
    ['bin/', 'dir', 0],
    ['bin/app', 'file', 5],
    ['lib/a.so', 'symbolic link', 0],
    ['paxfile', 'file', 4],
  ]);
});

test('listingMismatch returns null on match and a path-free sentence for each difference', () => {
  const members = [
    { name: 'bin/', type: 'dir', size: 0 },
    { name: 'bin/sd-cli', type: 'file', size: 5 },
    { name: 'lib/a.so', type: 'symbolic link', size: 0, linkname: 'a.so.0' },
  ];
  const pin = lib.listingDigest(members);
  assert.equal(lib.listingMismatch(pin, members), null);

  const badSchema = lib.listingMismatch({ ...pin, schema: 'other/1' }, members);
  assert.match(badSchema, /schema/);

  const badMembers = lib.listingMismatch({ ...pin, members: 2 }, members);
  assert.match(badMembers, /3 members.*2/);

  const badLinks = lib.listingMismatch({ ...pin, links: 0 }, members);
  assert.match(badLinks, /1 links.*0/);

  const badDigest = lib.listingMismatch({ ...pin, sha256: 'f'.repeat(64) }, members);
  assert.match(badDigest, /digest/);

  for (const msg of [badSchema, badMembers, badLinks, badDigest]) {
    assert.doesNotMatch(msg, LEAK);
    assert.ok(!msg.includes('/') && !msg.includes('\\'));
  }
});

// ------------------------------------------------------------------------------------------------ 2. validateStack

test('validateStack accepts a valid listing on a build and companion, and refuses bad shapes and wheel listings', () => {
  const goodListing = {
    schema: lib.LISTING_SCHEMA,
    sha256: 'a'.repeat(64),
    members: 3,
    links: 1,
  };
  const base = readJson(IMAGE);
  const winCpu = base.runtimes[0].builds.find(b => b.os === 'windows' && b.backend === 'cpu');
  winCpu.listing = { ...goodListing };
  const winCuda = base.runtimes[0].builds.find(b => b.os === 'windows' && b.backend === 'cuda');
  winCuda.companion.listing = { ...goodListing, links: 0 };
  assert.deepEqual(lib.validateStack(base), []);

  const badShapes = [
    null,
    [],
    'not-an-object',
    { schema: lib.LISTING_SCHEMA, sha256: 'a'.repeat(64), members: 1 },
    { ...goodListing, extra: 1 },
    { ...goodListing, schema: 'wrong/1' },
    { ...goodListing, sha256: 'A'.repeat(64) },
    { ...goodListing, sha256: 'a'.repeat(63) },
    { ...goodListing, sha256: 'g'.repeat(64) },
    { ...goodListing, members: 0, links: 0 },
    { ...goodListing, members: -1, links: 0 },
    { ...goodListing, members: 1.5, links: 0 },
    { ...goodListing, links: -1 },
    { ...goodListing, links: 4 },
    { ...goodListing, links: 0.5 },
  ];
  for (const bad of badShapes) {
    const s = readJson(IMAGE);
    const b = s.runtimes[0].builds[0];
    b.listing = bad;
    const errs = lib.validateStack(s);
    assert.ok(errs.includes(`runtime ${s.runtimes[0].id}: ${b.asset}: listing needs schema creative-tech-triage-listing/1, a lowercase sha256, members of at least 1 and links between 0 and members`), JSON.stringify(bad));
  }

  const sComp = readJson(IMAGE);
  const bComp = sComp.runtimes[0].builds.find(b => b.companion);
  bComp.companion.listing = { ...goodListing, members: 0, links: 0 };
  assert.ok(lib.validateStack(sComp).includes(`runtime ${sComp.runtimes[0].id}: ${bComp.companion.asset}: listing needs schema creative-tech-triage-listing/1, a lowercase sha256, members of at least 1 and links between 0 and members`));

  const sWheel = readJson(IMAGE);
  const mflux = sWheel.runtimes.find(r => r.id === 'mflux');
  mflux.builds[0].listing = { ...goodListing };
  assert.ok(lib.validateStack(sWheel).includes('runtime mflux: a PyPI build has no archive listing'));
});

// ------------------------------------------------------------------------------------------------ 3. fetch-stack integration

test('fetch-stack unpacks when listing matches, refuses with exit 4 on mismatch, and unpacks as before when absent', async t => {
  const goodZip = makeZip(SAFE_ZIP);
  const listed = await lib.listArchive(writeArchive(t, 'ref.zip', goodZip));
  const pin = lib.listingDigest(listed.members);

  // Matching listing -> exit 0, unpacked
  const matched = withLinuxArchive(goodZip);
  matched.stack.runtimes[0].builds.find(b => b.asset === matched.asset).listing = pin;
  const sOk = setup(t, { stack: matched.stack, archives: { [matched.asset]: goodZip } });
  const rOk = await sOk.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(rOk.code, 0, rOk.out + rOk.err);
  assert.deepEqual(sOk.unpack.map(u => u[0]), ['unzip']);

  // Mismatched listing -> exit 4, archive removed, no unpacker run
  for (const badPin of [
    { ...pin, sha256: '0'.repeat(64) },
    { ...pin, members: pin.members + 1 },
    { ...pin, links: pin.links + 1 },
  ]) {
    const mismatched = withLinuxArchive(goodZip);
    mismatched.stack.runtimes[0].builds.find(b => b.asset === mismatched.asset).listing = badPin;
    const sBad = setup(t, { stack: mismatched.stack, archives: { [mismatched.asset]: goodZip } });
    const rBad = await sBad.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
    assert.equal(rBad.code, 4, rBad.out + rBad.err);
    assert.match(rBad.err, /listing (digest|members|links)|pinned listing/);
    assert.match(rBad.err, /archive was removed and nothing was unpacked/);
    assert.deepEqual(sBad.unpack, []);
    const rt = path.join(sBad.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/sd-test-linux-cpu');
    assert.deepEqual(fs.readdirSync(rt), []);
    assert.doesNotMatch(rBad.err, LEAK);
  }

  // Absent listing -> unpacks as before
  const absent = withLinuxArchive(goodZip);
  const sAbs = setup(t, { stack: absent.stack, archives: { [absent.asset]: goodZip } });
  const rAbs = await sAbs.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(rAbs.code, 0, rAbs.out + rAbs.err);
  assert.deepEqual(sAbs.unpack.map(u => u[0]), ['unzip']);
});

// ------------------------------------------------------------------------------------------------ 4. collector script

function makeTestStacks(dir, buildsByRuntime) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [stackName, runtimes] of Object.entries(buildsByRuntime)) {
    const stack = {
      schema: lib.STACK_SCHEMA,
      modality: 'image',
      readOn: '2026-12-01',
      hubVersion: '2.4.0',
      runtimes: runtimes.map(rt => ({
        id: rt.id,
        name: rt.name,
        pin: `${rt.id}-pin`,
        tag: rt.tag,
        commit: 'a'.repeat(40),
        card: 'references/runtimes/test.md',
        licence: 'MIT',
        setupMinutes: 1,
        builds: rt.builds,
      })),
      entries: [],
    };
    writeJson(dir, `${stackName}.json`, stack);
  }
  return dir;
}

function fakeArchiveDeps(archiveMap, { downloadHook, hashOverride } = {}) {
  const downloaded = [];
  return {
    downloaded,
    deps: {
      download: async (url, dest) => {
        downloaded.push(url);
        if (downloadHook) await downloadHook(url, dest);
        const asset = decodeURIComponent(url.split('/').pop());
        if (!(asset in archiveMap)) throw new Error(`missing fake archive ${asset}`);
        fs.writeFileSync(dest, archiveMap[asset]);
      },
      hashFile: async file => {
        if (hashOverride) return hashOverride(file);
        return lib.sha256File(file);
      },
      listArchive: file => lib.listArchive(file),
    },
  };
}

test('collector lists two archives (one safe zip, one unsafe tar.gz), reports backslashes and refusals, deletes archives and unpacks nothing', async t => {
  const root = useDir(t);
  const safeZip = makeZip(SAFE_ZIP);
  const unsafeTar = makeTarGz([
    ...SAFE_TAR,
    { name: 'bad\\name.txt', data: 'b' },
    { name: 'bin/esc', type: '2', linkname: '../../../outside' },
  ]);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-one',
      name: 'owner/one',
      tag: 'v1',
      builds: [
        { os: 'windows', arch: 'x64', backend: 'cpu', asset: 'safe.zip', bytes: safeZip.length, sha256: sha(safeZip) },
        { os: 'linux', arch: 'x64', backend: 'cpu', asset: 'unsafe.tar.gz', bytes: unsafeTar.length, sha256: sha(unsafeTar) },
      ],
    }],
  });
  const workDir = path.join(root, 'work');
  const { deps } = fakeArchiveDeps({ 'safe.zip': safeZip, 'unsafe.tar.gz': unsafeTar });
  const res = await collector.runCli(['--work', workDir], { ...deps, stacksDir });
  assert.equal(res.code, 1, res.err);
  assert.equal(res.err, '');

  const [jsonText, summary] = res.out.split('\n\n');
  const report = JSON.parse(jsonText);
  assert.equal(report.schema, 'creative-tech-triage-listing-report/1');
  assert.equal(report.archives.length, 2);

  const rSafe = report.archives.find(a => a.asset === 'safe.zip');
  assert.equal(rSafe.status, 'listed');
  assert.equal(rSafe.backslashNames, 0);
  assert.deepEqual(rSafe.refusals, []);
  assert.equal(rSafe.listing.members, 3);

  const rBad = report.archives.find(a => a.asset === 'unsafe.tar.gz');
  assert.equal(rBad.status, 'listed');
  assert.equal(rBad.backslashNames, 1);
  assert.ok(rBad.refusals.some(r => /backslash/.test(r)));
  assert.ok(rBad.refusals.some(r => /climbs ab|outside/.test(r)));
  assert.ok(rBad.refusals.every(r => r.length <= 40));

  assert.match(summary, /2 listed, 0 mismatched, 0 unlistable, 1 refused, 0 in error/);
  assert.match(summary, /Backslash in a member name: unsafe\.tar\.gz \(1\)/);
  assert.match(summary, /Largest build: .*, \d+ entries \(scan limit 10,000\)/);
  assert.match(summary, /Refusal \(unsafe\.tar\.gz\):/);

  // Only marker and state.json in workDir; archives deleted
  assert.deepEqual(fs.readdirSync(workDir).sort(), ['.agents-universe-archive-listings', 'state.json']);
});

test('collector exits 0 when all archives are safe, sums build+companion folderEntries, and notes >= 9000 entries', async t => {
  const root = useDir(t);
  const main = makeZip([{ name: 'bin/' }, { name: 'bin/tool', data: 'a' }]);
  const compEntries = Array.from({ length: 8998 }, (_, i) => ({ name: `d${i}`, data: '' }));
  const comp = makeZip(compEntries);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-big',
      name: 'owner/big',
      tag: 'v1',
      builds: [{
        os: 'windows', arch: 'x64', backend: 'cuda',
        asset: 'main.zip', bytes: main.length, sha256: sha(main),
        companion: { asset: 'comp.zip', bytes: comp.length, sha256: sha(comp) },
      }],
    }],
  });
  const workDir = path.join(root, 'work');
  const { deps } = fakeArchiveDeps({ 'main.zip': main, 'comp.zip': comp });
  const res = await collector.runCli(['--work', workDir], { ...deps, stacksDir });
  assert.equal(res.code, 0, res.err);
  const [jsonText, summary] = res.out.split('\n\n');
  const report = JSON.parse(jsonText);
  // main has prefixes: 'bin', 'bin/tool' (2); comp has 8998 -> total distinct = 9000; + 2 + 1 (companion) = 9003
  assert.equal(report.builds.length, 1);
  assert.equal(report.builds[0].folderEntries, 9003);
  assert.match(summary, /Backslash in a member name: none/);
  assert.match(summary, /Largest build: main\.zip, 9003 entries \(scan limit 10,000\)/);
  assert.match(summary, /Near scan limit: main\.zip, 9003 entries/);
});

test('collector reports size/sha256 mismatch, unlistable archives, download errors, --keep-going, and conflicting pins', async t => {
  const root = useDir(t);
  const safeZip = makeZip(SAFE_ZIP);
  const badZip = Buffer.from('not a zip');
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-mix',
      name: 'owner/mix',
      tag: 'v1',
      builds: [
        { os: 'windows', arch: 'x64', backend: 'cpu', asset: 'wrong-size.zip', bytes: safeZip.length + 10, sha256: sha(safeZip) },
        { os: 'linux', arch: 'x64', backend: 'cpu', asset: 'broken.zip', bytes: badZip.length, sha256: sha(badZip) },
        { os: 'macos', arch: 'arm64', backend: 'metal', asset: 'safe.zip', bytes: safeZip.length, sha256: sha(safeZip) },
      ],
    }],
  });
  const workDir = path.join(root, 'work');
  const { deps } = fakeArchiveDeps({ 'wrong-size.zip': safeZip, 'broken.zip': badZip, 'safe.zip': safeZip });
  const res = await collector.runCli(['--work', workDir], { ...deps, stacksDir });
  assert.equal(res.code, 1);
  const report = JSON.parse(res.out.split('\n\n')[0]);
  assert.equal(report.archives[0].status, 'mismatch');
  assert.deepEqual(report.archives[0].got, { bytes: safeZip.length, sha256: sha(safeZip) });
  assert.equal(report.archives[1].status, 'unlistable');
  assert.equal(report.archives[2].status, 'listed');
  assert.deepEqual(fs.readdirSync(workDir).sort(), ['.agents-universe-archive-listings', 'state.json']);

  // Download error stops unless --keep-going
  const workErr = path.join(root, 'work-err');
  const errDeps = fakeArchiveDeps({ 'safe.zip': safeZip }, {
    downloadHook: async url => {
      if (!url.endsWith('safe.zip')) throw new Error(`network down at ${workErr} on ${os.hostname()} for ${os.userInfo().username}`);
    },
  });
  const stopRes = await collector.runCli(['--work', workErr], { ...errDeps.deps, stacksDir });
  assert.equal(stopRes.code, 1);
  const stopReport = JSON.parse(stopRes.out.split('\n\n')[0]);
  assert.equal(stopReport.archives.length, 1);
  assert.equal(stopReport.archives[0].status, 'error');
  assert.ok(!stopRes.out.includes(workErr));
  assert.ok(!stopRes.out.includes(os.hostname()));
  assert.ok(!stopRes.out.includes(os.userInfo().username));

  const workKeep = path.join(root, 'work-keep');
  const keepRes = await collector.runCli(['--work', workKeep, '--keep-going'], { ...errDeps.deps, stacksDir });
  assert.equal(keepRes.code, 1);
  const keepReport = JSON.parse(keepRes.out.split('\n\n')[0]);
  assert.equal(keepReport.archives.length, 3);
  assert.equal(keepReport.archives[2].status, 'listed');

  // Conflicting pin across stacks -> exit 2
  const conflictDir = makeTestStacks(path.join(root, 'conflict'), {
    a: [{ id: 'rt', name: 'owner/dup', tag: 'v1', builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'a.zip', bytes: 10, sha256: 'a'.repeat(64) }] }],
    b: [{ id: 'rt', name: 'owner/dup', tag: 'v1', builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'a.zip', bytes: 11, sha256: 'a'.repeat(64) }] }],
  });
  const conflictRes = await collector.runCli(['--work', path.join(root, 'w-c')], { ...deps, stacksDir: conflictDir });
  assert.equal(conflictRes.code, 2);
  assert.match(conflictRes.err, /conflict|differs/i);
});

test('collector resumes from state.json, deletes leftover .part files, supports --only, and never leaks paths or host/user info', async t => {
  const root = useDir(t);
  const zip1 = makeZip(SAFE_ZIP);
  const zip2 = makeZip([{ name: 'other/', }, { name: 'other/bin', data: 'ok' }]);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [
      { id: 'rt-a', name: 'owner/a', tag: 'v1', builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'a.zip', bytes: zip1.length, sha256: sha(zip1) }] },
      { id: 'rt-b', name: 'owner/b', tag: 'v1', builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'b.zip', bytes: zip2.length, sha256: sha(zip2) }] },
    ],
  });
  const workDir = path.join(root, 'work');

  // First run: only rt-a
  const f1 = fakeArchiveDeps({ 'a.zip': zip1, 'b.zip': zip2 });
  const r1 = await collector.runCli(['--only', 'rt-a', '--work', workDir], { ...f1.deps, stacksDir });
  assert.equal(r1.code, 0, r1.err);
  assert.equal(f1.downloaded.length, 1);

  // Unknown --only exits 2 listing known ids
  const rUnknown = await collector.runCli(['--only', 'nope', '--work', workDir], { ...f1.deps, stacksDir });
  assert.equal(rUnknown.code, 2);
  assert.match(rUnknown.err, /rt-a/);
  assert.match(rUnknown.err, /rt-b/);

  // Simulate leftover temp state and dl-hex folders, plus an unrelated file that must stay
  fs.writeFileSync(path.join(workDir, '.state.json.deadbeef.tmp'), 'partial');
  fs.mkdirSync(path.join(workDir, 'dl-deadbeef'), { recursive: true });
  fs.writeFileSync(path.join(workDir, 'dl-deadbeef', 'b.zip.part'), 'partial');
  fs.writeFileSync(path.join(workDir, 'keep.txt'), 'keep');

  // Second run (all): a.zip is NOT re-downloaded, leftover dl-hex and .state.json.*.tmp are deleted, keep.txt stays
  const f2 = fakeArchiveDeps({ 'a.zip': zip1, 'b.zip': zip2 });
  const r2 = await collector.runCli(['--work', workDir], { ...f2.deps, stacksDir });
  assert.equal(r2.code, 0, r2.err);
  assert.deepEqual(f2.downloaded, ['https://github.com/owner/b/releases/download/v1/b.zip']);
  assert.equal(fs.existsSync(path.join(workDir, '.state.json.deadbeef.tmp')), false);
  assert.equal(fs.existsSync(path.join(workDir, 'dl-deadbeef')), false);
  assert.equal(fs.existsSync(path.join(workDir, 'keep.txt')), true);

  const rep = JSON.parse(r2.out.split('\n\n')[0]);
  assert.equal(rep.archives.length, 2);
  assert.equal(rep.builds.length, 2);

  // Third run (all done): zero downloads
  const f3 = fakeArchiveDeps({ 'a.zip': zip1, 'b.zip': zip2 });
  const r3 = await collector.runCli(['--work', workDir], { ...f3.deps, stacksDir });
  assert.equal(r3.code, 0, r3.err);
  assert.equal(f3.downloaded.length, 0);

  for (const text of [r1.out + r1.err, r2.out + r2.err, r3.out + r3.err, rUnknown.out + rUnknown.err]) {
    assert.ok(!text.includes(workDir));
    assert.ok(!text.includes(os.hostname()));
    assert.ok(!text.includes(os.userInfo().username));
  }
});

test('every pinned runtime archive in the shipped stacks carries a valid listing pin, and each stack still validates', () => {
  const dir = path.dirname(IMAGE);
  let pinned = 0;
  for (const file of ['sound.json', 'image.json', 'video.json', '3d.json']) {
    const stack = readJson(path.join(dir, file));
    assert.deepEqual(lib.validateStack(stack), [], file);
    for (const runtime of stack.runtimes ?? []) {
      for (const build of (runtime.builds ?? []).filter(b => b.kind !== 'pypi-wheel')) {
        for (const item of [build, ...(build.companion ? [build.companion] : [])]) {
          assert.equal(item.listing?.schema, lib.LISTING_SCHEMA, `${file} ${item.asset}`);
          assert.match(item.listing.sha256, /^[0-9a-f]{64}$/);
          assert.ok(Number.isInteger(item.listing.members) && item.listing.members >= 1, `${file} ${item.asset}`);
          assert.ok(Number.isInteger(item.listing.links) && item.listing.links <= item.listing.members, `${file} ${item.asset}`);
          pinned += 1;
        }
      }
    }
  }
  assert.equal(pinned, 34, 'the 25 archives, with nine stable-diffusion.cpp archives (eight builds and one companion) in both the image and video stacks');
});

// ------------------------------------------------------------------------------------------------ 5. apply-archive-listings

test('apply sets listing on matching builds only, skips refused or mismatched ones, preserves key order, and passes validateStack', async t => {
  const root = useDir(t);
  const stack = withoutListings(readJson(IMAGE)); // the shipped stack now carries real pins; this case starts from none
  const sd = stack.runtimes.find(r => r.id === 'stable-diffusion-cpp');
  const winCpu = sd.builds.find(b => b.os === 'windows' && b.backend === 'cpu');
  const winCuda = sd.builds.find(b => b.os === 'windows' && b.backend === 'cuda');
  const linCpu = sd.builds.find(b => b.os === 'linux' && b.backend === 'cpu');
  const linVul = sd.builds.find(b => b.os === 'linux' && b.backend === 'vulkan');

  const listing1 = { schema: lib.LISTING_SCHEMA, sha256: '1'.repeat(64), members: 4, links: 0 };
  const listing2 = { schema: lib.LISTING_SCHEMA, sha256: '2'.repeat(64), members: 8, links: 0 };
  const listingRefused = { schema: lib.LISTING_SCHEMA, sha256: '3'.repeat(64), members: 5, links: 1 };

  const report = {
    schema: 'creative-tech-triage-listing-report/1',
    node: process.version,
    platform: process.platform,
    archives: [
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: winCpu.asset, bytes: winCpu.bytes, sha256: winCpu.sha256, status: 'listed', listing: listing1, backslashNames: 0, refusals: [] },
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: winCuda.companion.asset, bytes: winCuda.companion.bytes, sha256: winCuda.companion.sha256, status: 'listed', listing: listing2, backslashNames: 0, refusals: [] },
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: linCpu.asset, bytes: linCpu.bytes, sha256: linCpu.sha256, status: 'listed', listing: listingRefused, backslashNames: 1, refusals: ['contains a backslash'] },
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: linVul.asset, bytes: linVul.bytes, sha256: 'f'.repeat(64), status: 'listed', listing: listing1, backslashNames: 0, refusals: [] },
    ],
    builds: [],
  };
  const reportText = `${JSON.stringify(report, null, 2)}\n\nArchives: 4 listed\n`;
  const beforeSnapshot = JSON.stringify(stack);
  const applied = applier.apply(reportText, [stack]);
  assert.equal(JSON.stringify(stack), beforeSnapshot, 'input stack is not mutated');
  assert.equal(applied.set.length, 2);
  assert.equal(applied.skipped.length, 2);

  const updated = applied.stacks[0];
  assert.deepEqual(lib.validateStack(updated), []);
  const upSd = updated.runtimes.find(r => r.id === 'stable-diffusion-cpp');
  const upWinCpu = upSd.builds.find(b => b.os === 'windows' && b.backend === 'cpu');
  const upWinCuda = upSd.builds.find(b => b.os === 'windows' && b.backend === 'cuda');
  const upLinCpu = upSd.builds.find(b => b.os === 'linux' && b.backend === 'cpu');
  const upLinVul = upSd.builds.find(b => b.os === 'linux' && b.backend === 'vulkan');

  assert.deepEqual(upWinCpu.listing, listing1);
  assert.equal(Object.keys(upWinCpu).at(-1), 'listing');
  assert.deepEqual(upWinCuda.companion.listing, listing2);
  assert.equal(Object.keys(upWinCuda.companion).at(-1), 'listing');
  assert.equal(upLinCpu.listing, undefined);
  assert.equal(upLinVul.listing, undefined);

  // CLI --check writes nothing and exits 1 when skipped items exist, 0 when none skipped
  const stacksDir = path.join(root, 'stacks');
  const stackFile = writeJson(stacksDir, 'image.json', stack);
  const originalText = fs.readFileSync(stackFile, 'utf8');
  const reportFile = path.join(root, 'report.txt');
  fs.writeFileSync(reportFile, reportText);

  const { deps } = makeDeps(root, { stacksDir });
  const checkRes = await applier.runCli(['--report', reportFile, '--check'], deps);
  assert.equal(checkRes.code, 1);
  assert.equal(fs.readFileSync(stackFile, 'utf8'), originalText);
  assert.match(checkRes.out, /skipped/i);

  // CLI apply writes updated file
  const writeRes = await applier.runCli(['--report', reportFile], deps);
  assert.equal(writeRes.code, 1);
  const written = fs.readFileSync(stackFile, 'utf8');
  assert.notEqual(written, originalText);
  assert.equal(written, `${JSON.stringify(JSON.parse(written), null, 2)}\n`);
  assert.deepEqual(lib.validateStack(JSON.parse(written)), []);

  // Clean report with no skipped items -> exit 0
  const cleanReport = { ...report, archives: report.archives.slice(0, 2) };
  fs.writeFileSync(reportFile, `${JSON.stringify(cleanReport, null, 2)}\n\nSummary\n`);
  const cleanRes = await applier.runCli(['--report', reportFile, '--check'], deps);
  assert.equal(cleanRes.code, 0, cleanRes.out + cleanRes.err);

  // Wrong report schema -> exit 2
  fs.writeFileSync(reportFile, JSON.stringify({ schema: 'wrong/1', archives: [] }));
  const badRes = await applier.runCli(['--report', reportFile], deps);
  assert.equal(badRes.code, 2);
});

test('apply rewrites only the stack files that gain a listing, in their own line endings', async t => {
  const root = useDir(t);
  const stacksDir = path.join(root, 'stacks');
  fs.mkdirSync(stacksDir);
  const image = readJson(IMAGE);
  const text = s => `${JSON.stringify(s, null, 2)}\n`;
  fs.writeFileSync(path.join(stacksDir, 'image.json'), text(image).replace(/\n/g, '\r\n'));
  const other = readJson(IMAGE);
  other.modality = 'image';
  other.runtimes = other.runtimes.filter(r => r.id === 'mflux');
  other.entries = [];
  fs.writeFileSync(path.join(stacksDir, 'other.json'), text(other).replace(/\n/g, '\r\n'));
  const before = fs.readFileSync(path.join(stacksDir, 'other.json'), 'utf8');
  const r = image.runtimes[0];
  const b = r.builds[0];
  const listing = { schema: lib.LISTING_SCHEMA, sha256: 'c'.repeat(64), members: 4, links: 0 };
  const report = { schema: 'creative-tech-triage-listing-report/1', archives: [{ runtime: r.id, name: r.name, tag: r.tag, asset: b.asset, bytes: b.bytes, sha256: b.sha256, status: 'listed', listing, backslashNames: 0, refusals: [] }], builds: [] };
  const reportFile = path.join(root, 'report.txt');
  fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n\nArchives: 1 listed\n`);
  const res = await applier.runCli(['--report', reportFile], { stacksDir });
  assert.equal(res.code, 0, res.out + res.err);
  assert.match(res.out, /1 listing\(s\) set across 1 stack file\(s\), 0 skipped/);
  const after = fs.readFileSync(path.join(stacksDir, 'image.json'), 'utf8');
  assert.ok(after.includes('\r\n') && !/[^\r]\n/.test(after), 'CRLF kept on every line');
  assert.deepEqual(JSON.parse(after).runtimes[0].builds[0].listing, listing);
  assert.equal(fs.readFileSync(path.join(stacksDir, 'other.json'), 'utf8'), before, 'a stack with no new listing is not rewritten');
});

test('collector refuses a stack whose asset is not a plain file name, before any download', async t => {
  const root = useDir(t);
  const zip = makeZip(SAFE_ZIP);
  for (const asset of ['../../outside.zip', 'sub/inner.zip', 'C:evil.zip']) {
    const stacksDir = makeTestStacks(path.join(root, `stacks-${sha(Buffer.from(asset)).slice(0, 6)}`), {
      image: [{ id: 'rt-bad', name: 'owner/bad', tag: 'v1', builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset, bytes: zip.length, sha256: sha(zip) }] }],
    });
    const f = fakeArchiveDeps({ [path.basename(asset)]: zip });
    const workDir = path.join(root, 'work');
    const res = await collector.runCli(['--work', workDir], { ...f.deps, stacksDir });
    assert.equal(res.code, 2, `${asset}: ${res.out}${res.err}`);
    assert.match(res.err, /not valid, so nothing was downloaded/);
    assert.equal(f.downloaded.length, 0, asset);
    assert.ok(!res.err.includes(root));
  }
  assert.equal(fs.existsSync(path.join(root, 'outside.zip.part')), false);
});

test('collector tries a mismatched archive again on the next run, and keeps a listed one', async t => {
  const root = useDir(t);
  const good = makeZip(SAFE_ZIP);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{ id: 'rt-m', name: 'owner/m', tag: 'v1', builds: [
      { os: 'linux', arch: 'x64', backend: 'cpu', asset: 'flaky.zip', bytes: good.length, sha256: sha(good) },
      { os: 'windows', arch: 'x64', backend: 'cpu', asset: 'fine.zip', bytes: good.length, sha256: sha(good) },
    ] }],
  });
  const workDir = path.join(root, 'work');
  const first = fakeArchiveDeps({ 'flaky.zip': Buffer.from('truncated'), 'fine.zip': good });
  const r1 = await collector.runCli(['--work', workDir], { ...first.deps, stacksDir });
  assert.equal(r1.code, 1);
  assert.equal(JSON.parse(r1.out.split('\n\n')[0]).archives[0].status, 'mismatch');
  const second = fakeArchiveDeps({ 'flaky.zip': good, 'fine.zip': good });
  const r2 = await collector.runCli(['--work', workDir], { ...second.deps, stacksDir });
  assert.equal(r2.code, 0, r2.out + r2.err);
  assert.deepEqual(second.downloaded, ['https://github.com/owner/m/releases/download/v1/flaky.zip']);
  assert.deepEqual(JSON.parse(r2.out.split('\n\n')[0]).archives.map(a => a.status), ['listed', 'listed']);
});

// ------------------------------------------------------------------------------------------------ 6. review fixes & gap tests

test('listArchive honors tar pax size differing from header size (header says 0)', async t => {
  const tarBuf = makeTarGz([
    { name: 'paxfile', pax: { size: '4' }, headerSize: 0, data: 'abcd' },
    { name: 'after', data: 'z' },
  ]);
  const listed = await lib.listArchive(writeArchive(t, 'pax-size.tar.gz', tarBuf));
  assert.equal(listed.error, undefined);
  assert.deepEqual(listed.members.map(m => [m.name, m.type, m.size]), [
    ['paxfile', 'file', 4],
    ['after', 'file', 1],
  ]);
});

test('lister refuses non-UTF-8 tar names/link targets and zip link targets as refusal members and continues listing', async t => {
  const badBytes = Buffer.from([0x62, 0x61, 0x64, 0xff]);
  const tarHeaderName = makeTarGz([
    { nameBuf: badBytes, data: 'x' },
    { name: 'after.txt', data: 'ok' },
  ]);
  const resHdr = await lib.listArchive(writeArchive(t, 'bad-hdr.tar.gz', tarHeaderName));
  assert.equal(resHdr.error, undefined);
  assert.equal(resHdr.members.length, 2);
  assert.equal(resHdr.members[0].type, 'member whose name is not valid text');
  assert.deepEqual(resHdr.members[1], { name: 'after.txt', type: 'file', size: 2 });
  assert.match(lib.archiveProblem(resHdr.members), /member whose name is not valid text/);

  const tarPaxName = makeTarGz([
    { name: 'ok', pax: { path: badBytes }, data: 'x' },
    { name: 'after.txt', data: 'ok' },
  ]);
  const resPaxName = await lib.listArchive(writeArchive(t, 'bad-pax-name.tar.gz', tarPaxName));
  assert.equal(resPaxName.error, undefined);
  assert.equal(resPaxName.members.length, 2);
  assert.equal(resPaxName.members[0].type, 'member whose name is not valid text');
  assert.deepEqual(resPaxName.members[1], { name: 'after.txt', type: 'file', size: 2 });

  const tarGnuName = makeTarGz([
    { name: 'ok', gnuLong: badBytes, data: 'x' },
    { name: 'after.txt', data: 'ok' },
  ]);
  const resGnuName = await lib.listArchive(writeArchive(t, 'bad-gnu-name.tar.gz', tarGnuName));
  assert.equal(resGnuName.error, undefined);
  assert.equal(resGnuName.members.length, 2);
  assert.equal(resGnuName.members[0].type, 'member whose name is not valid text');
  assert.deepEqual(resGnuName.members[1], { name: 'after.txt', type: 'file', size: 2 });

  const tarHeaderLink = makeTarGz([
    { name: 'lib/a.so', type: '2', linknameBuf: badBytes },
    { name: 'after.txt', data: 'ok' },
  ]);
  const resHdrLink = await lib.listArchive(writeArchive(t, 'bad-hdr-link.tar.gz', tarHeaderLink));
  assert.equal(resHdrLink.error, undefined);
  assert.equal(resHdrLink.members.length, 2);
  assert.equal(resHdrLink.members[0].type, 'link whose target is not valid text');
  assert.deepEqual(resHdrLink.members[1], { name: 'after.txt', type: 'file', size: 2 });
  assert.match(lib.archiveProblem(resHdrLink.members), /link whose target is not valid text/);

  const tarPaxLink = makeTarGz([
    { name: 'lib/a.so', type: '2', linkname: 'ok', pax: { linkpath: badBytes } },
    { name: 'after.txt', data: 'ok' },
  ]);
  const resPaxLink = await lib.listArchive(writeArchive(t, 'bad-pax-link.tar.gz', tarPaxLink));
  assert.equal(resPaxLink.error, undefined);
  assert.equal(resPaxLink.members.length, 2);
  assert.equal(resPaxLink.members[0].type, 'link whose target is not valid text');
  assert.deepEqual(resPaxLink.members[1], { name: 'after.txt', type: 'file', size: 2 });

  const tarGnuLink = makeTarGz([
    { name: 'lib/a.so', type: '2', linkname: 'ok', gnuLongLink: badBytes },
    { name: 'after.txt', data: 'ok' },
  ]);
  const resGnuLink = await lib.listArchive(writeArchive(t, 'bad-gnu-link.tar.gz', tarGnuLink));
  assert.equal(resGnuLink.error, undefined);
  assert.equal(resGnuLink.members.length, 2);
  assert.equal(resGnuLink.members[0].type, 'link whose target is not valid text');
  assert.deepEqual(resGnuLink.members[1], { name: 'after.txt', type: 'file', size: 2 });

  const zipBadLink = makeZip([
    { name: 'lib/a.so', unixMode: 0o120777, data: Buffer.from([0x61, 0xff, 0x62]) },
  ]);
  const resZipLink = await lib.listArchive(writeArchive(t, 'bad-link.zip', zipBadLink));
  assert.equal(resZipLink.error, undefined);
  assert.equal(resZipLink.members.length, 1);
  assert.equal(resZipLink.members[0].type, 'link whose target is not valid text');
  assert.match(lib.archiveProblem(resZipLink.members), /link whose target is not valid text/);
});

test('makeDownloader enforces maxBytes and leaves no partial file on overflow', async t => {
  const dir = useDir(t);
  const chunks = [Buffer.alloc(80, 0x61), Buffer.alloc(80, 0x62), Buffer.alloc(40, 0x63)];
  const fakeFetch = async () => new Response(new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(c);
      controller.close();
    },
  }), { status: 200 });
  const dl = lib.makeDownloader(fakeFetch);

  const overDest = path.join(dir, 'over.bin');
  await assert.rejects(
    () => dl('https://github.com/owner/repo/releases/download/v1/a.zip', overDest, { maxBytes: 100 }),
    /download refused \(more bytes than the pin\)/,
  );
  assert.equal(fs.existsSync(overDest), false);

  const exactDest = path.join(dir, 'exact.bin');
  await dl('https://github.com/owner/repo/releases/download/v1/a.zip', exactDest, { maxBytes: 200 });
  assert.equal(fs.readFileSync(exactDest).length, 200);

  const unboundedDest = path.join(dir, 'unbounded.bin');
  await dl('https://github.com/owner/repo/releases/download/v1/a.zip', unboundedDest);
  assert.equal(fs.readFileSync(unboundedDest).length, 200);
});

test('fetch-stack refuses with exit 4 when companion pinned listing differs while main matches', async t => {
  const mainZip = makeZip(SAFE_ZIP);
  const compZip = makeZip([{ name: 'lib/' }, { name: 'lib/extra.so', data: 'y' }]);
  const mainPin = lib.listingDigest((await lib.listArchive(writeArchive(t, 'main-ref.zip', mainZip))).members);
  const compPin = lib.listingDigest((await lib.listArchive(writeArchive(t, 'comp-ref.zip', compZip))).members);

  const bad = withLinuxArchive(mainZip, 'main.zip');
  const bBad = bad.stack.runtimes[0].builds.find(b => b.asset === 'main.zip');
  bBad.listing = mainPin;
  bBad.companion = {
    asset: 'comp.zip',
    bytes: compZip.length,
    sha256: sha(compZip),
    listing: { ...compPin, sha256: '0'.repeat(64) },
  };
  const sBad = setup(t, { stack: bad.stack, archives: { 'main.zip': mainZip, 'comp.zip': compZip } });
  const rBad = await sBad.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(rBad.code, 4, rBad.out + rBad.err);
  assert.match(rBad.err, /comp\.zip holds an unsafe member/);
  assert.match(rBad.err, /listing digest differs/);
  assert.match(rBad.err, /archive was removed and nothing was unpacked/);
  assert.equal(sBad.unpack.length, 1);
  assert.ok(sBad.unpack.every(u => !u.some(arg => arg.includes('comp.zip'))));
  const rt = path.join(sBad.cwd, 'proj/media/runtimes/stable-diffusion-cpp/master-1117-0d71f96/main');
  assert.equal(fs.existsSync(path.join(rt, 'comp.zip')), false);
  assert.equal(fs.existsSync(path.join(rt, 'lib', 'extra.so')), false);
  assert.doesNotMatch(rBad.err, LEAK);

  const good = withLinuxArchive(mainZip, 'main.zip');
  const bGood = good.stack.runtimes[0].builds.find(b => b.asset === 'main.zip');
  bGood.listing = mainPin;
  bGood.companion = {
    asset: 'comp.zip',
    bytes: compZip.length,
    sha256: sha(compZip),
    listing: compPin,
  };
  const sGood = setup(t, { stack: good.stack, archives: { 'main.zip': mainZip, 'comp.zip': compZip } });
  const rGood = await sGood.fetch(['--entry', K, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(rGood.code, 0, rGood.out + rGood.err);
  assert.equal(sGood.unpack.length, 2);
});

test('collector reports size-match hash-mismatch, unpacks nothing, passes maxBytes, and encodes URL parts', async t => {
  const root = useDir(t);
  const safeZip = makeZip(SAFE_ZIP);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-enc',
      name: 'owner/enc',
      tag: 'v1+rc1',
      builds: [
        { os: 'linux', arch: 'x64', backend: 'cpu', asset: 'app+cuda.zip', bytes: safeZip.length, sha256: safeZip.length > 0 ? '0'.repeat(64) : sha(safeZip) },
        { os: 'windows', arch: 'x64', backend: 'cpu', asset: 'good+bin.zip', bytes: safeZip.length, sha256: sha(safeZip) },
      ],
    }],
  });
  const workDir = path.join(root, 'work');
  const dlCalls = [];
  const dirSnapshots = [];
  const runDeps = {
    download: async (url, dest, opts) => {
      dlCalls.push({ url, opts });
      fs.writeFileSync(dest, safeZip);
    },
    hashFile: file => lib.sha256File(file),
    listArchive: file => {
      dirSnapshots.push({ asset: path.basename(file), entries: fs.readdirSync(path.dirname(file)) });
      return lib.listArchive(file);
    },
    stacksDir,
  };
  assert.equal('run' in runDeps, false);
  const res = await collector.runCli(['--work', workDir], runDeps);
  assert.equal(res.code, 1);
  assert.deepEqual(dlCalls, [
    { url: 'https://github.com/owner/enc/releases/download/v1%2Brc1/app%2Bcuda.zip', opts: { maxBytes: safeZip.length } },
    { url: 'https://github.com/owner/enc/releases/download/v1%2Brc1/good%2Bbin.zip', opts: { maxBytes: safeZip.length } },
  ]);
  assert.deepEqual(dirSnapshots, [{ asset: 'good+bin.zip', entries: ['good+bin.zip'] }]);
  const report = JSON.parse(res.out.split('\n\n')[0]);
  assert.equal(report.archives[0].status, 'mismatch');
  assert.deepEqual(report.archives[0].got, { bytes: safeZip.length, sha256: sha(safeZip) });
  assert.equal(report.archives[1].status, 'listed');
});

test('collector treats cleanup failure as an error and stops unless --keep-going', async t => {
  const root = useDir(t);
  const safeZip = makeZip(SAFE_ZIP);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-rm',
      name: 'owner/rm',
      tag: 'v1',
      builds: [
        { os: 'linux', arch: 'x64', backend: 'cpu', asset: 'one.zip', bytes: safeZip.length, sha256: sha(safeZip) },
        { os: 'windows', arch: 'x64', backend: 'cpu', asset: 'two.zip', bytes: safeZip.length, sha256: sha(safeZip) },
      ],
    }],
  });
  const { deps } = fakeArchiveDeps({ 'one.zip': safeZip, 'two.zip': safeZip });
  const failingRm = { ...deps, stacksDir, rmDir: () => { throw new Error('EBUSY'); } };

  const resStop = await collector.runCli(['--work', path.join(root, 'w1')], failingRm);
  assert.equal(resStop.code, 1);
  const repStop = JSON.parse(resStop.out.split('\n\n')[0]);
  assert.equal(repStop.archives.length, 1);
  assert.equal(repStop.archives[0].status, 'error');
  assert.equal(repStop.archives[0].reason, 'the downloaded archive could not be deleted');

  const resKeep = await collector.runCli(['--work', path.join(root, 'w2'), '--keep-going'], failingRm);
  assert.equal(resKeep.code, 1);
  const repKeep = JSON.parse(resKeep.out.split('\n\n')[0]);
  assert.equal(repKeep.archives.length, 2);
  assert.equal(repKeep.archives[0].status, 'error');
  assert.equal(repKeep.archives[1].status, 'error');
});

test('collector marks zero-member archive as refused while keeping its listing', async t => {
  const root = useDir(t);
  const emptyZip = makeZip([]);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-empty',
      name: 'owner/empty',
      tag: 'v1',
      builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'empty.zip', bytes: emptyZip.length, sha256: sha(emptyZip) }],
    }],
  });
  const { deps } = fakeArchiveDeps({ 'empty.zip': emptyZip });
  const res = await collector.runCli(['--work', path.join(root, 'work')], { ...deps, stacksDir });
  assert.equal(res.code, 1);
  const [jsonText, summary] = res.out.split('\n\n');
  const rep = JSON.parse(jsonText);
  assert.equal(rep.archives[0].status, 'listed');
  assert.equal(rep.archives[0].listing.members, 0);
  assert.equal(rep.archives[0].listing.links, 0);
  assert.deepEqual(rep.archives[0].refusals, ['the archive has no members']);
  assert.match(summary, /1 listed, 0 mismatched, 0 unlistable, 1 refused, 0 in error/);
  assert.match(summary, /Refusal \(empty\.zip\): the archive has no members/);
});

test('collector work folder guards: marker, scoped cleanup, live/stale lock, and link refusal', async t => {
  const root = useDir(t);
  const safeZip = makeZip(SAFE_ZIP);
  const stacksDir = makeTestStacks(path.join(root, 'stacks'), {
    image: [{
      id: 'rt-w',
      name: 'owner/w',
      tag: 'v1',
      builds: [{ os: 'linux', arch: 'x64', backend: 'cpu', asset: 'a.zip', bytes: safeZip.length, sha256: sha(safeZip) }],
    }],
  });

  // Unmarked existing folder with unrelated files -> refused, files kept
  const unmarked = path.join(root, 'unmarked');
  fs.mkdirSync(path.join(unmarked, 'x'), { recursive: true });
  fs.writeFileSync(path.join(unmarked, 'backup.zip'), 'keep1');
  fs.writeFileSync(path.join(unmarked, 'x', 'old.zip.part'), 'keep2');
  const fUnmarked = fakeArchiveDeps({ 'a.zip': safeZip });
  const rUnmarked = await collector.runCli(['--work', unmarked], { ...fUnmarked.deps, stacksDir });
  assert.equal(rUnmarked.code, 2);
  assert.match(rUnmarked.err, /not made by this script/);
  assert.ok(!rUnmarked.err.includes(unmarked));
  assert.equal(fUnmarked.downloaded.length, 0);
  assert.equal(fs.readFileSync(path.join(unmarked, 'backup.zip'), 'utf8'), 'keep1');
  assert.equal(fs.readFileSync(path.join(unmarked, 'x', 'old.zip.part'), 'utf8'), 'keep2');

  // Marked folder keeps unrelated files and non-hex dirs, deletes only dl-<8hex> and .state.json.<8hex>.tmp
  const marked = path.join(root, 'marked');
  fs.mkdirSync(path.join(marked, 'dl-01234567'), { recursive: true });
  fs.writeFileSync(path.join(marked, 'dl-01234567', 'old.zip'), 'x');
  fs.mkdirSync(path.join(marked, 'dl-nothex'), { recursive: true });
  fs.writeFileSync(path.join(marked, 'dl-nothex', 'keep.txt'), 'k');
  fs.writeFileSync(path.join(marked, '.state.json.01234567.tmp'), 'tmp');
  fs.writeFileSync(path.join(marked, 'photos.zip'), 'photos');
  fs.writeFileSync(path.join(marked, '.agents-universe-archive-listings'), `${collector.STATE_SCHEMA}\n`);

  // Live lock refuses without touching lock or downloading
  fs.writeFileSync(path.join(marked, 'run.lock'), `${process.pid}\n`);
  const fLive = fakeArchiveDeps({ 'a.zip': safeZip });
  const rLive = await collector.runCli(['--work', marked], { ...fLive.deps, stacksDir });
  assert.equal(rLive.code, 2);
  assert.match(rLive.err, /another run/);
  assert.equal(fLive.downloaded.length, 0);
  assert.equal(fs.existsSync(path.join(marked, 'run.lock')), true);

  // Stale lock is taken over, cleaned up on finish, and unrelated files stay
  let stalePid = 99999999;
  for (let p = 99999999; p > 100000; p -= 137) {
    try { process.kill(p, 0); } catch (e) { if (e?.code === 'ESRCH') { stalePid = p; break; } }
  }
  fs.writeFileSync(path.join(marked, 'run.lock'), `${stalePid}\n`);
  const fStale = fakeArchiveDeps({ 'a.zip': safeZip });
  const rStale = await collector.runCli(['--work', marked], { ...fStale.deps, stacksDir });
  assert.equal(rStale.code, 0, rStale.err);
  assert.equal(fs.existsSync(path.join(marked, 'run.lock')), false);
  assert.equal(fs.existsSync(path.join(marked, 'dl-01234567')), false);
  assert.equal(fs.existsSync(path.join(marked, '.state.json.01234567.tmp')), false);
  assert.equal(fs.readFileSync(path.join(marked, 'photos.zip'), 'utf8'), 'photos');
  assert.equal(fs.readFileSync(path.join(marked, 'dl-nothex', 'keep.txt'), 'utf8'), 'k');

  // Lock is also removed on error (invalid state.json)
  fs.writeFileSync(path.join(marked, 'state.json'), '{bad json');
  const rBadState = await collector.runCli(['--work', marked], { ...fStale.deps, stacksDir });
  assert.equal(rBadState.code, 2);
  assert.equal(fs.existsSync(path.join(marked, 'run.lock')), false);

  await t.test('work folder symbolic link or junction is refused', sub => {
    const targetDir = path.join(root, 'link-target');
    const linkWork = path.join(root, 'link-work');
    fs.mkdirSync(targetDir, { recursive: true });
    try {
      fs.symlinkSync(targetDir, linkWork, process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
      if (error?.code === 'EPERM' || error?.code === 'EACCES') {
        sub.skip('this system cannot create a directory link');
        return;
      }
      throw error;
    }
    return collector.runCli(['--work', linkWork], { ...fStale.deps, stacksDir }).then(rLink => {
      assert.equal(rLink.code, 2);
      assert.match(rLink.err, /link/);
      assert.ok(!rLink.err.includes(linkWork));
      assert.ok(!rLink.err.includes(targetDir));
    });
  });
});

test('collector resume checks pin match and record shape, preserves identity fields, and cleans output', async t => {
  const root = useDir(t);
  const zip1 = makeZip(SAFE_ZIP);
  const zip2 = makeZip([{ name: 'bin/' }, { name: 'bin/two', data: '2' }]);
  const badZip = Buffer.from('not-a-zip');
  const makeStacks = (bytesA, shaA) => makeTestStacks(path.join(root, `stacks-${shaA.slice(0, 6)}`), {
    image: [{
      id: 'rt-res',
      name: 'owner/res',
      tag: 'v1',
      builds: [
        { os: 'linux', arch: 'x64', backend: 'cpu', asset: 'a.zip', bytes: bytesA, sha256: shaA },
        { os: 'windows', arch: 'x64', backend: 'cpu', asset: 'b.zip', bytes: zip2.length, sha256: sha(zip2) },
        { os: 'macos', arch: 'arm64', backend: 'metal', asset: 'u.zip', bytes: badZip.length, sha256: sha(badZip) },
      ],
    }],
  });
  const workDir = path.join(root, 'work');
  const f1 = fakeArchiveDeps({ 'a.zip': zip1, 'b.zip': zip2, 'u.zip': badZip });
  const r1 = await collector.runCli(['--work', workDir], { ...f1.deps, stacksDir: makeStacks(zip1.length, sha(zip1)) });
  assert.equal(r1.code, 1);
  assert.equal(f1.downloaded.length, 3);

  // Saved state records bytes and sha256
  const saved1 = JSON.parse(fs.readFileSync(path.join(workDir, 'state.json'), 'utf8'));
  assert.equal(saved1.results['owner/res@v1/a.zip'].bytes, zip1.length);
  assert.equal(saved1.results['owner/res@v1/a.zip'].sha256, sha(zip1));

  // Changed pin for a.zip triggers re-download; tampered b.zip record triggers re-download; u.zip with injected identity/control chars is reused safely
  const zip1b = makeZip([{ name: 'bin/' }, { name: 'bin/new', data: 'changed' }]);
  saved1.results['owner/res@v1/b.zip'] = { status: 'listed', bytes: zip2.length, sha256: sha(zip2) }; // missing listing
  saved1.results['owner/res@v1/u.zip'] = {
    status: 'unlistable',
    bytes: badZip.length,
    sha256: sha(badZip),
    asset: 'evil.zip',
    name: 'evil/repo',
    reason: 'bad\x1b[31m\n/secret/path',
  };
  fs.writeFileSync(path.join(workDir, 'state.json'), JSON.stringify(saved1, null, 2));

  const f2 = fakeArchiveDeps({ 'a.zip': zip1b, 'b.zip': zip2, 'u.zip': badZip });
  const r2 = await collector.runCli(['--work', workDir], { ...f2.deps, stacksDir: makeStacks(zip1b.length, sha(zip1b)) });
  assert.equal(r2.code, 1);
  assert.deepEqual(f2.downloaded, [
    'https://github.com/owner/res/releases/download/v1/a.zip',
    'https://github.com/owner/res/releases/download/v1/b.zip',
  ]);
  const rep2 = JSON.parse(r2.out.split('\n\n')[0]);
  const rowU = rep2.archives.find(x => x.asset === 'u.zip');
  assert.ok(rowU);
  assert.equal(rowU.name, 'owner/res');
  assert.ok(!r2.out.includes('evil'));
  assert.ok(!r2.out.includes('\x1b'));
  assert.ok(!r2.out.includes('/secret/path'));

  // Saved listed record with injected asset/refusal control chars keeps real identity and cleans refusal
  const saved2 = JSON.parse(fs.readFileSync(path.join(workDir, 'state.json'), 'utf8'));
  saved2.results['owner/res@v1/b.zip'].asset = 'evil-b.zip';
  saved2.results['owner/res@v1/b.zip'].refusals = ['bad\x1b[31m\n/secret/b'];
  fs.writeFileSync(path.join(workDir, 'state.json'), JSON.stringify(saved2, null, 2));
  const f3 = fakeArchiveDeps({ 'a.zip': zip1b, 'b.zip': zip2, 'u.zip': badZip });
  const r3 = await collector.runCli(['--work', workDir], { ...f3.deps, stacksDir: makeStacks(zip1b.length, sha(zip1b)) });
  assert.equal(r3.code, 1);
  assert.equal(f3.downloaded.length, 0);
  const rep3 = JSON.parse(r3.out.split('\n\n')[0]);
  assert.equal(rep3.archives.find(x => x.asset === 'b.zip')?.name, 'owner/res');
  assert.ok(!r3.out.includes('evil-b.zip'));
  assert.ok(!r3.out.includes('\x1b'));
  assert.ok(!r3.out.includes('/secret/b'));
});

test('apply preserves untouched compact stacks byte-identical, refuses duplicate rows, skips malformed/unmatched rows without throwing, and cleans output', async t => {
  const root = useDir(t);
  const stacksDir = path.join(root, 'stacks');
  fs.mkdirSync(stacksDir);
  const image = readJson(IMAGE);
  const compactOther = readJson(IMAGE);
  compactOther.runtimes = compactOther.runtimes.filter(r => r.id === 'mflux');
  compactOther.entries = [];
  const compactRaw = JSON.stringify(compactOther);
  fs.writeFileSync(path.join(stacksDir, 'image.json'), `${JSON.stringify(image, null, 2)}\n`);
  fs.writeFileSync(path.join(stacksDir, 'other.json'), compactRaw);

  const sd = image.runtimes[0];
  const build0 = sd.builds[0];
  const listing = { schema: lib.LISTING_SCHEMA, sha256: 'd'.repeat(64), members: 4, links: 0 };

  // 1. Duplicate rows for the same name+tag+asset -> refused exit 2, nothing written
  const dupReport = {
    schema: 'creative-tech-triage-listing-report/1',
    archives: [
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: build0.asset, bytes: build0.bytes, sha256: build0.sha256, status: 'listed', listing, backslashNames: 0, refusals: [] },
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: build0.asset, bytes: build0.bytes, sha256: build0.sha256, status: 'listed', listing, backslashNames: 0, refusals: [] },
    ],
  };
  const dupFile = path.join(root, 'dup.json');
  fs.writeFileSync(dupFile, JSON.stringify(dupReport));
  const beforeImg = fs.readFileSync(path.join(stacksDir, 'image.json'), 'utf8');
  const dupRes = await applier.runCli(['--report', dupFile], { stacksDir });
  assert.equal(dupRes.code, 2);
  assert.equal(fs.readFileSync(path.join(stacksDir, 'image.json'), 'utf8'), beforeImg);
  assert.equal(fs.readFileSync(path.join(stacksDir, 'other.json'), 'utf8'), compactRaw);

  // 2. Malformed rows (refusals: 'x', etc.), unmatched listed row, and control chars/paths in asset/reason -> never throw, skipped, exit 1, compact stack untouched
  const mixedReport = {
    schema: 'creative-tech-triage-listing-report/1',
    archives: [
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: build0.asset, bytes: build0.bytes, sha256: build0.sha256, status: 'listed', listing, backslashNames: 0, refusals: [] },
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: sd.builds[1].asset, bytes: sd.builds[1].bytes, sha256: sd.builds[1].sha256, status: 'listed', listing, backslashNames: 0, refusals: 'x' },
      null,
      { runtime: sd.id, name: sd.name, tag: sd.tag, asset: 'bad\x1b[31m\n/etc/passwd', bytes: 'nope', sha256: 42, status: 'error', reason: 'boom\x1b[31m/home/u' },
      { runtime: sd.id, name: 'owner/missing', tag: 'v9', asset: 'ghost.zip', bytes: 100, sha256: 'e'.repeat(64), status: 'listed', listing, backslashNames: 0, refusals: [] },
    ],
  };
  const mixedFile = path.join(root, 'mixed.json');
  fs.writeFileSync(mixedFile, JSON.stringify(mixedReport));
  const mixedRes = await applier.runCli(['--report', mixedFile], { stacksDir });
  assert.equal(mixedRes.code, 1, mixedRes.out + mixedRes.err);
  assert.match(mixedRes.out, /1 listing\(s\) set across 1 stack file\(s\), 4 skipped/);
  assert.match(mixedRes.out, /Skipped \(ghost\.zip\): no stack build has this archive/);
  assert.ok(!mixedRes.out.includes('\x1b'));
  assert.ok(!mixedRes.out.includes('/etc/passwd'));
  assert.ok(!mixedRes.out.includes('/home/u'));
  assert.equal(fs.readFileSync(path.join(stacksDir, 'other.json'), 'utf8'), compactRaw);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(stacksDir, 'image.json'), 'utf8')).runtimes[0].builds[0].listing, listing);
});

test('apply skips, and never throws on, a matching row whose sha256 or bytes have the wrong type', () => {
  const stack = withoutListings(readJson(IMAGE));
  const r = stack.runtimes[0];
  const b = r.builds[0];
  const listing = { schema: lib.LISTING_SCHEMA, sha256: 'd'.repeat(64), members: 2, links: 0 };
  for (const odd of [{ sha256: 123 }, { bytes: String(b.bytes) }, { sha256: null }]) {
    const row = { runtime: r.id, name: r.name, tag: r.tag, asset: b.asset, bytes: b.bytes, sha256: b.sha256, status: 'listed', listing, backslashNames: 0, refusals: [], ...odd };
    const res = applier.apply(JSON.stringify({ schema: 'creative-tech-triage-listing-report/1', archives: [row], builds: [] }), [stack]);
    assert.equal(res.error, undefined, JSON.stringify(odd));
    assert.deepEqual(res.set, [], JSON.stringify(odd));
    assert.equal(res.skipped.length, 1, JSON.stringify(odd));
    assert.equal(res.stacks[0].runtimes[0].builds[0].listing, undefined);
  }
});
