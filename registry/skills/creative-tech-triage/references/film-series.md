# Many versions of one film: fframes

**Many versions of one film** (about ten or more, such as one per product, language or name, drawn in shapes and words): fframes is a second choice beside HyperFrames. The lead asks the question in `references/film-series.md` of `creative-tech-triage` word for word. HyperFrames stays first for everything else. If the user asks for fframes by name, it is their choice, with the same limits told. Install nothing before the yes.

fframes is a free program (MIT licence) that draws a film from Rust code. It is not on the A to D card, because that card appears for every film ([ADR 0116](../../../../docs/adr/0116-fframes-as-an-external-film-library.md)).

## Before the question

Count the films before you plan: messages x languages x formats, because each one is its own file. Real names and customer data stay on this computer; try the film with made-up names first.

1. **The case fits:** about ten or more versions, silent or with the sound added afterwards, made of drawn shapes, words and numbers. One build makes 16:9, 9:16 and 1:1, and the versions can come from a table (CSV). For fewer versions the set-up costs more time than it saves.
2. **The computer fits:** 64-bit Windows, a graphics card with a Vulkan driver, and the Microsoft C++ build tools with the Windows SDK. Run `plan --project <folder>` of the helper named under "After the yes": it changes nothing and says what is missing. It does not check the graphics card, so say that too. Without the build tools the user would have to install several GB more: say so, and stay with HyperFrames unless the user wants that.

## The question

The specialist returns it as an `ask-user` request and the lead asks it word for word, with the number of versions filled in. Mark neither answer as recommended.

> This film needs <number> versions. Shall I set up fframes for them? It is a free film program (MIT licence) that renders a series faster. In our test, ten versions of a silent 15-second film took about 16 seconds. HyperFrames took 149 seconds, so fframes was about nine times faster. In a blind comparison, one person saw no difference between the two films. It installs Rust, an FFmpeg build, libclang, the Skia drawing library and its Rust packages, in this project folder only: about 300 MB to download and 3 GB on disk, a few minutes. Deleting the folder removes it again.

- **Yes, set up fframes**: the series renders faster, and each correction reaches all versions faster. The film is written in Rust, so no other tool here can open it.
- **No, use HyperFrames**: nothing of this is installed. The film is HTML, and rendering the series takes longer.

No answer is a No. A Yes covers this set-up in this project and nothing else.

## Limits to tell

- The times in the question were measured on one Windows PC with an RTX card, for a silent 15-second film of drawn shapes and words. A 60-second report clip with counting numbers, bars and a line also worked: four versions took 11 seconds, and 112 in HyperFrames. It took about 6 GB of memory. macOS and Linux are not covered by our steps.
- Not tested: films over 60 seconds, films cut to sound, 3D, footage, captions, and work inside an existing Rust project. Propose fframes for none of them.
- A shader background alone is no reason for fframes: HyperFrames shows the same shaders. In a series it goes in as a loop or a picture, because most of our shader studies do not run in fframes.
- If the user asks for fframes by name for such a film, do it and say first that nobody here has tested it.

## After the yes

Record the renderer in `media/project.json`: `--renderer fframes` with the project helper of `workflow-agency-motion-production`. Without that Skill, name the choice in your report and the lead records it. Then follow `references/fframes.md` of the `external-skill-catalog` Skill (entry `fframes/fframes-video`): it has the helper, the steps and the checks. Never use the installers of the maker's own Skill.
