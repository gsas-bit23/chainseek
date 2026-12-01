import React from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { formatEther } from "viem";
import {
  ArrowRight,
  ExternalLink,
  HelpCircle,
  KeyRound,
  Lock,
  RefreshCw,
  Sparkles,
  Unlock,
  Wallet,
} from "lucide-react";
import { PLAYABLE_CHAINS, RELAYER, TARGET_CHAINS } from "../config/chains";
import type { ChainSeekGameController, ThemeId } from "../types/theme";

interface PlayConsoleProps {
  game: ChainSeekGameController;
  theme: ThemeId;
  reducedMotion: boolean;
}

const Tip: React.FC<{ text: string }> = ({ text }) => (
  <span className="info-tip" title={text} aria-label={text}>
    <HelpCircle size={13} />
  </span>
);

export const PlayConsole: React.FC<PlayConsoleProps> = ({ game, theme, reducedMotion }) => {
  const { round, latestBet } = game;

  return (
    <div className="console-grid">
      {/* LEFT COLUMN: Live Contract (when live) + Join + Seal Bet */}
      <div className="console-col">
        {game.mode === "live" && (
          <motion.div className={`panel panel--compact hud panel--${theme}`} layout>
            <div className="panel__head">
              <span className="panel__title">
                Contract
                <Tip text="Live ChainSeekGame contract on Base Sepolia (84532)." />
              </span>
              <div className="panel__head-actions">
                {!game.walletAddr && (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => void game.connectWallet()}
                    data-magnetic="true"
                  >
                    <Wallet size={13} /> Connect
                  </button>
                )}
                <motion.button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => void game.refreshLiveRound()}
                  whileTap={{ scale: 0.96 }}
                  data-magnetic="true"
                >
                  <RefreshCw size={13} /> Sync
                </motion.button>
              </div>
            </div>
            <div className="inline-input-row inline-input-row--tight">
              <input
                id="game-address-input"
                aria-label="ChainSeekGame address on Base Sepolia"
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
                Explorer <ExternalLink size={12} />
              </a>
            </div>
            {round.state === "Finalized" && (
              <p className="field-hint">
                Round #{round.roundId} finalized.{" "}
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => game.setMode("sandbox")}
                >
                  Try Browser ZK Sandbox
                </button>
              </p>
            )}
          </motion.div>
        )}

        {/* STEP 1: JOIN */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">01</span>
              <Lock size={15} className="panel__icon" /> Join
              <Tip text="Deposits the uniform 0.0005 ETH stake with your local Semaphore v4 commitment." />
            </span>
            <motion.button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={game.handleRegenerateIdentity}
              whileTap={{ scale: 0.96 }}
              title="Generate a fresh Semaphore v4 identity locally"
              data-magnetic="true"
            >
              <KeyRound size={13} /> New ID
            </motion.button>
          </div>

          <label className="field-label mono">
            Identity commitment
            <Tip text="Stored locally in your browser; your trapdoor secret is never sent on-chain." />
          </label>
          <div className="commitment-box mono">{game.identity.commitment}</div>

          <div className="panel__footer-row">
            <span className="muted-note mono">Stake: {formatEther(round.betAmountWei)} ETH</span>
            <motion.button
              type="button"
              className="btn btn--primary"
              onClick={() => void game.handleJoinRound()}
              disabled={round.state !== "Open" || !!game.busy}
              whileHover={reducedMotion ? undefined : { y: -1 }}
              whileTap={{ scale: 0.97 }}
              data-magnetic="true"
            >
              {game.joinedRound
                ? "Joined ✓"
                : round.state !== "Open"
                  ? `Round #${round.roundId} ${round.state}`
                  : `Join (${formatEther(round.betAmountWei)} ETH)`}
            </motion.button>
          </div>
        </motion.div>

        {/* STEP 2: SEAL BET */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">02</span>
              <Sparkles size={15} className="panel__icon" /> Bet
              <Tip text="Proves group membership in-browser with Groth16 and submits a 248-bit sealed commitment." />
            </span>
            <label className="zk-toggle mono" title="Toggle Semaphore v4 Groth16 vs commit-reveal (Sandbox only)">
              <input
                type="checkbox"
                checked={round.zkMode}
                onChange={(e) => game.setZkModeLocal(e.target.checked)}
                disabled={game.mode === "live"}
              />
              <span>ZK Proof</span>
            </label>
          </div>

          <label className="field-label mono">Target chain</label>
          <div className="chain-select-grid">
            {PLAYABLE_CHAINS.map((c) => {
              const active = game.selectedChain === c.idx;
              const isWinner = round.winningChainIdx === c.idx;
              return (
                <motion.button
                  key={c.chainId}
                  type="button"
                  className={`chain-choice ${active ? "is-selected" : ""} ${isWinner ? "is-winner" : ""}`}
                  onClick={() => game.setSelectedChain(c.idx)}
                  whileHover={reducedMotion ? undefined : { y: -1 }}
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
            Payout address
            <Tip text="Use a fresh address unlinkable to your deposit wallet." />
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
              title="Generate a random fresh address"
              data-magnetic="true"
            >
              Fresh
            </motion.button>
          </div>

          {game.mode === "live" && (
            <div className="send-via" role="radiogroup" aria-label="How to send bet, reveal and claim" data-testid="send-via">
              <label className={`send-via__opt mono ${game.sendVia === "relayer" ? "is-active" : ""}`}>
                <input
                  type="radio"
                  name="send-via"
                  value="relayer"
                  checked={game.sendVia === "relayer"}
                  onChange={() => game.setSendVia("relayer")}
                />
                Send privately via relayer
              </label>
              <label className={`send-via__opt mono ${game.sendVia === "wallet" ? "is-active" : ""}`}>
                <input
                  type="radio"
                  name="send-via"
                  value="wallet"
                  checked={game.sendVia === "wallet"}
                  onChange={() => game.setSendVia("wallet")}
                />
                Own wallet
              </label>
              <p className="send-via__note muted-note" data-testid="relayer-note">
                {game.sendVia === "relayer" ? (
                  <>
                    Free relayer <span className="mono">{RELAYER.address.slice(0, 6)}…{RELAYER.address.slice(-4)}</span> pays gas
                    for bet, reveal &amp; claim, so they never touch your joining wallet. Your join deposit stays public.
                  </>
                ) : (
                  <>Your connected wallet sends and pays gas. Use a fresh wallet, not the one that joined.</>
                )}
              </p>
            </div>
          )}

          <motion.button
            type="button"
            className="btn btn--accent btn--full"
            onClick={() => void game.handleGenerateAndSubmitBet()}
            disabled={game.proving || round.state !== "Open" || !!game.busy}
            whileHover={reducedMotion ? undefined : { y: -1 }}
            whileTap={{ scale: 0.98 }}
            data-magnetic="true"
          >
            {game.proving
              ? "Proving Groth16..."
              : round.zkMode
                ? "Prove & Submit Bet"
                : "Submit Commit Bet"}
          </motion.button>

          {latestBet && (
            <motion.div
              className="receipt-proof mono"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="receipt-proof__head">
                <span className="status-chip status-chip--ok">SEALED</span>
                <span>
                  {latestBet.zkMode
                    ? `Groth16 ${latestBet.proveMs}ms · depth ${latestBet.merkleTreeDepth}`
                    : "Commit-Reveal"}
                </span>
              </div>
              <div>
                <span className="muted-note">Pick:</span> {TARGET_CHAINS[latestBet.chainIdx]?.name}
              </div>
              <div>
                <span className="muted-note">Msg:</span> {latestBet.sealedMessage.slice(0, 24)}…
              </div>
              {latestBet.nullifier && (
                <div>
                  <span className="muted-note">Nullifier:</span> {latestBet.nullifier.slice(0, 24)}…
                </div>
              )}
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* RIGHT COLUMN: Close & Claim + Activity */}
      <div className="console-col">
        {/* STEP 3: CLOSE, REVEAL & CLAIM */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">03</span>
              <Unlock size={15} className="panel__icon" /> Close &amp; Claim
              <Tip text="Close the round to trigger Reactive Lasna, then reveal & claim if your pick matched." />
            </span>
            <span className="muted-note mono">{game.savedBets.length} saved</span>
          </div>

          {round.winningChainIdx !== null && TARGET_CHAINS[round.winningChainIdx] && !TARGET_CHAINS[round.winningChainIdx].bettable && (
            <p className="muted-note" data-testid="legacy-slot-note">
              This round landed on the legacy Reactive Lasna slot [{round.winningChainIdx}], which nobody can bet on. No
              winner; the pot rolls over to the next round.
            </p>
          )}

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
                {game.mode === "sandbox" ? "Close & Trigger Throw" : "Close Round"}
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
                <RefreshCw size={14} /> Next Sandbox Round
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
                <Sparkles size={14} /> Switch to Sandbox
              </motion.button>
            )}
          </div>

          {game.savedBets.length === 0 ? (
            <p className="empty-receipt-note">No local bet receipts yet.</p>
          ) : (
            <div className="receipt-list">
              {game.savedBets.slice(0, 4).map((b) => {
                const isCurrentRound = game.isBetForCurrentRound(b);
                const isWin = isCurrentRound && round.winningChainIdx === b.chainIdx;
                const claimed = !!b.claimedAt;
                const revealed = !!b.revealedAt;
                const revealLocked = claimed || (game.mode === "live" && revealed);
                return (
                  <div className="receipt-item" key={b.id} data-receipt-mode={b.mode}>
                    <div>
                      <strong>
                        #{b.roundId} · {TARGET_CHAINS[b.chainIdx]?.shortName}
                        {game.mode === "sandbox" && !isCurrentRound && (
                          <span className="muted-note"> · past session</span>
                        )}
                      </strong>
                      <div className="mono muted-note">
                        {b.recipient.slice(0, 8)}…{b.recipient.slice(-6)}
                      </div>
                    </div>
                    <div className="receipt-item__actions">
                      {revealLocked ? (
                        <span className="status-chip status-chip--ok mono" data-testid="receipt-claimed">
                          {claimed ? "Claimed" : "Revealed"}
                        </span>
                      ) : (
                        <motion.button
                          type="button"
                          className={`btn btn--sm ${isWin ? "btn--gold" : "btn--ghost"}`}
                          disabled={
                            !!game.busy ||
                            !isCurrentRound ||
                            (round.state !== "Settled" && round.state !== "Finalized")
                          }
                          onClick={() => void game.handleRevealAndClaim(b)}
                          whileTap={{ scale: 0.96 }}
                          data-magnetic="true"
                        >
                          {isWin ? "Reveal & Claim" : round.state === "Open" ? "Waiting" : "Keep Hidden"}
                        </motion.button>
                      )}
                      {game.mode === "live" && isWin && !claimed && round.state === "Finalized" && (
                        <motion.button
                          type="button"
                          className="btn btn--sm btn--primary"
                          disabled={!!game.busy}
                          onClick={() => void game.handleClaimPayout(b)}
                          whileTap={{ scale: 0.96 }}
                          data-magnetic="true"
                        >
                          Claim
                        </motion.button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>

        {/* COMPACT ACTIVITY LOG */}
        <motion.div className={`panel hud panel--${theme}`} layout>
          <div className="panel__head">
            <span className="panel__title">Activity</span>
            <Link to="/docs/privacy" className="panel__docs-link mono" data-magnetic="true">
              Privacy docs <ArrowRight size={12} />
            </Link>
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
