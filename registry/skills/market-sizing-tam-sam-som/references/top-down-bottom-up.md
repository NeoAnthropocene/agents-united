# Top-Down and Bottom-Up TAM

Define the market before running either build: product scope, buyer persona and firmographic band, geography, reference year, entity unit (accounts, seats, sites or transactions) and currency. Both builds must measure the same boundary.

## Top-Down Build

Start from a published category total and narrow it with sourced filters:

`TAM_TD = Published Category Total × Filter_1 × Filter_2 × ... × Filter_n`

Typical filters are geography share, sub-category or software-only share, and buyer segment share (for example, mid-market firms). Every multiplier needs its own source-log row or an `assumption` range.

**When top-down is weak:**
- **Broad category boundaries:** published totals often bundle implementation services, hardware or adjacent modules the product does not replace.
- **Stale or extrapolated base years:** a five-year-old figure grown at a headline CAGR compounds small errors.
- **Double-counted filters:** multiplying overlapping shares (such as industry share and firm-size share that are not conditionally independent) over-narrows the total.
- **Gated or secondary-cited reports:** a press-release headline without methodology cannot be checked for scope; treat the unread report as gated rather than guessing its breakdown.

## Bottom-Up Build

Build from countable target units, realised annual price and adoption:

`TAM_BU = Countable Potential Accounts × Annual Price or ACV × Adoption Rate`

When modelling full theoretical adoption (`Adoption Rate = 100%`), this equals `Total Potential Accounts × ACV`. Whenever partial adoption is modelled, state the adoption fraction explicitly and keep it separate from SAM fit filters.

**When bottom-up is weak:**
- **Incomplete registries:** industry classification codes (NAICS, SIC, NACE) miss hybrid or emerging buyers and can count holding companies twice.
- **List price vs realised ACV:** list prices overstate TAM when average contracts carry volume discounts, multi-year caps or lower-tier mix; use realised net ACV where known.
- **Unit mismatch:** multiplying per-seat price by account count (without seats per account) or monthly ARPA by annual counts breaks the build by an order of magnitude.
- **Unsourced adoption:** guessing adoption without survey or customer evidence turns a bottom-up build into a top-down guess; log it as a grade `C` assumption range.

## Unit and Currency Normalisation

Align every input to the target definition before combining or comparing builds:

| Dimension | Rule |
|---|---|
| Reference year | Rebase older or forward figures to one stated year; cite the growth index or CAGR source used to rebase. |
| Inflation basis | State whether totals are nominal or real; if real, name the price index and base year. |
| Currency and FX | Convert foreign figures with one exchange rate and rate date logged in the source log. |
| Entity and period | Separate accounts, sites and seats; convert monthly recurring rates to annual (`× 12`) explicitly and never mix bookings with annualised run-rate without labelling. |
