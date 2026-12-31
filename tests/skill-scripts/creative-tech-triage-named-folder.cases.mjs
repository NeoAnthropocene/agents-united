// Plan 053, detection decided 2026-12-11: a sheet whose ComfyUI was found in a folder the user named (via "named folder")
// gives the same helper lookup as a found folder; the specialist's folder question is written down; a sheet with a via
// value a reader does not know is refused, never misread. Fixture sheets, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { readJson, sheetPath } from '../fixtures/creative-tech-triage/helpers.mjs';

const SKILL = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/', import.meta.url));
const IMAGE = path.join(SKILL, 'references', 'stacks', 'image.json');
const SHEETS = fileURLToPath(new URL('../fixtures/creative-tech-triage/sheets/', import.meta.url));
const read = rel => fs.readFileSync(path.join(SKILL, rel), 'utf8').replace(/\r\n/g, '\n');

test('NF1. a named-folder ComfyUI gives the same helper lookup as a found folder of the same version, on every fixture sheet', () => {
  const stack = readJson(IMAGE);
  let compared = 0;
  for (const file of fs.readdirSync(SHEETS).filter(f => f.endsWith('.json'))) {
    for (const version of ['0.48.2', '0.47.0', null]) {
      for (const allow of [false, true]) {
        const folder = readJson(sheetPath(file.replace(/\.json$/, '')));
        const named = readJson(sheetPath(file.replace(/\.json$/, '')));
        folder.comfyui = { status: 'found', via: 'folder', version };
        named.comfyui = { status: 'found', via: 'named folder', version };
        assert.deepEqual(triage.renderHelperPicks(stack.helpers, named, allow, stack.runtimes),
          triage.renderHelperPicks(stack.helpers, folder, allow, stack.runtimes), `${file} ${version} ${allow}`);
        compared += 1;
      }
    }
  }
  assert.ok(compared >= 60, `compared ${compared}`);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.comfyui = { status: 'found', via: 'named folder', version: '0.48.2' };
  assert.equal(lib.comfyuiVersion(sheet), '0.48.2');
  const lines = triage.renderHelperPicks(stack.helpers, sheet, true, stack.runtimes).join('\n');
  assert.doesNotMatch(lines, /Install the current ComfyUI release/, 'no install step for a named folder');
});

test('NF2. loadSheet reads a sheet with a named-folder ComfyUI and refuses one whose via value it does not know (no misreading)', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctt-named-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const deps = { readText: file => fs.readFileSync(file, 'utf8'), cwd: () => dir, lstat: file => fs.lstatSync(file), stat: file => fs.statSync(file) };
  const write = (name, comfyui) => {
    const sheet = readJson(sheetPath('nvidia-16'));
    sheet.comfyui = comfyui;
    const file = path.join(dir, `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(sheet));
    return file;
  };
  const named = lib.loadSheet(deps, write('named', { status: 'found', via: 'named folder', version: '0.48.2' }));
  assert.equal(named.error, undefined, named.error);
  assert.deepEqual(named.sheet.comfyui, { status: 'found', via: 'named folder', version: '0.48.2' });
  const unknown = lib.loadSheet(deps, write('unknown', { status: 'found', via: 'running server', version: '0.48.2' }));
  assert.equal(unknown.error, 'the sheet is not a valid system-specs sheet');
});

test('NF3. the folder question is written where the specialist and the lead read it, with the same rules', () => {
  const asking = read('references/asking.md');
  const skill = read('SKILL.md');
  assert.match(asking, /## The ComfyUI folder question/);
  assert.ok(asking.includes('"Do you have ComfyUI installed on this computer? If so, which folder is it in?"'));
  assert.match(asking, /collect --comfyui <folder>/);
  assert.match(asking, /the Skill never sets `COMFYUI_PATH`/);
  assert.match(asking, /never enters a brief, log, record or the project files/);
  assert.match(skill, /ComfyUI "not found", but the task could use it\*\*: ask for its folder once, through the lead \(\[asking\]\(references\/asking\.md\)\)/);
  const specs = fs.readFileSync(path.join(SKILL, '..', 'system-specs', 'SKILL.md'), 'utf8');
  assert.match(specs, /a ComfyUI folder the user names goes to `collect --comfyui <folder>`/);
  assert.match(asking, /never when the sheet says `found` or `not determined`/);
});
