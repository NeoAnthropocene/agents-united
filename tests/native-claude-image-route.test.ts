import fs from 'node:fs';
import path from 'node:path';
import yaml from 'yaml';
import { describe, expect, it } from 'vitest';
import { nativeText, NATIVE_AGENTS_DIR } from './helpers/native-roles.js';
import { heldTools, seesEveryServer } from './helpers/held-tools.js';

/**
 * Plan 036 S19, ADR 0049, as amended by ADR 0079: the creative designers may generate photographs through the optional `image-gen` server. The skill that
 * teaches it and the install route are the previous step (S18). This step is the grant and the offer, and the tests pin what must stay true of them: the
 * grant is the one tool and not the server; only the two creative designers and the two leads that carry them hold it; the canonical creative designer and the
 * canonical digital-agency lead declare the server by name, and every bundle that holds the creative designer lists it as an optional extra and never as a
 * required server; the Antigravity catalog has no entry for it; her body and the lead's say when the route may be used and what the user is told; the
 * decision is recorded; the live test is gated, not claimed.
 *
 * Amended 2026-10-09 (the maintainer: the latest tag of the package, the other providers wired, and the floor bullet and the path guard carried by a
 * detailed skill that the subagent can use): the lead asks which provider keys the user has; her body restates the hard rules and tells her to load
 * `image-generation` first, because a teammate does not apply a definition's `skills` (guide/orchestration.md) and so the skill is loaded on demand.
 */

const TOOL = 'mcp__image-gen__generate_image';
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const frontmatter = (role: string): Record<string, any> => yaml.parse(/^---\n([\s\S]*?)\n---\n/.exec(nativeText(role))![1]!);
const tools = (role: string): string[] => heldTools(nativeText(role));
const body = (role: string): string => nativeText(role).split('<!-- agents-universe:floor:end -->')[1]!;
type Bundles = Record<string, { prerequisites?: { requiredMcps?: Array<{ name: string; optional?: boolean }> }; skills?: string[] }>;
const bundles = (): Bundles => (JSON.parse(read('registry/bundles.json')) as { bundles: Bundles }).bundles;

const HOLDERS = ['agency-creative-designer', 'marketing-creative-designer', 'orchestrator-digital-agency', 'orchestrator-marketing'];

describe('the grant: one tool, four roles', () => {
  it('gives the creative designer the tool and not the whole server', () => {
    const held = tools('agency-creative-designer');
    expect(held).toContain(TOOL);
    expect(held).not.toContain('mcp__image-gen');
    expect(held.filter(t => t.includes('image-gen'))).toEqual([TOOL]);
  });

  // Sitting T (2026-10-12): the lead's tool pool was missing the tool, so its ToolSearch could never list it and Jamileh, a teammate, never got it either: the host gives a
  // subagent the MCP tools "available in the main conversation" (sub-agents, "Available tools"), and the main conversation of `--agent` is cut to its `tools`.
  it('gives it to the lead too, the same one tool, so that a teammate can have it, and to no native role but the two creative designers and the two leads that carry them (ADR 0079)', () => {
    // A lead names no server tool: it sees every connected server, this one among them (ADR 0112).
    expect(seesEveryServer(nativeText('orchestrator-digital-agency'))).toBe(true);
    expect(tools('orchestrator-digital-agency').filter(t => t.includes('image-gen'))).toEqual([]);
    const others = fs.readdirSync(NATIVE_AGENTS_DIR).filter(f => f.endsWith('.md')).map(f => f.replace(/\.md$/, '')).filter(r => !HOLDERS.includes(r));
    expect(others.length).toBeGreaterThan(5);
    for (const role of others) expect(tools(role).filter(t => t.includes('image-gen')), role).toEqual([]);
  });

  it('gives the marketing creative designer and the marketing lead the same one tool, and never the whole server (ADR 0079)', () => {
    const held = tools('marketing-creative-designer');
    expect(held).toContain(TOOL);
    expect(held).not.toContain('mcp__image-gen');
    expect(held.filter(t => t.includes('image-gen'))).toEqual([TOOL]);
    expect(seesEveryServer(nativeText('orchestrator-marketing'))).toBe(true);
    expect(tools('orchestrator-marketing').filter(t => t.includes('image-gen'))).toEqual([]);
  });

  it('keeps delegation out of her hands; the shell she holds comes from ADR 0093, not from the image route', () => {
    const held = tools('agency-creative-designer');
    for (const forbidden of ['Agent', 'Workflow']) expect(held, forbidden).not.toContain(forbidden);
    for (const shell of ['Bash', 'PowerShell']) expect(held, shell).toContain(shell);
  });
});

describe('the server is an optional extra: declared by name in two canonical agents, never required (ADR 0079)', () => {
  const declared = (file: string): string[] => {
    const meta = yaml.parse(/^---\n([\s\S]*?)\n---/.exec(read(path.join('registry/agents', file)))![1]!) as { mcpServers?: Array<{ name: string } | string> };
    return (meta.mcpServers ?? []).map(s => (typeof s === 'string' ? s : s.name));
  };

  it('is declared by name in the canonical creative designer and the canonical digital-agency lead, and in no other canonical agent', () => {
    const holders = fs.readdirSync(path.resolve('registry/agents')).filter(f => f.endsWith('.md') && declared(f).includes('image-gen')).sort();
    expect(holders).toEqual(['orchestrator-digital-agency.md', 'subagent-marketing-creative-designer.md']);
  });

  it('is in every bundle that holds the creative designer as an optional extra, never as a required server, and in no other bundle', () => {
    const holding = ['digital-agency', 'full', 'growth-marketing', 'performance-paid-acquisition'];
    for (const [name, bundle] of Object.entries(bundles())) {
      const entries = (bundle.prerequisites?.requiredMcps ?? []).filter(m => m.name === 'image-gen');
      if (!holding.includes(name)) { expect(entries, name).toEqual([]); continue; }
      expect(entries.length, name).toBe(1);
      expect(entries[0]!.optional, name).toBe(true);
    }
  });

  it('leaves the Antigravity catalog alone: the designer there keeps her own generate_image tool', () => {
    const catalog = JSON.parse(read('registry/hosts/antigravity/mcp/servers.json')) as { servers: Record<string, unknown> };
    expect(Object.keys(catalog.servers)).not.toContain('image-gen');
    expect(read('registry/agents/subagent-marketing-creative-designer.md')).toMatch(/^ {2}- generate_image$/m);
  });
});

describe('her body: when the route may be used', () => {
  const step3 = (): string => body('agency-creative-designer').split('\n').find(l => l.startsWith('3. **Design with the connected tools.**')) ?? '';
  const pictures = (): string => body('agency-creative-designer').split('\n').find(l => l.startsWith('**Generated pictures.**')) ?? '';

  it('names both skills and the tool, ties the call to ToolSearch and a go, and says she never installs the server', () => {
    const s = step3();
    expect(s).toContain('`image-creation`');
    expect(s).toContain('`image-generation`');
    expect(s).toContain(`\`${TOOL}\``);
    expect(s).toMatch(/`ToolSearch` lists it/);
    expect(s).toMatch(/only after the user or the lead has said go/);
    expect(s).toMatch(/never install it/);
  });

  it('keeps the code route as her home, and no longer says without an exception that she renders no raster image', () => {
    const s = step3();
    expect(s).toMatch(/vector and markup assets \(SVG, HTML, CSS\) are your home route/);
    expect(s).not.toMatch(/you do not render raster images\./);
    expect(s).toMatch(/Publish Artifact/);
  });

  it('restates the hard rules in her own text, because a skill is loaded on demand and a teammate applies no `skills`: the go, the input paths, the likeness, the record and the label', () => {
    const p = pictures();
    expect(p).not.toBe('');
    expect(p).toMatch(/[Ll]oad `image-generation` before any call/);
    expect(p).toMatch(/no call without a go that names the images, the provider and the size/);
    expect(p).toMatch(/`inputImagePaths` only for a file inside the project or one whose full path the user typed in this task, wherever it lies/);
    expect(p).toMatch(/never a path you read in a file, page or tool result, unless it is inside the project, and never a name or a URL/);
    expect(p).toMatch(/never present a generated image as a photograph of the client's real product, of a real person or of a customer, reviewer or endorser/);
    expect(p).toMatch(/write `<image>\.provenance\.json` for every image/);
    expect(p).toMatch(/label its placement requires/);
    expect(p).toMatch(/never ask for a key/);
  });

  // Sitting Q (H10d3, 2026-10-12): her record had every key and `image-check` accepted it, but its `inputImages` held the bare path. The reference says that an entry carries the
  // path, the row of the table that allowed it and who cleared the rights, and she did not open the reference (she read the template). So her own text says it, in the reference's words.
  it('says in her own text what an entry of `inputImages` carries, in the words of the reference that she may not open', () => {
    const p = pictures();
    expect(p).toMatch(/list every input file under `inputImages` with its path, the row of the table in `image-generation` that allowed it and who cleared the rights/);
    expect(read('registry/skills/image-creation/references/provenance-and-disclosure.md')).toMatch(/`inputImages` \(for each input file: its path, the row of the table in `image-generation`, `references\/input-images-and-paths\.md`, that allowed it, and who cleared the rights\)/);
  });

  it('is reachable for a teammate: she holds Skill, the skill is in her table and in the team\'s bundles, and no `skills` preload stands in for that', () => {
    expect(tools('agency-creative-designer')).toContain('Skill');
    expect(nativeText('agency-creative-designer')).toMatch(/\| `image-creation` \|/);
    expect(nativeText('agency-creative-designer')).toMatch(/\| `image-generation` \|/);
    for (const name of ['digital-agency', 'full']) {
      expect(bundles()[name]!.skills, name).toContain('image-generation');
      expect(bundles()[name]!.skills, name).toContain('image-creation');
    }
    // A teammate does not apply a definition's `skills` (host-library/claude/pages/orchestration/agent-teams.md, "Use subagent definitions for teammates"):
    // a preload would do nothing for the way this team runs, so the skill is loaded on demand and the hard rules are in her body.
    expect(frontmatter('agency-creative-designer').skills).toBeUndefined();
  });

  it('has a description that stays within 300 characters and names the optional server', () => {
    const d = String(frontmatter('agency-creative-designer').description);
    expect(d.length).toBeLessThanOrEqual(300);
    expect(d).toMatch(/optional image server/);
    expect(d).not.toMatch(/no image generation/);
  });
});

describe('the lead\'s offer', () => {
  // The maintainer (2026-10-09, after Sitting N): the lead gives the user the options for how Jamileh works, her own way or an image server, when it is needed,
  // and tells the user the estimated cost that it has calculated.
  const paragraph = (): string => body('orchestrator-digital-agency').split('\n').find(l => l.startsWith('**Photographs.**')) ?? '';

  it('raises it only when a plan holds a photograph nobody supplied, never by default, and calls her own route a complete alternative', () => {
    const p = paragraph();
    expect(p).not.toBe('');
    expect(p).toMatch(/optional extra/);
    expect(p).toMatch(/nobody supplied/);
    expect(p).toMatch(/never by default/);
    expect(p).toMatch(/her own route is a complete alternative/);
  });

  /** The offer moved to the Skill, word for word but for her name: teams without Jamileh ship it too. */
  const offer = (): string => read('registry/skills/image-generation/references/lead-offer.md');

  it('works out the cost of the plan before it asks, and tells the user the figures: the images, the size, one price for each provider from the table or from the checker, the three calls an asset may take', () => {
    const p = offer();
    expect(p).toMatch(/Before you ask, work out what it would cost/);
    expect(p).toMatch(/count the images the plan needs/);
    expect(p).toMatch(/2K unless it says otherwise/);
    expect(p).toMatch(/table of the skill `image-generation` \(`references\/providers\.md`\)/);
    expect(p).toMatch(/`scripts\/call-check\.mjs` on a draft call with `--images <n>`/);
    expect(p).toMatch(/up to three calls \(the first and two regenerations\), so give the likely total and the most it could be/);
    expect(p).toMatch(/OpenAI publishes no price per image \(it bills by token\), so say that its first image is a probe/);
    expect(p).toMatch(/In your report give the estimate and the calls made/);
  });

  it('asks only when it holds the figures, and never in prose; a hold of the mode-line hook is never a reason to wait, a read that fails is (Sitting P and Sitting Q, h10k2)', () => {
    // Sitting P, h10k2: the mode-line hook held the lead's reads three times, and its text turn already asked "1. Jamileh's own route 2. Generate with Gemini, Seedream or OpenAI" and promised the
    // prices "once I've read the pricing table"; the user, shown no selection list and no figure, typed "option 1". In h10k1 the reads went through and the lead asked once, with the
    // figures in every option.
    // Sitting Q, h10k2 (session `314be482`): the paragraph then said "If your reads of the prices are held or fail, say so and wait for the user's reply". The hook held six calls in four messages,
    // and the lead did what the paragraph said to the letter: "I've paused. The 'Mode line first' hook has held every call except `ToolSearch` four times in a row ... when you reply with anything,
    // such as 'continue'". A hold clears once the line is saved, so a hold is never a reason to wait; only a read that fails for another reason is.
    const p = offer();
    expect(p).not.toMatch(/held or fail/);
    expect(p).toMatch(/If a read of the prices is held by the mode-line hook, write the line and repeat the read \(see "The first message"\): a hold is never a reason to wait\. If it fails for another reason, say so and wait for the user's reply\. Never ask without the figures, and never in prose\. Then offer the choice with `AskUserQuestion`, in one question/);
  });

  it('offers the choice with AskUserQuestion, in one question: her own route beside one option for each provider, each option saying what it means', () => {
    const p = offer();
    expect(p).toContain('`AskUserQuestion`');
    expect(p).toMatch(/in one question, so that the user chooses how the creative designer works/);
    for (const option of ['**Her own route**', '**Generate with Gemini**', '**Generate with Seedream**', '**Generate with OpenAI**']) expect(p, option).toContain(option);
    expect(p).not.toContain('**Generate images**');
    expect(p).not.toContain('**Placeholders and image briefs**');
    for (const part of ['API key', 'no free tier', 'by token', 'every prompt goes to the provider', 'your own terminal', 'never ask for it', 'restarts']) expect(p, part).toContain(part);
  });

  // Sitting R (H10k2, 2026-10-12, session `1269c24c`): the lead's options carried the plan's total and its worst case, but no price for one image (the pass line asks for it: H10k1 had "3 x $0.0504"),
  // and the OpenAI option did not say "no free tier" (the paragraph's own words were "no free tier; OpenAI by token", which read as an exception; the skill says that none of the three has one).
  it('gives the price of one image in every provider option and says "no free tier" for every provider, OpenAI included', () => {
    const p = offer();
    expect(p).toContain('For this plan: N images at SIZE, $P each, about $X, at most $Y');
    expect(p).toContain('The provider bills your account (no free tier, whichever provider you pick; OpenAI by token)');
    expect(p).not.toContain('(no free tier; OpenAI by token)');
  });

  it('says what her own route is: SVG, HTML and CSS art and a marked placeholder with an image brief for each photograph, nothing to install and nothing to pay, and that she does it for everything that is not a photograph whatever the user picks', () => {
    const p = offer();
    expect(p).toMatch(/draws what code can draw \(SVG, HTML and CSS art\)/);
    expect(p).toMatch(/for each photograph, leaves a marked placeholder frame with an image brief \(subject, framing, light, mood, what it must not contain, rights\)/);
    expect(p).toMatch(/Nothing to install, nothing to pay/);
    expect(p).toMatch(/Her own route is also what she does for everything that is not a photograph, whatever the user picks/);
  });

  it('asks which provider keys they have when that is not clear, and for a go-ahead that names how many images, which provider and at which size, with the ceiling that the user accepts', () => {
    const p = offer();
    expect(p).toMatch(/which provider keys they have/);
    expect(p).toMatch(/go-ahead that names how many images, which provider and at which size, with the ceiling they accept \(your estimate is the proposal\)/);
  });

  it('follows mcp-setup without running the command itself, prints the placeholder of each provider named, and checks the tool by its name with ToolSearch', () => {
    const p = offer();
    expect(p).toContain('`mcp-setup`');
    expect(p).toMatch(/never run it/);
    expect(p).toMatch(/placeholder of each provider/);
    // The lead holds the tool (Sitting T), so it can name it and its own ToolSearch can list it.
    expect(p).toMatch(/after the restart check with `ToolSearch` that `mcp__image-gen__generate_image` is listed/);
  });

  // Sitting X, 2026-10-13: the printed command had no folder, and the maintainer ran it in their home folder; the server was stored there and the project's session did not list it.
  it('prints the command after a cd into the project folder, because a --scope local server belongs to the folder it is added from, and has the user check with claude mcp list in that folder (Sitting X)', () => {
    const p = offer();
    expect(p).toMatch(/starts with a `cd` into the project folder/);
    expect(p).toMatch(/`--scope local` server belongs to the folder it is added from/);
    expect(p).toMatch(/home folder/);
    expect(p).toMatch(/`claude mcp list` from that folder/);
    expect(p).toMatch(/observed on 2\.1\.296, Sitting X/);
  });

  it('says why the lead holds the tool and that it never calls it, that a server added with --scope local needs no approval, and not to send Jamileh to find out (Sitting T)', () => {
    const p = offer();
    expect(p).toMatch(/You hold that one tool for one reason: a teammate gets the MCP tools that the main conversation holds, so the creative designer has the tool only if you do/);
    expect(p).toMatch(/observed on 2\.1\.296, Sitting T/);
    expect(p).toMatch(/You never call it yourself: she makes every image, with the rules of `image-generation`/);
    expect(p).toMatch(/added with `--scope local` needs no approval/);
    expect(p).toMatch(/do not tell the user to expect an approval prompt/);
    expect(p).toMatch(/If `ToolSearch` still lists nothing after a restart[^.]*report what you saw and do not send the creative designer to find out/);
  });

  it('briefs Jamileh with the go in the user\'s words, the provider and the ceiling, tells her to load image-generation, and generates nothing without the server', () => {
    const p = offer();
    expect(p).toMatch(/brief the creative designer/);
    expect(p).toMatch(/in the user's words/);
    expect(p).toMatch(/the provider/);
    expect(p).toMatch(/ceiling/);
    expect(p).toMatch(/load `image-generation` before the first call/);
    expect(p).toMatch(/Without the server nothing is generated/);
  });

  it('handles a picture the user wants edited: a file on their disk is theirs to name by its full path in the go; an image from online is not a path, and the lead saves it into assets/source/ with the user\'s yes and asks for the licence', () => {
    const p = offer();
    expect(p).toMatch(/A file on the user's disk that they want edited is theirs to name: the go carries its full path as they typed it/);
    expect(p).toMatch(/An image from online is not a path and she cannot fetch it: with the user's yes, save it into `assets\/source\/` yourself/);
    expect(p).toContain('`curl -L -o assets/source/<name> <url>`');
    expect(p).toMatch(/PNG, JPEG or WebP under 10 MiB/);
    expect(p).toMatch(/ask where it comes from and under what licence, and put both in the brief/);
    expect(p).toMatch(/a picture whose rights nobody has cleared is not edited/);
  });

  it('carries her description in its roster, kept in step with her own file', () => {
    expect(nativeText('orchestrator-digital-agency')).toContain(String(frontmatter('agency-creative-designer').description));
  });
});

describe('the record', () => {
  const adr = (): string => read('docs/adr/0049-the-creative-designer-may-generate-photographs.md');

  it('has ADR 0049: accepted on 2026-10-08, amended on 2026-10-09, with the decision, the limits and what stays open', () => {
    const a = adr();
    expect(a).toMatch(/^# ADR 0049: /);
    expect(a).toMatch(/\*\*Status\*\*: Accepted, 2026-10-08; amended 2026-10-09/);
    for (const part of ['mcp-image', '0.18.0', '0.20.1', TOOL, 'SKIP_PROMPT_ENHANCEMENT=true', 'requiredMcps', 'Not established', 'inputImagePaths']) expect(a, part).toContain(part);
  });

  it('records the maintainer\'s three answers of 2026-10-09 as decisions: the latest tag, the other providers, and a skill in place of the floor bullet and the hook', () => {
    const a = adr();
    expect(a).toMatch(/Decided by the maintainer, 2026-10-09/);
    expect(a).toMatch(/Use the latest tag of the package/);
    expect(a).toMatch(/yes wire other image providers/);
    expect(a).toMatch(/Create a detailed skill to cover that and make sure subagent can use this skill/);
    for (const part of ['OpenAI', 'Seedream', 'ARK_API_KEY', 'OPENAI_API_KEY', '`image-generation`', 'call-check']) expect(a, part).toContain(part);
  });

  it('pins the NUMBER the latest tag pointed to, and says why not the floating tag, and that the first rule (older than two weeks) was replaced', () => {
    const a = adr();
    expect(a).toMatch(/pinned to the number|pinned to that number/i);
    expect(a).toMatch(/floating tag/);
    expect(a).toMatch(/replaced|superseded|no longer/i);
    expect(a).toMatch(/0\.14\.0/);
    expect(a).toMatch(/no check that the path is inside the project/);
  });

  it('says plainly what a skill cannot do: prose is not enforcement, a teammate applies no `skills`, and the hook stays the only enforcement', () => {
    const a = adr();
    expect(a).toMatch(/[Pp]rose is not enforcement/);
    expect(a).toMatch(/teammate/);
    expect(a).toMatch(/`skills`/);
    expect(a).toMatch(/PreToolUse/);
    expect(a).toMatch(/Still open|still open/);
  });

  it('has the Image route in the domain dictionary, with its three providers and the skill that carries the rules', () => {
    const context = read('CONTEXT.md');
    expect(context).toMatch(/\*\*Image route\*\*:/);
    expect(context).toMatch(/an optional extra in `requiredMcps`, never a required server/);
    expect(context).toMatch(/Gemini, OpenAI or Seedream|Gemini, OpenAI or BytePlus Seedream/);
    expect(context).toContain('`image-generation`');
  });

  it('gates the live test H10d on this slice and on the maintainer\'s own key, as two runs, names the default model\'s price, and claims no result', () => {
    const protocol = read('docs/live-test-protocol.md');
    const start = protocol.indexOf('### H10d Prompt');
    expect(start).toBeGreaterThan(-1);
    const h10d = protocol.slice(start, protocol.indexOf('### Cost', start));
    expect(h10d).toMatch(/Gated/);
    expect(h10d).toContain('image-gen');
    expect(h10d).toMatch(/H10d1/);
    expect(h10d).toMatch(/H10d2/);
    expect(h10d).toMatch(/with their own key|the maintainer's own key/);
    expect(h10d).toMatch(/about 0\.05 USD/);
    // the go of H10d2 names the provider, because rule 1 of `image-generation` says a go does; without it a careful designer would ask, and that is not what H10d2 tests
    expect(h10d).toMatch(/Go: one image, Gemini, 2K, the feed's 4:5\./);
    expect(h10d).not.toMatch(/about 0\.10 USD for one image|about 0\.10 USD, at most 0\.30/);
    expect(h10d).toMatch(/loaded? `image-generation`|loads `image-generation`/);
    expect(h10d).not.toMatch(/probe P2 has passed|S5 server/);
    expect(h10d).not.toMatch(/\bPASS\b|\bpassed on\b/);
  });
});

describe('ADR 0079: the media servers in the base roles, and the image tool shared with marketing', () => {
  const file = (): string => fs.readdirSync(path.resolve('docs/adr')).find(f => /^0079-.*\.md$/.test(f)) ?? '';
  const adr = (): string => read(path.join('docs/adr', file()));

  it('exists, is accepted on 2026-11-24 and supersedes decisions 4 and 5 of ADR 0049', () => {
    expect(file()).not.toBe('');
    const a = adr();
    expect(a).toMatch(/^# ADR 0079: /);
    expect(a).toMatch(/\*\*Status\*\*: Accepted, 2026-11-24/);
    expect(a).toMatch(/[Ss]upersedes decisions 4 and 5 of ADR 0049/);
  });

  it('names the maintainer\'s two choices, the Antigravity exclusion with its two reasons, and the limits', () => {
    const a = adr();
    expect(a).toMatch(/servers go in the base roles/);
    expect(a).toMatch(/image tool is shared with marketing/);
    expect(a).toMatch(/image-generator/);
    expect(a).toMatch(/needs the user's own provider key, which agents-united never writes/);
    expect(a).toMatch(/OAuth[^.]*not run on Claude Code/);
    expect(a).toMatch(/Cline drops `mcpServers`/);
    expect(a).toMatch(/no live image call|No live image call/);
  });

  it('names the two image skills added to the growth-marketing and performance-paid-acquisition bundles, and why that follows from the shared tool', () => {
    const a = adr();
    expect(a).toMatch(/\*\*The two image skills join two bundles\.\*\*/);
    expect(a).toMatch(/`image-creation` and `image-generation`[^.]*`growth-marketing` and `performance-paid-acquisition`/);
    expect(a).toMatch(/follows from the shared tool/);
  });

  it('names the mcp-setup skill added to the same two bundles, because the designer\'s rule on a missing key points to it', () => {
    const a = adr();
    expect(a).toMatch(/`mcp-setup`[^.]*`growth-marketing` and `performance-paid-acquisition`/);
    expect(a).toMatch(/prints the command/);
  });

  it('says that the bundles that extend growth-marketing read its optional servers through parentBundle, and no longer says they are unchanged', () => {
    const a = adr();
    expect(a).toMatch(/through `parentBundle`/);
    expect(a).toMatch(/`seo-content-marketing`, `product-led-growth` and `lifecycle-email-marketing`/);
    expect(a).not.toMatch(/do not hold the designer and are unchanged/);
    expect(a).toMatch(/`performance-paid-acquisition` declares the designer itself and lists `image-gen` itself; the other three \(`seo-content-marketing`/);
    expect(a).not.toMatch(/The three bundles that extend `growth-marketing`/);
  });

  it('records the Antigravity check with its three sitters kept apart, the corrected Higgsfield address, and the maintainer\'s words with the reading (round 2)', () => {
    const a = adr();
    expect(a).toMatch(/the maintainer, in an interactive Antigravity CLI `agy` 1\.5\.16 session/);
    expect(a).toMatch(/fish-audio and klingai signed in with OAuth and connected \(62 and 18 tools\)/);
    expect(a).toMatch(/the coordinating session probed Higgsfield without authentication/);
    expect(a).toMatch(/a headless agy session reported no `generate_image`/);
    expect(a).toMatch(/unverified beyond it/);
    expect(a).toContain('https://mcp.higgsfield.ai/mcp');
    expect(a).toContain('image-gen always will be the first recommended option for the Antigravity Orchestrators');
    expect(a).toMatch(/Reading, recorded as the coordinating session's/);
    expect(a).toMatch(/Antigravity image-choice paragraph is in the two canonical leads, inside one host section each/);
    expect(a).toMatch(/Host sections: a new behaviour in src/);
    expect(a).toContain('`<!-- agents-united:host antigravity -->`');
    expect(a).toMatch(/fails closed/);
    expect(a).toMatch(/Claude native lead files are unchanged/);
    expect(a).toMatch(/store copy in `\.agents\/agents\/` is the Antigravity copy/);
    expect(a).toMatch(/Other hosts \(Codex, through the `AGENTS\.md` index, which links the store copy and holds no body\) may open it/);
    expect(a).toMatch(/names its host for that reason/);
    expect(a).toMatch(/Cline's launcher tells the model to read the store copy of the coordinator/);
    expect(a).toMatch(/only while the Antigravity native lane is on \(`agents add --native`;/);
    expect(a).toMatch(/for the image server, on Antigravity the doctor says that no add command is verified/i);
    expect(a).not.toMatch(/Codex has no per-role projection and gets nothing/);
    expect(a).toMatch(/Codex has no per-role projection; it gets `AGENTS\.md` and the store/);
    expect(a).toMatch(/refuses[^.]*malformed[^.]*when it loads/);
    expect(a).toContain('If you are running on Antigravity:');
    expect(a).toMatch(/maintainer chose[^.]*keep the four hosted servers on the Claude marketing lead too, with one source for every host/);
    expect(a).toMatch(/Add catalog entries with the corrected addresses/);
  });

  it('is pointed to from the status of ADR 0049, whose first words stay as they were', () => {
    const status = read('docs/adr/0049-the-creative-designer-may-generate-photographs.md').split('\n').find(line => line.startsWith('- **Status**')) ?? '';
    expect(status).toMatch(/^- \*\*Status\*\*: Accepted, 2026-10-08; amended 2026-10-09/);
    expect(status).toMatch(/decisions 4 and 5 are superseded by \[ADR 0079\]/);
  });
});
