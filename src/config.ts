import { createConfig, http } from "wagmi";
import { coinbaseWallet, injected } from "wagmi/connectors";
import { defineChain } from "viem";
import { sepolia as viemSepolia } from "viem/chains";

export const SITE_NAME = "Sovereign D@ Homecoming";

/** Used for every read when no wallet on Sepolia is connected, and whenever the wallet's own RPC fails. */
export const PUBLIC_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";
export const EXPLORER_URL = "https://sepolia.etherscan.io";

export const HOMECOMING = "0xab2789D551986Cad3598E6080b1c16090dB508A2" as const;
export const REGISTRY = "0x86125D729A6A56C5CCfD56F58581ee9368F4dA4a" as const;

const REPO = "https://github.com/identity-md-launches/launch-3910-dat";
const COMMIT = "df0b39693b7b54cc7928cad9e19a68a2461e0957";
export const REPO_URL = `${REPO}/tree/${COMMIT}`;
export const PROOFS_URL = `${REPO}/blob/${COMMIT}/testdata/sepolia.json`;
export const REVIEW_URL = `${REPO}/blob/${COMMIT}/REVIEW.md`;
export const SPEC_URL = "https://pds.ein.place/drop/launch-20261223/dat-homecoming-spec.md";

/** Lifetime caps, constants in SeatTerms.sol. */
export const CAPS = { individual: 1470, zeroth: 60, organisation: 1470, total: 3000 } as const;
export const MAX_POINTER_BYTES = 256;

// viem's stock Sepolia entry names another public RPC; a wallet adding the chain should get ours.
export const sepolia = defineChain({
  ...viemSepolia,
  rpcUrls: { default: { http: [PUBLIC_RPC_URL] } },
});

export const wagmiConfig = createConfig({
  chains: [sepolia],
  multiInjectedProviderDiscovery: true, // EIP-6963
  connectors: [injected(), coinbaseWallet({ appName: SITE_NAME })],
  transports: { [sepolia.id]: http(PUBLIC_RPC_URL) },
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
