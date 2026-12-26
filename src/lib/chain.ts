import { getConnection } from "wagmi/actions";
import {
  BaseError, ContractFunctionRevertedError, InsufficientFundsError, UserRejectedRequestError,
  createPublicClient, custom, http, type Address, type EIP1193Provider, type Hex, type PublicClient,
} from "viem";
import { homecomingAbi, multicallAbi, registryAbi } from "../abi";
import { HOMECOMING, PUBLIC_RPC_URL, REGISTRY, sepolia, wagmiConfig } from "../config";

export type ReadSource = "wallet" | "publicnode";

export const publicClient: PublicClient = createPublicClient({
  chain: sepolia,
  transport: http(PUBLIC_RPC_URL, { timeout: 12_000, retryCount: 2 }),
});

async function walletClient(): Promise<PublicClient | undefined> {
  const { connector, chainId, status } = getConnection(wagmiConfig);
  if (status !== "connected" || chainId !== sepolia.id || typeof connector?.getProvider !== "function") return undefined;
  const provider = (await connector.getProvider()) as EIP1193Provider | undefined;
  return provider && createPublicClient({ chain: sepolia, transport: custom(provider, { retryCount: 0 }) });
}

const within = <T,>(ms: number, work: Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The wallet RPC did not answer in time")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });

/** The connected wallet's own RPC first; the public node when there is none or it fails. */
async function read<T>(work: (client: PublicClient) => Promise<T>): Promise<T & { source: ReadSource }> {
  const wallet = await walletClient().catch(() => undefined);
  if (wallet) {
    try {
      return { ...(await within(6_000, work(wallet))), source: "wallet" };
    } catch {
      // Fall through to the public node.
    }
  }
  return { ...(await work(publicClient)), source: "publicnode" };
}

const homecoming = { address: HOMECOMING, abi: homecomingAbi } as const;
const registry = { address: REGISTRY, abi: registryAbi } as const;
const blockNumber = { address: sepolia.contracts.multicall3.address, abi: multicallAbi, functionName: "getBlockNumber" } as const;

/** One eth_call through Multicall3, so every number belongs to the same block. */
export const readTotals = () =>
  read(async (client) => {
    const [block, individuals, zeroth, organisations, issued, individualsRoot, orgsRoot, boundRegistry, registryIssued, exited, supply, minter] =
      await client.multicall({
        allowFailure: false,
        batchSize: 0,
        contracts: [
          blockNumber,
          { ...homecoming, functionName: "claimedIndividuals" },
          { ...homecoming, functionName: "zerothAllocated" },
          { ...homecoming, functionName: "claimedOrgs" },
          { ...homecoming, functionName: "totalSeatsIssued" },
          { ...homecoming, functionName: "individualsMerkleRoot" },
          { ...homecoming, functionName: "orgsMerkleRoot" },
          { ...homecoming, functionName: "registry" },
          { ...registry, functionName: "totalSeatsIssued" },
          { ...registry, functionName: "exitedSeats" },
          { ...registry, functionName: "totalSupply" },
          { ...registry, functionName: "minter" },
        ],
      });
    return {
      block: Number(block),
      individuals: Number(individuals),
      zeroth: Number(zeroth),
      organisations: Number(organisations),
      issued: Number(issued),
      individualsRoot,
      orgsRoot,
      boundRegistry,
      registryIssued: Number(registryIssued),
      exited: Number(exited),
      supply: Number(supply),
      minter,
    };
  });
export type Totals = Awaited<ReturnType<typeof readTotals>>;

/** The registry is not enumerable, so ask ownerOf for every issued seat. An exited seat has no owner. */
export const readHolders = (issued: number) =>
  read(async (client) => {
    const results = await client.multicall({
      batchSize: 18_000, // about 500 seats per call
      contracts: Array.from({ length: issued }, (_, index) => ({ ...registry, functionName: "ownerOf", args: [BigInt(index + 1)] }) as const),
    });
    const holders = results.map((result) => {
      if (result.status === "success") return result.result as Address;
      if (revertName(result.error) === "ERC721NonexistentToken") return null;
      throw result.error;
    });
    return { holders };
  });

export const readAccount = (account: Address) =>
  read(async (client) => {
    const [individual, organisation] = await client.multicall({
      allowFailure: false,
      contracts: [
        { ...homecoming, functionName: "claimedIndividual", args: [account] },
        { ...homecoming, functionName: "claimedOrg", args: [account] },
      ],
    });
    return { individual, organisation };
  });

const POINTERS_SHOWN = 5;

export const readSeat = (seatId: number) =>
  read(async (client) => {
    const id = BigInt(seatId);
    const [holder, tokenUri, count] = await client.multicall({
      batchSize: 0,
      contracts: [
        { ...registry, functionName: "ownerOf", args: [id] },
        { ...registry, functionName: "tokenURI", args: [id] },
        { ...registry, functionName: "pointerCount", args: [id] },
      ],
    });
    if (count.status === "failure") throw count.error;
    const total = Number(count.result);
    const first = Math.max(0, total - POINTERS_SHOWN);
    const pointers = total
      ? await client.multicall({
          allowFailure: false,
          contracts: Array.from({ length: total - first }, (_, index) =>
            ({ ...registry, functionName: "pointers", args: [id, BigInt(first + index)] }) as const),
        })
      : [];
    const history = { pointers: pointers as string[], pointerCount: total, firstPointer: first };
    if (holder.status === "failure") {
      if (revertName(holder.error) !== "ERC721NonexistentToken") throw holder.error;
      return { ...history, exited: true as const };
    }
    if (tokenUri.status === "failure") throw tokenUri.error;
    return { ...history, exited: false as const, holder: holder.result, tokenUri: tokenUri.result };
  });
export type Seat = Awaited<ReturnType<typeof readSeat>>;

export type SeatCall =
  | { address: typeof HOMECOMING; functionName: "claimIndividual" | "claimOrg"; args: [Hex[]] }
  | { address: typeof REGISTRY; functionName: "anchorPointer"; args: [bigint, string] }
  | { address: typeof REGISTRY; functionName: "exitSeat"; args: [bigint] };

const abiOf = (call: SeatCall) => (call.address === HOMECOMING ? homecomingAbi : registryAbi);

/** Dry run before the wallet opens, so a call that would revert says why instead of costing gas. */
export const simulate = (call: SeatCall, account: Address) =>
  read(async (client) => {
    await client.simulateContract({ address: call.address, abi: abiOf(call), functionName: call.functionName, args: call.args, account } as never);
    return {};
  });

export const writeRequest = (call: SeatCall, account: Address) =>
  ({ address: call.address, abi: abiOf(call), functionName: call.functionName, args: call.args, account, chainId: sepolia.id }) as never;

export function revertName(error: unknown): string | undefined {
  if (!(error instanceof BaseError)) return undefined;
  const revert = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError ? (revert.data?.errorName ?? "reverted") : undefined;
}

const REVERTS: Record<string, string> = {
  AlreadyClaimed: "This address has already claimed from this pool. Each address gets one seat per pool.",
  InvalidProof: "The contract did not accept this proof. Connect the wallet whose address is on the list.",
  PoolFull: "This pool has no open seats left.",
  OnlySeatHolder: "Only the current holder can do this. Connect the wallet that holds the seat.",
  PointerTooLong: "Shorten the pointer to 256 bytes or fewer.",
  ERC721NonexistentToken: "This seat has exited, so it can no longer be changed.",
};

export function explain(error: unknown): string {
  const name = revertName(error);
  if (name) return REVERTS[name] ?? "The contract rejected this call. Refresh the live counts and try again.";
  const text = error instanceof Error ? error.message : "";
  if (error instanceof BaseError && error.walk((cause) => cause instanceof UserRejectedRequestError)) return "Declined in your wallet. Nothing was sent.";
  if (/user rejected|user denied|request rejected/i.test(text)) return "Declined in your wallet. Nothing was sent.";
  if ((error instanceof BaseError && error.walk((cause) => cause instanceof InsufficientFundsError)) || /insufficient funds/i.test(text))
    return "This wallet needs Sepolia test ETH to pay for gas. Add some and try again.";
  return "Unable to complete the request. Check your connection and wallet, then try again.";
}
