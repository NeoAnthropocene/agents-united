# The sourcing ladder

A photograph reaches a design by one of four rungs: supplied or owned, licensed stock, generated (hosted or local), placeholder. Take them in order and stop at the first that works.

1. **Supplied or owned**: the client's own product and brand photography, with its rights recorded. Best: a real product and a known licence.
2. **Licensed stock the user chooses** (load `commercial-stock-sourcer` to fetch, visually inspect and record Pexels, Pixabay or Openverse CC0/PDM candidates), with the licence recorded. Never "found by image search, sort the licence out later".
3. **Generated** (hosted or local): two routes sit on rung 3, sharing the same go-ahead, cap of two regenerations per asset, text-as-overlay rule, provenance file and label rule.
   - **Hosted**: only when `ToolSearch` lists `mcp__image-gen__generate_image`, or the user picked [another connected image service](#another-connected-image-service), **and** the user or the lead has said go. It spends money and sends the prompt (and any input photo) to the provider.
   - **Local**: only when `creative-tech-triage` is installed in this install **and** the user picked option A for need `image`, accepted the model licence and gave the go-ahead. It costs no money, keeps the prompt on this computer and carries the download size and setup time printed by the triage (every speed and setup figure is unverified until a maintainer pilot on that machine class). The creative designer runs the triage, download and runtime with her guarded shell, and the lead asks the user ([local-rung.md](local-rung.md)).
4. **Placeholder**: a labelled `PHOTO` frame in the design (its id and ratio) and an image brief ([../assets/image-brief-template.md](../assets/image-brief-template.md)) for whoever supplies the picture.

Say in the report which rung each image is on and why you stopped there: "rung 4, no photography supplied and the tool is not listed".

## Motion and film scenes: acquire the file, do not stop at links

When a scene needs raster content, inspiration links are not a deliverable. On rung 2, find licensed candidates with `commercial-stock-sourcer`, then ask the lead (who has a shell) to download the approved files into `media/sources/images/` and return each path with its SHA-256, keeping the URL and licence note beside the file. Motion embeds the file with a crop, grade and mask. If the `image-gen` server or another image service is connected and the user approved it, generation (rung 3) replaces the download. When neither works, deliver the rung 4 placeholder and image brief and name the gap under Open items.

## Another connected image service

A connector, MCP server or plugin that makes pictures is a hosted route too, when the user picked it (found as `creative-tech-triage` `references/asking.md` says, or named by the user or the lead).

- **Who calls.** A role that holds the tool calls it. Otherwise write each call as a `use-server` request under `Requests for the lead`, with the server, the tool and the exact input; the lead runs it and returns the saved file.
- **Its own go-ahead, before the first call**: the number of images, the service, the size, the price read from the service's own tools or pages (none found: say "price not published", make one image first and have the user read its charge), what is sent and where. Read its licence for commercial use before the yes.
- **The same rules.** Load `image-generation`. What it says about input pictures (which file may go, however the service takes it), rights, no real person, at most two regenerations per asset and no client secret holds for any service; its provider, parameter and price tables are for `image-gen` only.
- **Record** the real server and tool ([fields](provenance-and-disclosure.md#another-connected-service)).

## What may be generated

| Subject | Generate it? | Why |
|---|---|---|
| A scene, a setting, a mood (a sofa in morning light, a park path) | Yes | A scene that illustrates a feeling misleads nobody |
| A texture or a background to carry copy | Yes | It makes no claim |
| An object in a setting that is not the client's product | Yes, kept generic | No readable brand, label or sign |
| The client's product | No | The real product is photographed. A generated one promises a look the product lacks; use a placeholder |
| A person in the scene | Only unnamed and not identifiable; a back, hands or a crop at the shoulders is safest | An invented face beside a name or a quote reads as a real person |
| A customer, reviewer, endorser, expert or staff member | Never | It invents someone who never said or did it. Use a real, consenting person's photo, or no picture |
| A real person, a public figure or a lookalike | Never | Likeness and consent |
| A logo, a mark, a third party's brand or trademark | No | Draw the client's own mark in SVG (`brand-identity`); never imitate another's |
| A chart, a diagram, a screenshot or an interface | No | They must be exact: write them in SVG or HTML |
| A result, a before and after, or a medical, financial or safety outcome | No | It is a claim, and the floor forbids deceptive creatives |

Never a generated or stock face as a customer, reviewer or endorser. Never an SVG drawn to look like a photograph: it fails on both counts, as a drawing and as a deception.

## Choosing between rungs 3 and 4

- **Hosted**: the brief wants a feeling, a place or a texture, `ToolSearch` lists `mcp__image-gen__generate_image` or the user picked another connected image service, and the user chose hosted and gave the go-ahead.
- **Local**: the brief wants a feeling, a place or a texture, `creative-tech-triage` is installed in this install, and the user picked option A for `image`, accepted the licence and gave the go-ahead (with the triage's download size and setup time, unverified until a pilot). Never offer a local rung when `creative-tech-triage` is not installed.
- **Neither (use a placeholder)**: the brief asks for something never generated — the client's real product, a real person, a real place (the shop front) or a result (belongs on rung 1, 2 or 4) — or no hosted route (`mcp__image-gen__generate_image` or another connected image service) and no `creative-tech-triage` is available, or the user declines both. Deliver a placeholder frame with a good image brief (it is a complete deliverable) and name what is absent under Open items. Do not try other routes to a picture.
