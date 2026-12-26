import { parseAbi } from "viem";

export const homecomingAbi = parseAbi([
  "function individualsMerkleRoot() view returns (bytes32)",
  "function orgsMerkleRoot() view returns (bytes32)",
  "function registry() view returns (address)",
  "function claimedIndividual(address account) view returns (bool)",
  "function claimedOrg(address account) view returns (bool)",
  "function claimedIndividuals() view returns (uint256)",
  "function claimedOrgs() view returns (uint256)",
  "function zerothAllocated() view returns (uint256)",
  "function totalSeatsIssued() view returns (uint256)",
  "function claimIndividual(bytes32[] proof) returns (uint256 seatId)",
  "function claimOrg(bytes32[] proof) returns (uint256 seatId)",
  "event SeatClaimed(address indexed account, uint256 indexed seatId, uint8 indexed pool)",
  "error PoolFull()",
  "error AlreadyClaimed()",
  "error InvalidProof()",
  "error SeatLimitReached()",
]);

export const registryAbi = parseAbi([
  "function minter() view returns (address)",
  "function totalSeatsIssued() view returns (uint256)",
  "function exitedSeats() view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function ownerOf(uint256 seatId) view returns (address)",
  "function poolOf(uint256 seatId) view returns (uint8)",
  "function pointerCount(uint256 seatId) view returns (uint256)",
  "function pointers(uint256 seatId, uint256 index) view returns (string)",
  "function tokenURI(uint256 seatId) view returns (string)",
  "function anchorPointer(uint256 seatId, string pointer)",
  "function exitSeat(uint256 seatId)",
  "event PointerAnchored(uint256 indexed seatId, address indexed holder, string pointer)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "error OnlySeatHolder()",
  "error PointerTooLong()",
  "error ERC721NonexistentToken(uint256 tokenId)",
]);

export const multicallAbi = parseAbi(["function getBlockNumber() view returns (uint256)"]);
