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
import { LEAK, makeDeps, ok, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const Z = 'image.a.z-image-turbo';
const K = 'image.a.flux2-klein-4b';
const HUB = '2.4.0';

// ------------------------------------------------------------------------------------------------ archive builders (copied, not imported)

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
  assert.ok(rBad.refusals.some(r => /climbs above|outside/.test(r)));

  assert.match(summary, /2 listed, 0 mismatched, 0 unlistable, 1 refused, 0 in error/);
  assert.match(summary, /Backslash in a member name: unsafe\.tar\.gz \(1\)/);
  assert.match(summary, /Largest build: .*, \d+ entries \(scan limit 10,000\)/);
  assert.match(summary, /Refusal \(unsafe\.tar\.gz\):/);

  // Only state.json in workDir; archives deleted
  assert.deepEqual(fs.readdirSync(workDir), ['state.json']);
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
  // main has prefixes: 'bin', 'bin/tool' (2); comp has 8998 -> total distinct = 9000; + 2 = 9002
  assert.equal(report.builds.length, 1);
  assert.equal(report.builds[0].folderEntries, 9002);
  assert.match(summary, /Backslash in a member name: none/);
  assert.match(summary, /Largest build: main\.zip, 9002 entries \(scan limit 10,000\)/);
  assert.match(summary, /Near scan limit: main\.zip, 9002 entries/);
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
  assert.deepEqual(fs.readdirSync(workDir), ['state.json']);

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

  // Simulate leftover .part files and an unrelated file that must stay
  fs.writeFileSync(path.join(workDir, 'stale.zip.part'), 'partial');
  fs.mkdirSync(path.join(workDir, 'dl-leftover'), { recursive: true });
  fs.writeFileSync(path.join(workDir, 'dl-leftover', 'b.zip.part'), 'partial');
  fs.writeFileSync(path.join(workDir, 'keep.txt'), 'keep');

  // Second run (all): a.zip is NOT re-downloaded, stale .part files are deleted, keep.txt stays
  const f2 = fakeArchiveDeps({ 'a.zip': zip1, 'b.zip': zip2 });
  const r2 = await collector.runCli(['--work', workDir], { ...f2.deps, stacksDir });
  assert.equal(r2.code, 0, r2.err);
  assert.deepEqual(f2.downloaded, ['https://github.com/owner/b/releases/download/v1/b.zip']);
  assert.equal(fs.existsSync(path.join(workDir, 'stale.zip.part')), false);
  assert.equal(fs.existsSync(path.join(workDir, 'dl-leftover')), false);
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

// ------------------------------------------------------------------------------------------------ 5. apply-archive-listings

test('apply sets listing on matching builds only, skips refused or mismatched ones, preserves key order, and passes validateStack', async t => {
  const root = useDir(t);
  const stack = readJson(IMAGE);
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
