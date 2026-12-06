// Plan 053: the wheel store of the Python tier. The pure parts (wheel names, listings, URL checks, the choice of a wheel) and the
// downloader with its no-progress rule. Fake dependencies and a fake clock only: nothing here reaches a network or waits.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as ws from '../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs';
import * as convert from '../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs';
import { fakeClock, scriptedBody, useDir } from '../fixtures/creative-tech-triage/helpers.mjs';

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const MIN = 60 * 1000;
const H = 'a'.repeat(64), OTHER = 'b'.repeat(64);

test('constants: the idle limit, the attempt limit and the size caps are ours, and each host is named once', () => {
  assert.equal(ws.IDLE_MS, 5 * MIN);
  assert.equal(ws.ATTEMPT_MS, 8 * 60 * MIN);
  assert.equal(ws.FALLBACK_MAX_BYTES, 4 * 1024 ** 3);
  assert.equal(ws.LISTING_MAX_BYTES, 32 * 1024 * 1024);
  assert.equal(ws.PYPI_LISTING, 'https://pypi.org/simple');
  assert.equal(ws.PYPI_FILES, 'https://files.pythonhosted.org');
  assert.equal(ws.PYTORCH_FILES, 'https://download-r2.pytorch.org');
});

// ------------------------------------------------------------------------------------------------ names

test('parseWheelName reads a wheel name into its parts', () => {
  assert.deepEqual(ws.parseWheelName('torch-2.14.1+cu126-cp310-cp310-win_amd64.whl'),
    { name: 'torch', version: '2.14.1+cu126', pythonTags: ['cp310'], abiTags: ['cp310'], platformTags: ['win_amd64'] });
  assert.deepEqual(ws.parseWheelName('numpy-1.22.3-cp310-cp310-manylinux_2_17_x86_64.manylinux2014_x86_64.whl'),
    { name: 'numpy', version: '1.22.3', pythonTags: ['cp310'], abiTags: ['cp310'], platformTags: ['manylinux_2_17_x86_64', 'manylinux2014_x86_64'] });
  assert.deepEqual(ws.parseWheelName('six-1.16.0-py2.py3-none-any.whl'),
    { name: 'six', version: '1.16.0', pythonTags: ['py2', 'py3'], abiTags: ['none'], platformTags: ['any'] });
  assert.equal(ws.parseWheelName('pkg-1.0-1-py3-none-any.whl')?.version, '1.0', 'a build tag is allowed');
  assert.equal(ws.parseWheelName('typing_extensions-4.9.0-py3-none-any.whl')?.name, 'typing_extensions');
  assert.equal(ws.parseWheelName('a.b_c-1.0-py3-none-any.whl')?.name, 'a.b_c');
});

for (const [label, name] of [
  ['a slash', 'a/b-1.0-py3-none-any.whl'], ['a backslash', 'a\\b-1.0-py3-none-any.whl'], ['a parent folder', '../x-1.0-py3-none-any.whl'],
  ['a double dot inside', 'a..b-1.0-py3-none-any.whl'], ['a colon', 'a:b-1.0-py3-none-any.whl'], ['a stream name', 'x-1.0-py3-none-any.whl:evil'],
  ['a NUL', 'x\0-1.0-py3-none-any.whl'], ['a control character', 'x\u0001-1.0-py3-none-any.whl'], ['a newline', 'x\n-1.0-py3-none-any.whl'],
  ['a device name CON', 'CON-1.0-py3-none-any.whl'], ['a device name in lower case', 'nul-1.0-py3-none-any.whl'],
  ['a device name COM1', 'COM1-1.0-py3-none-any.whl'], ['a device name LPT9', 'lpt9-1.0-py3-none-any.whl'],
  ['a device name before the first dot', 'aux.x-1.0-py3-none-any.whl'], ['a device name with an extension', 'prn.txt-1.0-py3-none-any.whl'],
  ['a tar.gz suffix', 'x-1.0-py3-none-any.tar.gz'], ['a part suffix', 'x-1.0-py3-none-any.whl.part'], ['a missing tag', 'x-1.0-py3-none.whl'],
  ['an empty name', ''], ['a name over 255 characters', 'x'.repeat(250) + '-1.0-py3-none-any.whl'], ['a space', 'x y-1.0-py3-none-any.whl'],
  ['a leading dash', '-x-1.0-py3-none-any.whl'],
]) test('parseWheelName refuses ' + label, () => assert.equal(ws.parseWheelName(name), null, JSON.stringify(name)));
test('parseWheelName refuses what is not a string', () => { for (const v of [undefined, null, 5, {}, []]) assert.equal(ws.parseWheelName(v), null); });

test('normalizeName lowers the case and folds runs of dash, underscore and dot (PEP 503)', () => {
  assert.equal(ws.normalizeName('Torch_Vision.X--y'), 'torch-vision-x-y');
  assert.equal(ws.normalizeName('typing_extensions'), 'typing-extensions');
  assert.equal(ws.normalizeName('torch'), 'torch');
});

// ------------------------------------------------------------------------------------------------ listings

test('parseListing reads a PEP 691 JSON listing: hash, size, yanked, and URLs resolved against the listing', () => {
  const listing = 'https://pypi.org/simple/example/';
  const body = JSON.stringify({ meta: { 'api-version': '1.0' }, name: 'example', files: [
    { filename: 'example-1.0-py3-none-any.whl', url: 'https://files.pythonhosted.org/packages/ab/example-1.0-py3-none-any.whl#sha256=' + OTHER, hashes: { sha256: H }, size: 1234 },
    { filename: 'example-0.9-py3-none-any.whl', url: '../../packages/example-0.9-py3-none-any.whl', hashes: { sha256: H }, yanked: 'broken' },
    { filename: 'example-0.8-py3-none-any.whl', url: 'https://files.pythonhosted.org/packages/example-0.8-py3-none-any.whl', hashes: {} },
    { filename: 5, url: 'https://files.pythonhosted.org/x' }, { url: 'https://files.pythonhosted.org/x' }, { filename: 'no-url-1.0-py3-none-any.whl' }, null, 7,
  ] });
  const files = ws.parseListing(Buffer.from(body), listing);
  assert.deepEqual(files.map(f => f.filename), ['example-1.0-py3-none-any.whl', 'example-0.9-py3-none-any.whl', 'example-0.8-py3-none-any.whl']);
  assert.deepEqual([files[0].url, files[0].sha256, files[0].size, Boolean(files[0].yanked)],
    ['https://files.pythonhosted.org/packages/ab/example-1.0-py3-none-any.whl', H, 1234, false]);
  assert.equal(files[1].url, new URL('../../packages/example-0.9-py3-none-any.whl', listing).href);
  assert.equal(files[1].yanked, true);
  assert.deepEqual([files[2].sha256, files[2].size], [null, null]);
});

test('parseListing reads a PEP 503 HTML listing: the link text is the file name, the hash comes from the fragment', () => {
  const listing = 'https://download.pytorch.org/whl/cu126/torch/';
  const html = [
    '<!DOCTYPE html><html><body>',
    `<a href="https://download-r2.pytorch.org/whl/cu126/torch-2.14.1%2Bcu126-cp310-cp310-win_amd64.whl#sha256=${H}">torch-2.14.1+cu126-cp310-cp310-win_amd64.whl</a><br/>`,
    `<a href="../x/ex-1.0-py3-none-any.whl#sha256=${OTHER}" data-requires-python="&gt;=3.8">ex-1.0-py3-none-any.whl</a><br/>`,
    '<a href="nohash.whl">nohash-1.0-py3-none-any.whl</a>',
    '<a href="https://h.test/a">a&amp;b-1.0-py3-none-any.whl</a>',
    '<a href="broken',
    '<a>no href</a>',
    '</body></html>',
  ].join('\n');
  const files = ws.parseListing(Buffer.from(html), listing);
  assert.deepEqual(files.map(f => f.filename), ['torch-2.14.1+cu126-cp310-cp310-win_amd64.whl', 'ex-1.0-py3-none-any.whl', 'nohash-1.0-py3-none-any.whl', 'a&b-1.0-py3-none-any.whl']);
  assert.deepEqual([files[0].url, files[0].sha256, files[0].size],
    ['https://download-r2.pytorch.org/whl/cu126/torch-2.14.1%2Bcu126-cp310-cp310-win_amd64.whl', H, null]);
  assert.equal(files[1].url, new URL('../x/ex-1.0-py3-none-any.whl', listing).href);
  assert.equal(files[1].sha256, OTHER);
  assert.equal(files[2].sha256, null);
  for (const f of files) assert.ok(!f.url.includes('#'), 'the URL carries no fragment');
});

test('parseListing takes the href of a real index link whatever the attribute order and ignores the other attributes', () => {
  const listing = 'https://download.pytorch.org/whl/cu126/torch/';
  const file = 'torch-2.14.1%2Bcu126-cp310-cp310-win_amd64.whl';
  const html = [
    `<a href="https://download-r2.pytorch.org/whl/cu126/${file}#sha256=${H}" data-dist-info-metadata="sha256=${OTHER}" data-core-metadata="sha256=${OTHER}" data-upload-time="2026-01-02T03:04:05.000000Z">torch-2.14.1+cu126-cp310-cp310-win_amd64.whl</a><br/>`,
    `<a data-requires-python=">=3.9" data-upload-time="2026-01-02T03:04:05Z" data-core-metadata="true" href='https://download-r2.pytorch.org/whl/cu126/other-1.0-py3-none-any.whl#sha256=${OTHER}'>other-1.0-py3-none-any.whl</a><br/>`,
    '<a data-href="https://evil.test/x.whl" href="https://download-r2.pytorch.org/whl/cu126/third-1.0-py3-none-any.whl">third-1.0-py3-none-any.whl</a>',
  ].join('\n');
  const files = ws.parseListing(Buffer.from(html), listing);
  assert.deepEqual(files.map(f => [f.filename, f.url, f.sha256]), [
    ['torch-2.14.1+cu126-cp310-cp310-win_amd64.whl', 'https://download-r2.pytorch.org/whl/cu126/' + file, H],
    ['other-1.0-py3-none-any.whl', 'https://download-r2.pytorch.org/whl/cu126/other-1.0-py3-none-any.whl', OTHER],
    ['third-1.0-py3-none-any.whl', 'https://download-r2.pytorch.org/whl/cu126/third-1.0-py3-none-any.whl', null],
  ]);
});

test('parseListing never throws: garbage, a cut-off JSON and an empty body give an empty list', () => {
  for (const body of ['', '   ', '{"files": [', '{', 'not a listing at all', '<html></html>', '{"files": "x"}', '[]']) {
    assert.deepEqual(ws.parseListing(Buffer.from(body), 'https://pypi.org/simple/x/'), [], JSON.stringify(body));
  }
});

// ------------------------------------------------------------------------------------------------ file URLs

test('checkFileUrl accepts a plain https URL on the allowed origin whose last segment is the file name', () => {
  const origin = 'https://files.pythonhosted.org';
  assert.equal(ws.checkFileUrl('https://files.pythonhosted.org/packages/ab/cd/example-1.0-py3-none-any.whl', 'example-1.0-py3-none-any.whl', origin), null);
  assert.equal(ws.checkFileUrl('https://download-r2.pytorch.org/whl/cu126/torch-2.14.1%2Bcu126-cp310-cp310-win_amd64.whl',
    'torch-2.14.1+cu126-cp310-cp310-win_amd64.whl', 'https://download-r2.pytorch.org'), null);
});

test('checkFileUrl refuses another host (naming it), http, credentials, a query, a wrong name and a bad URL', () => {
  const origin = 'https://files.pythonhosted.org', name = 'example-1.0-py3-none-any.whl';
  assert.match(ws.checkFileUrl('https://evil.test/packages/' + name, name, origin), /wheel URL host evil\.test is not allowed/);
  assert.match(ws.checkFileUrl('https://download.pytorch.org/whl/' + name, name, origin), /wheel URL host download\.pytorch\.org is not allowed/);
  for (const url of [
    'http://files.pythonhosted.org/packages/' + name, 'https://user:pw@files.pythonhosted.org/packages/' + name,
    'https://user@files.pythonhosted.org/packages/' + name, 'https://files.pythonhosted.org/packages/' + name + '?x=1',
    'https://files.pythonhosted.org/packages/other-1.0-py3-none-any.whl', 'https://files.pythonhosted.org/packages/' + name + '/', 'ftp://files.pythonhosted.org/' + name,
    'not a url', '',
  ]) assert.equal(typeof ws.checkFileUrl(url, name, origin), 'string', url);
});

// ------------------------------------------------------------------------------------------------ the choice of a wheel

const LINUX = { python: '3.10', os: 'linux', arch: 'x86_64' }, WINDOWS = { python: '3.10', os: 'windows', arch: 'x86_64' };
const row = { name: 'pkg', version: '1.0', sha256: [H] };
const file = (filename, extra = {}) => ({ filename, url: 'https://files.pythonhosted.org/packages/' + filename, sha256: H, size: 10, yanked: false, ...extra });
const pick = (names, target = WINDOWS, r = row) => ws.selectWheel(names.map(n => typeof n === 'string' ? file(n) : n), r, target);
const NO_FIT = /no wheel of pkg 1\.0 in the listing fits (windows|linux)-x86_64 Python 3\.10 with a hash from the lock/;

test('selectWheel ranks: cp310-cp310 beats abi3 beats py3-none-platform beats py3-none-any', () => {
  const exact = 'pkg-1.0-cp310-cp310-win_amd64.whl', abi3 = 'pkg-1.0-cp39-abi3-win_amd64.whl', plat = 'pkg-1.0-py3-none-win_amd64.whl', any = 'pkg-1.0-py3-none-any.whl';
  assert.equal(pick([any, plat, abi3, exact]).file.filename, exact);
  assert.equal(pick([any, plat, abi3]).file.filename, abi3);
  assert.equal(pick([any, plat]).file.filename, plat);
  assert.equal(pick([any]).file.filename, any);
  assert.equal(pick(['pkg-1.0-cp310-none-win_amd64.whl', any]).file.filename, 'pkg-1.0-cp310-none-win_amd64.whl', 'cp310-none-platform is rank 2');
  assert.equal(pick(['pkg-1.0-py310-none-win_amd64.whl', any]).file.filename, 'pkg-1.0-py310-none-win_amd64.whl');
  assert.equal(pick(['pkg-1.0-py2.py3-none-any.whl']).file.filename, 'pkg-1.0-py2.py3-none-any.whl', 'a split python tag fits when one part does');
  assert.equal(pick(['pkg-1.0-py310-none-any.whl']).file.filename, 'pkg-1.0-py310-none-any.whl');
});

test('selectWheel prefers a higher abi3 minor that still fits, and never one above the target', () => {
  assert.equal(pick(['pkg-1.0-cp38-abi3-win_amd64.whl', 'pkg-1.0-cp39-abi3-win_amd64.whl']).file.filename, 'pkg-1.0-cp39-abi3-win_amd64.whl');
  assert.equal(pick(['pkg-1.0-cp310-abi3-win_amd64.whl', 'pkg-1.0-cp37-abi3-win_amd64.whl']).file.filename, 'pkg-1.0-cp310-abi3-win_amd64.whl');
  assert.match(pick(['pkg-1.0-cp311-abi3-win_amd64.whl']).error, NO_FIT);
  assert.equal(pick(['pkg-1.0-cp311-abi3-win_amd64.whl', 'pkg-1.0-cp39-abi3-win_amd64.whl']).file.filename, 'pkg-1.0-cp39-abi3-win_amd64.whl');
});

test('selectWheel takes the Python minor from the target', () => {
  const target = { ...WINDOWS, python: '3.12' };
  assert.equal(pick(['pkg-1.0-cp310-cp310-win_amd64.whl', 'pkg-1.0-cp312-cp312-win_amd64.whl'], target).file.filename, 'pkg-1.0-cp312-cp312-win_amd64.whl');
  assert.match(pick(['pkg-1.0-cp310-cp310-win_amd64.whl'], target).error, /Python 3\.12/);
});

test('selectWheel on Linux: manylinux of any tag form fits, a name with several platform tags fits through any one of them', () => {
  for (const tag of ['manylinux1_x86_64', 'manylinux2010_x86_64', 'manylinux2014_x86_64', 'manylinux_2_17_x86_64', 'manylinux_2_28_x86_64']) {
    assert.equal(pick(['pkg-1.0-cp310-cp310-' + tag + '.whl'], LINUX).file.filename, 'pkg-1.0-cp310-cp310-' + tag + '.whl', tag);
  }
  const multi = 'pkg-1.0-cp310-cp310-manylinux_2_17_x86_64.manylinux2014_x86_64.whl';
  assert.equal(pick([multi], LINUX).file.filename, multi);
  assert.match(pick([multi], WINDOWS).error, NO_FIT);
  assert.equal(pick(['pkg-1.0-cp310-cp310-musllinux_1_1_x86_64.manylinux_2_17_x86_64.whl'], LINUX).file.filename, 'pkg-1.0-cp310-cp310-musllinux_1_1_x86_64.manylinux_2_17_x86_64.whl');
});

test('selectWheel among equals takes the oldest manylinux, then the file name order, whatever the listing order', () => {
  const m = tag => 'pkg-1.0-cp310-cp310-' + tag + '.whl';
  assert.equal(pick([m('manylinux_2_28_x86_64'), m('manylinux2014_x86_64')], LINUX).file.filename, m('manylinux2014_x86_64'));
  assert.equal(pick([m('manylinux2014_x86_64'), m('manylinux1_x86_64'), m('manylinux2010_x86_64')], LINUX).file.filename, m('manylinux1_x86_64'));
  assert.equal(pick([m('manylinux_2_17_x86_64.manylinux2014_x86_64'), m('manylinux_2_12_x86_64')], LINUX).file.filename, m('manylinux_2_12_x86_64'));
  assert.equal(pick([m('manylinux_2_28_x86_64.manylinux2010_x86_64'), m('manylinux2014_x86_64')], LINUX).file.filename, m('manylinux_2_28_x86_64.manylinux2010_x86_64'),
    'a file is judged by its oldest fitting tag (2.12 here)');
  // equal glibc (2.17): the plain string compare of the file names decides
  const a = m('manylinux2014_x86_64'), b = m('manylinux_2_17_x86_64');
  assert.equal(pick([a, b], LINUX).file.filename, a);
  assert.equal(pick([b, a], LINUX).file.filename, a);
  // a better rank beats an older glibc
  assert.equal(pick([m('manylinux1_x86_64').replace('cp310-cp310', 'py3-none'), m('manylinux_2_28_x86_64')], LINUX).file.filename, m('manylinux_2_28_x86_64'));
});

test('selectWheel never takes musllinux, linux_x86_64, win32, win_arm64, another architecture or another system', () => {
  for (const [target, names] of [
    [LINUX, ['pkg-1.0-cp310-cp310-musllinux_1_2_x86_64.whl', 'pkg-1.0-cp310-cp310-linux_x86_64.whl', 'pkg-1.0-cp310-cp310-manylinux_2_17_aarch64.whl',
      'pkg-1.0-cp310-cp310-win_amd64.whl', 'pkg-1.0-cp310-cp310-macosx_11_0_arm64.whl', 'pkg-1.0-cp310-cp310-manylinux_2_17_i686.whl']],
    [WINDOWS, ['pkg-1.0-cp310-cp310-win32.whl', 'pkg-1.0-cp310-cp310-win_arm64.whl', 'pkg-1.0-cp310-cp310-manylinux_2_17_x86_64.whl', 'pkg-1.0-cp310-cp310-linux_x86_64.whl']],
  ]) for (const name of names) assert.match(pick([name], target).error, NO_FIT, name);
  // `any` fits only the pure-Python ranks
  assert.match(pick(['pkg-1.0-cp310-cp310-any.whl']).error, NO_FIT);
});

test('selectWheel needs a listed hash that the lock has; a yanked file, or one of another name or version, is never chosen', () => {
  assert.match(pick([file('pkg-1.0-py3-none-any.whl', { sha256: OTHER })]).error, NO_FIT);
  assert.match(pick([file('pkg-1.0-py3-none-any.whl', { sha256: null })]).error, NO_FIT);
  assert.equal(pick([file('pkg-1.0-py3-none-any.whl', { sha256: H.toUpperCase() })]).file.filename, 'pkg-1.0-py3-none-any.whl', 'the compare is on lower case');
  assert.match(pick([file('pkg-1.0-py3-none-any.whl', { yanked: true })]).error, NO_FIT);
  assert.match(pick([file('pkg-1.0-py3-none-any.whl', { yanked: 'broken' })]).error, NO_FIT);
  assert.match(pick(['other-1.0-py3-none-any.whl']).error, NO_FIT);
  assert.match(pick(['pkg-2.0-py3-none-any.whl']).error, NO_FIT);
  assert.match(pick(['CON-1.0-py3-none-any.whl'], WINDOWS, { name: 'con', version: '1.0', sha256: [H] }).error, /no wheel of con 1\.0/);
  // a good file is chosen over a yanked or unhashed one
  assert.equal(pick([file('pkg-1.0-cp310-cp310-win_amd64.whl', { yanked: true }), file('pkg-1.0-cp310-cp310-win_amd64.whl', { sha256: OTHER }), 'pkg-1.0-py3-none-any.whl']).file.filename, 'pkg-1.0-py3-none-any.whl');
  // any of several lock hashes will do
  assert.equal(pick([file('pkg-1.0-py3-none-any.whl', { sha256: OTHER })], WINDOWS, { ...row, sha256: [H, OTHER] }).file.filename, 'pkg-1.0-py3-none-any.whl');
});

test('selectWheel matches the name by PEP 503 and the version as written, including a local version', () => {
  const torch = { name: 'torch', version: '2.14.1+cu126', sha256: [H] };
  assert.equal(pick(['torch-2.14.1+cu126-cp310-cp310-win_amd64.whl'], WINDOWS, torch).file.filename, 'torch-2.14.1+cu126-cp310-cp310-win_amd64.whl');
  assert.match(pick(['torch-2.14.1+cu130-cp310-cp310-win_amd64.whl'], WINDOWS, torch).error, /no wheel of torch 2\.14\.1\+cu126/);
  assert.match(pick(['torch-2.14.1-cp310-cp310-win_amd64.whl'], WINDOWS, torch).error, /no wheel of torch/);
  assert.equal(pick(['typing_extensions-4.9.0-py3-none-any.whl'], WINDOWS, { name: 'Typing-Extensions', version: '4.9.0', sha256: [H] }).file.filename, 'typing_extensions-4.9.0-py3-none-any.whl');
});

test('selectWheel on an empty listing gives the error, and a tie is never a refusal', () => {
  assert.match(pick([]).error, NO_FIT);
  const two = ws.selectWheel([file('pkg-1.0-py3-none-any.whl', { url: 'https://files.pythonhosted.org/a/pkg-1.0-py3-none-any.whl' }),
    file('pkg-1.0-py3-none-any.whl', { url: 'https://files.pythonhosted.org/b/pkg-1.0-py3-none-any.whl' })], row, WINDOWS);
  assert.equal(two.file.filename, 'pkg-1.0-py3-none-any.whl');
  assert.equal(two.error, undefined);
});

// ------------------------------------------------------------------------------------------------ the downloader

/** A setTimer for the fake clock: a retry wait (2, 8 or 30 seconds) fires at once, the idle timers only when the clock is advanced. */
const autoWaits = clock => (fn, ms) => {
  const handle = clock.setTimer(fn, ms);
  if ([2000, 8000, 30000].includes(ms)) queueMicrotask(() => clock.advance(ms));
  return handle;
};
function rig(t, steps, over = {}, { deadlineIn = ws.ATTEMPT_MS } = {}) {
  const dir = useDir(t), clock = fakeClock(), fetches = [];
  const deps = {
    now: clock.now, setTimer: autoWaits(clock), clearTimer: clock.clearTimer, writeErr: () => {},
    openNew: file => { const fd = fs.openSync(file, 'wx', 0o600); return { write: b => fs.writeSync(fd, b), close: () => fs.closeSync(fd) }; },
    rename: (a, b) => fs.renameSync(a, b), unlink: file => fs.unlinkSync(file),
    fetchStream: async (url, { signal }) => { fetches.push({ url, signal }); return { status: 200, body: scriptedBody(clock, steps) }; },
    ...over,
  };
  const part = path.join(dir, 'w-1.0-py3-none-any.whl.part'), final = path.join(dir, 'w-1.0-py3-none-any.whl');
  const run = (extra = {}) => ws.downloadWheel({ url: 'https://files.pythonhosted.org/packages/w-1.0-py3-none-any.whl', part, final, sha256: sha(Buffer.concat(steps.map(s => s.bytes))),
    size: Buffer.concat(steps.map(s => s.bytes)).length, maxBytes: 1024, deadlineAt: clock.t + deadlineIn, deps, ...extra });
  return { dir, clock, deps, fetches, part, final, run };
}
const step = (text, after = 0) => ({ after, bytes: Buffer.from(text) });
const rejected = async promise => { try { await promise; } catch (e) { return e; } assert.fail('expected a rejection'); };

test('downloadWheel streams to a part file, hashes as it goes and renames to the final name', async t => {
  const r = rig(t, [step('one '), step('two '), step('three')]);
  const out = await r.run();
  assert.equal(fs.readFileSync(r.final, 'utf8'), 'one two three');
  assert.equal(fs.existsSync(r.part), false);
  assert.deepEqual([out?.bytes, out?.sha256], [13, sha(Buffer.from('one two three'))]);
  assert.equal(r.fetches.length, 1);
  assert.ok(r.fetches[0].signal instanceof AbortSignal, 'the fetch gets an abort signal');
  assert.equal(r.clock.live(), 0, 'every idle timer is cleared');
});

test('downloadWheel: each read is raced against min(5 minutes, the time left to the deadline)', async t => {
  const far = rig(t, [step('ab')]);
  await far.run();
  assert.equal(far.clock.timers[0].at - Date.parse('2026-11-29T12:00:00Z'), ws.IDLE_MS);
  const near = rig(t, [step('ab')], {}, { deadlineIn: 1500 });
  await near.run();
  assert.equal(near.clock.timers[0].at - Date.parse('2026-11-29T12:00:00Z'), 1500);
});

test('downloadWheel: a slow download that keeps sending bytes (one chunk a minute for 40 minutes) is not stopped', async t => {
  const steps = Array.from({ length: 40 }, (_, i) => step(String.fromCharCode(97 + (i % 26)), MIN));
  const r = rig(t, steps);
  const start = r.clock.t;
  await r.run();
  assert.equal(r.clock.t - start, 40 * MIN);
  assert.equal(fs.statSync(r.final).size, 40);
  assert.equal(r.fetches[0].signal.aborted, false);
});

test('downloadWheel: no bytes for more than 5 minutes aborts, removes the part and stops with idle', async t => {
  const r = rig(t, [step('ab'), step('cd', 6 * MIN)]);
  const err = await rejected(r.run({ sha256: H, size: 4 }));
  assert.equal(err.stop, 'idle');
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(fs.existsSync(r.final), false);
  assert.equal(r.fetches[0].signal.aborted, true);
  assert.equal(r.clock.live(), 0);
});

test('downloadWheel: exactly 5 minutes between chunks is allowed, a stall before the first byte is not', async t => {
  const edge = rig(t, [step('ab'), step('cd', ws.IDLE_MS - 1)]);
  await edge.run();
  assert.equal(fs.readFileSync(edge.final, 'utf8'), 'abcd');
  const first = rig(t, [step('ab', 6 * MIN)]);
  assert.equal((await rejected(first.run({ sha256: H, size: 2 }))).stop, 'idle');
});

test('downloadWheel: the attempt deadline stops a download that never stalls, with cap', async t => {
  const steps = Array.from({ length: 130 }, () => step('x', 4 * MIN));
  const r = rig(t, steps), start = r.clock.t;
  const err = await rejected(r.run({ sha256: H, size: 130 }));
  assert.equal(err.stop, 'cap');
  assert.ok(r.clock.t - start >= ws.ATTEMPT_MS, 'stopped at 8 hours');
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(r.fetches[0].signal.aborted, true);
});

test('downloadWheel: a deadline already passed stops with cap, not idle', async t => {
  const r = rig(t, [step('ab', 1)], {}, { deadlineIn: 0 });
  assert.equal((await rejected(r.run({ sha256: H, size: 2 }))).stop, 'cap');
});

test('downloadWheel: more bytes than the listed size is a verification failure (exit 3); the part is removed and the fetch aborted', async t => {
  const r = rig(t, [step('abc'), step('de')]);
  const err = await rejected(r.run({ size: 4, sha256: sha(Buffer.from('abcde')) }));
  assert.equal(err.exit, 3);
  assert.match(err.message, /larger than its listed size/);
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(fs.existsSync(r.final), false);
  assert.equal(r.fetches[0].signal.aborted, true);
});

test('downloadWheel: with no listed size, more bytes than maxBytes is the same failure', async t => {
  const r = rig(t, [step('abc'), step('def')]);
  const err = await rejected(r.run({ size: null, maxBytes: 5, sha256: sha(Buffer.from('abcdef')) }));
  assert.equal(err.exit, 3);
  assert.match(err.message, /larger than/);
  assert.equal(fs.existsSync(r.part), false);
});

test('downloadWheel: fewer bytes than the listed size, or a wrong hash, is exit 3 and leaves no part and no final file', async t => {
  const short = rig(t, [step('abc')]);
  const e1 = await rejected(short.run({ size: 10, sha256: sha(Buffer.from('abc')) }));
  assert.equal(e1.exit, 3);
  const wrong = rig(t, [step('abc')]);
  const e2 = await rejected(wrong.run({ size: 3, sha256: H }));
  assert.equal(e2.exit, 3);
  for (const r of [short, wrong]) { assert.equal(fs.existsSync(r.part), false); assert.equal(fs.existsSync(r.final), false); }
});

test('downloadWheel: a status other than 200 is a network error (exit 4), not a verification failure', async t => {
  const r = rig(t, [], { fetchStream: async () => ({ status: 503, body: scriptedBody(fakeClock(), []) }) });
  const err = await rejected(r.run({ sha256: H, size: 1 }));
  assert.equal(err.exit, 4);
  assert.notEqual(err.exit, 3);
  assert.equal(fs.existsSync(r.part), false);
});

test('downloadWheel: a read that throws, or a fetch that throws, removes the part and is a network error (exit 4)', async t => {
  const clock = fakeClock();
  const broken = { [Symbol.asyncIterator]: () => { let n = 0; return { next: async () => { if (n++ === 0) return { done: false, value: Buffer.from('ab') }; throw new Error('connection reset'); }, return: async () => ({ done: true }) }; } };
  const r = rig(t, [], { fetchStream: async () => ({ status: 200, body: broken }), now: clock.now, setTimer: autoWaits(clock), clearTimer: clock.clearTimer });
  const err = await rejected(r.run({ sha256: H, size: 4, deadlineAt: clock.t + ws.ATTEMPT_MS }));
  assert.equal(err.exit, 4);
  assert.match(err.message, /connection reset/);
  assert.equal(fs.existsSync(r.part), false);
  const f = rig(t, [], { fetchStream: async () => { throw new Error('offline'); } });
  assert.equal((await rejected(f.run({ sha256: H, size: 1 }))).exit, 4);
});

test('downloadWheel creates the part exclusively: a part already there is never overwritten into the download', async t => {
  const r = rig(t, [step('ab')]);
  fs.writeFileSync(r.part, 'left by an unclean stop');
  await rejected(r.run());
  assert.equal(fs.existsSync(r.final), false);
});

test('makeFetchStream passes redirect: error and the abort signal, and gives back the status and the body', async () => {
  const seen = [];
  const fetchStream = convert.makeFetchStream(async (url, init) => { seen.push({ url, init }); return { status: 200, body: 'BODY' }; });
  const controller = new AbortController();
  const res = await fetchStream('https://files.pythonhosted.org/packages/a.whl', { signal: controller.signal });
  assert.equal(seen[0].url, 'https://files.pythonhosted.org/packages/a.whl');
  assert.equal(seen[0].init.redirect, 'error');
  assert.equal(seen[0].init.signal, controller.signal);
  assert.deepEqual(res, { status: 200, body: 'BODY' });
});

// ------------------------------------------------------------------------------------------------ Codex review 2

/** Fails after a short real wait instead of hanging when a promise never settles. */
const settlesSoon = (promise, ms = 1500) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('hung: never settled')), ms).unref())]);

test('fix 10: checkFileUrl refuses a bare ? and an empty-valued query, whatever the fragment', () => {
  const origin = 'https://files.pythonhosted.org', name = 'example-1.0-py3-none-any.whl';
  for (const url of ['https://files.pythonhosted.org/packages/' + name + '?', 'https://files.pythonhosted.org/packages/' + name + '?x=1', 'https://files.pythonhosted.org/packages/' + name + '?#frag']) {
    assert.match(String(ws.checkFileUrl(url, name, origin)), /query/, url);
  }
  assert.equal(ws.checkFileUrl('https://files.pythonhosted.org/packages/' + name + '#sha256=' + H, name, origin), null, 'a fragment alone is not a query');
});

test('fix 4: a deadline already passed stops with cap before any request is made, even with data ready at once', async t => {
  const r = rig(t, [step('ab')], {}, { deadlineIn: 0 });
  const err = await rejected(settlesSoon(r.run()));
  assert.equal(err.stop, 'cap');
  assert.equal(r.fetches.length, 0, 'no request');
  assert.equal(fs.existsSync(r.part), false);
});

test('fix 4: a fetch that never answers stops after 5 fake minutes (idle), and after the deadline when that comes first (cap)', async t => {
  const hang = (r) => { r.deps.fetchStream = async (url, { signal }) => { r.fetches.push({ url, signal }); r.clock.advance(ws.IDLE_MS); return new Promise(() => {}); }; };
  const a = rig(t, [step('ab')]), start = a.clock.t;
  hang(a);
  const err = await rejected(settlesSoon(a.run()));
  assert.equal(err.stop, 'idle');
  assert.equal(a.clock.t - start, ws.IDLE_MS);
  assert.equal(a.fetches[0].signal.aborted, true);
  assert.equal(fs.existsSync(a.part), false);
  const b = rig(t, [step('ab')], {}, { deadlineIn: 2 * MIN });
  hang(b);
  assert.equal((await rejected(settlesSoon(b.run()))).stop, 'cap');
});

test('fix 4: empty chunks do not reset the idle window: an empty chunk every minute for 6 minutes is an idle stop', async t => {
  const steps = [...Array.from({ length: 7 }, () => step('', MIN)), step('ab')];
  const r = rig(t, steps), start = r.clock.t;
  const err = await rejected(settlesSoon(r.run({ sha256: H, size: 2 })));
  assert.equal(err.stop, 'idle');
  assert.equal(r.clock.t - start, 5 * MIN, 'five minutes after the start of the request');
  assert.equal(fs.existsSync(r.part), false);
  // data in between keeps the window alive; an empty chunk in between does not hurt
  const ok = rig(t, [step('a', 4 * MIN), step('', MIN), step('b', 3 * MIN), step('', MIN), step('c', 3 * MIN)]);
  await settlesSoon(ok.run());
  assert.equal(fs.readFileSync(ok.final, 'utf8'), 'abc');
});

test('fix 5: an iterator whose return() never settles still gives the stop at once and leaves no part', async t => {
  const r = rig(t, []);
  r.deps.fetchStream = async (url, { signal }) => {
    r.fetches.push({ url, signal });
    return { status: 200, body: { [Symbol.asyncIterator]: () => ({ next: () => { r.clock.advance(ws.IDLE_MS); return new Promise(() => {}); }, return: () => new Promise(() => {}) }) } };
  };
  const err = await rejected(settlesSoon(r.run({ sha256: H, size: 1 })));
  assert.equal(err.stop, 'idle');
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(r.fetches[0].signal.aborted, true);
});

test('fix 5: a return() that rejects is not an unhandled rejection and does not change the stop', async t => {
  const r = rig(t, []);
  r.deps.fetchStream = async () => ({ status: 200, body: { [Symbol.asyncIterator]: () => ({ next: () => { r.clock.advance(ws.IDLE_MS); return new Promise(() => {}); }, return: () => Promise.reject(new Error('cancel failed')) }) } });
  assert.equal((await rejected(settlesSoon(r.run({ sha256: H, size: 1 })))).stop, 'idle');
  await new Promise(resolve => setImmediate(resolve));
});

test('fix 6: a write that reports fewer bytes than the chunk is a failure (exit 4); the part is removed', async t => {
  const r = rig(t, [step('abcd')], {
    openNew: file => { const fd = fs.openSync(file, 'wx', 0o600); return { write: b => { fs.writeSync(fd, b, 0, b.length - 1); return b.length - 1; }, close: () => fs.closeSync(fd) }; },
  });
  const err = await rejected(r.run());
  assert.equal(err.exit, 4);
  assert.match(err.message, /short write|write/i);
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(fs.existsSync(r.final), false);
});

test('fix 6: the default openNew writes the whole chunk even when writeSync takes only a part of it', () => {
  const written = [];
  const fakeFs = { openSync: () => 7, writeSync: (fd, buf, offset) => { const n = Math.min(3, buf.length - offset); written.push(Buffer.from(buf.subarray(offset, offset + n))); return n; }, closeSync: () => {} };
  const out = convert.makeOpenNew(fakeFs)('whatever.part');
  const n = out.write(Buffer.from('0123456789'));
  assert.equal(Buffer.concat(written).toString(), '0123456789');
  assert.equal(n, 10);
  const stuck = convert.makeOpenNew({ ...fakeFs, writeSync: () => 0 })('x.part');
  assert.throws(() => stuck.write(Buffer.from('abc')));
});

test('fix 3: recheck is called right before the part is opened and right before the rename', async t => {
  const events = [];
  const r = rig(t, [step('ab')], {
    openNew: file => { events.push('open'); const fd = fs.openSync(file, 'wx', 0o600); return { write: b => fs.writeSync(fd, b), close: () => fs.closeSync(fd) }; },
    rename: (a, b) => { events.push('rename'); fs.renameSync(a, b); },
  });
  await r.run({ recheck: () => events.push('recheck') });
  assert.deepEqual(events, ['recheck', 'open', 'recheck', 'rename']);
  const bad = rig(t, [step('ab')]);
  const err = await rejected(bad.run({ recheck: () => { if (fs.existsSync(bad.part)) throw Object.assign(new Error('unsafe path'), { exit: 4 }); } }));
  assert.match(err.message, /unsafe path/);
  assert.equal(fs.existsSync(bad.final), false);
});

test('fix 3: when recheck fails the part is not deleted through the changed path', async t => {
  const r = rig(t, [step('ab')]);
  let calls = 0;
  const err = await rejected(r.run({ recheck: () => { if (++calls >= 2) throw Object.assign(new Error('unsafe path'), { exit: 4 }); } }));
  assert.equal(err.exit, 4);
  assert.equal(fs.existsSync(r.final), false);
  assert.equal(fs.existsSync(r.part), true, 'the unsafe path is not touched, so the part stays where it is');
});

// ------------------------------------------------------------------------------------------------ bounded retries per file
// Up to 3 tries per file with waits of 2 s then 8 s through the injected timer; the waits count toward the attempt deadline.

const WAITS = [2000, 8000, 30000];
/** A rig whose fetch answers from `answers` one per call (a function, or a status number, or an Error to reject with); retry waits fire at once on the fake clock. */
function retryRig(t, answers, text = 'one two', { deadlineIn = ws.ATTEMPT_MS, steps = null } = {}) {
  const clock = fakeClock(), lines = [], waits = [], fetches = [];
  const body = Buffer.from(text), script = steps ?? [{ after: 0, bytes: body }];
  const r = rig(t, script, {
    now: clock.now, clearTimer: clock.clearTimer, writeErr: line => lines.push(line),
    setTimer: (fn, ms) => {
      const handle = clock.setTimer(fn, ms);
      if (WAITS.includes(ms)) { waits.push(ms); queueMicrotask(() => clock.advance(ms)); }
      return handle;
    },
    fetchStream: async (url, { signal }) => {
      fetches.push({ url, signal });
      const next = answers[Math.min(fetches.length - 1, answers.length - 1)];
      if (next instanceof Error) throw next;
      if (typeof next === 'number') return { status: next, body: scriptedBody(clock, []) };
      return next(clock);
    },
  }, { deadlineIn });
  const full = Buffer.concat(script.map(s => s.bytes));
  const run = (extra = {}) => ws.downloadWheel({ url: 'https://files.pythonhosted.org/packages/w-1.0-py3-none-any.whl', part: r.part, final: r.final, sha256: sha(full),
    size: full.length, maxBytes: 1024, deadlineAt: clock.t + deadlineIn, deps: r.deps, ...extra });
  return { ...r, clock, lines, waits, fetches, run, body };
}
const good = text => clock => ({ status: 200, body: scriptedBody(clock, [{ after: 0, bytes: Buffer.from(text) }]) });
const resetThenOk = text => clock => ({ status: 200, body: {
  [Symbol.asyncIterator]: () => { let n = 0; return { next: async () => { if (n++ === 0) return { done: false, value: Buffer.from(text.slice(0, 3)) }; throw new Error('connection reset'); }, return: async () => ({ done: true }) }; } } });

test('retry a: a fetch that rejects once (fetch failed) and then answers keeps the file; one wait of 2 seconds, one line on stderr', async t => {
  const r = retryRig(t, [new TypeError('fetch failed'), good('one two')]);
  const out = await r.run();
  assert.equal(out.bytes, 7);
  assert.equal(fs.readFileSync(r.final, 'utf8'), 'one two');
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(r.fetches.length, 2);
  assert.deepEqual(r.waits, [2000]);
  assert.equal(r.lines.length, 1);
  assert.match(r.lines[0], /w-1\.0-py3-none-any\.whl/);
  assert.match(r.lines[0], /fetch failed/);
  assert.doesNotMatch(r.lines[0], /[\u0000-\u0008\u000b-\u001f\u007f]/);
});

test('retry b: a body that throws mid-stream once starts again from zero and is kept; the part is dropped before the retry', async t => {
  const r = retryRig(t, [resetThenOk('one two'), good('one two')]);
  await r.run();
  assert.equal(fs.readFileSync(r.final, 'utf8'), 'one two');
  assert.equal(r.fetches.length, 2);
  assert.equal(r.fetches[0].signal.aborted, true);
  assert.equal(r.fetches[1].signal.aborted, false, 'a new try has its own signal');
  assert.equal(fs.existsSync(r.part), false);
});

test('retry c: three rejections are exit 4 after 3 tries, with waits of 2 and 8 seconds, two lines, and no part left', async t => {
  const r = retryRig(t, [new TypeError('fetch failed')]);
  const err = await rejected(r.run());
  assert.equal(err.exit, 4);
  assert.match(err.message, /after 3 tries/);
  assert.match(err.message, /fetch failed/);
  assert.equal(r.fetches.length, 3);
  assert.deepEqual(r.waits, [2000, 8000]);
  assert.equal(r.lines.length, 2);
  assert.equal(fs.existsSync(r.part), false);
  assert.equal(fs.existsSync(r.final), false);
  assert.equal(r.clock.live(), 0);
});

test('retry d: a hash mismatch on the first try is exit 3 at once, with one request and no wait', async t => {
  const r = retryRig(t, [good('one two')]);
  const err = await rejected(r.run({ sha256: H }));
  assert.equal(err.exit, 3);
  assert.equal(r.fetches.length, 1);
  assert.deepEqual(r.waits, []);
  assert.doesNotMatch(err.message, /after \d+ tries/);
});

test('retry d2: a wrong size and a file larger than its limit are not retried either', async t => {
  const a = retryRig(t, [good('one two')]);
  assert.equal((await rejected(a.run({ size: 99 }))).exit, 3);
  assert.equal(a.fetches.length, 1);
  const b = retryRig(t, [good('one two')]);
  assert.equal((await rejected(b.run({ size: null, maxBytes: 3 }))).exit, 3);
  assert.equal(b.fetches.length, 1);
});

test('retry e: a 404 (and any other 4xx) is exit 4 at once with one request', async t => {
  for (const status of [404, 403, 400]) {
    const r = retryRig(t, [status]);
    const err = await rejected(r.run());
    assert.equal(err.exit, 4);
    assert.match(err.message, new RegExp('status ' + status));
    assert.equal(r.fetches.length, 1);
    assert.deepEqual(r.waits, []);
    assert.doesNotMatch(err.message, /after \d+ tries/);
  }
});

test('retry f: a wait that would end at or past the deadline is a cap stop and no further request is made', async t => {
  // the fetch fails 1 ms in, so the first wait would end 2001 ms after the start
  const failLate = clock => { clock.advance(1); throw new TypeError('fetch failed'); };
  for (const deadlineIn of [1500, 2001]) {
    const r = retryRig(t, [failLate], 'one two', { deadlineIn });
    const err = await rejected(r.run());
    assert.equal(err.stop, 'cap', 'deadline in ' + deadlineIn);
    assert.equal(r.fetches.length, 1);
    assert.deepEqual(r.waits, []);
    assert.equal(fs.existsSync(r.part), false);
  }
  const later = retryRig(t, [failLate], 'one two', { deadlineIn: 10002 });
  const err = await rejected(later.run());
  assert.equal(err.stop, 'cap', 'the second wait (8 s) would end past the deadline');
  assert.equal(later.fetches.length, 2);
  assert.deepEqual(later.waits, [2000]);
  const fits = retryRig(t, [failLate, good('one two')], 'one two', { deadlineIn: 2002 });
  await fits.run();
  assert.deepEqual(fits.waits, [2000], 'a wait that ends before the deadline is taken');
});

test('retry g: a 503 then a 200 is kept', async t => {
  const r = retryRig(t, [503, good('one two')]);
  await r.run();
  assert.equal(fs.readFileSync(r.final, 'utf8'), 'one two');
  assert.equal(r.fetches.length, 2);
  assert.match(r.lines[0], /503/);
});

test('retry h: a 429 then a 200 is kept', async t => {
  const r = retryRig(t, [429, good('one two')]);
  await r.run();
  assert.equal(fs.readFileSync(r.final, 'utf8'), 'one two');
  assert.match(r.lines[0], /429/);
});

test('retry h2: three 503 answers end as exit 4 after 3 tries', async t => {
  const r = retryRig(t, [503]);
  const err = await rejected(r.run());
  assert.equal(err.exit, 4);
  assert.match(err.message, /status 503/);
  assert.match(err.message, /after 3 tries/);
});

test('retry i: the idle stop is not retried', async t => {
  const r = retryRig(t, [clock => ({ status: 200, body: scriptedBody(clock, [{ after: 6 * MIN, bytes: Buffer.from('ab') }]) }), good('one two')]);
  const err = await rejected(r.run());
  assert.equal(err.stop, 'idle');
  assert.equal(r.fetches.length, 1);
  assert.deepEqual(r.waits, []);
});

test('retry j: a short write and a failed path recheck are not retried', async t => {
  const r = retryRig(t, [good('one two')]);
  r.deps.openNew = () => ({ write: () => 1, close: () => {} });
  const err = await rejected(r.run());
  assert.equal(err.exit, 4);
  assert.equal(r.fetches.length, 1);
  const c = retryRig(t, [good('one two')]);
  const e2 = await rejected(c.run({ recheck: () => { throw new Error('unsafe path in the run folder'); } }));
  assert.equal(e2.exit, 4);
  assert.equal(c.fetches.length, 1);
});

test('retry k: the wait list and the try count are constants', () => {
  assert.deepEqual(ws.RETRY_WAITS_MS, [2000, 8000, 30000]);
  assert.equal(ws.MAX_TRIES, 3);
});

test('retry l: when the part file cannot be reset (the path recheck throws, or unlink fails with more than ENOENT), the original error is final: exit 4, one request, no wait', async t => {
  const a = retryRig(t, [new TypeError('fetch failed')]);
  const e1 = await rejected(a.run({ recheck: () => { throw new Error('unsafe path in the run folder'); } }));
  assert.equal(e1.exit, 4);
  assert.match(e1.message, /fetch failed/);
  assert.doesNotMatch(e1.message, /after \d+ tries/);
  assert.equal(a.fetches.length, 1);
  assert.deepEqual(a.waits, []);
  const b = retryRig(t, [resetThenOk('one two'), good('one two')]);
  b.deps.unlink = () => { throw Object.assign(new Error('busy'), { code: 'EPERM' }); };
  const e2 = await rejected(b.run());
  assert.equal(e2.exit, 4);
  assert.match(e2.message, /connection reset/);
  assert.equal(b.fetches.length, 1);
  assert.deepEqual(b.waits, []);
  // a part that is already gone (ENOENT) is a clean reset: the retry goes on
  const c = retryRig(t, [resetThenOk('one two'), good('one two')]);
  const unlink = c.deps.unlink;
  c.deps.unlink = file => { unlink(file); throw Object.assign(new Error('gone'), { code: 'ENOENT' }); };
  await c.run();
  assert.equal(c.fetches.length, 2);
});

test('retry m: a last failure at or past the deadline is the cap stop, not "after 3 tries"', async t => {
  const failLate = clock => { clock.advance(1); throw new TypeError('fetch failed'); };
  const failPast = clock => { clock.t += 20; throw new TypeError('fetch failed'); };
  const r = retryRig(t, [failLate, failLate, failPast], 'one two', { deadlineIn: 10010 });
  const err = await rejected(r.run());
  assert.equal(err.stop, 'cap');
  assert.equal(r.fetches.length, 3);
  assert.doesNotMatch(String(err.message), /after 3 tries/);
});
