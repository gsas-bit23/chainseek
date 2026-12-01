import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { DOC_SECTIONS } from "./docsNav";

export const DocsOverviewPage: React.FC = () => {
  const childSections = DOC_SECTIONS.filter((s) => s.path !== "/docs");

  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">ChainSeek Documentation</div>
      <h1 className="docs-title">Anonymous cross-chain hide-and-seek.</h1>
      <p className="docs-lead">
        A reactive smart contract on Reactive Lasna throws a live treasure transaction onto a random destination chain.
        Seekers place a sealed Semaphore v4 Groth16 bet on where it lands—winners split the pot and claim to a fresh,
        unlinkable address.
      </p>

      <div className="docs-callout docs-callout--warn">
        <strong>Testnet only:</strong> ChainSeek is an experimental prototype built during the Reactive Omni Buildathon
        (Track: Set It and Forget It, ID <code>4789</code>). It runs strictly on free testnets—Base Sepolia, Ethereum
        Sepolia, and Reactive Lasna. Never send mainnet funds.
      </div>

      <h2>The premise</h2>
      <p>
        Most on-chain prediction games leak everything: who deposited, which outcome they picked, and which wallet
        collected the winnings. ChainSeek separates all three using <strong>Semaphore v4 zero-knowledge proofs</strong>{" "}
        and removes off-chain keepers entirely using <strong>Reactive Network Omni</strong>.
      </p>
      <ul>
        <li>
          <strong>Uniform entry:</strong> every player joins a round on Base Sepolia with the same{" "}
          <code>0.0005 ETH</code> stake and a Semaphore v4 identity commitment.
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
          <strong>Unlinkable exit:</strong> only winners reveal—from any fresh wallet—and collect an equal share of the
          pot to a fresh recipient address. Losing guesses stay hidden forever.
        </li>
      </ul>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary" data-magnetic="true">
          Try the Play Arena <ArrowRight size={15} />
        </Link>
        <Link to="/proof" className="btn btn--outline" data-magnetic="true">
          <ShieldCheck size={15} /> Inspect the latest live round
        </Link>
      </div>

      <h2>Contents</h2>
      <div className="docs-toc-grid">
        {childSections.map((section, i) => (
          <Link key={section.path} to={section.path} className="docs-toc-card hud" data-magnetic="true">
            <span className="docs-toc-card__num mono">0{i + 1}</span>
            <strong className="docs-toc-card__title">{section.title}</strong>
            <p className="docs-toc-card__desc">{section.summary}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};
