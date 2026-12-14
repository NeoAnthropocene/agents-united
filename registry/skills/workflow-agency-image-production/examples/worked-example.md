# Worked example: a teapot hero, an edit, a variant, a cut-out and an upscale

This is a written example. Nothing in it was run, and no file or figure here is a result.

The brief: one hero still of a ceramic teapot on a wooden table for a 4:5 web placement, then the same scene in a green colourway, a variant that keeps the layout, a cut-out of the teapot and a 2K file for delivery. The user says: personal project. ComfyUI is found.

1. **Phase 0.** Jamileh writes placement, ratio, mood and a clear copy zone in the upper third. Kaan's words stay an overlay. Chris asks: personal or company? Personal, so stage 3 stays in.
2. **Phase 1.** Chris runs the triage for `image`, then `image-edit`, then `image-control`, and asks each question word for word. The user picks, and accepts the licences the triage shows, including CC BY-NC-SA for the stage 3 depth model. Chris fills one go-ahead card: one hero, one edit, one variant, a cut-out and an upscale, the models, the sizes, the downloads, "the prompt stays on this computer". The user says go.
3. **Stage 1.** The lead fetches the files, registers `media/models/image` with ComfyUI, runs the hero template with the seed Jamileh chose and copies the output to `media/assets/teapot-hero-a1.png`. Jamileh opens it, finds a stray letter on the lid, and writes the provenance file. One regeneration, one changed instruction, a new seed: `teapot-hero-a2.png`. She keeps it.
4. **Stage 2.** Instruction: "Replace the white glaze of the teapot with a deep green glaze; keep the table, the light and the framing unchanged." The output is `teapot-edit-a1.png`. She compares the two files; the table grain drifted a little; she says so in the notes and keeps it.
5. **Stage 3.** The edit is the reference photo, with region prompts. Output `teapot-variant-a1.png`; its notes say "personal use only (MoGe 3, CC BY-NC-SA 4.0)".
6. **Stages 4 and 5.** The cut-out comes from the edit file, not from the variant, because the delivery may be company work later. The upscale runs last and writes `teapot-2k-a1.png`.
7. **Phase 3 and 4.** Chris runs the file check on `media/assets`. The report lists five files, their stages, attempts (hero 2, others 1), the licence lines, and "verified on" for each stage. The whole chain is unverified. The files go on with their provenance files.
