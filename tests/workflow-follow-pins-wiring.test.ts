import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { prepareFactoryNative } from './helpers/factory-native.js';

/**
 * Plan 053 PIN-2 wiring: the Skill `workflow-follow-pins` and its native Claude workflow are reachable through the
 * agent-factory Bundle (Skill in `skills`, `workflows` stays empty), the orchestrator contract permits the workflow,
 * the agent file tells the maintainer to run it, and the factory binding resolves it (or refuses one it cannot).
 */

const NAME = 'workflow-follow-pins';
const REGISTRY = path.resolve('registry');
const read = (rel: string): string => fs.readFileSync(path.join(REGISTRY, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n');
const bundles = JSON.parse(read('bundles.json')).bundles as Record<string, { skills: string[]; workflows: string[] }>;

describe('workflow-follow-pins wiring', () => {
  it('is permitted by the orchestrator contract', () => {
    const contract = JSON.parse(read('core/orchestrator-agent-factory.contract.json')) as { workflows: string[] };
    expect(contract.workflows).toContain(NAME);
  });

  it('is listed by the agent-factory Bundle in skills, not in full, and the workflows list stays empty', () => {
    expect(bundles['agent-factory']!.skills).toContain(NAME);
    expect(bundles['agent-factory']!.workflows).toEqual([]);
    expect(bundles.full!.skills).not.toContain(NAME);
    expect(bundles.full!.workflows ?? []).not.toContain(NAME);
  });

  it('has an orchestrator section that names the slash command and never opens a pull request', () => {
    const text = read('hosts/claude/agents/orchestrator-agent-factory.md');
    const start = text.indexOf('## Following tested pins');
    expect(start).toBeGreaterThanOrEqual(0);
    const rest = text.slice(start + 3);
    const section = rest.includes('\n## ') ? rest.slice(0, rest.indexOf('\n## ')) : rest;
    expect(section).toContain('/workflow-follow-pins');
    expect(section).toMatch(/never commits, merges or opens a pull request/);
  });

  it('gives the lead a maintenance route: the reminder, the three scripts it runs itself, the reader it asks for and what it brings back', () => {
    const text = read('hosts/claude/agents/orchestrator-agent-factory.md');
    const section = text.slice(text.indexOf('## Following tested pins')).split('\n## ')[0]!;
    for (const script of ['detect-pins.mjs --due', 'detect-pins.mjs --out', 'compare-packages.mjs --out', 'record-review.mjs --out']) {
      expect(section, script).toContain(`registry/skills/workflow-follow-pins/scripts/${script}`);
      expect(fs.existsSync(path.join(REGISTRY, 'skills', NAME, 'scripts', script.split(' ')[0]!))).toBe(true);
    }
    expect(section).toMatch(/check the library pins/);
    expect(section).toMatch(/read, clean, newer, moved, held and failed/);
    expect(section).toMatch(/put off more than once/);
    expect(section).toMatch(/A pin moves only after its security audit/);
    expect(section).toMatch(/failed read is never "nothing newer"/);
  });

  it('keeps the Skill inside the layout limits and its description a "Use when" trigger', () => {
    const text = read(`skills/${NAME}/SKILL.md`);
    expect(text.split('\n').length).toBeLessThanOrEqual(90);
    expect(text.length).toBeLessThanOrEqual(6000);
    expect(text).toMatch(/^description: "Use when /m);
    expect(text).toContain('/workflow-follow-pins');
  });

  it('documents the scripts, the put-off record and the rules of the first full run', () => {
    const skill = read(`skills/${NAME}/SKILL.md`);
    for (const script of ['detect-pins.mjs', 'compare-packages.mjs', 'record-review.mjs', '--due']) expect(skill, script).toContain(script);
    expect(skill).toContain('putOff');
    const controls = read(`skills/${NAME}/references/controls.md`);
    for (const text of ['remotion-npm', 'ADR 0101', 'release notes', 'putOff', 'owner', 'data of the user or the session']) expect(controls, text).toContain(text);
    expect(controls).not.toContain('Two pins have this approval');
    expect(read(`skills/${NAME}/references/kinds.md`)).toContain('newest stable release that is old enough');
  });

  it('ships at least six paired evals, including a refused pull request and a refused install or run', () => {
    const file = JSON.parse(read(`skills/${NAME}/evals/evals.json`)) as { evals: Array<{ expected_output: string; runs: Array<{ condition: string }> }> };
    expect(file.evals.length).toBeGreaterThanOrEqual(6);
    for (const item of file.evals) expect(item.runs.map(run => run.condition).sort()).toEqual(['with-skill', 'without-skill']);
    const outputs = file.evals.map(item => item.expected_output);
    expect(outputs.some(text => /refuses/i.test(text) && /pull request|openPr/i.test(text) && /merge/i.test(text))).toBe(true);
    expect(outputs.some(text => /refuses/i.test(text) && /install/i.test(text) && /run/i.test(text))).toBe(true);
  });

  describe('factory binding', () => {
    let fixture: Awaited<ReturnType<typeof prepareFactoryNative>>;
    beforeEach(async () => { fixture = await prepareFactoryNative(await fs.mkdtemp(path.join(os.tmpdir(), 'au-follow-pins-wiring-'))); });
    afterEach(async () => { await fs.remove(fixture.root); });
    const useWorkflow = async (): Promise<void> => {
      const file = fixture.source('core/subagent-realize-for-host.contract.json');
      await fs.writeJson(file, { ...(await fs.readJson(file)), workflows: [NAME] });
    };

    it('still refuses a contract workflow the Bundle does not resolve', async () => {
      await useWorkflow();
      await expect(new InstallEngine(new RegistryResolver(fixture.registry)).install('agent-factory', fixture.options)).rejects.toThrow(/unavailable workflow workflow-follow-pins/);
      expect(await fs.readdir(fixture.workspace)).toEqual([]);
    });

    it('accepts it once the Bundle lists the Skill and the native workflow exists, installing the workflow in place of the Skill', async () => {
      await useWorkflow();
      await fs.copy(path.join(REGISTRY, 'skills', NAME), fixture.source(`skills/${NAME}`));
      await fs.copy(path.join(REGISTRY, 'hosts/claude/workflows', `${NAME}.js`), fixture.source(`hosts/claude/workflows/${NAME}.js`));
      await fs.writeJson(fixture.source('bundles.json'), { version: 1, bundles: { 'agent-factory': { ...fixture.bundle, skills: [...(fixture.bundle.skills ?? []), NAME] } } });
      await new InstallEngine(new RegistryResolver(fixture.registry)).install('agent-factory', fixture.options);
      expect(await fs.pathExists(fixture.installed(`.claude/workflows/${NAME}.js`))).toBe(true);
      expect(await fs.pathExists(fixture.installed(`.claude/skills/${NAME}`))).toBe(false);
    });
  });
});
