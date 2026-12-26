import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Address } from "viem";
import { describe, expect, it } from "vitest";
import { embeddedRoot, findProof, listedWallets, proofFile, proofRoot } from "../src/lib/proofs";
import { buildReceipt, byteLength, parseTokenUri, svgBytes } from "../src/lib/receipt";

const HOLDER = "0x293a101C65A367263141E0F354f1c6fCD190CEf3" as Address;
const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
const tokenUri = `data:application/json;utf8,{"name":"Sovereign Seat 61","description":"A soulbound D@ seat.","attributes":[{"trait_type":"Pool","value":"Individual"},{"trait_type":"Anchors","value":1}],"latestPointerKeccak256":"0xabc","image":"data:image/svg+xml;base64,${btoa(svg)}"}`;

describe("embedded proofs", () => {
  it("is the launch repository's file, byte for byte", () => {
    const digest = createHash("sha256").update(readFileSync("src/data/sepolia.json")).digest("hex");
    expect(digest).toBe("c377566ac3b808f3fcd1a9da25a874226d8f13719cf2769c52d5222a12d3b67b");
  });
  it("resolves every entry to its own root and never to the other pool's", () => {
    for (const [pool, list] of [["individual", proofFile.individuals], ["organisation", proofFile.orgs]] as const) {
      expect(list.entries).toHaveLength(4);
      for (const entry of list.entries) {
        expect(proofRoot(entry.account, entry.proof)).toBe(embeddedRoot(pool));
        expect(proofRoot(entry.account, entry.proof)).not.toBe(embeddedRoot(pool === "individual" ? "organisation" : "individual"));
      }
    }
  });
  it("matches addresses in any case and leaves strangers out", () => {
    expect(findProof("individual", HOLDER.toLowerCase() as Address)).toHaveLength(2);
    expect(findProof("organisation", HOLDER)).toHaveLength(2);
    expect(findProof("individual", "0x000000000000000000000000000000000000bEEF")).toBeUndefined();
    expect(listedWallets).toHaveLength(7);
    expect(listedWallets[0]!.pools).toEqual(["individual", "organisation"]);
  });
});

describe("receipt", () => {
  const seat = { seatId: 61, holder: HOLDER, tokenUri, pointers: ["did:plc:one", "ein:two"] };
  it("hashes exactly the bytes that download", () => {
    const receipt = buildReceipt(seat);
    expect(receipt.recordHash).toBe(createHash("sha256").update(receipt.text).digest("hex"));
    expect(receipt.svgHash).toBe(createHash("sha256").update(svg).digest("hex"));
    expect(JSON.parse(receipt.text)).toMatchObject({ seatId: 61, pool: "Individual", latestPointer: "ein:two", tokenURI: tokenUri });
  });
  it("is stable for one state and changes with the next", () => {
    expect(buildReceipt(seat).recordHash).toBe(buildReceipt({ ...seat }).recordHash);
    expect(buildReceipt({ ...seat, pointers: ["did:plc:one"] }).recordHash).not.toBe(buildReceipt(seat).recordHash);
  });
  it("refuses metadata that is not JSON around a Base64 SVG", () => {
    expect(() => parseTokenUri("https://example.com/1.json")).toThrow();
    expect(() => parseTokenUri(tokenUri.replace("data:image/svg+xml;base64,", "https://example.com/"))).toThrow();
    expect(new TextDecoder().decode(svgBytes(parseTokenUri(tokenUri).image))).toBe(svg);
  });
  it("counts pointer length in bytes, not characters", () => {
    expect(byteLength("ein:é")).toBe(6);
    expect(byteLength("🌱")).toBe(4);
  });
});
