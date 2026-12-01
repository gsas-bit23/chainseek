#!/usr/bin/env node
/**
 * ChainSeek — v2 redeploy: 3-chain RSC with configurable callback gas.
 *
 * Deploys a fresh ChainSeekReactive (Lasna), ChainSeekGame (Base Sepolia, defaultNumChains=3) and
 * TreasureVaults on Base Sepolia, Ethereum Sepolia and Unichain Sepolia (all bound to the new RSC as
 * their immutable callback sender), then configures EXACTLY three destinations
 *   [0] Base Sepolia 84532, [1] Ethereum Sepolia 11155111, [2] Unichain Sepolia 1301
 * (no Lasna slot), sets per-chain landTreasure gas from live eth_estimateGas, and funds reserves.
 *
 * Every step is checkpointed in deployments/redeploy-v2-progress.json, so a re-run resumes instead
 * of redeploying. Reads PRIVATE_KEY from WALLET_ENV in-process; never prints it.
 *
 *   node scripts/redeploy-3chain.mjs            # run / resume all steps
 *   node scripts/redeploy-3chain.mjs --estimate # only (re)estimate landTreasure gas on the new vaults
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
  parseAbi,
  defineChain,
  encodeFunctionData,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia, unichainSepolia } from "viem/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const PROGRESS = resolve(ROOT, "deployments/redeploy-v2-progress.json");

const lasnaChain = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: [process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/"] } },
  testnet: true,
});

const SYSTEM = "0x8888888888888888888888888888888888888888";
const SEMAPHORE_V4 = "0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D";

const NETS = {
  lasna: { chain: lasnaChain, rpc: process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/", explorer: "https://lasna.reactscan.net" },
  base: {
    chain: baseSepolia, rpc: process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org", explorer: "https://sepolia.basescan.org",
    chainId: 84532, name: "Base Sepolia", proxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585",
    bounty: parseEther("0.00001"), depositTo: parseEther("0.004"), direct: parseEther("0.0005"),
  },
  eth: {
    chain: sepolia, rpc: process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com", explorer: "https://sepolia.etherscan.io",
    chainId: 11155111, name: "Ethereum Sepolia", proxy: "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4",
    bounty: parseEther("0.00001"), depositTo: parseEther("0.002"), direct: parseEther("0.0005"),
  },
  uni: {
    chain: unichainSepolia, rpc: process.env.UNICHAIN_SEPOLIA_RPC || "https://sepolia.unichain.org", explorer: "https://sepolia.uniscan.xyz",
    chainId: 1301, name: "Unichain Sepolia", proxy: "0x775c9B990ADe401060B78D0e98684eEf8d2466C1",
    bounty: parseEther("0.00001"), depositTo: parseEther("0.003"), direct: parseEther("0.0005"),
  },
};
const DEST_ORDER = ["base", "eth", "uni"];

const RSC_VALUE = parseEther("0.1");
const RSC_RESERVE = parseEther("0.6");
const GAME_DEPOSIT_TO = parseEther("0.005");
const GAME_DIRECT = parseEther("0.001");
const SETTLE_GAS = 500_000n;
const MAX_GAS = 900_000n;
const MIN_GAS = 100_000n;
// Ethereum Sepolia prices new state heavily and has the largest proxy overhead (_extraGas 150k);
// never request less than this there even if the estimate is lower.
const MIN_GAS_BY_CHAIN = { eth: 850_000n };

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const match = readFileSync(envFile, "utf8").match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

function loadArtifact(file, name) {
  const json = JSON.parse(readFileSync(resolve(ROOT, "contracts/out", file, `${name}.json`), "utf8"));
  return { abi: json.abi, bytecode: json.bytecode.object };
}

const state = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, "utf8")) : { steps: {} };
const save = () => writeFileSync(PROGRESS, JSON.stringify(state, null, 2) + "\n");
const txUrl = (net, h) => `${NETS[net].explorer}/tx/${h}`;

const DEPOSIT_TO_ABI = parseAbi(["function depositTo(address receiver) external payable"]);
const PROXY_GAS_ABI = parseAbi(["function _extraGas() view returns (uint256)", "function _maxChargeGas() view returns (uint256)"]);
const LAND_ABI = parseAbi(["function landTreasure(address,uint256,address,bytes32)"]);

async function main() {
  const account = privateKeyToAccount(loadPrivateKey());
  console.log(`Owner: ${account.address}`);
  const C = {};
  for (const [k, n] of Object.entries(NETS)) {
    C[k] = {
      pub: createPublicClient({ chain: n.chain, transport: http(n.rpc) }),
      wal: createWalletClient({ account, chain: n.chain, transport: http(n.rpc) }),
    };
  }
  const fees = async (k) => {
    if (k !== "lasna") return {};
    const gp = await C.lasna.pub.getGasPrice();
    return { gasPrice: gp > 0n ? gp : 100_000_000_000n };
  };

  const balances = {};
  for (const k of Object.keys(NETS)) balances[k] = formatEther(await C[k].pub.getBalance({ address: account.address }));
  console.log("Balances:", balances);
  state.balancesBefore ??= balances;

  const rscArt = loadArtifact("ChainSeekReactive.sol", "ChainSeekReactive");
  const gameArt = loadArtifact("ChainSeekGame.sol", "ChainSeekGame");
  const vaultArt = loadArtifact("TreasureVault.sol", "TreasureVault");

  async function step(name, fn) {
    if (state.steps[name]) {
      console.log(`  [skip] ${name}: ${JSON.stringify(state.steps[name])}`);
      return state.steps[name];
    }
    const out = await fn();
    state.steps[name] = out;
    save();
    console.log(`  [done] ${name}: ${JSON.stringify(out)}`);
    return out;
  }

  async function deploy(k, art, args, value = 0n) {
    const hash = await C[k].wal.deployContract({ abi: art.abi, bytecode: art.bytecode, args, value, ...(await fees(k)) });
    const rc = await C[k].pub.waitForTransactionReceipt({ hash, timeout: 300_000 });
    if (rc.status !== "success") throw new Error(`deploy on ${k} reverted: ${hash}`);
    return { address: rc.contractAddress, tx: hash, url: txUrl(k, hash), gasUsed: rc.gasUsed.toString() };
  }

  async function send(k, req) {
    const hash = await C[k].wal.writeContract({ ...req, ...(await fees(k)) });
    const rc = await C[k].pub.waitForTransactionReceipt({ hash, timeout: 300_000 });
    if (rc.status !== "success") throw new Error(`${req.functionName} on ${k} reverted: ${hash}`);
    return { tx: hash, url: txUrl(k, hash) };
  }

  async function transfer(k, to, value) {
    const hash = await C[k].wal.sendTransaction({ to, value, ...(await fees(k)) });
    const rc = await C[k].pub.waitForTransactionReceipt({ hash, timeout: 300_000 });
    if (rc.status !== "success") throw new Error(`transfer on ${k} reverted: ${hash}`);
    return { tx: hash, url: txUrl(k, hash) };
  }

  const estimateOnly = process.argv.includes("--estimate");

  if (!estimateOnly) {
    console.log("\n[1] ChainSeekReactive on Lasna");
    await step("rscDeploy", () => deploy("lasna", rscArt, [], RSC_VALUE));
    const rsc = state.steps.rscDeploy.address;
    await step("rscReserve", async () => ({
      ...(await send("lasna", { address: SYSTEM, abi: DEPOSIT_TO_ABI, functionName: "depositTo", args: [rsc], value: RSC_RESERVE })),
      amount: formatEther(RSC_RESERVE),
    }));

    console.log("\n[2] ChainSeekGame on Base Sepolia (defaultNumChains = 3)");
    await step("gameDeploy", () =>
      deploy("base", gameArt, [NETS.base.proxy, rsc, SEMAPHORE_V4, parseEther("0.0005"), 3n, 90n, true])
    );

    console.log("\n[3] TreasureVaults");
    for (const k of DEST_ORDER) {
      await step(`vault_${k}`, () => deploy(k, vaultArt, [NETS[k].proxy, rsc, NETS[k].name, NETS[k].bounty]));
    }
  }

  // [4] Live landTreasure gas estimates from each proxy against the NEW vaults
  console.log("\n[4] landTreasure eth_estimateGas from each callback proxy (new vaults, new RSC as sender)");
  const rsc = state.steps.rscDeploy.address;
  state.gas ??= {};
  for (const k of DEST_ORDER) {
    const vault = state.steps[`vault_${k}`].address;
    const proxy = NETS[k].proxy;
    const [extraGas, maxChargeGas] = await Promise.all([
      C[k].pub.readContract({ address: proxy, abi: PROXY_GAS_ABI, functionName: "_extraGas" }),
      C[k].pub.readContract({ address: proxy, abi: PROXY_GAS_ABI, functionName: "_maxChargeGas" }),
    ]);
    // A never-used stealth address (worst case: bounty transfer creates a new account) and an unused roundId.
    const stealth = `0x${"5e".repeat(19)}${Date.now().toString(16).slice(-2).padStart(2, "0")}`;
    const data = encodeFunctionData({
      abi: LAND_ABI,
      functionName: "landTreasure",
      args: [rsc, 10n ** 12n + BigInt(Date.now() % 100000), stealth, `0x${"ab".repeat(32)}`],
    });
    const estimate = await C[k].pub.estimateGas({ account: proxy, to: vault, data });
    // Requested limit must cover the vault call plus proxy overhead (extra + charge + delivery/intrinsic)
    // with >= 25% headroom on the vault call, capped at the 900k Reactive ceiling.
    const overhead = extraGas + maxChargeGas + 60_000n;
    let want = (estimate * 125n) / 100n + overhead;
    want = ((want + 49_999n) / 50_000n) * 50_000n;
    if (want < 500_000n) want = 500_000n;
    if (MIN_GAS_BY_CHAIN[k] && want < MIN_GAS_BY_CHAIN[k]) want = MIN_GAS_BY_CHAIN[k];
    if (want > MAX_GAS) want = MAX_GAS;
    if (want < MIN_GAS) want = MIN_GAS;
    state.gas[k] = {
      chainId: NETS[k].chainId,
      landTreasureEstimate: estimate.toString(),
      proxyExtraGas: extraGas.toString(),
      proxyMaxChargeGas: maxChargeGas.toString(),
      requestedGasLimit: want.toString(),
      fitsWithHeadroom: estimate + overhead <= want,
    };
    console.log(`  ${NETS[k].name}: estimate=${estimate} extraGas=${extraGas} maxCharge=${maxChargeGas} -> request ${want}`);
  }
  save();
  if (estimateOnly) return;
  for (const k of DEST_ORDER) {
    if (!state.gas[k].fitsWithHeadroom) {
      throw new Error(`${NETS[k].name} landTreasure does not fit under ${MAX_GAS} with proxy overhead; stop before configuring.`);
    }
  }

  console.log("\n[5] configureAndSubscribe with exactly 3 destinations");
  const game = state.steps.gameDeploy.address;
  const dests = DEST_ORDER.map((k, idx) => ({ idx, chainId: NETS[k].chainId, name: NETS[k].name, vault: state.steps[`vault_${k}`].address }));
  await step("configureAndSubscribe", async () => ({
    ...(await send("lasna", {
      address: rsc,
      abi: rscArt.abi,
      functionName: "configureAndSubscribe",
      args: [84532n, game, dests.map((d) => BigInt(d.chainId)), dests.map((d) => d.vault), dests.map((d) => d.name)],
    })),
    destinations: dests,
  }));

  console.log("\n[6] Callback gas limits on the RSC");
  for (const k of DEST_ORDER) {
    const g = BigInt(state.gas[k].requestedGasLimit);
    if (g === 500_000n) continue; // default
    const prev = state.steps[`setTreasureGasLimit_${k}`];
    if (prev && BigInt(prev.gasLimit) !== g) {
      state.history ??= [];
      state.history.push({ [`setTreasureGasLimit_${k}`]: prev });
      delete state.steps[`setTreasureGasLimit_${k}`];
    }
    await step(`setTreasureGasLimit_${k}`, async () => ({
      ...(await send("lasna", { address: rsc, abi: rscArt.abi, functionName: "setTreasureGasLimit", args: [BigInt(NETS[k].chainId), g] })),
      chainId: NETS[k].chainId,
      gasLimit: g.toString(),
    }));
  }
  if (SETTLE_GAS !== 500_000n) {
    await step("setSettleGasLimit", () => send("lasna", { address: rsc, abi: rscArt.abi, functionName: "setSettleGasLimit", args: [SETTLE_GAS] }));
  }

  console.log("\n[7] Callback reserves (proxy depositTo + direct top-up)");
  await step("fund_game", async () => ({
    depositTo: await send("base", { address: NETS.base.proxy, abi: DEPOSIT_TO_ABI, functionName: "depositTo", args: [game], value: GAME_DEPOSIT_TO }),
    depositToEth: formatEther(GAME_DEPOSIT_TO),
    direct: await transfer("base", game, GAME_DIRECT),
    directEth: formatEther(GAME_DIRECT),
  }));
  for (const k of DEST_ORDER) {
    const vault = state.steps[`vault_${k}`].address;
    await step(`fund_vault_${k}`, async () => ({
      depositTo: await send(k, { address: NETS[k].proxy, abi: DEPOSIT_TO_ABI, functionName: "depositTo", args: [vault], value: NETS[k].depositTo }),
      depositToEth: formatEther(NETS[k].depositTo),
      direct: await transfer(k, vault, NETS[k].direct),
      directEth: formatEther(NETS[k].direct),
    }));
  }

  // [8] Read back on-chain config
  const read = (fn, args = []) => C.lasna.pub.readContract({ address: rsc, abi: rscArt.abi, functionName: fn, args });
  const count = await read("destinationCount");
  const onchain = [];
  for (let i = 0n; i < count; i++) {
    const [chainId, vault, name] = await read("destinations", [i]);
    onchain.push({ idx: Number(i), chainId: Number(chainId), vault, name, treasureGasLimit: (await read("treasureGasLimitFor", [chainId])).toString() });
  }
  const gameNum = await C.base.pub.readContract({ address: game, abi: gameArt.abi, functionName: "defaultNumChains" });
  state.verified = {
    destinationCount: Number(count),
    destinations: onchain,
    settleGasLimit: (await read("settleGasLimit")).toString(),
    defaultTreasureGasLimit: (await read("defaultTreasureGasLimit")).toString(),
    gameDefaultNumChains: Number(gameNum),
  };
  const after = {};
  for (const k of Object.keys(NETS)) after[k] = formatEther(await C[k].pub.getBalance({ address: account.address }));
  state.balancesAfter = after;
  state.completedAt = new Date().toISOString();
  save();
  console.log("\nVerified:", JSON.stringify(state.verified, null, 2));
  console.log("Balances after:", after);
}

main().catch((err) => {
  save();
  console.error(err.shortMessage || err.message || err);
  process.exit(1);
});
