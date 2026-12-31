import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OUTWARD_STEP_RULE } from '../src/core/native-requests.js';

/**
 * Finds a Skill that tells an agent to do a step other people see, that costs money, or that changes a
 * live system, and asks for the rule of `outward-steps.test.ts` in that Skill's SKILL.md.
 * It reads the words a step starts with, so a step written in other words can still pass unseen.
 */
const read = (file: string): string => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

const BULLET = String.raw`^\s*(?:[-*]|\d+\.)\s+(?:\[ \]\s*)?(?:\*\*)?`;
const STEP = [
  // A step that starts with the outward verb and names an outward target.
  new RegExp(`${BULLET}(?:Commit fix and )?(?:deploy|promote|roll out|execute (?:rolling|canary) deployment)\\b.*\\b(?:production|staging|cluster|traffic|endpoint|cdn|mesh|deployment)\\b`, 'i'),
  new RegExp(`${BULLET}(?:push|publish)\\b.*\\b(?:registry|gateway|hub|remote|pr branch|commits|npm|store)\\b`, 'i'),
  new RegExp(`${BULLET}(?:squash and )?merge\\b.*\\b(?:main|pr|pull request)\\b`, 'i'),
  new RegExp(`${BULLET}delete\\b.*\\b(?:from remote|remote branch)\\b`, 'i'),
  new RegExp(`${BULLET}(?:submit|launch)\\b.*(?:\\bping\\b|\\bhf jobs\\b|\\bin stages\\b|\\bcampaign\\b|\\bstore\\b)`, 'i'),
  new RegExp(`${BULLET}(?:send|ping)\\b.*\\b(?:newsletter|subscribers|reviewers|customers)\\b`, 'i'),
];
const COMMAND = [
  /\bgit push\b/, /\bgh (?:pr (?:create|merge|comment)|release create|secret set)\b/, /\bnpm publish\b/,
  /\bvercel deploy\b/, /\bwrangler (?:deploy|publish|secret put)\b/, /\bsupabase (?:db push|functions deploy)\b/,
  /\bturso db destroy\b/, /\baz deployment\b/, /\bterraform (?:apply|destroy)\b/, /\bkubectl (?:apply|delete)\b/,
  /\beas (?:submit|update)\b/, /\bprisma (?:db push|migrate (?:deploy|reset))\b/, /\bhf jobs (?:uv )?run\b/, /\bmodal deploy\b/,
];
const outward = (line: string): boolean => [...STEP, ...COMMAND].some(pattern => pattern.test(line));

/** Skills that name such a step but carry a stop of their own, or only forbid or describe it. */
const OWN_STOP: Record<string, string> = {
  'architecture-design': 'the registry is a folder of the repository',
  'coordinate-artifact': 'its pull request page pushes only after the yes of its own steps, through a script that refuses the rest',
  'design-artifact-publishing': 'publishes only after its own approval step',
  'git-guardrails': 'forbids the push it names',
  'host-agent-router': 'describes which commands a host lets through',
};

const RULE = `## Nothing goes out without a yes\n\n${OUTWARD_STEP_RULE}\n`;

function found(): Map<string, string[]> {
  const hits = new Map<string, string[]>();
  for (const file of globSync('registry/skills/*/**/*.md').map(path => path.replaceAll('\\', '/')).sort()) {
    const [, , skill, ...rest] = file.split('/');
    if (/^(?:evals|examples|styles)$/.test(rest[0]!) || /^(?:NOTICE|LICENSE)/.test(rest.at(-1)!)) continue;
    read(file).split('\n').forEach((line, index) => {
      if (outward(line)) hits.set(skill!, [...(hits.get(skill!) ?? []), `${rest.join('/')}:${index + 1} ${line.trim().slice(0, 120)}`]);
    });
  }
  return hits;
}

describe('a Skill with an outward step carries the rule', () => {
  it('finds no Skill with such a step and without the rule', () => {
    const missing = [...found()].filter(([skill]) => !(skill in OWN_STOP) && !read(`registry/skills/${skill}/SKILL.md`).includes(RULE))
      .map(([skill, lines]) => `${skill}: ${lines[0]}`);
    expect(missing).toEqual([]);
  });

  it('keeps no exception that is no longer needed', () => {
    const hits = found();
    expect(Object.keys(OWN_STOP).filter(skill => !hits.has(skill))).toEqual([]);
  });

  it.each([
    '5. Commit fix and deploy to production.', '4. Merge refactored branch to main.', '2. Push image to container registry (ECR) over TLS.',
    '- Submit sitemap ping to search engine consoles.', '4. Delete merged feature branch from remote.', 'npx vercel deploy --prebuilt',
    '5. Promote service version to 100% production traffic.', '3. Submit with `hf jobs uv run train.py`',
  ])('sees the step in: %s', line => expect(outward(line)).toBe(true));

  it.each([
    '4. Publish documentation for team review.', '- Merge the SARIF files into one report.', '2. **Push Client Boundaries Down** to the leaves.',
    '- Launch several research agents in parallel.', '- Send the storyboard to the sound designer.',
  ])('leaves a local step alone: %s', line => expect(outward(line)).toBe(false));
});
