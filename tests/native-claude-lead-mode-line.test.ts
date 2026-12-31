import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The mode report first, as a literal line (Plan 035 N2 slice b, 2026-10-07).
 *
 * #166 put the rule in prose ("Your first answer in a session reports the operating mode, before you ask the user anything") and the lead did not keep it in seven of
 * seven runs since. The records of the N1 runs (Claude Code 2.1.292) show where it is lost: the lead wrote "I'll check which integrations are connected first", ran
 * `ToolSearch`, and went on to its next tool call (`Skill`, `AskUserQuestion`) with no mode text; in two of four runs the mode was never named, in the manual run
 * although the prompt asked for it. A prose rule has no shape to check, so the rule is a line with fixed fields.
 *
 * The first version of the rule (a bullet in "How this agent runs": "the next message you write starts with the line") was tried in three headless first-answer
 * checks on a build of this branch (Sonnet, low effort, 2026-10-07): the line came first in one, after five `ToolSearch` calls in another with Context7 listed as
 * missing although it was connected (four of the six names had been searched), and not at all in the third, a task prompt that named a specialist: seven
 * `ToolSearch` calls, then the `Agent` call for the consultation, in a message with no text. So the rule now sits in a section of its own right after the floor, is
 * tied to the message that holds the first call other than `ToolSearch` (the line goes into that same message), and asks for a search of every one of the six.
 * The text sits after the generated Contract Floor, which belongs to the shared core and is compared byte for byte elsewhere.
 */

const LEAD = fs.readFileSync(path.resolve('registry/hosts/claude/agents/orchestrator-digital-agency.md'), 'utf8').replace(/\r\n/g, '\n');
const AFTER_FLOOR = LEAD.split('<!-- agents-universe:floor:end -->')[1] ?? '';
const HEADING = '## The first message: the mode line';
const RUNS_AT = AFTER_FLOOR.indexOf('## How this agent runs');
const SECTION = AFTER_FLOOR.slice(AFTER_FLOOR.indexOf(HEADING), RUNS_AT);
const RUNS = AFTER_FLOOR.slice(RUNS_AT, AFTER_FLOOR.indexOf('## Step 0:'));
const EXAMPLE_LINE = /`(Mode: (?:Fully|Limited) Operational\. Callable: [^`]*?\. Missing: [^`]*?\. Extras: [^`]*?\.)`/;
const REQUIRED = ['GitHub', 'Firecrawl', 'Context7', 'Playwright', 'Chrome DevTools', 'Figma'];

/** The rules stay in the lead; what the runs showed stands word for word in ADR 0113. */
const OBSERVED = fs.readFileSync(path.resolve('docs/adr/0113-the-agency-lead-holds-rules-not-their-history.md'), 'utf8').replace(/\r\n/g, '\n');

describe('the mode line of the Claude lead', () => {
  it('finds the section, right after the floor and before "How this agent runs", so that no test below passes on an empty match', () => {
    const at = AFTER_FLOOR.indexOf(HEADING);
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(RUNS_AT);
    expect(SECTION).not.toBe('');
    expect(AFTER_FLOOR.slice(0, at).trim()).toBe('');
  });

  it('gives the line a fixed shape with four fields: the mode, what is callable, what is missing, the extras', () => {
    expect(SECTION).toContain('`Mode: <Fully Operational or Limited Operational>. Callable: <the required integrations you can call, or none>. Missing: <the required integrations you cannot call, or none>. Extras: <MarkItDown and Stitch, only those you can call, or none>.`');
    expect(SECTION).toContain('the Extras field holds names only, with no remark');
  });

  it('shows one filled example whose Callable and Missing fields together are exactly the six required integrations', () => {
    const example = SECTION.match(EXAMPLE_LINE)?.[1] ?? '';
    expect(example).not.toBe('');
    const field = (name: string, next: string): string[] =>
      (example.split(`${name}: `)[1] ?? '').split(`. ${next}:`)[0].split(', ').map(item => item.trim()).filter(item => item !== 'none' && item !== '');
    const callable = field('Callable', 'Missing');
    const missing = field('Missing', 'Extras');
    expect([...callable, ...missing].sort()).toEqual([...REQUIRED].sort());
    expect(example).toMatch(/^Mode: Limited Operational\./);
  });

  it('asks for a search of every one of the six, since a name that was not searched for is not missing', () => {
    expect(SECTION).toContain('Search for each of the six: a name you did not search for is not missing');
    expect(OBSERVED).toMatch(/searched four of the six, listed Context7 as missing/);
  });

  it('limits the calls that may come before the line to ToolSearch', () => {
    expect(SECTION).toContain('The only calls you may make before the line are `ToolSearch` calls');
  });

  // Changed after Sitting R (2026-10-12, ADR 0051): the line used to open "the first message that holds any other call", which the host holds once by design (it saves a message a moment
  // after it ends) and which made the user see the hook's error and the line twice. The line now comes one message earlier, with an allowed call, and the same sentence is the fallback.
  it('puts the line before every message that holds another call, and keeps the rule for a lead that is about to make such a call without it: write it in that same message, and expect a hold', () => {
    expect(SECTION).toMatch(/No message that holds any other call, such as `Skill`, `AskUserQuestion`, `Agent`, `TaskCreate`, `Bash` or `Read`, comes before the message that holds the line/);
    expect(SECTION).toContain('if you are about to make such a call and have not written the line, write it in that same message, and expect a hold');
    expect(SECTION).not.toMatch(/opens with the line as the first line of its first text block/);
    expect(SECTION).not.toContain('(loading the task tools in the same message is fine)');
  });

  // Sitting R (H10k2, 2026-10-12, session `1269c24c`): after the corrections of Sitting Q the lead held two calls, repeated the call each time with the line written again, and so wrote the line twice
  // before its first call, and a third time in its last message; the user saw the hook's error twice and the mode three times. The fix is to avoid the hold (the line goes with an allowed call, one
  // message before the first other call) and to write the line once.
  // Changed on 2026-10-13 (ADR 0053), at the maintainer's request: the second message is the Operation Mode information and nothing else of the lead's, so "then the introduction" is gone, and the third message no
  // longer relies on the host having saved the line "by then" (it had not, in Sittings T and U: the save lags by 3 to 9 s): the hook waits for the file before it holds anything.
  it('says in which order the first messages go: the searches, then the Operation Mode information with the ToolSearch that loads the task tools, then the first other call', () => {
    expect(SECTION).toContain('**In order.** Your first message holds `ToolSearch` calls and nothing else: one for each of the six integrations, MarkItDown and Stitch.');
    expect(SECTION).toContain('Your second message is the Operation Mode information: the mode line, as a text block, and no other words of yours to the user; it also holds one `ToolSearch` that checks for and loads the task tools and `SendMessage` (`select:TaskCreate,TaskGet,TaskList,TaskUpdate,SendMessage`, see "The shared task list") and no other call.');
    expect(SECTION).toContain('Your first other call is in the third message: the hook looks for the line in the saved transcript, which the host writes a few seconds late, and it waits for the file before it holds anything, so the user sees no error (ADR 0053).');
    expect(SECTION.indexOf('**In order.**')).toBeLessThan(SECTION.indexOf('Your first answer in a session reports the operating mode'));
    expect(SECTION).not.toContain('then the introduction');
    expect(SECTION).not.toContain('the host has saved the line by then');
    // Sitting S: in both sessions the second message held the ToolSearch and the line only in the reasoning ("As Chris, lead of the digital agency team, I'll load the task and messaging tools ...").
    expect(SECTION).toContain('A second message with a `ToolSearch` and no text block is a mistake: the line is a text block of that message and not a thought');
    expect(OBSERVED).toMatch(/observed on 2\.1\.296 in two sessions: the second message held the `ToolSearch` and the line only in the lead's reasoning, and its first other call was then held 11 and 13 times/);
  });

  it('says to write the line once: no repeat of the mode or of what is callable in a later message, unless the user asks or the plan depends on a missing integration', () => {
    expect(SECTION).toContain('Write the line once. Do not state the mode or list what is callable again in a later message, unless the user asks or the plan depends on an integration that is missing; then say which one, and what it changes');
    expect(OBSERVED).toMatch(/observed on 2\.1\.296: a lead wrote the line twice while it repeated a held call and a third time in its last message/);
  });

  it('records the decision in ADR 0051, which keeps the release rule of ADRs 0042 and 0044 and changes where the lead writes the line and what the hold says', () => {
    const adr = fs.readFileSync(path.resolve('docs/adr/0051-the-lead-writes-its-mode-line-before-its-first-gated-call.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(adr).toMatch(/^# ADR 0051: The lead writes its mode line before its first gated call/);
    expect(adr).toMatch(/\*\*Status\*\*: Accepted, 2026-10-12/);
    expect(adr).toContain('yes, we should do that I think');
    for (const ref of ['ADR 0042', 'ADR 0044', 'Sitting Q', 'Sitting R', 'Sitting S', '314be482', '1269c24c', 'a7acda03', '7c3e1121']) expect(adr, ref).toContain(ref);
    expect(adr).toMatch(/repeat the call alone, with no text/);
    expect(adr).toMatch(/Sitting T/);
  });

  // Sitting S (2026-10-12): decision 3 of ADR 0051 failed in both sessions; the amendment replaces it and says why.
  it('amends ADR 0051 after Sitting S: a fallback that depends on the lead\'s own report cannot work, so the hook counts the rounds of holds and its message depends on the round; the release rule is unchanged', () => {
    const adr = fs.readFileSync(path.resolve('docs/adr/0051-the-lead-writes-its-mode-line-before-its-first-gated-call.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(adr).toMatch(/## Amendment, 2026-10-12, after Sitting S/);
    expect(adr).toMatch(/a fallback that depends on the lead's own report of what it wrote cannot work for a lead whose failure is a false report/);
    expect(adr).toMatch(/the hook counts the rounds of holds of a session/);
    expect(adr).toMatch(/The count changes the message and never the release/);
    expect(adr).toMatch(/Decision 3 is replaced/);
    expect(adr).toMatch(/told the user that the hook "may be broken" and that they could disable it/);
    expect(fs.readFileSync(path.resolve('docs/adr/0044-release-the-mode-line-gate-only-on-recorded-evidence.md'), 'utf8')).toMatch(/Amended in part by ADR 0051/);
  });

  // Second set of headless checks (2026-10-07): the two prompts that gave the lead an order about the work ("Consult emre read-only first", "Have defne list ...")
  // were followed with no mode text, in one run each (an `Agent` call in a message with no text); the prompt that asked nothing, and the one that asked for the mode,
  // got the line. The lead put the user's explicit order above the line, so the line says that an order does not displace it.
  it('says that a prompt that orders a consultation or a hand-off does not move the line', () => {
    expect(SECTION).toContain('A prompt that tells you to consult a specialist or to hand work to one does not move the line: write the line first, then do what the prompt says');
  });

  it('says the user does not have to ask for it, and what the lead did instead in the runs that failed', () => {
    expect(SECTION).toMatch(/The user does not have to ask for the line/);
    expect(OBSERVED).toMatch(/I'll check which integrations are connected first/);
    expect(OBSERVED).toMatch(/seven of seven runs/);
  });

  // 2026-10-13 (ADR 0053): "Under the line, introduce yourself as Chris and name your team" is removed. The maintainer: the welcome message "cause more damage than the harm it brings to us", and the first message
  // is to be the Operation Mode information. The lead did not follow the rule in any session of Sittings R to U (it never introduced itself), and where it did (a bare "Hi" in the trials of 2026-10-13) it
  // answered with the line, "I'm Chris", the roster of nine and a question. The wording names what is left out, because "no introduction" alone was not obeyed after a "Hi" ("Hi, I'm Chris, the lead for this digital agency team").
  it('has no welcome: the line is the whole of the opening, nothing is said about who the lead is or who is in the team, and a bare hello gets the line and one short question', () => {
    expect(SECTION).toContain('**No welcome.** The line is the whole of your opening.');
    expect(SECTION).toContain('Do not greet the user, do not welcome them, do not say who you are (no "I\'m Chris", no "your digital agency lead"), and do not list the team or what you can do, unless they ask.');
    expect(SECTION).toContain('If the user only says hello, follow the line with one short question about what they want to work on, and nothing else.');
    expect(SECTION).not.toMatch(/introduce yourself/i);
    expect(SECTION).not.toMatch(/name your team/i);
  });

  it('keeps the persona in the definition (the Identity of the floor names Chris and the roster stays), so that nothing is lost but the greeting', () => {
    expect(LEAD).toContain('(Chris)');
    expect(LEAD).toContain('The personas of the AstrolabsAI team, and the type that plays each:');
  });

  // Slice (e): a PreToolUse gate holds the first call once (registry/hosts/claude/hooks/agents-universe-mode-line-gate.js). The lead has to know that it will meet it and
  // what to do, since in live test 6 it answered the first message of the gate with a false claim that the line was written.
  it('tells the lead that calls are held until its mode line is saved, including retries while the transcript lags', () => {
    expect(SECTION).toContain('A hook holds your calls other than `ToolSearch` until the mode line is visible in the saved transcript');
    expect(SECTION).toContain('A retry can be held again while the transcript lags');
    expect(SECTION).toContain('the host cannot see the message you are writing');
  });

  // After Sitting R the section told a lead that "has written the line as a text block" to repeat the call alone and never to write the line a second time. In Sitting S both leads had the line only in their
  // reasoning, believed they had written it, and obeyed: 11 and 13 holds, a lead that stopped ("Writing the line again would go against my own rule") and a lead that told the user that the hook was broken
  // and that they could disable it. The hook's message now depends on the round of holds, and the section says to do what the message says, not what the lead believes it wrote.
  it('says to do what the message of the hold says by the round, and not what the lead believes it wrote: the first time write the line even if you believe you wrote it; the second time alone if a text block has it; from the third time write it again', () => {
    expect(SECTION).toContain('The message of the hold says what to do, and you do what it says: the first time, write the line as the first line of a text block in the same message as the call you repeat, even if you believe you wrote it already; the second time, repeat the call alone, with no text, if your last message opened a text block with the line, and write the line if it did not; from the third time, write it again.');
    expect(SECTION).toContain('When you meet it, look at your last message: a line that you thought but did not write as a text block is not written');
    expect(OBSERVED).toMatch(/observed on 2\.1\.292: a lead claimed "my last message already began with the mode line" after a message with no text, and repeated its call/);
    expect(OBSERVED).toMatch(/observed on 2\.1\.296 in Sittings Q and S: a lead wrote "I wrote the line twice" and had written it only in its reasoning, and was held 6, 11 and 13 times/);
    expect(SECTION).not.toContain('never write the line a second time');
    expect(SECTION).not.toContain('If you have not written the line as a text block, write it in your next message');
  });

  it('never tells the user that the hook is broken and never suggests that they disable or edit it: it reads text blocks only', () => {
    expect(SECTION).toContain('Never tell the user that the hook is broken, and never suggest that they disable or edit it: it reads text blocks only.');
  });

  // Sitting Q (H10k2, 2026-10-12, Claude Code 2.1.296, session `314be482`): six calls held in four messages. The line was in the lead's reasoning in the first three, which the hook cannot read; the fourth
  // had it in a text block and was held by the lag of the host's save; the lead then ended its turn and asked the user to reply ("I've paused ... when you reply with anything, such as 'continue'").
  // The section said that a retry can be held again, but not what to do about it: it has to say not to stop, that the line is a text block, and to repeat the call.
  it('says that a hold is not a reason to stop: no end of turn, no question, no wait; and that the line is a text block and not reasoning', () => {
    expect(SECTION).toContain('A hold is not a failure and not a reason to stop: do not end your turn to get the line saved, do not ask the user and do not wait for a reply.');
    expect(SECTION).toContain('The line must be a text block of your reply, since your reasoning is not text and the hook reads only text');
    expect(OBSERVED).toMatch(/observed on 2\.1\.296: a lead wrote the line in its reasoning three times and was held each time; after a fourth hold, with the line in a text block, it ended its turn and asked the user to reply/);
  });

  it('leaves a pointer in "How this agent runs", where the rule used to be a bullet', () => {
    expect(RUNS).toContain('Your opening messages, the tool searches and then the mode line, follow the section above');
  });
});
