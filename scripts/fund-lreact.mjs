#!/usr/bin/env node
/**
 * ChainSeek — Convert a small amount of Base Sepolia or Ethereum Sepolia ETH into Reactive Lasna lREACT.
 * Uses official Reactive faucet contracts (rate: 1 ETH -> 100 lREACT, hard-capped strictly < 5 ETH).
 *
 * Usage:
 *   WALLET_ENV=/workspace/hackathon-notes/chainseek-wallet.env node scripts/fund-lreact.mjs --chain base --amount 0.05
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseEther, formatEther, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";

const FAUCETS = {
  base: {
    name: "Base Sepolia",
    chain: baseSepolia,
    rpc: process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org",
    contract: "0x2afaFD298b23b62760711756088F75B7409f5967",
    explorer: "https://sepolia.basescan.org/tx/",
  },
  sepolia: {
    name: "Ethereum Sepolia",
    chain: sepolia,
    rpc: process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com",
    contract: "0x9b9BB25f1A81078C544C829c5EB7822d747Cf434",
    explorer: "https://sepolia.etherscan.io/tx/",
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

async function main() {
  const args = process.argv.slice(2);
  const chainKey = args.includes("--chain") ? args[args.indexOf("--chain") + 1] : "base";
  const amountStr = args.includes("--amount") ? args[args.indexOf("--amount") + 1] : "0.05";

  const cfg = FAUCETS[chainKey];
  if (!cfg) throw new Error(`Unknown chain "${chainKey}". Use "base" or "sepolia".`);

  const amountWei = parseEther(amountStr);
  if (amountWei <= 0n || amountWei >= parseEther("5")) {
    throw new Error("Amount must be > 0 and strictly < 5 ETH (Reactive faucet caps at 5 ETH/tx).");
  }

  const account = privateKeyToAccount(loadPrivateKey());
  const publicClient = createPublicClient({ chain: cfg.chain, transport: http(cfg.rpc) });
  const walletClient = createWalletClient({ account, chain: cfg.chain, transport: http(cfg.rpc) });

  const bal = await publicClient.getBalance({ address: account.address });
  console.log(`Wallet: ${account.address}`);
  console.log(`${cfg.name} balance: ${formatEther(bal)} ETH`);
  if (bal < amountWei + parseEther("0.002")) {
    throw new Error(`Insufficient ${cfg.name} ETH to send ${amountStr} ETH + gas.`);
  }

  const hash = await walletClient.writeContract({
    address: cfg.contract,
    abi: parseAbi(["function request(address receiver) external payable"]),
    functionName: "request",
    args: [account.address],
    value: amountWei,
  });
  console.log(`Submitted lREACT faucet tx: ${cfg.explorer}${hash}`);
  await publicClient.waitForTransactionReceipt({ hash });
  console.log("Confirmed! lREACT will arrive on Reactive Lasna (https://lasna.reactscan.net) shortly.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
