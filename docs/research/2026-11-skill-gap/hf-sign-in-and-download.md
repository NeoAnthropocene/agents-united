# Shared Hugging Face sign-in and download for the creative subagents

**Revised 2026-11-29 after the person's answers.** Written in the 3D thread ("Research local 3D models for triage") at the person's request. It covers every creative specialist that downloads models: sound, image, video and 3D. The image, video and sound threads add their own gated cases to section 6. Section 7 records the person's decisions.

**In one line:** the `hf` command line tool, run through uv, does the whole job: the checks, the sign-in, the download and the file verification. No MCP connector or plugin is needed.

Research only. Nothing was installed, run, committed or pushed. Repo state read: `dev` @ 55bbb70.

---

## 1. The person's ask

> "Find a simple way for the user to auth and install from models on Huggingface. Not just for the 3D subagent but for the whole subagents (creative-image, creative-video, creative-sound)." (2026-11-29)

They pointed to four Hugging Face tools: the Claude plugin and Skills, the Codex plugin, the `huggingface_hub` MCP client, and the `hf` CLI.

The rules this draft must keep, all from earlier decisions:
- **Licence first.** The user sees and accepts each licence in chat before anything downloads. The acceptance is stored as `licenceAccepted` in `media/project.json`.
- **Allowed sources.** Files come from the maker's own repo, or from an ungated mirror owned by leejet, city96, unsloth, QuantStack, Comfy-Org or timm.
- **Pinned files.** Every file is pinned by revision and SHA-256 and listed in the tested-pins list.
- **Location.** Models live inside the project folder.
- **uv** manages every Python package, never a global `pip install`.
- **Privacy.** The person's name, email or project details never go into a request to an outside service.

## 2. What each Hugging Face tool can do (read 2026-11-29)

| Tool | What it does | Can it download into the project folder? | Can it sign the user in? | Status |
|---|---|---|---|---|
| **`hf` CLI** (`huggingface_hub`) | **Checks:** `hf models info <repo> --revision <sha> --expand …` (gate status, licence, files), `hf models card <repo> --metadata` (licence fields), `hf download … --dry-run` (files and sizes before downloading). **Sign-in:** `hf auth login` ("from your browser, or using a token"), `hf auth whoami`, `hf auth logout`. **Download:** `hf download <repo> [files] --revision <sha> --local-dir <dir> --include <glob>`. **Verify:** `hf cache verify <repo> --revision <sha> --local-dir <dir> --fail-on-missing-files` (checksums). Every command takes `--format json`. Runs as `uvx hf …` with no install step. | **Yes** | **Yes.** It stores a token in the user's Hugging Face folder (`~/.cache/huggingface/token`). | Verified (official CLI guide; command list in the `hf-cli` Skill, read 2026-11-29). The browser sign-in's token scope was not checked. |
| **Hugging Face MCP server** (hosted at `https://huggingface.co/mcp`, the Claude and Codex connector) | Search models, read cards, licences, gating status and file lists (`hf_fs ls/cat/stat`, `hub_repo_details`). Claude Code adds it with `claude mcp add hf-mcp-server -t http https://huggingface.co/mcp?login`. | **No.** It reads and lists, and it does not write files to disk. | Yes, through OAuth for its own calls. Its sign-in does not reach the CLI. | Verified (tool definitions in this session; GitHub listing) |
| **Claude plugin and Skills** (`huggingface-skills`) | Bundles the MCP server and Skills such as `hf-cli`, which teach the agent the CLI | Through the CLI it teaches | Through the CLI or MCP | Verified (the plugin's Skills load in this session) |
| **Codex plugin** | The same idea for Codex | Through the CLI | Through the CLI or MCP | Claimed (link only, not opened) |
| **`huggingface_hub` MCP client** (`MCPClient`, `Agent`) | A **library for building agents** that call MCP tools | No; it is not a downloader | Uses the saved token | Verified (package reference) |
| Standalone installer (`curl … \| bash`, `irm … \| iex`) | Installs `hf` system-wide, plus a global `hf-cli` Skill unless excluded | Yes | Yes | Verified. **Not used:** it is a piped installer and a machine-wide install, and uv covers it. |

**So the CLI alone covers the whole process** (your question, 2026-11-29). Everything the MCP connector does for us (gate status, licence, file list) the CLI also does, with JSON output, and the CLI also downloads and verifies, which the connector cannot. Using one tool keeps one pin, one sign-in and one set of instructions that work the same in Claude, Codex and any other host. **No MCP card is added to `mcp-setup`.** Users who already have the Hugging Face connector or plugin can keep it for browsing, but no specialist depends on it.

## 3. Recommended flow (one shared reference for all creative specialists)

Home: `registry/skills/creative-tech-triage/references/hf-access.md`, read by every creative specialist. CLI only, so `mcp-setup` gets no Hugging Face card.

All commands below are written `hf …` for short. In full they are `uvx --from huggingface_hub==<pin> hf …`.

**Step 0. Is a sign-in needed at all?**
- Check the stack's files. If every file comes from an ungated maker repo or an allowed mirror, no sign-in is needed: skip to step 4.
- The stack entry says so (`gated`, `needsSignIn`). Right before the download, the specialist confirms it live, read-only and without signing in: `hf models info <repo> --revision <sha> --expand gated --format json` must return `"gated": false` for every mirror and ungated maker repo.
- **Mirrors must really be ungated** (your rule, 2026-11-29). A mirror that returns `"auto"` or `"manual"`, or that no longer exists at the pinned revision, is not used. The specialist falls back as described below and tells the user why.

**Step 1. Show the licence and the extra step.** The specialist shows:
- the licence;
- the line *"This model needs a free Hugging Face account and a one-time 'agree to terms' on its page."*;
- for a gated form like Stability's, *"The form asks for your name, email, country and organisation, and sends them to <maker>."*

It asks once. A "no" drops the option, and the next fitting option is offered.

**Step 2. The user does the account steps themselves, in the browser.** The specialist gives two links:
- the model page, to press "Agree and access";
- the token page `https://huggingface.co/settings/tokens`, to create a **fine-grained read token** with "Read access to contents of all public gated repos you can access" ticked, and nothing else. A token that can only read is harmless if leaked.

Gate acceptance cannot be done from the CLI or the agent. It is a click on the website, and `manual` gates also wait for the maker's approval.

**Step 3. The user signs in from their own terminal, so the token never enters the chat.**
- The command is `uvx --from huggingface_hub==<pin> hf auth login`. In Claude Code, the user can type it with the `!` prefix. The prompt hides the token while typing. `hf auth login` also offers a browser sign-in. Because the token scope that route grants was not checked, the guide uses the read-only token the user made in step 2.
- **The specialist never runs `hf auth token`**, which prints the token, and never passes `--token` on a command line.
- The token lands in the user's Hugging Face folder, outside the project, so it is never committed. It is never written to `media/project.json`, the System Specs sheet or any project file.
- The specialist then runs `uvx --from huggingface_hub==<pin> hf auth whoami`. That confirms the sign-in and prints only a username. The username is not stored either.

**Step 4. Download, pinned, into the project folder:**
```
uvx --from huggingface_hub==<pin> hf download <owner>/<repo> <file> [<file> …] \
    --revision <commit-sha> --local-dir <project>/media/models/<stack-id>
```
- `--revision` is always the full commit SHA from the stack entry, never `main`.
- Before a large download, `hf download … --dry-run` shows the files and sizes, so the figures shown to the user match what will arrive.
- Afterwards, `hf cache verify <owner>/<repo> --revision <commit-sha> --local-dir <dir> --fail-on-missing-files` checks the files against the Hub's checksums, and the specialist compares each SHA-256 with the stack entry. A mismatch deletes the file and stops.
- The CLI keeps a small `.cache/huggingface` folder inside `--local-dir`, which is fine inside the project.
- A **403 or "gated" error** means the user has not yet pressed "Agree" or is still waiting for approval. The specialist says so and links the page again. It does not retry in a loop.

**Step 5. Record the download.** In `media/project.json` it records: the repo, revision, files, SHA-256 values, `licenceAccepted`, and `hfLogin: true|false` (the field name the image thread uses). It never records the token or the username.

**What signing in does not change.** A sign-in opens only the **maker's own** gated repo. It never widens the allowed-owner list: a file that exists only from another uploader stays out. A sign-in also cannot replace a conversion step when a maker ships only diffusers or PyTorch files.

**Fallback when a mirror disappears.** If `follow-pins` finds that an allowed mirror was deleted, became gated or changed its files (the plan's regression step), the stack entry falls back to the maker's gated original. This flow then applies, and the stack's `needsSignIn` turns true until a new allowed mirror is pinned. The bump PR says so.

**Signing out.** `uvx --from huggingface_hub==<pin> hf auth logout`, mentioned once after a download that needed sign-in, for users who want it.

## 4. Why the CLI alone

- It covers every step: the checks (`models info`, `models card`, `download --dry-run`), the sign-in, the download and the checksum verification.
- It works the same on Claude Code, Claude Desktop's Code tab, Codex and other hosts, because it is only a command.
- It writes into the project folder at an exact revision. The MCP tools cannot.
- `uvx` with a pinned `huggingface_hub` version fits the uv rule and the tested-pins list. There is nothing to install system-wide.
- One tool means one pin, one sign-in and one set of instructions. The MCP connector would add a second sign-in (OAuth) that the CLI does not share, for no step the CLI cannot do.

## 5. Pins and Skills this touches

| Item | Where | Note |
|---|---|---|
| `huggingface_hub` (PyPI), run through `uvx --from huggingface_hub==<pin> hf` | tested-pins list, kind `pypi` | One pin shared by all creative specialists. `follow-pins` watches its releases like any other. |
| `uv` | tested-pins list, kind `github-release` | Already proposed in the 3D report. |
| `creative-tech-triage/references/hf-access.md` | new reference | Sections 3 and 4 of this file, shortened. |
| Each modality's stack file | `stacks/*.json` | Each file entry gets `gated` and `needsSignIn` fields. `follow-pins` re-checks `gated` with `hf models info` on every run, so a mirror that turns gated or disappears is caught before users hit it. |

## 6. Known gated cases, by modality (each thread adds its own)

| Modality | Model | Gate | Allowed mirror? | Route |
|---|---|---|---|---|
| 3D | Stable Fast 3D (`stabilityai/stable-fast-3d`) | Stability form (name, email, country, organisation) | None found (2026-11-29) | Sign-in flow, steps 1 to 5 |
| 3D | DINOv3 for trellis.cpp | Meta, manual approval | `timm` mirror (allowed) | No sign-in needed |
| 3D | TRELLIS.2 (`microsoft/TRELLIS.2-4B`), TRELLIS-image-large, BiRefNet, TripoSR | Ungated maker repos | — | No sign-in needed |

Live check of the 3D sources on 2026-11-29 (Hugging Face repo details): `stabilityai/stable-fast-3d` shows **Gated**. `microsoft/TRELLIS.2-4B`, `microsoft/TRELLIS-image-large`, `timm/vit_large_patch16_dinov3.lvd1689m`, `ZhengPeng7/BiRefNet` and `stabilityai/TripoSR` show no gate (`gated: false` in the API reads of 2026-11-28 and 2026-11-29).
| Image | SeFi-Image | Gated maker original | None (the only ungated copy is from `realrebelai`, not allowed) | Sign-in flow |
| Image | FLUX.1 dev, Kontext, FLUX.2 dev, klein 9B, FLUX.3 Klein (BFL); SD 3.5 (Stability); Krea 2; Fibo 2.0 | Gated maker originals | **Yes**, allowed mirrors | No sign-in. The sign-in flow is only the fallback if a mirror disappears. |
| Image | SD 2.1, SDXS | Maker ships diffusers files | — | A sign-in does not help; needs a conversion step |
| Image | Krea 2 GGUF, Ideogram 4 Q8 | Exist only from uploaders not on the list | No | A sign-in does not help; not offered |
| Image | BRIA RMBG-2.0 | Gated | — | CC BY-NC; never offered |
| Video | **LTX-2.5 int8-convrot for ComfyUI** (`Lightricks/LTX-2.5`, the only LTX stack) | Gated, **`auto`** (approved on the click, no waiting) | **None.** The int8-convrot files exist only in the maker repo; `unsloth/LTX-2.5-GGUF` mirrors only sd.cpp files, which the person ruled out for LTX | Sign-in flow, steps 1 to 5 |
| Video | Wan 2.2 TI2V-5B, T2V-A14B, I2V-A14B GGUF (QuantStack); umt5-xxl GGUF (city96); Wan 2.1 1.3B fp16 (Comfy-Org); HunyuanVideo 1.5 fp8 (Comfy-Org); MiniMax-H3 GGUF (leejet) | Ungated allowed mirrors | — | No sign-in needed |
| Video | FastMetal-QAD 1.3B / 5B / 14B (`FastVideo/*`, Mac path) | Ungated maker repo | — | No sign-in needed; offered only if the person allows `FastVideo` as the maker (video open question 8) |
| Sound | Stable Audio 3 Small Music and SFX (`stabilityai/stable-audio-3-small-music`, `-sfx`) | Stability agreement, gate type `auto` (approved at once after the click) | **Yes**: `audio-cpp/audio.cpp-gguf` (the audio.cpp project's own repo, allowed by the person 2026-11-29), `gated: false` | No sign-in. The licence is still shown first (Stability Community: under USD 1M yearly revenue, credit line). Sign-in flow only if the mirror disappears; then audio.cpp's `stable_audio_3_small_*_safetensors` packages load the maker's files |
| Sound | ACE-Step 1.5 Turbo (incl. Qwen3-Embedding-0.6B), Kokoro 82M | Ungated maker repos | `audio-cpp/audio.cpp-gguf` (Q8_0 GGUF) | No sign-in. Rakkase downloads the maker's own files (`ACE-Step/Ace-Step1.5` @ `19671f4`) |
| Sound | Voice Isolator (`inworld/voice-isolator` @ `9b0285b`) | Ungated maker repo | — (the Etherll GGUF is not an allowed owner, so it is not used) | No sign-in |

Live check of the sound sources on 2026-11-29 (Hub API, `expand=gated,sha`): `stabilityai/stable-audio-3-small-music` and `-sfx` show `"gated": "auto"`. `audio-cpp/audio.cpp-gguf` (head `260c7cd`), `ACE-Step/Ace-Step1.5` (`19671f4`), `hexgrad/Kokoro-82M` (`f3ff357`) and `inworld/voice-isolator` (`9b0285b`) show `"gated": false`.

Live check of the video sources on 2026-11-29 (Hub model API, `gated` field): `Lightricks/LTX-2.5` **`auto`** (rev `69ecadd4`). `false` for `QuantStack/Wan2.2-TI2V-5B-GGUF` (`57437632`), `QuantStack/Wan2.2-T2V-A14B-GGUF` (`73eafba5`), `QuantStack/Wan2.2-I2V-A14B-GGUF` (`6c671745`), `city96/umt5-xxl-encoder-gguf` (`b535255b`), `leejet/MiniMax-H3-GGUF` (`eee1dd2f`) and `FastVideo/FastMetal-5B-QAD` (`5e4819ec`). **Two Comfy-Org repos were renamed**, and the old names now redirect: `Comfy-Org/Wan_2.1_ComfyUI_repackaged` → `Comfy-Org/Wan-2.1` (`d6258323`) and `Comfy-Org/HunyuanVideo_1.5_repackaged` → `Comfy-Org/Hunyuan-Video-1.5` (`1405a2b7`), both ungated. Stack entries should pin the new names, and `follow-pins` should treat a redirect as a rename to re-pin, not as a disappearance.

## 7. The person's decisions (2026-11-29)

1. **One tool:** the `hf` CLI through `uvx` does everything: checks, sign-in, download and verification. Asked "if the CLI can do everything, do we need the MCP?": no. The CLI covers every step, so no MCP is used and no MCP card goes into `mcp-setup`.
2. **The token:** read-only, made by the user, typed only into their own terminal, and stored in Hugging Face's own folder, never in the project or the chat. **Approved.**
3. **Mirror first:** allowed mirrors first; a sign-in only when no allowed mirror exists or a mirror disappears. Mirrors must be checked as really ungated. **Approved.**
4. **Where it lives:** one shared `hf-access.md` guide in `creative-tech-triage`, with no `mcp-setup` card, because the CLI covers the whole process. **Approved**, with the CLI-only change.

## Sources (read 2026-11-29)

- Hugging Face CLI guide: https://huggingface.co/docs/huggingface_hub/en/guides/cli.md
- `huggingface_hub` MCP reference: https://huggingface.co/docs/huggingface_hub/main/en/package_reference/mcp.md
- Hugging Face MCP server: https://huggingface.co/docs/hub/en/agents-mcp ; https://github.com/mcp/huggingface/hf-mcp-server
- The `hf-cli` Skill's command list (huggingface-skills plugin), read 2026-11-29
- Live repo details for the 3D sources, read 2026-11-29
- Gated-repo facts for 3D: [3d-stack-research.md](3d-stack-research.md)
