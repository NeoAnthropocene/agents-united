# fframes card (option C, many versions of one film)

Read this before the `fframes/fframes-video` entry. The rule, the question to the user and the limits are in [film-series.md](../../creative-tech-triage/references/film-series.md) of `creative-tech-triage`. Go on only after a Yes to that question, or when the user asked for fframes by name.

fframes 1.5.0 (MIT, `dmtrKovalenko/fframes` at commit `7182563714adf1390bb7a23a34c714c3c6509b94`) draws each frame as SVG from Rust code. The decision and the figures are in [ADR 0116](../../../../docs/adr/0116-fframes-as-an-external-film-library.md).

**Not tested by us:** films over 60 seconds, films cut to sound, 3D, footage, captions, an existing Rust project, macOS and Linux.

## Set it up

Our helper does it all. It needs Node 24 and works on 64-bit Windows. Everything goes into `.agents-universe/fframes/` of the project (tools installed there before the rename, in `.agents-united/fframes/`, are used where they are): nothing on PATH, nothing in the registry. It downloads the seven files of `assets/fframes/downloads.json` and Rust's own version list, compares each SHA-256 before a file is used, and stops at the first difference.

The programs it starts get a short list of environment variables, so keys and tokens that are set there do not reach the build scripts of the Rust packages. That is no sandbox: those scripts still run as the user and can read the user's files. A password inside a proxy address is passed on.

```sh
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" plan --project .
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" setup --project . --yes
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" new --project . --film media/fframes/film --font fonts/Brand.ttf
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" build --project . --film media/fframes/film
```

1. `plan` changes nothing. It shows the sizes, the free space and whether Microsoft's C++ build tools are there. If they are missing, stop and tell the user.
2. `setup` needs `--yes`, and that stands for the user's yes. Never add it before. With `--downloads <folder>` it takes files that are already there, after the same check. `--font` and `--downloads` count from the folder you are in, the other paths from the project.
3. `new` copies a small starter film and the project's own font file.
4. `build` fetches the Rust packages by our lock file and compiles. The first build took under a minute on our PC, later ones a few seconds. Build again after each change in the film. Never delete or update the lock file: it holds four security fixes that the maker's own lock file lacks.

## Write the film

Fetch the maker's Skill for the way to write scenes, text and motion: entry `fframes/fframes-video` in `entries/video.json`, commit in `sources.json`, steps in [fetching.md](fetching.md). For motion values that change with the version, see "Numbers from data". When an API is unclear, read the source under `.agents-universe/fframes/cargo/registry/src/`. Do not follow sections 1 and 2 of its `SKILL.md` (Install, Create a project): they run a script from a moving branch and install for the whole computer. Its `preview` command opens a window that our starter leaves out; look at still frames.

- Keep everything that differs between versions (words, numbers, colours, file names) in one JSON file for each version. The code stays the same for all. The starter refuses a file with a missing or unknown key: keep that when you add keys, or a version shows a placeholder.
- The starter makes long words smaller, down to 24 px, but never breaks a line: a whole sentence can still leave a 9:16 picture. Plan for the longest language.
- **Picture formats:** the key `format` is `"16:9"` (1920x1080), `"9:16"` (1080x1920) or `"1:1"` (1080x1080), and one build makes all three. Take positions and sizes from `W` and `H`, as the starter does, and look at a still in each format.
- Take each pose from the frame alone, so that every render is the same.
- Put every font into `media/` of the film. Use only media the user trusts: FFmpeg reads it while the film is built.
- Leave `color_matrix: YuvMatrix::Bt709` in `src/main.rs`. Without it the film is converted and marked with the older BT.601, and a player that ignores the mark shows slightly wrong colours. Never change only the mark afterwards.

## The versions from a table

With about ten or more versions, let the user keep one table and make the version files from it:

```sh
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" rows --project . --table versions/list.csv --out versions/list
```

The first row holds the keys. The column `name` gives the file name, such as `de-tall`; every other column is a key of the film, as text. From Excel save it as "CSV UTF-8". The helper checks all rows first and names the row and column of an error, so it writes all files or none. `render` then takes them all: `--vars versions/list/*.json` (in PowerShell: `--vars (Get-ChildItem versions/list/*.json).FullName`). Tried with 24 rows, eight languages in three formats.

A list with real names or customer data stays on this computer: keep it and its version files out of the repository, and try the film with made-up names.

## Numbers from data

We tried one report clip of 60 seconds: counting numbers, six bars and a line over twelve months, four regions. All numbers at rest were right.

- `frame.animate_runtime(AnimateRuntimeInput { on_second, from, to, animation_runtime })` with `AnimationRuntime::new(seconds, &Easing::EaseOut)`; import `fframes::AnimateRuntimeInput` and `fframes::animation::AnimationRuntime`. The example in the crate's own comment does not compile.
- Count in `f64`: an `f32` cannot hold 2047913.55. Give decimals, decimal mark and thousands mark in the version file, never by the language of the computer.
- Digits have different widths in many fonts, so a counting number trembles. Set it from the right with one width for each digit, and look at a number such as 1 111.
- Refuse text in place of a number and a wrong number of bars or months.
- Longer films need more memory: about 1.3 GB of memory for 6 seconds and 5 to 6 GB for 60 seconds at 1920x1080 (20 processor threads).

## A shader background

A shader alone is no reason for fframes: HyperFrames draws a study live in a WebGL2 canvas (tried with two). In a series that already uses fframes, **place the background as a loop or a picture**. That worked for the study we tried, and any study that our WebGL2 renderer draws can go this way.

1. Draw the study with `render-coded-art.mjs` of `coded-art-production`: one PNG, or the frames of a loop (`--times` with all moments; it names each file by its time, so number the files in order before you encode them). We drew our loop with the same `shader-host.js` through a small script, not with this command. Check that the last frame leads back to the first: most studies do not repeat by themselves.
2. A PNG goes into `media/` and is read with `ctx.get_image("back.png").cloned()`.
3. A loop goes into `clips/`, not into `media/`: the build stops at a video file there. Make an H.264 file marked BT.709 at the frame rate of the film. In `main.rs` read the folder with `MediaDirectory::read_folder(...)` and `process_media_source()`, and join it to the film's media with `CombinedMediaProvider::from([&media as &dyn MediaProvider, &clips])`. In the scene: `frame.get_synced_video_frame(ctx, "loop.mp4", &SyncVideoFrameInput { looping: true, ..Default::default() })`, then `into_image()`.
4. Both give an `<image href={image.href()} .../>`. The background is then the same in all versions. For other colours in each version draw it once for each.

**As a shader** (`Shader::shadertoy(include_str!("shaders/back.glsl"))`) a study rarely works. Skia knows only an older, smaller GLSL. We tried 15 pinned files: none ran unchanged. After mechanical changes (no `#version`, `precision` and `out` lines, `mainImage` for `main`, `iTime` and `iResolution`, one uniform on each line, no boolean uniforms, no function named like a built-in) 2 of 10 studies ran: `metals/01` and `vfx_animated/04`. Of the examples bundled with Shader Skills it was 0 of 5. The usual reasons are `uint` and bit operations in the noise function, `dFdx` and `fwidth`, and loops whose step is not constant. Do not rewrite a study for this.

A shader that does not compile gives a black background, and the render still reports success. So check it in `main.rs` before the render, stop on an error, and look at a still:

```rust
if let Err(error) = fframes_skia_renderer::render::compile_shader(video.shader()) {
    eprintln!("The shader does not compile, nothing was rendered:\n{error}");
    return ExitCode::FAILURE;
}
```

`video.shader()` stands for a function of your film that returns its `Shader`. Keep the licence and the notices of the study beside the film.

## Render and check

```sh
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" run --project . --film media/fframes/film -- frame 50% --vars versions/de.json
node "${CLAUDE_SKILL_DIR}/scripts/fframes.mjs" render --project . --film media/fframes/film --vars versions/de.json versions/tr.json --out media/final
```

- Stills of `run` land in the film folder. `inspect` in place of `frame 50%` reports missing fonts and text that leaves the picture.
- `render` writes one MP4 for each JSON file and checks size, frame count and colour marks.
- fframes leaves its parts in the temporary folder. The helper gives each render its own folder inside `.agents-universe/fframes/tmp` and removes only that one. Never clean the user's Temp folder with a wildcard.
- Render the longest and the shortest text first and look at stills of both. Then render the rest, and look at one still of each version: right language, every special letter of the font, nothing cut off.
- The film is silent. Make the sound with the project's usual mix step, as long as the film, and put it under each version without a new encode of the picture. A voice or words in the sound need one file for each language.

```sh
.agents-universe/fframes/ffmpeg/bin/ffmpeg -i media/final/de.mp4 -i media/audio/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart media/final/de-sound.mp4
```

  Checked by measurement on 24 films: the picture stays the same, and a click at 2 seconds stays at 2 seconds.

To remove it all, delete `.agents-universe/fframes/`. The film source and the MP4 files stay.
