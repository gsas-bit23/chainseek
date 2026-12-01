import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { DOC_SECTIONS } from "./docsNav";

export const DocsOverviewPage: React.FC = () => {
  const childSections = DOC_SECTIONS.filter((s) => s.path !== "/docs");

  return (
    <div className="docs-prose">
      <div className="docs-kicker">ChainSeek Documentation</div>
      <h1 className="docs-title">Anonymous cross-chain hide-and-seek.</h1>
      <p className="docs-lead">
        A reactive smart contract on Reactive Lasna throws a live treasure transaction onto one of three destination
        chains. Seekers deposit into a shielded pool, place a sealed Semaphore v4 Groth16 bet on where it lands, and
        winners split the pot to a fresh address.
      </p>

      <div className="docs-callout docs-callout--warn">
        <strong>Testnet only:</strong> ChainSeek is an experimental prototype built during the Reactive Omni Buildathon
        (Track: Set It and Forget It, ID <code>4789</code>). It runs strictly on free testnets—Base Sepolia, Ethereum
        Sepolia, Unichain Sepolia, and Reactive Lasna. Never send mainnet funds.
      </div>

      <h2>The premise</h2>
      <p>
        Most on-chain prediction games leak everything: who deposited, which outcome they picked, and which wallet
        collected the winnings. ChainSeek separates all three using <strong>Seeker Pool</strong> and{" "}
        <strong>Semaphore v4 zero-knowledge proofs</strong>, and handles the cross-chain throw and settlement
        autonomously with <strong>Reactive Network Omni</strong>.
      </p>
      <ul>
        <li>
          <strong>Shielded uniform entry:</strong> every player deposits the same <code>0.0005 ETH</code> stake into{" "}
          <code>SeekerPool</code> on Base Sepolia, then joins rounds via the gasless relayer with a fresh Semaphore v4
          identity commitment.
        </li>
        <li>
          <strong>Sealed bets:</strong> players prove group membership in-browser with a Groth16 proof and submit a
          248-bit commitment hiding their chain pick, salt, and payout address.
        </li>
        <li>
          <strong>Autonomous cross-chain throw:</strong> when the round closes, <code>ChainSeekReactive</code> on
          Reactive Lasna reacts to <code>RoundClosed</code>, derives the winning chain and a one-time stealth address,
          and dispatches authenticated callbacks to land the treasure and settle the round.
        </li>
        <li>
          <strong>Unlinkable exit:</strong> only winners reveal—via the gasless relayer (or any fresh wallet)—and
          collect an equal share of the pot to a fresh recipient address. Losing guesses are never revealed on-chain.
        </li>
      </ul>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary">
          Try the Play Arena <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
        <Link to="/proof" className="btn btn--secondary">
          <ShieldCheck size={16} strokeWidth={1.75} /> Inspect the latest live round
        </Link>
      </div>

      <h2>Contents</h2>
      <div className="docs-toc-grid">
        {childSections.map((section, i) => (
          <Link key={section.path} to={section.path} className="docs-toc-card">
            <span className="docs-toc-card__num mono">0{i + 1}</span>
            <strong className="docs-toc-card__title">{section.title}</strong>
            <p className="docs-toc-card__desc">{section.summary}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};
