import { sha256, stringToBytes, type Address, type Hex } from "viem";
import { HOMECOMING, REGISTRY, sepolia } from "../config";

export type SeatMetadata = { name: string; image: string; pool: string; anchors: number; latestPointerKeccak256: string };

const JSON_PREFIX = "data:application/json;utf8,";
const SVG_PREFIX = "data:image/svg+xml;base64,";

/** tokenURI is plain UTF-8 JSON around one Base64 SVG. Anything else is refused rather than rendered. */
export function parseTokenUri(tokenUri: string): SeatMetadata {
  if (!tokenUri.startsWith(JSON_PREFIX)) throw new Error("Unexpected tokenURI format");
  const json = JSON.parse(tokenUri.slice(JSON_PREFIX.length)) as {
    name: string;
    image: string;
    latestPointerKeccak256: string;
    attributes: { trait_type: string; value: string | number }[];
  };
  if (!json.image?.startsWith(SVG_PREFIX)) throw new Error("Unexpected seat image format");
  const trait = (name: string) => json.attributes.find((item) => item.trait_type === name)?.value;
  return {
    name: json.name,
    image: json.image,
    pool: String(trait("Pool") ?? ""),
    anchors: Number(trait("Anchors") ?? 0),
    latestPointerKeccak256: json.latestPointerKeccak256,
  };
}

export const svgBytes = (image: string) => Uint8Array.from(atob(image.slice(SVG_PREFIX.length)), (char) => char.charCodeAt(0));

export type Receipt = { fileName: string; text: string; recordHash: string; svgHash: string };

const bare = (hash: Hex) => hash.slice(2);

/**
 * The record holds only seat state, never a block number or a clock, so the same seat state always
 * gives the same bytes and the same SHA-256. `shasum -a 256` on the download reproduces it.
 */
export function buildReceipt(seat: { seatId: number; holder: Address; tokenUri: string; pointers: readonly string[] }): Receipt {
  const meta = parseTokenUri(seat.tokenUri);
  const record = {
    schema: "dat-homecoming-seat-receipt/1",
    chainId: sepolia.id,
    homecoming: HOMECOMING,
    registry: REGISTRY,
    seatId: seat.seatId,
    holder: seat.holder,
    pool: meta.pool,
    anchors: meta.anchors,
    latestPointer: seat.pointers.at(-1) ?? null,
    tokenURI: seat.tokenUri,
  };
  const text = `${JSON.stringify(record, null, 2)}\n`;
  return {
    fileName: `dat-seat-${seat.seatId}.json`,
    text,
    recordHash: bare(sha256(stringToBytes(text))),
    svgHash: bare(sha256(svgBytes(meta.image))),
  };
}

export const byteLength = (text: string) => new TextEncoder().encode(text).length;
