import React from "react";
import { Link } from "react-router-dom";
import { formatEther } from "viem";
import {
  ArrowRight,
  ExternalLink,
  HelpCircle,
  Inbox,
  KeyRound,
  Lock,
  RefreshCw,
  Sparkles,
  Unlock,
  Wallet,
} from "lucide-react";
import { PLAYABLE_CHAINS, RELAYER, TARGET_CHAINS } from "../config/chains";
import type { ChainSeekGameController } from "../types/theme";

interface PlayConsoleProps {
  game: ChainSeekGameController;
}

const Tip: React.FC<{ text: string }> = ({ text }) => (
  <span className="info-tip" title={text} aria-label={text}>
    <HelpCircle size={16} strokeWidth={1.75} />
  </span>
);

export const PlayConsole: React.FC<PlayConsoleProps> = ({ game }) => {
  const { round, latestBet } = game;
  const unspentPoolNotes = game.poolNotes.filter((n) => !n.spentAt);

  return (
    <div className="console-grid">
      {/* LEFT COLUMN: Live Contract (when live) + Join + Seal Bet */}
      <div className="console-col">
        {game.mode === "live" && (
          <div className="panel panel--compact">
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
                  >
                    <Wallet size={16} strokeWidth={1.75} /> Connect
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => void game.refreshLiveRound()}
                >
                  <RefreshCw size={16} strokeWidth={1.75} /> Sync
                </button>
              </div>
            </div>
            <div className="inline-input-row">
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
              >
                Explorer <ExternalLink size={16} strokeWidth={1.75} />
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
          </div>
        )}

        {/* STEP 1: JOIN (SHIELDED SEEKER POOL DEFAULT IN LIVE MODE) */}
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">01</span>
              <Lock size={20} strokeWidth={1.75} className="panel__icon" /> Join
              <Tip text="Deposit once into the shielded Seeker Pool, then join any round anonymously via ZK proof + relayer." />
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={game.handleRegenerateIdentity}
              title="Generate a fresh Semaphore v4 identity locally"
            >
              <KeyRound size={16} strokeWidth={1.75} /> New ID
            </button>
          </div>

          {game.mode === "live" && (
            <div className="send-via" data-testid="seeker-pool">
              <div className="panel__footer-row">
                <span className="muted-note mono">
                  Seeker Pool:{" "}
                  <a
                    href={`https://sepolia.basescan.org/address/${game.poolAddress}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-link-btn"
                  >
                    {game.poolAddress.slice(0, 6)}…{game.poolAddress.slice(-4)}{" "}
                    <ExternalLink size={16} strokeWidth={1.75} />
                  </a>{" "}
                  · {game.poolDepositCount} deposits · {unspentPoolNotes.length} local unspent
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => void game.handleDepositToPool()}
                  disabled={!!game.busy || game.poolProving}
                  data-testid="deposit-pool-btn"
                >
                  Deposit to Pool ({formatEther(round.betAmountWei)} ETH)
                </button>
              </div>

              <div role="radiogroup" aria-label="How to join the round" data-testid="join-via">
                <label className={`send-via__opt ${game.joinVia === "pool" ? "is-active" : ""}`}>
                  <input
                    type="radio"
                    name="join-via"
                    value="pool"
                    checked={game.joinVia === "pool"}
                    onChange={() => game.setJoinVia("pool")}
                  />
                  Join from Pool (anonymous via relayer)
                </label>
                <label className={`send-via__opt ${game.joinVia === "direct" ? "is-active" : ""}`}>
                  <input
                    type="radio"
                    name="join-via"
                    value="direct"
                    checked={game.joinVia === "direct"}
                    onChange={() => game.setJoinVia("direct")}
                  />
                  Direct wallet (fallback)
                </label>
              </div>
              {game.joinVia === "direct" && (
                <p className="send-via__note privacy-warn" data-testid="direct-join-warning">
                  Warning: Direct wallet join calls <code>ChainSeekGame.joinRound</code> from your connected wallet, publicly linking it to this round and your Semaphore identity.
                </p>
              )}

              {unspentPoolNotes.length > 0 && (
                <div className="receipt-list" data-testid="pool-notes-list">
                  {unspentPoolNotes.slice(0, 3).map((note) => (
                    <div className="receipt-item" key={note.id}>
                      <div>
                        <strong className="mono">Note {note.commitment.slice(0, 10)}…</strong>
                        <div className="mono muted-note">0.0005 ETH · unspent</div>
                      </div>
                      <div className="receipt-item__actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={!!game.busy || game.poolProving}
                          onClick={() => void game.handleWithdrawFromPool(note)}
                          title="Withdraw this unused note gaslessly to the Payout address below"
                          data-testid="withdraw-pool-btn"
                        >
                          Withdraw
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <label className="field-label">
            Identity commitment
            <Tip text="Stored locally in your browser; independent of your Seeker Pool note. Click New ID before joining a new round." />
          </label>
          <div className="commitment-box mono">{game.identity.commitment}</div>

          <div className="panel__footer-row">
            <span className="muted-note mono">Stake: {formatEther(round.betAmountWei)} ETH</span>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void game.handleJoinRound()}
              disabled={round.state !== "Open" || !!game.busy || game.poolProving}
            >
              {game.poolProving
                ? "Proving Pool ZK..."
                : game.joinedRound
                  ? "Joined ✓"
                  : round.state !== "Open"
                    ? `Round #${round.roundId} ${round.state}`
                    : game.mode === "live" && game.joinVia === "pool"
                      ? "Join from Pool"
                      : `Join (${formatEther(round.betAmountWei)} ETH)`}
            </button>
          </div>
        </div>

        {/* STEP 2: SEAL BET */}
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">02</span>
              <Sparkles size={20} strokeWidth={1.75} className="panel__icon" /> Bet
              <Tip text="Proves group membership in-browser with Groth16 and submits a 248-bit sealed commitment." />
            </span>
            <label className="zk-toggle" title="Toggle Semaphore v4 Groth16 vs commit-reveal (Sandbox only)">
              <input
                type="checkbox"
                checked={round.zkMode}
                onChange={(e) => game.setZkModeLocal(e.target.checked)}
                disabled={game.mode === "live"}
              />
              <span>ZK Proof</span>
            </label>
          </div>

          <label className="field-label">Target chain</label>
          <div className="chain-select-grid">
            {PLAYABLE_CHAINS.map((c) => {
              const active = game.selectedChain === c.idx;
              const isWinner = round.winningChainIdx === c.idx;
              return (
                <button
                  key={c.chainId}
                  type="button"
                  className={`chain-choice ${active ? "is-selected" : ""} ${isWinner ? "is-winner" : ""}`}
                  onClick={() => game.setSelectedChain(c.idx)}
                >
                  <div className="chain-choice__top">
                    <span className="chain-choice__dot" style={{ background: c.color }} />
                    <strong>{c.shortName}</strong>
                  </div>
                  <span className="chain-choice__name">{c.name}</span>
                  <span className="chain-choice__id mono">#{c.chainId}</span>
                </button>
              );
            })}
          </div>

          <label className="field-label" htmlFor="payout-recipient-input">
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
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={game.regenerateRecipient}
              title="Generate a random fresh address"
            >
              Fresh
            </button>
          </div>
          {game.walletAddr && game.payoutRecipient.toLowerCase() === game.walletAddr.toLowerCase() && (
            <p className="send-via__note privacy-warn" data-testid="payout-wallet-warning">
              Warning: Payout address matches your connected wallet. Click Fresh or paste an unrelated address to avoid linking deposit and payout.
            </p>
          )}

          {game.mode === "live" && (
            <div className="send-via" role="radiogroup" aria-label="How to send bet, reveal and claim" data-testid="send-via">
              <div className="send-via__options">
                <label className={`send-via__opt ${game.sendVia === "relayer" ? "is-active" : ""}`}>
                  <input
                    type="radio"
                    name="send-via"
                    value="relayer"
                    checked={game.sendVia === "relayer"}
                    onChange={() => game.setSendVia("relayer")}
                  />
                  Send privately via relayer
                </label>
                <label className={`send-via__opt ${game.sendVia === "wallet" ? "is-active" : ""}`}>
                  <input
                    type="radio"
                    name="send-via"
                    value="wallet"
                    checked={game.sendVia === "wallet"}
                    onChange={() => game.setSendVia("wallet")}
                  />
                  Own wallet
                </label>
              </div>
              <p className={`send-via__note${game.sendVia === "wallet" ? " privacy-warn" : ""}`} data-testid="relayer-note">
                {game.sendVia === "relayer" ? (
                  <>
                    Free relayer <span className="mono">{RELAYER.address.slice(0, 6)}…{RELAYER.address.slice(-4)}</span> pays gas
                    for pool join, bet, reveal, claim &amp; withdraw — none touch your deposit wallet. Only your Seeker Pool deposit tx is public.
                  </>
                ) : (
                  <>Warning: your connected wallet sends and pays gas directly, linking that wallet to your bet, reveal, or claim. Use a fresh wallet — never the one that deposited to the pool.</>
                )}
              </p>
            </div>
          )}

          <button
            type="button"
            className="btn btn--primary btn--full"
            onClick={() => void game.handleGenerateAndSubmitBet()}
            disabled={game.proving || round.state !== "Open" || !!game.busy}
          >
            {game.proving
              ? "Proving Groth16..."
              : round.zkMode
                ? "Prove & Submit Bet"
                : "Submit Commit Bet"}
          </button>

          {latestBet && (
            <div className="receipt-proof mono">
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
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: Close & Claim + Activity */}
      <div className="console-col">
        {/* STEP 3: CLOSE, REVEAL & CLAIM */}
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">
              <span className="panel__step mono">03</span>
              <Unlock size={20} strokeWidth={1.75} className="panel__icon" /> Close &amp; Claim
              <Tip text="Close the round to trigger Reactive Lasna, then reveal & claim if your pick matched." />
            </span>
            <span className="muted-note mono">{game.savedBets.length} saved</span>
          </div>

          <div className="action-bar">
            {round.state === "Open" ? (
              game.mode === "sandbox" ? (
                <button
                  type="button"
                  className="btn btn--primary btn--full"
                  onClick={() => void game.handleSimulateCloseAndReact()}
                  disabled={!!game.busy}
                >
                  <Sparkles size={16} strokeWidth={1.75} />
                  Close &amp; Trigger Throw
                </button>
              ) : (
                <>
                  <p className="send-via__note">
                    Round #{round.roundId} is open. After target block <span className="mono">{round.targetBlock}</span>, the round operator (or any unrelated wallet) triggers <code>closeRound</code> so Reactive Lasna settles the throw.
                  </p>
                  <details className="advanced-disclosure" data-testid="live-close-advanced">
                    <summary className="advanced-disclosure__summary">Advanced / Operator: closeRound</summary>
                    <div className="advanced-disclosure__body">
                      <p className="send-via__note privacy-warn">
                        Warning: <code>closeRound</code> is NOT relayed — it sends directly from your connected wallet. Do not click this with your Seeker Pool deposit wallet, as it publicly links that wallet to Round #{round.roundId}.
                      </p>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => void game.handleSimulateCloseAndReact()}
                        disabled={!!game.busy}
                      >
                        <Sparkles size={16} strokeWidth={1.75} />
                        Close Round (connected wallet)
                      </button>
                    </div>
                  </details>
                </>
              )
            ) : game.mode === "sandbox" ? (
              <button
                type="button"
                className="btn btn--primary btn--full"
                onClick={game.handleStartNewSandboxRound}
              >
                <RefreshCw size={16} strokeWidth={1.75} /> Next Sandbox Round
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--secondary btn--full"
                onClick={() => game.setMode("sandbox")}
              >
                <Sparkles size={16} strokeWidth={1.75} /> Switch to Sandbox
              </button>
            )}
          </div>

          {game.savedBets.length === 0 ? (
            <div className="empty-state">
              <Inbox size={24} strokeWidth={1.75} className="empty-state__icon" aria-hidden="true" />
              <p className="empty-receipt-note">No local bet receipts yet.</p>
            </div>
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
                        <button
                          type="button"
                          className={`btn btn--sm ${isWin ? "btn--primary" : "btn--ghost"}`}
                          disabled={
                            !!game.busy ||
                            !isCurrentRound ||
                            (round.state !== "Settled" && round.state !== "Finalized")
                          }
                          onClick={() => void game.handleRevealAndClaim(b)}
                        >
                          {isWin ? (game.mode === "live" ? "Reveal" : "Reveal & Claim") : round.state === "Open" ? "Waiting" : "Keep Hidden"}
                        </button>
                      )}
                      {game.mode === "live" && isWin && !claimed && round.state === "Finalized" && (
                        <button
                          type="button"
                          className="btn btn--sm btn--primary"
                          disabled={!!game.busy}
                          onClick={() => void game.handleClaimPayout(b)}
                        >
                          Claim
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ACTIVITY LOG */}
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Activity</span>
            <Link to="/docs/privacy" className="panel__docs-link">
              Privacy docs <ArrowRight size={16} strokeWidth={1.75} />
            </Link>
          </div>
          <div className="activity-feed">
            {game.logs.map((l, i) => (
              <div className="activity-row" key={`${l.time}-${i}`}>
                <span className="activity-row__text">{l.text}</span>
                <span className="activity-row__meta mono">
                  {l.link ? (
                    <a href={l.link} target="_blank" rel="noreferrer">
                      tx <ExternalLink size={16} strokeWidth={1.75} />
                    </a>
                  ) : (
                    l.time
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
