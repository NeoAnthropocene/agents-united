# Sheet format

`scripts/specs.mjs` writes schema 5 using the fields below, in the order shown.

## Files
- `.agents-universe/system-specs.md`: the short, human-readable sheet (target under 2,500 characters).
- `.agents-universe/system-specs.json`: the same facts as data, written beside the Markdown file.
- `--out <file.md>` names the Markdown file; the JSON file takes the same name with `.json`. The file must end in `.md`, stay inside the working folder (no absolute path outside it, no `..` escape), and may overwrite only an earlier sheet (first line `# System specs`) or an empty file; the `.json` beside it may overwrite only an earlier sheet. Each refusal exits 2.
- Writes go through a temporary file in the same folder and a rename, the JSON last.
- When the sheet is created in the default folder `.agents-universe/`, the script writes a `.gitignore` containing `*` there, so the sheet is never committed by accident. An existing `.gitignore` in that folder with other content is left alone and the output line says so. No project-level `.gitignore` is edited.

## Fields (JSON)
| Field | Meaning |
|---|---|
| `schemaVersion` | The format version, `5`. A sheet with another version is never reused; a schema 3 or 4 sheet can still be read, with the tools it recorded. |
| `collectedAt` | UTC time of collection, `YYYY-MM-DDTHH:MM:SSZ`. |
| `os.family` | `windows`, `linux`, `macos` or `other`. |
| `os.environment` | The same, or `wsl` when Linux runs inside Windows Subsystem for Linux. |
| `os.name` | Edition or distribution name (for example "Windows 11 Pro", "Ubuntu 24.04 LTS", "macOS 15.1"). |
| `os.distribution` | Linux distribution name, else `null`. |
| `os.release` | Release or build number. On macOS the product version (from the system's own version tool); when that cannot be read, "Darwin kernel" and the kernel release. |
| `os.architecture` | CPU architecture (`x64`, `arm64`). |
| `os.wsl` | On Windows: `present` when the WSL launcher lists at least one distribution, `installed, no distribution` when it answers with an empty list, `absent` when it is missing or fails, or `not determined`. Elsewhere `not applicable`. |
| `cpu.model`, `cpu.logicalCores` | Processor model text and the number of logical cores the process may use (`availableParallelism`); `null` when unreadable. |
| `cpu.flags` | Supported CPU flags in `CPU_FLAGS` order, with no duplicates. `[]` means the source was read and no allowlisted flags matched. `null` means the flags could not be determined. |
| `memoryGiB` | Total memory, rounded to whole GiB; `null` when unreadable or zero. |
| `freeMemoryGiB` | Free memory at collection from `os.freemem()`, rounded like total memory. This is a snapshot. |
| `unifiedMemory` | `true` for Apple silicon (`macos` and `arm64`), `false` for the other recognized families and `null` for `other`. |
| `gpus[]` | `{ name, vramGiB, kind, driver }`. VRAM comes from NVIDIA SMI or the macOS system profiler, else `null`. `kind` is `dedicated`, `integrated` or `not determined`, inferred from familiar model names. `driver` is a version of up to four numeric components, from NVIDIA SMI or Windows CIM, else `null`. Only standard output is used. An unreadable GPU list has one `not determined` entry with unknown kind, VRAM and driver. |
| `gpuBackends` | `{ cuda, rocm, vulkan, metal }`, each `present`, `absent`, `not determined` or `not applicable`. See the backend probe rules below. |
| `freeDiskGiB` | Free space of the volume that holds the working folder, rounded; `null` when unreadable or zero. |
| `shells[]` | `{ name, status, version }` for pwsh, powershell (Windows), bash, zsh, cmd (Windows). On Windows a `bash` found under System32 is the WSL launcher: it is not run and is listed as `bash (WSL launcher)`; a `bash` under a Git or MSYS folder is listed as `bash (Git Bash/MSYS)`. No path is printed. |
| `tools[]` | `{ name, status, version }` for the fixed tool table in `scripts/specs.mjs` (`PROBES`). |
| `comfyui` | `{ status, via, version }`. `status` is `found`, `not found` or `not determined`. A hit has `via` `folder`, `named folder`, `desktop app` or `comfy-cli`. Only a `folder` or `named folder` hit can have a digits-and-dots `version`. `named folder` is a folder the user named (see ComfyUI detection); the field needs no schema change, and a reader that does not know a `via` value refuses the sheet. Unavailable details are `null`. |
| `addendum` | `null` or `{ by, measuredAt, fields }`. `fields` lists the distinct allowlisted field names merged from the last specialist measurement that filled an unknown value. |
| `fingerprint` | `{ hash, parts }`: one 8-character hash per probed tool, per shell (`shell pwsh`, ...), for the ordered absolute PATH entries (`PATH`), `os release`, `architecture` and `memory`, and one SHA-256 over all parts (it must equal the hash of `parts`, else the sheet is not valid). Hashes only, never a path (see `check` below). |

`status` is one of, with one meaning each:
- `present`: the version call ran and exited 0, or the Windows browser file was found. `version` holds a numeric version when available, else `null` (ffmpeg can print only a build ID).
- `absent`: the tool was not found in its probe locations. A Windows Store python stub or a macOS `/usr/bin` developer-tools stub counts as absent (see below).
- `not determined`: the tool was found but the call timed out, failed (non-zero exit), the whole collect ran out of its time bound, or the runner broke. Instruction for every reader: report it and treat it as unknown, never as missing and never as available; a new collection, which only the coordinating agent (or an agent working alone) may run with `--refresh`, can resolve it, and if the tool is still not determined afterwards it stays unknown.

## Hardware and backend probes

`CPU_FLAGS`, in order, is `sse4_2`, `avx`, `avx2`, `fma`, `f16c`, `avx512f`, `avx512_bf16`, `avx512_vnni`, `avx_vnni`, `amx_tile`, `neon`, `dotprod`, `i8mm`, `bf16`, `sve`.

- Linux reads the first `flags` or `Features` line in `/proc/cpuinfo`. It maps arm `asimd` to `neon` and `asimddp` to `dotprod`.
- macOS x64 reads `machdep.cpu.features` and `machdep.cpu.leaf7_features` with `/usr/sbin/sysctl -n`. It maps `SSE4.2`, `AVX1.0`, `AVX2`, `FMA`, `F16C`, `AVX512F` and `AVX512VNNI` to the corresponding flags. On arm64 it reads `hw.optional.AdvSIMD` and `hw.optional.arm.FEAT_DotProd`, `FEAT_I8MM` and `FEAT_BF16`, using the flags whose options report `1`.
- Windows uses a fixed `pwsh -NoProfile -NonInteractive -Command` script to test .NET intrinsics `Sse42`, `Avx`, `Avx2`, `Fma`, `Avx512F`, `AvxVnni`, `AdvSimd` and `Dp`. Failed or unavailable `pwsh` gives `null`. The .NET list omits `f16c` because .NET exposes no F16C intrinsic class. Windows PowerShell 5.1 lacks these intrinsics.
- NVIDIA SMI requests `name,memory.total,driver_version` as headerless CSV with no units. Windows falls back to CIM `Win32_VideoController` for the name and driver. Linux falls back to the `lspci` display classes. macOS reads `system_profiler SPDisplaysDataType`. Recognized models include NVIDIA, Radeon RX/Pro and Intel Arc for dedicated GPUs, and Intel UHD/Iris, Vega graphics and Apple silicon for integrated GPUs.
- **CUDA** is `present` when NVIDIA SMI exits successfully with a GPU row. This confirms an answering NVIDIA driver. The CUDA toolkit is outside the probe. Missing NVIDIA SMI yields `absent`, and a failure, timeout or empty result yields `not determined`. macOS reports `not applicable`.
- **ROCm** is `present` on Linux when `rocminfo` exits successfully with `gfx` in its output, `absent` if the tool is missing and otherwise `not determined`. Elsewhere it is `not applicable`. The Windows HIP SDK is outside the probe.
- **Vulkan** is `present` when `vulkaninfo --summary` exits successfully and `not determined` when it fails or times out. If it is missing, the Windows System32 `vulkan-1.dll` or a Linux `libvulkan.so.1` in `/usr/lib/x86_64-linux-gnu`, `/usr/lib/aarch64-linux-gnu`, `/usr/lib64` or `/usr/lib` yields `not determined`. A loader alone leaves driver support unconfirmed. With neither tool nor loader, Vulkan is `absent`. macOS reports `not applicable`.
- **Metal** is `present` on macOS arm64. On x64 the display profiler must report `Metal Support:` or `Metal Family:` for `present`. Otherwise it is `not determined` on macOS or `not applicable` elsewhere.

All hardware commands share the collector's time budget and use fixed argument arrays.

## Tool table
node, npm, pnpm, yarn, bun, deno, python, pip, uv, git, gh, docker, docker compose, podman, kubectl, helm, terraform, az, aws, gcloud, vercel, supabase, java, dotnet, go, rustc, cargo, ruby, php, ffmpeg, claude, codex, agy, fluidsynth, chromium, cmake, c compiler. The four probes appended by schema 4 use `--version` when they run a command. A new probe changes the fingerprint key list and requires a schema bump and a new key-list pin in the test.

- Chromium tries `chromium`, `chromium-browser`, `google-chrome` and `google-chrome-stable` on PATH. On macOS it then tries the binaries inside `/Applications/Chromium.app` and `/Applications/Google Chrome.app`.
- On Windows the browser probe checks Chrome under `ProgramFiles`, `ProgramFiles(x86)` and `LocalAppData`, then Edge under `ProgramFiles(x86)` and `ProgramFiles`. It takes the first browser executable found, with its highest numeric four-part sibling version directory if available. It never launches a browser. Its fingerprint part uses the same executable candidates.
- The C compiler probe tries `cc`, `gcc` and `clang`. Discovery of MSVC `cl` outside a developer prompt is outside this probe.

Command probes use fixed argument arrays with no shell string, searching the absolute entries of PATH or using a fixed absolute executable path. Output is capped at 64 KB. Timeouts are normally five seconds, or twelve for slow cloud CLIs, within the shared collection budget. On timeout the runner ends the process tree.
- Host command lines (`agy`, `claude`, `codex`) are run with a version flag only. A host command that opens a window would be a defect of that host; they were seen to behave on one Windows machine and were not tried on others.
- pnpm and yarn may be Corepack shims. The probes run with `COREPACK_ENABLE_NETWORK=0`, which the Corepack documentation (github.com/nodejs/corepack, configuration) says blocks every network fetch, so a shim that is not cached fails and the tool reads `not determined` instead of downloading anything. `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` would only hide the download URL, so it is not used. Not verified live: no Corepack shim was present on the machine where this was written.
- macOS developer-tools stub handling is **unverified** on a Mac. The script asks `xcode-select -p` once. If developer tools are absent, `/usr/bin` stubs for git, python, pip, cc, gcc and clang count as absent and are skipped. For java it first asks `/usr/libexec/java_home` and discards its output.

## ComfyUI detection

The search is read-only and makes no process, port or network probe. The first hit wins. These default locations are **unverified** on live installations.

1. A folder the user named: `collect --comfyui <folder>`, else the environment variable `COMFYUI_PATH` when the user set it. The folder must hold a `main.py` file and a `comfy` directory; the version is read as below and `via` is `named folder`. Put a folder that has spaces in quotes; `--comfyui=<folder>` is refused, and a refused argument is never echoed. A `--comfyui` folder that is not ComfyUI stops `collect` with exit 2 and writes nothing; `--comfyui` always collects again, as `--refresh` does, and records the reading it checked. A `COMFYUI_PATH` that holds no ComfyUI is ignored and the search goes on; a collection prints the note "COMFYUI_PATH holds no ComfyUI folder, so it was ignored" (on stderr with `--json`), and a reuse prints none. The Skill never sets `COMFYUI_PATH`. Neither the folder nor the variable's value is written or printed: a later reuse keeps the result, and a later full collection finds the folder again only through `--comfyui` or `COMFYUI_PATH`.
2. Look for `ComfyUI` containing a `main.py` file and a `comfy` directory in the working folder, home and then `Documents` under home. Read `__version__` from `comfyui_version.py` when available.
3. Then, in the same three places and that order, a folder whose name starts with `ComfyUI` (case as written, names in sorted order), or its `ComfyUI` subfolder (the Windows portable layout, `ComfyUI_windows_portable/ComfyUI`), with the same two entries; `via` is `folder`. A place that cannot be listed is skipped, because the prefix search is a best effort. For a folder the user named and a prefixed folder, the two entries confirm ComfyUI and an unreadable version file gives `version: null`; for the exact name, a read error gives `not determined` as before. A custom node folder such as `ComfyUI-Manager` has no `main.py` and `comfy` directory, so it never matches.
4. Read `ComfyUI/config.json` under `APPDATA` on Windows, `~/Library/Application Support` on macOS or `~/.config` on Linux. A `basePath` string that points to an existing directory confirms a Desktop install.
5. Resolve `comfy` on PATH. The executable is never run because the CLI can prompt on first use.

No hit gives `not found`. A read error other than a missing file gives `not determined`. The detected paths, the named folder and `basePath` never enter either sheet. An addendum cannot record `named folder`: only `collect` checks a folder the user names.

## Privacy rule
Never in the sheet: the user name, the machine name, the home folder or any absolute path (the sheet may say `~` or a workspace-relative path), environment variable values, git remotes, account or login state, or whether any credential exists. The collector asks no tool about accounts. Tool names, statuses and versions are never scrubbed: versions hold digits only.

The free-text fields (CPU model, OS name, distribution and release, GPU names and the addendum author) are scrubbed and cleaned to one line as follows:
- The home folder (any separator, any case), UNC paths, drive paths and other absolute paths are replaced everywhere.
- Addendum author labels also have path-like tokens removed before rendering.
- An account-derived token (the user name, the home folder's name, the machine name and its first label, and the values of USERNAME, USER, LOGNAME, COMPUTERNAME and USERDOMAIN, which are matched and never emitted) of five or more characters is replaced anywhere in the text as a whole word, case-insensitively ("jane" inside "janeway" is not touched), unless it is one of these ordinary words: ubuntu, debian, fedora, centos, rocky, alma, alpine, arch, kali, windows, server, linux, intel, nvidia, apple, microsoft, admin, user, root, runner.
- A token of three or four characters is replaced only when it touches a path separator or an @, or when it is the whole field.
- NOT removed: a short (under three characters), three- or four-character, or stoplisted account name inside plain text. A user named "ubuntu" leaves "Ubuntu 24.04" intact, and that is the price of keeping real OS names readable.
A test plants a fake user name, machine name and home path, in plain words and in path-like forms, and checks that none reaches either file.

## Collect once, trust, and check
`collect` recomputes the fingerprint (no process is started) and reuses the sheet when it is valid, from this machine, and the fingerprint is identical, whatever the sheet's age. "From this machine" means the same OS family and architecture. A fingerprint that differs only in the PATH entries is also a reuse, with no tool run: the output line says "(PATH differs from the collection)" and the stored PATH part is kept, so two agents with different PATHs never overwrite each other's sheet. Any other difference (a tool, a shell, OS release, architecture or memory), or an invalid or foreign sheet, collects again; when an earlier valid sheet existed, the output line names the parts that differed (names only). A sheet copied from elsewhere cannot match without this machine's tool file sizes and times, so it is not reused. `--refresh` always collects again and is run only by the coordinating agent, or by an agent working alone. There is no age limit and no `--max-age`.

A sheet is valid when the JSON has exactly the keys above, statuses from the enum, versions that are numbers, free text on one line from a small character set, a `collectedAt` of the exact shape, and a well-formed fingerprint whose hash equals the hash of its parts and whose memory and architecture parts agree with the sheet's own fields. A cached sheet is untrusted input: the Markdown is always rewritten from the validated JSON, never trusted from disk. An empty Markdown file or one without the header counts as no sheet.

The fingerprint key list is tied to the schema number. `check` on schema 3 exits 1 with `another format, run collect`. `collect` replaces schema 3 and reports `replaced a schema 3 sheet`. A higher schema is never overwritten and exits 2.

`readSheet(parsed)` returns `{ schema: 5, sheet }` for a valid current sheet. Schema 3 and 4 also listed the `cline` program. A schema 4 sheet is validated with `FINGERPRINT_KEYS_V4` and returned as `{ schema: 4, sheet }`, unchanged. A schema 3 sheet is validated with the old key sets and `FINGERPRINT_KEYS_V3`, then returned as `{ schema: 3, sheet }` with a renderable view in the current shape. The view keeps `schemaVersion: 3` (so its Markdown says `schema 3`, and it never validates as a current sheet), keeps the old fingerprint and derives unified memory from the stored OS and architecture. Flags, free memory, GPU drivers and addendum metadata are `null`. GPU kind, each backend, the four new tools and ComfyUI are `not determined`. `readSheet` returns `null` for unsupported or invalid input. Use `validateSheet` to validate a current sheet for reuse.

## Specialist addendum

A specialist's fallback probe writes a JSON file and gives its path to the coordinating agent. The coordinating agent or an agent working alone runs `collect --addendum <file>`. The input must be inside the working folder and at most 64 KB. The same containment and link rules as `--out` apply.

```json
{
  "format": "system-specs-addendum/1",
  "by": "subagent-sound-designer",
  "measuredAt": "2026-11-29T10:00:00Z",
  "fields": {
    "cpu.flags": ["avx2", "fma"],
    "gpuBackends.vulkan": "present",
    "freeMemoryGiB": 12
  }
}
```

`by` is 1 to 60 characters of `cleanText`. `measuredAt` has the same UTC shape as `collectedAt`. `fields` has 1 to 20 entries drawn from `freeMemoryGiB`, `unifiedMemory`, `cpu.flags`, `gpuBackends.cuda`, `gpuBackends.rocm`, `gpuBackends.vulkan`, `gpuBackends.metal`, `comfyui`, `gpus`, and `tools.<name>` for each probe. Each value follows the corresponding sheet validation rules. A tool value contains `{ status, version }`. A specialist reports only what it measured, so a value that is itself unknown (`null`, `not determined`, the single unknown GPU entry, a tool or ComfyUI result with status `not determined`) is refused. A tool reading has a `null` version unless its status is `present`. Version strings are at most 32 characters and four numeric parts, for tools, GPU drivers and `comfyui.version`. In a stored sheet, `addendum.fields` has at most 20 names in allowlist order.

`collect` applies its usual reuse and `--refresh` rules before merging. The merge fills unknown readings (`null`, `not determined`, the single unknown GPU entry, or a tool or ComfyUI result with status `not determined`). Determined readings are kept and their field names are reported. When at least one reading is merged, JSON records `by`, `measuredAt` and the merged field names in allowlist order. Markdown adds `Measured by <by> at <measuredAt> (specialist probe; replaced by the next collection): <fields>`. When no reading is merged, previous metadata is kept.

The merge keeps the fingerprint unchanged, including the executable-file parts for tools whose version results are filled. Reuse preserves the merged readings. Recollection supplies new readings and drops the old addendum. `--json` prints the merged collection without writing either file and sends any kept-field notice to stderr.

Missing, linked, outside, unreadable or oversized files, malformed JSON, a wrong format, invalid author or timestamp, and empty, oversized, invalid or unknown-valued field sets all exit 2 and write nothing. Diagnostics for unknown fields and invalid field values name the field without echoing its value.

### check
`check` tests whether the environment changed since collection, read-only and without running any tool or making any version call. It looks up each probed tool and shell in the same locations as collection and hashes file presence, size and modification time, along with the PATH entries, OS release, architecture and total memory. It compares those parts with the JSON fingerprint and prints one line:
- `unchanged` (exit 0): nothing differs, or only the PATH entries differ and no tool or shell part does; in the second case the line ends "(PATH differs from the collection)".
- `changed: <names>` (exit 3): the names of the tools, shells, `os release`, `architecture` or `memory` that differ, never a path, at most eight and then "... and N more". When the PATH entries differ too, the line starts `changed: PATH differs from the collection, so the names may be a PATH effect:`.
- exit 1: `no usable sheet` (missing, damaged, edited, or from another machine), or `another format, run collect` when the sheet has another schema number.
It writes nothing and takes well under a second.

What `check` and the fingerprint do not cover, plainly:
- A tool updated in place with the same file size and modification time.
- A shim manager (pyenv, volta, asdf, rustup, corepack) that switches versions behind one unchanged shim: `check` says "unchanged" although the version differs. (A manager such as nvm that changes the resolved file is seen.)
- WSL state, the GPU, the macOS developer-tools state, and anything that is not a probed tool. A plugin such as `docker compose` is covered only through docker's own part.
- CPU flags, free memory, unified memory status, GPU kind and driver, GPU backends, ComfyUI and addendum metadata are outside the fingerprint. CPU, GPU and OS display text is outside it too.
The answer to all of these is a new collection, run with `--refresh` by the coordinating agent (or by an agent working alone). A specialist reports and asks, once; after the update it relies on the sheet and does not check again. Where it cannot message the coordinating agent during its run, it puts the request in its hand-over report and continues with the fact marked unknown.

## Exit codes
`collect` exits 0 when it writes, reuses or prints a sheet, 1 on a write failure and 2 for usage or a refused `--out` or `--addendum`. `check` exits 0 for unchanged, 3 for changed, 1 for no usable sheet or another format and 2 for usage or a refused `--out`.
