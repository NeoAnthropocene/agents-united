// ADR 0115, Plan 059 package 1: the need `3d-buildable` and option D's Claude 3D Builds entry. The entry is offered only when the
// caller states that the session runs on Claude and the account's type list shows "3D Builds"; every other request gives exactly
// the options it gave before. Fixture sheets, fake deps, no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { CLASSES, makeDeps, readJson, sheetPath, useDir } from '../fixtures/creative-tech-triage/helpers.mjs';

const STACK = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url));
const stack = readJson(STACK);
const ID = '3d.d.claude-3d-builds';
const without = { ...stack, entries: stack.entries.filter(e => e.id !== ID) };
const ON = { host: 'claude', pageTypes: ['3D Builds'] };
const sheet = readJson(sheetPath('nvidia-8'));
const build = (needs, extra = {}, from = stack) => triage.buildOptions({ sheet, stack: from, needs, ...extra });
const card = (result, letter) => result.options.find(o => o.letter === letter);

const CARD_TEXT = "You get a page on your claude.ai account to turn, measure and change the object, with STL, 3MF, STEP, DXF and SVG export. It also opens a client's own STEP, STL, 3MF or OBJ file. The page itself makes no GLB; our converter makes one from the exported object, to show it on a web page or in a film. It is not a route for game assets, scenes, web viewers, product shots or film; the one exception is the client's own CAD file, turned into a GLB for a picture, a viewer or a film. It is a beta, on Pro, Max and Ultra plans. It counts toward your plan's limits and uses more than a normal chat. Strength figures are estimates, so a part that carries weight or protects someone needs a qualified person's check. It refuses weapons and weapon parts, also as props, replicas or scale models, and copyrighted characters, also in a file the client brings, and for changes, exports and strength tests; you are told before any work starts, and no other way is looked for. The design, with any client file in it, leaves this computer for a private page. Commercial use: yes. No third-party model licence; the terms of your Claude plan apply.";
const NO_ROUTE = 'No route here makes a print or cutting file for an object somebody will print, cut or build: the other routes make '
  + 'pictures, scenes and meshes for screens, and Claude 3D Builds is offered only in a Claude session whose account lists the 3D Builds page type.';
const ONLY_ROUTE = 'There is no route question, because option D is the only option: put its text, word for word, into the go-ahead question for the 3D Builds page.';

test('3d-buildable is a 3D need, and only the Claude 3D Builds entry of option D covers it', () => {
  assert.ok(lib.NEEDS_BY_MODALITY['3d'].includes('3d-buildable'));
  const entry = stack.entries.find(e => e.id === ID);
  assert.deepEqual([entry.option, entry.label, entry.tasks], ['D', 'Claude 3D Builds', ['3d-buildable']]);
  assert.deepEqual(entry.gate, { host: 'claude', pageType: '3D Builds' });
  assert.deepEqual(stack.entries.filter(e => e.tasks.includes('3d-buildable')).map(e => e.id), [ID]);
});

const PRESENT = [['3d-scene'], ['3d-from-image'], ['3d-realistic'], ['3d-scene', '3d-from-image'], ['3d-from-views', '3d-refine', '3d-texture'], ['3d-scene', '3d-realistic']];
test('every present request gives exactly the options it gave without the entry, offered or not, on every fixture class', () => {
  for (const name of CLASSES) {
    const one = readJson(sheetPath(name));
    for (const needs of PRESENT) {
      const before = triage.buildOptions({ sheet: one, stack: without, needs });
      for (const extra of [{}, ON]) {
        const after = triage.buildOptions({ sheet: one, stack, needs, ...extra });
        assert.deepEqual(after, before, `${name} ${needs.join(',')}`);
        assert.doesNotMatch(JSON.stringify(after), /3D Builds/);
      }
    }
  }
});

test('not available is the default, and both facts are needed: a Claude session and the type in the account list', () => {
  for (const extra of [{}, { host: 'claude' }, { pageTypes: ['3D Builds'] }, { host: 'claude', pageTypes: ['Design'] }, { host: 'cline', pageTypes: ['3D Builds'] }]) {
    const result = build(['3d-buildable'], extra);
    assert.ok(result.notes.includes(NO_ROUTE), JSON.stringify(extra));
    assert.equal(result.askUser, null);
    assert.equal(result.options.some(o => o.recommended || o.available), false, 'no route is marked or offered');
    assert.equal(card(result, 'D').description, NO_ROUTE);
    assert.doesNotMatch(JSON.stringify(result), /Three\.js/);
  }
});

test('offered: option D is Claude 3D Builds with its card text, marked, and the only route asks no route question', () => {
  const result = build(['3d-buildable'], ON);
  const d = card(result, 'D');
  assert.deepEqual([d.label, d.available, d.recommended], ['Claude 3D Builds', true, true]);
  assert.equal(d.description, CARD_TEXT);
  assert.equal(result.askUser, null);
  assert.ok(result.notes.includes(ONLY_ROUTE));
  assert.ok(!result.notes.includes(NO_ROUTE));
});

test('a mixed request keeps Three.js for the scene and gives the object to 3D Builds, or says that nothing here makes its file', () => {
  const on = card(build(['3d-scene', '3d-buildable'], ON), 'D');
  assert.equal(on.label, 'Native coding');
  assert.match(on.description, /covering 3D scenes from a written brief/);
  assert.match(on.description, /For an object somebody will print, cut or build: Claude 3D Builds\. You get a page/);
  assert.equal(on.recommended, true);
  const off = build(['3d-scene', '3d-buildable']);
  assert.ok(off.notes.includes(NO_ROUTE));
  assert.match(card(off, 'D').description, /an object somebody will print, cut or build is not covered/);
  assert.doesNotMatch(card(off, 'D').description, /3D Builds/);
});

test('the command line takes the two facts as --host and --page-types, and refuses nothing without them', async t => {
  const run = async extra => {
    const { deps } = makeDeps(useDir(t));
    const out = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', STACK, '--need', '3d-buildable', '--json', ...extra], deps);
    assert.equal(out.code, 0, out.err);
    return JSON.parse(out.out);
  };
  assert.ok((await run([])).notes.includes(NO_ROUTE));
  assert.equal(card(await run(['--host', 'claude', '--page-types', 'Design,3D Builds']), 'D').description, CARD_TEXT);
});

test('the stack page shows the gate and the card text of the entry', () => {
  const page = triage.renderStackPage(stack);
  assert.ok(page.includes(`(\`${ID}\`): 3d-buildable; offered only on claude with the page type 3D Builds.`));
  assert.ok(page.includes(CARD_TEXT));
});
