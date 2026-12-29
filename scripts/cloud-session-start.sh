#!/bin/bash
# SessionStart hook for Claude Code on the web: Node 24 + dependencies + build.
# Local machines are untouched (exits unless CLAUDE_CODE_REMOTE=true).
set -eo pipefail

if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"

# The cloud image ships Node 22; package.json engines and CI need 24 (see .nvmrc).
# AGENTS_NVM_DIR is for the tests; the cloud image has nvm in /opt/nvm.
export NVM_DIR="${AGENTS_NVM_DIR:-/opt/nvm}"
# --no-use: else loading nvm switches to the .nvmrc version, returns 3 while it is not installed, and set -e ends the script.
. "$NVM_DIR/nvm.sh" --no-use
nvm install "$(cat .nvmrc)" >/dev/null
nvm use "$(cat .nvmrc)" >/dev/null

# Persist Node 24 on PATH for the rest of the session's Bash calls.
if [ -n "$CLAUDE_ENV_FILE" ]; then
  echo "export PATH=\"$(dirname "$(nvm which "$(cat .nvmrc)")"):\$PATH\"" >> "$CLAUDE_ENV_FILE"
fi

npm ci
npm run build

# Only in an environment whose setup script chose the agent-factory Bundle (docs/agent-factory-in-the-cloud.md).
node scripts/cloud-factory.mjs session --home "$HOME" --checkout "$PWD"
