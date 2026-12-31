import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SKILL = 'registry/skills/product-label-wrap';
const read = (file: string): string => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

const PYTHON = ['python3', 'python', 'py'].find(cmd => spawnSync(cmd, ['-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).status === 0);

/**
 * Runs label_wrap.py without its graphics packages: cv2 and numpy are stand-ins, and each command only notes the folder it is given.
 * `render` is the real one, with the start of the drawing program caught.
 */
const PATHS = `
import json, sys
from unittest.mock import MagicMock
sys.modules["cv2"] = sys.modules["numpy"] = MagicMock()
sys.path.insert(0, sys.argv[1])
import label_wrap, turn_3d
seen, calls = {}, []
files = ["--clip", "in/clip.mp4", "--masks", "in/masks"]
commands = {
    "shot": files + ["--depth", "in/depth.png", "--art", "in/art.png"], "can": [], "flat": [], "check": [],
    "panel": files + ["--font", "in/font.ttf"], "model": ["--art", "in/art.png"], "turn": ["--clip", "in/clip"],
}
for name, more in commands.items():
    module = turn_3d if name in ("model", "turn") else label_wrap
    setattr(module, "cmd_" + name, lambda a, name=name: seen.update({name: vars(a)}))
    sys.argv = ["label_wrap.py", name, "--dir", "work/shot", *more]
    label_wrap.main()
label_wrap.subprocess = MagicMock(run=lambda cmd, **more: calls.append([cmd, more["cwd"]]))
folder = label_wrap.Path(seen["can"]["dir"])
label_wrap.render(folder, MagicMock(gloss=1, edge_soft=1), folder / "film.mp4")
print("RESULT" + json.dumps([seen, calls]))
`;

describe('product-label-wrap', () => {
  it.skipIf(!PYTHON)('takes a shot folder relative to where the command runs, for every command', () => {
    const cwd = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'label-wrap-')));
    try {
      const run = spawnSync(PYTHON!, ['-B', '-c', PATHS, path.resolve(SKILL, 'scripts')], { cwd, encoding: 'utf8' });
      expect(run.status, run.stderr).toBe(0);
      const [seen, calls] = JSON.parse(run.stdout.split('RESULT')[1]!) as [Record<string, Record<string, string>>, [string[], string][]];
      const shot = path.join(cwd, 'work', 'shot');
      expect(Object.keys(seen)).toHaveLength(7);
      // The drawing programs start inside the shot folder, so a relative folder would be looked up twice.
      for (const [command, args] of Object.entries(seen)) expect(args.dir, command).toBe(shot);
      const [[command, startsIn]] = calls as [[string[], string]];
      expect(startsIn).toBe(shot);
      expect(command[command.indexOf('--art') + 1]).toBe(path.join(shot, 'art.png'));
      expect(command[command.indexOf('--out') + 1]).toBe(path.join(shot, 'film.mp4'));
      // The other inputs are read before any program starts, from the folder the user is in.
      expect(seen.shot!.clip).toBe('in/clip.mp4');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  const skill = read(`${SKILL}/SKILL.md`);

  it('is a runbook Skill with the seven sections', () => {
    expect(skill).toMatch(/^---\nname: product-label-wrap\n/);
    for (const heading of ['Overview & Purpose', 'Execution Triggers', 'Input & Output Requirements', 'Step-by-Step Execution Runbook', 'Code & Config Exemplars', 'Edge Cases & Error Recovery', 'Verification Checklist']) {
      expect(skill, heading).toContain(`## ${heading}`);
    }
    for (const link of ['references/route.md', 'references/checks.md', 'NOTICE.md']) {
      expect(skill, link).toContain(`(${link})`);
      expect(existsSync(`${SKILL}/${link}`), link).toBe(true);
    }
  });

  it('runs the route on this computer and never lets the video model draw the label', () => {
    for (const part of ['`new-picture`', '`image-to-video`', 'card_steps.py words', 'card_steps.py depth', 'label_wrap.py shot', 'label_wrap.py check', 'without the user\'s yes']) expect(skill, part).toContain(part);
    expect(skill).toContain('Asking the video model to draw the label');
  });

  it('names the source, the pinned commit and the maintainer\'s licence decision, with both licence texts beside the code', () => {
    const notice = read(`${SKILL}/NOTICE.md`);
    for (const part of ['https://github.com/gokayfem/imprint-glsl', '`6e0b883`', "MIT by the maintainer's decision", 'no licence file of its own']) expect(notice, part).toContain(part);
    for (const file of ['glsl-studies.txt', 'shader-skills.txt']) expect(read(`${SKILL}/scripts/imprint/licenses/${file}`), file).toMatch(/^MIT License\n/);
  });

  it('marks every change to their code', () => {
    for (const file of ['media.py', 'print.glsl', 'render.py', 'pin.py']) expect(read(`${SKILL}/scripts/imprint/${file}`), file).toContain('product-label-wrap:');
    for (const file of ['check.py', 'designs.py', 'motion.py', 'outline.py', 'projection.py', 'register.py', 'surface_fit.py', 'track.py']) expect(read(`${SKILL}/scripts/imprint/${file}`), file).not.toContain('product-label-wrap');
  });

  it('lays a wide wrap once around the can, chosen by the art\'s shape', () => {
    // The pilot's motion designer found that a full wrap was squeezed into the 2-radian front label.
    expect(read(`${SKILL}/scripts/imprint/print.glsl`)).toMatch(/#if FULL_WRAP==1\n\s+p\.x=float\(ART_U0\)\+\(mix\(x,a\*radius,bend\*WRAP\)-localSpin\)\/6\.28318530718;/);
    expect(read(`${SKILL}/scripts/imprint/render.py`)).toContain('defines.update(FULL_WRAP=1, ART_U0=float(args.wrap_u0))');
    const driver = read(`${SKILL}/scripts/label_wrap.py`);
    expect(driver).toContain('choices=["auto", "front", "full"], default="auto"');
    expect(driver).toContain('cut = art_for(S, front * math.pi, "once around the straight wall", fill=a.fit == "height", band=band)');
    expect(skill).toContain('`--wrap full`');
  });

  it('prints on the straight wall only, with one can shape for the clip', () => {
    // The maintainer's verdict on the pilot: the label changed shape and wobbled. It ran rim to rim over the
    // shoulder and the bevel, and it followed a generated can whose outline breathes.
    const driver = read(`${SKILL}/scripts/label_wrap.py`);
    expect(driver).toContain('def wall_rows(S, track, distrust=()):');
    expect(driver).toContain('y0 = np.maximum(sm[:, 0], top)');
    expect(driver).toContain('smooth, aspect = rigid_outline(qa, keep)');
    expect(skill).toContain("The label sits on the can's straight wall");
    // Their shader lays the art over the whole outline, lid to base: the band only straightens the curve.
    expect(driver).toContain('full_h = int(round(art.shape[0] / (y1 - y0)))');
    expect(driver).toContain('choices=["height", "pad"], default="height"');
  });

  it('builds a turning can in 3D first and prints the label from the same camera', () => {
    // The maintainer rejected the `can` route's films on generated clips and passed the 3D-first film F (2026-12-21).
    const turn = read(`${SKILL}/scripts/turn_3d.py`);
    const driver = read(`${SKILL}/scripts/label_wrap.py`);
    const card = read(`${SKILL}/scripts/card_steps.py`);
    expect(driver).toContain('from turn_3d import add_parsers');
    expect(driver).toContain('from turn_3d import check');
    expect(turn).toContain('return {"model": cmd_model, "turn": cmd_turn}');
    expect(turn).toContain('FRAMES = 124');
    expect(card).toContain('"9": {"class_type": "MiniMaxH3ReferenceToVideo"');
    expect(card).toContain('control_video=["2", 0]');
    // A round can's depth does not show the turn: marks the video model paints stand still while the label turns.
    expect(turn).toContain('make the clip again with a dry, plain can');
    for (const part of ['label_wrap.py model', 'card_steps.py guided', 'label_wrap.py turn', '**dry, plain**', 'no water droplets']) expect(skill, part).toContain(part);
  });

  it('keeps MiniMax H3 out of the territories its licence leaves out', () => {
    for (const text of [skill, read(`${SKILL}/references/route.md`)]) expect(text).toContain('the EU, the UK, South Korea');
    expect(read(`${SKILL}/NOTICE.md`)).toContain('`scripts/turn_3d.py` (the turning-can route) are ours');
  });

  it('prints panel controls with imprint-panels\' code, pinned and marked, without their media', () => {
    // The maintainer passed films G (push-in) and H (orbit) on our own clips, 2026-12-21.
    const notice = read(`${SKILL}/NOTICE.md`);
    for (const part of ['https://github.com/gokayfem/imprint-panels', '`66e8d70`', 'MIT', 'Not used from it:']) expect(notice, part).toContain(part);
    expect(read(`${SKILL}/scripts/panels/LICENSE`)).toMatch(/^MIT License\n/);
    for (const file of ['art.py', 'lock.py', 'render.py', 'track.py', 'inclination.py']) expect(read(`${SKILL}/scripts/panels/${file}`), file).toContain('product-label-wrap:');
    for (const file of ['check.py', 'outline.py']) expect(read(`${SKILL}/scripts/panels/${file}`), file).not.toContain('product-label-wrap');
    for (const dir of ['media', 'assets', 'output']) expect(existsSync(`${SKILL}/scripts/panels/${dir}`), dir).toBe(false);
    const driver = read(`${SKILL}/scripts/label_wrap.py`);
    // A clip with no lid or cabinet lines has no seams to measure; Windows reads their panel.json as UTF-8 only in this mode.
    expect(read(`${SKILL}/scripts/panels/inclination.py`)).toContain('float(np.median(errors)) if len(errors) else None');
    expect(driver).toContain('PYTHONUTF8="1"');
    expect(driver).toMatch(/route = .*\n    if route == "turn":[\s\S]*?\n    if route == "panel":\n        return check_panel\(S\)\n    their\(S\)/);
    for (const part of ['label_wrap.py panel', 'card_steps.py clicks', '16:9 (Widescreen)', '`panel.json`']) expect(skill, part).toContain(part);
  });

  it('keeps the graphics-card steps to the local ComfyUI and to the standard library', () => {
    const card = read(`${SKILL}/scripts/card_steps.py`);
    expect(card).toContain('SERVER = "http://127.0.0.1:8188"');
    expect(card).toContain('ComfyUI is busy');
    for (const line of card.split('\n').filter(l => /^(import|from) /.test(l))) expect(line, line).toMatch(/^(import (argparse|json|sys|time|urllib\.parse|urllib\.request|uuid)|from pathlib import Path)$/);
  });
});

describe('the lead hands the label job over with one fixed line', () => {
  const canonical = read('registry/agents/orchestrator-digital-agency.md');
  const claude = read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
  const lines = read('registry/skills/creative-direction/references/brief-lines.md');
  const line = /^Label: (First step,.*)$/m.exec(lines)?.[1] ?? '';

  it('says the same words in both lead files and has a slot in the brief template', () => {
    for (const part of ['`product-label-wrap`', '`label_wrap.py`', '`check` figures']) expect(line, part).toContain(part);
    expect(canonical).toContain(`> Label: ${line}`);
    expect(claude).toMatch(/^Label: <only for the motion designer, /m);
    for (const text of [canonical, lines]) expect(text).toContain('**A label on a product in a clip.**');
  });

  it('gives the lead the three routes, one owner and the fixes for the typical failures, in the same words on every host', () => {
    // The maintainer asked that the leads can sort the typical problems of the label Skill (2026-12-21).
    const block = (text: string): string => text.slice(text.indexOf('**Which route, and who.**'), text.indexOf('the figures are a help.') + 'the figures are a help.'.length);
    // The Skill ships with teams that have nobody of that name, so it says the role; every other word is the same.
    const lead = block(read(`${SKILL}/references/lead.md`));
    expect(lead.length).toBeGreaterThan(500);
    // The Skill also ships with marketing-media-production, which has no 3D designer.
    expect(block(canonical).replaceAll('Arda', 'the 3D designer')).toBe(lead.replace('and, with a 3D designer on the team, offer', 'and offer'));
    for (const part of ['`model`', '`turn`', '`can`', '`flat`', '`panel`', 'the EU, the UK, South Korea or the USA', 'Never give one label job to both the motion designer and the 3D designer', '**When the label film comes back wrong.**', 'a dry, plain can', 'clicks on the glass', 'the user\'s eye is the verdict']) expect(lead, part).toContain(part);
  });

  it('the 3D designer knows when the label Skill is theirs, and ships it', () => {
    const files = ['registry/agents/subagent-3d-designer.md', 'registry/hosts/claude/agents/agency-3d-designer.md'];
    const section = (file: string): string => { const t = read(file); const i = t.indexOf('## A client\'s label on a product'); return t.slice(i, t.indexOf('\n## ', i + 3)); };
    expect(section(files[1]).length).toBeGreaterThan(500);
    expect(section(files[0])).toBe(section(files[1]));
    for (const part of ['`product-label-wrap`', 'the `Label:` line', 'a user who works with you directly', 'do not run the route beside them', 'a texture on the mesh', 'Never ask a video model to draw a label']) expect(section(files[1]), part).toContain(part);
    expect(read(files[0])).toMatch(/^skills: \[.*product-label-wrap.*\]$/m);
    const bundles = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills?: string[] }> };
    expect(bundles.bundles['digital-agency']?.skills).toContain('product-label-wrap');
  });

  it('the motion designer knows the route on every host', () => {
    for (const file of ['registry/agents/subagent-motion-designer.md', 'registry/hosts/claude/agents/agency-motion-designer.md']) {
      expect(read(file), file).toContain('`product-label-wrap`');
    }
  });
});

describe('the label route is found in the workflow index and shipped with the agency', () => {
  it('stands under image-to-video and is found from the user\'s words', () => {
    const jobs = JSON.parse(read('registry/skills/creative-tech-triage/references/workflows/jobs.json')) as { jobs: { id: string; say: string; ours?: { run?: string }[] }[] };
    const job = jobs.jobs.find(j => j.id === 'image-to-video');
    expect(job?.ours?.some(o => o.run?.includes('(product-label-wrap)'))).toBe(true);
    expect(job?.say).toContain('our label on the can in the clip');
    expect(read('registry/skills/creative-tech-triage/references/workflows/index.md')).toContain('label_wrap.py model and turn, can, flat or panel (product-label-wrap)');
  });

  it('is in the digital-agency and full Bundles', () => {
    const bundles = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills?: string[] }> };
    for (const name of ['digital-agency', 'full']) expect(bundles.bundles[name]?.skills, name).toContain('product-label-wrap');
  });
});
