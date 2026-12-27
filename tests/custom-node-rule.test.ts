// The custom-node rule (ADR 0119): one wording everywhere a role reads it, and the data files agree with each other. No network.
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { main as catalogMain } from '../registry/skills/creative-tech-triage/scripts/workflow-catalog.mjs';

const RULE = "**A custom node pack for ComfyUI.** ComfyUI's own nodes come first. When a job still needs a pack, or the user asks for one, run `custom-node.mjs check <name or address>` of `creative-tech-triage` before anything is installed and give the user its words: our checked version, or the newer one after a security check. Follow `references/custom-nodes.md` of that Skill, install at one full commit and only after the user's yes (in a team, asked through the lead), and never with `install_node`.";
const SKILL = 'registry/skills/creative-tech-triage';
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const json = <T>(rel: string): T => JSON.parse(read(rel)) as T;

interface Pack { id: string; name: string; folder: string; repo: string; commit: string; committedOn: string; licence: string; checkedOn: string; pip: string; usedFor: string[]; found: string; install?: { page: string; section: string; folder: string } }
interface Pin { id: string; kind: string; name: string; pin: { commit: string }; licence: { spdx: string }; checked: { evidence: string[] }; usedBy: Array<{ path: string; match: string }> }
interface Job { id: string; ours?: Array<{ file?: string; name?: string; packs?: string[] }> }

const data = json<{ schema: string; packs: Pack[] }>(`${SKILL}/references/custom-nodes.json`);
const pins = json<{ entries: Pin[] }>('registry/tested-pins.json').entries;
const ours = json<{ jobs: Job[] }>(`${SKILL}/references/workflows/jobs.json`).jobs.flatMap(job => job.ours ?? []);
const native = ['creative', 'motion', 'sound', '3d'].map(role => `registry/hosts/claude/agents/agency-${role}-designer.md`);
const roles = [...['marketing-creative', 'motion', 'sound', '3d'].map(role => `registry/agents/subagent-${role}-designer.md`), ...native];

describe('one wording of the rule', () => {
  it.each([`${SKILL}/references/custom-nodes.md`, `${SKILL}/scripts/workflow-catalog.mjs`, ...roles])('%s has it once, word for word', file => {
    expect(read(file).split(RULE).length - 1).toBe(1);
  });

  // The workflow index is a folder index: the layout check reads each marked word there as a file name, so it has none.
  it('is on the workflow page, the same words without the code marks', () => {
    expect(read(`${SKILL}/references/workflows/index.md`).split(RULE.replaceAll('`', '')).length - 1).toBe(1);
  });

  it.each(native)('%s has it outside the generated parts', file => {
    const own = read(file).replace(/<!-- agents-universe:(\w+):start[\s\S]*?<!-- agents-universe:\1:end -->/g, '');
    expect(own).toContain(RULE);
  });

  it('is named in the Skill with its script and page', () => {
    const skill = read(`${SKILL}/SKILL.md`);
    expect(skill).toContain('custom-node.mjs');
    expect(skill).toContain('references/custom-nodes.md');
  });
});

describe('the packs', () => {
  it('have the schema and every field', () => {
    expect(data.schema).toBe('custom-nodes/1');
    for (const pack of data.packs) {
      expect(Object.keys(pack).filter(key => key !== 'install')).toEqual(['id', 'name', 'folder', 'repo', 'commit', 'committedOn', 'licence', 'checkedOn', 'pip', 'usedFor', 'found']);
      expect(pack.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(pack.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
    }
  });

  it('say what was looked at and what was found', () => {
    for (const pack of data.packs) {
      expect(pack.found.length, pack.id).toBeGreaterThan(40);
      expect(pack.pip.length, pack.id).toBeGreaterThan(3);
      const evidence = pins.find(entry => entry.id === pack.id)!.checked.evidence.join('\n');
      expect(evidence, pack.id).toMatch(/^Read line by line \d{4}-\d{2}-\d{2} by .+$/m);
      expect(evidence, pack.id).toMatch(/^Searched only: .+$/m);
      expect(`${pack.found}${pack.pip}${evidence}`, pack.id).not.toMatch(/TO BE FILLED|TODO/);
    }
  });

  it('agree with the tested-pins rows', () => {
    for (const pack of data.packs) {
      const row = pins.find(entry => entry.id === pack.id);
      expect(row, pack.id).toMatchObject({ kind: 'git-commit', name: pack.repo, pin: { commit: pack.commit }, licence: { spdx: pack.licence } });
      expect(row!.usedBy).toContainEqual({ path: `${SKILL}/references/custom-nodes.json`, match: pack.commit });
    }
  });

  // Seen 2026-12-24: Kandinsky's node was pinned and the library did not know it, so the rule failed for it.
  it('hold every node pack that tested-pins names', () => {
    const named = pins.filter(entry => entry.kind === 'git-commit' && /comfyui/.test(entry.id)).map(entry => entry.id);
    expect(named.length).toBeGreaterThan(3);
    expect(data.packs.map(pack => pack.id).sort()).toEqual(named.sort());
  });

  it('with an install page of their own point to a section that has our commit, a dry run and the folder', () => {
    const own = data.packs.filter(pack => pack.install);
    expect(own.map(pack => pack.name)).toEqual(['kandinsky-imagesr']);
    for (const { install, commit, folder } of own) {
      const text = read(`${SKILL}/${install!.page}`);
      const section = text.slice(text.indexOf(`**${install!.section}.**`));
      expect(text).toContain(`**${install!.section}.**`);
      for (const part of [commit, '--dry-run', `custom_nodes/${folder}`, `\`${install!.folder}\` folder`, 'out of custom_nodes', 'unverified']) expect(section, part).toContain(part);
    }
    // The node and its Python package are one commit.
    expect(pins.find(entry => entry.id === 'kandinsky-image-sr-package')!.pin.commit).toBe(own[0].commit);
  });

  it('are the packs that our workflows name, both ways', () => {
    const ids = data.packs.map(pack => pack.id);
    for (const item of ours) for (const id of item.packs ?? []) expect(ids, id).toContain(id);
    for (const pack of data.packs) {
      const files = ours.filter(item => item.packs?.includes(pack.id)).map(item => (item.file ?? item.name ?? '').replace(/\.json$/, ''));
      expect(files.sort(), pack.id).toEqual([...pack.usedFor].sort());
    }
  });

  it('cover every third-party node in our workflow files', () => {
    for (const item of ours.filter(entry => entry.file)) {
      const needed = new Set<string>();
      const walk = (value: unknown): void => {
        if (!value || typeof value !== 'object') return;
        const properties = (value as { properties?: { cnr_id?: string; aux_id?: string } }).properties;
        const id = properties?.cnr_id ?? properties?.aux_id;
        if (id && id !== 'comfy-core') needed.add(id.toLowerCase().split('/').pop()!);
        Object.values(value).forEach(walk);
      };
      walk(json(`${SKILL}/references/workflows/${item.file}`));
      for (const id of needed) {
        const pack = data.packs.find(candidate => candidate.name.toLowerCase() === id);
        expect(pack, `${item.file}: ${id}`).toBeDefined();
        expect(item.packs, item.file).toContain(pack!.id);
      }
    }
  });
});

describe('the folder check', () => {
  it('stands before the undo on the page, and the page names no bare rev-parse', () => {
    const page = read(`${SKILL}/references/custom-nodes.md`);
    const undo = page.slice(page.indexOf('## Undo'));
    expect(undo.indexOf('custom-node.mjs folder')).toBeGreaterThan(0);
    expect(undo.indexOf('custom-node.mjs folder')).toBeLessThan(undo.indexOf('checkout --detach'));
    expect(undo).toContain('move the old folder back');
  });
});

describe('the older wording', () => {
  it('is gone', () => {
    expect(read('registry/skills/mcp-setup/references/comfy-local.md')).not.toContain("triage's custom-node rule");
    expect(read('registry/skills/workflow-agency-image-production/references/stages.md')).not.toContain('this Skill does not run it, and the user decides');
    expect(read(`${SKILL}/references/workflows/index.md`)).not.toContain('The user decides; never install it.');
    expect(read(`${SKILL}/references/helpers.md`)).toContain('(custom-nodes.md)');
    expect(read('plans/053-creative-triage-catalog-pins-and-gap-skills.md')).toContain('Superseded on 2026-12-23 by ADR 0119.');
  });
});

describe('the workflow lookup', () => {
  it('names the pack under one of ours whose nodes are missing', async () => {
    // A ComfyUI of this computer that has no node at all.
    const server = http.createServer((request, response) => {
      response.statusCode = request.url === '/object_info' || request.url === '/system_stats' ? 200 : 404;
      response.end('{}');
    });
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    const lines: string[] = [];
    try {
      const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      await catalogMain(['find', 'enlarge-video', '--server', address], (line: string) => lines.push(line));
    } finally {
      server.close();
    }
    for (const pack of data.packs.filter(item => item.usedFor.length)) {
      expect(lines.join('\n')).toContain(`needs the node pack ${pack.name}: custom-node.mjs check ${pack.name}`);
    }
  });
});
