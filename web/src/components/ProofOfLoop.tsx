import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { CheckCircle2, ExternalLink, ShieldCheck, Zap } from "lucide-react";
import { PROOF_OF_LOOP } from "../config/chains";
import type { ThemeId } from "../types/theme";

interface ProofOfLoopProps {
  theme: ThemeId;
  reducedMotion: boolean;
}

const HEADLINES: Record<ThemeId, { kicker: string; title: string; subtitle: string }> = {
  sonar: {
    kicker: "BLACK-BOX SONAR RECORDING // LIVE TESTNET VERIFICATION",
    title: "Proof of Loop — Live Round #2",
    subtitle:
      "Every transaction from anonymous deposit → on-chain Semaphore v4 Groth16 proof → Reactive Lasna Omni reaction (~2s) → stealth treasure landing → unlinkable payout.",
  },
  heist: {
    kicker: "DOSSIER EXHIBIT A // ON-CHAIN HEIST EVIDENCE",
    title: "Proof of Loop — Verified Round #2",
    subtitle:
      "Audit every signed transaction across Base Sepolia, Ethereum Sepolia, and Reactive Lasna: 4 separate winner wallets, zero off-chain keepers, ~2s callback dispatch.",
  },
  static: {
    kicker: "BROADCAST LOG // VERIFIED SIGNAL CAPTURE #002",
    title: "Proof of Loop — Live Round #2",
    subtitle:
      "Captured live on Base Sepolia + Reactive Lasna + Ethereum Sepolia. Inspect every explorer hash from Semaphore Groth16 proof to stealth bounty payout.",
  },
};

export const ProofOfLoop: React.FC<ProofOfLoopProps> = ({ theme, reducedMotion }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "center center"],
  });
  const sectionY = useTransform(scrollYProgress, [0, 1], reducedMotion ? [0, 0] : [20, 0]);

  const copy = HEADLINES[theme];

  return (
    <motion.section
      ref={sectionRef}
      id="proof-of-loop"
      className={`proof-loop panel panel--${theme}`}
      style={{ y: sectionY }}
    >
      <div className="proof-loop__top">
        <div>
          <div className="kicker-tag">{copy.kicker}</div>
          <h2 className="proof-loop__title">{copy.title}</h2>
          <p className="proof-loop__sub">{copy.subtitle}</p>
        </div>
        <div className="proof-loop__badges">
          <span className="status-chip status-chip--ok">
            <CheckCircle2 size={14} /> Round #{PROOF_OF_LOOP.roundId} Finalized
          </span>
          <span className="status-chip status-chip--accent">
            <Zap size={14} /> ~{PROOF_OF_LOOP.fullLoopSeconds}s Reactive Loop
          </span>
          <span className="status-chip">
            <ShieldCheck size={14} /> Winner: {PROOF_OF_LOOP.winningChainName}
          </span>
        </div>
      </div>

      {/* Live Round #2 Result Summary Strip */}
      <div className="proof-loop__summary">
        <div className="summary-tile">
          <span className="summary-tile__label">Winning Destination</span>
          <strong className="summary-tile__val">
            {PROOF_OF_LOOP.winningChainName} ({PROOF_OF_LOOP.winningChainId})
          </strong>
          <span className="summary-tile__hint">+{PROOF_OF_LOOP.stealthBountyETH} ETH beacon landed</span>
        </div>
        <div className="summary-tile">
          <span className="summary-tile__label">One-Time Stealth Address</span>
          <a
            href={PROOF_OF_LOOP.treasureStealthUrl}
            target="_blank"
            rel="noreferrer"
            className="summary-tile__link mono"
            data-magnetic="true"
          >
            {PROOF_OF_LOOP.treasureStealth.slice(0, 14)}...{PROOF_OF_LOOP.treasureStealth.slice(-8)}{" "}
            <ExternalLink size={12} />
          </a>
          <span className="summary-tile__hint">Derived inside Lasna RSC</span>
        </div>
        <div className="summary-tile">
          <span className="summary-tile__label">Winner Payout</span>
          <strong className="summary-tile__val">{PROOF_OF_LOOP.payoutReceivedETH} ETH</strong>
          <span className="summary-tile__hint">4 distinct unlinkable wallets</span>
        </div>
        <div className="summary-tile">
          <span className="summary-tile__label">ZK Privacy Level</span>
          <strong className="summary-tile__val">Semaphore v4 Groth16</strong>
          <span className="summary-tile__hint">Verified live on Base Sepolia</span>
        </div>
      </div>

      {/* 4 Unlinkable Winner Wallets */}
      <div className="unlinkable-strip">
        <div className="unlinkable-strip__title">4 Distinct On-Chain Wallets for the Round #2 Winner</div>
        <div className="unlinkable-grid">
          {PROOF_OF_LOOP.unlinkableWallets.map((w, i) => (
            <div key={w.role} className="unlinkable-card">
              <span className="unlinkable-card__step">HOP 0{i + 1}</span>
              <div className="unlinkable-card__role">{w.role}</div>
              <a
                href={`https://sepolia.basescan.org/address/${w.address}`}
                target="_blank"
                rel="noreferrer"
                className="mono unlinkable-card__addr"
                data-magnetic="true"
              >
                {w.address.slice(0, 10)}...{w.address.slice(-6)} <ExternalLink size={11} />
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
            <div className="contract-pill__net">{c.network}</div>
            <div className="mono contract-pill__addr">
              {c.address.slice(0, 12)}...{c.address.slice(-8)}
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
                  <span className={`net-badge net-badge--${tx.chainId}`}>{tx.network}</span>
                </td>
                <td className="mono">
                  <a href={tx.url} target="_blank" rel="noreferrer" className="tx-link" data-magnetic="true">
                    {tx.hash.slice(0, 12)}...{tx.hash.slice(-8)} <ExternalLink size={11} />
                  </a>
                </td>
                <td className="tx-note">{tx.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.section>
  );
};
