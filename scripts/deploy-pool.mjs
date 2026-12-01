#!/usr/bin/env node
/**
 * Deploys SeekerPoolVerifier + SeekerPool on Base Sepolia (84532) against the live v2 ChainSeekGame
 * and canonical PoseidonT3, verifies all on-chain invariants (including depth-20 empty root parity),
 * and records addresses + deploy txs in deployments/testnet.json.
 *
 * Loads PRIVATE_KEY strictly in-process from /workspace/hackathon-notes/chainseek-wallet.env (never printed).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, formatEther, parseEther, getAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { getZeroHashes } from "./pool-prover.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const POSEIDON_T3_BASE_SEPOLIA = "0xB43122Ecb241DD50062641f089876679fd06599a";
const DENOMINATION = parseEther("0.0005");

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const content = readFileSync(envFile, "utf8");
  const match = content.match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

function loadArtifact(file, name) {
  const j = JSON.parse(readFileSync(resolve(ROOT, "contracts/out", file, `${name}.json`), "utf8"));
  return { abi: j.abi, bytecode: j.bytecode.object };
}

async function main() {
  const depPath = resolve(ROOT, "deployments/testnet.json");
  const dep = JSON.parse(readFileSync(depPath, "utf8"));
  const gameAddr = getAddress(dep.networks.baseSepolia.chainSeekGame);

  const account = privateKeyToAccount(loadPrivateKey());
  const rpc = process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org";
  const pub = createPublicClient({ chain: baseSepolia, transport: http(rpc) });
  const wal = createWalletClient({ account, chain: baseSepolia, transport: http(rpc) });

  const balBefore = await pub.getBalance({ address: account.address });
  console.log(`Deployer: ${account.address} (Base Sepolia balance: ${formatEther(balBefore)} ETH)`);
  console.log(`Target live ChainSeekGame: ${gameAddr}`);
  console.log(`Canonical PoseidonT3:      ${POSEIDON_T3_BASE_SEPOLIA}`);

  const verifierArt = loadArtifact("SeekerPoolVerifier.sol", "SeekerPoolVerifier");
  const poolArt = loadArtifact("SeekerPool.sol", "SeekerPool");

  console.log("\n[1/2] Deploying SeekerPoolVerifier on Base Sepolia...");
  const verifierTx = await wal.deployContract({
    abi: verifierArt.abi,
    bytecode: verifierArt.bytecode,
    args: [],
  });
  const verifierRec = await pub.waitForTransactionReceipt({ hash: verifierTx });
  if (verifierRec.status !== "success" || !verifierRec.contractAddress) {
    throw new Error(`SeekerPoolVerifier deploy failed: ${verifierTx}`);
  }
  const verifierAddr = getAddress(verifierRec.contractAddress);
  console.log(`  SeekerPoolVerifier: ${verifierAddr} (gas=${verifierRec.gasUsed}, tx=${verifierTx})`);

  console.log("\n[2/2] Deploying SeekerPool on Base Sepolia...");
  const poolTx = await wal.deployContract({
    abi: poolArt.abi,
    bytecode: poolArt.bytecode,
    args: [verifierAddr, gameAddr, POSEIDON_T3_BASE_SEPOLIA, DENOMINATION],
  });
  const poolRec = await pub.waitForTransactionReceipt({ hash: poolTx });
  if (poolRec.status !== "success" || !poolRec.contractAddress) {
    throw new Error(`SeekerPool deploy failed: ${poolTx}`);
  }
  const poolAddr = getAddress(poolRec.contractAddress);
  console.log(`  SeekerPool:         ${poolAddr} (gas=${poolRec.gasUsed}, block=${poolRec.blockNumber}, tx=${poolTx})`);

  // Verify on-chain invariants against off-chain depth-20 Poseidon zero tree
  const [onVerifier, onGame, onHasher, onDenom, onLevels, onEmptyRoot] = await Promise.all([
    pub.readContract({ address: poolAddr, abi: poolArt.abi, functionName: "VERIFIER" }),
    pub.readContract({ address: poolAddr, abi: poolArt.abi, functionName: "GAME" }),
    pub.readContract({ address: poolAddr, abi: poolArt.abi, functionName: "HASHER" }),
    pub.readContract({ address: poolAddr, abi: poolArt.abi, functionName: "DENOMINATION" }),
    pub.readContract({ address: poolAddr, abi: poolArt.abi, functionName: "LEVELS" }),
    pub.readContract({ address: poolAddr, abi: poolArt.abi, functionName: "getLastRoot" }),
  ]);

  const expectedEmptyRoot = getZeroHashes()[20];
  if (getAddress(onVerifier) !== verifierAddr) throw new Error("VERIFIER mismatch");
  if (getAddress(onGame) !== gameAddr) throw new Error("GAME mismatch");
  if (getAddress(onHasher) !== POSEIDON_T3_BASE_SEPOLIA) throw new Error("HASHER mismatch");
  if (onDenom !== DENOMINATION) throw new Error("DENOMINATION mismatch");
  if (Number(onLevels) !== 20) throw new Error("LEVELS mismatch");
  if (onEmptyRoot !== expectedEmptyRoot) {
    throw new Error(`Empty Merkle root mismatch! on-chain=${onEmptyRoot} off-chain=${expectedEmptyRoot}`);
  }
  console.log(`\n✓ All on-chain invariants verified! Empty depth-20 Poseidon root matches: ${onEmptyRoot}`);

  const balAfter = await pub.getBalance({ address: account.address });
  console.log(`Deploy cost: ${formatEther(balBefore - balAfter)} ETH | Remaining: ${formatEther(balAfter)} ETH`);

  // Update deployments/testnet.json (preserve all v2 and legacyV1 fields)
  dep.networks.baseSepolia.poseidonT3 = POSEIDON_T3_BASE_SEPOLIA;
  dep.networks.baseSepolia.seekerPoolVerifier = verifierAddr;
  dep.networks.baseSepolia.seekerPool = poolAddr;
  dep.deployTxs.seekerPoolVerifier = verifierTx;
  dep.deployTxs.seekerPool = poolTx;
  dep.seekerPool = {
    address: poolAddr,
    verifier: verifierAddr,
    hasher: POSEIDON_T3_BASE_SEPOLIA,
    game: gameAddr,
    denominationEth: "0.0005",
    merkleDepth: 20,
    rootHistorySize: 100,
    deployBlock: Number(poolRec.blockNumber),
    deployedAt: new Date().toISOString(),
    deployTx: poolTx,
    verifierDeployTx: verifierTx,
    circuit: {
      name: "SeekerPoolSpend(20)",
      constraints: 5314,
      publicInputs: ["root", "nullifierHash", "actionHash"],
      phase1Ptau: "powersOfTau28_hez_final_14.ptau",
      phase1PtauBlake2b512:
        "eeefbcf7c3803b523c94112023c7ff89558f9b8e0cf5d6cdcba3ade60f168af4a181c9c21774b94fbae6c90411995f7d854d02ebd93fb66043dbb06f17a831c1",
      phase1PtauSha256: "489be9e5ac65d524f7b1685baac8a183c6e77924fdb73d2b8105e335f277895d",
      phase2BeaconBlockBaseSepolia: 65832690,
      phase2BeaconHash: "0xa38abfe543271f5b186bbaee492c72950af1e1379b24c339ea8c397e63f63110",
      wasmSha256: "f3e807250494324a0975ccf7007c64150e5e91092e32f4ce9570626310e46360",
      zkeySha256: "060d4140f65ed5e655646bad052493ab151883263da70071e828ec3a919f7a0d",
      vkeySha256: "20eb2a6a76198391e3e2f5f317faf553ba5f19fffa6744c621db9be10cf1b7b8",
    },
    keepsV2GameAndRsc: true,
    keepsV2Reason:
      "Live v2 ChainSeekGame.joinRound(roundId, identityCommitment) is external payable, requires fixed immutable defaultBetAmount (0.0005 ETH, no setter), and never checks or logs msg.sender. SeekerPool forwards ETH directly to ChainSeekGame.joinRound after Groth16 verification, preserving the immutable v2 Game/RSC/3-Vault stack and historical rounds v2-1..v2-3 without any soundness or immutability hole.",
  };
  dep.relayer.poolAddress = poolAddr;
  dep.relayer.relays = ["poolJoinRound", "poolWithdraw", "submitSealedBet", "revealWinningBet", "claimPayout"];

  writeFileSync(depPath, JSON.stringify(dep, null, 2) + "\n");
  console.log(`\nUpdated ${depPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
