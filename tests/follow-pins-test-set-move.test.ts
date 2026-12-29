/**
 * `record-review.mjs` of `workflow-follow-pins` writes a prepared move only when the row's `match` text stands exactly once in its file.
 * So a text that names a pin twice blocks the move of that row. This prepares a move of every row used by the UI SDK test set.
 */
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SET = 'registry/skills/ui-sdk-on-demand/references/test-set.md';
const SCRIPT = path.resolve('registry/skills/workflow-follow-pins/scripts/record-review.mjs');
const list = fs.readJsonSync(path.resolve('registry/tested-pins.json')) as { entries: Array<{ id: string; kind: string; pin: Record<string, string>; checked: object; usedBy?: Array<{ path: string; match: string }> }> };
const rows = list.entries.filter(entry => entry.usedBy?.some(use => use.path === SET));

describe('a move of each row of the UI SDK test set can be written', () => {
  let root: string;
  beforeAll(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'au-test-set-move-')); });
  afterAll(async () => { await fs.remove(root); });

  it('finds the five rows', () => {
    expect(rows.map(row => row.id).sort()).toEqual(['jsdom', 'testing-library-dom', 'testing-library-react', 'testing-library-user-event', 'vitest']);
  });

  it.each(rows.map(row => [row.id, row] as const))('%s', async (id, row) => {
    const work = path.join(root, id);
    for (const file of new Set(['registry/tested-pins.json', ...row.usedBy!.map(use => use.path)])) await fs.copy(path.resolve(file), path.join(work, file));
    const pinned = row.pin.version!;
    const latest = '999.0.0';
    const out = path.join(work, 'out');
    await fs.outputJson(path.join(out, 'detect.json'), { today: '2027-01-01', records: [{ id, ok: true, pinned, latest, newer: true }] });
    const edits = row.usedBy!.map(use => ({ path: use.path, from: use.match, to: use.match.replace(pinned, latest) }));
    await fs.outputJson(path.join(out, 'decisions.json'), {
      decisions: [{ id, decision: 'bump', reason: 'test move' }],
      prepared: [{ id, edits, pin: { ...row.pin, version: latest }, checked: row.checked, nextReview: '2027-01-08' }],
    });
    execFileSync(process.execPath, [SCRIPT, '--out', out, '--decisions', path.join(out, 'decisions.json'), '--root', work], { stdio: 'pipe' });
    for (const edit of edits) expect(await fs.readFile(path.join(work, edit.path), 'utf8')).toContain(edit.to);
  });
});
