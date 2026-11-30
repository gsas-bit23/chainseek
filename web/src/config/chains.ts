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
}

export const TARGET_CHAINS: TargetChainInfo[] = [
  {
    idx: 0,
    chainId: 84532,
    name: "Base Sepolia",
    shortName: "BASE",
    color: "#3b82f6",
    callbackProxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585",
    explorerBase: "https://sepolia.basescan.org",
    angleDeg: -90,
  },
  {
    idx: 1,
    chainId: 11155111,
    name: "Ethereum Sepolia",
    shortName: "SEPOLIA",
    color: "#a855f7",
    callbackProxy: "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4",
    explorerBase: "https://sepolia.etherscan.io",
    angleDeg: 30,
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
