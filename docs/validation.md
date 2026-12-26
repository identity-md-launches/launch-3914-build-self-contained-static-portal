# Validation

The worker's own report on the committed `dist/`. It is not an independent certification.

**Status: complete for the stated scope**, with the limitations below.

## Commands and results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm test` | 7 of 7 passed |
| `npm run build` | Passed; `dist/` is about 0.8 MB |
| `npm run test:e2e -- live` | 16 of 16 passed |
| `npm run test:e2e -- fork` | 13 of 13 passed |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Design probe (`taste@1`) | 15 of 16 passed |

All browser checks used headless Chromium on the built export, served under a subpath.

**Live** read the real contracts on 26 December 2026, around block 12,417,351: 0 / 1,470 individuals, 60 / 60 Zeroth, 0 / 1,470 organisations, 60 issued, 0 exited, 60 live. Both roots matched the proof file and all reconciliation checks passed. It also covered address and seat lookup, bad input, a failed read and recovery, the phone wallet list, and overflow at 320, 390, 768, 832, 1024 and 1440 wide. Before a wallet is chosen, the page contacted only its own host and publicnode.

**Fork** ran real contract code on a local Anvil copy of Sepolia, with a test EIP-6963 wallet impersonating `0x293a…CEf3`. It covered connecting on the wrong network and switching, declining a signature, `claimIndividual` (seat 61), `claimOrg` (seat 62), refusing a 257-byte pointer, `anchorPointer`, matching the downloaded receipt to its SHA-256, reconnecting after a reload, `exitSeat` with its confirmation, and disconnecting.

**No transaction was sent to the real Sepolia network.** That needs the holder's own key.

The one probe failure is `chrome`, which flags borders and shadows used together. The brief asks for "2px #141414 ink borders, hard offset shadows", so it stays.

## Design review (Better Interface)

| Domain | Coverage |
| --- | --- |
| Accessibility | Checked. 45 tab stops at 1440, all named and all with a focus ring; Escape and focus return on the wallet sheet; reduced motion. |
| Layout | Checked at the six widths above; screenshots viewed at 320, 390, 768 and 1440. Right-to-left is not applicable (English only). |
| Writing | Checked in source and on screen. |
| Typography | Checked. Five sizes, two weights, three families. |
| Colors | Checked. Pairs below, plus the probe's rendered contrast check. |
| UI | Checked for rest, focus, busy, error, confirmed and exited states. Hover and pressed styles were checked in source only. |

Contrast, computed from the declared colors: muted text 6.26 on page and 6.93 on panel; links 5.39 and 5.96; white on orange 4.68; headline orange on page 3.88 (large text needs 3); danger on panel 6.84; white on danger 7.47; focus ring on page 5.39.

### Findings, all fixed and rechecked

| Severity | Finding | Fix |
| --- | --- | --- |
| High | After an exit, the view jumped to another seat and lost the confirmation | `src/components/SeatRecord.tsx:144` keeps the exited seat in view |
| High | The page scrolled sideways at 320 because of the pool table | Share moved under the pool name, `src/components/Reconciliation.tsx:60`; smaller table text, `src/styles.css:242` |
| High | "MATHEMATICS" was cut off in its tile at 1440 | Tiles size to their text, `src/styles.css:171` |
| Medium | The exit dialog stretched across the whole window | `src/styles.css:178`, now covered by a test |
| Low | The header wrapped to two rows at 320 | `src/styles.css:245` |
| Low | Merkle roots left one character alone on a second line | `src/styles.css:162` |

## Not checked

- Real wallet extensions, wallet in-app browsers, the Coinbase Smart Wallet flow and physical phones. The Rabby link follows Rabby Mobile's source, not published documentation.
- Safari and Firefox.
- Screen readers, 200% browser zoom and forced-colors mode.
- Georgia and system-ui as real visitors will see them; the test browser used fallback fonts.

## Assumptions and differences from the specification

- The deployed collection is named "Sovereign Seat"; the specification says "D@ Sovereign Seat". The page shows what the contract returns.
- The specification says Zeroth "dissolves at unlock". The contracts have no such mechanism, so the page does not claim it.
- The specification names the three rungs but does not define them. The one-line explanations are plain-language glosses to confirm.
