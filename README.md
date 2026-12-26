# Sovereign D@ Homecoming portal

A static site for the Sovereign D@ seats on the Sepolia testnet (chain 11155111). It reads the two live contracts, claims a seat with the embedded Merkle proofs, anchors a pointer, exits a seat, and hashes a seat receipt in the browser. There is no backend, ERC-20 token, swap, CDN or tracker.

| Contract | Address |
| --- | --- |
| DatMerkleHomecoming | `0xab2789d551986cad3598e6080b1c16090db508a2` |
| DatRegistry (DATSEAT) | `0x86125d729a6a56c5ccfd56f58581ee9368f4da4a` |

## Install, preview, rebuild

Needs Node.js 22 or later.

```sh
npm ci
npm run preview     # serves the committed dist/
npm run dev         # development server
npm run build       # typecheck, then rebuild dist/
```

`dist/` is the finished export. All asset URLs are relative, so it works at a domain root, an IPFS gateway subpath or an ENS name. Serve it over HTTP: browsers block module scripts on `file://`.

## Check

```sh
npm run typecheck
npm test                                # proofs and receipt logic
npx playwright install chromium         # once, for the three below
npm run test:e2e -- live                # dist/ against the real contracts, read only
npm run test:e2e -- wallet              # networks, failed reads and phone layouts; never signs
npm run test:e2e -- fork                # claims, anchor and exit on a local Anvil fork (needs Foundry)
```

`E2E_SHOTS=some/folder` saves screenshots. All of these passed on the committed build. [docs/validation.md](docs/validation.md) has the results, the design review and what was not checked.

## How it works

- **Settings** are in `src/config.ts`: addresses, chain, RPC, explorer and source links. ABIs are in `src/abi.ts`.
- **Reads** go through the connected wallet's RPC when it is on Sepolia, and otherwise, or if that fails, through `https://ethereum-sepolia-rpc.publicnode.com`. The reconciliation panel uses one Multicall3 call, so all its numbers come from one block.
- **Proofs** are in `src/data/sepolia.json`, a byte-for-byte copy of `testdata/sepolia.json` at commit `df0b39693b7b54cc7928cad9e19a68a2461e0957` of the [launch repository](https://github.com/identity-md-launches/launch-3910-dat). Each proof is also checked in the page against the root read from the contract.
- **Wallets** connect by EIP-6963. Phones get links that open the page in a wallet's own browser, and Coinbase Wallet is offered everywhere. Its SDK loads, and contacts Coinbase, only when a visitor chooses it or returns after choosing it.
- **Transactions** are dry-run first, so a call that would revert explains why before the wallet opens.
- **Receipts** are the SHA-256 of a JSON record of the seat's state. The record has no clock or block number, so `shasum -a 256` on the download gives the hash on screen.

Only `0x293a101C65A367263141E0F354f1c6fCD190CEf3` can make a live claim, one per pool. The launch repository describes the other six listed addresses as synthetic entries without keys.

`node scripts/make-og.mjs` redraws the share image. The `og:image` URL is relative because the site's address is not fixed here. Some link unfurlers need an absolute URL, so change it in `index.html` once the address is known.

[DESIGN.md](DESIGN.md) describes the design system.
