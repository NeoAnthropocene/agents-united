#!/bin/bash
# SessionStart hook for Claude Code on the web: Node 24 + dependencies + build.
# Local machines are untouched (exits unless CLAUDE_CODE_REMOTE=true).
# It first brings an old dev up to date, or says that the checkout is old.
set -eo pipefail

# A cloud session can start from a kept copy of the machine whose dev is old. Only a new session updates it, and only
# by a fast-forward of a clean dev; in every other case nothing is changed and one line says why.

# Prints the top-level "source" of the hook input, or nothing when it cannot be read. Plain bash, because Node 24 is
# not there yet. Strings are taken as a whole, so that text inside a title never counts.
hook_source() {
  local rest="$1" depth=0 found='' token string='^"([^"\\]+|\\.)*"' value='^[[:space:]]*:[[:space:]]*"([a-z]+)"'
  [[ "$rest" =~ ^[[:space:]]*\{.*\}[[:space:]]*$ ]] || return 0
  while [[ "$rest" == *[]\"{}[]* ]]; do
    rest="${rest#"${rest%%[]\"\{\}[]*}"}"
    case "${rest:0:1}" in
      '{' | '[') depth=$((depth + 1)); rest="${rest:1}" ;;
      '}' | ']') depth=$((depth - 1)); rest="${rest:1}" ;;
      *)
        [[ "$rest" =~ $string ]] || return 0
        token="${BASH_REMATCH[0]}"
        rest="${rest:${#token}}"
        if [ "$depth" = 1 ] && [ "$token" = '"source"' ] && [[ "$rest" =~ $value ]]; then
          found="${BASH_REMATCH[1]}"
        fi
        ;;
    esac
  done
  [ "$depth" != 0 ] || echo "$found"
}

unchecked() {
  echo "It could not be checked whether the checkout is old: $1. The start goes on."
}

check_checkout() {
  local input='' source='' failed='' behind lacks branch reason refusal old
  # A time limit, so that an input that nobody closes cannot hold up the start.
  [ -t 0 ] || IFS= read -r -d '' -t 2 input
  source="$(hook_source "$input")"

  if [ "$(git rev-parse --is-inside-work-tree 2>/dev/null)" != true ] || [ -n "$(git rev-parse --show-cdup)" ]; then
    [ "$source" != startup ] || unchecked "this folder is not a Git checkout of its own"
    return
  fi

  # -k: a program that ignores the first signal is killed. No output is kept open and no password is asked for.
  if [ "$source" = startup ] && ! GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=true timeout -k 2 "${AGENTS_FETCH_SECONDS:-30}" \
    git fetch --quiet --no-tags --no-recurse-submodules origin +refs/heads/dev:refs/remotes/origin/dev </dev/null >/dev/null 2>&1; then
    failed="dev could not be fetched from origin"
  fi

  if ! git merge-base HEAD refs/remotes/origin/dev >/dev/null 2>&1; then
    [ "$source" != startup ] || unchecked "${failed:-there is no common history with origin/dev to compare}"
    return
  fi
  # --first-parent: a shallow clone cannot tell which commits of a merged side branch it already holds.
  behind="$(git rev-list --first-parent --count HEAD..refs/remotes/origin/dev)"
  if [ "${behind:-0}" = 0 ]; then
    [ -z "$failed" ] || unchecked "$failed"
    return 0
  fi
  lacks="The checkout is old: it lacks $behind changes of origin/dev"
  [ "$behind" != 1 ] || lacks="The checkout is old: it lacks 1 change of origin/dev"

  # What the clone already knows is enough to say that it is old, never to update it.
  if [ -n "$failed" ]; then
    echo "$lacks, as of the last fetch. It was not updated: $failed."
    return
  fi

  if [ "$source" != startup ]; then
    echo "$lacks, as of the last fetch. Nothing was changed, because only the start of a new session updates it."
    return
  fi

  branch="$(git symbolic-ref --quiet --short HEAD)"
  if [ -z "$branch" ]; then
    reason="no branch is checked out"
  elif [ "$branch" != dev ]; then
    reason="the branch $branch is checked out, not dev"
  elif [ -n "$(git --no-optional-locks status --porcelain --untracked-files=normal --ignore-submodules=none || echo unknown)" ]; then
    reason="there are changes or new files that are not committed"
  elif ! git merge-base --is-ancestor HEAD refs/remotes/origin/dev; then
    reason="dev has commits of its own that origin/dev does not have"
  else
    old="$(git rev-parse --short=7 HEAD)"
    # --no-overwrite-ignore: else a fast-forward silently replaces an ignored file. --no-autostash: nothing is put aside.
    if refusal="$(git merge --quiet --ff-only --no-overwrite-ignore --no-autostash refs/remotes/origin/dev 2>&1)"; then
      echo "The checkout was old: dev was brought up to date, from $old to $(git rev-parse --short=7 HEAD)."
      # The new script and .nvmrc must count. The marker stops a second round.
      # A dev without the script: this run goes on with the installation itself.
      [ -f "$self" ] || return 0
      AGENTS_DEV_CHECKED=1 exec bash "$self" </dev/null
    fi
    refusal="${refusal//[$'\n\t']/ }"
    reason="Git refused the update and said: ${refusal:0:300}"
  fi
  echo "$lacks. It was not updated: $reason."
}

if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then
  exit 0
fi

# The full path, to start the script again after an update.
self="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"

# Before Node, because an update can change .nvmrc. "|| :": no failure in this step may end the start.
if [ -z "${AGENTS_DEV_CHECKED:-}" ]; then
  check_checkout || :
fi
unset AGENTS_DEV_CHECKED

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
