import { encodeAbiParameters, getAddress, keccak256, stringToBytes, toHex } from "viem";
import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof, type SemaphoreProof } from "@semaphore-protocol/proof";
import { poseidon1, poseidon2 } from "poseidon-lite";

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

// ---------------------------------------------------------------------------------------------
// Shielded SeekerPool Note & Groth16 Spend Proof Helpers (independent of Semaphore v4 identity)
// ---------------------------------------------------------------------------------------------

export const POOL_LEVELS = 20;
export const SNARK_SCALAR_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;
export const POOL_ZERO_VALUE =
  BigInt(keccak256(stringToBytes("chainseek-seeker-pool-v1"))) % SNARK_SCALAR_FIELD;
export const POOL_ACTION_JOIN = 1;
export const POOL_ACTION_WITHDRAW = 2;

export interface PoolNoteSecret {
  /** Random 248-bit field element (decimal string). Never sent on-chain. */
  nullifier: string;
  /** Random 248-bit field element (decimal string). Never sent on-chain. */
  secret: string;
  /** Poseidon2(nullifier, secret) — deposited on-chain into SeekerPool. */
  commitment: string;
  /** Poseidon1(nullifier) — revealed only on spend to prevent double-spends. */
  nullifierHash: string;
}

export interface PoolSolidityProof {
  pA: [string, string];
  pB: [[string, string], [string, string]];
  pC: [string, string];
}

let cachedPoolZeros: bigint[] | null = null;
function getPoolZeros(): bigint[] {
  if (cachedPoolZeros) return cachedPoolZeros;
  const zeros: bigint[] = [POOL_ZERO_VALUE];
  for (let i = 1; i <= POOL_LEVELS; i++) {
    zeros.push(poseidon2([zeros[i - 1], zeros[i - 1]]));
  }
  cachedPoolZeros = zeros;
  return zeros;
}

function randomFieldElement(): bigint {
  let v = 0n;
  const bytes = new Uint8Array(31);
  while (v === 0n) {
    crypto.getRandomValues(bytes);
    v = BigInt(toHex(bytes));
  }
  return v;
}

/** Creates a fresh shielded SeekerPool note completely independent of any Semaphore v4 identity. */
export function createPoolNote(): PoolNoteSecret {
  const nullifier = randomFieldElement();
  const secret = randomFieldElement();
  const commitment = poseidon2([nullifier, secret]);
  const nullifierHash = poseidon1([nullifier]);
  return {
    nullifier: nullifier.toString(),
    secret: secret.toString(),
    commitment: commitment.toString(),
    nullifierHash: nullifierHash.toString(),
  };
}

export function computePoolJoinActionHash(
  chainId: number,
  poolAddress: string,
  roundId: bigint,
  identityCommitment: bigint
): bigint {
  const encoded = encodeAbiParameters(
    [
      { type: "uint256" },
      { type: "address" },
      { type: "uint8" },
      { type: "uint256" },
      { type: "uint256" },
    ],
    [BigInt(chainId), getAddress(poolAddress), POOL_ACTION_JOIN, roundId, identityCommitment]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

export function computePoolWithdrawActionHash(
  chainId: number,
  poolAddress: string,
  recipient: string
): bigint {
  const encoded = encodeAbiParameters(
    [{ type: "uint256" }, { type: "address" }, { type: "uint8" }, { type: "address" }],
    [BigInt(chainId), getAddress(poolAddress), POOL_ACTION_WITHDRAW, getAddress(recipient)]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

export function buildPoolMerkleProof(
  commitments: bigint[],
  leafIndex: number
): { root: bigint; pathElements: bigint[]; pathIndices: number[] } {
  const zeros = getPoolZeros();
  if (leafIndex < 0 || leafIndex >= commitments.length) {
    throw new Error(`Note leaf index ${leafIndex} not found in pool commitments (${commitments.length} leaves).`);
  }

  let levelNodes = commitments.slice();
  const pathElements: bigint[] = [];
  const pathIndices: number[] = [];
  let idx = leafIndex;

  for (let level = 0; level < POOL_LEVELS; level++) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1;
    const sibling = siblingIdx < levelNodes.length ? levelNodes[siblingIdx] : zeros[level];

    pathIndices.push(isRight ? 1 : 0);
    pathElements.push(sibling);

    const nextLevel: bigint[] = [];
    for (let i = 0; i < levelNodes.length; i += 2) {
      const left = levelNodes[i];
      const right = i + 1 < levelNodes.length ? levelNodes[i + 1] : zeros[level];
      nextLevel.push(poseidon2([left, right]));
    }
    levelNodes = nextLevel;
    idx = Math.floor(idx / 2);
  }

  const root = levelNodes.length > 0 ? levelNodes[0] : zeros[POOL_LEVELS];
  return { root, pathElements, pathIndices };
}

let cachedPoolVkey: unknown = null;

/**
 * Lazily loads snarkjs + circuit artifacts (/zk/seeker_pool.wasm, /zk/seeker_pool_final.zkey)
 * and generates + verifies a Groth16 spend proof in-browser.
 */
export async function generateBrowserPoolSpendProof(params: {
  note: PoolNoteSecret;
  commitments: bigint[];
  leafIndex: number;
  actionHash: bigint;
}): Promise<{
  proof: PoolSolidityProof;
  root: bigint;
  nullifierHash: bigint;
  actionHash: bigint;
  proveMs: number;
  verified: boolean;
}> {
  const { root, pathElements, pathIndices } = buildPoolMerkleProof(params.commitments, params.leafIndex);
  const input = {
    root: root.toString(),
    nullifierHash: params.note.nullifierHash,
    actionHash: params.actionHash.toString(),
    nullifier: params.note.nullifier,
    secret: params.note.secret,
    pathElements: pathElements.map((x) => x.toString()),
    pathIndices: pathIndices.map((x) => x.toString()),
  };

  const snarkjs = await import("snarkjs");
  const t0 = performance.now();
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    input,
    "/zk/seeker_pool.wasm",
    "/zk/seeker_pool_final.zkey"
  );
  if (!cachedPoolVkey) {
    const res = await fetch("/zk/seeker_pool_vkey.json");
    if (!res.ok) throw new Error("Failed to load SeekerPool verification key.");
    cachedPoolVkey = await res.json();
  }
  const verified = await snarkjs.groth16.verify(cachedPoolVkey, publicSignals, proof);
  const proveMs = Math.round(performance.now() - t0);

  return {
    proof: {
      pA: [proof.pi_a[0], proof.pi_a[1]],
      pB: [
        [proof.pi_b[0][1], proof.pi_b[0][0]],
        [proof.pi_b[1][1], proof.pi_b[1][0]],
      ],
      pC: [proof.pi_c[0], proof.pi_c[1]],
    },
    root,
    nullifierHash: BigInt(params.note.nullifierHash),
    actionHash: params.actionHash,
    proveMs,
    verified,
  };
}
