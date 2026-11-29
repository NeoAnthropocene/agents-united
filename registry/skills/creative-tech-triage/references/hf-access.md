# Hugging Face access

Shared by every creative specialist (D23, D24). The `hf` command line is the only Hugging Face tool: no Hugging Face MCP server, no `mcp-setup` card. It runs through `uv`, so nothing is installed system-wide (D25).

## The command

Every `hf` call is written in full as:

```text
uvx --from huggingface_hub==2.4.0 hf <command>
```

The version is the `huggingface_hub` row of `registry/tested-pins.json`, never "latest". Below, `hf ...` stands for that whole prefix. If `uv` is not on the machine, it is a machine-wide item for the follow-up question; the agent never installs it silently.

## Step 0: is a sign-in needed?

Usually not. Downloads come only from the maker's own repo or an ungated allowed mirror (`leejet`, `city96`, `unsloth`, `QuantStack`, `Comfy-Org`, `timm`, plus `audio-cpp/audio.cpp-gguf` for sound). Right before each download, check live, without signing in:

```text
hf models info <repo> --revision <sha> --expand gated --format json
```

It must return `"gated": false` for every mirror and every ungated maker repo. A mirror that returns `"auto"` or `"manual"`, or that is gone at the pinned revision, is not used. `fetch-stack.mjs` runs this check and refuses on a gated result.

## Sign-in: only as the fallback

It applies only when a needed repo is gated and no allowed ungated mirror serves it. A sign-in opens the maker's own repo; it never widens the allowed-owner list. It cannot replace a conversion step when the maker ships only files the runtime cannot load.

1. Show the licence and say: "This model needs a free Hugging Face account and a one-time agree-to-terms on its page." If the form asks for name, email and country, say so and name who receives them. Ask once; a "no" drops the option.
2. The user does the account steps in the browser: press "Agree and access" on the model page, and create a **fine-grained read token** at `https://huggingface.co/settings/tokens` with only read access to the public gated repos they can access. The agent cannot press the agreement for them; a manual gate also waits for the maker.
3. **The user types `hf auth login` in their own terminal** (in Claude Code, with the `!` prefix). The token never enters the chat.
4. The agent may then run `hf auth whoami`, which prints only a user name. It does not store the name.

## Token rules

- The agent never reads, prints, stores or passes a token. It never runs `hf auth token`, never passes `--token` or sets a token variable, and never copies the token file.
- The token lives in the user's own Hugging Face folder, outside the project. It is never written to `media/project.json`, the sheet or any project file.
- The record keeps only `hfLogin: true`. Not the token, not the user name.
- A 403 or "gated" error after sign-in means the user has not agreed yet, or waits for approval. Say so, link the page, and do not retry in a loop.
- After a download that needed sign-in, mention once that `hf auth logout` removes the login.

## Downloads and verification

```text
hf download <owner>/<repo> <file> --revision <40-hex commit> --local-dir <project>/media/models/<modality>
```

- `--revision` is always the full commit from the stack, never `main`. The files go inside the project folder (D21).
- `fetch-stack.mjs` checks each file's size and **SHA-256** against the stack. A mismatch deletes only that file and stops with exit 3: the snapshot is broken, so re-read it with `hf-fit.mjs --refresh` and tell the lead ([hf-hardware-fit](hf-hardware-fit.md)).
- It writes `media/models/<modality>/manifest.json` with the repo, revision, path, bytes and SHA-256 of each verified file.
- It refuses without the consents of [asking](asking.md): a pick by the user (not a timeout), the licence accepted, and, above 20 GB, the large-download go-ahead.
