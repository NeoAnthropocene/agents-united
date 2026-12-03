# Hugging Face access

Shared by every creative specialist (D23, D24). The `hf` command line is the only Hugging Face tool: no Hugging Face MCP server, no `mcp-setup` card. It runs through `uv`, so nothing is installed system-wide (D25).

## The command

Every `hf` call is written in full as:

```text
uvx --from huggingface_hub==2.4.0 hf <command>
```

The version is the `huggingface_hub` row of `registry/tested-pins.json`, never "latest". Below, `hf ...` stands for that whole prefix. If `uv` is not on the machine, it is a machine-wide item for the follow-up question; the agent never installs it silently.

## Step 0: is a sign-in needed?

Usually not. Downloads come only from the maker's own repo or an ungated allowed mirror (`leejet`, `city96`, `unsloth`, `QuantStack`, `Comfy-Org`, `timm`, plus `audio-cpp/audio.cpp-gguf` for sound). An entry may name several maker repositories in `makers`, each matched exactly as `maker` is, and a repository there is allowed for that entry only. Right before each download, check live, without signing in:

```text
hf models info <repo> --revision <sha> --expand gated
```

It must return `"gated": false` for every mirror and every ungated maker repo. A mirror that returns `"auto"` or `"manual"`, or that is gone at the pinned revision, is not used. `fetch-stack.mjs` runs this check and refuses on a gated result.

## When a route needs sign-in

Usually this step applies when a needed repo is gated and no allowed ungated mirror serves it. Both LTX-2.5 routes require the maker's agreement, including the sd.cpp route that uses Unsloth's ungated mirror. Before asking the user to agree, explain that clicking “Agree and Access” shares their contact details with Lightricks for possible marketing and targeted ads, and that section 4(i) of its privacy policy explains how to opt out. [Lightricks model card](https://huggingface.co/Lightricks/LTX-2.5/blob/69ecadd4932572caf956135d41cbcdbd697aa442/README.md).

A sign-in opens the maker's own repo; it never widens the allowed-owner list. It cannot replace a conversion step when the maker ships only files the runtime cannot load.

1. Show the licence and say: "This model needs a free Hugging Face account and a one-time agree-to-terms on its page." If the form asks for name, email and country, say so and name who receives them. Ask once; a "no" drops the option.
2. The user does the account steps in the browser: press "Agree and access" on the model page, and create a **fine-grained read token** at `https://huggingface.co/settings/tokens` with only read access to the public gated repos they can access. The agent cannot press the agreement for them; a manual gate also waits for the maker.
3. **The user types `hf auth login` in their own terminal** (in Claude Code, with the `!` prefix). The token never enters the chat.
4. The agent may then run `hf auth whoami`, which prints only a user name. It does not store the name.

## Token rules

- The agent never reads, prints, stores or passes a token. It never runs `hf auth token`, never passes `--token` or sets a token variable, and never copies the token file.
- The token lives in the user's own Hugging Face folder, outside the project. It is never written to `media/project.json`, the sheet or any project file.
- The record keeps only `hfLogin: true`. Not the token, not the user name.
- Hugging Face files come through `hf download` (run by `uvx`), not through the script's own downloader, so the `hf` client alone decides which redirects it follows (for example to its CDN) and the script cannot restrict that from Node; only GitHub runtime archives go through the script's downloader, which allows redirects only to github.com, objects.githubusercontent.com and release-assets.githubusercontent.com over https, at most 5 hops.
- `uvx` gets an allow-listed environment (PATH, system and profile folders, language, proxy, and `HF_HOME` and `HF_TOKEN_PATH` so a login in a custom folder still works) and always runs with `--no-config` and `UV_NO_CONFIG=1`, so no `uv.toml` or `pyproject.toml` steers it; `tar` and `unzip` get a smaller one (PATH, system and temporary folders, language: no profile, `HF_*`, `XDG_*` or proxy variable). Each runs in a fresh empty folder that is removed afterwards. `HF_ENDPOINT`, `HF_HUB_*`, `HF_TOKEN`, other `UV_*`, `PIP_*`, `PYTHON*`, `TAR_OPTIONS`, `UNZIP*`, `LD_PRELOAD`, `DYLD_*` and `NODE_OPTIONS` are never passed.
- A 403 or "gated" error after sign-in means the user has not agreed yet, or waits for approval. Say so, link the page, and do not retry in a loop.
- After a download that needed sign-in, mention once that `hf auth logout` removes the login.

## Downloads and verification

```text
hf download <owner>/<repo> <file> --revision <40-hex commit> --local-dir <project>/media/models/<modality>
```

- `--revision` is always the full commit from the stack, never `main`. The files go inside the project folder (D21).
- `fetch-stack.mjs` checks each file's size and **SHA-256** against the stack. A downloaded file that does not match is deleted, and the run stops with exit 3: the snapshot is broken, so re-read it with `hf-fit.mjs --refresh` and tell the lead ([hf-hardware-fit](hf-hardware-fit.md)).
- A file that is **already in the project** but does not match, cannot be read or is not a regular file stops the run before anything is written (exit 3). The message names the file, and the file is left as it is. It is replaced only when the user asks: run again with `--replace-mismatched`.
- An entry with `makers` keeps each file in its own repository folder, `media/models/<modality>/<owner>/<name>/<path>`, and `--local-dir` is that folder, so files of several repositories never collide; any other entry keeps `media/models/<modality>/<path>`. The stack validator refuses two different files that land on one target (compared without case, after Unicode normalisation) and any file that would land on `manifest.json` or under the downloader's `.cache` folder.
- It keeps `media/models/<modality>/manifest.json` with the repo, revision, path, target (the path under `media/models/<modality>`, which a later reader uses for the layout; an earlier row without it means target = path), bytes and SHA-256 of every verified file. Each run adds to it, by entry and target: it never drops what earlier runs fetched, and an entry that shares a file with another keeps its own row for it, also when the run downloads nothing new.
- It refuses without the consents of [asking](asking.md): a pick by the user (not a timeout) and the licence accepted. Above 20 GB it also needs the large-download go-ahead. The 20 GB counts what the project already holds for the modality (the manifest, any stack file already there at its pinned size, and the runtime archives) plus what this run adds, so fetching entries one at a time still asks. A held runtime archive counts by its folder, not by its file name.
- Runtime archives are listed before they are unpacked. One member that could land outside the build folder refuses the whole archive: a link that points out of the folder or that another member is written through, a hard link to anything but a regular file listed before it under exactly that name, two members that land on the same place (compared without case, after Unicode normalisation), GNU sparse members, a link that chains through a link left by an earlier archive of the same build, a special file, an absolute path, a path with `..`, or a name Windows would rename. A library link inside the folder (such as `libggml.so` to `libggml.so.0`) passes. A refused archive is deleted and nothing from it is unpacked; the run stops with exit 4 (files were written: at least the archive itself), listing what it kept and removed. A link already in the build folder that points outside it refuses the run before anything is downloaded, and a member that a link already in the folder would redirect refuses that archive. Pax global headers that set a path, pax keys that name a file this script does not apply (GNU sparse), malformed pax records and zips that tools could read differently (a trailing byte after the end record, a directory longer than its count, a Unicode path that names another file, a file name whose bytes differ between the two headers or are not valid UTF-8) are refused too.
- Exit codes: 0 done, 1 nothing to do, 2 refused and **nothing was written**, 3 a download failed or a file did not verify, 4 stopped part-way after files were written (a refusal after any write is exit 4, never 2). The exit 4 message lists the verified files it kept (recorded in the manifest) and what it removed.
