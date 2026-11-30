import React from "react";
import { motion } from "motion/react";
import { CheckCircle2, ExternalLink, ShieldCheck, Zap } from "lucide-react";
import { PROOF_OF_LOOP } from "../config/chains";
import type { ThemeId } from "../types/theme";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

interface ProofOfLoopProps {
  theme: ThemeId;
  reducedMotion: boolean;
}

const HEADLINES: Record<ThemeId, { eyebrow: string; titleMain: string; titleAccent: string; subtitle: string }> = {
  sonar: {
    eyebrow: "Black-Box Telemetry · Live Round #2",
    titleMain: "Verified in two seconds.",
    titleAccent: "Every hash, public.",
    subtitle:
      "Every transaction from anonymous deposit → on-chain Semaphore v4 Groth16 proof → Reactive Lasna Omni reaction (~2s) → stealth treasure landing → unlinkable payout.",
  },
  heist: {
    eyebrow: "Dossier Exhibit A · Live Round #2",
    titleMain: "Audited on-chain.",
    titleAccent: "Four clean wallets.",
    subtitle:
      "Inspect every signed transaction across Base Sepolia, Ethereum Sepolia, and Reactive Lasna: zero off-chain keepers, ~2s callback dispatch, and an untraceable exit.",
  },
  static: {
    eyebrow: "Captured Broadcast · Live Round #2",
    titleMain: "Signal verified.",
    titleAccent: "Zero keepers.",
    subtitle:
      "Captured live on Base Sepolia + Reactive Lasna + Ethereum Sepolia. Follow every explorer hash from Groth16 proof verification to stealth bounty payout.",
  },
};

export const ProofOfLoop: React.FC<ProofOfLoopProps> = ({ theme, reducedMotion }) => {
  const copy = HEADLINES[theme];

  return (
    <section id="proof-of-loop" className="landing-section">
      <div className="landing-container">
        <Reveal className="proof-header">
          <SectionHeading
            index="04"
            eyebrow={copy.eyebrow}
            title={
              <>
                {copy.titleMain}{" "}
                <span className="serif-accent">{copy.titleAccent}</span>
              </>
            }
            description={copy.subtitle}
          />
          <div className="proof-loop__badges">
            <span className="status-chip status-chip--ok mono">
              <CheckCircle2 size={13} /> Round #{PROOF_OF_LOOP.roundId} Finalized
            </span>
            <span className="status-chip status-chip--accent mono">
              <Zap size={13} /> ~{PROOF_OF_LOOP.fullLoopSeconds}s Reactive Loop
            </span>
            <span className="status-chip mono">
              <ShieldCheck size={13} /> Winner: {PROOF_OF_LOOP.winningChainName}
            </span>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className={`proof-shell hud panel--${theme}`}>
            {/* Live Round #2 Result Summary Strip */}
            <div className="proof-loop__summary">
              <div className="summary-tile">
                <span className="summary-tile__label mono">Winning Destination</span>
                <strong className="summary-tile__val">
                  {PROOF_OF_LOOP.winningChainName} ({PROOF_OF_LOOP.winningChainId})
                </strong>
                <span className="summary-tile__hint">+{PROOF_OF_LOOP.stealthBountyETH} ETH beacon landed</span>
              </div>
              <div className="summary-tile">
                <span className="summary-tile__label mono">One-Time Stealth Address</span>
                <a
                  href={PROOF_OF_LOOP.treasureStealthUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="summary-tile__link mono"
                  data-magnetic="true"
                >
                  {PROOF_OF_LOOP.treasureStealth.slice(0, 14)}…{PROOF_OF_LOOP.treasureStealth.slice(-8)}{" "}
                  <ExternalLink size={12} />
                </a>
                <span className="summary-tile__hint">Derived inside Lasna RSC</span>
              </div>
              <div className="summary-tile">
                <span className="summary-tile__label mono">Winner Payout</span>
                <strong className="summary-tile__val">{PROOF_OF_LOOP.payoutReceivedETH} ETH</strong>
                <span className="summary-tile__hint">4 distinct unlinkable wallets</span>
              </div>
              <div className="summary-tile">
                <span className="summary-tile__label mono">ZK Privacy Level</span>
                <strong className="summary-tile__val">Semaphore v4 Groth16</strong>
                <span className="summary-tile__hint">Verified live on Base Sepolia</span>
              </div>
            </div>

            {/* 4 Unlinkable Winner Wallets */}
            <div className="unlinkable-strip">
              <div className="unlinkable-strip__title mono">
                4 Distinct On-Chain Wallets · Round #2 Winner Unlinkability
              </div>
              <div className="unlinkable-grid">
                {PROOF_OF_LOOP.unlinkableWallets.map((w, i) => (
                  <div key={w.role} className="unlinkable-card">
                    <span className="unlinkable-card__step mono">HOP 0{i + 1}</span>
                    <div className="unlinkable-card__role">{w.role}</div>
                    <a
                      href={`https://sepolia.basescan.org/address/${w.address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mono unlinkable-card__addr"
                      data-magnetic="true"
                    >
                      {w.address.slice(0, 10)}…{w.address.slice(-6)} <ExternalLink size={11} />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            {/* Deployed Contracts */}
            <div className="contracts-grid">
              {PROOF_OF_LOOP.contracts.map((c) => (
                <motion.a
                  key={c.label}
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="contract-pill"
                  data-magnetic="true"
                  whileHover={reducedMotion ? undefined : { y: -2 }}
                >
                  <div className="contract-pill__top">
                    <strong>{c.label}</strong>
                    <ExternalLink size={12} />
                  </div>
                  <div className="contract-pill__net mono">{c.network}</div>
                  <div className="mono contract-pill__addr">
                    {c.address.slice(0, 12)}…{c.address.slice(-8)}
                  </div>
                </motion.a>
              ))}
            </div>

            {/* Full Tx Hash Table */}
            <div className="tx-table-wrap">
              <table className="tx-table">
                <thead>
                  <tr>
                    <th>Step</th>
                    <th>Action</th>
                    <th>Network</th>
                    <th>Transaction Hash</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {PROOF_OF_LOOP.txs.map((tx) => (
                    <tr key={tx.hash} className={tx.highlight ? "is-highlight" : ""}>
                      <td className="mono">{tx.step}</td>
                      <td>
                        <strong>{tx.action}</strong>
                      </td>
                      <td>
                        <span className={`net-badge net-badge--${tx.chainId} mono`}>{tx.network}</span>
                      </td>
                      <td className="mono">
                        <a href={tx.url} target="_blank" rel="noreferrer" className="tx-link" data-magnetic="true">
                          {tx.hash.slice(0, 12)}…{tx.hash.slice(-8)} <ExternalLink size={11} />
                        </a>
                      </td>
                      <td className="tx-note">{tx.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
