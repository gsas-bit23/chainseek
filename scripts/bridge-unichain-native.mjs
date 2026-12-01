#!/usr/bin/env node
/**
 * Bridges <= 0.05 Ethereum Sepolia ETH to Unichain Sepolia (1301) through the canonical OP Stack
 * L1StandardBridge (Relay testnets does not support Unichain Sepolia).
 *
 *   node scripts/bridge-unichain-native.mjs 0.025
 *
 * Addresses from the Unichain docs (contract addresses → "Unichain Sepolia", L1 = Sepolia):
 *   L1StandardBridgeProxy 0xea58fcA6849d79EAd1f26608855c2D6407d54Ce2
 *   OptimismPortalProxy   0x0d83dab629f0e0F9d36c0Cbc89B69a489f0751bD
 * Before sending, the script checks on-chain that the portal's SystemConfig reports l2ChainId == 1301
 * and that the bridge's L2 counterpart is the standard predeploy 0x4200…0010.
 * Reads PRIVATE_KEY from WALLET_ENV in-process; never logs it.
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, parseEther, formatEther, getAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia, unichainSepolia } from "viem/chains";

const L1_STANDARD_BRIDGE = getAddress("0xea58fcA6849d79EAd1f26608855c2D6407d54Ce2");
const OPTIMISM_PORTAL = getAddress("0x0d83dab629f0e0F9d36c0Cbc89B69a489f0751bD");
const L2_STANDARD_BRIDGE = getAddress("0x4200000000000000000000000000000000000010");
const MAX_BRIDGE_WEI = parseEther("0.05");

function loadPrivateKey() {
  if (process.env.PRIVATE_KEY) return process.env.PRIVATE_KEY.trim();
  const envFile = process.env.WALLET_ENV || "/workspace/hackathon-notes/chainseek-wallet.env";
  const match = readFileSync(envFile, "utf8").match(/^PRIVATE_KEY=(0x[0-9a-fA-F]{64})$/m);
  if (!match) throw new Error(`PRIVATE_KEY not found in ${envFile}`);
  return match[1];
}

const ABI = parseAbi([
  "function depositETH(uint32 _minGasLimit, bytes _extraData) payable",
  "function OTHER_BRIDGE() view returns (address)",
  "function systemConfig() view returns (address)",
  "function l2ChainId() view returns (uint256)",
]);

async function main() {
  const amountWei = parseEther(process.argv[2] || "0.025");
  if (amountWei <= 0n || amountWei > MAX_BRIDGE_WEI) throw new Error("Bridge amount must be > 0 and <= 0.05 ETH.");

  const account = privateKeyToAccount(loadPrivateKey());
  const l1 = createPublicClient({ chain: sepolia, transport: http(process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com") });
  const l1w = createWalletClient({ account, chain: sepolia, transport: http(process.env.ETH_SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com") });
  const l2 = createPublicClient({ chain: unichainSepolia, transport: http(process.env.UNICHAIN_SEPOLIA_RPC || "https://sepolia.unichain.org") });

  const other = await l1.readContract({ address: L1_STANDARD_BRIDGE, abi: ABI, functionName: "OTHER_BRIDGE" });
  if (getAddress(other) !== L2_STANDARD_BRIDGE) throw new Error(`Unexpected OTHER_BRIDGE ${other}`);
  const sc = await l1.readContract({ address: OPTIMISM_PORTAL, abi: ABI, functionName: "systemConfig" });
  const l2Id = await l1.readContract({ address: sc, abi: ABI, functionName: "l2ChainId" });
  if (l2Id !== 1301n) throw new Error(`Portal SystemConfig reports l2ChainId ${l2Id}, expected 1301`);
  console.log(`Verified L1StandardBridge ${L1_STANDARD_BRIDGE} -> Unichain Sepolia (portal ${OPTIMISM_PORTAL}, l2ChainId 1301).`);

  const before = await l2.getBalance({ address: account.address });
  const hash = await l1w.writeContract({
    address: L1_STANDARD_BRIDGE,
    abi: ABI,
    functionName: "depositETH",
    args: [200_000, "0x"],
    value: amountWei,
  });
  console.log(`Source tx (Ethereum Sepolia): https://sepolia.etherscan.io/tx/${hash}`);
  const rcpt = await l1.waitForTransactionReceipt({ hash });
  if (rcpt.status !== "success") throw new Error("L1 deposit reverted");
  console.log("L1 deposit confirmed. Waiting for the Unichain Sepolia deposit to be credited (usually a few minutes)...");

  for (let i = 0; i < 90; i++) {
    const now = await l2.getBalance({ address: account.address });
    if (now > before) {
      console.log(`Credited on Unichain Sepolia: ${formatEther(now)} ETH (was ${formatEther(before)}).`);
      return;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.log("Not credited yet within the polling window; check the balance again later.");
}

main().catch((err) => {
  console.error(err.shortMessage || err.message || err);
  process.exit(1);
});
