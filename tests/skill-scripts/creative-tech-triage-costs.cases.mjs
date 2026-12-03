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
  assert.match(page, /first-year 50% off offer shown on 2026-12-01/);
  assert.match(page, /ended 2026-12-01 at 08:00 UTC/);
  assert.match(page, /\| Plus \| USD 15\/month[^|]*first-year 50% off offer shown on 2026-12-01: USD 5\.50\/month billed at USD 66 annually/);
  assert.match(page, /\| Pro \| USD 100\/month[^|]*first-year 50% off offer shown on 2026-12-01: USD 37\.50\/month billed at USD 450 annually/);
  assert.match(page, /\| drama-3 API \| List price USD 50 per million UTF-8 bytes\. The USD 10 launch price ended 2026-12-01 at 08:00 UTC/);
  assert.match(page, /get_billing_status.*off by default and hidden until billing reconciliation ships, so most connections will not expose it/);
  assert.match(page, /get_usage_report.*get_billing_activity`?; read a balance through `get_billing_status` only when the connected server exposes it/);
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
      assert.equal(comfy.costNote, 'Standard USD 20 a month; credits pay for active GPU time and Partner Nodes; 5 free runs for new users who sign up with Google or GitHub (read 2026-12-01, comfy.org/pricing)');
      assert.deepEqual(comfy.tasks, modality === 'image' ? ['image', 'image-edit'] : ['text-to-video', 'image-to-video', 'video-with-audio']);
    }
  }
  const soundStack = readJson(sound);
  assert.equal(soundStack.entries.find(e => e.id === eleven).costNote,
    'Starter USD 6 a month for 30k credits (elevenlabs.io/pricing); API: text to speech USD 0.08 per 1,000 characters, music USD 0.15 per minute, sound effects USD 0.12 per minute (elevenlabs.io/pricing/api); read 2026-12-01');
  assert.equal(soundStack.entries.find(e => e.id === fish).costNote,
    'Plus USD 15 a month for 250,000 credits (fish.audio/plan); API s2.1-pro USD 15 per million UTF-8 bytes (docs.fish.audio pricing page); read 2026-12-01');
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
  assert.match(priced, /first steps?:.*you have 12,345 characters left/);
  assert.doesNotMatch(question(await runCli(options, deps)), /balance could not be read|you have/);
  const saved = await runCli([...args, ...values, '--out', 'options.json'], deps);
  assert.equal(saved.code, 2);
  assert.doesNotMatch(saved.out + saved.err, /12,345/);
  assert.equal(calls.fetch.length, 0);
});

test('invalid balances, negative or non-finite amounts, and non-option-B entries are usage errors', async t => {
  const { deps } = readOnly(t);
  for (const args of [
    [eleven + '=many', 'credits'], [eleven + '=10'], ['unknown=10', 'credits'],
    [fish + '=-1', 'credits'], [fish + '=-0', 'credits'], [fish + '=' + '9'.repeat(400), 'credits'],
    ['sound.c.music-skill=10', 'credits'], ['image.b.comfy-cloud=10', 'credits'],
  ]) {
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

test('the balance command makes one authenticated GET, reports character units, zero and over-limit usage', async t => {
  for (const { used, expected, reset } of [
    { used: 7, expected: '5 characters left', reset: null },
    { used: 7, expected: '5 characters left', reset: 1798761600 },
    { used: 12, expected: '0 characters left', reset: null },
    { used: 14, expected: '2 characters over the limit', reset: null },
  ]) {
    const { deps, calls } = readOnly(t, { env: { ELEVENLABS_API_KEY: fakeKey }, fetch: async () => ({
      ok: true, json: async () => ({ character_count: used, character_limit: 12, next_character_count_reset_unix: reset }),
    }) });
    const run = await runCli(balance, deps);
    assert.equal(run.code, 0, run.err);
    assert.match(run.out, new RegExp(`^ElevenLabs \\(online service\\): ${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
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

test('the balance reader refuses credentials outside visible ASCII before fetching and never echoes them', async t => {
  for (const key of [fakeKey + '\n', fakeKey + ' ', fakeKey + 'é']) {
    const { deps, calls } = readOnly(t, { env: { ELEVENLABS_API_KEY: key } });
    const run = await runCli(balance, deps);
    assert.equal(run.code, 1);
    assert.equal(calls.fetch.length, 0);
    assert.ok(!(run.out + run.err).includes(key));
    assert.ok(!(run.out + run.err).includes(fakeKey));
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
    e => { e.balance.url = 'https://api.elevenlabs.io/v1/user/subscription?include=secret'; },
    e => { e.balance.url = 'blob:https://api.elevenlabs.io/test'; },
    e => { e.balance.url = 'https://api.elevenlabs.io.example.com/'; },
    e => { e.balance.url = 'https://name@api.elevenlabs.io/'; },
    e => { e.balance.keyEnv = 'PATH'; }, e => { e.balance.keyEnv = 'ELEVENLABS_API_KEY\n'; },
    e => { e.balance.keyEnv = ['ELEVENLABS_API_KEY']; }, e => { e.balance.keyHeader = ''; },
    e => { delete e.balance.fields.used; }, e => { e.balance.fields.limit = []; },
    e => { e.balance.fields.used = 'character_limit'; },
    e => { e.balance.fields.reset = 'character_count'; },
    e => { e.balance.readOn = '2026-11-31'; }, e => { delete e.balance.source; },
  ]) {
    const stack = readJson(sound);
    change(stack.entries.find(e => e.id === eleven));
    assert.match(validateStack(stack).join(), /balance/);
  }
  // The profile names the one variable it reads: another *_API_KEY would send that service's key to ElevenLabs.
  for (const other of ['CUSTOM_ELEVENLABS_API_KEY', 'OPENAI_API_KEY']) {
    const alternateKeyEnv = readJson(sound);
    alternateKeyEnv.entries.find(e => e.id === eleven).balance.keyEnv = other;
    assert.match(validateStack(alternateKeyEnv).join(), /balance/, other);
  }
});

test('a custom stack naming another key variable is refused and makes no request', async t => {
  const { deps, calls } = readOnly(t, { env: { ELEVENLABS_API_KEY: fakeKey, OPENAI_API_KEY: 'synthetic-other-service-value' } });
  const custom = readJson(sound);
  custom.entries.find(e => e.id === eleven).balance.keyEnv = 'OPENAI_API_KEY';
  const file = writeJson(useDir(t), 'custom-stack.json', custom);
  const run = await runCli([...balance, '--stack', file], deps);
  assert.notEqual(run.code, 0);
  assert.equal(calls.fetch.length, 0, 'no request is made');
  assert.doesNotMatch(run.out + run.err, /synthetic-other-service-value|synthetic-balance-test-value/);
});
