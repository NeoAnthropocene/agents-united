import { describe, it, expect, vi, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs-extra';
import path from 'path';
// @ts-ignore
import { checkNpmLink } from '../scripts/check-npm-link.mjs';

// Made-up values. None of them may reach the output.
const REQUEST_TOKEN = 'made-up-request-token';
const ID_TOKEN = 'made-up-identity-token';
const NPM_TOKEN = 'made-up-npm-token';
const env = {
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://actions.example.test/token?api-version=2.0',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: REQUEST_TOKEN,
};

const answer = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const identity = () => answer(200, { value: ID_TOKEN });

/** Runs the check with prepared answers and collects everything it says. */
async function run(answers: Array<() => Response>, environment: Record<string, string> = env) {
  const printed: unknown[] = [];
  for (const method of ['log', 'error', 'warn', 'info', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => { printed.push(...args); });
  }
  const calls: Array<{ url: string; init: any }> = [];
  const fakeFetch = async (url: URL | string, init: any) => {
    calls.push({ url: String(url), init });
    return answers[calls.length - 1]();
  };
  const result = await checkNpmLink({ env: environment, fetch: fakeFetch });
  const output = JSON.stringify([result, printed]);
  for (const secret of [REQUEST_TOKEN, ID_TOKEN, NPM_TOKEN]) {
    expect(output).not.toContain(secret);
  }
  return { result, calls };
}

afterEach(() => vi.restoreAllMocks());

describe('scripts/check-npm-link.mjs', () => {
  it('passes when npm accepts the identity of this workflow', async () => {
    const { result, calls } = await run([identity, () => answer(201, { token: NPM_TOKEN })]);
    expect(result.ok).toBe(true);
    const ask = new URL(calls[0].url);
    expect(ask.searchParams.get('audience')).toBe('npm:registry.npmjs.org');
    expect(ask.searchParams.get('api-version')).toBe('2.0');
    expect(calls[0].init.headers.Authorization).toBe(`Bearer ${REQUEST_TOKEN}`);
    expect(calls[1].url).toBe('https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/agents-universe');
    expect(calls[1].init.method).toBe('POST');
    expect(calls[1].init.headers.Authorization).toBe(`Bearer ${ID_TOKEN}`);
    for (const call of calls) expect(call.init.signal).toBeInstanceOf(AbortSignal);
  });

  it('says what to check when npm refuses, without repeating a token', async () => {
    const { result } = await run([identity, () => answer(404, { message: `package not found for ${ID_TOKEN}`, token: NPM_TOKEN })]);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('404');
    expect(result.message).toContain('package not found');
    expect(result.message).toContain('2 days');
    expect(result.message).toContain('ADR 0134');
  });

  it('asks for id-token: write when there is no identity to ask for', async () => {
    const { result, calls } = await run([], {});
    expect(result.ok).toBe(false);
    expect(result.message).toContain('id-token: write');
    expect(calls).toHaveLength(0);
  });

  it('fails when GitHub gives no identity', async () => {
    const { result, calls } = await run([() => answer(403, { message: REQUEST_TOKEN })]);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('403');
    expect(result.message).toContain('id-token: write');
    expect(calls).toHaveLength(1);
  });

  it.each([
    ['GitHub', [() => { throw new TypeError(`fetch failed ${REQUEST_TOKEN}`); }]],
    ['npm', [identity, () => { throw new TypeError(`fetch failed ${ID_TOKEN}`); }]],
  ])('turns a network error at %s into a plain failure', async (who, answers) => {
    const { result } = await run(answers);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(`Could not reach ${who}`);
  });

  it.each([
    ['GitHub', [() => answer(200, `<html>${REQUEST_TOKEN}`)]],
    ['npm', [identity, () => answer(200, `<html>${ID_TOKEN}`)]],
    ['npm with no token', [identity, () => answer(201, {})]],
  ])('fails on a malformed answer from %s', async (_who, answers) => {
    const { result } = await run(answers);
    expect(result.ok).toBe(false);
  });

  it('exits 1 with one message when run directly outside GitHub Actions', () => {
    const clean = { ...process.env };
    delete clean.ACTIONS_ID_TOKEN_REQUEST_URL;
    delete clean.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
    const done = spawnSync(process.execPath, [path.resolve('scripts/check-npm-link.mjs')], { env: clean, encoding: 'utf8' });
    expect(done.status).toBe(1);
    expect(done.stderr).toContain('id-token: write');
    expect(done.stderr).not.toContain('    at ');
  });

  it('uses Node built-ins only', () => {
    const text = fs.readFileSync(path.resolve('scripts/check-npm-link.mjs'), 'utf8');
    const imports = [...text.matchAll(/from '([^']+)'/g)].map(match => match[1]);
    expect(imports.every(name => name.startsWith('node:'))).toBe(true);
  });
});
