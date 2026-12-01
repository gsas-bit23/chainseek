/**
 * Shared Node.js helper for ChainSeek SeekerPool (depth-20 Poseidon incremental Merkle tree + Groth16).
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeAbiParameters, keccak256, stringToBytes, getAddress } from "viem";
import { poseidon1, poseidon2 } from "poseidon-lite";
import * as snarkjs from "snarkjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

export const POOL_LEVELS = 20;
export const SNARK_SCALAR_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;
export const ZERO_VALUE =
  BigInt(keccak256(stringToBytes("chainseek-seeker-pool-v1"))) % SNARK_SCALAR_FIELD;
export const ACTION_JOIN = 1;
export const ACTION_WITHDRAW = 2;

export const DEFAULT_WASM_PATH = resolve(ROOT, "web/public/zk/seeker_pool.wasm");
export const DEFAULT_ZKEY_PATH = resolve(ROOT, "web/public/zk/seeker_pool_final.zkey");
export const DEFAULT_VKEY_PATH = resolve(ROOT, "web/public/zk/seeker_pool_vkey.json");

let cachedZeros = null;
export function getZeroHashes() {
  if (cachedZeros) return cachedZeros;
  const zeros = [ZERO_VALUE];
  for (let i = 1; i <= POOL_LEVELS; i++) {
    zeros.push(poseidon2([zeros[i - 1], zeros[i - 1]]));
  }
  cachedZeros = zeros;
  return zeros;
}

function randomFieldElement() {
  // 31 random bytes = 248 bits, always strictly < SNARK_SCALAR_FIELD (254 bits) and non-zero.
  let v = 0n;
  while (v === 0n) {
    v = BigInt("0x" + randomBytes(31).toString("hex"));
  }
  return v;
}

export function createPoolNote(nullifier = randomFieldElement(), secret = randomFieldElement()) {
  const n = BigInt(nullifier);
  const s = BigInt(secret);
  const commitment = poseidon2([n, s]);
  const nullifierHash = poseidon1([n]);
  return { nullifier: n, secret: s, commitment, nullifierHash };
}

export function computeJoinActionHash(chainId, poolAddress, roundId, identityCommitment) {
  const encoded = encodeAbiParameters(
    [
      { type: "uint256" },
      { type: "address" },
      { type: "uint8" },
      { type: "uint256" },
      { type: "uint256" },
    ],
    [BigInt(chainId), getAddress(poolAddress), ACTION_JOIN, BigInt(roundId), BigInt(identityCommitment)]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

export function computeWithdrawActionHash(chainId, poolAddress, recipient) {
  const encoded = encodeAbiParameters(
    [{ type: "uint256" }, { type: "address" }, { type: "uint8" }, { type: "address" }],
    [BigInt(chainId), getAddress(poolAddress), ACTION_WITHDRAW, getAddress(recipient)]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

/**
 * Computes the depth-20 Merkle root and Merkle path for `leafIndex` given the ordered list of deposited commitments.
 */
export function buildPoolMerkleProof(commitments, leafIndex) {
  const zeros = getZeroHashes();
  if (leafIndex < 0 || leafIndex >= commitments.length) {
    throw new Error(`Invalid leafIndex ${leafIndex} for ${commitments.length} commitments`);
  }

  let levelNodes = commitments.map((c) => BigInt(c));
  const pathElements = [];
  const pathIndices = [];
  let idx = leafIndex;

  for (let level = 0; level < POOL_LEVELS; level++) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1;
    const sibling = siblingIdx < levelNodes.length ? levelNodes[siblingIdx] : zeros[level];

    pathIndices.push(isRight ? 1 : 0);
    pathElements.push(sibling);

    const nextLevel = [];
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

/**
 * Formats snarkjs groth16 proof to Solidity SeekerPool.SpendProof struct
 * (note G2 coordinate ordering in pi_b matches snarkjs exportSolidityCallData).
 */
export function formatSolidityProof(proof) {
  return {
    pA: [BigInt(proof.pi_a[0]), BigInt(proof.pi_a[1])],
    pB: [
      [BigInt(proof.pi_b[0][1]), BigInt(proof.pi_b[0][0])],
      [BigInt(proof.pi_b[1][1]), BigInt(proof.pi_b[1][0])],
    ],
    pC: [BigInt(proof.pi_c[0]), BigInt(proof.pi_c[1])],
  };
}

export function formatJsonProof(solProof) {
  return {
    pA: solProof.pA.map(String),
    pB: solProof.pB.map((pair) => pair.map(String)),
    pC: solProof.pC.map(String),
  };
}

export async function provePoolSpend({
  note,
  commitments,
  leafIndex,
  actionHash,
  wasmPath = DEFAULT_WASM_PATH,
  zkeyPath = DEFAULT_ZKEY_PATH,
  vkeyPath = DEFAULT_VKEY_PATH,
}) {
  const { root, pathElements, pathIndices } = buildPoolMerkleProof(commitments, leafIndex);
  const input = {
    root: root.toString(),
    nullifierHash: note.nullifierHash.toString(),
    actionHash: BigInt(actionHash).toString(),
    nullifier: note.nullifier.toString(),
    secret: note.secret.toString(),
    pathElements: pathElements.map((x) => x.toString()),
    pathIndices: pathIndices.map((x) => x.toString()),
  };

  const t0 = Date.now();
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, wasmPath, zkeyPath);
  const proveMs = Date.now() - t0;

  const vkey = JSON.parse(readFileSync(vkeyPath, "utf8"));
  const verified = await snarkjs.groth16.verify(vkey, publicSignals, proof);
  if (!verified) throw new Error("Local SeekerPool Groth16 proof verification failed");

  return {
    root,
    nullifierHash: note.nullifierHash,
    actionHash: BigInt(actionHash),
    solProof: formatSolidityProof(proof),
    publicSignals,
    proveMs,
    verified,
  };
}
