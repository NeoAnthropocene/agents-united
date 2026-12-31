# Features: data

<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->

Checked on 2026-12-18 by Plan 055 lead (Claude Opus 5.5).

## Data table (`data-table`)

People say: sortable table, grid, filter columns, spreadsheet.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Write a plain HTML table. | People only read it: no sorting, filters or pages. |
| 2 | Keep what the project has | It already has one of: @tanstack/react-table, ag-grid-react, @mui/x-data-grid, react-data-grid, material-react-table |
| 3, default | TanStack Table | Sort, filter, pages, in your own look |
| 4 | AG Grid Community | People edit it like a spreadsheet |

### TanStack Table

- **Use when:** Sorting, filters, pages, column choice, in your own markup and styles.
- **Not when:** A table people only read, or one they edit like a spreadsheet.
- **Nearest rival:** AG Grid Community. TanStack Table is 13 KB and leaves the markup to you; AG Grid is a finished grid of 334 KB.
- **Examples:** Orders page: 3,000 rows, sort, filter, hide columns; Admin table with 50,000 rows, together with TanStack Virtual or pages from the server.
- **Needs:** React >=18. Tailwind: Not needed. Other: With shadcn: its `table` part for the look. Server: Renders on the server. Conflicts: Version 9 changed the API (useTable, tableFeatures); older examples do not work.
- **Delivery:** npm package (`@tanstack/react-table`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 13 KB.
- **Accessibility:** You write the table: use real table tags, aria-sort and button headers; our test table had no axe finding. Keyboard test passed: sort and filter.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-10-12. Built and opened in a browser on 2026-12-18 with 9.3.1.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://tanstack.com/table

### AG Grid Community

- **Use when:** People work in the grid all day: edit cells, move with the arrow keys, scroll tens of thousands of rows.
- **Not when:** A normal admin table, or a page where size matters.
- **Nearest rival:** TanStack Table. AG Grid has editing and row windowing built in, at 25 times the size.
- **Examples:** Price list edited like a spreadsheet; Trading screen with 50,000 rows.
- **Needs:** React >=16. Tailwind: Not needed. Other: Register its modules once: ModuleRegistry.registerModules([AllCommunityModule]). Server: The grid appears after the page loads. Conflicts: None found.
- **Delivery:** npm package (`ag-grid-react`, `ag-grid-community`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free. Row grouping, pivot, Excel export and range selection need the paid Enterprise package: never install it unasked.
- **Size added (gzip):** 334 KB.
- **Accessibility:** Arrow keys and roles built in; no axe finding. Keyboard test passed: move between cells and edit one.
- **Reduced motion:** Moves rows only for placement.
- **Maintenance:** Active; our version is from 2026-11-04. Built and opened in a browser on 2026-12-18 with 36.3.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://www.ag-grid.com

## Charts (`charts`)

People say: graph, line chart, sparkline, trend.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Draw it with CSS or a small inline SVG, with the number as text. | One bar, one share, or a tiny trend line. |
| 2 | Keep what the project has | It already has one of: recharts, echarts, chart.js, react-chartjs-2, victory, @visx/visx, @nivo/core, highcharts, d3 |
| 3, default | Recharts | Normal charts with tooltip and legend |
| 4 | Apache ECharts | Thousands of points, maps, live data |

### Recharts

- **Use when:** Normal line, bar, area and pie charts with tooltip and legend.
- **Not when:** One bar or a small trend line, or more than a few thousand points.
- **Nearest rival:** Apache ECharts. Recharts is React parts styled with your tokens; ECharts draws on a canvas and takes far more points.
- **Examples:** Sales of this year and last year as two lines; Four charts on a dashboard.
- **Needs:** React >=16. Tailwind: Not needed. Other: Through shadcn: the part `chart`. shadcn asks for an older version, so put our pin back. Server: Charts appear after the page loads. Conflicts: None found.
- **Delivery:** npm package and copied code (`recharts`; versions at the end of this page). shadcn parts: chart.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 119 KB, 131 KB with the shadcn part.
- **Accessibility:** Arrow keys move the tooltip; add a text summary or table; no axe finding. Keyboard test passed: arrow keys read the points.
- **Reduced motion:** Stops under reduced motion.
- **Maintenance:** Active; our version is from 2026-11-29. Built and opened in a browser on 2026-12-18 with 3.11.3.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://recharts.github.io

### Apache ECharts

- **Use when:** Many thousand points, live data, maps or unusual chart types.
- **Not when:** Four simple charts that must follow your styles.
- **Nearest rival:** Recharts. ECharts stays fast with 100,000 points; Recharts is easier to style.
- **Examples:** Sensor data with 100,000 points; Map coloured by region.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: No React part: create it in an effect and remove it when the part goes away. Server: Charts appear after the page loads. Conflicts: None found.
- **Delivery:** npm package (`echarts`; versions at the end of this page).
- **Licence:** Apache-2.0. Free to use and change in client work; keep the licence and notices.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 173 KB.
- **Accessibility:** No keyboard stop at all. Set aria.show to true (with modular imports also register AriaComponent) and add a data table.
- **Reduced motion:** Not measured under reduced motion; switch animation off yourself.
- **Maintenance:** Active; our version is from 2026-05-19. Built and opened in a browser on 2026-12-18 with 6.1.0.
- **Not checked:** keyboard use by hand, a screen reader, reduced motion, React below 19, other browsers than Chromium, speed with 100,000 points.
- **Source:** https://echarts.apache.org

## Dashboard blocks (`dashboard`)

People say: KPI tiles, admin overview, statistics page.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use the project's own cards; add a chart library only for real charts. | The project has cards, or the page is a few numbers. |
| 2 | Keep what the project has | It already has something for this job |
| 3, default | shadcn cards and charts | shadcn project, or a new one |
| 4 | BoardUI | New project without a base that wants a finished look |

If no choice fits the project: Build the tiles with the project's own cards and take Recharts from the job charts.

### shadcn cards and charts

- **Use when:** Number tiles, charts and a table that match a shadcn project.
- **Not when:** The project has its own cards: use them with Recharts.
- **Nearest rival:** BoardUI. These parts use the base you have; BoardUI brings React Aria.
- **Examples:** Admin overview: four number tiles and revenue over time; Weekly report page.
- **Needs:** React >=18. Tailwind: Version 4. Other: A shadcn project (see component-base). Server: Cards render on the server, charts after the page loads. Conflicts: None found.
- **Delivery:** copied code (`recharts`; versions at the end of this page). shadcn parts: card, chart, table.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 131 KB, nearly all of it the chart.
- **Accessibility:** No axe finding on the chart part; give every tile a heading. Keyboard test passed: arrow keys read the points.
- **Reduced motion:** Charts stop under reduced motion.
- **Maintenance:** Active; our version is from 2026-11-29. Built and opened in a browser on 2026-12-18 with 3.11.3.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium, the ready-made dashboard block.
- **Source:** https://ui.shadcn.com/docs/components/base/card

### BoardUI

- **Use when:** A new dashboard without a base, where a finished look saves time.
- **Not when:** The project has a base other than React Aria.
- **Nearest rival:** shadcn cards and charts. BoardUI looks more finished, but brings React Aria and its own styles.
- **Examples:** New admin product started from zero; Demo dashboard for a sales meeting.
- **Needs:** React >=19. Tailwind: Version 4. Other: Copy the files with its theme (styles/globals.css, theme.css, typography.css); do not run its CLI: it takes the newest files and sends anonymous usage data. Its data table needs an older TanStack Table than ours: use the job data-table instead. Server: Renders on the server. Conflicts: A second component base.
- **Delivery:** copied code (`react-aria-components`, `@remixicon/react`, `tailwind-merge`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free parts only; Pro parts are paid and not covered.
- **Size added (gzip):** 28 KB for the number cards.
- **Accessibility:** Its grey label text on the number cards fails the contrast check: darken the token text-secondary. Buttons show a focus ring.
- **Reduced motion:** 30 of 200 files handle reduced motion; add a guard to the rest.
- **Maintenance:** Active; our version is from 2026-11-26. Built and opened in a browser on 2026-12-18 with commit c87984b6.
- **Not checked:** parts other than the number cards and the button, a screen reader, other browsers than Chromium, the Pro parts.
- **Source:** https://github.com/BoardUI/boardui
- **Copy from:** https://github.com/BoardUI/boardui at commit `c87984b6bb7cb691a1cd560e9ae2a75a7ffb6c89`, licence file LICENSE.
- **Parts we read:** stat-cards (with button and theme) (needs react-aria-components, @remixicon/react, tailwind-merge). Read any other part before you offer it.
- **Files:** components/application/dashboard/stat-cards.tsx and so on; every path and hash is in libraries.json.

## Long lists (`long-lists`)

People say: slow scrolling, thousands of rows, virtual list, log viewer.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Render them all, or add CSS content-visibility: auto, or load pages. | Under about 500 rows, or rows people only read. |
| 2 | Keep what the project has | It already has one of: @tanstack/react-virtual, react-virtuoso, react-window, react-virtualized |
| 3, default | TanStack Virtual | Your own rows or table |
| 4 | React Virtuoso | Rows of any height, or a list that follows the end |

### TanStack Virtual

- **Use when:** Thousands of rows that make the page slow, in your own markup.
- **Not when:** Under about 500 rows, or text people only read.
- **Nearest rival:** React Virtuoso. TanStack Virtual gives you the numbers and you draw the rows; Virtuoso is a finished list.
- **Examples:** Audit log with 60,000 lines; Table with 50,000 rows, with TanStack Table.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Rows appear after the page loads. Conflicts: None found.
- **Delivery:** npm package (`@tanstack/react-virtual`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 11 KB.
- **Accessibility:** Rows off screen do not exist: set aria-rowcount or aria-setsize, and browser search finds only visible rows. Keyboard test passed: End reaches row 50,000.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-12-03. Built and opened in a browser on 2026-12-18 with 3.14.32.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://tanstack.com/virtual

### React Virtuoso

- **Use when:** Rows with different heights, groups, or a list that stays at the bottom.
- **Not when:** You need your own table markup.
- **Nearest rival:** TanStack Virtual. Virtuoso measures row heights by itself.
- **Examples:** Activity feed with posts of any length; Log that follows the newest line.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Rows appear after the page loads. Conflicts: None found.
- **Delivery:** npm package (`react-virtuoso`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free. Its chat message list is a paid package: never install it unasked.
- **Size added (gzip):** 19 KB.
- **Accessibility:** Rows off screen do not exist: browser search finds only visible rows; no axe finding. Keyboard test passed: the list can be reached and scrolled.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-11-20. Built and opened in a browser on 2026-12-18 with 4.18.24.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://virtuoso.dev

## Versions we inspected

Install these and no other version. If the project has a package already, its version stays.

| Package | Released | Licence | Signed build | Security check |
| --- | --- | --- | --- | --- |
| `shadcn@4.24.0` | 2026-12-03 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. Its own dependencies are ranges; a normal install on that day resolved to fixed versions. |
| `react-aria-components@1.23.0` | 2026-12-02 | Apache-2.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tanstack/react-table@9.3.1` | 2026-10-12 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `ag-grid-react@36.3.0` | 2026-11-04 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `ag-grid-community@36.3.0` | 2026-11-04 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `recharts@3.11.3` | 2026-11-29 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `echarts@6.1.0` | 2026-05-19 | Apache-2.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tanstack/react-virtual@3.14.32` | 2026-12-03 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `react-virtuoso@4.18.24` | 2026-11-20 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@remixicon/react@4.9.0` | 2026-01-29 | Remix Icon License 1.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. The package holds no licence file; it was read in the repository. |
| `tailwind-merge@3.7.3` | 2026-12-01 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
