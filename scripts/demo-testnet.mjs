#!/usr/bin/env node
/**
 * ChainSeek — Live Testnet Full-Loop Demo Runner (REAL Semaphore v4 Groth16 + Live Reactive Omni)
 *
 * Runs ONE full live cross-chain ZK loop on Base Sepolia + Reactive Lasna (+ Ethereum Sepolia when deployed):
 *   1. Funds ephemeral sub-wallets for depositors, relayer, and revealer so EVERY hop is visibly unlinkable on BaseScan!
 *   2. openRound on Base Sepolia (targetBlock = current + 220, ~44s window at 200ms blocks)
 *   3. Anonymous joins (1 per destination chain) from separate deposit wallets
 *   4. Generates REAL Semaphore v4 Groth16 proofs in Node and submits sealed bets from a separate relayer wallet
 *   5. Waits for targetBlock -> closeRound (Origin tx)
 *   6. Polls Base Sepolia for RoundSettled callback tx, winning chain for TreasureLanded callback tx,
 *      and Reactive Lasna for ChainSeekReactive.react() (TreasureDispatched event) tx!
 *   7. Reveals winner from a fresh revealer wallet -> waits for revealDeadline -> finalizeRound -> claimPayout to brand-new recipient!
 *   8. Saves complete trace + explorer links to deployments/testnet-loop.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEther,
  formatEther,
  encodeAbiParameters,
  keccak256,
  defineChain,
} from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";
import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof } from "@semaphore-protocol/proof";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const lasnaChain = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: [process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/"] } },
  testnet: true,
});

const EXPLORERS = {
  84532: "https://sepolia.basescan.org",
  11155111: "https://sepolia.etherscan.io",
  5318007: "https://lasna.reactscan.net",
};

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

async function findLogTx(pubClient, address, abi, eventName, fromBlock, argsFilter) {
  try {
    const event = abi.find((x) => x.type === "event" && x.name === eventName);
    const latest = await pubClient.getBlockNumber();
    const minStart = latest > 1500n ? latest - 1500n : 0n;
    const start = fromBlock > latest ? latest : fromBlock < minStart ? minStart : fromBlock;
    const logs = await pubClient.getLogs({
      address,
      event,
      args: argsFilter,
      fromBlock: start,
      toBlock: latest,
    });
    if (logs.length > 0) return logs[logs.length - 1];
  } catch (e) {
    // ignore transient RPC errors while polling
  }
  return null;
}

async function main() {
  const dep = JSON.parse(readFileSync(resolve(ROOT, "deployments/testnet.json"), "utf8"));
  const gameAddr = dep.networks.baseSepolia.chainSeekGame;
  const rscAddr = dep.networks.lasna.chainSeekReactive;

  const gameAbi = loadAbi("ChainSeekGame.sol", "ChainSeekGame");
  const vaultAbi = loadAbi("TreasureVault.sol", "TreasureVault");
  const rscAbi = loadAbi("ChainSeekReactive.sol", "ChainSeekReactive");

  const operator = privateKeyToAccount(loadPrivateKey());
  const baseRpc = process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org";
  const ethRpc = process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
  const lasnaRpc = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";

  const basePub = createPublicClient({ chain: baseSepolia, transport: http(baseRpc) });
  const baseWal = createWalletClient({ account: operator, chain: baseSepolia, transport: http(baseRpc) });
  const ethPub = createPublicClient({ chain: sepolia, transport: http(ethRpc) });
  const lasnaPub = createPublicClient({ chain: lasnaChain, transport: http(lasnaRpc) });

  const activeNumChains = Number(
    await basePub.readContract({ address: gameAddr, abi: gameAbi, functionName: "defaultNumChains" })
  );
  const destinations = dep.destinations.slice(0, activeNumChains);
  console.log(`Active destination chains (${destinations.length}): ${destinations.map((d) => `${d.name} (${d.chainId})`).join(", ")}`);

  const pubByChain = { 84532: basePub, 11155111: ethPub, 5318007: lasnaPub };

  // Record starting blocks on each chain before running the loop (for fast getLogs discovery)
  const [startBlockBase, startBlockEth, startBlockLasna] = await Promise.all([
    basePub.getBlockNumber(),
    ethPub.getBlockNumber(),
    lasnaPub.getBlockNumber(),
  ]);
  const startByChain = { 84532: startBlockBase, 11155111: startBlockEth, 5318007: startBlockLasna };

  // 0. Create ephemeral Base Sepolia sub-wallets so deposit != relayer != revealer != payout on BaseScan!
  console.log("\n[0/7] Preparing ephemeral unlinkable wallets on Base Sepolia (depositors, relayer, revealer)...");
  const players = destinations.map((d) => {
    const depAcc = privateKeyToAccount(generatePrivateKey());
    return {
      chainIdx: d.idx,
      chainName: d.name,
      depositorAcc: depAcc,
      depositorWal: createWalletClient({ account: depAcc, chain: baseSepolia, transport: http(baseRpc) }),
      identity: new Identity(),
      salt: generatePrivateKey(),
      recipient: privateKeyToAccount(generatePrivateKey()).address, // brand-new 0-tx payout address!
    };
  });
  const relayerAcc = privateKeyToAccount(generatePrivateKey());
  const relayerWal = createWalletClient({ account: relayerAcc, chain: baseSepolia, transport: http(baseRpc) });
  const revealerAcc = privateKeyToAccount(generatePrivateKey());
  const revealerWal = createWalletClient({ account: revealerAcc, chain: baseSepolia, transport: http(baseRpc) });

  const fundTargets = [
    ...players.map((p) => ({ label: `Depositor[${p.chainIdx}]`, addr: p.depositorAcc.address, amt: parseEther("0.002") })),
    { label: "Relayer", addr: relayerAcc.address, amt: parseEther("0.003") },
    { label: "Revealer", addr: revealerAcc.address, amt: parseEther("0.002") },
  ];
  for (const t of fundTargets) {
    const h = await baseWal.sendTransaction({ to: t.addr, value: t.amt });
    await basePub.waitForTransactionReceipt({ hash: h });
    console.log(`  Funded ${t.label} (${t.addr}) with ${formatEther(t.amt)} ETH`);
  }

  // 1. Open round (240 blocks ahead on Base Sepolia 200ms = ~48 seconds)
  console.log("\n[1/7] Opening round on Base Sepolia...");
  const targetOffset = 240n;
  const roundSalt = keccak256(`0x${Buffer.from(`chainseek-live-${Date.now()}`).toString("hex")}`);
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
  console.log(`  Round #${roundId} opened (targetBlock=${rOpen.targetBlock}, semaphoreGroupId=${rOpen.semaphoreGroupId})`);
  console.log(`  openRound tx: ${EXPLORERS[84532]}/tx/${openTx}`);

  // 2. Anonymous joins from distinct deposit wallets
  console.log(`\n[2/7] Joining ${players.length} Semaphore v4 identities from separate deposit wallets...`);
  const joinTxs = [];
  for (const p of players) {
    const h = await p.depositorWal.writeContract({
      address: gameAddr,
      abi: gameAbi,
      functionName: "joinRound",
      args: [roundId, p.identity.commitment],
      value: rOpen.betAmount,
    });
    await basePub.waitForTransactionReceipt({ hash: h });
    joinTxs.push({ chainIdx: p.chainIdx, depositor: p.depositorAcc.address, tx: h, url: `${EXPLORERS[84532]}/tx/${h}` });
    console.log(`  Join[${p.chainIdx}] from ${p.depositorAcc.address}: ${EXPLORERS[84532]}/tx/${h}`);
  }

  // 3. Generate REAL Semaphore v4 Groth16 proofs & submit from unrelated relayer wallet
  console.log(`\n[3/7] Generating & submitting ${players.length} REAL Semaphore v4 Groth16 proofs via relayer ${relayerAcc.address}...`);
  const group = new Group(players.map((p) => p.identity.commitment));
  const betTxs = [];
  for (const p of players) {
    const msg = computeSealedMessage(p.chainIdx, p.salt, p.recipient);
    const t0 = Date.now();
    const proof = await generateProof(p.identity, group, msg, roundId);
    const ok = await verifyProof(proof);
    if (!ok) throw new Error("Local Semaphore v4 proof verify failed");
    const proveMs = Date.now() - t0;

    const solProof = {
      merkleTreeDepth: BigInt(proof.merkleTreeDepth),
      merkleTreeRoot: BigInt(proof.merkleTreeRoot),
      nullifier: BigInt(proof.nullifier),
      message: BigInt(proof.message),
      scope: BigInt(proof.scope),
      points: proof.points.map((x) => BigInt(x)),
    };
    const h = await relayerWal.writeContract({
      address: gameAddr,
      abi: gameAbi,
      functionName: "submitSealedBet",
      args: [roundId, solProof],
    });
    const rec = await basePub.waitForTransactionReceipt({ hash: h });
    betTxs.push({
      chainIdx: p.chainIdx,
      relayer: relayerAcc.address,
      proveMs,
      gasUsed: rec.gasUsed.toString(),
      tx: h,
      url: `${EXPLORERS[84532]}/tx/${h}`,
    });
    console.log(`  SealedBet[${p.chainIdx}] proved in ${proveMs}ms | Groth16 gas=${rec.gasUsed} | ${EXPLORERS[84532]}/tx/${h}`);
  }

  // 4. Wait for targetBlock and closeRound (Origin event -> Reactive Lasna)
  console.log(`\n[4/7] Waiting for Base Sepolia block > ${rOpen.targetBlock}...`);
  while ((await basePub.getBlockNumber()) <= rOpen.targetBlock) {
    await sleep(1000);
  }
  const tCloseStart = Date.now();
  const closeTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "closeRound",
    args: [roundId],
  });
  const closeRec = await basePub.waitForTransactionReceipt({ hash: closeTx });
  const closeBlock = await basePub.getBlock({ blockNumber: closeRec.blockNumber });
  console.log(`  RoundClosed (Origin tx): ${EXPLORERS[84532]}/tx/${closeTx}`);

  // 5. Wait for Reactive Lasna settleRound callback (FAST! Then reveal immediately so deadline never lapses!)
  console.log("\n[5/7] Waiting for Reactive Lasna RSC react() + settleRound callback on Base Sepolia...");
  let settled = null;
  let settleLog = null;
  let lasnaLog = null;
  let treasureLog = null;

  for (let i = 0; i < 60; i++) {
    settled = await basePub.readContract({
      address: gameAddr,
      abi: gameAbi,
      functionName: "getRound",
      args: [roundId],
    });
    if (Number(settled.state) >= 3) {
      settleLog = await findLogTx(basePub, gameAddr, gameAbi, "RoundSettled", closeRec.blockNumber, { roundId });
      if (settleLog) {
        console.log(`  ✓ Base settleRound cb tx:      ${EXPLORERS[84532]}/tx/${settleLog.transactionHash}`);
      }
      break;
    }
    await sleep(2000);
  }

  if (!settled || Number(settled.state) < 3) {
    const rscDebt = await lasnaPub.readContract({
      address: "0x8888888888888888888888888888888888888888",
      abi: [{ name: "debt", type: "function", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] }],
      functionName: "debt",
      args: [rscAddr],
    });
    throw new Error(
      `Timed out waiting for settleRound callback. Lasna RSC debt=${formatEther(rscDebt)} lREACT. Check https://lasna.reactscan.net/address/${rscAddr}`
    );
  }

  const winIdx = Number(settled.winningChainIdx);
  const winDest = destinations[winIdx];
  const settleBlock = settleLog ? await basePub.getBlock({ blockNumber: settleLog.blockNumber }) : null;
  const fullLoopSeconds = settleBlock ? Number(settleBlock.timestamp - closeBlock.timestamp) : Math.round((Date.now() - tCloseStart) / 1000);

  console.log(`\n  Winning Chain: [${winIdx}] ${winDest.name} (${winDest.chainId}) | Full-loop latency: ~${fullLoopSeconds}s`);
  console.log(`  One-time Stealth Treasure Addr: ${settled.treasureStealth} (${EXPLORERS[winDest.chainId]}/address/${settled.treasureStealth})`);

  // 6. Winner reveals from unrelated fresh revealer wallet
  console.log(`\n[6/7] Revealing winning bet from fresh revealer wallet ${revealerAcc.address}...`);
  const winner = players[winIdx];
  const revealTx = await revealerWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "revealWinningBet",
    args: [roundId, winner.chainIdx, winner.salt, winner.recipient],
  });
  await basePub.waitForTransactionReceipt({ hash: revealTx });
  console.log(`  revealWinningBet tx: ${EXPLORERS[84532]}/tx/${revealTx}`);

  // 7. Wait for revealDeadline -> finalizeRound -> claimPayout to brand-new payout wallet
  console.log(`\n[7/7] Waiting for revealDeadline (${settled.revealDeadline}) -> finalizing & claiming to fresh wallet ${winner.recipient}...`);
  while (true) {
    if (!treasureLog) {
      const fromBlk = winDest.chainId === 84532 ? closeRec.blockNumber : startByChain[winDest.chainId];
      treasureLog = await findLogTx(
        pubByChain[winDest.chainId],
        winDest.vault,
        vaultAbi,
        "TreasureLanded",
        fromBlk,
        { roundId }
      );
      if (treasureLog) {
        console.log(`  ✓ ${winDest.name} TreasureLanded cb tx: ${EXPLORERS[winDest.chainId]}/tx/${treasureLog.transactionHash}`);
      }
    }
    if (!lasnaLog) {
      lasnaLog = await findLogTx(lasnaPub, rscAddr, rscAbi, "TreasureDispatched", startBlockLasna, { roundId });
      if (lasnaLog) {
        console.log(`  ✓ Lasna react() tx found:      ${EXPLORERS[5318007]}/tx/${lasnaLog.transactionHash}`);
      }
    }
    const latestBlk = await basePub.getBlock();
    if (latestBlk.timestamp > settled.revealDeadline) break;
    await sleep(3000);
  }

  const finalizeTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "finalizeRound",
    args: [roundId],
  });
  await basePub.waitForTransactionReceipt({ hash: finalizeTx });
  console.log(`  finalizeRound tx: ${EXPLORERS[84532]}/tx/${finalizeTx}`);

  const balBefore = await basePub.getBalance({ address: winner.recipient });
  const claimTx = await relayerWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "claimPayout",
    args: [roundId, winner.recipient],
  });
  await basePub.waitForTransactionReceipt({ hash: claimTx });
  const balAfter = await basePub.getBalance({ address: winner.recipient });
  console.log(`  claimPayout tx:   ${EXPLORERS[84532]}/tx/${claimTx}`);
  console.log(`  Fresh payout wallet ${winner.recipient} received +${formatEther(balAfter - balBefore)} ETH!`);

  const trace = {
    completedAt: new Date().toISOString(),
    zkLevel: "Phase 1 — Full ZK (Live Semaphore v4 Groth16 on Base Sepolia)",
    roundId: roundId.toString(),
    winningChainIdx: winIdx,
    winningChainName: winDest.name,
    winningChainId: winDest.chainId,
    treasureStealth: settled.treasureStealth,
    treasureStealthUrl: `${EXPLORERS[winDest.chainId]}/address/${settled.treasureStealth}`,
    fullLoopSeconds,
    unlinkableWalletsForWinner: {
      depositor: winner.depositorAcc.address,
      relayer: relayerAcc.address,
      revealer: revealerAcc.address,
      payoutRecipient: winner.recipient,
      payoutReceivedETH: formatEther(balAfter - balBefore),
    },
    txs: {
      openRound: { hash: openTx, url: `${EXPLORERS[84532]}/tx/${openTx}` },
      joins: joinTxs,
      sealedBets: betTxs,
      closeRound: { hash: closeTx, url: `${EXPLORERS[84532]}/tx/${closeTx}` },
      lasnaReact: lasnaLog
        ? { hash: lasnaLog.transactionHash, url: `${EXPLORERS[5318007]}/tx/${lasnaLog.transactionHash}` }
        : null,
      treasureLandedCallback: treasureLog
        ? {
            chainId: winDest.chainId,
            chainName: winDest.name,
            hash: treasureLog.transactionHash,
            url: `${EXPLORERS[winDest.chainId]}/tx/${treasureLog.transactionHash}`,
          }
        : null,
      settleRoundCallback: settleLog
        ? { hash: settleLog.transactionHash, url: `${EXPLORERS[84532]}/tx/${settleLog.transactionHash}` }
        : null,
      revealWinningBet: { hash: revealTx, url: `${EXPLORERS[84532]}/tx/${revealTx}` },
      finalizeRound: { hash: finalizeTx, url: `${EXPLORERS[84532]}/tx/${finalizeTx}` },
      claimPayout: { hash: claimTx, url: `${EXPLORERS[84532]}/tx/${claimTx}` },
    },
  };

  writeFileSync(resolve(ROOT, "deployments/testnet-loop.json"), JSON.stringify(trace, null, 2));
  console.log("\nSUCCESS! Full LIVE cross-chain ZK + Reactive Omni loop saved to deployments/testnet-loop.json");
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
