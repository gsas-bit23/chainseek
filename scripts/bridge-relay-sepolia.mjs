#!/usr/bin/env node
/**
 * Bridges <= 0.05 Base Sepolia ETH to a supported testnet via the Relay Testnets API
 * (https://api.testnets.relay.link/quote/v2 -> RelayDepository 0x5feab8db4534f9f7e2669bb260c57a01ad1c12e3).
 *
 *   node scripts/bridge-relay-sepolia.mjs 0.05                 # -> Ethereum Sepolia (11155111, default)
 *   node scripts/bridge-relay-sepolia.mjs 0.03 --to 1301       # -> Unichain Sepolia (1301)
 *
 * Safety: amount capped at 0.05 ETH and the quoted deposit target must be the verified RelayDepository.
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia, unichainSepolia } from "viem/chains";

const EXPECTED_DEPOSITORY = "0x5feab8db4534f9f7e2669bb260c57a01ad1c12e3";
const MAX_BRIDGE_WEI = parseEther("0.05");

const DESTINATIONS = {
  11155111: { chain: sepolia, name: "Ethereum Sepolia", rpc: "https://ethereum-sepolia-rpc.publicnode.com", explorer: "https://sepolia.etherscan.io" },
  1301: { chain: unichainSepolia, name: "Unichain Sepolia", rpc: "https://sepolia.unichain.org", explorer: "https://sepolia.uniscan.xyz" },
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
  const toIdx = args.indexOf("--to");
  const destChainId = toIdx >= 0 ? Number(args[toIdx + 1]) : 11155111;
  const dest = DESTINATIONS[destChainId];
  if (!dest) throw new Error(`Unsupported destination ${destChainId}. Supported: ${Object.keys(DESTINATIONS).join(", ")}`);
  const amountStr = args.find((a, i) => !a.startsWith("--") && (toIdx < 0 || i !== toIdx + 1)) || "0.05";
  const amountWei = parseEther(amountStr);
  if (amountWei <= 0n || amountWei > MAX_BRIDGE_WEI) {
    throw new Error("Bridge amount must be > 0 and <= 0.05 ETH.");
  }

  const account = privateKeyToAccount(loadPrivateKey());
  const basePub = createPublicClient({ chain: baseSepolia, transport: http("https://sepolia.base.org") });
  const baseWal = createWalletClient({ account, chain: baseSepolia, transport: http("https://sepolia.base.org") });
  const destPub = createPublicClient({ chain: dest.chain, transport: http(dest.rpc) });

  console.log(`Requesting Relay testnet quote for ${amountStr} Base Sepolia ETH -> ${dest.name} (${destChainId})...`);
  const quoteRes = await fetch("https://api.testnets.relay.link/quote/v2", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user: account.address,
      recipient: account.address,
      originChainId: 84532,
      destinationChainId: destChainId,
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
  console.log(`Source tx confirmed! Waiting for Relay fill on ${dest.name}...`);

  const checkUrl = `https://api.testnets.relay.link${txItem.check.endpoint}`;
  let destHash = null;
  for (let i = 0; i < 90; i++) {
    const stRes = await fetch(checkUrl);
    const st = await stRes.json();
    if (st.status === "success") {
      destHash = st.txHashes?.[0] || null;
      console.log(`Relay bridge FILLED! Status: ${st.status}`);
      if (destHash) console.log(`Destination tx (${dest.name}): ${dest.explorer}/tx/${destHash}`);
      break;
    }
    if (st.status === "failure" || st.status === "refund") {
      throw new Error(`Relay bridge status: ${JSON.stringify(st)}`);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  if (!destHash) console.log("Fill not confirmed within the polling window; check the Relay status endpoint later.");
  const destBal = await destPub.getBalance({ address: account.address });
  const baseBal = await basePub.getBalance({ address: account.address });
  console.log(`Updated balances -> Base Sepolia: ${formatEther(baseBal)} ETH | ${dest.name}: ${formatEther(destBal)} ETH`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
