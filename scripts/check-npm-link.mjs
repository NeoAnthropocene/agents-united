// Release check (ADR 0134): does npm accept this workflow's identity for this package?
// With `npmPublish: false` the npm plugin no longer asks, so this runs before any commit or tag.
// Never print a token or a raw response body.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REGISTRY = 'https://registry.npmjs.org';
const TIME_LIMIT_MS = 30_000;
const PERMISSION = 'Run this in the Release workflow on GitHub Actions, with `id-token: write` on the job.';
const LINK = 'The trusted publisher on npm is missing, has expired (2 days without a publish), or its fields differ. See ADR 0134.';

const fail = message => ({ ok: false, message: `npm link check failed. ${message}` });

/** One request with a time limit. `body` is `{}` when the answer is not a JSON object. */
async function ask(fetch, url, init) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIME_LIMIT_MS) });
  const body = await response.json().catch(() => null);
  return { response, body: body ?? {} };
}

export async function checkNpmLink({ env = process.env, fetch = globalThis.fetch } = {}) {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: requestUrl, ACTIONS_ID_TOKEN_REQUEST_TOKEN: requestToken } = env;
  if (!requestUrl || !requestToken) return fail(`There is no GitHub identity to ask for. ${PERMISSION}`);

  const { name } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  let who = 'GitHub';
  try {
    const url = new URL(requestUrl);
    url.searchParams.append('audience', `npm:${new URL(REGISTRY).hostname}`);
    const github = await ask(fetch, url, { headers: { Authorization: `Bearer ${requestToken}` } });
    const identity = github.body.value;
    if (!github.response.ok || !identity) return fail(`GitHub gave no identity (status ${github.response.status}). ${PERMISSION}`);

    who = 'npm';
    const npm = await ask(fetch, `${REGISTRY}/-/npm/v1/oidc/token/exchange/package/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${identity}` },
    });
    if (npm.response.ok && npm.body.token) return { ok: true, message: `npm accepts this workflow for ${name}.` };

    let said = String(npm.body.message ?? 'no message');
    for (const secret of [requestToken, identity, npm.body.token]) {
      if (secret) said = said.replaceAll(String(secret), '***');
    }
    return fail(`npm refused ${name} (status ${npm.response.status}: ${said.slice(0, 300)}). ${LINK}`);
  } catch (error) {
    // Only the error's kind: its text can repeat what was sent.
    return fail(`Could not reach ${who} (${error?.name ?? 'Error'}). Run the Release workflow again.`);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { ok, message } = await checkNpmLink();
  if (ok) console.log(message);
  else {
    console.error(message);
    process.exitCode = 1;
  }
}
