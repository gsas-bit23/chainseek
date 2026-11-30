#!/usr/bin/env node
/**
 * Bridges <= 0.05 Base Sepolia ETH to Ethereum Sepolia via official Relay Testnets API
 * (https://api.testnets.relay.link/quote/v2 -> RelayDepository 0x5feab8db4534f9f7e2669bb260c57a01ad1c12e3).
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";

const EXPECTED_DEPOSITORY = "0x5feab8db4534f9f7e2669bb260c57a01ad1c12e3";
const MAX_BRIDGE_WEI = parseEther("0.05");

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const content = readFileSync(envFile, "utf8");
  const match = content.match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

async function main() {
  const amountStr = process.argv[2] || "0.05";
  const amountWei = parseEther(amountStr);
  if (amountWei <= 0n || amountWei > MAX_BRIDGE_WEI) {
    throw new Error("Bridge amount must be > 0 and <= 0.05 ETH.");
  }

  const account = privateKeyToAccount(loadPrivateKey());
  const basePub = createPublicClient({ chain: baseSepolia, transport: http("https://sepolia.base.org") });
  const baseWal = createWalletClient({ account, chain: baseSepolia, transport: http("https://sepolia.base.org") });
  const ethPub = createPublicClient({
    chain: sepolia,
    transport: http("https://ethereum-sepolia-rpc.publicnode.com"),
  });

  console.log(`Requesting Relay testnet quote for ${amountStr} Base Sepolia ETH -> Ethereum Sepolia...`);
  const quoteRes = await fetch("https://api.testnets.relay.link/quote/v2", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user: account.address,
      recipient: account.address,
      originChainId: 84532,
      destinationChainId: 11155111,
      originCurrency: "0x0000000000000000000000000000000000000000",
      destinationCurrency: "0x0000000000000000000000000000000000000000",
      amount: amountWei.toString(),
      tradeType: "EXACT_INPUT",
      overridePriceImpact: true,
    }),
  });
  const quote = await quoteRes.json();
  if (!quoteRes.ok || !quote.steps?.[0]?.items?.[0]?.data) {
    throw new Error(`Relay quote failed: ${JSON.stringify(quote)}`);
  }

  const txItem = quote.steps[0].items[0];
  const txData = txItem.data;
  if (txData.to.toLowerCase() !== EXPECTED_DEPOSITORY.toLowerCase()) {
    throw new Error(`Unexpected Relay depository ${txData.to} (expected ${EXPECTED_DEPOSITORY})`);
  }
  if (BigInt(txData.value) > MAX_BRIDGE_WEI) {
    throw new Error(`Tx value ${txData.value} exceeds 0.05 ETH safety cap`);
  }

  console.log(`Sending depositNative to verified RelayDepository (${txData.to})...`);
  const srcHash = await baseWal.sendTransaction({
    to: txData.to,
    data: txData.data,
    value: BigInt(txData.value),
  });
  console.log(`Source tx (Base Sepolia): https://sepolia.basescan.org/tx/${srcHash}`);
  await basePub.waitForTransactionReceipt({ hash: srcHash });
  console.log("Source tx confirmed! Waiting for Relay fill on Ethereum Sepolia...");

  const checkUrl = `https://api.testnets.relay.link${txItem.check.endpoint}`;
  let destHash = null;
  for (let i = 0; i < 45; i++) {
    const stRes = await fetch(checkUrl);
    const st = await stRes.json();
    if (st.status === "success") {
      destHash = st.txHashes?.[0] || null;
      console.log(`Relay bridge FILLED! Status: ${st.status}`);
      if (destHash) console.log(`Destination tx (Eth Sepolia): https://sepolia.etherscan.io/tx/${destHash}`);
      break;
    }
    if (st.status === "failure" || st.status === "refund") {
      throw new Error(`Relay bridge status: ${JSON.stringify(st)}`);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  const ethBal = await ethPub.getBalance({ address: account.address });
  const baseBal = await basePub.getBalance({ address: account.address });
  console.log(`Updated balances -> Base Sepolia: ${formatEther(baseBal)} ETH | Eth Sepolia: ${formatEther(ethBal)} ETH`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
