#!/usr/bin/env node
/**
 * ChainSeek — Live Testnet Full-Loop Demo Runner (for Video & Submission Hashes)
 *
 * Runs ONE full real cross-chain loop against deployed Base Sepolia + Eth Sepolia + Lasna contracts:
 *   1. openRound (Base Sepolia)
 *   2. 3 Semaphore v4 anonymous joins + 3 real Groth16 sealed bets (covering all 3 chains so >=1 winner is guaranteed)
 *   3. closeRound (Base Sepolia origin event -> triggers Lasna RSC)
 *   4. Polls Base Sepolia for RoundSettled + destination chain for TreasureLanded
 *   5. Reveals winning bet -> waits for revealDeadline -> finalizeRound -> claimPayout to fresh address
 *   6. Prints all transaction hashes + BaseScan / Etherscan / Lasna Reactscan explorer links!
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEther,
  encodeAbiParameters,
  keccak256,
  defineChain,
} from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";
import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof } from "@semaphore-protocol/proof";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const lasnaChain = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: [process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/"] } },
  testnet: true,
});

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const content = readFileSync(envFile, "utf8");
  const match = content.match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

function loadAbi(file, name) {
  return JSON.parse(readFileSync(resolve(ROOT, "contracts/out", file, `${name}.json`), "utf8")).abi;
}

function computeSealedMessage(chainIdx, saltHex, recipient) {
  const encoded = encodeAbiParameters(
    [{ type: "uint8" }, { type: "bytes32" }, { type: "address" }],
    [chainIdx, saltHex, recipient]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const dep = JSON.parse(readFileSync(resolve(ROOT, "deployments/testnet.json"), "utf8"));
  const gameAddr = dep.networks.baseSepolia.chainSeekGame;
  const gameAbi = loadAbi("ChainSeekGame.sol", "ChainSeekGame");
  const vaultAbi = loadAbi("TreasureVault.sol", "TreasureVault");

  const account = privateKeyToAccount(loadPrivateKey());
  const basePub = createPublicClient({
    chain: baseSepolia,
    transport: http(process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org"),
  });
  const baseWal = createWalletClient({
    account,
    chain: baseSepolia,
    transport: http(process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org"),
  });
  const ethPub = createPublicClient({
    chain: sepolia,
    transport: http(process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com"),
  });
  const lasnaPub = createPublicClient({
    chain: lasnaChain,
    transport: http(process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/"),
  });

  // Base Sepolia has ~200ms blocks, so targetBlockOffset = 180 gives ~36 seconds to join & submit 3 ZK proofs
  const targetOffset = 180n;
  const roundSalt = keccak256(`0x${Buffer.from(`chainseek-${Date.now()}`).toString("hex")}`);
  console.log("1) Opening round on Base Sepolia...");
  const openTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "openRound",
    args: [targetOffset, roundSalt],
  });
  await basePub.waitForTransactionReceipt({ hash: openTx });
  const roundId = await basePub.readContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "currentRoundId",
  });
  const rOpen = await basePub.readContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "getRound",
    args: [roundId],
  });
  console.log(`   Round #${roundId} opened (targetBlock=${rOpen.targetBlock}): https://sepolia.basescan.org/tx/${openTx}`);

  // 3 distinct Semaphore v4 identities + 3 fresh unlinkable payout addresses
  const players = [0, 1, 2].map((chainIdx) => ({
    chainIdx,
    identity: new Identity(),
    salt: generatePrivateKey(), // random 32-byte salt
    recipient: privateKeyToAccount(generatePrivateKey()).address,
  }));

  console.log("2) Joining 3 Semaphore v4 identities...");
  const joinTxs = [];
  for (const p of players) {
    const h = await baseWal.writeContract({
      address: gameAddr,
      abi: gameAbi,
      functionName: "joinRound",
      args: [roundId, p.identity.commitment],
      value: rOpen.betAmount,
    });
    await basePub.waitForTransactionReceipt({ hash: h });
    joinTxs.push(h);
    console.log(`   Joined identity for hidden bet #${p.chainIdx}: https://sepolia.basescan.org/tx/${h}`);
  }

  console.log("3) Generating & submitting 3 real Semaphore v4 Groth16 proofs...");
  const group = new Group(players.map((p) => p.identity.commitment));
  const betTxs = [];
  for (const p of players) {
    const msg = computeSealedMessage(p.chainIdx, p.salt, p.recipient);
    const proof = await generateProof(p.identity, group, msg, roundId);
    const solProof = {
      merkleTreeDepth: BigInt(proof.merkleTreeDepth),
      merkleTreeRoot: BigInt(proof.merkleTreeRoot),
      nullifier: BigInt(proof.nullifier),
      message: BigInt(proof.message),
      scope: BigInt(proof.scope),
      points: proof.points.map((x) => BigInt(x)),
    };
    const h = await baseWal.writeContract({
      address: gameAddr,
      abi: gameAbi,
      functionName: "submitSealedBet",
      args: [roundId, solProof],
    });
    await basePub.waitForTransactionReceipt({ hash: h });
    betTxs.push(h);
    console.log(`   Submitted Groth16 sealed bet: https://sepolia.basescan.org/tx/${h}`);
  }

  console.log(`4) Waiting for Base Sepolia block > ${rOpen.targetBlock}...`);
  while ((await basePub.getBlockNumber()) <= rOpen.targetBlock) {
    await sleep(1000);
  }
  const closeTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "closeRound",
    args: [roundId],
  });
  await basePub.waitForTransactionReceipt({ hash: closeTx });
  console.log(`   RoundClosed (Origin tx): https://sepolia.basescan.org/tx/${closeTx}`);

  console.log("5) Waiting for Reactive Lasna RSC -> settleRound & TreasureLanded callbacks...");
  let settled;
  for (let i = 0; i < 90; i++) {
    settled = await basePub.readContract({
      address: gameAddr,
      abi: gameAbi,
      functionName: "getRound",
      args: [roundId],
    });
    if (Number(settled.state) >= 3) break;
    await sleep(2000);
  }
  if (!settled || Number(settled.state) < 3) {
    throw new Error("Timed out waiting for Reactive Lasna settleRound callback. Check https://lasna.reactscan.net");
  }

  const winIdx = Number(settled.winningChainIdx);
  const destMap = [
    { name: "Base Sepolia", pub: basePub, vault: dep.networks.baseSepolia.treasureVault, explorer: "https://sepolia.basescan.org/address/" },
    { name: "Ethereum Sepolia", pub: ethPub, vault: dep.networks.ethSepolia.treasureVault, explorer: "https://sepolia.etherscan.io/address/" },
    { name: "Reactive Lasna", pub: lasnaPub, vault: dep.networks.lasna.treasureVault, explorer: "https://lasna.reactscan.net/address/" },
  ];
  const dest = destMap[winIdx];
  const tr = await dest.pub.readContract({
    address: dest.vault,
    abi: vaultAbi,
    functionName: "getTreasure",
    args: [roundId],
  });
  console.log(`   Settled! Winning chain: [${winIdx}] ${dest.name}`);
  console.log(`   Treasure stealth addr:  ${settled.treasureStealth} (landed=${tr.landed})`);
  console.log(`   Destination Vault:      ${dest.explorer}${dest.vault}`);
  console.log(`   Lasna RSC Explorer:     https://lasna.reactscan.net/address/${dep.networks.lasna.chainSeekReactive}`);

  console.log("6) Revealing winner & claiming to fresh payout address...");
  const winner = players[winIdx];
  const revealTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "revealWinningBet",
    args: [roundId, winner.chainIdx, winner.salt, winner.recipient],
  });
  await basePub.waitForTransactionReceipt({ hash: revealTx });
  console.log(`   revealWinningBet tx: https://sepolia.basescan.org/tx/${revealTx}`);

  console.log("   Waiting for revealDeadline to elapse...");
  while (BigInt(Math.floor(Date.now() / 1000)) <= settled.revealDeadline + 2n) {
    await sleep(3000);
  }
  const finalizeTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "finalizeRound",
    args: [roundId],
  });
  await basePub.waitForTransactionReceipt({ hash: finalizeTx });

  const claimTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "claimPayout",
    args: [roundId, winner.recipient],
  });
  await basePub.waitForTransactionReceipt({ hash: claimTx });
  console.log(`   finalizeRound tx:    https://sepolia.basescan.org/tx/${finalizeTx}`);
  console.log(`   claimPayout tx:      https://sepolia.basescan.org/tx/${claimTx}`);
  console.log(`   Fresh payout wallet: https://sepolia.basescan.org/address/${winner.recipient}`);

  const trace = {
    roundId: roundId.toString(),
    winningChainIdx: winIdx,
    winningChainName: dest.name,
    treasureStealth: settled.treasureStealth,
    openTx,
    joinTxs,
    betTxs,
    closeTx,
    revealTx,
    finalizeTx,
    claimTx,
    winnerRecipient: winner.recipient,
  };
  writeFileSync(resolve(ROOT, "deployments/testnet-loop.json"), JSON.stringify(trace, null, 2));
  console.log("\nSaved full testnet loop trace to deployments/testnet-loop.json");
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
