# Flair

<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->

Checked on 2026-12-18 by Plan 055 lead (Claude Opus 5.5).

## Animated numbers (`animated-numbers`)

People say: counter, live number, number that rolls.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Show the number as text. | The number does not change while people look at it. |
| 2 | Keep what the project has | It already has one of: @number-flow/react, react-countup |
| 3, default | NumberFlow | A value that changes on screen |

If no choice fits the project: Show the new number without an animation.

### NumberFlow

- **Use when:** A number changes while people look at it.
- **Not when:** The number never changes on screen.
- **Nearest rival:** A count-up effect. NumberFlow moves from the old value to the new one; a count-up only plays once.
- **Examples:** "Active users" on a live dashboard; Price that changes with the plan switch.
- **Needs:** React >=18. Tailwind: Not needed. Other: Type errors inside the package show only with skipLibCheck: false. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`@number-flow/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 6 KB.
- **Accessibility:** The real number stays readable; no axe finding.
- **Reduced motion:** Stops under reduced motion.
- **Maintenance:** Active; our version is from 2026-07-18. Built and opened in a browser on 2026-12-18 with 0.6.2.
- **Not checked:** keyboard use by hand, a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://number-flow.barvian.me

## Component motion (`component-motion`)

People say: smooth accordion, hover effect, page transition, animate.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use CSS transitions inside a prefers-reduced-motion check. | Hover, fade, or open and close. |
| 2 | Keep what the project has | It already has one of: motion, framer-motion, gsap, @react-spring/web |
| 3, default | CSS | Hover, fade, open and close |
| 4 | Motion | Parts that change place or leave the page |
| 5 | Animate UI | Ready animated parts in a project with Motion |

### Motion

- **Use when:** Parts move between places, leave the page with an animation, or follow a drag.
- **Not when:** Hover, fade or open and close: CSS does that.
- **Nearest rival:** CSS. CSS cannot animate a part that is being removed or one that changes place in a list; everything else it can.
- **Examples:** Cards that rearrange when a filter changes; Panel that animates out before it is removed.
- **Needs:** React >=18. Tailwind: Not needed. Other: Type errors inside the package show only with skipLibCheck: false. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`motion`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free. Motion+ is paid: never offered as the default.
- **Size added (gzip):** 45 KB.
- **Accessibility:** No axe finding.
- **Reduced motion:** Wrap the app in MotionConfig reducedMotion="user": movement stops, fading stays.
- **Maintenance:** Active; our version is from 2026-11-13. Built and opened in a browser on 2026-12-18 with 14.14.0.
- **Not checked:** keyboard use by hand, a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://motion.dev

### Animate UI

- **Use when:** Ready animated buttons and backgrounds in a project that already uses Motion.
- **Not when:** The work is a template or component kit for sale.
- **Nearest rival:** Motion. Animate UI gives finished parts; Motion gives the tools.
- **Examples:** Animated buttons in a product that uses Motion; Quiet moving background on a login page.
- **Needs:** React >=19. Tailwind: Not needed. Other: Never run its "animate all" command: it rewrites existing files. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package and copied code (`@animate-ui/react`, `motion`; versions at the end of this page).
- **Licence:** MIT with Commons Clause. Allowed inside a client's site or app. Not allowed: to sell or hand on the parts themselves, for example in a template or component kit.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 57 to 59 KB with Motion.
- **Accessibility:** No axe finding on the test panel, two buttons and two backgrounds. Keyboard test passed: open and close a panel.
- **Reduced motion:** Movement stops, fading and blur stay; the two backgrounds stand still.
- **Maintenance:** Active; our version is from 2026-11-15. Built and opened in a browser on 2026-12-18 with 2.4.6.
- **Not checked:** a screen reader, other browsers than Chromium, a build of the other 7 copied parts, parts outside the 11 we read.
- **Source:** https://animate-ui.com
- **Copy from:** https://github.com/imskyleen/animate-ui at commit `a8782891b34d92d9fdfbbecfb5f3ae735d84644b`, licence file LICENSE.md.
- **Parts we read:** backgrounds-bubble (needs @animate-ui/react, motion), backgrounds-fireworks (needs @animate-ui/react, motion), backgrounds-gradient (needs @animate-ui/react, motion), backgrounds-gravity-stars (needs @animate-ui/react, motion), backgrounds-hexagon, backgrounds-hole (needs @animate-ui/react, motion), backgrounds-stars (needs @animate-ui/react, motion), backgrounds-glyph (needs @animate-ui/react, motion), backgrounds-topography (needs @animate-ui/react, motion), buttons-flip (needs @animate-ui/react, motion), buttons-liquid (needs @animate-ui/react, motion). Read any other part before you offer it.
- **Files:** apps/v2/registry/backgrounds/bubble/index.tsx and so on; every path and hash is in libraries.json.

## Landing page effect (`landing-effect`)

People say: hero effect, animated background, spotlight card, make it stand out.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use strong type, space and one good picture (Skill frontend-design). | The page sells with words and pictures, or it has one effect already. |
| 2 | Keep what the project has | It already has something for this job |
| 3, default | Magic UI | One effect, MIT licence |
| 4 | React Bits | Reduced motion matters most, or no Tailwind |
| 5 | Bencho free blocks | One playful touch |

If no choice fits the project: Make the effect with CSS, or choose none.

### Magic UI

- **Use when:** One effect on a landing page: logo strip, light border, spotlight card, moving grid.
- **Not when:** An app screen people work in, or a page with two effects already.
- **Nearest rival:** React Bits. Magic UI is plain MIT; React Bits handles reduced motion better but may not be resold.
- **Examples:** Spotlight card and moving grid in a hero; Strip of customer logos.
- **Needs:** React (no range stated; tested with 19). Tailwind: Version 4. Other: Eight of the 12 parts need Motion; add the keyframes from its registry to the CSS. Server: Renders on the server. Conflicts: None found.
- **Delivery:** copied code (`motion`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free. Magic UI Pro is paid and not covered.
- **Size added (gzip):** 11 to 56 KB per effect.
- **Accessibility:** Decoration only: hide it from screen readers; no axe finding on 7 effects.
- **Reduced motion:** None of the 12 parts handles reduced motion at our commit: the guard from installing.md is part of the job.
- **Maintenance:** Active; our version is from 2026-12-01. Built and opened in a browser on 2026-12-18 with commit 2ef69696.
- **Not checked:** parts outside the 12 we read, other browsers than Chromium, a screen reader.
- **Source:** https://magicui.design
- **Copy from:** https://github.com/magicuidesign/magicui at commit `2ef6969696aa8ddea19dbaf9a77536285e318694`, licence file LICENSE.md.
- **Parts we read:** marquee, text-reveal (needs motion), number-ticker (needs motion), blur-fade (needs motion), shimmer-button, border-beam (needs motion), magic-card (needs motion), aurora-text, animated-grid-pattern (needs motion), particles, typing-animation (needs motion), hyper-text (needs motion). Read any other part before you offer it.
- **Files:** apps/www/registry/magicui/marquee.tsx and so on; every path and hash is in libraries.json.

### React Bits

- **Use when:** A text or background effect that must respect reduced motion, or a project without Tailwind.
- **Not when:** The work is a template or component kit for sale.
- **Nearest rival:** Magic UI. React Bits handles reduced motion in all 12 parts we read; its licence forbids resale.
- **Examples:** Headline that comes into focus word by word; Card with a light that follows the mouse.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: Take the Tailwind or the plain CSS version of a part; three parts need Motion. Server: Renders on the server. Conflicts: None found.
- **Delivery:** copied code (`motion`; versions at the end of this page).
- **Licence:** MIT with Commons Clause. Allowed inside a client's site or app. Not allowed: to sell or hand on the parts themselves, also when rewritten for another framework, for example in a template or component kit.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 3 to 48 KB per effect.
- **Accessibility:** BlurText starts invisible, so test it with slow loading; one contrast finding while it fades in.
- **Reduced motion:** Handled in all 12 parts; BlurText keeps its fade.
- **Maintenance:** Active; our version is from 2026-12-03. Built and opened in a browser on 2026-12-18 with commit 5427a690.
- **Not checked:** parts outside the 10 we offer, other browsers than Chromium, a screen reader.
- **Source:** https://reactbits.dev
- **Copy from:** https://github.com/DavidHDev/react-bits at commit `5427a690fb5f489113f83cbfbde0f29e7f345e0c`, licence file LICENSE.md.
- **Parts we read:** BlurText (needs motion), ShinyText, CountUp (needs motion), GradientText, LogoLoop, Aurora, SpotlightCard, StarBorder, RotatingText (needs motion), Particles. Read any other part before you offer it.
- **Files:** public/r/BlurText-TS-TW.json and so on; every path and hash is in libraries.json.

### Bencho free blocks

- **Use when:** One playful touch: tilting card, before-and-after picture, rolling counter.
- **Not when:** A sober business page.
- **Nearest rival:** Magic UI. Bencho blocks react to touch and drag; Magic UI effects mostly play by themselves.
- **Examples:** Before-and-after picture on a renovation site; Tilting card on a product launch page.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: Take the block and tokens.css; the npm package called bencho is something else. Server: Renders on the server. Conflicts: None found.
- **Delivery:** copied code.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free blocks only; Pro blocks are paid and not covered.
- **Size added (gzip):** 1 to 3 KB per block.
- **Accessibility:** Picture compare, counter and dock work with the keyboard. The card stack and the picture accordion do not: people without a mouse cannot open them, so add buttons.
- **Reduced motion:** 3 of the 6 blocks we read handle reduced motion; add a guard to the rest.
- **Maintenance:** Young project, one author; our version is from 2026-11-26. Built and opened in a browser on 2026-12-18 with commit 2702ce8f.
- **Not checked:** blocks outside the 6 we read, a screen reader, other browsers than Chromium.
- **Source:** https://github.com/cabralorenzo/bencho
- **Copy from:** https://github.com/cabralorenzo/bencho at commit `2702ce8f983519794a9268bb61abd8c282b66fa7`, licence file LICENSE.
- **Parts we read:** card-swap, dock (needs lucide-react), image-accordion, image-compare, rolling-counter (needs lucide-react), tilt. Read any other part before you offer it.
- **Files:** blocks/card-swap/CardSwap.css and so on; every path and hash is in libraries.json.

## Versions we inspected

Install these and no other version. If the project has a package already, its version stays.

| Package | Released | Licence | Signed build | Security check |
| --- | --- | --- | --- | --- |
| `@number-flow/react@0.6.2` | 2026-07-18 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `motion@14.14.0` | 2026-11-13 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@animate-ui/react@2.4.6` | 2026-11-15 | MIT with Commons Clause | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
