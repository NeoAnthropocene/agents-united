import { describe, expect, it } from 'vitest';
import {
  closest, nameErrorLines, renderFirstScreen, unknownCommandLines, usageErrorLines, type FirstScreenInput,
} from '../src/core/entry-view.js';

/** The first screen and the short error texts as pure functions. */

const COMMANDS = ['add', 'remove', 'update', 'start', 'doctor', 'find', 'list', 'init'];

const input = (changes: Partial<FirstScreenInput> = {}): FirstScreenInput => ({
  version: '0.15.0', bundleCount: 36, project: [], home: [], width: 80, color: false, ...changes,
});

const installed = input({
  project: ['Software Engineering Team'],
  home: ['Product Design Team'],
  start: 'agents start software-engineering',
});

describe('the first screen', () => {
  it('with nothing installed', () => {
    expect(renderFirstScreen(input())).toEqual([
      'Agents Universe 0.15.0',
      '',
      '  This project     nothing installed yet',
      '',
      '  agents add       install a team of agents',
      '  agents list      look through the 36 Bundles',
      '  agents doctor    check what is installed here',
      '  agents --help    all commands',
      '',
      'Start here: agents add',
    ]);
  });

  it('with a Bundle in the project and one in the home folder', () => {
    const out = renderFirstScreen(installed);
    expect(out).toContain('  This project     Software Engineering Team');
    expect(out).toContain('  Home folder      Product Design Team');
    expect(out.at(-1)).toBe('Start it: agents start software-engineering');
  });

  it('names three Bundles and counts the rest', () => {
    const out = renderFirstScreen(input({ project: ['A', 'B', 'C', 'D', 'E'] }));
    expect(out).toContain('  This project     A, B, C and 2 more');
  });

  it('has no home folder line when nothing is installed there', () => {
    expect(renderFirstScreen(input()).join('\n')).not.toContain('Home folder');
  });

  for (const width of [40, 60, 80, 100]) {
    it(`fits ${width} columns and never breaks a command`, () => {
      const many = input({
        width, start: 'agents start software-engineering',
        project: ['Software Engineering Team', 'Product Design Team', 'Data Science and Analytics Team', 'QA Team'],
        home: ['Digital Marketing Agency Team'],
      });
      for (const view of [input({ width }), many]) {
        const out = renderFirstScreen(view);
        for (const line of out) {
          if (line.trim() !== 'agents start software-engineering') expect(line.length).toBeLessThanOrEqual(width);
        }
        const all = out.join('\n');
        for (const command of ['agents add', 'agents list', 'agents doctor', 'agents --help']) expect(all).toContain(command);
        if (view.start) expect(all).toContain(view.start);
      }
    });
  }

  it('has no ANSI code with colour off', () => {
    for (const view of [input(), installed]) expect(renderFirstScreen(view).join('\n')).not.toContain('\u001b');
  });

  it('with colour on has the same text', () => {
    const plain = renderFirstScreen(installed);
    const colored = renderFirstScreen({ ...installed, color: true });
    expect(colored.join('\n')).toContain('\u001b');
    expect(colored.map(line => line.replace(/\u001b\[[0-9;]*m/g, ''))).toEqual(plain);
  });
});

describe('the closest known word', () => {
  it.each([
    ['instal', 'add'], ['install', 'add'], ['i', 'add'], ['ad', 'add'], ['updte', 'update'], ['upgrade', 'update'],
    ['delete', 'remove'], ['rm', 'remove'], ['uninstall', 'remove'], ['run', 'start'], ['launch', 'start'],
    ['check', 'doctor'], ['status', 'doctor'], ['search', 'find'], ['ls', 'list'], ['INSTALL', 'add'],
  ])('%s gives %s', (typed, expected) => {
    expect(closest(typed, COMMANDS)).toBe(expected);
  });

  it.each(['xyzzy', 'constructor', 'toString', '__proto__', 'hasOwnProperty', 'x', ''])('%s gives no suggestion', typed => {
    expect(closest(typed, COMMANDS)).toBeUndefined();
  });

  it('suggests only a known word', () => {
    expect(closest('install', ['list'])).toBeUndefined();
  });

  it('works on Bundle names', () => {
    expect(closest('product-desing', ['software-engineering', 'product-design'])).toBe('product-design');
  });
});

describe('the unknown command', () => {
  it('names the likely command', () => {
    expect(unknownCommandLines('instal', COMMANDS)).toEqual([
      'Unknown command: instal', 'Did you mean: agents add', 'All commands: agents --help',
    ]);
  });

  it('has no second line without a match', () => {
    expect(unknownCommandLines('xyzzy', COMMANDS)).toEqual(['Unknown command: xyzzy', 'All commands: agents --help']);
  });
});

describe('usage errors', () => {
  it('an unknown option, with and without a command', () => {
    expect(usageErrorLines('Unknown option `--nope`', 'add', [])).toEqual(['Unknown option --nope.', 'See the options: agents add --help']);
    expect(usageErrorLines('Unknown option `--nope`', undefined, [])).toEqual(['Unknown option --nope.', 'See the options: agents --help']);
  });

  it('start without a name', () => {
    const message = 'missing required args for command `start <bundle> [prompt]`';
    expect(usageErrorLines(message, 'start', ['software-engineering', 'product-design'])).toEqual([
      'agents start needs the name of a Bundle.', 'Run: agents start software-engineering',
    ]);
    expect(usageErrorLines(message, undefined, [])).toEqual([
      'agents start needs the name of a Bundle.', 'Nothing here can be started yet. Run: agents add',
    ]);
  });

  it('an option without its value', () => {
    expect(usageErrorLines('option `--host <host>` value is missing', 'doctor', [])).toEqual([
      '--host needs a value.', 'See the options: agents doctor --help',
    ]);
    expect(usageErrorLines('option `-t, --target <hosts>` value is missing', 'add', [])[0]).toBe('--target needs a value.');
  });

  it('any other message', () => {
    expect(usageErrorLines('unused args: `x`', 'list', [])).toEqual(['Unused args: x.', 'See the options: agents list --help']);
  });
});

describe('name errors', () => {
  const base = { typed: 'foo', name: 'foo', known: false, installed: [] as string[], global: false };

  it('a name nobody knows', () => {
    expect(nameErrorLines(base)).toEqual(['"foo" is not a Bundle, agent, Skill or workflow.', 'Look for it: agents find foo']);
    expect(nameErrorLines({ ...base, suggestion: 'product-design' })).toEqual([
      '"foo" is not a Bundle, agent, Skill or workflow.', 'Did you mean: product-design', 'Look for it: agents find foo',
    ]);
  });

  it('quotes a name with a space in the command', () => {
    expect(nameErrorLines({ ...base, typed: 'two words' }).at(-1)).toBe('Look for it: agents find "two words"');
  });

  it('a known name that is not installed', () => {
    const known = { ...base, typed: 'design', name: 'product-design', known: true };
    expect(nameErrorLines(known)).toEqual(['product-design is not installed in this project.', 'Install it: agents add product-design']);
    expect(nameErrorLines({ ...known, global: true, installed: ['a', 'b'] })).toEqual([
      'product-design is not installed in your home folder.', 'Install it: agents add product-design -g', 'Installed here: a, b',
    ]);
  });
});
