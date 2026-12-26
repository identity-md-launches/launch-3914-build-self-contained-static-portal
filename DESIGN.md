# Design

## Overview

A working portal for people who hold, or may claim, a Sovereign D@ seat. It follows the archival look of [pds.ein.place](https://pds.ein.place/): cream paper, 2px ink rules, hard offset shadows, Georgia headings.

One idea carries the page: the seat plan. 3,000 seats are drawn as 100 columns of 30, so the 49 / 2 / 49 split is literal, and live counts fill it outward from the Zeroth aisle. Do not add a second decorative device beside it.

All tokens and styles are in `src/styles.css`. Components use role tokens, never raw values. The exceptions are the dialog backdrop and the badge outline.

## Colors

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg-page` | `#eceadf` | Page, neutral notices, hover |
| `--color-bg-panel` | `#f7f5ee` | Panels, header, footer, dialogs |
| `--color-bg-field` | `#fffdf7` | Inputs, neutral buttons |
| `--color-text` / `--color-rule` | `#141414` | Text / borders and shadows |
| `--color-text-muted` | `#57544c` | Supporting text |
| `--color-text-on-fill` | `#ffffff` | Text on action and danger fills |
| `--color-rule-soft` | `#c9c5b6` | Row dividers inside a panel |
| `--color-action`, `--color-action-hover` | `#c84b24`, `#b3401c` | Main action fill, headline accent |
| `--color-link`, `--color-focus` | `#2b52d1` | Links, focus ring |
| `--color-danger`, `--color-danger-bg` | `#a3231a`, `#fbe9e4` | Errors, exit confirmation |
| `--color-success`, `--color-success-bg` | `#085a3e`, `#e4f7ee` | Passed checks, confirmed transactions |
| `--color-pool-a`, `-open` | `#2b52d1`, `#bcc6e8` | Individuals, taken and open |
| `--color-pool-z`, `-open` | `#141414`, `#b5b2a8` | Zeroth |
| `--color-pool-b`, `-open` | `#c84b24`, `#ebc3b3` | Organisations |

Burnt orange fails 4.5:1 as small text on cream (3.88:1), so use it only as a fill or at display size. Pool colors reuse the two brand accents, so always label them. There is no dark theme. Measured pairs are in `docs/validation.md`.

## Typography

System fonts only; nothing is downloaded.

| Role | Token | Size | Family |
| --- | --- | --- | --- |
| Headline (`h1`) | `--text-display` | 2.25rem to 4rem, fluid | `--font-display`, 700, line height 1.04, tracking -0.02em |
| Section (`h2`), large figures | `--text-heading` | 1.75rem | `--font-display`, 700 |
| Subsection (`h3`), lede | `--text-subhead` | 1.25rem | `--font-display` 700; lede uses `--font-body` 400 |
| Body, controls, `h4` | `--text-body` | 1rem | `--font-body`, line height 1.55 |
| Supporting text, code | `--text-small` | 0.875rem | `--font-body` or `--font-code` |

Weights are 400 and 700. `--font-code` is for addresses, hashes, function names and commands, never prose. Changing numbers use tabular figures. Use sentence case; the only capitals are the root names PHILO, MATHEMATICS and CODE. Always write "Mathematics" in full. Prose is capped at 65 to 68 characters.

## Layout

- Spacing uses `--space-1` to `--space-12` (0.25 to 3rem). Sections are 3rem apart.
- Content is at most 75rem wide with a 1rem gutter that respects safe areas.
- `.split` is the two-column primitive: one column below 52rem, two above.
- `scroll-padding-block-start` keeps anchored headings clear of the sticky header. `useBarHeight` in `src/App.tsx` sets `--bar-height` from the rendered header, which wraps on phones, and the padding adds `--space-4`.
- Grid columns that can hold hashes, code or JSON are `minmax(0, 1fr)`. Long code scrolls inside its own `pre`, never the page.

| Width | Change |
| --- | --- |
| 64rem and up | Hero places copy beside the seat plan |
| 52rem and up | Header links appear; `.split`, constitution rows and footer contracts use columns; the test list starts open |
| Up to 40rem | Dialogs become bottom sheets |
| Up to 26rem | Form buttons drop below inputs; the pool table uses small text; the header hides the connected address |
| Up to 22rem | The header hides the star mark |

Section links are always in the footer, including on phones. Long values wrap and are never cut.

## Elevation & Depth

Shadows are solid ink with no blur: `--shadow-panel` (5px) on panels, the seat plan and desktop dialogs, `--shadow-control` (3px) on buttons. A border and a shadow together are the house style. Never put a bordered, shadowed box inside another; divide a panel with space or a rule.

Stacking is the header (10), then the skip link (20). Dialogs use the browser's top layer.

## Shapes

Corners are square. Borders are 2px ink. Dashed borders mean an open slot. The four-point star comes from the on-chain badge and appears in `public/favicon.svg`, which is also the header mark.

## Components

| Component | Source | Notes |
| --- | --- | --- |
| Button | `.btn`, with `-primary`, `-danger`, `-small` | 44px high (small: 32px, no shadow). Pressed moves 2px into its shadow; disabled is 60% opaque. |
| Panel | `.panel`, `.section-head` | One per task. The constitution is deliberately unboxed and uses `.article` rows. |
| Field | `label`, `input`, `.field-row`, `.field-error` | Visible label, error beneath, focus moves to the invalid address or pointer field. |
| Notice | `.notice`, `-error`, `-ok` | Tinted, with a 4px start border. |
| Claim result | `Claim.tsx` | Answers only the address in the field. While the field differs it says "Check the address to see its claims" and hides the claims. Synthetic list entries read "Proof verified", never "Ready to claim". |
| Network switch | `SwitchButton`, `.switch`, `.switch-error` | A declined switch shows the manual step in red under the button that was pressed. |
| Hash | `.root`, `.hash`, `Copy.tsx` | Full value on even lines with a copy button. |
| Seat plan | `SeatPlan.tsx` | Takes `totals`; has a full text alternative. |
| Transaction status | `TxStatus.tsx`, `useTransaction.ts` | Checking, signing, pending, confirmed, unconfirmed, failed. The live region stays mounted. |
| Wallet sheet | `wallet/Wallet.tsx` | Native `dialog`, 48px rows. Lists announced wallets on every device; a phone with none gets the open-in links. The header control reads Connect, Switch to Sepolia, or the address with Disconnect. |
| Confirmation | `.sheet` in `SeatRecord.tsx` | Required before anything irreversible. The button repeats the consequence. |

Every control shows a 3px cobalt ring on `:focus-visible`. Hover styles apply only where hover exists. Transitions and smooth scrolling run only when reduced motion is not requested.

## Do's and Don'ts

- Do show a dash or "Not loaded" when a read fails. Never show a guessed or sample number. A seat kept on screen after a failed refresh is headed "Last loaded seat record", and nothing that depends on a failed read can be signed.
- Do say whether the contracts enforce a rule or the union keeps it.
- Do use one filled orange button per task.
- Don't add labels above headings, web fonts, gradients, rounded corners or blurred shadows.
- Don't draw remote images. Badges and wallet icons must be `data:` URLs.

To add a section: create a `section.panel` with an `id` and an `h2`, use `.split` for two columns, add it to `SECTIONS` in `src/App.tsx`, and read chain data through `src/lib/queries.ts`.
