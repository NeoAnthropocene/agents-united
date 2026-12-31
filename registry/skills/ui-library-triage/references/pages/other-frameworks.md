# Vue, Svelte and plain HTML

<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->

Checked on 2026-12-18 by Plan 055 lead (Claude Opus 5.5).

Checked for licence, age and known vulnerabilities, but not built. So there is no tested version: find one at least 14 days old, show it, and wait for the yes. For a job that is not listed we checked nothing: say so.

| Job | Vue | Svelte | Plain HTML |
| --- | --- | --- | --- |
| component-base | Reka UI (reka-ui), or shadcn-vue for styled parts | Bits UI (bits-ui), or shadcn-svelte for styled parts | No library: the browser's dialog, popover and details elements |
| dates | Reka UI (reka-ui) | Bits UI (bits-ui) | No library: input type="date" |
| toast | vue-sonner | svelte-sonner | No library checked: an element with role="status" |
| data-table | TanStack Table (@tanstack/vue-table) | TanStack Table (@tanstack/svelte-table) | No library checked: a plain table |
| long-lists | TanStack Virtual (@tanstack/vue-virtual) | TanStack Virtual (@tanstack/svelte-virtual) | No library: CSS content-visibility: auto |
| forms | VeeValidate (vee-validate) | Superforms (sveltekit-superforms) | No library: the browser's own form checks |
| drag-drop | No library checked: Up and Down buttons | svelte-dnd-action | SortableJS (sortablejs), with Up and Down buttons beside it |
| icons | Lucide (@lucide/vue; the old lucide-vue-next is deprecated) | Lucide (@lucide/svelte; the old lucide-svelte is deprecated) | Lucide: copy the few SVG files you need |
| carousel | Embla (embla-carousel-vue) | Embla (embla-carousel-svelte) | CSS scroll snap first; Embla (embla-carousel) for thumbnails or looping |
