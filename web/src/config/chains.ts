import { parseAbi, defineChain } from "viem";
import { baseSepolia, sepolia } from "viem/chains";

export const lasnaChain = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "lREACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: ["https://lasna-rpc.rnk.dev/"] } },
  blockExplorers: { default: { name: "Reactscan", url: "https://lasna.reactscan.net" } },
  testnet: true,
});

export interface TargetChainInfo {
  idx: number;
  chainId: number;
  name: string;
  shortName: string;
  color: string;
  callbackProxy: string;
  explorerBase: string;
  angleDeg: number;
  role: string;
  vaultKey: "vaultBase" | "vaultEth" | "vaultUnichain";
}

/**
 * The live RSC's destination array, in index order. Exactly three playable chains: the RSC picks
 * `seed % 3`, so every round lands on a chain someone can bet on. Reactive Lasna hosts the RSC only.
 */
export const TARGET_CHAINS: TargetChainInfo[] = [
  {
    idx: 0,
    chainId: 84532,
    name: "Base Sepolia",
    shortName: "BASE",
    color: "#38bdf8",
    callbackProxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585",
    explorerBase: "https://sepolia.basescan.org",
    angleDeg: -90,
    role: "Origin + Destination [0]",
    vaultKey: "vaultBase",
  },
  {
    idx: 1,
    chainId: 11155111,
    name: "Ethereum Sepolia",
    shortName: "SEPOLIA",
    color: "#c084fc",
    callbackProxy: "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4",
    explorerBase: "https://sepolia.etherscan.io",
    angleDeg: 30,
    role: "Destination [1]",
    vaultKey: "vaultEth",
  },
  {
    idx: 2,
    chainId: 1301,
    name: "Unichain Sepolia",
    shortName: "UNICHAIN",
    color: "#f472b6",
    callbackProxy: "0x775c9B990ADe401060B78D0e98684eEf8d2466C1",
    explorerBase: "https://sepolia.uniscan.xyz",
    angleDeg: 150,
    role: "Destination [2]",
    vaultKey: "vaultUnichain",
  },
];

/** Chains a player can bet on: all three RSC destinations. */
export const PLAYABLE_CHAINS: TargetChainInfo[] = TARGET_CHAINS;

/** numChains on the live game (= RSC destination count). */
export const LIVE_NUM_CHAINS = TARGET_CHAINS.length;

/** Reactive Lasna hosts ChainSeekReactive; it is not a destination. */
export const RSC_HOST = {
  chainId: 5318007,
  name: "Reactive Lasna",
  shortName: "LASNA",
  color: "#10b981",
  systemContract: "0x8888888888888888888888888888888888888888",
  explorerBase: "https://lasna.reactscan.net",
};

const EXPLORER_BY_CHAIN: Record<number, string> = {
  ...Object.fromEntries(TARGET_CHAINS.map((t) => [t.chainId, t.explorerBase])),
  [RSC_HOST.chainId]: RSC_HOST.explorerBase,
};

export function explorerTx(chainId: number, hash: string): string {
  return `${EXPLORER_BY_CHAIN[chainId] ?? "https://sepolia.basescan.org"}/tx/${hash}`;
}

/**
 * Per-destination landTreasure callback gas requested by the live RSC (owner-settable on-chain via
 * setTreasureGasLimit), with the live eth_estimateGas from each callback proxy at deploy time.
 */
export const CALLBACK_GAS = {
  settleRound: 500_000,
  landTreasure: {
    84532: { limit: 500_000, estimate: 91_132 },
    11155111: { limit: 850_000, estimate: 344_582 },
    1301: { limit: 500_000, estimate: 91_132 },
  } as Record<number, { limit: number; estimate: number }>,
  min: 100_000,
  max: 900_000,
};

export const SEMAPHORE_V4_BASE_SEPOLIA = "0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D";
export const REACTIVE_SYSTEM_CONTRACT = "0x8888888888888888888888888888888888888888";

export const DEPLOYED = {
  gameAddress:
    (import.meta.env.VITE_GAME_ADDRESS as string | undefined) ||
    "0xaad1425609b9c36c4886deeef90461ed056c02f8",
  rscAddress:
    (import.meta.env.VITE_RSC_ADDRESS as string | undefined) ||
    "0xf9158925ceea7480f353c67811ba8a0cb4bfb867",
  vaultBase:
    (import.meta.env.VITE_VAULT_BASE as string | undefined) ||
    "0x5ba5481a104ac0d5a482294f02ff066e273b39e7",
  vaultEth:
    (import.meta.env.VITE_VAULT_ETH as string | undefined) ||
    "0x6673c5c6e68ebabaaa3d7d5b353bced27367f04b",
  vaultUnichain:
    (import.meta.env.VITE_VAULT_UNICHAIN as string | undefined) ||
    "0x1d953612419e91f171b84ec3e211733b70b8278b",
};

/**
 * Superseded v1 deployment (4-slot RSC with a legacy Lasna slot and a fixed 500k callback gas).
 * Historical rounds #2–#6 ran on this game; kept for the record only.
 */
export const LEGACY_V1 = {
  gameAddress: "0x0dcba69499b0c5ba821a124e2bb7828cde63d06b",
  rscAddress: "0xcb3044e3a6148f98af250e4b451cb3846c9ca968",
  vaultBase: "0x0f4eec041c6a577d586a506b99fe476508fd91e4",
  vaultEth: "0x1d953612419e91f171b84ec3e211733b70b8278b",
  vaultLasna: "0x9feb83efb6a57f636348101739b359c9c8866194",
  vaultUnichain: "0x986a46e8318b8e72411851e20ced97d4a79debda",
};

/**
 * Free gasless relayer (Vercel serverless function, server-side key only).
 * Relays submitSealedBet / revealWinningBet / claimPayout on Base Sepolia for the live game.
 */
export const RELAYER = {
  url: (import.meta.env.VITE_RELAY_URL as string | undefined) || "/api/relay",
  /** Public address of the dedicated relayer wallet (pays gas; never the joining wallet). */
  address: "0x7B4562454cfecD2AA92AC45636CFDdf04f168E55",
  /** The relayer only serves this game contract. */
  gameAddress: "0xaad1425609b9c36c4886deeef90461ed056c02f8",
};

export interface ProofOfLoopTx {
  step: string;
  action: string;
  network: string;
  chainId: number;
  hash: string;
  url: string;
  note: string;
  highlight?: boolean;
  /** On-chain `from` of the tx (omitted for Reactive-delivered callbacks). */
  from?: string;
}

/** Generated by scripts/sync-proof-of-loop.mjs from deployments/testnet-loop.json (v2 Round #3 on game 0xaad1…02f8). Do not edit by hand. */
export const PROOF_OF_LOOP = {
  roundId: 3,
  completedAt: "2026-12-01T00:48:36Z",
  zkLevel: "Phase 1 — Full ZK (Live Semaphore v4 Groth16 on Base Sepolia)",
  winningChainIdx: 1,
  winningChainName: "Ethereum Sepolia",
  winningChainId: 11155111,
  fullLoopSeconds: 1,
  treasureStealth: "0xb9F4a4c16cdc35E84Ac49D7F268FB1385bcC8a7f",
  treasureStealthUrl: "https://sepolia.etherscan.io/address/0xb9F4a4c16cdc35E84Ac49D7F268FB1385bcC8a7f",
  stealthBountyETH: "0.00001",
  beaconNote: "0.00001 ETH beacon landed",
  fromCaption: "Join from player wallets, bet/reveal/claim from the relayer 0x7B45…8E55: 5 relayed txs, none sent by a joining wallet.",
  payoutReceivedETH: "0.0015",
  potETH: "0.0015",
  memberCount: 3,
  lasnaReactUrl: "https://lasna.reactscan.net/tx/0x37a82362b0d2bf1aaee4f823c16eb2d046d7efc90f2755c625a13ff966b52293",
  summaryLine: "Verified v2 Round #3 (game 0xaad1…02f8): Lasna RSC reacted → treasure landed on Ethereum Sepolia; bet/reveal/claim sent by the gasless relayer.",
  unlinkableWallets: [
    {
      "role": "Depositor (Join)",
      "address": "0x503a0b220a6193a83b610Bb43BD284Dbe72d1Cd4"
    },
    {
      "role": "Relayer (Bet)",
      "address": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55"
    },
    {
      "role": "Relayer (Reveal)",
      "address": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55"
    },
    {
      "role": "Payout Recipient",
      "address": "0x7e3048fD97F5c293ab89C37E5eC56a302db835AF"
    }
  ],
  txs: [
    {
      "step": "01",
      "action": "openRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x7fdf9eaca51609181bfc62a576b3ab9572d39c4098ab4d30f7723473aebd6f98",
      "url": "https://sepolia.basescan.org/tx/0x7fdf9eaca51609181bfc62a576b3ab9572d39c4098ab4d30f7723473aebd6f98",
      "note": "Opens v2 Round #3 (owner)",
      "from": "0x1b3a608e0c2b5d6eae7eddf566ef4bb487bad78d"
    },
    {
      "step": "02a",
      "action": "joinRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x4ba99d180c2421de1b3ea66309f11b1c3997e3ed9c21f7e9ecf7fd94fccf2741",
      "url": "https://sepolia.basescan.org/tx/0x4ba99d180c2421de1b3ea66309f11b1c3997e3ed9c21f7e9ecf7fd94fccf2741",
      "note": "0.0005 ETH deposit from player wallet (sealed pick: Base Sepolia)",
      "from": "0x4a8a58438d77db3d080ffd7c79898b45cfb4cc66"
    },
    {
      "step": "02b",
      "action": "joinRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x8494105431626394e7e780d2b13345929954a0417a5df295d657fd1be8af4feb",
      "url": "https://sepolia.basescan.org/tx/0x8494105431626394e7e780d2b13345929954a0417a5df295d657fd1be8af4feb",
      "note": "0.0005 ETH deposit from player wallet (sealed pick: Ethereum Sepolia)",
      "from": "0x503a0b220a6193a83b610bb43bd284dbe72d1cd4"
    },
    {
      "step": "02c",
      "action": "joinRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x81458dc8a294ec4a8af8793b956f4abdef905f45c2fc53a82c059578845c69a2",
      "url": "https://sepolia.basescan.org/tx/0x81458dc8a294ec4a8af8793b956f4abdef905f45c2fc53a82c059578845c69a2",
      "note": "0.0005 ETH deposit from player wallet (sealed pick: Unichain Sepolia)",
      "from": "0xe2c2f730ec3c776a8ebbb81613ba51631a53fa5e"
    },
    {
      "step": "03a",
      "action": "submitSealedBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xd940e945e5a96bcbf45f6a9b77d478df35688327c1836ba2499eefcbcd8feece",
      "url": "https://sepolia.basescan.org/tx/0xd940e945e5a96bcbf45f6a9b77d478df35688327c1836ba2499eefcbcd8feece",
      "note": "Groth16 proof (483ms, 344,874 gas) via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": true
    },
    {
      "step": "03b",
      "action": "submitSealedBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xfe71fcb810a5f5e3639e093ae520fd766544387bb580dd7271d99100fc521ca3",
      "url": "https://sepolia.basescan.org/tx/0xfe71fcb810a5f5e3639e093ae520fd766544387bb580dd7271d99100fc521ca3",
      "note": "Groth16 proof (275ms, 327,762 gas) via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": false
    },
    {
      "step": "03c",
      "action": "submitSealedBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x7f02410d9422fc9a4dcaa4f09e48aa97bda2407cee2355b2e48ac947ade3d902",
      "url": "https://sepolia.basescan.org/tx/0x7f02410d9422fc9a4dcaa4f09e48aa97bda2407cee2355b2e48ac947ade3d902",
      "note": "Groth16 proof (190ms, 327,750 gas) via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": false
    },
    {
      "step": "04",
      "action": "closeRound (RoundClosed)",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x86116214f2430fdcb262c233347475d315f6f8b0f449406af92dcd912f5c461f",
      "url": "https://sepolia.basescan.org/tx/0x86116214f2430fdcb262c233347475d315f6f8b0f449406af92dcd912f5c461f",
      "note": "Origin event emits seed = blockhash ^ roundSalt",
      "from": "0x1b3a608e0c2b5d6eae7eddf566ef4bb487bad78d",
      "highlight": true
    },
    {
      "step": "05",
      "action": "ChainSeekReactive.react()",
      "network": "Reactive Lasna",
      "chainId": 5318007,
      "hash": "0x37a82362b0d2bf1aaee4f823c16eb2d046d7efc90f2755c625a13ff966b52293",
      "url": "https://lasna.reactscan.net/tx/0x37a82362b0d2bf1aaee4f823c16eb2d046d7efc90f2755c625a13ff966b52293",
      "note": "Reactive RSC dispatches both callbacks",
      "highlight": true
    },
    {
      "step": "06a",
      "action": "TreasureVault.landTreasure()",
      "network": "Ethereum Sepolia",
      "chainId": 11155111,
      "hash": "0xa067d11883b9c34e9ec94a8b523d0b83509b44d11a9eba95491eb26677de4fe2",
      "url": "https://sepolia.etherscan.io/tx/0xa067d11883b9c34e9ec94a8b523d0b83509b44d11a9eba95491eb26677de4fe2",
      "note": "Beacon dropped to stealth 0xb9F4…8a7f",
      "highlight": true
    },
    {
      "step": "06b",
      "action": "ChainSeekGame.settleRound()",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x4ac6049d1a4eaa187c4b5a31c955fccc5512dcf4764a63f5d789a2885de4e930",
      "url": "https://sepolia.basescan.org/tx/0x4ac6049d1a4eaa187c4b5a31c955fccc5512dcf4764a63f5d789a2885de4e930",
      "note": "Authenticated Reactive callback opens reveal window",
      "highlight": true
    },
    {
      "step": "07",
      "action": "revealWinningBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x2a49392875d9a7fec534ecdd284cfc326c3cfac95f6c35d2280c2c7d3bd7a274",
      "url": "https://sepolia.basescan.org/tx/0x2a49392875d9a7fec534ecdd284cfc326c3cfac95f6c35d2280c2c7d3bd7a274",
      "note": "Winner revealed via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55"
    },
    {
      "step": "08",
      "action": "finalizeRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xbf244596126f1da929e5bd65365a29f6b3b6fcf5b2520c78f5e68f865a0c7c45",
      "url": "https://sepolia.basescan.org/tx/0xbf244596126f1da929e5bd65365a29f6b3b6fcf5b2520c78f5e68f865a0c7c45",
      "note": "Computes equal winner payout share",
      "from": "0x1b3a608e0c2b5d6eae7eddf566ef4bb487bad78d"
    },
    {
      "step": "09",
      "action": "claimPayout",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x5fddd0f8deeafc5c68ceb9fd4a75aba6318e7e1fd161846f184e342d931dfb6b",
      "url": "https://sepolia.basescan.org/tx/0x5fddd0f8deeafc5c68ceb9fd4a75aba6318e7e1fd161846f184e342d931dfb6b",
      "note": "+0.0015 ETH to fresh recipient 0x7e30…35AF",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": true
    }
  ] as ProofOfLoopTx[],
};

export const BASE_SEPOLIA_CHAIN = baseSepolia;
export const ETH_SEPOLIA_CHAIN = sepolia;

export const GAME_ABI = parseAbi([
  "function currentRoundId() external view returns (uint256)",
  "function defaultBetAmount() external view returns (uint256)",
  "function rolloverPot() external view returns (uint256)",
  "function getRound(uint256 roundId) external view returns ((uint256 roundId, uint8 state, bool zkMode, uint256 semaphoreGroupId, uint256 betAmount, uint256 numChains, uint256 targetBlock, bytes32 roundSalt, uint256 seed, uint256 pot, uint256 memberCount, uint256 betCount, uint256 closedAt, uint8 winningChainIdx, uint256 destinationChainId, address treasureStealth, uint256 revealDeadline, uint256 winnerCount, uint256 payoutPerWinner, bool bettingLocked))",
  "function openRound(uint256 targetBlockOffset, bytes32 roundSalt) external returns (uint256)",
  "function joinRound(uint256 roundId, uint256 identityCommitment) external payable",
  "function submitSealedBet(uint256 roundId, (uint256 merkleTreeDepth, uint256 merkleTreeRoot, uint256 nullifier, uint256 message, uint256 scope, uint256[8] points) proof) external",
  "function submitCommitBet(uint256 roundId, uint256 sealedMessage) external payable",
  "function closeRound(uint256 roundId) external",
  "function revealWinningBet(uint256 roundId, uint8 chainIdx, bytes32 salt, address recipient) external",
  "function finalizeRound(uint256 roundId) external",
  "function claimPayout(uint256 roundId, address recipient) external",
  "event RoundOpened(uint256 indexed roundId, bool zkMode, uint256 semaphoreGroupId, uint256 betAmount, uint256 numChains, uint256 targetBlock, uint256 startingPot)",
  "event MemberJoined(uint256 indexed roundId, uint256 indexed semaphoreGroupId, uint256 identityCommitment, uint256 memberCount)",
]);
