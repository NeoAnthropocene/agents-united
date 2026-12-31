import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/**
 * The code part of `workflow-follow-pins`: reading upstream records and comparing two packages. No network: every answer is
 * a fixture. The advisory cases are the ones met in the first real run on 2026-12-25.
 */
const SCRIPTS = path.resolve('registry/skills/workflow-follow-pins/scripts');
const detectModule: any = await import(pathToFileURL(path.join(SCRIPTS, 'detect-pins.mjs')).href);
const compareModule: any = await import(pathToFileURL(path.join(SCRIPTS, 'compare-packages.mjs')).href);
const { compareVersions, createReader, detect, dueLine, inRange, npmFacts, parseArgs, pickTarget, satisfies, selectEntries, summarize } = detectModule;
const { chooseFile, comparePackage, compareProfiles, hashMatches, profile, readTar, readZip } = compareModule;

const TODAY = '2026-12-25';
const entry = (over: Record<string, unknown> = {}): any => ({
  id: 'demo', kind: 'npm', name: 'demo', source: 'https://www.npmjs.com/package/demo', pin: { version: '1.0.0', publishedAt: '2026-10-01' },
  usedBy: [{ path: 'registry/skills/demo/SKILL.md', match: 'demo@1.0.0' }], policy: { cadence: 'weekly', minAgeDays: 14 }, nextReview: '2026-12-20', status: 'current', ...over,
});
const manifest = (over: Record<string, unknown> = {}) => ({ license: 'MIT', maintainers: [{ name: 'a' }], _npmUser: { name: 'a' }, dist: { unpackedSize: 1000 }, ...over });
const npmDocument = (versions: Record<string, [string, Record<string, unknown>?]>, latest: string) => ({
  'dist-tags': { latest },
  time: Object.fromEntries(Object.entries(versions).map(([version, [date]]) => [version, `${date}T10:00:00.000Z`])),
  versions: Object.fromEntries(Object.entries(versions).map(([version, [, over]]) => [version, manifest(over)])),
  repository: { url: 'git+https://github.com/demo/demo.git' },
});
/** A reader that answers by the start of the address and fails for everything else. */
const web = (answers: Record<string, unknown>) => {
  const read = async (url: string) => {
    const key = Object.keys(answers).find(start => url.startsWith(start));
    if (key === undefined) throw new Error('404 from test');
    const answer = answers[key];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { json: read, text: read, page: async (url: string) => ({ list: await read(url), next: null }) };
};
const NO_ADVISORY = { 'https://api.github.com/repos/demo/demo/releases': [], 'https://api.osv.dev/': {}, 'https://github.com/demo/demo/security/advisories': '<h2>Security Advisories</h2> none published' };
const one = async (item: any, answers: Record<string, unknown>, remote = async () => ({})) => (await detect([item], { today: TODAY, web: web(answers), remote })).records[0];

describe('follow-pins detect: versions and advisory ranges', () => {
  it('orders releases, prereleases and post releases', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('0.0.1a9', '0.0.1a10')).toBe(-1);
    expect(compareVersions('2.0.0', '2.0.0-rc.1')).toBe(1);
    expect(compareVersions('1.0.post1', '1.0')).toBe(1);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('latest', '1.0.0')).toBeNull();
  });

  it('reads advisory ranges, with or without commas, and does not guess', () => {
    expect(inRange('1.5.0', '>= 1.0.0, < 1.6.0')).toBe(true);
    expect(inRange('1.6.0', '>= 1.0.0, < 1.6.0')).toBe(false);
    expect(inRange('1.10.1', '>=0.20.0 <=1.0.1')).toBe(false);
    expect(inRange('2.8.0', '>=2.6.0,<2.8.1', '2.8.1')).toBe(true);
    expect(inRange('1.0.0', 'all of them')).toBeNull();
    expect(inRange('1.0.0', '')).toBeNull();
  });

  it('ends an open range at the patched version (swiper, certifi, tqdm)', () => {
    expect(inRange('14.5.0', '>=6.5.1', '12.1.2')).toBe(false);
    expect(inRange('12.1.1', '>=6.5.1', '12.1.2')).toBe(true);
    expect(inRange('2026.11.20', '>=2019.03.09', '2026.10.18')).toBe(false);
  });

  it('takes the newest release that is old enough, not only the very newest', () => {
    const releases = [['1.1.0', '2026-12-01'], ['1.2.0', '2026-12-05'], ['1.3.0', '2026-12-24'], ['1.2.1-beta.1', '2026-12-06']].map(([version, publishedAt]) => ({ version, publishedAt }));
    const ask = { pinned: '1.0.0', latest: '1.3.0', releases, minAgeDays: 14, today: TODAY };
    expect(pickTarget(ask)).toBe('1.2.0');
    expect(pickTarget({ ...ask, track: 'latest' })).toBe('1.3.0');
    expect(pickTarget({ ...ask, releases: releases.map(item => (item.version === '1.2.0' ? { ...item, withdrawn: true } : item)) })).toBe('1.1.0');
    expect(pickTarget({ ...ask, releases: releases.slice(2) })).toBe('1.3.0');
  });
});

/** The case of 2026-12-25: Remotion 4.0.539 itself is clean, but its Studio package fixes zod to a version with a high advisory. */
describe('follow-pins detect: packages that a pin brings along', () => {
  const packument = (versions: Record<string, Record<string, unknown>>) => ({ 'dist-tags': { latest: Object.keys(versions).at(-1) }, versions });
  const studio = (over: Record<string, unknown> = {}, advisories: Record<string, string[]> = { 'zod@4.5.4': ['GHSA-mrhx-c7xc-m3w5'] }) => {
    const answers: Record<string, unknown> = {
      'https://registry.npmjs.org/remotion': npmDocument({ '4.0.539': ['2026-10-01'], '4.0.540': ['2026-11-02'] }, '4.0.540'),
      'https://registry.npmjs.org/@remotion%2Fcli': packument({ '4.0.539': { dependencies: { '@remotion/studio': '4.0.539' } }, '4.0.540': { dependencies: { '@remotion/studio': '4.0.540' } } }),
      'https://registry.npmjs.org/@remotion%2Fstudio': packument({ '4.0.539': { dependencies: { zod: '4.5.4', ms: '^2.0.0' } }, '4.0.540': { dependencies: { zod: '4.6.7' } } }),
      'https://registry.npmjs.org/zod': packument({ '4.5.4': {}, '4.6.7': {} }),
      'https://registry.npmjs.org/ms': packument({ '2.0.0': {}, '2.1.3': {}, '3.0.0': {} }),
      'https://api.osv.dev/v1/vulns/': { id: 'GHSA-mrhx-c7xc-m3w5', summary: 'Memory exhaustion', database_specific: { severity: 'HIGH' } },
      ...NO_ADVISORY, ...over,
    };
    const base = web(answers);
    const asked: string[] = [];
    const json = async (url: string, body?: any) => {
      if (!url.endsWith('/v1/querybatch') || over['https://api.osv.dev/v1/querybatch']) return base.json(url);
      asked.push(...body.queries.map((item: any) => `${item.package.name}@${item.version}`));
      return { results: body.queries.map((item: any) => ({ vulns: advisories[`${item.package.name}@${item.version}`]?.map(id => ({ id })) })) };
    };
    return { asked, reader: { ...base, json } };
  };
  const row = entry({ id: 'remotion-4-0-539', name: 'remotion', pin: { version: '4.0.539', publishedAt: '2026-10-01' }, packages: ['@remotion/cli'] });
  const readRow = async (reader: any, item = row) => (await detect([item], { today: TODAY, web: reader, remote: async () => ({}) })).records[0];

  it('finds the advisory two packages down, names the package and says if the newer release ends it', async () => {
    const { asked, reader } = studio();
    const record = await readRow(reader);
    expect(record).toMatchObject({ ok: true, need: 'security', advisories: { '4.0.539': [] } });
    expect(record.alerts).toEqual(['security: it brings zod 4.5.4 with GHSA-mrhx-c7xc-m3w5 (high) Memory exhaustion; gone in 4.0.540']);
    expect(asked).toContain('ms@2.1.3');
    expect(asked).not.toContain('ms@3.0.0');
    expect(record.evidence.join('\n')).toMatch(/packages that a fresh install of 4\.0\.539 brings were looked up at osv\.dev/);
  });

  it('says one line per package, however many advisories it has', async () => {
    const { reader } = studio({}, { 'zod@4.5.4': ['GHSA-a', 'GHSA-b', 'GHSA-c', 'GHSA-d'], 'zod@4.6.7': ['GHSA-d'] });
    const record = await readRow(reader);
    expect(record.alerts).toEqual(['security: it brings zod 4.5.4 with 4 advisories (4 high): GHSA-a, GHSA-b, GHSA-c and more; 1 of them still in 4.0.540']);
  });

  it('follows a dependency on a tag such as latest', async () => {
    const { asked, reader } = studio({ 'https://registry.npmjs.org/@remotion%2Fstudio': packument({ '4.0.539': { dependencies: { zod: 'latest' } }, '4.0.540': {} }) });
    const record = await readRow(reader);
    expect(asked).toContain('zod@4.6.7');
    expect(record.facts.unread.join()).not.toMatch(/a package it brings/);
  });

  it('a package it brings that cannot be read makes the row "not read", never clean', async () => {
    for (const broken of ['https://registry.npmjs.org/zod', 'https://api.osv.dev/v1/querybatch']) {
      for (const answer of [new Error('429 from test'), {}]) {
        const record = await readRow(studio({ [broken]: answer }).reader);
        expect(record.ok, `${broken} ${answer}`).toBe(false);
        expect(record.need).toBeNull();
      }
    }
  });

  it('says which kinds of dependency it could not follow', async () => {
    const { reader } = studio({ 'https://registry.npmjs.org/@remotion%2Fstudio': packument({ '4.0.539': { dependencies: { odd: 'github:a/b' } }, '4.0.540': {} }) });
    const record = await readRow(reader);
    expect(record.ok).toBe(true);
    expect(record.facts.unread.join()).toMatch(/odd github:a\/b/);
  });

  it('chooses versions by range as npm does', () => {
    for (const [version, range, want] of [
      ['1.9.0', '^1.2.3', true], ['2.0.0', '^1.2.3', false], ['1.2.2', '^1.2.3', false], ['0.2.9', '^0.2.3', true], ['0.3.0', '^0.2.3', false], ['0.0.4', '^0.0.3', false],
      ['1.2.9', '~1.2.3', true], ['1.3.0', '~1.2.3', false], ['1.4.0', '1.x', true], ['2.0.0', '1', false], ['5.0.0', '*', true], ['5.0.0', '', true],
      ['3.1.0', '^2.0.0 || ^3.0.0', true], ['1.5.0', '>=1.0.0 <2.0.0', true], ['2.0.0', '>= 1.0.0 < 2.0.0', false], ['1.5.0', '1.0.0 - 2.0.0', true], ['2.0.0-rc.1', '^1.0.0', false],
    ] as const) expect(satisfies(version, range), `${version} in ${range}`).toBe(want);
    expect(satisfies('1.0.0', 'github:a/b')).toBeNull();
  });
});

describe('follow-pins detect: records', () => {
  it('reports nothing newer with the evidence of what was read', async () => {
    const record = await one(entry(), { 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0'), ...NO_ADVISORY });
    expect(record).toMatchObject({ ok: true, newer: false, latest: '1.0.0', alerts: [] });
    expect(record.evidence.join('\n')).toMatch(/npm registry read: latest 1\.0\.0, published 2026-10-01[\s\S]*osv\.dev lists no advisory for 1\.0\.0/);
  });

  it('a failed read is a problem and never "nothing newer"', async () => {
    const record = await one(entry(), {});
    expect(record).toMatchObject({ ok: false, evidence: [] });
    expect(record.problem).toMatch(/404/);
    const noOsv = await one(entry(), { 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0') });
    expect(noOsv.ok).toBe(false);
  });

  it('finds an advisory that only the project itself published, and calls the newer version a security fix', async () => {
    const record = await one(entry({ pin: { version: '2.8.0', publishedAt: '2026-10-01' } }), {
      'https://registry.npmjs.org/demo': npmDocument({ '2.8.0': ['2026-10-01'], '2.8.1': ['2026-12-15'] }, '2.8.1'),
      'https://api.osv.dev/': {},
      'https://github.com/demo/demo/security/advisories': 'GHSA-aaaa-bbbb-cccc',
      'https://api.github.com/repos/demo/demo/security-advisories': [{ ghsa_id: 'GHSA-aaaa-bbbb-cccc', severity: 'high', summary: 'leak', vulnerabilities: [{ package: { name: 'demo' }, vulnerable_version_range: '>=1.26.0, <2.8.1', patched_versions: '2.8.1' }] }],
    });
    expect(record).toMatchObject({ newer: true, latest: '2.8.1', securityFix: true });
    expect(record.alerts[0]).toMatch(/GHSA-aaaa-bbbb-cccc \(high\) leak/);
  });

  it('says that the advisory page was not read, and that a pinned version is deprecated', async () => {
    const record = await one(entry(), { 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01', { deprecated: 'use 2' }] }, '1.0.0'), 'https://api.osv.dev/': {} });
    expect(record.ok).toBe(true);
    expect(record.facts.unread.join()).toMatch(/advisory page of demo\/demo not read/);
    expect(record.alerts.join()).toMatch(/deprecated: use 2/);
  });

  it('a model file that is the same at a newer head is not newer', async () => {
    const pin = { revision: 'a'.repeat(40), path: 'm.safetensors', bytes: 5, sha256: 'b'.repeat(64) };
    const answers = (oid: string) => ({ 'https://huggingface.co/api/models/o/m/paths-info/': [{ path: 'm.safetensors', size: 5, lfs: { oid } }], 'https://huggingface.co/api/models/o/m': { sha: 'c'.repeat(40), lastModified: '2026-12-01T00:00:00.000Z' } });
    const file = entry({ kind: 'hf-file', name: 'o/m', pin });
    expect(await one(file, answers('b'.repeat(64)))).toMatchObject({ ok: true, newer: false, latest: pin.revision });
    expect(await one(file, answers('d'.repeat(64)))).toMatchObject({ ok: true, newer: true, latest: 'c'.repeat(40) });
  });

  it('lists the changed scripts of a Skill repository and a rewritten history', async () => {
    const item = entry({ kind: 'git-commit', name: 'demo/demo', source: 'https://github.com/demo/demo/tree/x', pin: { commit: 'a'.repeat(40) } });
    const record = await one(item, { 'https://api.github.com/repos/demo/demo/compare/': { ahead_by: 3, behind_by: 1, commits: [{ commit: { committer: { date: '2026-12-20T00:00:00Z' } } }], files: [{ filename: 'README.md' }, { filename: 'scripts/run.sh' }, { filename: 'LICENSE' }] } }, async () => ({ HEAD: 'b'.repeat(40) }));
    expect(record).toMatchObject({ newer: true, latest: 'b'.repeat(40), changedPaths: ['scripts/run.sh', 'LICENSE'] });
    expect(record.facts.findings.join('; ')).toMatch(/history was rewritten.*licence file changed/);
  });

  it('notices a release tag that was moved to another commit', async () => {
    const item = entry({ kind: 'github-release', name: 'demo/demo', source: 'https://github.com/demo/demo', pin: { tag: 'v1', commit: 'a'.repeat(40), publishedAt: '2026-10-01' } });
    const record = await one(item, { 'https://api.github.com/repos/demo/demo/releases/latest': { tag_name: 'v1', published_at: '2026-10-01T00:00:00Z' } }, async () => ({ 'refs/tags/v1': 'b'.repeat(40) }));
    expect(record.newer).toBe(false);
    expect(record.alerts.join()).toMatch(/now names another commit/);
  });

  it('a remote service is not called read, because code cannot judge its pages', async () => {
    const record = await one(entry({ kind: 'remote-service', pin: { readOn: '2026-11-01' } }), {});
    expect(record).toMatchObject({ ok: false, newer: false });
    expect(summarize({ today: TODAY, records: [record] })).toMatch(/FAILED demo/);
  });

  it('names a new install script, lost provenance, a stranger as publisher and a size jump as findings', () => {
    const before = manifest({ dist: { unpackedSize: 1000, attestations: { provenance: {} } } });
    const after = manifest({ _npmUser: { name: 'stranger' }, scripts: { postinstall: 'node x.js' }, dist: { unpackedSize: 1300 } });
    const findings = npmFacts({ versions: { 1: before, 2: after } }, '1', '2').findings.join('; ');
    expect(findings).toMatch(/provenance attestation lost/);
    expect(findings).toMatch(/no maintainer at the pin/);
    expect(findings).toMatch(/postinstall: node x\.js/);
    expect(findings).toMatch(/\+30 percent/);
  });
});

describe('follow-pins detect: selection and arguments', () => {
  const list = { entries: [entry(), entry({ id: 'later', nextReview: '2027-01-03' }), entry({ id: 'gone', status: 'retired' }), entry({ id: 'core', kind: 'unpinned-exception' })] };
  it('takes the due rows, the rows due soon, all rows in use, or the named ones', () => {
    const ids = (options: object) => selectEntries(list, { today: TODAY, ...options }).map((item: any) => item.id);
    expect(ids({})).toEqual(['demo']);
    expect(ids({ ahead: 9 })).toEqual(['demo', 'later']);
    expect(ids({ all: true })).toEqual(['demo', 'later']);
    expect(ids({ ids: ['later'] })).toEqual(['later']);
    expect(() => ids({ ids: ['gone'] })).toThrow(/gone/);
  });
  it('refuses unknown options, a bad date and a missing folder', () => {
    expect(() => parseArgs(['--out', 'x', '--install', 'y'])).toThrow(/unknown/);
    expect(() => parseArgs(['--today', TODAY])).toThrow(/--out/);
    expect(parseArgs(['--due', '--today', TODAY])).toMatchObject({ due: true });
    expect(() => parseArgs(['--out', 'x', '--today', '25.12.2026'])).toThrow(/YYYY/);
  });
});

function tar(files: Record<string, string>): Buffer {
  const blocks: Buffer[] = [];
  for (const [name, text] of Object.entries(files)) {
    const header = Buffer.alloc(512);
    const data = Buffer.from(text);
    header.write(name, 0);
    header.write(data.length.toString(8).padStart(11, '0'), 124);
    header.write('0', 156);
    header.write('ustar', 257);
    blocks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  return Buffer.concat([...blocks, Buffer.alloc(1024)]);
}
function zip(name: string, text: string): Buffer {
  const data = deflateRawSync(Buffer.from(text));
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(text.length, 24);
  central.writeUInt16LE(name.length, 28);
  const start = 30 + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(start, 16);
  return Buffer.concat([local, Buffer.from(name), data, central, Buffer.from(name), end]);
}
const sri = (bytes: Buffer) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

describe('follow-pins compare: two packages read in memory', () => {
  it('reads tar and wheel archives', () => {
    expect(readTar(tar({ 'package/a.js': 'one' })).map((file: any) => [file.name, String(file.data)])).toEqual([['package/a.js', 'one']]);
    expect(readZip(zip('demo/a.py', 'import os')).map((file: any) => [file.name, String(file.data)])).toEqual([['demo/a.py', 'import os']]);
    expect(() => readZip(Buffer.from('not an archive, only a text that is long enough'))).toThrow(/damaged/);
  });

  it('names new kinds of code, new hosts, new binaries and a changed licence', () => {
    const files = (more: Record<string, string>) => readTar(tar({ 'p/LICENSE': 'MIT 2025', 'p/a.js': 'fetch("https://api.demo.dev/x")', ...more }));
    const before = profile(files({}));
    const same = compareProfiles(before, profile(files({ 'p/LICENSE': 'MIT 2026' })));
    expect(same.findings).toEqual([]);
    const { findings } = compareProfiles(before, profile(files({ 'p/LICENSE': 'All rights reserved', 'p/b.js': 'require("child_process"); eval("1"); "https://evil.example.net"', 'p/x.node': 'b' })));
    expect(findings.join('\n')).toMatch(/licence or notice text changed/);
    expect(findings.join('\n')).toMatch(/starts a program[\s\S]*runs text as code[\s\S]*evil\.example\.net[\s\S]*x\.node/);
  });

  it('stops at an archive whose bytes do not have the published hash', async () => {
    const [old, now] = [gzipSync(tar({ 'p/a.js': '1' })), gzipSync(tar({ 'p/a.js': '2' }))];
    const record = { kind: 'npm', pinned: '1.0.0', latest: '1.1.0', files: [{ url: 'old', integrity: sri(old) }, { url: 'now', integrity: sri(now) }] };
    const get = (second: Buffer) => async (url: string) => (url === 'old' ? old : second);
    expect((await comparePackage(record, get(now))).facts[0]).toMatch(/both archives have the hash/);
    expect((await comparePackage(record, get(gzipSync(tar({ 'p/a.js': '3' }))))).findings.join()).toMatch(/1\.1\.0 does not have the hash/);
    expect(hashMatches(old, {})).toBeNull();
  });

  it('prefers the plain wheel', () => {
    const files = [{ type: 'bdist_wheel', url: 'x-cp312-win_amd64.whl', bytes: 1 }, { type: 'bdist_wheel', url: 'x-py3-none-any.whl', bytes: 2 }, { type: 'sdist', url: 'x.tar.gz', bytes: 1 }];
    expect(chooseFile(files).url).toBe('x-py3-none-any.whl');
    expect(chooseFile(files.slice(2)).url).toBe('x.tar.gz');
    expect(chooseFile([])).toBeNull();
  });
});

describe('follow-pins scripts: limits', () => {
  it('neither installs nor writes package content, and reads no credential', () => {
    for (const file of ['detect-pins.mjs', 'compare-packages.mjs', 'take-answer.mjs']) {
      const text = fs.readFileSync(path.join(SCRIPTS, file), 'utf8');
      expect(text).not.toMatch(/npm install|npm i |pip install|\bnpx\b|\buvx\b/);
      expect(text).not.toMatch(/GITHUB_TOKEN|HF_TOKEN|NPM_TOKEN|authorization/i);
      expect(text.match(/writeFileSync\([^\n]*/g)).toHaveLength(1);
    }
  });
});

const recordModule: any = await import(pathToFileURL(path.join(SCRIPTS, 'record-review.mjs')).href).catch(() => ({}));
const { needOf } = detectModule;
const { applyReview } = recordModule;

describe('follow-pins detect: why a row needs a closer look', () => {
  const record = (over: object) => ({ kind: 'npm', newer: true, alerts: [], advisories: {}, pinned: '1.0.0', policy: {}, ...over });
  it('separates a fault of the pinned version from a routine step', () => {
    expect(needOf(record({}))).toBe('routine');
    expect(needOf(record({ newer: false }))).toBeNull();
    expect(needOf(record({ newer: false, advisories: { '1.0.0': [{ id: 'GHSA-x' }] }, alerts: ['advisory'] }))).toBe('security');
    expect(needOf(record({ alerts: ['the pinned version is deprecated: use 2'] }))).toBe('withdrawn');
    expect(needOf(record({ policy: { track: 'latest' } }))).toBe('follows latest');
    expect(needOf(record({ kind: 'git-commit' }))).toBe('case for a person');
  });

  it('a read that hit a limit is incomplete, so the row is asked again', async () => {
    const page = { 'https://github.com/demo/demo/security/advisories': 'GHSA-aaaa-bbbb-cccc', 'https://api.osv.dev/': {}, 'https://api.github.com/': new Error('403 from api.github.com') };
    const result = await one(entry(), { 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0'), ...page });
    expect(result.ok).toBe(false);
    expect(result.problem).toMatch(/not compared/);
  });
});

/** Stored answers of 2026-12-25: osv.dev knew nothing of urllib3 2.8.0 while the project's own page listed four advisories. */
describe('follow-pins detect: osv.dev alone never makes a row clean', () => {
  const ADVISORIES = [
    ['GHSA-rhw4-jf8v-p749', 'high', 'Sensitive proxy headers disclosed through tunnels in low-level redirects', '>=1.26.0, <2.8.1'],
    ['GHSA-8qhf-47q9-4g2j', 'high', 'Multi-member gzip streaming can repeat data and exhaust memory', '>=2.6.0,<2.8.1'],
    ['GHSA-3964-798m-7ccq', 'high', 'Denial of service when reading chunked responses with negative chunk sizes', '>=1.10.3,<2.8.1'],
    ['GHSA-c576-wqhc-7pm8', 'medium', 'Chunked Brotli streaming with brotlicffi can enter an infinite loop', '>=2.6.2,<2.8.1'],
  ].map(([ghsa_id, severity, summary, vulnerable_version_range]) => ({
    ghsa_id, severity, summary, html_url: `https://github.com/urllib3/urllib3/security/advisories/${ghsa_id}`,
    vulnerabilities: [{ package: { ecosystem: 'pip', name: 'urllib3' }, vulnerable_version_range, patched_versions: '2.8.1' }],
  }));
  const file = (date: string) => [{ upload_time_iso_8601: `${date}T07:00:00Z`, yanked: false, url: 'https://files.pythonhosted.org/x', digests: { sha256: 'a' }, size: 1, packagetype: 'bdist_wheel' }];
  const info = { version: '2.8.1', project_urls: { Code: 'https://github.com/urllib3/urllib3' } };
  const urllib3 = (over: Record<string, unknown> = {}) => one(entry({ id: 'pypi-3d-convert-urllib3', kind: 'pypi', name: 'urllib3', source: 'https://pypi.org/project/urllib3/', pin: { version: '2.8.0', publishedAt: '2026-10-01' } }), {
    'https://pypi.org/pypi/urllib3/json': { info, releases: { '2.8.0': file('2026-10-01'), '2.8.1': file('2026-12-14') } },
    'https://pypi.org/pypi/urllib3/': { info, urls: file('2026-12-14') },
    'https://api.osv.dev/': {},
    'https://github.com/urllib3/urllib3/security/advisories': ADVISORIES.map(item => item.ghsa_id).join(' '),
    'https://api.github.com/repos/urllib3/urllib3/security-advisories': ADVISORIES,
    'https://api.github.com/repos/urllib3/urllib3/releases': [],
    ...over,
  });

  it('finds the four advisories of urllib3 2.8.0 on the page of the project and names that page as the source', async () => {
    const record = await urllib3();
    expect(record).toMatchObject({ ok: true, need: 'security' });
    expect(record.advisories['2.8.0'].map((item: any) => item.id)).toEqual(ADVISORIES.map(item => item.ghsa_id));
    const evidence = record.evidence.join('\n');
    expect(evidence).toMatch(/osv\.dev lists no advisory for 2\.8\.0/);
    expect(evidence).toMatch(/the project's own page lists GHSA-rhw4-jf8v-p749, .*GHSA-c576-wqhc-7pm8 for 2\.8\.0/);
    expect(evidence).not.toMatch(/osv\.dev and the project's page/);
  });

  it('is not clean when the page of the project was not read, not understood, or does not exist', async () => {
    const page = 'https://github.com/urllib3/urllib3/security/advisories';
    for (const answer of [new Error('404 from github.com'), '<html>something else</html>']) {
      const record = await urllib3({ [page]: answer });
      expect(record.need, String(answer)).toBe('not fully read');
      expect(record.alerts.join(), String(answer)).toMatch(/^advisories: osv\.dev lists none, but/);
    }
    const none = npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0') as any;
    delete none.repository;
    expect((await one(entry(), { 'https://registry.npmjs.org/demo': none, ...NO_ADVISORY })).need).toBe('not fully read');
  });

  it('names a pin with a known advisory right after the count', async () => {
    const lines = summarize({ today: TODAY, records: [await one(entry(), {}), await urllib3()] }).split('\n');
    expect(lines[1]).toMatch(/^KNOWN ADVISORY  pypi-3d-convert-urllib3 is on 2\.8\.0: .*GHSA-rhw4-jf8v-p749/);
  });
});

/** The case of 2026-12-25: the newest 100 releases of assistant-ui went back six days only, so the notes after the pin were missing. */
describe('follow-pins detect: a list that is cut off is not a list that was read', () => {
  const API = 'https://api.github.com/repos/assistant-ui/assistant-ui';
  const release = (tag_name: string, date: string, body = 'Patch changes') => ({ tag_name, body, published_at: `${date}T10:00:00Z` });
  const others = (date: string) => Array.from({ length: 3 }, (_, index) => release(`@assistant-ui/other@9.0.${index}`, date));
  const row = entry({ id: 'ui-lib-assistant-ui-react', name: '@assistant-ui/react', pin: { version: '0.15.38', publishedAt: '2026-12-05' } });
  const readRow = async (pages: Record<string, { list: unknown; next: string | null }>, advisories = '<h2>Security Advisories</h2> none published') => {
    const document = { ...npmDocument({ '0.15.38': ['2026-12-05'], '0.15.39': ['2026-12-08'], '0.15.40': ['2026-12-10'] }, '0.15.40'), repository: { url: 'https://github.com/assistant-ui/assistant-ui' } };
    const base = web({ 'https://registry.npmjs.org/': document, 'https://api.osv.dev/': {}, 'https://github.com/assistant-ui/assistant-ui/security/advisories': advisories });
    const asked: string[] = [];
    const page = async (url: string) => {
      asked.push(url);
      if (!pages[url]) throw new Error('500 from test');
      return pages[url];
    };
    return { asked, record: (await detect([row], { today: TODAY, web: { ...base, page }, remote: async () => ({}) })).records[0] };
  };
  const first = `${API}/releases?per_page=100`;

  it('reads further pages of releases until they are older than the pin, and no further', async () => {
    const { asked, record } = await readRow({
      [first]: { list: others('2026-12-20'), next: 'p2' },
      p2: { list: [release('@assistant-ui/react@0.15.40', '2026-12-10'), release('@assistant-ui/react@0.15.39', '2026-12-08', 'Fixes CVE-2026-1111')], next: 'p3' },
      p3: { list: others('2026-12-01'), next: 'p4' },
    });
    expect(asked.filter(url => !url.includes('advisories'))).toEqual([first, 'p2', 'p3']);
    expect(record.need).toBe('security');
    expect(record.alerts.join()).toContain('the notes of @assistant-ui/react@0.15.39 name CVE-2026-1111');
    expect(record.evidence.join()).toMatch(/release notes on GitHub searched for security fixes: 2/);
  });

  it('marks the row as not fully read when the limit comes first', async () => {
    const pages: Record<string, any> = { [first]: { list: others('2026-12-20'), next: 'p1' } };
    for (let index = 1; index < 200; index += 1) pages[`p${index}`] = { list: others('2026-12-20'), next: `p${index + 1}` };
    const { asked, record } = await readRow(pages);
    expect(asked.length).toBeLessThan(40);
    expect(record.need).toBe('not fully read');
    expect(record.facts.unread.join()).toMatch(/release notes of assistant-ui\/assistant-ui read back to 2026-12-20 only/);
  });

  it('a later page that fails makes the row not read, and a missing note of the new version is named', async () => {
    expect((await readRow({ [first]: { list: others('2026-12-20'), next: 'gone' } })).record.ok).toBe(false);
    const { record } = await readRow({ [first]: { list: [release('@assistant-ui/react@0.15.39', '2026-12-08')], next: null } });
    expect(record.facts.unread.join()).toMatch(/no release notes on GitHub for 0\.15\.40/);
  });

  it('reads every page of advisories, and a list that does not end is not read', async () => {
    const notes = { [first]: { list: [], next: null } };
    const advisory = (id: string, range: string) => ({ ghsa_id: id, severity: 'high', summary: 'x', html_url: 'https://github.com/x', vulnerabilities: [{ package: { name: '@assistant-ui/react' }, vulnerable_version_range: range }] });
    const list = `${API}/security-advisories?state=published&per_page=100`;
    const { record } = await readRow({ ...notes, [list]: { list: [advisory('GHSA-aaaa-bbbb-cccc', '< 0.1.0')], next: 'a2' }, a2: { list: [advisory('GHSA-dddd-eeee-ffff', '< 0.15.40')], next: null } }, 'GHSA-aaaa-bbbb-cccc');
    expect(record.advisories['0.15.38'].map((item: any) => item.id)).toEqual(['GHSA-dddd-eeee-ffff']);
    const endless = await readRow({ ...notes, [list]: { list: [], next: list } }, 'GHSA-aaaa-bbbb-cccc');
    expect(endless.record).toMatchObject({ ok: false });
    expect(endless.record.problem).toMatch(/advisories .* not compared .*did not end/);
  });

  it('an osv.dev answer that goes on elsewhere is not a complete answer', async () => {
    const record = await one(entry(), { 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0'), ...NO_ADVISORY, 'https://api.osv.dev/': { vulns: [], next_page_token: 'x' } });
    expect(record.ok).toBe(false);
  });

  it('takes the address of the next page from the answer, and only one of api.github.com', async () => {
    const reader = (link: string | null) => createReader({ fetchImpl: async () => ({ ok: true, json: async () => [1], headers: new Headers(link ? { link } : {}) }) });
    const next = 'https://api.github.com/repositories/1/releases?page=2';
    expect(await reader(`<https://api.github.com/x?page=1>; rel="prev", <${next}>; rel="next"`).page(first)).toEqual({ list: [1], next });
    expect(await reader(null).page(first)).toEqual({ list: [1], next: null });
    await expect(reader('<https://example.com/x>; rel="next"').page(first)).rejects.toThrow(/next page/);
  });
});

/** An advisory that a person judged to be about another package: it stays named, but it no longer counts. */
describe('follow-pins detect: a recorded false match', () => {
  const read = (id: string) => one(entry({ falseMatches: [{ id: 'GHSA-562r-8445-54r2', on: '2026-12-25', why: 'It is about ComfyUI-Manager' }] }), {
    'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0'), ...NO_ADVISORY, 'https://api.osv.dev/': { vulns: [{ id, summary: 'CRLF', database_specific: { severity: 'HIGH' } }] },
  });
  it('does not return every week, and still stands in the evidence', async () => {
    const record = await read('GHSA-562r-8445-54r2');
    expect(record).toMatchObject({ ok: true, need: null, alerts: [] });
    expect(record.evidence.join()).toMatch(/GHSA-562r-8445-54r2 not counted, a false match since 2026-12-25: It is about ComfyUI-Manager/);
  });
  it('covers that one advisory only', async () => {
    expect((await read('GHSA-aaaa-bbbb-cccc')).need).toBe('security');
  });
});

describe('follow-pins record: review dates and prepared moves', () => {
  const row = (over: object = {}) => entry({ checked: { on: '2026-11-29', by: 'Team A', method: 'upstream-evidence', evidence: ['pilot run'] }, ...over });
  const read = (over: object = {}) => ({ id: 'demo', kind: 'npm', ok: true, newer: false, need: null, pinned: '1.0.0', latest: '1.0.0', evidence: [`${TODAY}: npm registry read`], facts: { unread: [] }, ...over });
  const file = 'registry/skills/demo/SKILL.md';
  const review = (rows: any[], records: any[], more: object = {}) =>
    applyReview({ list: { entries: rows }, detected: { today: TODAY, records }, files: { [file]: 'run demo@1.0.0 now' }, ...more });

  it('moves the date of a row with nothing newer and keeps who checked the version', () => {
    const { list, report } = review([row()], [read()]);
    expect(list.entries[0].nextReview).toBe('2027-01-01');
    expect(list.entries[0].checked).toMatchObject({ on: '2026-11-29', by: 'Team A', evidence: ['pilot run', 'Review 2026-12-25: npm registry read. Nothing newer.'] });
    expect(report.moved).toEqual([]);
  });

  it('keeps one review line per row, and 30 days for a monthly row', () => {
    const old = row({ policy: { cadence: 'monthly' }, checked: { on: '2026-11-29', by: 'A', method: 'm', evidence: ['x', 'Review 2026-12-18: old.'] } });
    const { list } = review([old], [read()]);
    expect(list.entries[0].checked.evidence.filter((text: string) => text.startsWith('Review '))).toHaveLength(1);
    expect(list.entries[0].nextReview).toBe('2027-01-24');
  });

  it('a row that was not read stays exactly as it was', () => {
    const { list, report } = review([row()], [read({ ok: false, problem: '403' })]);
    expect(list.entries[0]).toEqual(row());
    expect(report.notRead).toEqual(['demo: 403']);
  });

  it('a routine step is written down and not taken; a fault waits for a decision', () => {
    const routine = review([row()], [read({ newer: true, need: 'routine', latest: '1.1.0', latestPublishedAt: '2026-12-05T00:00:00Z' })]);
    expect(routine.list.entries[0].checked.evidence.at(-1)).toMatch(/1\.1\.0 of 2026-12-05 is out; routine, the pin stays/);
    expect(routine.list.entries[0].pin.version).toBe('1.0.0');
    const fault = review([row()], [read({ need: 'security' })]);
    expect(fault.list.entries[0]).toEqual(row());
    expect(fault.report.open).toEqual(['demo: security']);
  });

  it('writes the reason of a decision, and comes back when the waiting time ends', () => {
    const { list } = review([row()], [read({ newer: true, need: 'security', latest: '1.1.0' })], { decisions: { decisions: [{ id: 'demo', decision: 'hold for review', reason: 'too young', waitUntil: '2026-12-29' }] } });
    expect(list.entries[0].nextReview).toBe('2026-12-29');
    expect(list.entries[0].checked.evidence.at(-1)).toMatch(/hold for review: too young/);
  });

  const move = { decisions: [{ id: 'demo', decision: 'bump', reason: '' }], prepared: [{ id: 'demo', pin: { version: '1.1.0', publishedAt: '2026-12-05' }, checked: { on: TODAY, by: 'w', method: 'upstream-evidence', evidence: ['read'] }, nextReview: '2027-01-01', edits: [{ path: file, from: 'demo@1.0.0', to: 'demo@1.1.0' }] }] };
  const newer = read({ newer: true, need: 'routine', latest: '1.1.0' });
  it('applies a prepared move to the row and its texts, and ends a lifted age', () => {
    const { list, files, report } = review([row({ policy: { cadence: 'weekly', minAgeDays: 14, ageLifted: { version: '1.0.0' } } })], [newer], { decisions: move });
    expect(list.entries[0]).toMatchObject({ pin: { version: '1.1.0' }, usedBy: [{ path: file, match: 'demo@1.1.0' }], nextReview: '2027-01-01', policy: { cadence: 'weekly', minAgeDays: 14 } });
    expect(list.entries[0].policy.ageLifted).toBeUndefined();
    expect(files[file]).toBe('run demo@1.1.0 now');
    expect(report.moved).toEqual(['demo: 1.0.0 to 1.1.0']);
  });

  it('changes nothing at all when a text does not occur exactly once, or the row moved meanwhile', () => {
    expect(() => review([row()], [newer], { decisions: move, files: { [file]: 'demo@1.0.0 and demo@1.0.0' } })).toThrow(/exactly once/);
    expect(() => review([row({ pin: { version: '1.0.5' } })], [newer], { decisions: move })).toThrow(/pin changed since/);
    expect(() => review([row()], [read({ newer: true, latest: '1.2.0' })], { decisions: move })).toThrow(/not the version that was read/);
  });
});

describe('follow-pins conditions for a new review date', () => {
  const npmAnswer = (over: object = {}, versions: any = { '1.0.0': ['2026-10-01'] }) => ({ 'https://registry.npmjs.org/demo': { ...npmDocument(versions, Object.keys(versions).at(-1)!), ...over }, ...NO_ADVISORY });

  it('a changed owner or repository needs a closer look, also without a newer version', async () => {
    const gone = await one(entry(), npmAnswer({ maintainers: [{ name: 'stranger' }] }));
    expect(gone).toMatchObject({ ok: true, newer: false, need: 'owner' });
    const document = npmDocument({ '1.0.0': ['2026-10-01', { repository: { url: 'https://github.com/demo/demo' } }] }, '1.0.0');
    const moved = await one(entry(), { ...NO_ADVISORY, 'https://registry.npmjs.org/demo': { ...document, repository: { url: 'https://github.com/other/demo' } }, 'https://github.com/other/demo/security/advisories': 'Security Advisories' });
    expect(moved.need).toBe('owner');
    const head = async () => ({ HEAD: 'a'.repeat(40) });
    const git = entry({ kind: 'git-commit', name: 'demo/demo', source: 'https://github.com/demo/demo', pin: { commit: 'a'.repeat(40) } });
    const renamed = (await detect([git], { today: TODAY, remote: head, web: { ...web({}), address: async () => 'https://github.com/other/demo' } })).records[0];
    expect(renamed).toMatchObject({ newer: false, need: 'owner' });
    const hf = await one(entry({ kind: 'hf-file', name: 'o/m', pin: { revision: 'a'.repeat(40), path: 'm', bytes: 5, sha256: 'b'.repeat(64) } }), { 'https://huggingface.co/api/models/o/m/paths-info/': [{ path: 'm', size: 5, lfs: { oid: 'b'.repeat(64) } }], 'https://huggingface.co/api/models/o/m': { id: 'new/m', sha: 'c'.repeat(40) } });
    expect(hf.need).toBe('owner');
  });

  it('proves the read: address, version and the time of the clock', async () => {
    const record = (await detect([entry()], { today: TODAY, web: web(npmAnswer()), clock: () => '2026-12-25T10:31:00Z' })).records[0];
    expect(record.read).toEqual({ url: 'https://registry.npmjs.org/demo', version: '1.0.0', at: '2026-12-25T10:31:00Z' });
  });

  const SHA_A = 'a'.repeat(40);
  const kinds: Array<[string, any, (bad: unknown) => Record<string, unknown>, (() => Promise<any>)?]> = [
    ['npm', entry(), bad => ({ 'https://registry.npmjs.org/demo': bad, ...NO_ADVISORY })],
    ['npm advisories', entry(), bad => ({ ...npmAnswer(), 'https://api.osv.dev/': bad })],
    ['pypi', entry({ kind: 'pypi' }), bad => ({ 'https://pypi.org/pypi/demo/json': bad, ...NO_ADVISORY })],
    ['github-release', entry({ kind: 'github-release', name: 'demo/demo', source: 'https://github.com/demo/demo', pin: { tag: 'v1', commit: SHA_A } }), bad => ({ 'https://api.github.com/repos/demo/demo/releases/latest': bad }), async () => ({ 'refs/tags/v1': SHA_A })],
    ['hf-file', entry({ kind: 'hf-file', name: 'o/m', pin: { revision: SHA_A, path: 'm', bytes: 5, sha256: 'b'.repeat(64) } }), bad => ({ 'https://huggingface.co/api/models/o/m': bad })],
    ['hf-file listing', entry({ kind: 'hf-file', name: 'o/m', pin: { revision: SHA_A, path: 'm', bytes: 5, sha256: 'b'.repeat(64) } }), bad => ({ 'https://huggingface.co/api/models/o/m/paths-info/': bad, 'https://huggingface.co/api/models/o/m': { sha: 'c'.repeat(40) } })],
    ['git-commit on Hugging Face', entry({ kind: 'git-commit', name: 'o/m', source: 'https://huggingface.co/o/m', pin: { commit: SHA_A } }), bad => ({ 'https://huggingface.co/api/models/o/m': bad })],
  ];
  it.each(kinds)('a broken answer is never "nothing newer": %s', async (_name, item, answers, remote) => {
    for (const bad of [null, '', '<html>busy</html>', { message: 'API rate limit exceeded' }, { error: 'x' }, new Error('403 from test'), new Error('429 from test')]) {
      const record = await one(item, answers(bad), remote);
      expect(record.ok, JSON.stringify(bad)).toBe(false);
      expect(record.problem).toBeTruthy();
      expect(record.need).toBeNull();
    }
  });
  it.each([['no refs', {}], ['no HEAD', { 'refs/tags/v1': SHA_A }], ['a text', 'busy'], ['nothing', null]])('a broken git answer is never "nothing newer": %s', async (_name, refs) => {
    const item = entry({ kind: 'git-commit', name: 'demo/demo', source: 'https://github.com/demo/demo', pin: { commit: SHA_A } });
    expect((await one(item, {}, async () => refs as any)).ok).toBe(false);
  });

  const held = (rowOver: object, decision: object, today = TODAY) => applyReview({
    list: { entries: [entry({ checked: { evidence: ['x'] }, ...rowOver })] },
    detected: { today, records: [{ id: 'demo', kind: 'npm', ok: true, newer: true, need: 'routine', pinned: '1.0.0', latest: '1.1.0', evidence: [], facts: { unread: [] } }] },
    decisions: { decisions: [{ id: 'demo', ...decision }] },
  });
  it('a held row stays visible: since when, why and how often it was put off', () => {
    const first = held({}, { decision: 'hold for review', reason: 'flags removed' });
    expect(first.list.entries[0].putOff).toEqual({ since: TODAY, times: 1, reason: 'flags removed' });
    expect(first.report.putOff).toEqual([]);
    const again = held({ putOff: { since: '2026-12-11', times: 2, reason: 'old' }, nextReview: '2026-12-25' }, { decision: 'hold', reason: 'still' });
    expect(again.list.entries[0].putOff).toEqual({ since: '2026-12-11', times: 3, reason: 'still' });
    expect(again.report.putOff).toEqual(['demo: held since 2026-12-11, put off 3 times: still']);
    expect(held({ putOff: { since: '2026-12-11', times: 2, reason: 'old' } }, { decision: 'keep', reason: 'fine' }).list.entries[0].putOff).toBeUndefined();
  });
  it('reports first which pin stays on a version with a known advisory, and until when', () => {
    const alerts = ['advisory for the pinned version: GHSA-x (high) bad', 'security: the notes of 1.1.0 name CVE-2026-1234', 'security: the notes of 1.1.0 say "more security"'];
    const run = (decisions: any[], over: object = {}) => applyReview({
      list: { entries: [entry({ checked: { evidence: ['x'] } })] },
      detected: { today: TODAY, records: [{ id: 'demo', kind: 'npm', ok: true, newer: true, need: 'security', pinned: '1.0.0', latest: '1.1.0', evidence: [], alerts, facts: { unread: [] }, ...over }] },
      decisions: { decisions },
    }).report.known;
    expect(run([{ id: 'demo', decision: 'hold for review', reason: 'too young', waitUntil: '2026-12-28' }])).toEqual(['demo stays on 1.0.0 until the next look on 2026-12-28: GHSA-x, CVE-2026-1234']);
    expect(run([])).toEqual(['demo stays on 1.0.0 with no date, because a decision is missing: GHSA-x, CVE-2026-1234']);
    expect(run([{ id: 'demo', decision: 'keep', reason: 'fine' }], { alerts: alerts.slice(2) })).toEqual([]);
  });
  it('the same day counts once', () => {
    const row = { putOff: { since: '2026-12-11', times: 2, reason: 'old' }, checked: { evidence: [`Review ${TODAY}: read.`] } };
    expect(held(row, { decision: 'hold', reason: 'still' }).list.entries[0].putOff.times).toBe(2);
  });
});

describe('the reminder', () => {
  const rows = (...dates: string[]) => ({ entries: dates.map((nextReview, index) => entry({ id: `row-${index}`, nextReview })) });

  it('counts due rows from the list alone and names the day the tests turn red', () => {
    expect(dueLine(rows('2026-12-07', TODAY, '2026-12-26'), TODAY)).toBe('2 tested pins are due for review, the oldest since 2026-12-07. The tests fail from 2027-01-07.');
    expect(dueLine(rows('2026-11-20'), TODAY)).toBe('1 tested pin is due for review, the oldest since 2026-11-20. The tests fail since 2026-12-21.');
  });

  it('says when nothing is due and names the next date', () => {
    expect(dueLine(rows('2026-12-30', '2026-12-27'), TODAY)).toBe('No tested pin is due for review. The next date is 2026-12-27.');
  });

  it('leaves out held and retired rows and the exception', () => {
    const list = rows('2026-12-01', '2026-12-01', '2026-12-01', '2026-12-28');
    Object.assign(list.entries[0], { status: 'held' });
    Object.assign(list.entries[1], { status: 'retired' });
    Object.assign(list.entries[2], { kind: 'unpinned-exception' });
    expect(dueLine(list, TODAY)).toMatch(/^No tested pin is due/);
  });

  it('names the security fixes that wait, with the day they can be installed, also when nothing is due', () => {
    const list = rows('2026-12-29', '2026-12-29', '2026-12-30', '2026-12-29');
    const wait = (index: number, name: string, securityFix?: object) => Object.assign(list.entries[index], { name, putOff: { since: TODAY, times: 1, reason: 'x', ...(securityFix ? { securityFix } : {}) } });
    wait(0, 'urllib3', { version: '2.8.1', from: '2026-12-29' });
    wait(1, 'demo-mcp', { version: '3.0.0' });
    wait(2, 'plain');
    wait(3, 'gone', { version: '9.0.0', from: '2026-12-29' });
    Object.assign(list.entries[3], { status: 'retired' });
    expect(dueLine(list, TODAY)).toBe('No tested pin is due for review. The next date is 2026-12-29. Security fixes are waiting: urllib3 2.8.1 can be installed from 2026-12-29; demo-mcp 3.0.0 waits for a decision by a person.');
    expect(dueLine(list, '2026-12-29')).toMatch(/^2 tested pins are due.*urllib3 2\.8\.1 can be installed since 2026-12-29;/);
  });

  it('a held security fix is recorded with its version and day, an ordinary held update without', () => {
    const review = (record: object, decision: object) => applyReview({
      list: { entries: [entry({ checked: { on: '2026-12-01', by: 'x', evidence: [] } })] },
      detected: { today: TODAY, records: [{ id: 'demo', ok: true, newer: true, pinned: '1.0.0', latest: '1.0.1', alerts: [], evidence: [], ...record }] },
      decisions: { decisions: [{ id: 'demo', decision: 'hold for review', reason: 'too young', ...decision }] },
    }).list.entries[0].putOff.securityFix;
    expect(review({ securityFix: true }, { waitUntil: '2026-12-29' })).toEqual({ version: '1.0.1', from: '2026-12-29' });
    expect(review({ alerts: ['security: 1.0.1 fixes CVE-2026-1'] }, {})).toEqual({ version: '1.0.1' });
    expect(review({}, { waitUntil: '2026-12-29' })).toBeUndefined();
    expect(review({ alerts: ['security: a harmless line'] }, { securityFix: false })).toBeUndefined();
    expect(review({ securityFix: true, newer: false }, {})).toBeUndefined();
  });
});

describe('security fixes that only the release notes name (PyYAML 6.0.5, 2026-12-25)', () => {
  const NOTES = 'https://api.github.com/repos/demo/demo/releases';
  const registry = { 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'], '1.0.1': ['2026-11-01'], '1.0.2': ['2026-12-20'] }, '1.0.2') };
  const notes = (...releases: [string, string][]) => ({ ...registry, ...NO_ADVISORY, [NOTES]: releases.map(([tag_name, body]) => ({ tag_name, body })) });

  it('takes a named CVE or advisory in a later release as a security matter, also when the release is still too young', async () => {
    for (const [tag, id] of [['v1.0.1', 'CVE-2026-142207'], ['1.0.2', 'GHSA-aaaa-bbbb-cccc'], ['demo@1.0.2', 'CVE-2026-1000']] as const) {
      const record = await one(entry(), notes([tag, `Limit parsing. (${id})`]));
      expect(record, tag).toMatchObject({ ok: true, need: 'security' });
      expect(record.alerts.join()).toContain(id);
    }
  });

  it('sends plain words about security to a reader too', async () => {
    const record = await one(entry(), notes(['v1.0.1', '- fix a prototype pollution in merge']));
    expect(record.need).toBe('security');
    expect(record.alerts.join()).toMatch(/1\.0\.1.*prototype pollution/);
  });

  it('leaves out the pinned release, older ones and other packages of the same repository', async () => {
    const record = await one(entry(), notes(['v1.0.0', 'CVE-2026-1'], ['v0.9.0', 'security'], ['@demo/other@3.0.0', 'CVE-2026-2'], ['v1.0.1', 'Faster start.']));
    expect(record).toMatchObject({ ok: true, need: 'routine', alerts: [], securityFix: false });
    expect(record.facts.read.join()).toMatch(/release notes .*1/);
  });

  it('says when there are no notes, and a limit is an incomplete read', async () => {
    const none = await one(entry(), notes());
    expect(none.facts.unread.join()).toMatch(/no release notes/);
    const limited = await one(entry(), { ...notes(), [NOTES]: new Error('403 from api.github.com') });
    expect(limited).toMatchObject({ ok: false, need: null });
    expect(limited.problem).toMatch(/release notes/);
  });

  it('asks for no notes when nothing newer is out', async () => {
    const record = await one(entry(), { ...NO_ADVISORY, [NOTES]: new Error('403'), 'https://registry.npmjs.org/demo': npmDocument({ '1.0.0': ['2026-10-01'] }, '1.0.0') });
    expect(record).toMatchObject({ ok: true, need: null });
  });
});
