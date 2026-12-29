import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';

const policy = (): string => fs.readFileSync('SECURITY.md', 'utf8').replace(/\s+/g, ' ');

describe('SECURITY.md', () => {
  it('names the private way in and asks for no public issue', () => {
    expect(policy()).toContain('https://github.com/NeoAnthropocene/agents-universe/security/advisories/new');
    expect(policy()).toContain('Report a vulnerability');
    expect(policy()).toContain('Please do not open a public issue');
  });

  it('says what helps, what gets fixes, what is in scope and what is not', () => {
    for (const part of ['version', 'host', 'steps', 'attacker', 'No answer time is promised', 'newest release on npm', 'In scope', 'Not in scope', 'no sandbox']) {
      expect(policy(), part).toContain(part);
    }
  });

  it('holds no address of a person', () => {
    expect(policy()).not.toMatch(/[\w.+-]+@[\w-]+\.\w+/);
  });

  it('is linked from CONTRIBUTING.md', () => {
    expect(fs.readFileSync('CONTRIBUTING.md', 'utf8')).toContain('](./SECURITY.md)');
  });
});
