import { concat, encodePacked, isAddressEqual, keccak256, type Address, type Hex } from "viem";
import data from "../data/sepolia.json";

export type ClaimPool = "individual" | "organisation";
type Entry = { account: Address; leaf: Hex; proof: Hex[] };

/** testdata/sepolia.json from the launch repository, embedded byte for byte. */
export const proofFile = data as {
  chainId: number;
  zerothHolder: Address;
  individuals: { root: Hex; entries: Entry[] };
  orgs: { root: Hex; entries: Entry[] };
};

const list = (pool: ClaimPool) => (pool === "individual" ? proofFile.individuals : proofFile.orgs);

export const embeddedRoot = (pool: ClaimPool): Hex => list(pool).root;

export const findProof = (pool: ClaimPool, account: Address): Hex[] | undefined =>
  list(pool).entries.find((entry) => isAddressEqual(entry.account, account))?.proof;

/** The contract's own walk: one keccak of the packed address, then sorted pairs up to the root. */
export function proofRoot(account: Address, proof: readonly Hex[]): Hex {
  return proof.reduce<Hex>(
    (node, sibling) => keccak256(node.toLowerCase() <= sibling.toLowerCase() ? concat([node, sibling]) : concat([sibling, node])),
    keccak256(encodePacked(["address"], [account])),
  );
}

/** Every listed address once, with the pools it appears in. */
export const listedWallets: { account: Address; pools: ClaimPool[] }[] = (() => {
  const wallets = new Map<string, { account: Address; pools: ClaimPool[] }>();
  for (const pool of ["individual", "organisation"] as const) {
    for (const { account } of list(pool).entries) {
      const known = wallets.get(account.toLowerCase());
      if (known) known.pools.push(pool);
      else wallets.set(account.toLowerCase(), { account, pools: [pool] });
    }
  }
  return [...wallets.values()];
})();
