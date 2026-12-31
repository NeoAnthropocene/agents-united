import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053, VID-4: the video entries of `external-skill-catalog`, the HyperFrames card and Blockout's
 * video uses. Offline: it reads only repository files. The upstream facts were read once by the team
 * lead on 2026-11-29 and are recorded in references/sources.md; nothing here fetches anything.
 */

const ROOT = process.cwd();
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', 'external-skill-catalog');

interface VideoEntry {
  id: string;
  source: string;
  path: string;
  modality: string;
  option: string;
  visible: boolean;
  hiddenReason?: string;
  useWhen: string;
  notFor?: string;
  licenceNote?: string;
  bundles: string[];
  neighbours?: string[];
  fetch: string[];
  skip?: string[];
  scripts?: { readBeforeRun?: string[] };
}

const VIDEO_FILE = path.join(SKILL_DIR, 'entries', 'video.json');
const videoFile = fs.existsSync(VIDEO_FILE)
  ? (JSON.parse(fs.readFileSync(VIDEO_FILE, 'utf8')) as { schema: string; domain: string; entries: VideoEntry[] })
  : undefined;
const entries = videoFile?.entries ?? [];
const byId = new Map(entries.map(entry => [entry.id, entry]));

const sources = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'sources.json'), 'utf8')) as {
  sources: Record<string, { repo: string; commit: string; licence: string; licenceFile: string | null; licenceClass: string; cadence: string; readOn: string }>;
};
const testedPins = JSON.parse(fs.readFileSync(path.join(ROOT, 'registry', 'tested-pins.json'), 'utf8')) as {
  entries: { id: string; kind: string; name: string; status: string; source: string; pin: Record<string, string>; policy: Record<string, unknown>; nextReview: string; checked: { on: string }; usedBy: { path: string; match: string }[]; licence: { spdx: string } }[];
};

const HYPERFRAMES_IDS = [
  'hyperframes/hyperframes',
  'hyperframes/hyperframes-cli',
  'hyperframes/hyperframes-registry',
  'hyperframes/slideshow',
  'hyperframes/style-sampling',
  'hyperframes/remotion-to-hyperframes',
];
const HIDDEN_PAID_IDS = [
  'mengto/create-ai-avatar',
  'mengto/digital-twin',
  'mengto/long-video-to-short',
  'mengto/room-short-9x16',
  'bfl/flux-3-video',
  'bfl/flux-3-generate',
  'bfl/flux-3-prompt-doctor',
  'bfl/flux-3-cinematic-inserts',
  'bfl/flux-3-keyframes-continuation',
  'bfl/flux-3-archival-formats',
  'bfl/flux-3-audio-dialogue',
  'bfl/flux-3-product-ads',
];
const HIDDEN_REFERENCE_IDS = [
  'mengto/making-of-film',
  'mengto/landing-page-to-tutorial',
];
const MENGTO_WITH_DEMO = new Set([
  'mengto/browser-video-recording',
  'mengto/video-to-superprompt',
  'mengto/create-ai-avatar',
  'mengto/digital-twin',
  'mengto/html-explainer-video',
  'mengto/html-reel',
]);
const NEW_SOURCES = [
  'hyperframes', 'reelforge', 'animated-diagrams', 'hyperframes-motion-library', 'saas-motion-kit', 'product-launch-motion',
  'hyperframes-student-kit', 'huashu-design', 'design-engineering', 'seedance-camera-control', 'blockout',
];

describe('entries/video.json', () => {
  it('exists, names its domain and carries the entries schema id', () => {
    expect(videoFile, 'entries/video.json is missing').toBeDefined();
    expect(videoFile?.schema).toBe('external-skill-entries/1');
    expect(videoFile?.domain).toBe('video');
    expect(entries.length).toBe(51);
  });

  it('holds seven HyperFrames community Skills, fetched on demand and never the X licence card', () => {
    const community = [
      'camera-3d-captions', 'p5-paint-animation', 'duo', 'prod-by-claude', 'vox-explainer', 'day-in-my-life', 'session-story',
    ];
    for (const name of community) {
      const id = `hyperframes-community/${name}`;
      const entry = byId.get(id);
      expect(entry, `${id} is missing`).toBeDefined();
      expect(entry?.option, id).toBe('C');
      expect(entry?.visible, id).toBe(true);
      expect(entry?.path, id).toBe(`skills/${name}`);
      expect(entry?.fetch, id).toContain('SKILL.md');
    }
    expect(entries.filter(entry => entry.source === 'hyperframes-community').length).toBe(7);
    expect(byId.has('hyperframes-community/x-posting-license')).toBe(false);
    expect(sources.sources['hyperframes-community']?.commit).toBe('ba7a0bb6d3567d124c51f6074625043bfe0b32eb');
    expect(byId.get('hyperframes-community/duo')?.skip).toEqual(['assets/icons-instagram.svg', 'assets/icons-tiktok.svg']);
    expect(byId.get('hyperframes-community/session-story')?.licenceNote).toContain('LICENSE-ClaudeAnimationBase');
    expect(byId.get('hyperframes-community/prod-by-claude')?.licenceNote).toContain('AGPL-3.0');
    for (const name of ['day-in-my-life', 'session-story']) {
      expect(byId.get(`hyperframes-community/${name}`)?.notFor, name).toContain("anyone else's history");
    }
    const pin = testedPins.entries.find(row => row.id === 'hyperframes-community');
    expect(pin?.status, 'no community Skill has been run yet').toBe('candidate');
  });

  it('tells the reader to fetch HyperFrames Skills only once it is chosen, and to read a fetched Skill as a file', () => {
    const card = fs.readFileSync(path.join(SKILL_DIR, 'references', 'hyperframes.md'), 'utf8');
    expect(card).toContain('Nothing is fetched before HyperFrames is the chosen renderer.');
    expect(card).toContain('fetched one at a time, only when a shot asks for one');
    expect(card).toContain('the Skill tool answers "Unknown skill"');
    expect(card).toContain("with the host's own image reading");
    expect(card).toContain('Never pass `--describe` to `snapshot`');
    expect(card).toContain('## Lessons from a 45-second film (2026-12-17)');
    const skill = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
    expect(skill).toContain('Open a fetched `SKILL.md` with the file tool; the Skill tool cannot load it.');
    expect(skill).toContain('(references/fetching.md)');
    expect(skill.replace(/\r\n/g, '\n').length, 'room left under the 6,000-character cap').toBeLessThanOrEqual(5700);
    for (const role of ['registry/agents/subagent-motion-designer.md', 'registry/hosts/claude/agents/agency-motion-designer.md']) {
      const text = fs.readFileSync(path.join(ROOT, role), 'utf8');
      expect(text, role).toContain('Once HyperFrames is chosen, fetch its Skills through option C, and only then');
      expect(text, role).toContain('the Skill tool does not find it');
      expect(text, role).not.toContain('external-skill-catalog');
    }
  });

  // ADR 0116: the film routes that the marketing motion designer needs too.
  const IN_MARKETING = new Set(['hyperframes/hyperframes', 'hyperframes/hyperframes-cli', 'fframes/fframes-video']);

  it('marks every entry video, for the digital-agency Bundle, with in-house neighbours only', () => {
    for (const entry of entries) {
      expect(entry.modality, entry.id).toBe('video');
      expect(entry.bundles, entry.id).toEqual(IN_MARKETING.has(entry.id) ? ['digital-agency', 'marketing-media-production'] : ['digital-agency']);
      expect(sources.sources[entry.source], `${entry.id}: unknown source ${entry.source}`).toBeDefined();
      for (const neighbour of entry.neighbours ?? []) {
        expect(fs.existsSync(path.join(ROOT, 'registry', 'skills', neighbour, 'SKILL.md')), `${entry.id}: neighbour ${neighbour}`).toBe(true);
      }
    }
  });

  it('holds the six HyperFrames entries, all option C and visible, from the maker repository', () => {
    for (const id of HYPERFRAMES_IDS) {
      const entry = byId.get(id);
      expect(entry, `${id} is missing`).toBeDefined();
      expect(entry?.option, id).toBe('C');
      expect(entry?.visible, id).toBe(true);
      expect(entry?.source, id).toBe('hyperframes');
      expect(entry?.path, id).toBe(`skills/${id.split('/')[1]}`);
    }
    expect(byId.has('hyperframes/media-use'), 'media-use is left out (85 audio files)').toBe(false);
  });

  it('names previs and first-and-last-frame use in the Blockout entry and keeps its guards', () => {
    const entry = byId.get('blockout/blockout');
    expect(entry, 'blockout/blockout is missing').toBeDefined();
    expect(entry?.option).toBe('C');
    expect(entry?.visible).toBe(true);
    expect(entry?.source).toBe('blockout');
    expect(entry?.useWhen).toMatch(/previs/i);
    expect(entry?.useWhen).toMatch(/first[- ]and[- ]last[- ]frame/i);
    expect(entry?.notFor).toMatch(/plugin install/i);
    expect(entry?.notFor).toMatch(/global\b.*hooks/i);
    expect(entry?.notFor).toMatch(/canvas listening off/i);
    expect(entry?.notFor).toMatch(/keys\b.*only in Blockout's own key box/i);
    expect(entry?.notFor).toMatch(/Seedance recipe is option B/i);
  });

  // The pin review of 2026-12-29.
  it('follows the moved SaaS motion Skill, names what its hook does in Blockout, and keeps the student kit ids under its new repository name', () => {
    const saas = byId.get('saas-motion-kit/saas-motion-video');
    expect(saas?.path).toBe('skills/saas-motion-video');
    expect(saas?.useWhen).toContain('110 themes');
    expect(saas?.fetch).toEqual(['SKILL.md']);
    expect(saas?.notFor).toMatch(/SKILL\.md alone is only the outline/);
    for (const part of ['playbook/', 'creative/', 'components/', 'templates/', 'docs/themes/', 'tools/']) expect(saas?.notFor, part).toContain(part);
    expect(saas?.notFor).toMatch(/lies outside this entry/);
    expect(saas?.notFor).toMatch(/no KIT two folders above it[^.]*never the user's project/);
    expect(saas?.notFor).toMatch(/copy of the repository at this pin[^.]*KIT is the root of that copy[^.]*read first and run through uv/);
    const blockout = byId.get('blockout/blockout')?.notFor ?? '';
    expect(blockout).toMatch(/PreToolUse hook[^.]*AskUserQuestion[^.]*browser tab/);
    expect(blockout).toMatch(/image mode, \/render and \/upscale[^.]*paid[^.]*hidden recipe/i);
    expect(blockout).toMatch(/no other paid tool/i);
    expect(sources.sources['hyperframes-student-kit']?.repo).toBe('nateherkai/herk-edit-kit');
    const row = testedPins.entries.find(entry => entry.id === 'hyperframes-student-kit');
    expect(row?.name).toBe('nateherkai/herk-edit-kit');
    expect(row?.source).toBe('https://github.com/nateherkai/herk-edit-kit');
    const table = fs.readFileSync(path.join(SKILL_DIR, 'references', 'sources.md'), 'utf8').split('\n').find(line => line.startsWith('| `hyperframes-student-kit` |'));
    expect(table).toContain('`nateherkai/herk-edit-kit`');
    expect(table).toContain('was `nateherkai/hyperframes-student-kit`');
  });

  it('hides every entry that calls a paid service, with a reason, and offers no option B entry', () => {
    for (const id of HIDDEN_PAID_IDS) {
      const entry = byId.get(id);
      expect(entry, `${id} is missing`).toBeDefined();
      expect(entry?.visible, id).toBe(false);
      expect(entry?.option, `${id}: paid hidden entry has option B`).toBe('B');
      expect(typeof entry?.hiddenReason === 'string' && entry.hiddenReason.trim().length > 0, `${id}: hiddenReason`).toBe(true);
    }
    for (const id of HIDDEN_REFERENCE_IDS) {
      const entry = byId.get(id);
      expect(entry, `${id} is missing`).toBeDefined();
      expect(entry?.visible, id).toBe(false);
      expect(entry?.option, `${id}: reference-only entry`).toBe('reference');
      expect(entry?.hiddenReason, `${id}: reference-only hiddenReason`).toMatch(/reference only/i);
    }
    for (const entry of entries) {
      if (entry.option === 'B') expect(entry.visible, `${entry.id}: option B is never offered`).toBe(false);
    }
  });

  it('keeps the MengTo video entries and the motion sources in place', () => {
    for (const id of [
      'mengto/html-explainer-video', 'mengto/html-reel', 'mengto/video-to-superprompt', 'mengto/browser-video-recording',
      'reelforge/reelforge', 'animated-diagrams/animated-svg', 'hyperframes-motion-library/hyperframes-motion-library',
      'saas-motion-kit/saas-motion-video', 'product-launch-motion/product-launch-motion', 'huashu-design/huashu-design',
      'design-engineering/design-engineering', 'seedance-camera-control/cinematic-previs',
      'hyperframes-student-kit/cut-silences', 'hyperframes-student-kit/cut-mistakes', 'hyperframes-student-kit/edit-video',
      'hyperframes-student-kit/short-form-edit', 'hyperframes-student-kit/motion-showreel', 'hyperframes-student-kit/make-a-video',
      'hyperframes-student-kit/video-storytelling', 'hyperframes-student-kit/style-library',
    ]) {
      const entry = byId.get(id);
      expect(entry, `${id} is missing`).toBeDefined();
      expect(entry?.option, id).toBe('C');
      expect(entry?.visible, id).toBe(true);
    }
    expect(byId.get('saas-motion-kit/saas-motion-video')?.useWhen).toMatch(/human layer/i);
    expect(byId.get('seedance-camera-control/cinematic-previs')?.useWhen).toMatch(/Seedance/);
    expect(byId.get('huashu-design/huashu-design')?.licenceNote).toMatch(/no licence/i);
    for (const entry of entries.filter(item => item.source === 'hyperframes-student-kit')) {
      expect(entry.licenceNote, `${entry.id}: licenceNote names THIRD_PARTY_NOTICES.md`).toMatch(/THIRD_PARTY_NOTICES\.md/);
    }
  });

  it('puts every readBeforeRun path under a fetch item and never under skip', () => {
    for (const entry of entries) {
      for (const item of entry.scripts?.readBeforeRun ?? []) {
        const covered = entry.fetch.includes(item) || entry.fetch.some(folder => folder.endsWith('/') && item.startsWith(folder));
        expect(covered, `${entry.id}: ${item} is outside fetch`).toBe(true);
        const skipped = (entry.skip ?? []).some(skippedPath => {
          const prefix = skippedPath.replace(/\/+$/, '');
          return item === prefix || item.startsWith(`${prefix}/`);
        });
        expect(skipped, `${entry.id}: ${item} is in skip`).toBe(false);
        expect(/\.test\.mjs$/.test(item), `${entry.id}: ${item} is a test file, which is not run`).toBe(false);
      }
    }
  });

  it('skips the bulky or paid folders the upstream read named', () => {
    expect(byId.get('animated-diagrams/animated-svg')?.skip).toEqual(expect.arrayContaining(['docs/', 'examples/', 'assets/vendor/gsap/']));
    expect(byId.get('hyperframes-motion-library/hyperframes-motion-library')?.skip).toEqual(expect.arrayContaining(['renders/', 'redskill-submission/']));
    expect(byId.get('product-launch-motion/product-launch-motion')?.skip).toEqual(expect.arrayContaining(['legacy/', 'examples/']));
    expect(byId.get('huashu-design/huashu-design')?.skip).toEqual(expect.arrayContaining(['scripts/cloud/', 'scripts/design-gate-hook.sh']));
    expect(byId.get('huashu-design/huashu-design')?.scripts?.readBeforeRun).not.toContain('scripts/design-gate-hook.sh');
    for (const entry of entries.filter(item => item.source === 'mengto-skills')) {
      if (MENGTO_WITH_DEMO.has(entry.id)) {
        expect(entry.skip, `${entry.id}: skips demo/`).toContain('demo/');
      } else {
        expect(entry.skip ?? [], `${entry.id}: has no demo/ folder to skip`).not.toContain('demo/');
      }
    }
  });
});

describe('the eleven new sources', () => {
  it('pins each to a full commit with its licence, in sources.json and in the tested-pins list', () => {
    for (const id of NEW_SOURCES) {
      const source = sources.sources[id];
      expect(source, `${id}: not in sources.json`).toBeDefined();
      expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(source.readOn, id).toBe(id === 'hyperframes' ? '2026-12-25' : ['saas-motion-kit', 'blockout'].includes(id) ? '2026-12-29' : '2026-11-29');
      expect(source.licenceFile).toBe('LICENSE');
      expect(source.licenceClass).toBe('permissive');
      expect(source.cadence).toBe('monthly');
      const pin = testedPins.entries.find(entry => entry.id === id);
      expect(pin, `${id}: no tested-pins row`).toBeDefined();
      expect(pin?.kind).toBe('git-commit');
      expect(pin?.status).toBe('current');
      expect(pin?.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(pin?.pin.commit).toBe(source.commit);
      expect(pin?.policy).toEqual({ cadence: 'monthly', humanReview: true });
    }
    expect(sources.sources.hyperframes.commit).toBe('207bc8dae54dc9e51a3846787afb14b8b9fb8eac');
  });

  it('records each source and its commit in references/sources.md', () => {
    const text = fs.readFileSync(path.join(SKILL_DIR, 'references', 'sources.md'), 'utf8');
    for (const id of NEW_SOURCES) {
      expect(text.includes(`\`${id}\``), `${id} is not in sources.md`).toBe(true);
      expect(text.includes(sources.sources[id].commit), `${id}: commit is not in sources.md`).toBe(true);
    }
    expect(text).toMatch(/gkurt\/tegaki.*not indexed/i);
  });
});

describe('the HyperFrames card', () => {
  const CARD = path.join(SKILL_DIR, 'references', 'hyperframes.md');
  const card = fs.existsSync(CARD) ? fs.readFileSync(CARD, 'utf8') : '';

  it('exists, is linked from SKILL.md, and SKILL.md stays within its size', () => {
    expect(fs.existsSync(CARD), 'references/hyperframes.md is missing').toBe(true);
    const skill = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
    expect(skill).toContain('(references/hyperframes.md)');
    expect(skill.split('\n').length).toBeLessThanOrEqual(90);
    expect(skill.length).toBeLessThanOrEqual(6000);
  });

  it('names the exact CLI pin and Remotion, and never an unpinned install', () => {
    expect(card).toContain('hyperframes@0.10.70');
    expect(card).toMatch(/Remotion/);
    expect(card).not.toMatch(/@latest/);
    expect(card).not.toMatch(/npx skills add/);
    expect(card).not.toMatch(/npx hyperframes(?!@0\.10\.70\b)/);
    const npmInstallLines = card.split(/\r?\n/).filter(line => /\bnpm\s+(?:install|i)\b/.test(line));
    expect(npmInstallLines.length).toBeGreaterThan(0);
    for (const line of npmInstallLines) {
      if (/\bhyperframes\b/.test(line)) {
        expect(line, 'npm install line naming hyperframes must pin @0.10.70').toContain('hyperframes@0.10.70');
        expect(line, 'npm install line must not name hyperframes without @0.10.70').not.toMatch(/\bhyperframes(?!@0\.10\.70\b)/);
      }
    }
    expect(card).not.toMatch(/(?:^|[\s`'"(])(?:-g|--global)(?=$|[\s`'").,;:])/);
    expect(card).toContain('passed the security check of ADR 0099 on 2026-12-25');
    expect(card).toMatch(/user's yes/i);
    expect(card).toMatch(/\bcurrent\b/);
    expect(card).toContain('0099-hyperframes-follows-latest-after-a-security-check.md');
    expect(card).toMatch(/Windows only/);
    expect(card).not.toMatch(/\bcandidate\b/i);
  });

  it('records the npm pin as a current row used by the card', () => {
    // The id `hyperframes` belongs to the git-commit row of the source, and ids are unique.
    const row = testedPins.entries.find(entry => entry.kind === 'npm' && entry.name === 'hyperframes');
    expect(row, 'no hyperframes npm row').toBeDefined();
    expect(row?.id).toBe('hyperframes-npm');
    expect(row?.status).toBe('current');
    expect(row?.checked.on).toBe('2026-12-25');
    expect(row?.pin).toEqual({ version: '0.10.70', publishedAt: '2026-12-25' });
    expect(row?.policy).toEqual({ cadence: 'weekly', track: 'latest', decided: { by: 'maintainer', on: '2026-12-18', adr: 'docs/adr/0099-hyperframes-follows-latest-after-a-security-check.md' } });
    expect(row?.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(row?.usedBy).toEqual([{ path: 'registry/skills/external-skill-catalog/references/hyperframes.md', match: 'hyperframes@0.10.70' }]);
  });
});
