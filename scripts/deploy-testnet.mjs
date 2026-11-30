#!/usr/bin/env node
/**
 * ChainSeek — Live Testnet Deployer (Reactive Omni 4-step Deployment Order)
 *
 * Networks (TESTNET ONLY):
 *   - Reactive Lasna (5318007):    ChainSeekReactive + TreasureVault
 *   - Base Sepolia (84532):        ChainSeekGame (official Semaphore v4 0x8A1f...93D) + TreasureVault
 *   - Ethereum Sepolia (11155111): TreasureVault (included automatically when Eth Sepolia ETH >= 0.005, or skip with --no-sepolia)
 *
 * Reads PRIVATE_KEY from WALLET_ENV (default /workspace/hackathon-notes/chainseek-wallet.env) without ever logging it.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, parseEther, formatEther, parseAbi, defineChain } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const lasnaChain = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: [process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/"] } },
  blockExplorers: { default: { name: "Reactscan", url: "https://lasna.reactscan.net" } },
  testnet: true,
});

const CONFIG = {
  lasna: {
    chain: lasnaChain,
    rpc: process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/",
    proxy: "0x8888888888888888888888888888888888888888",
  },
  baseSepolia: {
    chain: baseSepolia,
    rpc: process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org",
    proxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585",
    semaphoreV4: "0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D",
  },
  ethSepolia: {
    chain: sepolia,
    rpc: process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com",
    proxy: "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4",
  },
};

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const content = readFileSync(envFile, "utf8");
  const match = content.match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

function loadArtifact(file, name) {
  const full = resolve(ROOT, "contracts/out", file, `${name}.json`);
  const json = JSON.parse(readFileSync(full, "utf8"));
  return { abi: json.abi, bytecode: json.bytecode.object };
}

const DEPOSIT_TO_ABI = parseAbi(["function depositTo(address receiver) external payable"]);

async function main() {
  const forceNoSepolia = process.argv.includes("--no-sepolia");
  const account = privateKeyToAccount(loadPrivateKey());
  console.log(`Deployer address: ${account.address}`);

  const makeClients = (c) => ({
    pub: createPublicClient({ chain: c.chain, transport: http(c.rpc) }),
    wal: createWalletClient({ account, chain: c.chain, transport: http(c.rpc) }),
  });

  const lasna = makeClients(CONFIG.lasna);
  const base = makeClients(CONFIG.baseSepolia);
  const eth = makeClients(CONFIG.ethSepolia);

  const [balLasna, balBase, balEth] = await Promise.all([
    lasna.pub.getBalance({ address: account.address }),
    base.pub.getBalance({ address: account.address }),
    eth.pub.getBalance({ address: account.address }),
  ]);

  console.log("Balances:");
  console.log(`  Reactive Lasna:   ${formatEther(balLasna)} lREACT`);
  console.log(`  Base Sepolia:     ${formatEther(balBase)} ETH`);
  console.log(`  Ethereum Sepolia: ${formatEther(balEth)} ETH`);

  if (balLasna < parseEther("2") || balBase < parseEther("0.04")) {
    throw new Error("Insufficient Lasna lREACT or Base Sepolia ETH for deployment + reserves.");
  }

  const includeSepolia = !forceNoSepolia && balEth >= parseEther("0.005");
  console.log(`Destination mode: ${includeSepolia ? "3 chains (Base Sepolia + Ethereum Sepolia + Reactive Lasna)" : "2 chains (Base Sepolia + Reactive Lasna; Ethereum Sepolia optional)"}`);

  const rscArt = loadArtifact("ChainSeekReactive.sol", "ChainSeekReactive");
  const gameArt = loadArtifact("ChainSeekGame.sol", "ChainSeekGame");
  const vaultArt = loadArtifact("TreasureVault.sol", "TreasureVault");

  const feeOpts = async (clients) => {
    if (clients === lasna) {
      const gp = await lasna.pub.getGasPrice();
      return { gasPrice: gp > 0n ? gp : 100_000_000_000n };
    }
    return {};
  };

  const deployOn = async (clients, art, args = [], value = 0n) => {
    const fees = await feeOpts(clients);
    const hash = await clients.wal.deployContract({ abi: art.abi, bytecode: art.bytecode, args, value, ...fees });
    const receipt = await clients.pub.waitForTransactionReceipt({ hash });
    return { address: receipt.contractAddress, txHash: hash };
  };

  // STEP 1: Deploy RSC on Reactive Lasna (payable constructor) + deposit reserves
  console.log("\n[1/4] Deploying ChainSeekReactive on Reactive Lasna (5318007)...");
  const rsc = await deployOn(lasna, rscArt, [], parseEther("0.3"));
  console.log(`  ChainSeekReactive: ${rsc.address} (tx ${rsc.txHash})`);

  const rscDepositTx = await lasna.wal.writeContract({
    address: CONFIG.lasna.proxy,
    abi: DEPOSIT_TO_ABI,
    functionName: "depositTo",
    args: [rsc.address],
    value: parseEther("2.0"),
    ...(await feeOpts(lasna)),
  });
  await lasna.pub.waitForTransactionReceipt({ hash: rscDepositTx });
  console.log(`  Funded RSC reserves (2.0 lREACT via depositTo): ${rscDepositTx}`);

  // STEP 2: Deploy ChainSeekGame on Base Sepolia + TreasureVaults on active chains
  const numChains = includeSepolia ? 3n : 2n;
  console.log(`\n[2/4] Deploying ChainSeekGame (Base Sepolia, numChains=${numChains}) & TreasureVaults...`);
  const game = await deployOn(base, gameArt, [
    CONFIG.baseSepolia.proxy,
    rsc.address,
    CONFIG.baseSepolia.semaphoreV4,
    parseEther("0.0005"),
    numChains,
    90n, // 90s timestamp-based reveal window (safe for Base Sepolia 200ms blocks & Eth Sepolia 12s blocks)
    true,
  ]);
  console.log(`  ChainSeekGame (Base Sepolia):      ${game.address} (tx ${game.txHash})`);

  const vaultBase = await deployOn(base, vaultArt, [
    CONFIG.baseSepolia.proxy,
    rsc.address,
    "Base Sepolia",
    parseEther("0.00001"),
  ]);
  console.log(`  TreasureVault (Base Sepolia):      ${vaultBase.address} (tx ${vaultBase.txHash})`);

  let vaultEth = null;
  if (includeSepolia) {
    vaultEth = await deployOn(eth, vaultArt, [
      CONFIG.ethSepolia.proxy,
      rsc.address,
      "Ethereum Sepolia",
      parseEther("0.00001"),
    ]);
    console.log(`  TreasureVault (Ethereum Sepolia):  ${vaultEth.address} (tx ${vaultEth.txHash})`);
  }

  const vaultLasna = await deployOn(lasna, vaultArt, [
    CONFIG.lasna.proxy,
    rsc.address,
    "Reactive Lasna",
    parseEther("0.001"),
  ]);
  console.log(`  TreasureVault (Reactive Lasna):    ${vaultLasna.address} (tx ${vaultLasna.txHash})`);

  // STEP 3: Configure & subscribe RSC on Lasna
  console.log("\n[3/4] Configuring & subscribing ChainSeekReactive on Lasna...");
  const destinations = includeSepolia
    ? [
        { idx: 0, chainId: 84532, name: "Base Sepolia", vault: vaultBase.address },
        { idx: 1, chainId: 11155111, name: "Ethereum Sepolia", vault: vaultEth.address },
        { idx: 2, chainId: 5318007, name: "Reactive Lasna", vault: vaultLasna.address },
      ]
    : [
        { idx: 0, chainId: 84532, name: "Base Sepolia", vault: vaultBase.address },
        { idx: 1, chainId: 5318007, name: "Reactive Lasna", vault: vaultLasna.address },
      ];

  const subTx = await lasna.wal.writeContract({
    address: rsc.address,
    abi: rscArt.abi,
    functionName: "configureAndSubscribe",
    args: [
      84532n,
      game.address,
      destinations.map((d) => BigInt(d.chainId)),
      destinations.map((d) => d.vault),
      destinations.map((d) => d.name),
    ],
    ...(await feeOpts(lasna)),
  });
  await lasna.pub.waitForTransactionReceipt({ hash: subTx });
  console.log(`  configureAndSubscribe tx: ${subTx}`);

  // STEP 4: Fund callback proxy reserves (depositTo) + direct ETH/lREACT beacon balances
  console.log("\n[4/4] Funding callback reserves (depositTo) & direct beacon balances...");
  const reserveFundingTxs = {};

  const fundPairs = [
    ["baseGameProxy", base, CONFIG.baseSepolia.proxy, game.address, parseEther("0.015"), parseEther("0.002")],
    ["baseVaultProxy", base, CONFIG.baseSepolia.proxy, vaultBase.address, parseEther("0.01"), parseEther("0.001")],
    ["lasnaVaultProxy", lasna, CONFIG.lasna.proxy, vaultLasna.address, parseEther("1.0"), parseEther("0.1")],
  ];
  if (includeSepolia && vaultEth) {
    fundPairs.push(["ethVaultProxy", eth, CONFIG.ethSepolia.proxy, vaultEth.address, parseEther("0.008"), parseEther("0.0005")]);
  }

  for (const [key, clients, proxy, target, proxyAmt, directAmt] of fundPairs) {
    const fees = await feeOpts(clients);
    const hProxy = await clients.wal.writeContract({
      address: proxy,
      abi: DEPOSIT_TO_ABI,
      functionName: "depositTo",
      args: [target],
      value: proxyAmt,
      ...fees,
    });
    await clients.pub.waitForTransactionReceipt({ hash: hProxy });
    const hDirect = await clients.wal.sendTransaction({ to: target, value: directAmt, ...fees });
    await clients.pub.waitForTransactionReceipt({ hash: hDirect });
    reserveFundingTxs[key] = { depositToTx: hProxy, directTopupTx: hDirect };
    console.log(`  Funded ${key}: depositTo=${formatEther(proxyAmt)} (${hProxy}), direct=${formatEther(directAmt)} (${hDirect})`);
  }

  const out = {
    deployedAt: new Date().toISOString(),
    deployer: account.address,
    zkLevel: "Phase 1 — Full ZK (Semaphore v4 Groth16)",
    destinations,
    networks: {
      baseSepolia: {
        chainId: 84532,
        callbackProxy: CONFIG.baseSepolia.proxy,
        semaphoreV4: CONFIG.baseSepolia.semaphoreV4,
        chainSeekGame: game.address,
        treasureVault: vaultBase.address,
      },
      ethSepolia: includeSepolia
        ? {
            chainId: 11155111,
            callbackProxy: CONFIG.ethSepolia.proxy,
            treasureVault: vaultEth.address,
          }
        : null,
      lasna: {
        chainId: 5318007,
        systemContract: CONFIG.lasna.proxy,
        chainSeekReactive: rsc.address,
        treasureVault: vaultLasna.address,
      },
    },
    deployTxs: {
      chainSeekReactive: rsc.txHash,
      rscReserveDeposit: rscDepositTx,
      chainSeekGame: game.txHash,
      vaultBase: vaultBase.txHash,
      vaultEth: vaultEth?.txHash || null,
      vaultLasna: vaultLasna.txHash,
      configureAndSubscribe: subTx,
      reserveFundingTxs,
    },
  };

  mkdirSync(resolve(ROOT, "deployments"), { recursive: true });
  writeFileSync(resolve(ROOT, "deployments/testnet.json"), JSON.stringify(out, null, 2));
  console.log("\nDeployment complete! Saved to deployments/testnet.json");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
