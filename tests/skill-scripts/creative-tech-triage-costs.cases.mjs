import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const stacks = path.resolve('registry/skills/creative-tech-triage/references/stacks');
const sound = path.join(stacks, 'sound.json');
const eleven = 'sound.b.elevenlabs';
const fish = 'sound.b.fish-audio';
const fakeKey = 'synthetic-balance-test-value';
const balance = ['balance', '--entry', eleven];
const options = ['options', '--sheet', sheetPath('nvidia-8'), '--stack', sound, '--need', 'speech', '--json'];

function readOnly(t, overrides = {}) {
  const writes = [];
  t.after(() => {
    assert.deepEqual(writes, []);
    assert.equal(fs.readFileSync(project, 'utf8'), before);
  });
  const cwd = useDir(t);
  const project = writeJson(cwd, 'media/project.json', { choice: 'B' });
  const before = fs.readFileSync(project, 'utf8');
  const { deps, calls } = makeDeps(cwd, overrides);
  for (const name of ['writeNew', 'rename', 'mkdir', 'unlink']) deps[name] = () => writes.push(name);
  return { deps, calls };
}

function question(run) {
  assert.equal(run.code, 0, run.err);
  const result = JSON.parse(run.out);
  return result.askUser.options.find(o => o.label.startsWith('B.')).description;
}

test('the dated reference has per-service sources, the Comfy Cloud card and the unread facts', () => {
  const page = fs.readFileSync('registry/skills/mcp-setup/references/media-providers.md', 'utf8');
  assert.match(page, /^## Comfy Cloud — hosted MCP$/m);
  const costs = page.split('## Dated costs (read 2026-12-01)')[1];
  assert.ok(costs);
  for (const url of ['elevenlabs.io/pricing/api', 'fish.audio/plan/', 'docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits',
    'kie.ai/suno-api', 'higgsfield.ai/blog/higgsfield-pricing-explained', 'kling.ai/document-api/pricing/base/video.md', 'comfy.org/pricing/']) {
    assert.ok(costs.includes('https://' + url), url);
  }
  assert.match(costs, /Not read/);
  assert.match(costs, /90 days/);
  assert.match(costs, /image-generation\/references\/providers.md/);
});

test('each shipped B has a dated cost or image price reference, and only ElevenLabs has a balance reader', () => {
  const readers = [];
  for (const modality of ['sound', 'image', 'video', '3d']) {
    const stack = readJson(path.join(stacks, modality + '.json'));
    for (const entry of stack.entries.filter(e => e.option === 'B')) {
      assert.match(entry.costNote, entry.server === 'image-gen' ? /providers\.md.*2026-11-29/ : /USD.*2026-12-01/);
      if (entry.balance) readers.push(entry.id);
    }
    if (['image', 'video'].includes(modality)) {
      const comfy = stack.entries.find(e => e.id === modality + '.b.comfy-cloud');
      assert.equal(comfy.label, 'Comfy Cloud');
      assert.match(comfy.connectStep, /https:\/\/cloud\.comfy\.org\/mcp/);
      assert.deepEqual(comfy.tasks, modality === 'image' ? ['image', 'image-edit'] : ['text-to-video', 'image-to-video']);
    }
  }
  assert.deepEqual(readers, [eleven]);
});

test('the question pairs each connected service with its own price and balance, including zero and missing balances', async t => {
  const { deps, calls } = readOnly(t);
  const args = [...options, '--connected', 'elevenlabs,fish-audio'];
  const values = ['--balance', eleven + '=12,345', 'characters', '--balance', fish + '=0', 'credits'];
  const both = question(await runCli([...args, ...values], deps));
  assert.match(both, /ElevenLabs: Starter USD 6[^]*?you have 12,345 characters left/);
  assert.match(both, /Fish Audio: Plus USD 15[^]*?you have 0 credits left/);
  const partial = question(await runCli([...args, ...values.slice(0, 3)], deps));
  assert.match(partial, /Fish Audio: Plus USD 15[^]*?the balance could not be read/);
  const priced = question(await runCli([...options, ...values.slice(0, 3)], deps));
  assert.match(priced, /first step:.*you have 12,345 characters left/);
  assert.doesNotMatch(question(await runCli(options, deps)), /balance could not be read|you have/);
  const saved = await runCli([...args, ...values, '--out', 'options.json'], deps);
  assert.equal(saved.code, 2);
  assert.doesNotMatch(saved.out + saved.err, /12,345/);
  assert.equal(calls.fetch.length, 0);
});

test('invalid balances and unknown entry ids are usage errors', async t => {
  const { deps } = readOnly(t);
  for (const args of [[eleven + '=many', 'credits'], [eleven + '=10'], ['unknown=10', 'credits']]) {
    assert.equal((await runCli([...options, '--connected', 'elevenlabs', '--balance', ...args], deps)).code, 2);
  }
});

test('the price warning starts on the 91st day and preserves the read date', async t => {
  for (const [days, stale] of [[90, false], [91, true]]) {
    const { deps } = readOnly(t, { now: () => Date.parse('2026-12-01T23:59Z') + days * 86400000 });
    const text = question(await runCli(options, deps));
    assert.match(text, /read 2026-12-01/);
    assert.equal(text.includes("check the provider's page"), stale);
  }
  const { deps } = readOnly(t, { now: () => Date.parse('2027-01-08') });
  const image = await runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', path.join(stacks, 'image.json'),
    '--need', 'image', '--connected', 'image-gen', '--json'], deps);
  assert.match(question(image), /Seedream last read 2026-10-09.*check the provider's page/);
});

test('the balance command makes one authenticated GET, reports remaining characters and the optional UTC reset', async t => {
  for (const reset of [null, 1798761600]) {
    const { deps, calls } = readOnly(t, { env: { ELEVENLABS_API_KEY: fakeKey }, fetch: async () => ({
      ok: true, json: async () => ({ character_count: 7, character_limit: 12, next_character_count_reset_unix: reset }),
    }) });
    const run = await runCli(balance, deps);
    assert.equal(run.code, 0, run.err);
    assert.match(run.out, /^ElevenLabs \(online service\): 5 of 12 left/);
    assert.equal(run.out.includes('2027-01-01'), reset !== null);
    assert.ok(!(run.out + run.err).includes(fakeKey));
    assert.equal(calls.fetch.length, 1);
    const [[url, request]] = calls.fetch;
    assert.equal(url, 'https://api.elevenlabs.io/v1/user/subscription');
    assert.equal(request.method, 'GET');
    assert.equal(request.headers['xi-api-key'], fakeKey);
    assert.equal(request.redirect, 'error');
  }
});

test('HTTP, transport and malformed response errors never echo a credential or response text', async t => {
  for (const fetch of [
    async () => ({ ok: false, status: 403, statusText: fakeKey }),
    async () => { throw new Error(fakeKey); },
    async () => ({ ok: true, json: async () => { throw new SyntaxError(fakeKey); } }),
    async () => ({ ok: true, json: async () => ({ character_count: 1, character_limit: fakeKey }) }),
  ]) {
    const { deps, calls } = readOnly(t, { env: { ELEVENLABS_API_KEY: fakeKey }, fetch });
    const run = await runCli(balance, deps);
    assert.equal(run.code, 1);
    assert.equal(run.out, '');
    assert.ok(!run.err.includes(fakeKey));
    assert.equal(calls.fetch.length, 1);
  }
});

test('missing credentials, unsupported entries and extra balance arguments never fetch', async t => {
  const { deps, calls } = readOnly(t);
  assert.equal((await runCli(balance, deps)).code, 1);
  for (const id of [fish, 'image.b.comfy-cloud', 'unknown']) {
    const run = await runCli(['balance', '--entry', id], deps);
    assert.equal(run.code, 2);
    assert.match(run.err, /sound\.b\.elevenlabs/);
  }
  const invalid = await runCli([...balance, '--key=' + fakeKey], deps);
  assert.equal(invalid.code, 2);
  assert.ok(!invalid.err.includes(fakeKey));
  assert.equal(calls.fetch.length, 0);
});

test('stack validation ties the read-only request and credential to the provider', () => {
  for (const change of [
    e => { e.option = 'D'; }, e => { e.balance.method = 'POST'; },
    e => { e.balance.url = 'http://api.elevenlabs.io/v1/user/subscription'; },
    e => { e.balance.url = 'blob:https://api.elevenlabs.io/test'; },
    e => { e.balance.url = 'https://api.elevenlabs.io.example.com/'; },
    e => { e.balance.url = 'https://name@api.elevenlabs.io/'; },
    e => { e.balance.keyEnv = 'ANOTHER_API_KEY'; }, e => { e.balance.keyHeader = ''; },
    e => { delete e.balance.fields.used; }, e => { e.balance.fields.limit = []; },
    e => { e.balance.readOn = '2026-11-31'; }, e => { delete e.balance.source; },
  ]) {
    const stack = readJson(sound);
    change(stack.entries.find(e => e.id === eleven));
    assert.match(validateStack(stack).join(), /balance/);
  }
});
