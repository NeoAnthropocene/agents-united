# Features: rich parts

<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->

Checked on 2026-12-18 by Plan 055 lead (Claude Opus 5.5).

## AI chat (`ai-chat`)

People say: chatbot, assistant, streaming answers, copilot.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use a form and show the answer in an element with aria-live="polite". | One question and one answer, without a conversation. |
| 2 | Keep what the project has | It already has one of: @assistant-ui/react, @shadcn/react, @chatscope/chat-ui-kit-react |
| 3, default | shadcn AI Elements | Chat screen in a shadcn project |
| 4 | assistant-ui | Chat is the product: threads, retry, tools |
| 5 | affectUI free parts | One finished detail in an existing chat |

### shadcn AI Elements

- **Use when:** A chat screen in a shadcn project: messages, streaming text, attachments, code.
- **Not when:** The project has no shadcn and no Tailwind.
- **Nearest rival:** assistant-ui. These are parts you place yourself; assistant-ui also runs the conversation for you.
- **Examples:** Support assistant in a shadcn app; Side panel that explains a report.
- **Needs:** React >=19. Tailwind: Version 4. Other: Streamdown shows streamed Markdown safely. Server: Renders on the server. Conflicts: The npm package ai-elements is the old version: do not mix.
- **Delivery:** npm package and copied code (`@shadcn/react`, `streamdown`, `shiki`; versions at the end of this page). shadcn parts: message, message-scroller, bubble, attachment, code-block, input-group.
- **Licence:** MIT, and Apache-2.0 for Streamdown. Free to use and change in client work; keep the licence texts.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 23 KB for the parts, 166 KB with Streamdown.
- **Accessibility:** The message list is a live log; no axe finding. Keyboard test passed: the message list can be reached.
- **Reduced motion:** Nothing moved in our test.
- **Maintenance:** Active, new in 2026; our version is from 2026-08-31. Built and opened in a browser on 2026-12-18 with 0.3.1.
- **Not checked:** a screen reader, other browsers than Chromium, a real model connection, the parts outside the six, the look and size with streamdown 2.8.3: built with 2.8.1, and 2.8.2 puts one more wrapper around code blocks.
- **Source:** https://ui.shadcn.com/docs/ai-elements

### assistant-ui

- **Use when:** Chat is the product: branches, edit and retry, tool calls, several threads.
- **Not when:** One small chat panel, or a project on Base UI.
- **Nearest rival:** shadcn AI Elements. assistant-ui also holds the conversation state, at 192 KB and with Radix inside.
- **Examples:** Chat product with threads and retry; Copilot that runs tools and shows each step.
- **Needs:** React >=18. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: Carries Radix: a second component base in a Base UI project.
- **Delivery:** npm package (`@assistant-ui/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free. Its cloud storage is a paid service: never connect it unasked.
- **Size added (gzip):** 192 KB.
- **Accessibility:** No axe finding on our test page. Keyboard test passed: write and send a message.
- **Reduced motion:** Nothing moved in our test.
- **Maintenance:** Active; our version is from 2026-11-22. Built and opened in a browser on 2026-12-18 with 0.15.38.
- **Not checked:** a screen reader, other browsers than Chromium, a real model connection, its cloud service.
- **Source:** https://www.assistant-ui.com

### affectUI free parts

- **Use when:** One polished chat detail, such as a thinking indicator or a tool-call card.
- **Not when:** A whole chat screen.
- **Nearest rival:** shadcn AI Elements. affectUI gives single finished details without any package; the others give the whole screen.
- **Examples:** Thinking indicator in an existing chat; Card that shows a running tool.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: One file per part, no package. Server: Renders on the server. Conflicts: None found.
- **Delivery:** copied code.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free parts only; Pro parts are paid and not covered.
- **Size added (gzip):** 1 to 2 KB per part.
- **Accessibility:** No axe finding on two parts.
- **Reduced motion:** All 12 parts we read handle reduced motion.
- **Maintenance:** Young project, one author; our version is from 2026-12-04. Built and opened in a browser on 2026-12-18 with commit a4197ac1.
- **Not checked:** parts outside the 12 we read, keyboard use by hand, a screen reader, other browsers than Chromium.
- **Source:** https://github.com/flohoeller/affectui
- **Copy from:** https://github.com/flohoeller/affectui at commit `a4197ac15d5d2a8e01b1f13c11428efd91e8b6b3`, licence file LICENSE.
- **Parts we read:** blocks/logo-marquee-clean, blocks/testimonial-wall-clean, motion/text-reveal, motion/number-ticker, motion/grid-background, motion/shimmer-loader, components/button-clean, components/card-clean, components/thinking-loader-clean, components/tool-call-card-clean, illustrations/integration-beam, illustrations/glow-cloud. Read any other part before you offer it.
- **Files:** blocks/logo-marquee-clean.tsx and so on; every path and hash is in libraries.json.

## Rich text (`rich-text`)

People say: text editor, WYSIWYG, mentions, comments with formatting.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use a textarea; show Markdown as formatted text after saving. | Plain text, or people who write Markdown. |
| 2 | Keep what the project has | It already has one of: @tiptap/react, lexical, @lexical/react, platejs, slate, @blocknote/react, quill, react-quill |
| 3, default | Tiptap | Formatting and mentions in your look |
| 4 | Lexical | Special behaviour, no paid tier |

### Tiptap

- **Use when:** Bold, lists, links, mentions: an editor in your own look.
- **Not when:** Plain text, or Markdown that people type themselves.
- **Nearest rival:** Lexical. Tiptap has more ready extensions; Lexical has no paid tier and is smaller.
- **Examples:** Comments with bold, links and @mentions; Article editor in an admin tool.
- **Needs:** React >=17. Tailwind: Not needed. Other: Mentions need the further package @tiptap/extension-mention: we have not inspected it, so check and pin it first. Server: Set immediatelyRender: false. Conflicts: None found.
- **Delivery:** npm package (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free core. Comments, history, AI and Word export are paid: never connect them unasked.
- **Size added (gzip):** 125 KB.
- **Accessibility:** Put the label on the editor itself through editorProps.attributes; a label on EditorContent does not reach the text field. Keyboard test passed: write and make text bold.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-11-27. Built and opened in a browser on 2026-12-18 with 3.35.1.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://tiptap.dev

### Lexical

- **Use when:** An editor with special behaviour, no paid tier, and developers who can build the toolbar.
- **Not when:** You want a finished editor quickly.
- **Nearest rival:** Tiptap. Lexical is 83 KB and fully free; you build more yourself.
- **Examples:** Message box with custom blocks; Editor that must never depend on a paid service.
- **Needs:** React >=18. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`lexical`, `@lexical/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 83 KB.
- **Accessibility:** Built with accessibility in mind; give the text field a label and the placeholder enough contrast. Keyboard test passed: write text.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active, still version 0.x: expect changes; our version is from 2026-12-02. Built and opened in a browser on 2026-12-18 with 0.54.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://lexical.dev

## Drag and drop (`drag-drop`)

People say: kanban, reorder, sortable list, move cards.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Add Move up and Move down buttons. | A short list where Up and Down buttons do the job. |
| 2 | Keep what the project has | It already has one of: @dnd-kit/react, @dnd-kit/core, @atlaskit/pragmatic-drag-and-drop, @hello-pangea/dnd, react-dnd |
| 3, default | @dnd-kit/react | Boards and lists, also by keyboard |
| 4 | Pragmatic drag and drop | Very large boards, trees, small size |

### @dnd-kit/react

- **Use when:** Cards or rows people drag, also with the keyboard.
- **Not when:** Up and Down buttons do the job, or files are dropped (see file-upload).
- **Nearest rival:** Pragmatic drag and drop. @dnd-kit/react has keyboard dragging built in; Pragmatic needs your own buttons for it.
- **Examples:** Kanban board with cards between columns; Sorting photos in a gallery.
- **Needs:** React >=18. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: The old packages @dnd-kit/core and @dnd-kit/sortable: do not mix.
- **Delivery:** npm package (`@dnd-kit/react`, `@dnd-kit/helpers`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 38 KB.
- **Accessibility:** Space, arrow keys and Escape by design. Put the sortable ref on an element inside the list item: on the li itself it breaks the list for screen readers. Keyboard test passed: move a card inside a list and to another column, cancel with Escape.
- **Reduced motion:** Cards slide into place; not measured under reduced motion.
- **Maintenance:** Active, still version 0.x: expect changes; our version is from 2026-10-31. Built and opened in a browser on 2026-12-18 with 0.5.3.
- **Not checked:** a screen reader, reduced motion while dragging, React below 19, other browsers than Chromium.
- **Source:** https://dndkit.com

### Pragmatic drag and drop

- **Use when:** Large boards, trees, or dragging between windows, where size counts.
- **Not when:** You need dragging with the keyboard without extra work.
- **Nearest rival:** @dnd-kit/react. Pragmatic is 7 KB and uses the browser's own dragging; keyboard use is yours to build.
- **Examples:** Board with thousands of cards; File tree with folders.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: No React part: connect it in an effect. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`@atlaskit/pragmatic-drag-and-drop`; versions at the end of this page).
- **Licence:** Apache-2.0. Free to use and change in client work; keep the licence and notices.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 7 KB.
- **Accessibility:** Add a menu or Move buttons and announce the result; its own guide asks for it. Keyboard test passed: our own Move buttons.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-09-24. Built and opened in a browser on 2026-12-18 with 4.0.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://atlassian.design/components/pragmatic-drag-and-drop

## File upload (`file-upload`)

People say: dropzone, attach files, image upload, resumable upload.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use the browser's file field with a label, accept and multiple. | One file, or a few small ones without previews. |
| 2 | Keep what the project has | It already has one of: react-dropzone, @uppy/core, react-filepond, uploadthing |
| 3, default | react-dropzone | Drop several files, check and preview |
| 4 | Uppy | Large files, resume, progress |

### react-dropzone

- **Use when:** Drop several files, check type and size, show previews; your own upload code sends them.
- **Not when:** One file: the browser field is enough. Large files that must resume: Uppy.
- **Nearest rival:** Uppy. react-dropzone only picks files, in 6 KB; Uppy also uploads, resumes and shows progress.
- **Examples:** Profile gallery: several images, 5 MB limit; Attach documents to a ticket.
- **Needs:** React >=18. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`react-dropzone`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 6 KB.
- **Accessibility:** Opens with Enter and Space by design; give the area a label; no axe finding. Keyboard test passed: open the file window.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-11-19. Built and opened in a browser on 2026-12-18 with 20.2.1.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://react-dropzone.js.org

### Uppy

- **Use when:** Large files, uploads that resume, progress per file, or cloud sources.
- **Not when:** A few small images.
- **Nearest rival:** react-dropzone. Uppy does the upload itself.
- **Examples:** Video uploads of several GB; Field app with a poor connection.
- **Needs:** React >=18. Tailwind: Not needed. Other: The sender is a further package (for example @uppy/tus): we have not inspected it, so check and pin it first. Server: Appears after the page loads. Conflicts: None found.
- **Delivery:** npm package (`@uppy/core`, `@uppy/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free. Transloadit is a paid service: never connect it unasked.
- **Size added (gzip):** 23 KB without the dashboard.
- **Accessibility:** No axe finding on our test page. Keyboard test passed: open the file window.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-11-18. Built and opened in a browser on 2026-12-18 with 6.3.2.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://uppy.io

## Carousel (`carousel`)

People say: slider, gallery, swipe, slideshow.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use CSS scroll snap (scroll-snap-type). | A row people swipe, without thumbnails, looping or buttons. |
| 2 | Keep what the project has | It already has one of: embla-carousel-react, swiper, react-slick, keen-slider, @splidejs/react-splide |
| 3, default | Embla | Thumbnails, looping, buttons |
| 4 | Swiper | Zoom, 3D effects, virtual slides |

### Embla

- **Use when:** Slides with thumbnails, looping or buttons, in your own look.
- **Not when:** A row people only swipe: CSS scroll snap does that.
- **Nearest rival:** Swiper. Embla is 7 KB and has no look of its own; Swiper has zoom and 3D effects built in.
- **Examples:** Product gallery with thumbnails that loops; Customer stories with previous and next.
- **Needs:** React >=16. Tailwind: Not needed. Other: Through shadcn: the part `carousel`. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package and copied code (`embla-carousel-react`; versions at the end of this page). shadcn parts: carousel.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 7 KB, 23 KB with the shadcn part.
- **Accessibility:** Buttons need labels and slides need names; no axe finding. Keyboard test passed: next button.
- **Reduced motion:** Ignores reduced motion: set duration to 0 for it in the options.
- **Maintenance:** Quiet: no stable release since April 2025; our version is from 2025-04-04. Built and opened in a browser on 2026-12-18 with 8.6.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://www.embla-carousel.com

### Swiper

- **Use when:** Zoom, 3D effects, virtual slides or many touch details.
- **Not when:** A simple carousel: Embla is a quarter of the size.
- **Nearest rival:** Embla. Swiper has the effects ready; Embla leaves them to you.
- **Examples:** Photo viewer with pinch zoom; Lookbook with a 3D effect.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: Brings its own CSS. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`swiper`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 27 KB and 1.5 KB CSS.
- **Accessibility:** Switch on its A11y and Keyboard modules. Keyboard test passed: next button.
- **Reduced motion:** Ignores reduced motion: set speed to 0 and stop autoplay yourself.
- **Maintenance:** Active; our version is from 2026-11-27. Built and opened in a browser on 2026-12-18 with 14.5.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://swiperjs.com/react

## Versions we inspected

Install these and no other version. If the project has a package already, its version stays.

| Package | Released | Licence | Signed build | Security check |
| --- | --- | --- | --- | --- |
| `shadcn@4.24.0` | 2026-12-03 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. Its own dependencies are ranges; a normal install on that day resolved to fixed versions. |
| `@shadcn/react@0.3.1` | 2026-08-31 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `streamdown@2.8.3` | 2026-12-14 | Apache-2.0 | Yes | No install script. No advisory for this version in OSV or the repository on 2026-12-29. |
| `shiki@4.6.0` | 2026-11-02 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@assistant-ui/react@0.15.38` | 2026-11-22 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tiptap/react@3.35.1` | 2026-11-27 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tiptap/starter-kit@3.35.1` | 2026-11-27 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tiptap/pm@3.35.1` | 2026-11-27 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. It bundles ProseMirror, whose own advisories were read from npm and OSV only. |
| `lexical@0.54.0` | 2026-12-02 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@lexical/react@0.54.0` | 2026-12-02 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@dnd-kit/react@0.5.3` | 2026-10-31 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@dnd-kit/helpers@0.5.3` | 2026-10-31 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@atlaskit/pragmatic-drag-and-drop@4.0.0` | 2026-09-24 | Apache-2.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `react-dropzone@20.2.1` | 2026-11-19 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@uppy/core@6.3.2` | 2026-11-18 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@uppy/react@6.1.1` | 2026-11-03 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `embla-carousel-react@8.6.0` | 2025-04-04 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `swiper@14.5.0` | 2026-11-27 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
