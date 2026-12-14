// Plan 053: the creative, motion and sound designers learn their local routes from their own Skills, not from the triage guides.
// Every need and runtime that option A offers in the shipped image, video and sound stacks (held entries left out) must reach the
// designer's route text. Fails when a stack gains an option A need or runtime the designer's Skill does not name. Text only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { NEEDS_BY_MODALITY } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';

const ROOT = new URL('../../registry/', import.meta.url);
const read = rel => fs.readFileSync(new URL(rel, ROOT), 'utf8').replace(/\r\n/g, '\n');
const stack = m => JSON.parse(read(`skills/creative-tech-triage/references/stacks/${m}.json`));
const RUNTIME_NAMES = { 'stable-diffusion-cpp': 'stable-diffusion.cpp', comfyui: 'ComfyUI', mflux: 'mflux', 'audio-cpp': 'audio.cpp' };
const offered = m => stack(m).entries.filter(e => e.option === 'A' && e.status !== 'held');
const section = (text, start, end) => {
  const a = text.indexOf(start);
  assert.ok(a >= 0, `section ${start}`);
  const b = end ? text.indexOf(end, a + start.length) : -1;
  return text.slice(a, b < 0 ? undefined : b);
};

const DESIGNERS = {
  image: {
    who: 'the creative designer',
    text: () => read('skills/image-creation/references/local-rung.md'),
  },
  video: {
    who: 'the motion designer',
    text: () => read('skills/video-generation/references/local-footage.md'),
  },
  sound: {
    who: 'the sound designer',
    text: () => section(read('skills/audio-generation/SKILL.md'), '4. For an optional local model', '5. For API/hybrid'),
  },
};

for (const [m, d] of Object.entries(DESIGNERS)) {
  const needs = [...new Set(offered(m).flatMap(e => e.tasks))];
  const runtimes = [...new Set(offered(m).map(e => e.runtime))];

  test(`${m}: every runtime of an offered option A entry has a display name, and every need is a known ${m} need`, () => {
    for (const r of runtimes) assert.ok(RUNTIME_NAMES[r], r);
    for (const n of needs) assert.ok(NEEDS_BY_MODALITY[m].includes(n), n);
  });

  test(`${m}: ${d.who}'s route text names every option A need (${needs.join(', ')})`, () => {
    const text = d.text();
    for (const n of needs) assert.ok(text.includes(`\`${n}\``), `${n} is named`);
  });

  test(`${m}: ${d.who}'s route text names every option A runtime (${runtimes.map(r => RUNTIME_NAMES[r]).join(', ')})`, () => {
    const text = d.text();
    for (const r of runtimes) assert.ok(text.includes(RUNTIME_NAMES[r]), RUNTIME_NAMES[r]);
  });
}

test('image: the local rung says the lead runs the picked entry on its own runtime, and how an edit or a control image is passed', () => {
  const lr = read('skills/image-creation/references/local-rung.md');
  assert.match(lr, /on the runtime of the entry the user picked/);
  assert.match(lr, /ComfyUI entries run the template the triage names/);
  assert.match(lr, /`image-edit` and `image-control` also need the input image/);
  assert.doesNotMatch(lr, /only after the go-ahead runs the download \(`fetch-stack\.mjs`\) and the pinned `stable-diffusion\.cpp` runtime \(`sd-cli`\)/);
  const rules = read('skills/image-generation/references/generated-imagery-rules.md');
  assert.doesNotMatch(rules, /its runtime card \(`stable-diffusion\.cpp`\)/);
  assert.match(read('skills/image-creation/references/provenance-and-disclosure.md'), /`"local \(<runtime> <tag or version>\)"`/);
});

test('video: the footage Skill offers local footage through the triage and keeps the footage opt-in', () => {
  const skill = read('skills/video-generation/SKILL.md');
  assert.ok(skill.includes('references/local-footage.md'), 'SKILL.md points at the local footage reference');
  assert.ok(skill.includes('`creative-tech-triage`'));
  const lf = read('skills/video-generation/references/local-footage.md');
  assert.match(lf, /only when `creative-tech-triage` is installed/);
  assert.match(lf, /still needs the generated-footage opt-in/);
  assert.match(lf, /no spend ceiling/);
  assert.match(lf, /word for word/);
});

test('video: the lead offers local footage through the motion designer in both copies of the agency lead', () => {
  for (const rel of ['agents/orchestrator-digital-agency.md', 'hosts/claude/agents/orchestrator-digital-agency.md']) {
    const t = read(rel);
    assert.ok(t.includes('external-footage opt-in'), rel);
    assert.match(t, /Footage from open models on this computer goes through `creative-tech-triage`: the Motion Designer runs it/, rel);
  }
});

test('sound: the audio Skill no longer says the triage stack is audio.cpp alone', () => {
  const s = read('skills/audio-generation/SKILL.md');
  assert.doesNotMatch(s, /load `creative-tech-triage` \(audio\.cpp, pinned stack\)/);
  assert.doesNotMatch(read('skills/audio-generation/references/local-models.md'), /fits the pinned audio\.cpp stack to the machine/);
});

// The ComfyUI templates each designer's route text must name, and the triage guide it must point at for the fit, the licence card and
// the loader changes a template needs (the "Workflow" line of each entry on the generated stack page).
const GUIDES = {
  image: { text: () => read('skills/image-creation/references/local-rung.md'), guide: 'creative-tech-triage/references/image.md' },
  video: { text: () => read('skills/video-generation/references/local-footage.md'), guide: 'creative-tech-triage/references/video.md' },
};
for (const [m, g] of Object.entries(GUIDES)) {
  const comfy = stack(m).entries.filter(e => e.runtime === 'comfyui' && e.status !== 'held');
  test(`${m}: the route text points at the triage's ${m} guide and stack page`, () => {
    const text = g.text();
    assert.ok(text.includes(`\`${g.guide}\``), g.guide);
    assert.ok(text.includes(`\`creative-tech-triage/references/stacks/${m}.md\``), `stacks/${m}.md`);
    assert.match(text, /the entry's `Workflow` line on the stack page/);
  });
  test(`${m}: the route text names every ComfyUI template of the stack, with the pinned repository and revision`, () => {
    const text = g.text();
    for (const e of comfy) {
      for (const t of e.workflow.templates) assert.ok(text.includes(`\`${t.replace(/^templates\//, '')}\``), `${e.id}: ${t}`);
      assert.ok(text.includes(e.workflow.repo), e.workflow.repo);
      assert.ok(text.includes(`\`${e.workflow.revision.slice(0, 8)}\``), `${e.id}: revision ${e.workflow.revision.slice(0, 8)}`);
    }
  });
}
