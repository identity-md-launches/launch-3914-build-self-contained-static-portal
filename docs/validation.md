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
| `npm run test:e2e -- wallet` | 14 of 14 passed |
| `npm run test:e2e -- fork` | 13 of 13 passed |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Design probe (`taste@1`) | 15 of 16 passed |

All browser checks used headless Chromium on the built export, served under a subpath.

**Live** read the real contracts on 26 December 2026, around block 12,417,520: 0 / 1,470 individuals, 60 / 60 Zeroth, 0 / 1,470 organisations, 60 issued, 0 exited, 60 live. Both roots matched the proof file and all reconciliation checks passed. It also covered address and seat lookup, bad input, a failed read and recovery, the phone wallet list, and overflow at 320, 390, 768, 832, 1024 and 1440 wide. Before a wallet is chosen, the page contacted only its own host and publicnode.

**Wallet** used a test EIP-6963 wallet that never signs, reading the real contracts at 320, 390 and 1440 wide. Each step covers one of the second-round findings below, and 12 of the 14 steps failed on the previous build.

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

### First round, all fixed and rechecked

| Severity | Finding | Fix |
| --- | --- | --- |
| High | After an exit, the view jumped to another seat and lost the confirmation | `src/components/SeatRecord.tsx:147` keeps the exited seat in view |
| High | The page scrolled sideways at 320 because of the pool table | Share moved under the pool name, `src/components/Reconciliation.tsx:60`; smaller table text, `src/styles.css:250` |
| High | "MATHEMATICS" was cut off in its tile at 1440 | Tiles size to their text, `src/styles.css:178` |
| Medium | The exit dialog stretched across the whole window | `src/styles.css:185`, now covered by a test |
| Low | The header wrapped to two rows at 320 | `src/styles.css:254` |
| Low | Merkle roots left one character alone on a second line | `src/styles.css:169` |

### Second round, from an independent reviewer, all reproduced, fixed and rechecked

| Severity | Finding | Fix |
| --- | --- | --- |
| High | Opening "Check it yourself" widened the page by about 8,500px | `src/styles.css:76`, `:184` |
| Medium | A declined network switch showed no message | `src/wallet/Wallet.tsx:158`, `src/styles.css:92`, `:124` |
| Medium | The wrong-network notice widened the page by 36px on phones | `src/styles.css:122` |
| Medium | The wrapped header covered headings at 320 | `src/App.tsx:22`, `src/styles.css:51` |
| Medium | Claims for the previous address stayed active while another was typed or refused | `src/components/Claim.tsx:33` |
| Medium | A failed refresh left claims and holder actions enabled | `src/components/Claim.tsx:38`, `:76`; `src/components/SeatRecord.tsx:18`, `:129` |
| Medium | The phone wallet list hid a wallet that announced itself | `src/wallet/Wallet.tsx:73` |
| Medium | Synthetic addresses were invited to connect | `src/components/Claim.tsx:37` |
| Medium | A cancelled "Connect to claim" moved a later connection to the claim form | `src/wallet/Wallet.tsx:44`, `src/components/Hero.tsx:21` |
| Medium | An unlisted address removed the way back to the connected wallet | `src/components/Claim.tsx:97` |
| Medium | "No token" contradicted the ERC-721 seat | `src/components/Constitution.tsx:45` |

Screenshots of the changed states were viewed at 320 or 390 wide. At 320, the header on the wrong network stacks its two buttons, and a declined switch makes it about 230px tall until the network changes.

## Not checked

- Real wallet extensions, wallet in-app browsers, the Coinbase Smart Wallet flow and physical phones. The Rabby link follows Rabby Mobile's source, not published documentation.
- Safari and Firefox. Two second-round findings were reported in WebKit; they were reproduced and rechecked in Chromium only.
- Screen readers, 200% browser zoom and forced-colors mode.
- Georgia and system-ui as real visitors will see them; the test browser used fallback fonts.

## Assumptions and differences from the specification

- The deployed collection is named "Sovereign Seat"; the specification says "D@ Sovereign Seat". The page shows what the contract returns.
- The specification says Zeroth "dissolves at unlock". The contracts have no such mechanism, so the page does not claim it.
- The specification names the three rungs but does not define them. The one-line explanations are plain-language glosses to confirm.
