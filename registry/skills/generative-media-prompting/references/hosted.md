# Hosted image and video services (pointer)

`generative-media-prompting` holds **no** hosted recipes. Use the Skills below when generating with hosted APIs:

- **Hosted image recipes, provider choice, parameters, provenance and go-ahead rules:** `image-generation` (16 recipes for Gemini, OpenAI and Seedream, plus the nine rules).
- **Sourcing ladder and placement-to-ratio table:** `image-creation` (feed 4:5, story 9:16, banner 16:9, link card 1.91:1, square 1:1).
- **Video governance, rights, shot sheets and QA:** `video-generation` (explicit opt-in, cost ceilings, local clip inspection).

## Which principles carry over to hosted models

The cross-model rules in `references/principles.md` apply to hosted models as well:

- Write full, concrete visual sentences rather than quality buzzwords (`"masterpiece"`, `"4k"`).
- Put the most important parts first: subject, action, setting, light, camera and composition.
- State the wanted scene in positive words rather than `"no X"`.
- Never rely on generated text, logos or claims for brand or client work; add real text as an overlay.
- For edits, state one unambiguous target, what changes, and what must stay unchanged, with each input image assigned a clear role.
- For video, name the camera and one main move (or `"the camera remains static"`), and for image-to-video describe only motion and camera rather than re-describing the frame.
- Iterate one change at a time, respecting the go-ahead and regeneration limits in `image-generation`, `image-creation` and `video-generation`.
