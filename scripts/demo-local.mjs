#!/usr/bin/env node
/**
 * ChainSeek — One-command Local End-to-End Anvil Demo (REAL Semaphore v4 Groth16 ZK Proofs)
 *
 * Starts an ephemeral Anvil node (or connects to ANVIL_RPC if provided), deploys:
 *   - Real PoseidonT3 + SemaphoreVerifier + Semaphore v4
 *   - MockSystemContract etched at 0x8888888888888888888888888888888888888888
 *   - ChainSeekReactive (Lasna RSC)
 *   - ChainSeekGame (Base Sepolia origin)
 *   - 3x TreasureVault (Base Sepolia, Ethereum Sepolia, Reactive Lasna)
 * Then executes ONE FULL REAL ZK LOOP:
 *   openRound -> 3 anonymous joins (distinct deposit wallets) -> 3 REAL Groth16 proofs
 *   submitted by fresh relayers -> closeRound -> Lasna react() -> TreasureLanded callback
 *   + settleRound callback -> winner reveal from fresh address -> finalize -> claim to fresh recipient!
 */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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
  decodeEventLog,
  getAddress,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof } from "@semaphore-protocol/proof";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const SYSTEM_ADDR = "0x8888888888888888888888888888888888888888";
const CHAINS = [
  { idx: 0, chainId: 84532n, name: "Base Sepolia" },
  { idx: 1, chainId: 11155111n, name: "Ethereum Sepolia" },
  { idx: 2, chainId: 5318007n, name: "Reactive Lasna" },
];

// Standard Anvil deterministic test keys (local Anvil ONLY, never used on any live network)
const ANVIL_KEYS = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", // 0: deployer/operator
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", // 1: depositor A
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a", // 2: depositor B
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6", // 3: depositor C
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a", // 4: relayer 1
  "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba", // 5: relayer 2
  "0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e", // 6: fresh revealer
];

function loadArtifact(contractPath, contractName) {
  const full = resolve(ROOT, "contracts/out", contractPath, `${contractName}.json`);
  const json = JSON.parse(readFileSync(full, "utf8"));
  return {
    abi: json.abi,
    bytecode: json.bytecode.object,
    deployedBytecode: json.deployedBytecode.object,
    linkReferences: json.bytecode.linkReferences || {},
  };
}

function linkBytecode(bytecode, linkReferences, libraries) {
  let linked = bytecode.startsWith("0x") ? bytecode.slice(2) : bytecode;
  for (const [, libs] of Object.entries(linkReferences)) {
    for (const [libName, refs] of Object.entries(libs)) {
      const addr = libraries[libName];
      if (!addr) throw new Error(`Missing linked library address for ${libName}`);
      const cleanAddr = addr.replace(/^0x/, "").toLowerCase();
      for (const ref of refs) {
        const start = ref.start * 2;
        const len = ref.length * 2;
        linked = linked.slice(0, start) + cleanAddr + linked.slice(start + len);
      }
    }
  }
  return `0x${linked}`;
}

function computeSealedMessage(chainIdx, saltHex, recipient) {
  const encoded = encodeAbiParameters(
    [{ type: "uint8" }, { type: "bytes32" }, { type: "address" }],
    [chainIdx, saltHex, recipient]
  );
  return BigInt(keccak256(encoded)) >> 8n;
}

async function waitForRpc(url, retries = 30) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
      });
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Anvil RPC did not become ready at ${url}`);
}

async function rpcCall(url, method, params = []) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(`${method} failed: ${JSON.stringify(json.error)}`);
  return json.result;
}

async function main() {
  const port = 18545;
  const rpcUrl = process.env.ANVIL_RPC || `http://127.0.0.1:${port}`;
  let anvilProc = null;

  if (!process.env.ANVIL_RPC) {
    console.log(`\n[0/7] Starting ephemeral local Anvil on ${rpcUrl}...`);
    const anvilBin = process.env.ANVIL_BIN || `${process.env.HOME}/.foundry/bin/anvil`;
    anvilProc = spawn(anvilBin, ["--port", String(port), "--silent"], { stdio: "ignore" });
    await waitForRpc(rpcUrl);
  }

  try {
    const publicClient = createPublicClient({ chain: foundry, transport: http(rpcUrl) });
    const accounts = ANVIL_KEYS.map((k) => privateKeyToAccount(k));
    const wallets = accounts.map((acc) =>
      createWalletClient({ account: acc, chain: foundry, transport: http(rpcUrl) })
    );
    const deployer = wallets[0];

    const deploy = async (art, args = [], value = 0n, libraries = {}) => {
      const bytecode =
        Object.keys(art.linkReferences).length > 0
          ? linkBytecode(art.bytecode, art.linkReferences, libraries)
          : art.bytecode;
      const hash = await deployer.deployContract({
        abi: art.abi,
        bytecode,
        args,
        value,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      return { address: receipt.contractAddress, hash, gasUsed: receipt.gasUsed };
    };

    console.log("\n[1/7] Deploying REAL Semaphore v4 stack + Reactive Omni System mock...");
    const poseidonArt = loadArtifact("PoseidonT3.sol", "PoseidonT3");
    const verifierArt = loadArtifact("SemaphoreVerifier.sol", "SemaphoreVerifier");
    const semaphoreArt = loadArtifact("Semaphore.sol", "Semaphore");
    const mockSysArt = loadArtifact("MockSystemContract.sol", "MockSystemContract");
    const rscArt = loadArtifact("ChainSeekReactive.sol", "ChainSeekReactive");
    const gameArt = loadArtifact("ChainSeekGame.sol", "ChainSeekGame");
    const vaultArt = loadArtifact("TreasureVault.sol", "TreasureVault");

    // Etch MockSystemContract at Reactive's canonical 0x8888...8888
    await rpcCall(rpcUrl, "anvil_setCode", [SYSTEM_ADDR, mockSysArt.deployedBytecode]);
    await rpcCall(rpcUrl, "anvil_setBalance", [SYSTEM_ADDR, "0x56bc75e2d63100000"]); // 100 ETH

    const poseidon = await deploy(poseidonArt);
    const verifier = await deploy(verifierArt);
    const semaphore = await deploy(semaphoreArt, [verifier.address], 0n, {
      PoseidonT3: poseidon.address,
    });

    // Follow Reactive Omni 4-step deployment order
    const rsc = await deploy(rscArt, [], parseEther("0.1"));
    const betAmount = parseEther("0.0005");
    const revealDuration = 120n;
    const game = await deploy(gameArt, [
      SYSTEM_ADDR,
      rsc.address,
      semaphore.address,
      betAmount,
      3n,
      revealDuration,
      true,
    ]);

    const vaults = [];
    for (const c of CHAINS) {
      const v = await deploy(vaultArt, [SYSTEM_ADDR, rsc.address, c.name, parseEther("0.0001")]);
      // Fund small treasure beacon bounty
      const fundTx = await deployer.sendTransaction({ to: v.address, value: parseEther("0.001") });
      await publicClient.waitForTransactionReceipt({ hash: fundTx });
      vaults.push({ ...c, address: v.address });
    }

    const cfgHash = await deployer.writeContract({
      address: rsc.address,
      abi: rscArt.abi,
      functionName: "configureAndSubscribe",
      args: [
        84532n,
        game.address,
        vaults.map((v) => v.chainId),
        vaults.map((v) => v.address),
        vaults.map((v) => v.name),
      ],
    });
    await publicClient.waitForTransactionReceipt({ hash: cfgHash });

    console.log("  PoseidonT3:         ", poseidon.address);
    console.log("  SemaphoreVerifier:  ", verifier.address);
    console.log("  Semaphore v4:       ", semaphore.address);
    console.log("  ChainSeekReactive:  ", rsc.address);
    console.log("  ChainSeekGame:      ", game.address);
    for (const v of vaults) {
      console.log(`  TreasureVault[${v.idx}] (${v.name}): ${v.address}`);
    }

    // 2. Open Round
    console.log("\n[2/7] Opening Round 1 (targetBlock = block.number + 12, Semaphore v4 ZK enabled)...");
    const roundSalt = keccak256("0x636861696e7365656b2d6c6f63616c2d64656d6f");
    const openHash = await deployer.writeContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "openRound",
      args: [12n, roundSalt],
    });
    await publicClient.waitForTransactionReceipt({ hash: openHash });
    const roundId = 1n;
    const roundOpen = await publicClient.readContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "getRound",
      args: [roundId],
    });
    console.log(`  openRound tx: ${openHash} (targetBlock=${roundOpen.targetBlock}, groupId=${roundOpen.semaphoreGroupId})`);

    // 3. Three players join anonymously from 3 distinct deposit wallets
    console.log("\n[3/7] 3 Players joining anonymously (Semaphore v4 identity commitments)...");
    const players = [
      {
        label: "Alice",
        depositorWallet: wallets[1],
        relayerWallet: wallets[4],
        identity: new Identity("chainseek-local-alice"),
        chainIdx: 0,
        salt: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        payoutRecipient: getAddress("0x000000000000000000000000000000000000a11c"),
      },
      {
        label: "Bob",
        depositorWallet: wallets[2],
        relayerWallet: wallets[5],
        identity: new Identity("chainseek-local-bob"),
        chainIdx: 1,
        salt: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        payoutRecipient: getAddress("0x000000000000000000000000000000000000b0b0"),
      },
      {
        label: "Carol",
        depositorWallet: wallets[3],
        relayerWallet: wallets[4],
        identity: new Identity("chainseek-local-carol"),
        chainIdx: 2,
        salt: "0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
        payoutRecipient: getAddress("0x000000000000000000000000000000000000ca01"),
      },
    ];

    const joinTxs = [];
    for (const p of players) {
      const h = await p.depositorWallet.writeContract({
        address: game.address,
        abi: gameArt.abi,
        functionName: "joinRound",
        args: [roundId, p.identity.commitment],
        value: betAmount,
      });
      await publicClient.waitForTransactionReceipt({ hash: h });
      joinTxs.push({ player: p.label, depositor: p.depositorWallet.account.address, tx: h });
      console.log(`  ${p.label} joined from ${p.depositorWallet.account.address} -> tx ${h}`);
    }

    // 4. Generate REAL Semaphore v4 Groth16 proofs & submit from fresh relayers
    console.log("\n[4/7] Generating & submitting 3 REAL Semaphore v4 Groth16 sealed bets via fresh relayers...");
    const group = new Group(players.map((p) => p.identity.commitment));
    const betTxs = [];
    for (const p of players) {
      const sealedMsg = computeSealedMessage(p.chainIdx, p.salt, p.payoutRecipient);
      const t0 = Date.now();
      const proof = await generateProof(p.identity, group, sealedMsg, roundId);
      const offchainOk = await verifyProof(proof);
      if (!offchainOk) throw new Error(`Off-chain proof verify failed for ${p.label}`);
      const proveMs = Date.now() - t0;

      const solProof = {
        merkleTreeDepth: BigInt(proof.merkleTreeDepth),
        merkleTreeRoot: BigInt(proof.merkleTreeRoot),
        nullifier: BigInt(proof.nullifier),
        message: BigInt(proof.message),
        scope: BigInt(proof.scope),
        points: proof.points.map((x) => BigInt(x)),
      };

      const h = await p.relayerWallet.writeContract({
        address: game.address,
        abi: gameArt.abi,
        functionName: "submitSealedBet",
        args: [roundId, solProof],
      });
      const rec = await publicClient.waitForTransactionReceipt({ hash: h });
      betTxs.push({ player: p.label, relayer: p.relayerWallet.account.address, tx: h, proveMs, gasUsed: rec.gasUsed.toString() });
      console.log(
        `  ${p.label} sealed bet relayed by ${p.relayerWallet.account.address} | proved in ${proveMs}ms | on-chain Groth16 gas=${rec.gasUsed} | tx ${h}`
      );
    }

    // 5. Mine past targetBlock and closeRound (Origin tx)
    console.log("\n[5/7] Mining past targetBlock and closing Round 1 on Base Sepolia (origin)...");
    const curBlock = await publicClient.getBlockNumber();
    const blocksToMine = Number(roundOpen.targetBlock - curBlock) + 2;
    if (blocksToMine > 0) {
      await rpcCall(rpcUrl, "anvil_mine", [`0x${blocksToMine.toString(16)}`]);
    }
    const closeHash = await deployer.writeContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "closeRound",
      args: [roundId],
    });
    const closeRec = await publicClient.waitForTransactionReceipt({ hash: closeHash });
    const roundClosed = await publicClient.readContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "getRound",
      args: [roundId],
    });
    console.log(`  closeRound tx: ${closeHash} | seed=${roundClosed.seed.toString().slice(0, 24)}...`);

    // 6. Simulate Reactive Lasna react() + Callback Proxy delivering BOTH callbacks
    console.log("\n[6/7] Executing Reactive Lasna RSC react() -> delivering TreasureLanded + settleRound callbacks...");
    await rpcCall(rpcUrl, "anvil_impersonateAccount", [SYSTEM_ADDR]);
    const sysWallet = createWalletClient({
      account: SYSTEM_ADDR,
      chain: foundry,
      transport: http(rpcUrl),
    });

    const roundClosedTopic0 = await publicClient.readContract({
      address: rsc.address,
      abi: rscArt.abi,
      functionName: "ROUND_CLOSED_TOPIC_0",
    });

    const logData = encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }],
      [roundClosed.seed, roundClosed.numChains, roundClosed.pot, roundClosed.betCount]
    );

    const reactHash = await sysWallet.writeContract({
      address: rsc.address,
      abi: rscArt.abi,
      functionName: "react",
      args: [
        {
          chainId: 84532n,
          contractAddress: game.address,
          topic0: roundClosedTopic0,
          topic1: roundId,
          topic2: 0n,
          topic3: 0n,
          data: logData,
          blockNumber: closeRec.blockNumber,
          opCode: 2n,
          blockHash: BigInt(closeRec.blockHash),
          txHash: BigInt(closeHash),
          logIndex: 0n,
        },
      ],
    });
    await publicClient.waitForTransactionReceipt({ hash: reactHash });

    // Deliver Callback 1 (TreasureVault.landTreasure) and Callback 2 (ChainSeekGame.settleRound)
    const sim0 = await publicClient.simulateContract({
      address: SYSTEM_ADDR,
      abi: mockSysArt.abi,
      functionName: "deliverCallback",
      args: [0n],
      account: deployer.account,
      gas: 1_000_000n,
    });
    if (!sim0.result[0]) {
      throw new Error(`Callback 0 (landTreasure) reverted: ${sim0.result[1]}`);
    }
    const cbTreasureHash = await deployer.writeContract({
      address: SYSTEM_ADDR,
      abi: mockSysArt.abi,
      functionName: "deliverCallback",
      args: [0n],
      gas: 1_000_000n,
    });
    await publicClient.waitForTransactionReceipt({ hash: cbTreasureHash });

    const sim1 = await publicClient.simulateContract({
      address: SYSTEM_ADDR,
      abi: mockSysArt.abi,
      functionName: "deliverCallback",
      args: [1n],
      account: deployer.account,
      gas: 1_000_000n,
    });
    if (!sim1.result[0]) {
      throw new Error(`Callback 1 (settleRound) reverted: ${sim1.result[1]}`);
    }
    const cbSettleHash = await deployer.writeContract({
      address: SYSTEM_ADDR,
      abi: mockSysArt.abi,
      functionName: "deliverCallback",
      args: [1n],
      gas: 1_000_000n,
    });
    await publicClient.waitForTransactionReceipt({ hash: cbSettleHash });

    const settled = await publicClient.readContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "getRound",
      args: [roundId],
    });
    const winningChain = vaults[Number(settled.winningChainIdx)];
    const stealthBal = await publicClient.getBalance({ address: settled.treasureStealth });
    console.log(`  Lasna react() tx:          ${reactHash}`);
    console.log(`  TreasureLanded cb tx:      ${cbTreasureHash} on ${winningChain.name} (${winningChain.chainId})`);
    console.log(`  Stealth treasure address:  ${settled.treasureStealth} (bounty balance=${formatEther(stealthBal)} ETH)`);
    console.log(`  ChainSeek settleRound tx:  ${cbSettleHash}`);

    // 7. Winner reveals from fresh address, finalize after timestamp deadline, claim to fresh recipient
    console.log("\n[7/7] Winner revealing from fresh address -> finalizing -> claiming to unlinkable payout wallet...");
    const winner = players[Number(settled.winningChainIdx)];
    const revealHash = await wallets[6].writeContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "revealWinningBet",
      args: [roundId, winner.chainIdx, winner.salt, winner.payoutRecipient],
    });
    await publicClient.waitForTransactionReceipt({ hash: revealHash });

    await rpcCall(rpcUrl, "evm_increaseTime", [Number(revealDuration) + 5]);
    await rpcCall(rpcUrl, "evm_mine", []);

    const finalizeHash = await deployer.writeContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "finalizeRound",
      args: [roundId],
    });
    await publicClient.waitForTransactionReceipt({ hash: finalizeHash });

    const balBefore = await publicClient.getBalance({ address: winner.payoutRecipient });
    const claimHash = await wallets[5].writeContract({
      address: game.address,
      abi: gameArt.abi,
      functionName: "claimPayout",
      args: [roundId, winner.payoutRecipient],
    });
    await publicClient.waitForTransactionReceipt({ hash: claimHash });
    const balAfter = await publicClient.getBalance({ address: winner.payoutRecipient });

    console.log(`  Winner:            ${winner.label} (picked chain ${winner.chainIdx}: ${winningChain.name})`);
    console.log(`  Depositor wallet:  ${winner.depositorWallet.account.address}`);
    console.log(`  Relayer wallet:    ${winner.relayerWallet.account.address}`);
    console.log(`  Revealer wallet:   ${wallets[6].account.address}`);
    console.log(`  Payout wallet:     ${winner.payoutRecipient} (received +${formatEther(balAfter - balBefore)} ETH!)`);
    console.log(`  revealWinningBet:  ${revealHash}`);
    console.log(`  finalizeRound:     ${finalizeHash}`);
    console.log(`  claimPayout:       ${claimHash}`);

    const summary = {
      network: "local-anvil",
      zkLevel: "Phase 1 — Full ZK (Real Semaphore v4 Groth16)",
      contracts: {
        poseidonT3: poseidon.address,
        semaphoreVerifier: verifier.address,
        semaphoreV4: semaphore.address,
        reactiveSystemMock: SYSTEM_ADDR,
        chainSeekReactive: rsc.address,
        chainSeekGame: game.address,
        treasureVaults: Object.fromEntries(vaults.map((v) => [v.name, v.address])),
      },
      loop: {
        roundId: roundId.toString(),
        winningChainIdx: Number(settled.winningChainIdx),
        winningChainName: winningChain.name,
        winningChainId: winningChain.chainId.toString(),
        treasureStealth: settled.treasureStealth,
        openRoundTx: openHash,
        joinTxs,
        betTxs,
        closeRoundTx: closeHash,
        lasnaReactTx: reactHash,
        treasureLandedCallbackTx: cbTreasureHash,
        settleRoundCallbackTx: cbSettleHash,
        revealTx: revealHash,
        finalizeTx: finalizeHash,
        claimTx: claimHash,
        winnerPayoutETH: formatEther(balAfter - balBefore),
      },
    };

    mkdirSync(resolve(ROOT, "deployments"), { recursive: true });
    writeFileSync(resolve(ROOT, "deployments/local-demo-run.json"), JSON.stringify(summary, null, 2));
    console.log("\nSUCCESS! Full local Semaphore v4 + Reactive Omni loop verified end-to-end.");
    console.log("Saved full trace to deployments/local-demo-run.json");
  } finally {
    if (anvilProc) anvilProc.kill("SIGTERM");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
