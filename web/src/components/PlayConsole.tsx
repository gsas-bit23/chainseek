import React from "react";
import { motion } from "motion/react";
import { formatEther } from "viem";
import {
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  Sparkles,
  Unlock,
  Waves,
} from "lucide-react";
import { TARGET_CHAINS } from "../config/chains";
import type { ChainSeekGameController, ThemeId } from "../types/theme";

interface PlayConsoleProps {
  game: ChainSeekGameController;
  theme: ThemeId;
  reducedMotion: boolean;
}

const LABELS: Record<
  ThemeId,
  {
    step1: string;
    step2: string;
    step3: string;
    pickLabel: string;
    betCta: string;
    closeCta: string;
    feedTitle: string;
  }
> = {
  sonar: {
    step1: "Acoustic Identity & Dive Deposit",
    step2: "Seal Trench Pick (Semaphore v4 Groth16)",
    step3: "Surface & Claim Treasury",
    pickLabel: "Choose destination for your hidden ZK drop",
    betCta: "Prove Groth16 & Sink Sealed Bet",
    closeCta: "Close Round & Trigger Abyssal Throw",
    feedTitle: "Sonar Telemetry Log",
  },
  heist: {
    step1: "Forged Alias & Vault Buy-In",
    step2: "Wax-Seal Blueprint Envelope (Groth16)",
    step3: "Crack Winning Vault & Collect Loot",
    pickLabel: "Mark target vault on your sealed blueprint",
    betCta: "Stamp Groth16 Seal & Slide Envelope",
    closeCta: "Close Round & Dispatch Reactive Throw",
    feedTitle: "Heist Operations Ledger",
  },
  static: {
    step1: "Ghost Signal ID & Channel Entry",
    step2: "Encrypt Channel Glyph (Groth16)",
    step3: "Lock Signal & Extract Payout",
    pickLabel: "Tune target broadcast channel",
    betCta: "Generate Groth16 & Broadcast Cipher",
    closeCta: "Close Round & Trigger Static Lock",
    feedTitle: "CRT Signal Intercepts",
  },
};

export const PlayConsole: React.FC<PlayConsoleProps> = ({ game, theme, reducedMotion }) => {
  const { round, latestBet } = game;
  const copy = LABELS[theme];

  return (
    <div className="console-grid">
      {/* LEFT: Live Contract Config (if Live) + Step 1 + Step 2 */}
      <div className="console-col">
        {game.mode === "live" && (
          <motion.div className={`panel hud panel--${theme}`} layout>
            <div className="panel__head">
              <span className="panel__title">
                <Waves size={15} className="panel__icon" /> Live Base Sepolia Contract
              </span>
              <motion.button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void game.refreshLiveRound()}
                whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                data-magnetic="true"
              >
                <RefreshCw size={13} /> Sync On-Chain
              </motion.button>
            </div>
            <label className="field-label mono" htmlFor="game-address-input">
              ChainSeekGame (Base Sepolia 84532)
            </label>
            <div className="inline-input-row">
              <input
                id="game-address-input"
                className="field-input mono"
                value={game.gameAddress}
                onChange={(e) => game.setGameAddress(e.target.value)}
                placeholder="0x..."
              />
              <a
                className="btn btn--ghost btn--sm"
                href={`https://sepolia.basescan.org/address/${game.gameAddress}`}
                target="_blank"
                rel="noreferrer"
                data-magnetic="true"
              >
                BaseScan <ExternalLink size={12} />
              </a>
            </div>
            {round.state === "Finalized" && (
              <p className="field-hint">
                Live Round #{round.roundId} is finalized on-chain. Switch to{" "}
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => game.setMode("sandbox")}
                >
                  Browser ZK Sandbox
                </button>{" "}
                to interactively join, prove a real Semaphore v4 Groth16 bet in WASM, close, and claim right now.
              </p>
            )}
          </motion.div>
        )}

        {/* STEP 1 */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">01</span>
              <Lock size={15} className="panel__icon" /> {copy.step1}
            </span>
            <motion.button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={game.handleRegenerateIdentity}
              whileHover={reducedMotion ? undefined : { scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              data-magnetic="true"
            >
              <KeyRound size={13} /> New Identity
            </motion.button>
          </div>

          <label className="field-label mono">
            Semaphore v4 Identity Commitment (trapdoor stays local)
          </label>
          <div className="commitment-box mono">{game.identity.commitment}</div>

          <div className="panel__footer-row">
            <span className="muted-note">
              Uniform stake: <strong>{formatEther(round.betAmountWei)} ETH</strong>
            </span>
            <motion.button
              type="button"
              className="btn btn--primary"
              onClick={() => void game.handleJoinRound()}
              disabled={round.state !== "Open" || !!game.busy}
              whileHover={reducedMotion ? undefined : { y: -1, scale: 1.01 }}
              whileTap={{ scale: 0.97 }}
              data-magnetic="true"
            >
              {game.joinedRound
                ? "Joined Group ✓"
                : round.state !== "Open"
                  ? `Round #${round.roundId} ${round.state}`
                  : `Join Round #${round.roundId} (${formatEther(round.betAmountWei)} ETH)`}
            </motion.button>
          </div>
        </motion.div>

        {/* STEP 2 */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">02</span>
              <Sparkles size={15} className="panel__icon" /> {copy.step2}
            </span>
            <label className="zk-toggle mono">
              <input
                type="checkbox"
                checked={round.zkMode}
                onChange={(e) => game.setZkModeLocal(e.target.checked)}
                disabled={game.mode === "live"}
              />
              <span>Full ZK Mode</span>
            </label>
          </div>

          <label className="field-label mono">{copy.pickLabel}</label>
          <div className="chain-select-grid">
            {TARGET_CHAINS.map((c) => {
              const active = game.selectedChain === c.idx;
              const isWinner = round.winningChainIdx === c.idx;
              return (
                <motion.button
                  key={c.chainId}
                  type="button"
                  className={`chain-choice ${active ? "is-selected" : ""} ${isWinner ? "is-winner" : ""}`}
                  onClick={() => game.setSelectedChain(c.idx)}
                  whileHover={reducedMotion ? undefined : { y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  data-magnetic="true"
                >
                  <div className="chain-choice__top">
                    <span className="chain-choice__dot" style={{ background: c.color }} />
                    <strong>{c.shortName}</strong>
                  </div>
                  <span className="chain-choice__name">{c.name}</span>
                  <span className="chain-choice__id mono">#{c.chainId}</span>
                </motion.button>
              );
            })}
          </div>

          <label className="field-label mono" htmlFor="payout-recipient-input">
            Fresh Payout Recipient Address (unlinkable to deposit wallet)
          </label>
          <div className="inline-input-row">
            <input
              id="payout-recipient-input"
              className="field-input mono"
              value={game.payoutRecipient}
              onChange={(e) => game.setPayoutRecipient(e.target.value)}
            />
            <motion.button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={game.regenerateRecipient}
              whileTap={{ scale: 0.95 }}
              data-magnetic="true"
            >
              Fresh
            </motion.button>
          </div>

          <motion.button
            type="button"
            className="btn btn--accent btn--full"
            onClick={() => void game.handleGenerateAndSubmitBet()}
            disabled={game.proving || round.state !== "Open" || !!game.busy}
            whileHover={reducedMotion ? undefined : { y: -1, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            data-magnetic="true"
          >
            {game.proving
              ? "Proving Semaphore v4 Groth16 in WASM..."
              : round.zkMode
                ? copy.betCta
                : "Submit Commit-Reveal Sealed Bet"}
          </motion.button>

          {latestBet && (
            <motion.div
              className="receipt-proof mono"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="receipt-proof__head">
                <span className="status-chip status-chip--ok">SEALED BET VERIFIED</span>
                <span>
                  {latestBet.zkMode
                    ? `Groth16 ${latestBet.proveMs}ms · depth ${latestBet.merkleTreeDepth}`
                    : "Commit-Reveal"}
                </span>
              </div>
              <div>
                <span className="muted-note">Hidden Pick:</span> {TARGET_CHAINS[latestBet.chainIdx]?.name} (local only)
              </div>
              <div>
                <span className="muted-note">Sealed Msg (248b):</span> {latestBet.sealedMessage.slice(0, 26)}...
              </div>
              {latestBet.nullifier && (
                <div>
                  <span className="muted-note">Nullifier (scope={latestBet.roundId}):</span>{" "}
                  {latestBet.nullifier.slice(0, 26)}...
                </div>
              )}
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* RIGHT: Step 3 Reveal & Claim + 3-Hop Unlinkability + Activity Log */}
      <div className="console-col">
        {/* ROUND CONTROLS + STEP 3 */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">03</span>
              <Unlock size={15} className="panel__icon" /> {copy.step3}
            </span>
            <span className="muted-note mono">{game.savedBets.length} local receipt(s)</span>
          </div>

          <div className="action-bar">
            {round.state === "Open" ? (
              <motion.button
                type="button"
                className="btn btn--gold btn--full"
                onClick={() => void game.handleSimulateCloseAndReact()}
                disabled={!!game.busy}
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={{ scale: 0.97 }}
                data-magnetic="true"
              >
                <Sparkles size={15} />
                {game.mode === "sandbox" ? copy.closeCta : "Close Round on Base Sepolia"}
              </motion.button>
            ) : game.mode === "sandbox" ? (
              <motion.button
                type="button"
                className="btn btn--primary btn--full"
                onClick={game.handleStartNewSandboxRound}
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={{ scale: 0.97 }}
                data-magnetic="true"
              >
                <RefreshCw size={14} /> Open Next Sandbox Round
              </motion.button>
            ) : (
              <motion.button
                type="button"
                className="btn btn--primary btn--full"
                onClick={() => game.setMode("sandbox")}
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={{ scale: 0.97 }}
                data-magnetic="true"
              >
                <Sparkles size={14} /> Launch Interactive Browser ZK Sandbox
              </motion.button>
            )}
          </div>

          {game.savedBets.length === 0 ? (
            <p className="empty-receipt-note">
              No local sealed bet receipts yet. Submit a sealed bet in Sandbox or Live mode—your salt and fresh payout
              recipient stay in browser storage until you choose to reveal a winning pick.
            </p>
          ) : (
            <div className="receipt-list">
              {game.savedBets.slice(0, 4).map((b, idx) => {
                const isCurrentRound = b.roundId === round.roundId;
                const isWin = isCurrentRound && round.winningChainIdx === b.chainIdx;
                return (
                  <div className="receipt-item" key={`${b.roundId}-${idx}`}>
                    <div>
                      <strong>
                        Round #{b.roundId} · {TARGET_CHAINS[b.chainIdx]?.name}
                      </strong>
                      <div className="mono muted-note">
                        Recipient: {b.recipient.slice(0, 10)}...{b.recipient.slice(-6)}
                      </div>
                    </div>
                    <div className="receipt-item__actions">
                      <motion.button
                        type="button"
                        className={`btn btn--sm ${isWin ? "btn--gold" : "btn--ghost"}`}
                        disabled={!isCurrentRound || (round.state !== "Settled" && round.state !== "Finalized")}
                        onClick={() => void game.handleRevealAndClaim(b)}
                        whileTap={{ scale: 0.96 }}
                        data-magnetic="true"
                      >
                        {isWin ? "Reveal & Claim!" : round.state === "Open" ? "Awaiting Settle" : "Keep Hidden"}
                      </motion.button>
                      {game.mode === "live" && isWin && round.state === "Finalized" && (
                        <motion.button
                          type="button"
                          className="btn btn--sm btn--primary"
                          onClick={() => void game.handleClaimPayout(b)}
                          whileTap={{ scale: 0.96 }}
                          data-magnetic="true"
                        >
                          Claim Payout
                        </motion.button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>

        {/* 3-HOP UNLINKABILITY */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <Shield size={15} className="panel__icon" /> 3-Hop Zero-Knowledge Unlinkability
            </span>
          </div>
          <div className="hops-grid">
            <div className="hop-card">
              <span className="hop-card__num mono">01</span>
              <strong>Anonymous Join</strong>
              <p>Uniform 0.0005 ETH stake + Semaphore v4 identity commitment enter the round LeanIMT.</p>
            </div>
            <div className="hop-card">
              <span className="hop-card__num mono">02</span>
              <strong>Relayed Groth16 Bet</strong>
              <p>Any fresh relayer submits your BN254 proof with scope=roundId &amp; 248-bit sealed message.</p>
            </div>
            <div className="hop-card">
              <span className="hop-card__num mono">03</span>
              <strong>Fresh Payout Claim</strong>
              <p>Only winners reveal from a fresh wallet to a 4th payout address. Losers remain private forever.</p>
            </div>
          </div>
        </motion.div>

        {/* ACTIVITY LOG */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">{copy.feedTitle}</span>
            <span className="muted-note mono">Base · Sepolia · Lasna</span>
          </div>
          <div className="activity-feed">
            {game.logs.map((l, i) => (
              <div className="activity-row" key={`${l.time}-${i}`}>
                <span className="activity-row__text">{l.text}</span>
                <span className="activity-row__meta mono">
                  {l.link ? (
                    <a href={l.link} target="_blank" rel="noreferrer" data-magnetic="true">
                      tx <ExternalLink size={11} />
                    </a>
                  ) : (
                    l.time
                  )}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
};
