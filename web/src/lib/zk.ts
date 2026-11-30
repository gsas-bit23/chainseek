import { encodeAbiParameters, keccak256, toHex } from "viem";
import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof, type SemaphoreProof } from "@semaphore-protocol/proof";

export interface LocalIdentityState {
  exported: string;
  commitment: string;
}

export interface SealedBetReceipt {
  roundId: number;
  chainIdx: number;
  salt: `0x${string}`;
  recipient: `0x${string}`;
  sealedMessage: string;
  nullifier?: string;
  merkleTreeRoot?: string;
  merkleTreeDepth?: number;
  proveMs?: number;
  verifiedOffchain?: boolean;
  zkMode: boolean;
  proof?: SemaphoreProof;
}

export function createFreshIdentity(secret?: string): LocalIdentityState {
  const id = secret ? new Identity(secret) : new Identity();
  return {
    exported: id.export(),
    commitment: id.commitment.toString(),
  };
}

export function importIdentity(exported: string): Identity {
  return Identity.import(exported);
}

export function generateRandomSalt(): `0x${string}` {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Matches ChainSeekGame.computeSealedMessage(uint8 chainIdx, bytes32 salt, address recipient)
 * Shift right by 8 bits guarantees a BN254-safe 248-bit scalar field element.
 */
export function computeSealedMessage(
  chainIdx: number,
  salt: `0x${string}`,
  recipient: `0x${string}`
): bigint {
  const encoded = encodeAbiParameters(
    [{ type: "uint8" }, { type: "bytes32" }, { type: "address" }],
    [chainIdx, salt, recipient]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

export async function generateBrowserSemaphoreProof(params: {
  exportedIdentity: string;
  groupCommitments: bigint[];
  roundId: bigint;
  chainIdx: number;
  salt: `0x${string}`;
  recipient: `0x${string}`;
}): Promise<{
  proof: SemaphoreProof;
  sealedMessage: bigint;
  proveMs: number;
  verified: boolean;
}> {
  const identity = Identity.import(params.exportedIdentity);
  const group = new Group(params.groupCommitments);
  const sealedMessage = computeSealedMessage(params.chainIdx, params.salt, params.recipient);

  const t0 = performance.now();
  const proof = await generateProof(identity, group, sealedMessage, params.roundId);
  const verified = await verifyProof(proof);
  const proveMs = Math.round(performance.now() - t0);

  return { proof, sealedMessage, proveMs, verified };
}
