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
  vaultKey: "vaultBase" | "vaultEth" | "vaultLasna";
}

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
    chainId: 5318007,
    name: "Reactive Lasna",
    shortName: "LASNA",
    color: "#10b981",
    callbackProxy: "0x8888888888888888888888888888888888888888",
    explorerBase: "https://lasna.reactscan.net",
    angleDeg: 150,
    role: "RSC Host + Vault [2]",
    vaultKey: "vaultLasna",
  },
];

export const SEMAPHORE_V4_BASE_SEPOLIA = "0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D";
export const REACTIVE_SYSTEM_CONTRACT = "0x8888888888888888888888888888888888888888";

export const DEPLOYED = {
  gameAddress:
    (import.meta.env.VITE_GAME_ADDRESS as string | undefined) ||
    "0x0dcba69499b0c5ba821a124e2bb7828cde63d06b",
  rscAddress:
    (import.meta.env.VITE_RSC_ADDRESS as string | undefined) ||
    "0xcb3044e3a6148f98af250e4b451cb3846c9ca968",
  vaultBase:
    (import.meta.env.VITE_VAULT_BASE as string | undefined) ||
    "0x0f4eec041c6a577d586a506b99fe476508fd91e4",
  vaultEth:
    (import.meta.env.VITE_VAULT_ETH as string | undefined) ||
    "0x1d953612419e91f171b84ec3e211733b70b8278b",
  vaultLasna:
    (import.meta.env.VITE_VAULT_LASNA as string | undefined) ||
    "0x9feb83efb6a57f636348101739b359c9c8866194",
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
}

export const PROOF_OF_LOOP = {
  roundId: 2,
  completedAt: "2026-11-30T04:27:35Z",
  zkLevel: "Phase 1 — Full ZK (Live Semaphore v4 Groth16 on Base Sepolia)",
  winningChainIdx: 0,
  winningChainName: "Base Sepolia",
  winningChainId: 84532,
  fullLoopSeconds: 2,
  treasureStealth: "0xca3f4B07f5DA96010BE34f74e06efe4B3A521198",
  treasureStealthUrl: "https://sepolia.basescan.org/address/0xca3f4B07f5DA96010BE34f74e06efe4B3A521198",
  stealthBountyETH: "0.00001",
  payoutReceivedETH: "0.001",
  unlinkableWallets: [
    { role: "Depositor (Join)", address: "0xE2b39882b20FaA61B333989BA8ce4E4c9669bD5b" },
    { role: "ZK Relayer (Bet)", address: "0xC24d3f3d0487355eD9f1200d754a127D1Fa2468c" },
    { role: "Revealer (Open)", address: "0x1bEf78D84221Ba78A7747773746bdC15F0666F44" },
    { role: "Payout Recipient", address: "0x83307A185f3e7798B2cAF4F5DE6aec37Aca6BD30" },
  ],
  contracts: [
    {
      label: "ChainSeekReactive (RSC Host)",
      network: "Reactive Lasna (5318007)",
      address: DEPLOYED.rscAddress,
      url: `https://lasna.reactscan.net/address/${DEPLOYED.rscAddress}`,
    },
    {
      label: "ChainSeekGame (Origin)",
      network: "Base Sepolia (84532)",
      address: DEPLOYED.gameAddress,
      url: `https://sepolia.basescan.org/address/${DEPLOYED.gameAddress}`,
    },
    {
      label: "TreasureVault [0]",
      network: "Base Sepolia (84532)",
      address: DEPLOYED.vaultBase,
      url: `https://sepolia.basescan.org/address/${DEPLOYED.vaultBase}`,
    },
    {
      label: "TreasureVault [1]",
      network: "Ethereum Sepolia (11155111)",
      address: DEPLOYED.vaultEth,
      url: `https://sepolia.etherscan.io/address/${DEPLOYED.vaultEth}`,
    },
    {
      label: "TreasureVault [2]",
      network: "Reactive Lasna (5318007)",
      address: DEPLOYED.vaultLasna,
      url: `https://lasna.reactscan.net/address/${DEPLOYED.vaultLasna}`,
    },
  ],
  txs: [
    {
      step: "01",
      action: "openRound",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0xd0547a3d73384b78e3c7f2624292fc5f5db27f0760da464d9a7cc433ef9486f8",
      url: "https://sepolia.basescan.org/tx/0xd0547a3d73384b78e3c7f2624292fc5f5db27f0760da464d9a7cc433ef9486f8",
      note: "Opens Round #2 (Semaphore v4 ZK enabled)",
    },
    {
      step: "02a",
      action: "joinRound (Winner)",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0x351cf766d419f45a4fd1b9ecb5b2d7ce8ee4707cb7aa2bfd54f10456cab49db5",
      url: "https://sepolia.basescan.org/tx/0x351cf766d419f45a4fd1b9ecb5b2d7ce8ee4707cb7aa2bfd54f10456cab49db5",
      note: "0.0005 ETH + commitment from 0xE2b3...bD5b",
    },
    {
      step: "02b",
      action: "joinRound (Player 1)",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0x21f0a3f668760015596628e97b90c175b00a60f8e7cd4189226b5112eae6fb65",
      url: "https://sepolia.basescan.org/tx/0x21f0a3f668760015596628e97b90c175b00a60f8e7cd4189226b5112eae6fb65",
      note: "0.0005 ETH + commitment from 0xE1b9...5697",
    },
    {
      step: "03a",
      action: "submitSealedBet (Winner)",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0xdf64ba365ff63b8c89beed37097ff7bca721061ce8ecf0e4787eeda85c913762",
      url: "https://sepolia.basescan.org/tx/0xdf64ba365ff63b8c89beed37097ff7bca721061ce8ecf0e4787eeda85c913762",
      note: "Groth16 proof verified on-chain (491ms, 344,850 gas)",
      highlight: true,
    },
    {
      step: "03b",
      action: "submitSealedBet (Player 1)",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0xd1ff0f3a687a6d7870875573e05345b368ffb9bf50e1d26b9b9f236bc38328f0",
      url: "https://sepolia.basescan.org/tx/0xd1ff0f3a687a6d7870875573e05345b368ffb9bf50e1d26b9b9f236bc38328f0",
      note: "Groth16 proof verified on-chain (199ms, 327,786 gas)",
    },
    {
      step: "04",
      action: "closeRound (RoundClosed)",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0x65fa1d9a8fa2867e482165508413d2fded8c420150d0a8994acff01999949c7e",
      url: "https://sepolia.basescan.org/tx/0x65fa1d9a8fa2867e482165508413d2fded8c420150d0a8994acff01999949c7e",
      note: "Origin event emits seed = blockhash ^ roundSalt",
      highlight: true,
    },
    {
      step: "05",
      action: "ChainSeekReactive.react()",
      network: "Reactive Lasna",
      chainId: 5318007,
      hash: "0xa111dc1b935a1fb5d3f18ece027d330779aa7c9fa38a085f36cbd5f41a19e4bb",
      url: "https://lasna.reactscan.net/tx/0xa111dc1b935a1fb5d3f18ece027d330779aa7c9fa38a085f36cbd5f41a19e4bb",
      note: "Autonomous Omni RSC dispatches 2 callbacks (~2s)",
      highlight: true,
    },
    {
      step: "06a",
      action: "TreasureVault.landTreasure()",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0x81921f6a018e1ea47ebb0f41a15fdc995e8b610e143593705f1d35c6b4d4c1b8",
      url: "https://sepolia.basescan.org/tx/0x81921f6a018e1ea47ebb0f41a15fdc995e8b610e143593705f1d35c6b4d4c1b8",
      note: "0.00001 ETH beacon dropped to stealth 0xca3f...1198",
      highlight: true,
    },
    {
      step: "06b",
      action: "ChainSeekGame.settleRound()",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0xe079a46479e3da4f8268d1b6ee4d05f2dc4d55b56e817e4eb3fc21c8bacd1a7b",
      url: "https://sepolia.basescan.org/tx/0xe079a46479e3da4f8268d1b6ee4d05f2dc4d55b56e817e4eb3fc21c8bacd1a7b",
      note: "Authenticated Omni callback opens reveal window",
      highlight: true,
    },
    {
      step: "07",
      action: "revealWinningBet",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0x4392b6ad2b90478d0aba46ea059bb533549c355fa83c815ddcb879fb57dcfd08",
      url: "https://sepolia.basescan.org/tx/0x4392b6ad2b90478d0aba46ea059bb533549c355fa83c815ddcb879fb57dcfd08",
      note: "Revealed by unrelated wallet 0x1bEf...6F44",
    },
    {
      step: "08",
      action: "finalizeRound",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0xae651d2fab4694634bcf64d491d508b602ccdb66a8a7ab1cf498cc1b1a9e9026",
      url: "https://sepolia.basescan.org/tx/0xae651d2fab4694634bcf64d491d508b602ccdb66a8a7ab1cf498cc1b1a9e9026",
      note: "Computes equal winner payout share",
    },
    {
      step: "09",
      action: "claimPayout",
      network: "Base Sepolia",
      chainId: 84532,
      hash: "0x0bb7548b6aff60d02b2b90d69421abb1fd10c90c6046dd4d246f38f3c5c3edb5",
      url: "https://sepolia.basescan.org/tx/0x0bb7548b6aff60d02b2b90d69421abb1fd10c90c6046dd4d246f38f3c5c3edb5",
      note: "+0.001 ETH paid to fresh unlinkable 0x8330...BD30",
      highlight: true,
    },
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
  "event MemberJoined(uint256 indexed roundId, uint256 indexed semaphoreGroupId, uint256 identityCommitment, uint256 memberCount)",
]);
