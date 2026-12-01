#!/usr/bin/env node
/**
 * ChainSeek — add a new Reactive TESTNET destination to the LIVE deployment (no redeploy of game/RSC).
 *
 *   node scripts/add-destination.mjs --chain 1301 [--vault 0x…] [--no-register] [--dry-run]
 *
 * Steps (each skipped if already done):
 *   1. Deploy TreasureVault(callbackProxy, ChainSeekReactive, name, 0.00001 ETH bounty) on the new chain
 *   2. Fund callback reserves: proxy.depositTo(vault) + a small direct top-up (same pattern as deploy-testnet.mjs)
 *   3. Estimate landTreasure gas from the callback proxy (must fit the RSC's 500k TREASURE_CALLBACK_GAS_LIMIT)
 *   4. ChainSeekReactive.addDestination(chainId, vault, name) on Reactive Lasna (owner)
 *   5. ChainSeekGame.setDefaultNumChains(destinationCount) on Base Sepolia (owner)
 *   6. Append everything to deployments/testnet.json (nothing is deleted)
 *
 * NOTE on indices: the live RSC destination array is append-only and already holds
 * [0] Base Sepolia, [1] Ethereum Sepolia, [2] Reactive Lasna (legacy slot from the original deploy).
 * react() uses winningIdx = seed % min(numChains, destinations.length), so to make a new index reachable
 * numChains must equal the full destinationCount (including the legacy Lasna slot). The UI never offers
 * Lasna as a bet; a round that lands on [2] settles with no possible winner and the pot rolls over.
 *
 * Reads PRIVATE_KEY from WALLET_ENV (default /workspace/hackathon-notes/chainseek-wallet.env) in-process; never logs it.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeFunctionData,
  formatEther,
  getAddress,
  http,
  keccak256,
  parseAbi,
  parseEther,
  toHex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, unichainSepolia } from "viem/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DEPLOY_FILE = resolve(ROOT, "deployments/testnet.json");

const RSC = getAddress("0xcb3044e3a6148f98af250e4b451cb3846c9ca968");
const GAME = getAddress("0x0dcba69499b0c5ba821a124e2bb7828cde63d06b");
const CALLBACK_GAS_LIMIT = 500_000n;

const lasnaChain = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: [process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/"] } },
  testnet: true,
});

/** Destinations from https://dev.reactive.network/origins-and-destinations (testnet table). */
const NEW_CHAINS = {
  1301: {
    key: "unichainSepolia",
    chain: unichainSepolia,
    name: "Unichain Sepolia",
    rpc: process.env.UNICHAIN_SEPOLIA_RPC || "https://sepolia.unichain.org",
    proxy: getAddress("0x775c9B990ADe401060B78D0e98684eEf8d2466C1"),
    explorer: "https://sepolia.uniscan.xyz",
    depositTo: parseEther("0.01"),
    directTopup: parseEther("0.001"),
    bounty: parseEther("0.00001"),
  },
};

const RSC_ABI = parseAbi([
  "function owner() view returns (address)",
  "function destinationCount() view returns (uint256)",
  "function destinations(uint256) view returns (uint256 chainId, address vault, string name)",
  "function addDestination(uint256 destChainId_, address destVault_, string destName_)",
]);
const GAME_ABI = parseAbi([
  "function owner() view returns (address)",
  "function defaultNumChains() view returns (uint256)",
  "function setDefaultNumChains(uint256 numChains_)",
]);
const PROXY_ABI = parseAbi(["function depositTo(address receiver) payable"]);
const VAULT_ABI = parseAbi(["function landTreasure(address,uint256,address,bytes32)"]);

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const match = readFileSync(envFile, "utf8").match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const chainId = Number(arg("--chain") || "1301");
  const cfg = NEW_CHAINS[chainId];
  if (!cfg) throw new Error(`Unsupported chain ${chainId}`);
  const dry = process.argv.includes("--dry-run");

  const account = privateKeyToAccount(loadPrivateKey());
  const mk = (chain, rpc) => ({
    pub: createPublicClient({ chain, transport: http(rpc) }),
    wal: createWalletClient({ account, chain, transport: http(rpc) }),
  });
  const dest = mk(cfg.chain, cfg.rpc);
  const lasna = mk(lasnaChain, process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/");
  const base = mk(baseSepolia, process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org");
  const lasnaFees = async () => {
    const gp = await lasna.pub.getGasPrice();
    return { gasPrice: gp > 0n ? gp : 100_000_000_000n };
  };

  console.log(`Owner/deployer: ${account.address}`);
  const [rscOwner, gameOwner] = await Promise.all([
    lasna.pub.readContract({ address: RSC, abi: RSC_ABI, functionName: "owner" }),
    base.pub.readContract({ address: GAME, abi: GAME_ABI, functionName: "owner" }),
  ]);
  if (getAddress(rscOwner) !== account.address || getAddress(gameOwner) !== account.address) {
    throw new Error("Wallet is not the owner of ChainSeekReactive / ChainSeekGame.");
  }

  // Existing destinations (index order matters).
  const count = await lasna.pub.readContract({ address: RSC, abi: RSC_ABI, functionName: "destinationCount" });
  const existing = [];
  for (let i = 0n; i < count; i++) {
    const [cid, vault, name] = await lasna.pub.readContract({ address: RSC, abi: RSC_ABI, functionName: "destinations", args: [i] });
    existing.push({ idx: Number(i), chainId: Number(cid), vault, name });
  }
  console.log("RSC destinations:", existing.map((d) => `[${d.idx}] ${d.name} ${d.chainId}`).join(", "));
  const already = existing.find((d) => d.chainId === chainId);

  const record = JSON.parse(readFileSync(DEPLOY_FILE, "utf8"));
  record.addedDestinations = record.addedDestinations || {};
  const out = record.addedDestinations[cfg.key] || { chainId, name: cfg.name, callbackProxy: cfg.proxy, explorer: cfg.explorer };
  const save = () => {
    record.addedDestinations[cfg.key] = out;
    if (!dry) writeFileSync(DEPLOY_FILE, JSON.stringify(record, null, 2) + "\n");
  };

  console.log(`${cfg.name} balance: ${formatEther(await dest.pub.getBalance({ address: account.address }))} ETH`);

  // 1. Vault
  let vault = arg("--vault") || out.treasureVault || already?.vault;
  if (!vault) {
    if (dry) throw new Error("dry-run: would deploy vault");
    const art = JSON.parse(readFileSync(resolve(ROOT, "contracts/out/TreasureVault.sol/TreasureVault.json"), "utf8"));
    const hash = await dest.wal.deployContract({
      abi: art.abi,
      bytecode: art.bytecode.object,
      args: [cfg.proxy, RSC, cfg.name, cfg.bounty],
    });
    const rcpt = await dest.pub.waitForTransactionReceipt({ hash });
    if (rcpt.status !== "success" || !rcpt.contractAddress) throw new Error(`Vault deploy failed: ${hash}`);
    vault = rcpt.contractAddress;
    out.treasureVault = vault;
    out.deployTx = hash;
    out.deployTxUrl = `${cfg.explorer}/tx/${hash}`;
    save();
    console.log(`TreasureVault (${cfg.name}): ${vault} (tx ${hash})`);
  } else {
    out.treasureVault = vault;
    console.log(`Using TreasureVault ${vault}`);
  }

  // 2. Reserves
  if (!out.reserveFunding && !dry) {
    const hProxy = await dest.wal.writeContract({ address: cfg.proxy, abi: PROXY_ABI, functionName: "depositTo", args: [vault], value: cfg.depositTo });
    await dest.pub.waitForTransactionReceipt({ hash: hProxy });
    const hDirect = await dest.wal.sendTransaction({ to: vault, value: cfg.directTopup });
    await dest.pub.waitForTransactionReceipt({ hash: hDirect });
    out.reserveFunding = {
      depositToTx: hProxy,
      depositToEth: formatEther(cfg.depositTo),
      directTopupTx: hDirect,
      directTopupEth: formatEther(cfg.directTopup),
    };
    save();
    console.log(`Funded reserves: depositTo ${formatEther(cfg.depositTo)} (${hProxy}), direct ${formatEther(cfg.directTopup)} (${hDirect})`);
  }

  // 3. Callback gas check (simulated as the callback proxy, as the RSC would deliver it).
  const data = encodeFunctionData({
    abi: VAULT_ABI,
    functionName: "landTreasure",
    args: [RSC, 999_999_999n, "0x000000000000000000000000000000000000dEaD", keccak256(toHex("chainseek-gas-check"))],
  });
  try {
    const gas = await dest.pub.estimateGas({ account: cfg.proxy, to: vault, data });
    out.landTreasureGasEstimate = gas.toString();
    console.log(`landTreasure gas estimate from proxy: ${gas} (RSC callback limit ${CALLBACK_GAS_LIMIT})`);
  } catch (e) {
    console.log(`landTreasure gas estimate failed: ${e.shortMessage || e.message}`);
  }
  save();
  if (process.argv.includes("--no-register")) {
    console.log("--no-register: stopping before addDestination / setDefaultNumChains.");
    return;
  }

  // 4. addDestination
  let idx = already?.idx;
  if (already) {
    console.log(`${cfg.name} already registered at index ${already.idx}.`);
  } else if (!dry) {
    const hash = await lasna.wal.writeContract({
      address: RSC,
      abi: RSC_ABI,
      functionName: "addDestination",
      args: [BigInt(chainId), vault, cfg.name],
      ...(await lasnaFees()),
    });
    const rcpt = await lasna.pub.waitForTransactionReceipt({ hash });
    if (rcpt.status !== "success") throw new Error(`addDestination reverted: ${hash}`);
    idx = existing.length;
    out.addDestinationTx = hash;
    out.addDestinationTxUrl = `https://lasna.reactscan.net/tx/${hash}`;
    save();
    console.log(`addDestination → index ${idx}: ${hash}`);
  }
  out.rscIndex = idx;

  // 5. setDefaultNumChains = full destinationCount (see NOTE above).
  const newCount = await lasna.pub.readContract({ address: RSC, abi: RSC_ABI, functionName: "destinationCount" });
  const current = await base.pub.readContract({ address: GAME, abi: GAME_ABI, functionName: "defaultNumChains" });
  if (current !== newCount && !dry) {
    const hash = await base.wal.writeContract({ address: GAME, abi: GAME_ABI, functionName: "setDefaultNumChains", args: [newCount] });
    const rcpt = await base.pub.waitForTransactionReceipt({ hash });
    if (rcpt.status !== "success") throw new Error(`setDefaultNumChains reverted: ${hash}`);
    record.setDefaultNumChains = record.setDefaultNumChains || [];
    record.setDefaultNumChains.push({ numChains: Number(newCount), tx: hash, url: `https://sepolia.basescan.org/tx/${hash}`, at: new Date().toISOString() });
    console.log(`setDefaultNumChains(${newCount}): ${hash}`);
  } else {
    console.log(`defaultNumChains already ${current}.`);
  }

  // Final destination map (index order mirrors the RSC array).
  const final = [];
  for (let i = 0n; i < newCount; i++) {
    const [cid, v, name] = await lasna.pub.readContract({ address: RSC, abi: RSC_ABI, functionName: "destinations", args: [i] });
    final.push({ idx: Number(i), chainId: Number(cid), name, vault: v.toLowerCase(), playable: Number(cid) !== 5318007 });
  }
  record.rscDestinations = final;
  record.defaultNumChains = Number(newCount);
  save();
  console.log("Final RSC destinations:", JSON.stringify(final));
}

main().catch((err) => {
  console.error(err.shortMessage || err.message || err);
  process.exit(1);
});
