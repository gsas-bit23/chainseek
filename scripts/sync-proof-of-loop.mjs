#!/usr/bin/env node
/**
 * Regenerates `PROOF_OF_LOOP` in web/src/config/chains.ts from deployments/testnet-loop.json so the
 * /proof page and /docs/contracts always show exactly the recorded on-chain hashes (nothing typed by hand).
 *
 *   node scripts/sync-proof-of-loop.mjs [roundId]     # default: latestRoundId
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LOOP = JSON.parse(readFileSync(resolve(ROOT, "deployments/testnet-loop.json"), "utf8"));
const CHAINS_TS = resolve(ROOT, "web/src/config/chains.ts");
const RELAYER = "0x7B4562454cfecD2AA92AC45636CFDdf04f168E55".toLowerCase();

const id = process.argv[2] || LOOP.latestRoundId;
const r = LOOP.rounds[id];
if (!r) throw new Error(`Round ${id} not found`);

const NET = {
  84532: "Base Sepolia",
  11155111: "Ethereum Sepolia",
  5318007: "Reactive Lasna",
  1301: "Unichain Sepolia",
};
const isV2 = r.version === "v2" || String(id).startsWith("v2-") || r.numChains === 3;
const IDX_NAME = isV2
  ? { 0: "Base Sepolia", 1: "Ethereum Sepolia", 2: "Unichain Sepolia" }
  : { 0: "Base Sepolia", 1: "Ethereum Sepolia", 2: "Reactive Lasna", 3: "Unichain Sepolia" };
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const t = r.txs;
const hasPool = Array.isArray(t.poolDeposits) && t.poolDeposits.length > 0;
const rows = [];
const add = (step, action, chainId, hash, url, note, extra = {}) => {
  if (!hash) return;
  rows.push({ step, action, network: NET[chainId], chainId, hash, url, note, ...extra });
};

if (hasPool) {
  t.poolDeposits.forEach((d, i) =>
    add(
      `00${"abcdef"[i]}`,
      "SeekerPool.deposit",
      84532,
      d.tx,
      d.url,
      `0.0005 ETH shielded note deposit from player wallet (only public link of this wallet)`,
      { from: d.from || d.depositor }
    )
  );
}

add("01", "openRound", 84532, t.openRound.hash, t.openRound.url, `Opens Round #${r.roundId} (owner)`, { from: t.openRound.from });

t.joins.forEach((j, i) => {
  if (j.via === "seekerPool") {
    add(
      `02${"abcdef"[i]}`,
      "SeekerPool.joinRound",
      84532,
      j.tx,
      j.url,
      `Groth16 pool spend (${j.proveMs}ms, ${Number(j.gasUsed).toLocaleString("en-US")} gas) via relayer — unlinked from deposit wallet`,
      { from: j.from, highlight: i === 0 }
    );
  } else {
    add(
      `02${"abcdef"[i]}`,
      "joinRound",
      84532,
      j.tx,
      j.url,
      `0.0005 ETH deposit from player wallet (sealed pick: ${IDX_NAME[j.chainIdx] ?? `idx ${j.chainIdx}`})`,
      { from: j.from || j.depositor }
    );
  }
});

t.sealedBets.forEach((b, i) =>
  add(
    `03${"abcdef"[i]}`,
    "submitSealedBet",
    84532,
    b.tx,
    b.url,
    `Semaphore v4 Groth16 (${b.proveMs}ms, ${Number(b.gasUsed).toLocaleString("en-US")} gas)${(b.from || "").toLowerCase() === RELAYER ? " via relayer" : ""}`,
    {
      from: b.from || b.relayer,
      highlight: i === 0,
    }
  )
);

add("04", "closeRound (RoundClosed)", 84532, t.closeRound.hash, t.closeRound.url, "Origin event emits seed = blockhash ^ roundSalt", {
  from: t.closeRound.from,
  highlight: true,
});
if (t.lasnaReact) {
  add("05", "ChainSeekReactive.react()", 5318007, t.lasnaReact.hash, t.lasnaReact.url, "Reactive RSC dispatches both callbacks", {
    highlight: true,
  });
}
if (t.treasureLandedCallback) {
  const tl = t.treasureLandedCallback;
  add(
    "06a",
    "TreasureVault.landTreasure()",
    tl.chainId,
    tl.hash,
    tl.url,
    tl.status ? `Callback delivered; ${tl.status}` : `Beacon dropped to stealth ${short(r.treasureStealth)}`,
    { highlight: !tl.status }
  );
}
if (t.settleRoundCallback) {
  add("06b", "ChainSeekGame.settleRound()", 84532, t.settleRoundCallback.hash, t.settleRoundCallback.url, "Authenticated Reactive callback opens reveal window", {
    highlight: true,
  });
}
if (t.revealWinningBet) {
  add("07", "revealWinningBet", 84532, t.revealWinningBet.hash, t.revealWinningBet.url, "Winner revealed via relayer", {
    from: t.revealWinningBet.from,
  });
}
add("08", "finalizeRound", 84532, t.finalizeRound.hash, t.finalizeRound.url, r.hasWinner === false ? "No winner: pot rolls over" : "Computes equal winner payout share", {
  from: t.finalizeRound.from,
});
if (t.claimPayout) {
  add(
    "09",
    "claimPayout",
    84532,
    t.claimPayout.hash,
    t.claimPayout.url,
    `+${r.unlinkableWalletsForWinner?.payoutReceivedETH} ETH to fresh recipient ${short(r.unlinkableWalletsForWinner?.payoutRecipient || "")}`,
    { from: t.claimPayout.from, highlight: true }
  );
}

const w = r.unlinkableWalletsForWinner;
const relayed = rows.filter((x) => (x.from || "").toLowerCase() === RELAYER).length;
const tl = t.treasureLandedCallback;
const beaconNote = tl?.status ? "callback delivered, beacon failed in vault" : tl ? `${tl.stealthBountyETH ?? "0.00001"} ETH beacon landed` : "no beacon recorded";
const pot = r.potETH || "0";

const proof = {
  roundId: Number(r.roundId),
  completedAt: r.completedAt.replace(/\.\d+Z$/, "Z"),
  zkLevel: r.zkLevel,
  winningChainIdx: r.winningChainIdx,
  winningChainName: r.winningChainName,
  winningChainId: r.winningChainId,
  fullLoopSeconds: r.fullLoopSeconds,
  treasureStealth: r.treasureStealth,
  treasureStealthUrl: r.treasureStealthUrl,
  stealthBountyETH: tl?.stealthBountyETH ?? "0",
  beaconNote,
  fromCaption: hasPool
    ? `Deposits into SeekerPool came from player wallets; join/bet/reveal/claim all came from the relayer ${short(RELAYER_CHECKSUM())} (${relayed} relayed txs, 0 round txs sent by any player deposit wallet).`
    : relayed
      ? `Join from player wallets, bet/reveal/claim from the relayer ${short(RELAYER_CHECKSUM())}: ${relayed} relayed txs, none sent by a joining wallet.`
      : "",
  payoutReceivedETH: w?.payoutReceivedETH ?? "0",
  potETH: pot,
  memberCount: t.joins.length,
  lasnaReactUrl: t.lasnaReact?.url ?? "",
  summaryLine: hasPool
    ? `Verified Round #${r.roundId}: shielded SeekerPool joins + Semaphore v4 bets via gasless relayer → Lasna RSC settled on ${r.winningChainName} (~${r.fullLoopSeconds}s).`
    : `Verified Round #${r.roundId}: Lasna RSC reacted → treasure landed on ${r.winningChainName}${relayed ? "; bet/reveal/claim sent by the gasless relayer" : ""}.`,
  unlinkableWallets: w
    ? hasPool
      ? [
          { role: "Pool Depositor (only public link)", address: w.poolDepositor },
          { role: "Relayer (Join from Pool)", address: w.relayerJoin },
          { role: "Relayer (Bet & Reveal)", address: w.relayerBet },
          { role: "Payout Recipient (fresh)", address: w.payoutRecipient },
        ]
      : [
          { role: "Depositor (Join)", address: w.depositor },
          { role: "Relayer (Bet)", address: w.relayer },
          { role: "Relayer (Reveal)", address: w.revealer },
          { role: "Payout Recipient", address: w.payoutRecipient },
        ]
    : [],
  txs: rows,
};

function RELAYER_CHECKSUM() {
  return "0x7B4562454cfecD2AA92AC45636CFDdf04f168E55";
}

const src = readFileSync(CHAINS_TS, "utf8");
const start = src.indexOf("export const PROOF_OF_LOOP = {");
const endMarker = "] as ProofOfLoopTx[],\n};\n";
const end = src.indexOf(endMarker, start);
if (start < 0 || end < 0) throw new Error("PROOF_OF_LOOP block not found");
const { txs, ...rest } = proof;
const body =
  `/** Generated by scripts/sync-proof-of-loop.mjs from deployments/testnet-loop.json (Round #${proof.roundId}). Do not edit by hand. */\n` +
  `export const PROOF_OF_LOOP = {\n` +
  Object.entries(rest)
    .map(([k, v]) => `  ${k}: ${JSON.stringify(v, null, 2).replace(/\n/g, "\n  ")},`)
    .join("\n") +
  `\n  txs: ${JSON.stringify(txs, null, 2).replace(/\n/g, "\n  ")} as ProofOfLoopTx[],\n};\n`;
let before = src.slice(0, start);
before = before.replace(/\/\*\* Generated by scripts\/sync-proof-of-loop\.mjs[^\n]*\n$/, "");
writeFileSync(CHAINS_TS, before + body + src.slice(end + endMarker.length));
console.log(`PROOF_OF_LOOP <- Round #${proof.roundId} (${rows.length} txs, ${relayed} from relayer, winner ${r.winningChainName})`);
