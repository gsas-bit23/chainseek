import type { LocalIdentityState, PoolNoteSecret, SealedBetReceipt } from "../lib/zk";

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
    surface: "#050d17",
  },
  {
    id: "heist",
    label: "Paper Heist",
    shortLabel: "Heist",
    tagline: "Hand-drafted blueprint vaults, wax seals & thief trails",
    accent: "#e53935",
    surface: "#08162b",
  },
  {
    id: "static",
    label: "Signal Static",
    shortLabel: "Static",
    tagline: "CRT broadcast snow, scrambled glyphs & glitch lock-on",
    accent: "#39ff14",
    surface: "#050608",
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

export type GameMode = "sandbox" | "live";

/** How live pool-join / bet / reveal / claim / withdraw txs are sent: free gasless relayer (default) or the connected wallet. */
export type SendVia = "relayer" | "wallet";

/** How live round joins are performed: shielded SeekerPool (default) or direct wallet fallback. */
export type JoinVia = "pool" | "direct";

/** A shielded SeekerPool deposit note persisted locally in the browser (never sent on-chain). */
export interface StoredPoolNote extends PoolNoteSecret {
  id: string;
  mode: GameMode;
  poolAddress: string;
  leafIndex?: number;
  depositTx?: string;
  depositedAt: number;
  spentAt?: number;
  spentAction?: "join" | "withdraw";
  spentTx?: string;
  spentRoundId?: number;
  spentRecipient?: string;
}

/**
 * A sealed-bet receipt persisted in localStorage, scoped to the mode + contract it was created for
 * so sandbox receipts never surface as live receipts (and vice versa).
 */
export interface StoredBetReceipt extends SealedBetReceipt {
  id: string;
  mode: GameMode;
  /** Lower-cased ChainSeekGame address the bet belongs to. */
  gameAddress: string;
  /** Sandbox rounds restart at #1 every session, so sandbox receipts are also bound to a session nonce. */
  sandboxSession?: string;
  createdAt: number;
  /** Live bet tx + sender (the relayer address when sent gaslessly). */
  betTx?: string;
  betFrom?: string;
  revealedAt?: number;
  revealTx?: string;
  revealFrom?: string;
  claimedAt?: number;
  claimTx?: string;
  claimFrom?: string;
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
  joinVia: JoinVia;
  setJoinVia: (v: JoinVia) => void;
  poolAddress: string;
  poolDepositCount: number;
  poolNotes: StoredPoolNote[];
  poolProving: boolean;
  handleDepositToPool: () => Promise<void>;
  handleWithdrawFromPool: (note: StoredPoolNote) => Promise<void>;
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
  /** Receipts for the current mode + contract only. */
  savedBets: StoredBetReceipt[];
  latestBet: StoredBetReceipt | null;
  isBetForCurrentRound: (bet: StoredBetReceipt) => boolean;
  sendVia: SendVia;
  setSendVia: (v: SendVia) => void;
  handleGenerateAndSubmitBet: () => Promise<void>;
  handleSimulateCloseAndReact: () => Promise<void>;
  handleRevealAndClaim: (bet: StoredBetReceipt) => Promise<void>;
  handleClaimPayout: (bet: StoredBetReceipt) => Promise<void>;
  handleStartNewSandboxRound: () => void;
  logs: ActivityEntry[];
  pulses: VisualPulseState;
  triggerDemoPulse: (kind: "bet" | "close" | "reveal") => void;
}
