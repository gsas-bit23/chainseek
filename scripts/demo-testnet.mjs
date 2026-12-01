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
 *      as `rounds[<roundId>]` (previous rounds are preserved; `latestRoundId` points at the newest).
 *
 * Relayer mode:  node scripts/demo-testnet.mjs --relay https://chainseek.vercel.app/api/relay
 *   submitSealedBet / revealWinningBet / claimPayout are POSTed to the gasless HTTP relayer instead of being
 *   sent from ephemeral wallets; joins still come from separate funded deposit wallets and open/close/finalize
 *   from the owner. The on-chain `from` of every tx is read back and recorded.
 *
 * Destinations come from deployments/testnet.json `rscDestinations` (the live RSC array, incl. the legacy
 * Lasna slot [2]); one player bets on each PLAYABLE chain. A round landing on a non-playable slot has no
 * winner: reveal/claim are skipped and the pot rolls over.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
import { baseSepolia, sepolia, unichainSepolia } from "viem/chains";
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
  1301: "https://sepolia.uniscan.xyz",
};

const CALLBACK_PROXIES = {
  84532: "0x476F44b11F5C942c58f4c8E3d0300E5710743585",
  11155111: "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4",
  1301: "0x775c9B990ADe401060B78D0e98684eEf8d2466C1",
};
const CALLBACK_FAILURE_EVENT = {
  type: "event",
  name: "CallbackFailure",
  inputs: [
    { name: "target_", type: "address", indexed: true },
    { name: "payload_", type: "bytes", indexed: false },
  ],
};

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const RELAY_URL = argValue("--relay");

/** POST a whitelisted call to the HTTP relayer; returns { hash, from }. Never sends any key. */
async function relay(fn, args) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(RELAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fn, chainId: 84532, args }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok && data.hash) return data;
    if (res.status === 429) {
      console.log(`  relayer rate-limited (${data.error}); waiting 20s...`);
      await sleep(20_000);
      continue;
    }
    throw new Error(`Relayer ${fn} failed (HTTP ${res.status}): ${data.error || JSON.stringify(data)}`);
  }
  throw new Error(`Relayer ${fn} still rate-limited after retries`);
}

const jsonProof = (proof) => ({
  merkleTreeDepth: String(proof.merkleTreeDepth),
  merkleTreeRoot: String(proof.merkleTreeRoot),
  nullifier: String(proof.nullifier),
  message: String(proof.message),
  scope: String(proof.scope),
  points: proof.points.map((x) => String(x)),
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

const LOOP_FILE = resolve(ROOT, "deployments/testnet-loop.json");

/** Read testnet-loop.json as { latestRoundId, rounds }, migrating the legacy single-round shape. */
function readLoopFile() {
  if (!existsSync(LOOP_FILE)) return { latestRoundId: null, rounds: {} };
  const raw = JSON.parse(readFileSync(LOOP_FILE, "utf8"));
  if (raw && raw.rounds) return raw;
  if (raw && raw.roundId) return { latestRoundId: String(raw.roundId), rounds: { [String(raw.roundId)]: raw } };
  return { latestRoundId: null, rounds: {} };
}

function saveRoundTrace(trace, { latest }) {
  const file = readLoopFile();
  // Append-only: never overwrite an existing round entry (v1 rounds 2–6 are kept verbatim).
  const prefix = trace.version && trace.version !== "v1" ? `${trace.version}-` : "";
  let key = `${prefix}${trace.roundId}`;
  if (file.rounds[key]) key = `${key}-rerun-${Date.now()}`;
  file.rounds[key] = trace;
  if (latest) file.latestRoundId = key;
  const ordered = { latestRoundId: file.latestRoundId, rounds: file.rounds };
  writeFileSync(LOOP_FILE, JSON.stringify(ordered, null, 2) + "\n");
}

// Records every tx that actually landed so a mid-loop failure never loses (or invents) hashes.
const progress = { roundId: null, startedAt: new Date().toISOString(), landed: {} };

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
  const uniPub = createPublicClient({
    chain: unichainSepolia,
    transport: http(process.env.UNICHAIN_SEPOLIA_RPC || "https://sepolia.unichain.org"),
  });

  const activeNumChains = Number(
    await basePub.readContract({ address: gameAddr, abi: gameAbi, functionName: "defaultNumChains" })
  );
  const allDest = (dep.rscDestinations || dep.destinations).map((d) => ({ ...d, playable: d.playable ?? d.chainId !== 5318007 }));
  const destinations = allDest.slice(0, activeNumChains);
  const playable = destinations.filter((d) => d.playable);
  console.log(`Active RSC slots (${destinations.length}): ${destinations.map((d) => `[${d.idx}] ${d.name}${d.playable ? "" : " (not bettable)"}`).join(", ")}`);
  if (RELAY_URL) console.log(`Relayer mode: bet / reveal / claim via ${RELAY_URL}`);

  const pubByChain = { 84532: basePub, 11155111: ethPub, 5318007: lasnaPub, 1301: uniPub };

  // Record starting blocks on each chain before running the loop (for fast getLogs discovery)
  const [startBlockBase, startBlockEth, startBlockLasna, startBlockUni] = await Promise.all([
    basePub.getBlockNumber(),
    ethPub.getBlockNumber(),
    lasnaPub.getBlockNumber(),
    uniPub.getBlockNumber(),
  ]);
  const startByChain = { 84532: startBlockBase, 11155111: startBlockEth, 5318007: startBlockLasna, 1301: startBlockUni };

  // 0. Create ephemeral Base Sepolia sub-wallets so deposit != relayer != revealer != payout on BaseScan!
  console.log("\n[0/7] Preparing ephemeral unlinkable wallets on Base Sepolia (depositors, relayer, revealer)...");
  const players = playable.map((d) => {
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
    ...(RELAY_URL
      ? []
      : [
          { label: "Relayer", addr: relayerAcc.address, amt: parseEther("0.003") },
          { label: "Revealer", addr: revealerAcc.address, amt: parseEther("0.002") },
        ]),
  ];
  for (const t of fundTargets) {
    const h = await baseWal.sendTransaction({ to: t.addr, value: t.amt });
    await basePub.waitForTransactionReceipt({ hash: h });
    console.log(`  Funded ${t.label} (${t.addr}) with ${formatEther(t.amt)} ETH`);
  }

  // 1. Open round (240 blocks ahead on Base Sepolia 200ms = ~48 seconds)
  console.log("\n[1/7] Opening round on Base Sepolia...");
  const targetOffset = BigInt(argValue("--target-offset") || "240");
  const roundSalt = keccak256(`0x${Buffer.from(`chainseek-live-${Date.now()}`).toString("hex")}`);
  const openTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "openRound",
    args: [targetOffset, roundSalt],
  });
  const openRec = await basePub.waitForTransactionReceipt({ hash: openTx });
  progress.landed.openRound = openTx;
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
  progress.roundId = roundId.toString();
  progress.openBlock = openRec.blockNumber.toString();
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
    progress.landed[`join${p.chainIdx}`] = h;
    joinTxs.push({ chainIdx: p.chainIdx, depositor: p.depositorAcc.address, tx: h, url: `${EXPLORERS[84532]}/tx/${h}` });
    console.log(`  Join[${p.chainIdx}] from ${p.depositorAcc.address}: ${EXPLORERS[84532]}/tx/${h}`);
  }

  // 3. Generate REAL Semaphore v4 Groth16 proofs & submit from unrelated relayer wallet
  console.log(`\n[3/7] Generating & submitting ${players.length} REAL Semaphore v4 Groth16 proofs via ${RELAY_URL ? "HTTP relayer" : `relayer ${relayerAcc.address}`}...`);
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
    const h = RELAY_URL
      ? (await relay("submitSealedBet", { roundId: roundId.toString(), proof: jsonProof(proof) })).hash
      : await relayerWal.writeContract({
          address: gameAddr,
          abi: gameAbi,
          functionName: "submitSealedBet",
          args: [roundId, solProof],
        });
    const rec = await basePub.waitForTransactionReceipt({ hash: h });
    if (rec.status !== "success") throw new Error(`submitSealedBet reverted: ${h}`);
    progress.landed[`sealed${p.chainIdx}`] = h;
    betTxs.push({
      chainIdx: p.chainIdx,
      relayer: rec.from,
      from: rec.from,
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
  progress.landed.closeRound = closeTx;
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
  const hasWinner = winDest.playable;
  const settleBlock = settleLog ? await basePub.getBlock({ blockNumber: settleLog.blockNumber }) : null;
  const fullLoopSeconds = settleBlock ? Number(settleBlock.timestamp - closeBlock.timestamp) : Math.round((Date.now() - tCloseStart) / 1000);

  console.log(`\n  Winning Chain: [${winIdx}] ${winDest.name} (${winDest.chainId}) | Full-loop latency: ~${fullLoopSeconds}s`);
  console.log(`  One-time Stealth Treasure Addr: ${settled.treasureStealth} (${EXPLORERS[winDest.chainId]}/address/${settled.treasureStealth})`);

  // 6. Winner reveals from unrelated fresh revealer wallet (or via the HTTP relayer)
  const winner = players.find((p) => p.chainIdx === winIdx) || null;
  let revealTx = null;
  if (hasWinner && winner) {
    console.log(`\n[6/7] Revealing winning bet via ${RELAY_URL ? "HTTP relayer" : `fresh revealer wallet ${revealerAcc.address}`}...`);
    revealTx = RELAY_URL
      ? (
          await relay("revealWinningBet", {
            roundId: roundId.toString(),
            chainIdx: winner.chainIdx,
            salt: winner.salt,
            recipient: winner.recipient,
          })
        ).hash
      : await revealerWal.writeContract({
          address: gameAddr,
          abi: gameAbi,
          functionName: "revealWinningBet",
          args: [roundId, winner.chainIdx, winner.salt, winner.recipient],
        });
    const rr = await basePub.waitForTransactionReceipt({ hash: revealTx });
    if (rr.status !== "success") throw new Error(`revealWinningBet reverted: ${revealTx}`);
    progress.landed.revealWinningBet = revealTx;
    console.log(`  revealWinningBet tx: ${EXPLORERS[84532]}/tx/${revealTx}`);
  } else {
    console.log(`\n[6/7] Landed on non-bettable slot [${winIdx}] ${winDest.name}: no winner, nothing to reveal (pot rolls over).`);
  }

  // 7. Wait for revealDeadline -> finalizeRound -> claimPayout to brand-new payout wallet
  console.log(`\n[7/7] Waiting for revealDeadline (${settled.revealDeadline}) -> finalizing & claiming to fresh wallet ${winner?.recipient ?? "n/a (no winner)"}...`);
  const findTreasure = async () => {
    const pub = pubByChain[winDest.chainId];
    if (!pub || treasureLog) return;
    const fromBlk = winDest.chainId === 84532 ? closeRec.blockNumber : startByChain[winDest.chainId];
    treasureLog = await findLogTx(pub, winDest.vault, vaultAbi, "TreasureLanded", fromBlk, { roundId });
    if (treasureLog) {
      console.log(`  ✓ ${winDest.name} TreasureLanded cb tx: ${EXPLORERS[winDest.chainId]}/tx/${treasureLog.transactionHash}`);
      return;
    }
    // Delivered-but-failed callbacks emit CallbackFailure(target) on the chain's callback proxy.
    if (!treasureFailLog && CALLBACK_PROXIES[winDest.chainId]) {
      treasureFailLog = await findLogTx(pub, CALLBACK_PROXIES[winDest.chainId], [CALLBACK_FAILURE_EVENT], "CallbackFailure", fromBlk, {
        target_: winDest.vault,
      });
      if (treasureFailLog) {
        console.log(`  ✗ ${winDest.name} callback delivered but FAILED in vault: ${EXPLORERS[winDest.chainId]}/tx/${treasureFailLog.transactionHash}`);
      }
    }
  };
  let treasureFailLog = null;
  while (true) {
    await findTreasure();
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
  progress.landed.finalizeRound = finalizeTx;
  console.log(`  finalizeRound tx: ${EXPLORERS[84532]}/tx/${finalizeTx}`);

  let claimTx = null;
  let balBefore = 0n;
  let balAfter = 0n;
  if (revealTx && winner) {
    balBefore = await basePub.getBalance({ address: winner.recipient });
    claimTx = RELAY_URL
      ? (await relay("claimPayout", { roundId: roundId.toString(), recipient: winner.recipient })).hash
      : await relayerWal.writeContract({
          address: gameAddr,
          abi: gameAbi,
          functionName: "claimPayout",
          args: [roundId, winner.recipient],
        });
    const cr = await basePub.waitForTransactionReceipt({ hash: claimTx });
    if (cr.status !== "success") throw new Error(`claimPayout reverted: ${claimTx}`);
    progress.landed.claimPayout = claimTx;
    balAfter = await basePub.getBalance({ address: winner.recipient });
    console.log(`  claimPayout tx:   ${EXPLORERS[84532]}/tx/${claimTx}`);
    console.log(`  Fresh payout wallet ${winner.recipient} received +${formatEther(balAfter - balBefore)} ETH!`);
  }

  // Lasna react() is required evidence: keep polling a bit longer if it was not indexed yet.
  for (let i = 0; i < 40 && (!lasnaLog || !treasureLog); i++) {
    if (!lasnaLog) lasnaLog = await findLogTx(lasnaPub, rscAddr, rscAbi, "TreasureDispatched", startBlockLasna, { roundId });
    await findTreasure();
    if (!lasnaLog || (!treasureLog && !treasureFailLog)) await sleep(3000);
  }
  const stealthBal = pubByChain[winDest.chainId]
    ? await pubByChain[winDest.chainId].getBalance({ address: settled.treasureStealth })
    : 0n;

  // Read back the on-chain `from` of every Base Sepolia tx we sent (proves which wallet paid for each hop).
  const fromOf = async (hash) => (hash ? (await basePub.getTransaction({ hash })).from : null);
  const withFrom = async (hash) => (hash ? { hash, url: `${EXPLORERS[84532]}/tx/${hash}`, from: await fromOf(hash) } : null);

  const trace = {
    version: dep.version || "v2",
    gameAddress: gameAddr,
    rscAddress: rscAddr,
    completedAt: new Date().toISOString(),
    zkLevel: "Phase 1 — Full ZK (Live Semaphore v4 Groth16 on Base Sepolia)",
    roundId: roundId.toString(),
    openBlock: openRec.blockNumber.toString(),
    numChains: destinations.length,
    winningChainIdx: winIdx,
    winningChainName: winDest.name,
    winningChainId: winDest.chainId,
    treasureStealth: settled.treasureStealth,
    treasureStealthUrl: `${EXPLORERS[winDest.chainId]}/address/${settled.treasureStealth}`,
    fullLoopSeconds,
    potETH: formatEther(settled.pot),
    sentVia: RELAY_URL ? { betRevealClaim: "http-relayer", endpoint: RELAY_URL } : { betRevealClaim: "ephemeral-wallets" },
    hasWinner: !!revealTx,
    unlinkableWalletsForWinner: winner && revealTx
      ? {
          depositor: winner.depositorAcc.address,
          relayer: betTxs.find((b) => b.chainIdx === winner.chainIdx)?.from,
          revealer: await fromOf(revealTx),
          payoutRecipient: winner.recipient,
          payoutReceivedETH: formatEther(balAfter - balBefore),
        }
      : null,
    txs: {
      openRound: await withFrom(openTx),
      joins: await Promise.all(joinTxs.map(async (j) => ({ ...j, from: await fromOf(j.tx) }))),
      sealedBets: betTxs,
      closeRound: await withFrom(closeTx),
      lasnaReact: lasnaLog
        ? { hash: lasnaLog.transactionHash, url: `${EXPLORERS[5318007]}/tx/${lasnaLog.transactionHash}` }
        : null,
      treasureLandedCallback: treasureLog
        ? {
            chainId: winDest.chainId,
            chainName: winDest.name,
            hash: treasureLog.transactionHash,
            url: `${EXPLORERS[winDest.chainId]}/tx/${treasureLog.transactionHash}`,
            stealthBountyETH: formatEther(stealthBal),
          }
        : treasureFailLog
          ? {
              chainId: winDest.chainId,
              chainName: winDest.name,
              hash: treasureFailLog.transactionHash,
              url: `${EXPLORERS[winDest.chainId]}/tx/${treasureFailLog.transactionHash}`,
              status: "delivered, vault call failed (CallbackFailure)",
            }
          : null,
      settleRoundCallback: settleLog
        ? { hash: settleLog.transactionHash, url: `${EXPLORERS[84532]}/tx/${settleLog.transactionHash}` }
        : null,
      revealWinningBet: await withFrom(revealTx),
      finalizeRound: await withFrom(finalizeTx),
      claimPayout: await withFrom(claimTx),
    },
  };

  saveRoundTrace(trace, { latest: true });
  console.log(`\nSUCCESS! Round #${roundId} saved to deployments/testnet-loop.json (previous rounds preserved)`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message || err);
  if (progress.roundId) {
    const partialFile = resolve(ROOT, `deployments/testnet-loop-partial-round${progress.roundId}.json`);
    writeFileSync(partialFile, JSON.stringify({ ...progress, failedAt: new Date().toISOString(), error: String(err.message || err) }, null, 2));
    console.error(`Partial progress (only txs that actually landed) written to ${partialFile}`);
  }
  process.exit(1);
});
