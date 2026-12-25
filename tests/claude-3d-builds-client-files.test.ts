import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADR 0115, decision 9 (the maintainer, 2026-12-25) - four more uses of Claude 3D Builds: a client's own 3D file, laser and cardboard files, a
 * GLB from the client's CAD file, and "will it hold?". The detail stands in one place, the 3D Builds page of the publishing Skill.
 */
const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const PAGE = 'registry/skills/design-artifact-publishing/references/3d-builds.md';
const section = (title: string): string => {
  const part = read(PAGE).split(/^## /m).find(text => text.startsWith(`${title}\n`));
  expect(part, `section "${title}"`).toBeDefined();
  return part!;
};
const LEADS = ['registry/agents/orchestrator-digital-agency.md', 'registry/hosts/claude/agents/orchestrator-digital-agency.md'];
const DESIGNERS = ['registry/agents/subagent-3d-designer.md', 'registry/hosts/claude/agents/agency-3d-designer.md'];
const paragraph = (file: string, start: string): string => {
  const line = read(file).split('\n').find(text => text.startsWith(start));
  expect(line, `${file}: ${start}`).toBeDefined();
  return line!;
};

describe("the client's own file", () => {
  it('works on a copy, asks for permission and for the unit, and says what is lost', () => {
    const text = section("A client's own 3D file");
    for (const fact of [/never change the original/i, /copy/, /may (?:the user|they) use/i, /STEP, STL, 3MF or OBJ/, /no unit[^.]*ask/i, /3MF loses its colours/, /sculpted[^.]*STEP/, /--redraw/, /--compare/, /GLB is refused/]) expect(text).toMatch(fact);
  });

  it('checks a STEP for deleted parts before it leaves the house, and says what stays on the page', () => {
    const text = section("A client's own 3D file");
    for (const fact of [/deleted/, /before you hand over a STEP/i, /--remove/, /original stays readable on the page/i, /STL or 3MF/]) expect(text).toMatch(fact);
  });

  it('tells the user about the copies that the build command leaves in the temp folder', () => {
    const text = section("A client's own 3D file");
    for (const fact of [/`cad-`/, /temp folder/, /delete them only when the user says so/]) expect(text).toMatch(fact);
  });

  it('says that the file can stay on this computer, and how a first-time user gets the build files', () => {
    const text = section("A client's own 3D file");
    for (const fact of [/hosted/, /stay on this computer/, /first time/i, /new page/, /go-ahead/, /checksum/]) expect(text).toMatch(fact);
  });
});

describe('laser and cardboard', () => {
  it('asks what the workshop needs before the export, and promises no real cut', () => {
    const text = section('Laser, cardboard and other sheet work');
    for (const fact of [/--dxf/, /--svg/, /--pdf/, /outlines/, /before the export/, /sheet thickness/i, /cutting width/i, /test piece/, /no real cut was made/i, /ENGRAVE/]) expect(text).toMatch(fact);
  });
});

describe('the GLB from the CAD file of a client', () => {
  it('is the one exception to "only designed here"', () => {
    const text = section('The object on a web page or in a film');
    expect(text).toMatch(/the client's own CAD file/);
    expect(text).toMatch(/no reason to offer 3D Builds for a scene, a web viewer or a game asset/);
    for (const file of [...DESIGNERS, 'registry/hosts/claude/agents/orchestrator-digital-agency.md']) expect(read(file), file).toMatch(/one exception is the client's own CAD file/);
  });
});

describe('will it hold?', () => {
  it('is always an estimate with its limits, and a person decides where people could be hurt', () => {
    const text = section('Will it hold?');
    for (const fact of [/weight/, /how long/, /estimate/, /screws/, /tipping/, /heat/, /repeated/, /never (?:say )?"safe"/i, /overhead/, /seat/, /child/, /climb/, /vehicle/, /qualified person/, /also after an estimated pass/i, /rule of thumb/]) expect(text).toMatch(fact);
  });
});

describe('the refusal of weapons', () => {
  const REFUSAL = /weapons and weapon parts[^.]*also in a file the client brings, and for changes, exports and strength tests/;
  it('covers files, changes, exports and strength tests, not only new designs', () => {
    expect(read(PAGE)).toMatch(REFUSAL);
    for (const file of [...DESIGNERS, 'registry/hosts/claude/agents/orchestrator-digital-agency.md', 'registry/skills/creative-tech-triage/references/stacks/3d.json']) expect(read(file), file).toMatch(REFUSAL);
  });
  it('comes before the first look at a file: stop, and change, measure, convert or test nothing', () => {
    expect(section("A client's own 3D file")).toMatch(/weapon[^.]*stop[^.]*(?:change|convert|test)/i);
  });
});

describe('how a user gets there', () => {
  it.each(LEADS)('%s knows the words of the user and points to the page', file => {
    const text = paragraph(file, 'An object somebody will print, cut or build');
    for (const words of [/"the client sent a STEP file"/, /"make the hole bigger"/, /"for the laser cutter"/, /"out of cardboard"/, /"we only have a CAD file"/, /"will it hold 5 kg\?"/, /never (?:answer )?by rule of thumb/, /`references\/3d-builds\.md` of `design-artifact-publishing` before you answer/]) expect(text).toMatch(words);
  });
  it.each(DESIGNERS)('%s names the four uses and where the steps stand', file => {
    const text = paragraph(file, '**An object to print, cut or build**');
    for (const words of [/client's own (?:3D )?file/, /laser/, /cardboard/, /will it hold/, /`design-artifact-publishing`/]) expect(text).toMatch(words);
  });
  it('is said in the go-ahead: a client file in the design leaves the project too', () => {
    for (const file of [PAGE, 'src/core/native-publishing.ts', 'registry/skills/creative-tech-triage/references/3d.md']) expect(read(file), file).toContain('the design, with any client file in it, leaves the project for a private page on your claude.ai account. It makes print and cutting files (STL, 3MF, STEP, DXF, SVG).');
  });
});
