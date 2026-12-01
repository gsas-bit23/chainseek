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
  poolAddress:
    (import.meta.env.VITE_POOL_ADDRESS as string | undefined) ||
    "0x3CdFbD637EBce35b921e34eb75f93c50cd0A2e28",
  poolVerifierAddress: "0x93a1781BC67A5DB9e9b20058b902B57b2c414A88",
  poolDeployBlock: 65834628n,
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
 * Relays poolJoinRound / poolWithdraw (SeekerPool) and submitSealedBet / revealWinningBet / claimPayout (ChainSeekGame) on Base Sepolia.
 */
export const RELAYER = {
  url: (import.meta.env.VITE_RELAY_URL as string | undefined) || "/api/relay",
  /** Public address of the dedicated relayer wallet (pays gas; never the depositor wallet). */
  address: "0x7B4562454cfecD2AA92AC45636CFDdf04f168E55",
  /** The relayer only serves this game contract and SeekerPool contract. */
  gameAddress: "0xaad1425609b9c36c4886deeef90461ed056c02f8",
  poolAddress: "0x3CdFbD637EBce35b921e34eb75f93c50cd0A2e28",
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

/** Generated by scripts/sync-proof-of-loop.mjs from deployments/testnet-loop.json (Round #5). Do not edit by hand. */
export const PROOF_OF_LOOP = {
  roundId: 5,
  completedAt: "2026-12-01T01:44:47Z",
  zkLevel: "Phase 1+ — Shielded SeekerPool Groth16 Joins + Semaphore v4 Groth16 Sealed Bets",
  winningChainIdx: 1,
  winningChainName: "Ethereum Sepolia",
  winningChainId: 11155111,
  fullLoopSeconds: 2,
  treasureStealth: "0x53F77B6CE6ccf213DF4FaE6C05Ac667F4979b9D2",
  treasureStealthUrl: "https://sepolia.etherscan.io/address/0x53F77B6CE6ccf213DF4FaE6C05Ac667F4979b9D2",
  stealthBountyETH: "0.00001",
  beaconNote: "0.00001 ETH beacon landed",
  fromCaption: "Deposits into SeekerPool came from player wallets; join/bet/reveal/claim all came from the relayer 0x7B45…8E55 (8 relayed txs, 0 round txs sent by any player deposit wallet).",
  payoutReceivedETH: "0.0015",
  potETH: "0.0015",
  memberCount: 3,
  lasnaReactUrl: "https://lasna.reactscan.net/tx/0xf26d6f71d057962e3cba2b44676b60f4f6eba60c90a9a3a7e3f2f9691335cccd",
  summaryLine: "Verified Round #5: shielded SeekerPool joins + Semaphore v4 bets via gasless relayer → Lasna RSC settled on Ethereum Sepolia (~2s).",
  unlinkableWallets: [
    {
      "role": "Pool Depositor (only public link)",
      "address": "0xC7233cB1C5b02Ea4B489E70B58AdB102126e8E51"
    },
    {
      "role": "Relayer (Join from Pool)",
      "address": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55"
    },
    {
      "role": "Relayer (Bet & Reveal)",
      "address": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55"
    },
    {
      "role": "Payout Recipient (fresh)",
      "address": "0x6D1d2C49923a17ff5d1ee56180590ce79a5c0072"
    }
  ],
  txs: [
    {
      "step": "00a",
      "action": "SeekerPool.deposit",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xe2e8f9fcd3c6c173822b1efa0d35952e684bb27c10a48fe0e20cf663ccca2d61",
      "url": "https://sepolia.basescan.org/tx/0xe2e8f9fcd3c6c173822b1efa0d35952e684bb27c10a48fe0e20cf663ccca2d61",
      "note": "0.0005 ETH shielded note deposit from player wallet (only public link of this wallet)",
      "from": "0xbb9d9730d885b3eca421f1306470ff6e2de5a98f"
    },
    {
      "step": "00b",
      "action": "SeekerPool.deposit",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x65bf0c495eebf50da4a1dbd2badc5e2437687ed89c344704f4c9d57d3ab0ffd7",
      "url": "https://sepolia.basescan.org/tx/0x65bf0c495eebf50da4a1dbd2badc5e2437687ed89c344704f4c9d57d3ab0ffd7",
      "note": "0.0005 ETH shielded note deposit from player wallet (only public link of this wallet)",
      "from": "0xc7233cb1c5b02ea4b489e70b58adb102126e8e51"
    },
    {
      "step": "00c",
      "action": "SeekerPool.deposit",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x094e907f5b99f371b058ef35bff2888ed23eb294e4fe9e6de688ee000df422b2",
      "url": "https://sepolia.basescan.org/tx/0x094e907f5b99f371b058ef35bff2888ed23eb294e4fe9e6de688ee000df422b2",
      "note": "0.0005 ETH shielded note deposit from player wallet (only public link of this wallet)",
      "from": "0xf2b40172efd35e4a06fcbf28ebcb31bbb87bf121"
    },
    {
      "step": "01",
      "action": "openRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xb5bfd04e78b6630d930443fa2783f15861584ffb67f589656bc915db05bf7533",
      "url": "https://sepolia.basescan.org/tx/0xb5bfd04e78b6630d930443fa2783f15861584ffb67f589656bc915db05bf7533",
      "note": "Opens Round #5 (owner)",
      "from": "0x1b3a608e0c2b5d6eae7eddf566ef4bb487bad78d"
    },
    {
      "step": "02a",
      "action": "SeekerPool.joinRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x583a9fd247577c7bbaaef05c3fff0c69a9356f8265cc981e744010e5acd693e8",
      "url": "https://sepolia.basescan.org/tx/0x583a9fd247577c7bbaaef05c3fff0c69a9356f8265cc981e744010e5acd693e8",
      "note": "Groth16 pool spend (630ms, 453,296 gas) via relayer — unlinked from deposit wallet",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": true
    },
    {
      "step": "02b",
      "action": "SeekerPool.joinRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xf9d4a2eaf09fe6adc04ee98f158868393e4de180b884493b06601b1c8d0da297",
      "url": "https://sepolia.basescan.org/tx/0xf9d4a2eaf09fe6adc04ee98f158868393e4de180b884493b06601b1c8d0da297",
      "note": "Groth16 pool spend (396ms, 441,166 gas) via relayer — unlinked from deposit wallet",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": false
    },
    {
      "step": "02c",
      "action": "SeekerPool.joinRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xad926179d01203486788144a72b9c1b6321ba604e9c0a31b2336896ceccdfbd5",
      "url": "https://sepolia.basescan.org/tx/0xad926179d01203486788144a72b9c1b6321ba604e9c0a31b2336896ceccdfbd5",
      "note": "Groth16 pool spend (441ms, 429,329 gas) via relayer — unlinked from deposit wallet",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": false
    },
    {
      "step": "03a",
      "action": "submitSealedBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x9299a781400f60138c4826b939ebcfb80223ce5225aad84eb57eac1ec2bf728e",
      "url": "https://sepolia.basescan.org/tx/0x9299a781400f60138c4826b939ebcfb80223ce5225aad84eb57eac1ec2bf728e",
      "note": "Semaphore v4 Groth16 (756ms, 344,886 gas) via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": true
    },
    {
      "step": "03b",
      "action": "submitSealedBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x408b74a8ae6d5f4f1be70d926e009d6283534977068ec0f5f06dde400d73bb4b",
      "url": "https://sepolia.basescan.org/tx/0x408b74a8ae6d5f4f1be70d926e009d6283534977068ec0f5f06dde400d73bb4b",
      "note": "Semaphore v4 Groth16 (229ms, 327,774 gas) via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": false
    },
    {
      "step": "03c",
      "action": "submitSealedBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x78fde2fc497523ad2da772a8607cc5420cfe19a6152cbf6294aaa45a3cf07ebc",
      "url": "https://sepolia.basescan.org/tx/0x78fde2fc497523ad2da772a8607cc5420cfe19a6152cbf6294aaa45a3cf07ebc",
      "note": "Semaphore v4 Groth16 (570ms, 327,774 gas) via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55",
      "highlight": false
    },
    {
      "step": "04",
      "action": "closeRound (RoundClosed)",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x423fb35765066c252551e91cca2d0a6c95938dbf9a4b4ee4718d6609a4c04b0a",
      "url": "https://sepolia.basescan.org/tx/0x423fb35765066c252551e91cca2d0a6c95938dbf9a4b4ee4718d6609a4c04b0a",
      "note": "Origin event emits seed = blockhash ^ roundSalt",
      "from": "0x1b3a608e0c2b5d6eae7eddf566ef4bb487bad78d",
      "highlight": true
    },
    {
      "step": "05",
      "action": "ChainSeekReactive.react()",
      "network": "Reactive Lasna",
      "chainId": 5318007,
      "hash": "0xf26d6f71d057962e3cba2b44676b60f4f6eba60c90a9a3a7e3f2f9691335cccd",
      "url": "https://lasna.reactscan.net/tx/0xf26d6f71d057962e3cba2b44676b60f4f6eba60c90a9a3a7e3f2f9691335cccd",
      "note": "Reactive RSC dispatches both callbacks",
      "highlight": true
    },
    {
      "step": "06a",
      "action": "TreasureVault.landTreasure()",
      "network": "Ethereum Sepolia",
      "chainId": 11155111,
      "hash": "0x984c3251f106768798ad154b838704c6a400725c44042d28f46781d507788fd0",
      "url": "https://sepolia.etherscan.io/tx/0x984c3251f106768798ad154b838704c6a400725c44042d28f46781d507788fd0",
      "note": "Beacon dropped to stealth 0x53F7…b9D2",
      "highlight": true
    },
    {
      "step": "06b",
      "action": "ChainSeekGame.settleRound()",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0x15a2d4f9be62535a32df05802d98b71333ea6b7cef2f2d067624d9d8ee84be56",
      "url": "https://sepolia.basescan.org/tx/0x15a2d4f9be62535a32df05802d98b71333ea6b7cef2f2d067624d9d8ee84be56",
      "note": "Authenticated Reactive callback opens reveal window",
      "highlight": true
    },
    {
      "step": "07",
      "action": "revealWinningBet",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xbbc3701a596e79952b529fe7366e7fc441c37b3ac5e4e2667f13208008157911",
      "url": "https://sepolia.basescan.org/tx/0xbbc3701a596e79952b529fe7366e7fc441c37b3ac5e4e2667f13208008157911",
      "note": "Winner revealed via relayer",
      "from": "0x7b4562454cfecd2aa92ac45636cfddf04f168e55"
    },
    {
      "step": "08",
      "action": "finalizeRound",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xc2ff7a1c5bcd351be9ca1ca36156d72a90e0434972073b968077071e29c9fd53",
      "url": "https://sepolia.basescan.org/tx/0xc2ff7a1c5bcd351be9ca1ca36156d72a90e0434972073b968077071e29c9fd53",
      "note": "Computes equal winner payout share",
      "from": "0x1b3a608e0c2b5d6eae7eddf566ef4bb487bad78d"
    },
    {
      "step": "09",
      "action": "claimPayout",
      "network": "Base Sepolia",
      "chainId": 84532,
      "hash": "0xcd6364d98976fb891259afa917199083314d09510b0779e25eaf0bdcaff819b7",
      "url": "https://sepolia.basescan.org/tx/0xcd6364d98976fb891259afa917199083314d09510b0779e25eaf0bdcaff819b7",
      "note": "+0.0015 ETH to fresh recipient 0x6D1d…0072",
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

export const POOL_ABI = parseAbi([
  "function DENOMINATION() external view returns (uint256)",
  "function LEVELS() external view returns (uint32)",
  "function nextIndex() external view returns (uint32)",
  "function getLastRoot() external view returns (uint256)",
  "function isKnownRoot(uint256 root) external view returns (bool)",
  "function isSpent(uint256 nullifierHash) external view returns (bool)",
  "function deposit(uint256 commitment) external payable returns (uint32)",
  "function joinRound((uint256[2] pA, uint256[2][2] pB, uint256[2] pC) proof, uint256 root, uint256 nullifierHash, uint256 roundId, uint256 identityCommitment) external",
  "function withdraw((uint256[2] pA, uint256[2][2] pB, uint256[2] pC) proof, uint256 root, uint256 nullifierHash, address recipient) external",
  "event Deposited(uint256 indexed commitment, uint32 indexed leafIndex, uint256 timestamp, uint256 newRoot)",
  "event JoinedRoundFromPool(uint256 indexed roundId, uint256 indexed nullifierHash, uint256 identityCommitment)",
  "event Withdrawn(address indexed recipient, uint256 indexed nullifierHash)",
]);
