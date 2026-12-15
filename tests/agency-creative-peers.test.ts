// ADR 0092: the digital-agency creatives share one capability map (audiovisual-review references/creative-peers.md) and ask
// each other for assets through the lead by default, directly only in team mode when the brief names the peer. Text only.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const MAP = 'registry/skills/audiovisual-review/references/creative-peers.md';

/** The text from a `## ` heading to the next `## ` heading (or the end). */
function section(text: string, heading: string, where: string): string {
  const start = text.indexOf(`\n${heading}\n`);
  expect(start, `${where} has "${heading}"`).toBeGreaterThanOrEqual(0);
  const next = text.indexOf('\n## ', start + heading.length + 2);
  return text.slice(start, next < 0 ? undefined : next);
}

interface StackEntry { option: string; status?: string; tasks: string[]; runtime?: string }
const offered = (modality: string): StackEntry[] =>
  (JSON.parse(read(`registry/skills/creative-tech-triage/references/stacks/${modality}.json`)).entries as StackEntry[]).filter(
    (e) => e.option === 'A' && e.status !== 'held',
  );
const RUNTIME_NAMES: Record<string, string> = {
  'stable-diffusion-cpp': 'stable-diffusion.cpp',
  comfyui: 'ComfyUI',
  mflux: 'mflux',
  fastmetal: 'FastMetal',
  'audio-cpp': 'audio.cpp',
  'trellis-cpp': 'trellis.cpp',
  'python-tier': 'Python tier',
};
const ROWS: Record<string, string> = { image: '| Creative designer |', video: '| Motion designer |', sound: '| Sound designer |', '3d': '| 3D designer |' };
const row = (modality: string): string => {
  const map = read(MAP);
  const start = map.indexOf(ROWS[modality]);
  expect(start, `map row ${ROWS[modality]}`).toBeGreaterThanOrEqual(0);
  return map.slice(start, map.indexOf('\n', start));
};

// Cline renders the canonical body into `.cline/agents/*.yml`, Antigravity copies it as-is and Codex links it from AGENTS.md,
// so no host's tool or team word may sit in the canonical text (tests/subagent-comms.test.ts bans the same tool names elsewhere).
const HOST_WORDS = /SendMessage|send_message|invoke_subagent|team_send_message|Agent Teams?\b|CLAUDE_CODE_|\bCline\b|Antigravity|\bCodex\b|ToolSearch/;

describe('the shared capability map', () => {
  it('lives in audiovisual-review and its SKILL.md links it', () => {
    expect(fs.existsSync(path.join(ROOT, MAP))).toBe(true);
    expect(read('registry/skills/audiovisual-review/SKILL.md')).toContain('(references/creative-peers.md)');
  });

  for (const modality of Object.keys(ROWS)) {
    const needs = [...new Set(offered(modality).flatMap((e) => e.tasks))];
    const runtimes = [...new Set(offered(modality).map((e) => e.runtime as string))];
    it(`${modality}: the owner's row names every option A need (${needs.join(', ')}) and runtime of its triage stack`, () => {
      const r = row(modality);
      for (const n of needs) expect(r, n).toContain(`\`${n}\``);
      for (const rt of runtimes) {
        expect(RUNTIME_NAMES[rt], `display name for ${rt}`).toBeTruthy();
        expect(r, rt).toContain(RUNTIME_NAMES[rt]);
      }
    });
  }

  it('says what each creative makes and from which inputs', () => {
    expect(row('image')).toMatch(/Stills[\s\S]*image edits[\s\S]*control images/);
    expect(row('video')).toMatch(/video clips[\s\S]*generated footage/);
    expect(row('sound')).toMatch(/speech[\s\S]*music[\s\S]*sound effects/);
    expect(row('3d')).toMatch(/GLB meshes[\s\S]*PNG renders/);
    expect(read(MAP)).toContain('| Owner | Makes | From which inputs | Local routes (option A in `creative-tech-triage`) | Other routes |');
  });

  it('sets the asset request protocol on the existing peers rules', () => {
    const m = read(MAP);
    expect(m).toContain('**Relay mode is the default.**');
    expect(m).toContain('a `delegate` entry under `Requests for the lead`');
    expect(m).toMatch(/question about an asset[\s\S]{0,120}goes under `Open items`/);
    expect(m).toContain('**Team mode only when your brief names the peer.**');
    expect(m).toContain('at most two exchanges per pair and one directed question per peer per planning round');
    expect(m).toMatch(/outside the accepted plan goes to the lead as a `delegate` entry/);
  });

  it('defines one hand-over record and the order of dependencies', () => {
    const m = read(MAP);
    for (const field of ['**Path**', '**Format**', '**Rights and provenance**', '**Fingerprints for motion**', '**What was checked**']) expect(m, field).toContain(field);
    expect(m).toMatch(/canonical timeline fingerprint, the scene and frame range, and the source hashes/);
    expect(m).toContain('Still, then motion, then sound');
    expect(m).toContain('Mesh, then render, then motion');
    expect(m).toMatch(/A change upstream invalidates what was made from it/);
  });

  it('stays host-neutral', () => {
    expect(read(MAP)).not.toMatch(HOST_WORDS);
  });
});

const ROLES = [
  {
    who: 'creative designer',
    canonical: 'registry/agents/subagent-marketing-creative-designer.md',
    native: 'registry/hosts/claude/agents/agency-creative-designer.md',
    self: 'creative-designer',
    handsOver: [/pixel size/, /colour profile/, /provenance/],
  },
  {
    who: 'motion designer',
    canonical: 'registry/agents/subagent-motion-designer.md',
    native: 'registry/hosts/claude/agents/agency-motion-designer.md',
    self: 'motion-designer',
    handsOver: [/timeline fingerprint/, /frame range/, /event sidecar/],
  },
  {
    who: 'sound designer',
    canonical: 'registry/agents/subagent-sound-designer.md',
    native: 'registry/hosts/claude/agents/agency-sound-designer.md',
    self: 'sound-designer',
    handsOver: [/loudness/, /timeline fingerprint/, /stems/],
  },
  {
    who: '3D designer',
    canonical: 'registry/agents/subagent-3d-designer.md',
    native: 'registry/hosts/claude/agents/agency-3d-designer.md',
    self: '3d-designer',
    handsOver: [/GLB/, /source hashes/, /triangle count/],
  },
] as const;
const PEER_TYPES = {
  canonical: { 'creative-designer': 'subagent-marketing-creative-designer', 'motion-designer': 'subagent-motion-designer', 'sound-designer': 'subagent-sound-designer', '3d-designer': 'subagent-3d-designer' },
  native: { 'creative-designer': 'agency-creative-designer', 'motion-designer': 'agency-motion-designer', 'sound-designer': 'agency-sound-designer', '3d-designer': 'agency-3d-designer' },
} as const;
const HEADING = '## Creative peers and asset requests';

describe('each creative role points at the map and asks through the lead', () => {
  for (const r of ROLES) {
    for (const kind of ['canonical', 'native'] as const) {
      const file = r[kind];
      it(`${r.who} (${kind}): reads the map, relays by default, names its peers' types and what it hands over`, () => {
        const s = section(read(file), HEADING, file);
        expect(s).toContain('`audiovisual-review`');
        expect(s).toContain('`references/creative-peers.md`');
        expect(s).toMatch(/`delegate` entry under `Requests for the lead`/);
        expect(s).toMatch(/[Tt]eam mode[^.]*only when (your|the) brief names (the|that) peer/);
        for (const [key, type] of Object.entries(PEER_TYPES[kind])) {
          if (key === r.self) continue;
          expect(s, `${file} names ${type}`).toContain(`\`${type}\``);
        }
        for (const re of r.handsOver) expect(s, `${file} hands over ${re}`).toMatch(re);
        expect(s, 'does not restate the shutdown protocol').not.toMatch(/shutdown_request|shutdown_response/);
      });
    }
    it(`${r.who}: the canonical text is host-neutral and the Claude projection names the Claude team mode`, () => {
      expect(section(read(r.canonical), HEADING, r.canonical)).not.toMatch(HOST_WORDS);
      const n = section(read(r.native), HEADING, r.native);
      expect(n).toContain('`SendMessage`');
      expect(n).toMatch(/Agent Team/);
      expect(n).toContain('`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`');
    });
  }

  it('the creative designer keeps the section to the digital-agency Bundle and hands over a hash wherever it holds a shell (ADR 0093)', () => {
    for (const file of [ROLES[0].canonical, ROLES[0].native]) {
      const s = section(read(file), HEADING, file);
      expect(s).toContain('digital-agency');
      expect(s).toContain('SHA-256');
      expect(s).not.toContain('You have no shell');
    }
    expect(section(read(ROLES[0].canonical), HEADING, 'canonical'), 'other hosts may give the role no shell').toMatch(/Without a shell you hand over no hash/);
  });
});

describe('review fixes: what the protocol does not take away', () => {
  it('a canonical role falls back to `Open items` on a host without `Requests for the lead`', () => {
    for (const r of ROLES) expect(section(read(r.canonical), HEADING, r.canonical)).toMatch(/otherwise the same fields under `Open items`/);
    expect(section(read(LEAD.canonical), LEAD_HEADING, LEAD.canonical)).toMatch(/or the same fields under `Open items` on a host without that section/);
  });

  it("a role's own proof frames and scratch material stay its own, and formal delivery still goes through the lead", () => {
    for (const r of ROLES) for (const file of [r.canonical, r.native]) {
      const s = section(read(file), HEADING, file);
      expect(s, file).toContain('your own proof frames, contact sheets, scratch material and references stay yours');
      expect(s, file).toContain('the formal delivery of an asset still goes to the lead in your report');
    }
  });

  it('the 3D designer installed alone has no creative peers to ask', () => {
    for (const file of [ROLES[3].canonical, ROLES[3].native]) expect(section(read(file), HEADING, file)).toMatch(/Installed alone \(the `agency-3d-production` Bundle\), you have no creative peers/);
  });

  it('the creative designer does not list audiovisual-review in its canonical skills list (the marketing Bundles install her without it)', () => {
    const fm = read(ROLES[0].canonical).split('\n---\n')[0];
    expect(fm).not.toMatch(/\n {2}- audiovisual-review\n/);
  });

  it('sound asks only the hand-over fields that apply, and scratch narration may precede the timing approval', () => {
    for (const file of [ROLES[2].canonical, ROLES[2].native]) expect(section(read(file), HEADING, file)).toContain('Standalone audio keeps your own cue record.');
    expect(read(MAP)).toContain('scratch narration from the sound designer may come before the timing approval');
  });
});

const LEAD = { canonical: 'registry/agents/orchestrator-digital-agency.md', native: 'registry/hosts/claude/agents/orchestrator-digital-agency.md' } as const;
const LEAD_HEADING = '## Routing creative assets';

describe('the lead routes creative assets', () => {
  for (const kind of ['canonical', 'native'] as const) {
    const file = LEAD[kind];
    it(`${kind}: owner per asset type, order of dependencies, and the hand-over back to the requester`, () => {
      const s = section(read(file), LEAD_HEADING, file);
      expect(s).toContain('`references/creative-peers.md`');
      for (const type of Object.values(PEER_TYPES[kind])) expect(s, type).toContain(`\`${type}\``);
      expect(s).toMatch(/still, then image-to-video, then sound/);
      expect(s).toMatch(/mesh, then render, then motion/);
      expect(s).toMatch(/`delegate` entr/);
      expect(s).toMatch(/hand-over record/);
      expect(s).toMatch(/same specialist|requester/);
      expect(s).toContain('`agency-3d-production`');
      expect(s).not.toMatch(/shutdown_request/);
    });
  }
  it('canonical is host-neutral; the Claude copy names SendMessage and Agent Teams', () => {
    expect(section(read(LEAD.canonical), LEAD_HEADING, LEAD.canonical)).not.toMatch(HOST_WORDS);
    const n = section(read(LEAD.native), LEAD_HEADING, LEAD.native);
    expect(n).toContain('`SendMessage`');
    expect(n).toMatch(/Agent Team/);
  });
});
