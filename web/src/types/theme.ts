import type { LocalIdentityState, SealedBetReceipt } from "../lib/zk";

export type ThemeId = "sonar" | "heist" | "static";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  shortLabel: string;
  tagline: string;
  accent: string;
  surface: string;
}

export const THEME_LIST: ThemeMeta[] = [
  {
    id: "sonar",
    label: "Sonar Abyss",
    shortLabel: "Sonar",
    tagline: "Deep-sea trench telemetry & bioluminescent ZK shadows",
    accent: "#22d3ee",
    surface: "#030b14",
  },
  {
    id: "heist",
    label: "Paper Heist",
    shortLabel: "Heist",
    tagline: "Hand-drafted blueprint vaults, wax seals & thief trails",
    accent: "#ef4444",
    surface: "#163a6b",
  },
  {
    id: "static",
    label: "Signal Static",
    shortLabel: "Static",
    tagline: "CRT broadcast snow, scrambled glyphs & glitch lock-on",
    accent: "#39ff14",
    surface: "#08090e",
  },
];

export type RoundStateLabel = "Open" | "Closed" | "Settled" | "Finalized";

export interface RoundView {
  roundId: number;
  state: RoundStateLabel;
  zkMode: boolean;
  betAmountWei: bigint;
  potWei: bigint;
  memberCount: number;
  betCount: number;
  targetBlock: number;
  winningChainIdx: number | null;
  treasureStealth: string | null;
  revealDeadline: number;
  winnerCount: number;
  payoutPerWinnerWei: bigint;
}

export interface ActivityEntry {
  time: string;
  text: string;
  link?: string;
}

export interface VisualPulseState {
  betSeq: number;
  betChainIdx: number;
  closeSeq: number;
  revealSeq: number;
}

export interface ChainSeekGameController {
  mode: "sandbox" | "live";
  setMode: (m: "sandbox" | "live") => void;
  gameAddress: string;
  setGameAddress: (addr: string) => void;
  walletAddr: `0x${string}` | null;
  connectWallet: () => Promise<void>;
  refreshLiveRound: () => Promise<void>;
  identity: LocalIdentityState;
  handleRegenerateIdentity: () => void;
  round: RoundView;
  setZkModeLocal: (zk: boolean) => void;
  joinedRound: boolean;
  handleJoinRound: () => Promise<void>;
  selectedChain: number;
  setSelectedChain: (idx: number) => void;
  payoutRecipient: string;
  setPayoutRecipient: (addr: string) => void;
  regenerateRecipient: () => void;
  proving: boolean;
  busy: string | null;
  error: string | null;
  clearError: () => void;
  savedBets: SealedBetReceipt[];
  latestBet: SealedBetReceipt | null;
  handleGenerateAndSubmitBet: () => Promise<void>;
  handleSimulateCloseAndReact: () => Promise<void>;
  handleRevealAndClaim: (bet: SealedBetReceipt) => Promise<void>;
  handleClaimPayout: (bet: SealedBetReceipt) => Promise<void>;
  handleStartNewSandboxRound: () => void;
  logs: ActivityEntry[];
  pulses: VisualPulseState;
  triggerDemoPulse: (kind: "bet" | "close" | "reveal") => void;
}

export interface ThemeViewProps {
  game: ChainSeekGameController;
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  cycleTheme: () => void;
  reducedMotion: boolean;
}
