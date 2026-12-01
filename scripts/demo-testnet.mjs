#!/usr/bin/env node
/**
 * ChainSeek — Live Testnet Full-Loop Demo Runner
 * (Shielded SeekerPool Groth16 + Semaphore v4 Groth16 + Live Reactive Omni)
 *
 * When `--pool` (default if deployments/testnet.json has seekerPool.address) AND `--relay` are set:
 *   1. Funds 3 ephemeral player wallets (small, enough for 0.0005 ETH pool deposit + deposit gas).
 *   2. Each player deposits 0.0005 ETH into SeekerPool FROM THEIR OWN WALLET (commitment = Poseidon2(nullifier, secret)).
 *   3. Owner opens a round on Base Sepolia (targetBlock = current + 350).
 *   4. Each player generates a REAL SeekerPoolSpend(20) Groth16 proof and joins via the PRODUCTION relayer (`poolJoinRound`).
 *   5. Each player generates a REAL Semaphore v4 Groth16 proof and bets via the PRODUCTION relayer (`submitSealedBet`).
 *   6. Owner calls closeRound -> Reactive Lasna react() -> TreasureVault.landTreasure() + ChainSeekGame.settleRound().
 *   7. Winner reveals via PRODUCTION relayer (`revealWinningBet`) -> Owner calls finalizeRound -> Winner claims via PRODUCTION relayer (`claimPayout`) to brand-new recipient.
 *   8. Verifies on-chain `from` of every tx: player deposit wallets appear ONLY on pool deposit txs, NEVER on any round tx.
 *   9. Appends the round to deployments/testnet-loop.json without deleting historical rounds.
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
  getAddress,
} from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { baseSepolia, sepolia, unichainSepolia } from "viem/chains";
import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof } from "@semaphore-protocol/proof";
import {
  createPoolNote,
  computeJoinActionHash,
  provePoolSpend,
  formatJsonProof,
} from "./pool-prover.mjs";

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
function hasFlag(name) {
  return process.argv.includes(name);
}

const RELAY_URL = argValue("--relay");
const NO_POOL = hasFlag("--no-pool");

async function relay(fn, args, to) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(RELAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fn, chainId: 84532, ...(to ? { to } : {}), args }),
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

function readLoopFile() {
  if (!existsSync(LOOP_FILE)) return { latestRoundId: null, rounds: {} };
  const raw = JSON.parse(readFileSync(LOOP_FILE, "utf8"));
  if (raw && raw.rounds) return raw;
  if (raw && raw.roundId) return { latestRoundId: String(raw.roundId), rounds: { [String(raw.roundId)]: raw } };
  return { latestRoundId: null, rounds: {} };
}

function saveRoundTrace(trace, { latest }) {
  const file = readLoopFile();
  const prefix = trace.version && trace.version !== "v1" ? `${trace.version}-` : "";
  let key = `${prefix}${trace.roundId}`;
  if (file.rounds[key]) key = `${key}-rerun-${Date.now()}`;
  file.rounds[key] = trace;
  if (latest) file.latestRoundId = key;
  const ordered = { latestRoundId: file.latestRoundId, rounds: file.rounds };
  writeFileSync(LOOP_FILE, JSON.stringify(ordered, null, 2) + "\n");
}

const progress = { roundId: null, startedAt: new Date().toISOString(), landed: {} };

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function findLogTx(pubClient, address, abi, eventName, fromBlock, argsFilter) {
  try {
    const event = abi.find((x) => x.type === "event" && x.name === eventName);
    const latest = await pubClient.getBlockNumber();
    const minStart = latest > 2000n ? latest - 2000n : 0n;
    const start = fromBlock > latest ? latest : fromBlock < minStart ? minStart : fromBlock;
    const step = 199n;
    for (let to = latest; to >= start; ) {
      const from = to >= start + step ? to - step : start;
      const logs = await pubClient.getLogs({
        address,
        event,
        args: argsFilter,
        fromBlock: from,
        toBlock: to,
      });
      if (logs.length > 0) return logs[logs.length - 1];
      if (from === start) break;
      to = from - 1n;
    }
  } catch {
    // ignore transient RPC errors while polling
  }
  return null;
}

async function fetchPoolCommitments(basePub, poolAddr, poolAbi, deployBlock) {
  const total = Number(await basePub.readContract({ address: poolAddr, abi: poolAbi, functionName: "nextIndex" }));
  if (total === 0) return [];
  const latest = await basePub.getBlockNumber();
  const event = poolAbi.find((x) => x.type === "event" && x.name === "Deposited");
  const all = [];
  const step = 199n;
  const ranges = [];
  for (let from = BigInt(deployBlock); from <= latest; from += step + 1n) {
    const to = from + step > latest ? latest : from + step;
    ranges.push({ from, to });
  }
  for (let i = 0; i < ranges.length && all.length < total; i += 5) {
    const batch = ranges.slice(i, i + 5);
    const results = await Promise.all(
      batch.map((r) => basePub.getLogs({ address: poolAddr, event, fromBlock: r.from, toBlock: r.to }))
    );
    for (const logs of results) all.push(...logs);
  }
  all.sort((a, b) => Number(a.args.leafIndex) - Number(b.args.leafIndex));
  return all.map((ev) => ev.args.commitment);
}

async function main() {
  const dep = JSON.parse(readFileSync(resolve(ROOT, "deployments/testnet.json"), "utf8"));
  const gameAddr = getAddress(dep.networks.baseSepolia.chainSeekGame);
  const rscAddr = getAddress(dep.networks.lasna.chainSeekReactive);
  const poolAddr = !NO_POOL && dep.seekerPool?.address ? getAddress(dep.seekerPool.address) : null;
  const poolDeployBlock = dep.seekerPool?.deployBlock ?? 0;

  const gameAbi = loadAbi("ChainSeekGame.sol", "ChainSeekGame");
  const poolAbi = poolAddr ? loadAbi("SeekerPool.sol", "SeekerPool") : null;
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
  const betAmount = await basePub.readContract({ address: gameAddr, abi: gameAbi, functionName: "defaultBetAmount" });
  const allDest = (dep.rscDestinations || dep.destinations).map((d) => ({ ...d, playable: d.playable ?? d.chainId !== 5318007 }));
  const destinations = allDest.slice(0, activeNumChains);
  const playable = destinations.filter((d) => d.playable);

  console.log(`Active RSC slots (${destinations.length}): ${destinations.map((d) => `[${d.idx}] ${d.name}`).join(", ")}`);
  if (poolAddr) console.log(`Shielded SeekerPool mode: ${poolAddr} (joins via Groth16 + relayer)`);
  if (RELAY_URL) console.log(`Production relayer: ${RELAY_URL}`);

  const pubByChain = { 84532: basePub, 11155111: ethPub, 5318007: lasnaPub, 1301: uniPub };

  const [startBlockBase, startBlockEth, startBlockLasna, startBlockUni] = await Promise.all([
    basePub.getBlockNumber(),
    ethPub.getBlockNumber(),
    lasnaPub.getBlockNumber(),
    uniPub.getBlockNumber(),
  ]);
  const startByChain = { 84532: startBlockBase, 11155111: startBlockEth, 5318007: startBlockLasna, 1301: startBlockUni };

  // 0. Fund 3 ephemeral player deposit wallets (small amount: 0.0012 ETH = 0.0005 deposit + generous gas margin)
  console.log("\n[0/8] Funding 3 ephemeral player wallets on Base Sepolia...");
  const players = playable.map((d) => {
    const depAcc = privateKeyToAccount(generatePrivateKey());
    return {
      chainIdx: d.idx,
      chainName: d.name,
      depositorAcc: depAcc,
      depositorWal: createWalletClient({ account: depAcc, chain: baseSepolia, transport: http(baseRpc) }),
      poolNote: poolAddr ? createPoolNote() : null,
      identity: new Identity(),
      salt: generatePrivateKey(),
      recipient: privateKeyToAccount(generatePrivateKey()).address, // brand-new 0-tx payout address
    };
  });

  const relayerAcc = privateKeyToAccount(generatePrivateKey());
  const relayerWal = createWalletClient({ account: relayerAcc, chain: baseSepolia, transport: http(baseRpc) });

  const fundTargets = [
    ...players.map((p) => ({ label: `Player[${p.chainIdx}]`, addr: p.depositorAcc.address, amt: parseEther("0.0012") })),
    ...(RELAY_URL ? [] : [{ label: "LocalRelayer", addr: relayerAcc.address, amt: parseEther("0.003") }]),
  ];
  const fundingTxs = [];
  for (const t of fundTargets) {
    const h = await baseWal.sendTransaction({ to: t.addr, value: t.amt });
    await basePub.waitForTransactionReceipt({ hash: h });
    fundingTxs.push({ label: t.label, to: t.addr, amountEth: formatEther(t.amt), hash: h, url: `${EXPLORERS[84532]}/tx/${h}` });
    console.log(`  Funded ${t.label} (${t.addr}) with ${formatEther(t.amt)} ETH | tx ${h}`);
  }

  // 1. Shielded SeekerPool deposits (each player deposits 0.0005 ETH FROM THEIR OWN WALLET — their ONLY public tx)
  const poolDepositTxs = [];
  if (poolAddr) {
    console.log(`\n[1/8] Depositing ${players.length} shielded notes into SeekerPool from each player's own wallet...`);
    for (const p of players) {
      const h = await p.depositorWal.writeContract({
        address: poolAddr,
        abi: poolAbi,
        functionName: "deposit",
        args: [p.poolNote.commitment],
        value: betAmount,
      });
      const rec = await basePub.waitForTransactionReceipt({ hash: h });
      if (rec.status !== "success") throw new Error(`SeekerPool deposit reverted: ${h}`);
      progress.landed[`poolDeposit${p.chainIdx}`] = h;
      poolDepositTxs.push({
        chainIdx: p.chainIdx,
        depositor: p.depositorAcc.address,
        from: rec.from,
        gasUsed: rec.gasUsed.toString(),
        tx: h,
        url: `${EXPLORERS[84532]}/tx/${h}`,
      });
      console.log(`  PoolDeposit[${p.chainIdx}] from ${rec.from} (gas=${rec.gasUsed}): ${EXPLORERS[84532]}/tx/${h}`);
    }
  }

  // 2. Open round on Base Sepolia (350 blocks ahead ≈ 70s at 200ms blocks)
  console.log("\n[2/8] Opening round on Base Sepolia...");
  const targetOffset = BigInt(argValue("--target-offset") || "350");
  const roundSalt = keccak256(`0x${Buffer.from(`chainseek-pool-live-${Date.now()}`).toString("hex")}`);
  const openTx = await baseWal.writeContract({
    address: gameAddr,
    abi: gameAbi,
    functionName: "openRound",
    args: [targetOffset, roundSalt],
  });
  const openRec = await basePub.waitForTransactionReceipt({ hash: openTx });
  progress.landed.openRound = openTx;
  const roundId = await basePub.readContract({ address: gameAddr, abi: gameAbi, functionName: "currentRoundId" });
  const rOpen = await basePub.readContract({ address: gameAddr, abi: gameAbi, functionName: "getRound", args: [roundId] });
  progress.roundId = roundId.toString();
  progress.openBlock = openRec.blockNumber.toString();
  console.log(`  Round #${roundId} opened (targetBlock=${rOpen.targetBlock}, semaphoreGroupId=${rOpen.semaphoreGroupId})`);
  console.log(`  openRound tx: ${EXPLORERS[84532]}/tx/${openTx}`);

  // 3. Join round anonymously via SeekerPool Groth16 proofs submitted by PRODUCTION relayer!
  console.log(`\n[3/8] Joining Round #${roundId} via ${poolAddr ? "SeekerPool Groth16 + production relayer" : "direct joinRound"}...`);
  const joinTxs = [];
  if (poolAddr) {
    const allCommitments = await fetchPoolCommitments(basePub, poolAddr, poolAbi, poolDeployBlock);
    console.log(`  Reconstructed SeekerPool Merkle tree (${allCommitments.length} leaves)`);

    for (const p of players) {
      const leafIndex = allCommitments.findIndex((c) => c === p.poolNote.commitment);
      if (leafIndex < 0) throw new Error(`Commitment for player ${p.chainIdx} not found in SeekerPool logs`);
      const actionHash = computeJoinActionHash(84532, poolAddr, roundId, p.identity.commitment);
      const { root, nullifierHash, solProof, proveMs } = await provePoolSpend({
        note: p.poolNote,
        commitments: allCommitments,
        leafIndex,
        actionHash,
      });

      const h = RELAY_URL
        ? (
            await relay(
              "poolJoinRound",
              {
                proof: formatJsonProof(solProof),
                root: root.toString(),
                nullifierHash: nullifierHash.toString(),
                roundId: roundId.toString(),
                identityCommitment: p.identity.commitment.toString(),
              },
              poolAddr
            )
          ).hash
        : await relayerWal.writeContract({
            address: poolAddr,
            abi: poolAbi,
            functionName: "joinRound",
            args: [solProof, root, nullifierHash, roundId, p.identity.commitment],
          });

      const rec = await basePub.waitForTransactionReceipt({ hash: h });
      if (rec.status !== "success") throw new Error(`poolJoinRound reverted: ${h}`);
      progress.landed[`join${p.chainIdx}`] = h;
      joinTxs.push({
        chainIdx: p.chainIdx,
        via: "seekerPool",
        from: rec.from,
        proveMs,
        gasUsed: rec.gasUsed.toString(),
        tx: h,
        url: `${EXPLORERS[84532]}/tx/${h}`,
      });
      console.log(`  PoolJoin[${p.chainIdx}] proved in ${proveMs}ms | gas=${rec.gasUsed} | from=${rec.from} | ${EXPLORERS[84532]}/tx/${h}`);
    }
  } else {
    for (const p of players) {
      const h = await p.depositorWal.writeContract({
        address: gameAddr,
        abi: gameAbi,
        functionName: "joinRound",
        args: [roundId, p.identity.commitment],
        value: rOpen.betAmount,
      });
      const rec = await basePub.waitForTransactionReceipt({ hash: h });
      progress.landed[`join${p.chainIdx}`] = h;
      joinTxs.push({ chainIdx: p.chainIdx, depositor: p.depositorAcc.address, from: rec.from, tx: h, url: `${EXPLORERS[84532]}/tx/${h}` });
    }
  }

  // 4. Generate REAL Semaphore v4 Groth16 proofs & submit sealed bets via PRODUCTION relayer
  console.log(`\n[4/8] Generating & submitting ${players.length} REAL Semaphore v4 Groth16 proofs via ${RELAY_URL ? "production relayer" : "local relayer"}...`);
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
      ? (await relay("submitSealedBet", { roundId: roundId.toString(), proof: jsonProof(proof) }, gameAddr)).hash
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
    console.log(`  SealedBet[${p.chainIdx}] proved in ${proveMs}ms | gas=${rec.gasUsed} | from=${rec.from} | ${EXPLORERS[84532]}/tx/${h}`);
  }

  // 5. Wait for targetBlock and closeRound
  console.log(`\n[5/8] Waiting for Base Sepolia block > ${rOpen.targetBlock}...`);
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

  // 6. Wait for Reactive Lasna settleRound callback
  console.log("\n[6/8] Waiting for Reactive Lasna RSC react() + settleRound callback on Base Sepolia...");
  let settled = null;
  let settleLog = null;
  let lasnaLog = null;
  let treasureLog = null;
  let treasureFailLog = null;

  for (let i = 0; i < 60; i++) {
    settled = await basePub.readContract({ address: gameAddr, abi: gameAbi, functionName: "getRound", args: [roundId] });
    if (Number(settled.state) >= 3) {
      settleLog = await findLogTx(basePub, gameAddr, gameAbi, "RoundSettled", closeRec.blockNumber, { roundId });
      if (settleLog) console.log(`  ✓ Base settleRound cb tx: ${EXPLORERS[84532]}/tx/${settleLog.transactionHash}`);
      break;
    }
    await sleep(2000);
  }

  if (!settled || Number(settled.state) < 3) {
    throw new Error(`Timed out waiting for settleRound callback. Check https://lasna.reactscan.net/address/${rscAddr}`);
  }

  const winIdx = Number(settled.winningChainIdx);
  const winDest = destinations[winIdx];
  const settleBlock = settleLog ? await basePub.getBlock({ blockNumber: settleLog.blockNumber }) : null;
  const fullLoopSeconds = settleBlock
    ? Number(settleBlock.timestamp - closeBlock.timestamp)
    : Math.round((Date.now() - tCloseStart) / 1000);
  console.log(`  Winning Chain: [${winIdx}] ${winDest.name} (${winDest.chainId}) | Full-loop latency: ~${fullLoopSeconds}s`);
  console.log(`  Stealth Treasure Addr: ${settled.treasureStealth} (${EXPLORERS[winDest.chainId]}/address/${settled.treasureStealth})`);

  // 7. Reveal winning bet via PRODUCTION relayer
  const winner = players.find((p) => p.chainIdx === winIdx) || null;
  let revealTx = null;
  if (winner) {
    console.log(`\n[7/8] Revealing winning bet via ${RELAY_URL ? "production relayer" : "local relayer"}...`);
    revealTx = RELAY_URL
      ? (
          await relay(
            "revealWinningBet",
            { roundId: roundId.toString(), chainIdx: winner.chainIdx, salt: winner.salt, recipient: winner.recipient },
            gameAddr
          )
        ).hash
      : await relayerWal.writeContract({
          address: gameAddr,
          abi: gameAbi,
          functionName: "revealWinningBet",
          args: [roundId, winner.chainIdx, winner.salt, winner.recipient],
        });
    const rr = await basePub.waitForTransactionReceipt({ hash: revealTx });
    if (rr.status !== "success") throw new Error(`revealWinningBet reverted: ${revealTx}`);
    progress.landed.revealWinningBet = revealTx;
    console.log(`  revealWinningBet tx (from=${rr.from}): ${EXPLORERS[84532]}/tx/${revealTx}`);
  }

  // 8. Wait for revealDeadline -> finalizeRound -> claimPayout via PRODUCTION relayer
  console.log(`\n[8/8] Waiting for revealDeadline (${settled.revealDeadline}) -> finalizing & claiming to fresh wallet ${winner?.recipient}...`);
  const findTreasure = async () => {
    const pub = pubByChain[winDest.chainId];
    if (!pub || treasureLog) return;
    const fromBlk = winDest.chainId === 84532 ? closeRec.blockNumber : startByChain[winDest.chainId];
    treasureLog = await findLogTx(pub, winDest.vault, vaultAbi, "TreasureLanded", fromBlk, { roundId });
    if (treasureLog) {
      console.log(`  ✓ ${winDest.name} TreasureLanded cb tx: ${EXPLORERS[winDest.chainId]}/tx/${treasureLog.transactionHash}`);
      return;
    }
    if (!treasureFailLog && CALLBACK_PROXIES[winDest.chainId]) {
      treasureFailLog = await findLogTx(pub, CALLBACK_PROXIES[winDest.chainId], [CALLBACK_FAILURE_EVENT], "CallbackFailure", fromBlk, {
        target_: winDest.vault,
      });
      if (treasureFailLog) {
        console.log(`  ✗ ${winDest.name} callback delivered but FAILED (CallbackFailure): ${EXPLORERS[winDest.chainId]}/tx/${treasureFailLog.transactionHash}`);
      }
    }
  };

  while (true) {
    await findTreasure();
    if (!lasnaLog) {
      lasnaLog = await findLogTx(lasnaPub, rscAddr, rscAbi, "TreasureDispatched", startBlockLasna, { roundId });
      if (lasnaLog) console.log(`  ✓ Lasna react() tx found: ${EXPLORERS[5318007]}/tx/${lasnaLog.transactionHash}`);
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
      ? (await relay("claimPayout", { roundId: roundId.toString(), recipient: winner.recipient }, gameAddr)).hash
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
    console.log(`  claimPayout tx (from=${cr.from}): ${EXPLORERS[84532]}/tx/${claimTx}`);
    console.log(`  Fresh payout wallet ${winner.recipient} received +${formatEther(balAfter - balBefore)} ETH!`);
  }

  for (let i = 0; i < 40 && (!lasnaLog || !treasureLog); i++) {
    if (!lasnaLog) lasnaLog = await findLogTx(lasnaPub, rscAddr, rscAbi, "TreasureDispatched", startBlockLasna, { roundId });
    await findTreasure();
    if (!lasnaLog || (!treasureLog && !treasureFailLog)) await sleep(3000);
  }

  if (treasureFailLog) {
    throw new Error(`Destination callback failed with CallbackFailure: ${treasureFailLog.transactionHash}`);
  }
  const stealthBal = pubByChain[winDest.chainId]
    ? await pubByChain[winDest.chainId].getBalance({ address: settled.treasureStealth })
    : 0n;

  const fromOf = async (hash, client = basePub) => (hash ? (await client.getTransaction({ hash })).from : null);
  const withFrom = async (hash, chainId = 84532) =>
    hash ? { hash, url: `${EXPLORERS[chainId]}/tx/${hash}`, from: await fromOf(hash, pubByChain[chainId]) } : null;

  const openObj = await withFrom(openTx);
  const closeObj = await withFrom(closeTx);
  const revealObj = await withFrom(revealTx);
  const finalizeObj = await withFrom(finalizeTx);
  const claimObj = await withFrom(claimTx);
  const lasnaObj = lasnaLog ? await withFrom(lasnaLog.transactionHash, 5318007) : null;
  const settleObj = settleLog ? await withFrom(settleLog.transactionHash, 84532) : null;
  const landObj = treasureLog
    ? {
        chainId: winDest.chainId,
        chainName: winDest.name,
        hash: treasureLog.transactionHash,
        url: `${EXPLORERS[winDest.chainId]}/tx/${treasureLog.transactionHash}`,
        from: await fromOf(treasureLog.transactionHash, pubByChain[winDest.chainId]),
        stealthBountyETH: formatEther(stealthBal),
      }
    : null;

  // Programmatic unlinkability check: NONE of the 3 player deposit wallets may appear as `from` on ANY round tx!
  const depositWalletsLower = new Set(players.map((p) => p.depositorAcc.address.toLowerCase()));
  const roundFroms = [
    ["openRound", openObj?.from],
    ...joinTxs.map((j) => [`join[${j.chainIdx}]`, j.from]),
    ...betTxs.map((b) => [`sealedBet[${b.chainIdx}]`, b.from]),
    ["closeRound", closeObj?.from],
    ["lasnaReact", lasnaObj?.from],
    ["landTreasure", landObj?.from],
    ["settleRound", settleObj?.from],
    ["revealWinningBet", revealObj?.from],
    ["finalizeRound", finalizeObj?.from],
    ["claimPayout", claimObj?.from],
  ];
  const leaked = roundFroms.filter(([, f]) => f && depositWalletsLower.has(f.toLowerCase()));
  if (poolAddr && leaked.length > 0) {
    throw new Error(`UNLINKABILITY VIOLATION: deposit wallet appeared on round tx: ${JSON.stringify(leaked)}`);
  }
  console.log(`\n✓ Unlinkability verified: 0/${roundFroms.length} round txs sent by any of the 3 player deposit wallets!`);

  const trace = {
    version: dep.version || "v2",
    gameAddress: gameAddr,
    poolAddress: poolAddr,
    rscAddress: rscAddr,
    completedAt: new Date().toISOString(),
    zkLevel: poolAddr
      ? "Phase 1+ — Shielded SeekerPool Groth16 Joins + Semaphore v4 Groth16 Sealed Bets"
      : "Phase 1 — Full ZK (Live Semaphore v4 Groth16 on Base Sepolia)",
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
    sentVia: RELAY_URL
      ? { poolJoinBetRevealClaim: "http-relayer", endpoint: RELAY_URL }
      : { poolJoinBetRevealClaim: "ephemeral-wallets" },
    hasWinner: !!revealTx,
    playerDepositWalletsAbsentFromRoundTxs: leaked.length === 0,
    playerDepositWallets: players.map((p) => p.depositorAcc.address),
    unlinkableWalletsForWinner: winner && revealTx
      ? {
          poolDepositor: winner.depositorAcc.address,
          relayerJoin: joinTxs.find((j) => j.chainIdx === winner.chainIdx)?.from,
          relayerBet: betTxs.find((b) => b.chainIdx === winner.chainIdx)?.from,
          relayerReveal: revealObj?.from,
          payoutRecipient: winner.recipient,
          payoutReceivedETH: formatEther(balAfter - balBefore),
        }
      : null,
    txs: {
      poolDeposits: poolDepositTxs,
      openRound: openObj,
      joins: joinTxs,
      sealedBets: betTxs,
      closeRound: closeObj,
      lasnaReact: lasnaObj,
      treasureLandedCallback: landObj,
      settleRoundCallback: settleObj,
      revealWinningBet: revealObj,
      finalizeRound: finalizeObj,
      claimPayout: claimObj,
    },
  };

  saveRoundTrace(trace, { latest: true });
  console.log(`\nSUCCESS! Pool-joined Round #${roundId} saved to deployments/testnet-loop.json (previous rounds preserved)`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message || err);
  if (progress.roundId) {
    const partialFile = resolve(ROOT, `deployments/testnet-loop-partial-round${progress.roundId}.json`);
    writeFileSync(
      partialFile,
      JSON.stringify({ ...progress, failedAt: new Date().toISOString(), error: String(err.message || err) }, null, 2)
    );
    console.error(`Partial progress (only txs that actually landed) written to ${partialFile}`);
  }
  process.exit(1);
});
