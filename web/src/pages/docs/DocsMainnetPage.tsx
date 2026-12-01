import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";

/**
 * Mainnet Roadmap — a PLAN, not a live product. ChainSeek runs on testnets only.
 * Mainnet chain list copied from https://dev.reactive.network/origins-and-destinations (read 2026-12-01).
 * No dates, fees, TVL, partners, auditors or listings are stated on purpose.
 */

const REACTIVE_DOCS_URL = "https://dev.reactive.network/origins-and-destinations";

const MAINNET_DESTINATIONS = [
  { name: "Ethereum", chainId: 1, proxy: "0xFCE1F192F489c988392aBC16E91e359d540d94Fe" },
  { name: "Base", chainId: 8453, proxy: "0xCc780DdE33f56f55dE778D42c930959374a4a068" },
  { name: "Unichain", chainId: 130, proxy: "0x754120EC7a6eF81E4c5c835AA603C63Da64693E6" },
  { name: "Arbitrum", chainId: 42161, proxy: "0xaee8d2deBaB5bE353bfec167C58a549923892e11" },
  { name: "Avalanche", chainId: 43114, proxy: "0x8bdfC7e564B90b31c49Cf1079d4c44400F4e14B4" },
  { name: "BSC", chainId: 56, proxy: "0xfc41eE9d3A836b41399BEcce83b06B3e5650f3BB" },
  { name: "HyperEVM", chainId: 999, proxy: "0x754120EC7a6eF81E4c5c835AA603C63Da64693E6" },
  { name: "Robinhood", chainId: 4663, proxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585" },
];

const PHASES = [
  {
    step: "Now",
    title: "Testnet",
    body: "Live on Base Sepolia, Ethereum Sepolia, Unichain Sepolia, and Reactive Lasna with test ETH only. Real Seeker Pool and Semaphore v4 Groth16 proofs, real Reactive callbacks, free gasless relayer.",
  },
  {
    step: "Next",
    title: "Audit + bug bounty",
    body: "Independent review of ChainSeekGame, SeekerPool, the SeekerPoolSpend circuit (plus a multi-party Phase 2 MPC setup), ChainSeekReactive, TreasureVault, and the relayer. A public bug bounty before any real value is at stake.",
  },
  {
    step: "Then",
    title: "Guarded mainnet beta",
    body: "Small set of destinations, low bet tiers, hard caps on pot size and players per round, an owner pause, and a short list of monitored chains.",
  },
  {
    step: "Later",
    title: "Full launch",
    body: "Caps raised step by step as rounds run cleanly, more destinations added, and the relayer and randomness hardened as described below.",
  },
];

export const DocsMainnetPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker">Plan · Not Live</div>
      <h1 className="docs-title">Mainnet Roadmap</h1>
      <p className="docs-lead">
        How ChainSeek could move from testnet to mainnet. This is a plan, not a product: today ChainSeek runs on
        testnets only, with no real funds.
      </p>

      <div className="docs-callout docs-callout--warn" data-testid="mainnet-testnet-only">
        <strong>Testnet only today.</strong> ChainSeek is not deployed on any mainnet. Nothing on this page is live,
        and there are no dates, fees, tokens, or partners to announce.
      </div>

      <h2>1 · Vision and phases</h2>
      <p>
        The goal stays the same as on testnet: an anonymous cross-chain treasure hunt where a Reactive contract picks
        the landing chain and nobody runs a keeper bot. Mainnet only makes sense once it is safe.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Phase</th>
              <th>Stage</th>
              <th>What it means</th>
            </tr>
          </thead>
          <tbody>
            {PHASES.map((p) => (
              <tr key={p.title}>
                <td className="mono">{p.step}</td>
                <td>
                  <strong>{p.title}</strong>
                </td>
                <td>{p.body}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>2 · Possible mainnet destinations</h2>
      <p>
        These are the mainnet chains Reactive lists as supported origins and destinations on its{" "}
        <a href={REACTIVE_DOCS_URL} target="_blank" rel="noreferrer" className="docs-ext-link">
          origins &amp; destinations page <ExternalLink size={16} strokeWidth={1.75} />
        </a>
        . It is a map of where a future ChainSeek could land, not a list of where it runs today.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table" data-testid="mainnet-destinations">
          <thead>
            <tr>
              <th>Chain</th>
              <th>Chain ID</th>
              <th>Callback proxy (per Reactive docs)</th>
              <th>ChainSeek status</th>
            </tr>
          </thead>
          <tbody>
            {MAINNET_DESTINATIONS.map((c) => (
              <tr key={c.chainId}>
                <td>
                  <strong>{c.name}</strong>
                </td>
                <td className="mono">{c.chainId}</td>
                <td className="mono">{c.proxy}</td>
                <td>Not deployed</td>
              </tr>
            ))}
            <tr>
              <td>
                <strong>Reactive</strong>
              </td>
              <td className="mono">1597</td>
              <td className="mono">0x8888888888888888888888888888888888888888</td>
              <td>Would host the RSC (not a bet target)</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="muted-note">
        Addresses are copied from Reactive&apos;s docs and must be re-checked against that page before any deploy.
        Reactive does not allow mixing mainnet and testnet origins and destinations.
      </p>

      <h2>3 · How it would work on mainnet</h2>
      <ul>
        <li>
          <strong>Origin game chain:</strong> one chain hosts <code>ChainSeekGame</code>, <code>SeekerPool</code>,
          the Semaphore group, deposits, sealed bets, and payouts, as Base Sepolia does today.
        </li>
        <li>
          <strong>RSC on Reactive mainnet:</strong> <code>ChainSeekReactive</code> runs on Reactive (1597), listens for{" "}
          <code>RoundClosed</code>, and pays for its callbacks in REACT.
        </li>
        <li>
          <strong>Vault callbacks on N chains:</strong> each destination gets a <code>TreasureVault</code> deployed
          with that chain&apos;s callback proxy, funded with a callback reserve.
        </li>
        <li>
          <strong>Up to 255 destinations:</strong> the winning index is a <code>uint8</code> and{" "}
          <code>addDestination</code> refuses to go past 255 entries.
        </li>
        <li>
          <strong>Winner from the seed:</strong> the RSC computes <code>winningIdx = seed % numChains</code> and sends
          the beacon to that chain&apos;s vault plus a settle callback to the origin game.
        </li>
        <li>
          <strong>Adding or replacing chains:</strong> <code>addDestination(chainId, vault, name)</code> and{" "}
          <code>updateDestination(idx, …)</code> exist on the testnet RSC, so a redeployed vault can be swapped in
          place without leaving a dead index.
        </li>
      </ul>
      <div className="docs-callout">
        <strong>Testnet lessons carried over:</strong> the v1 testnet RSC had an append-only destination list (which
        left a non-playable Lasna slot in range) and a fixed 500k callback gas that Ethereum Sepolia&apos;s state
        pricing outgrew. The v2 RSC starts with only playable chains, can replace a slot in place, and sets callback
        gas per destination. Mainnet should keep all three.
      </div>

      <h2>4 · Randomness hardening</h2>
      <p>
        Testnet uses <code>blockhash(targetBlock) ^ roundSalt</code>, where <code>roundSalt</code> is set publicly when{" "}
        <code>openRound</code> is called and a Base Sepolia sequencer could in theory influence the blockhash. For real
        value, swap it for one of:
      </p>
      <ul>
        <li>
          <strong>A VRF</strong> (verifiable random function) whose proof is checked before the round closes.
        </li>
        <li>
          <strong>A commit-reveal seed</strong>, where the operator commits to a secret before betting opens and
          reveals it at close, combined with a value nobody controls alone.
        </li>
      </ul>

      <h2>5 · The relayer at scale</h2>
      <p>
        The testnet relayer is one serverless function with one hot wallet. It is a starting point, not the mainnet
        design. Options:
      </p>
      <ul>
        <li>
          <strong>Multiple independent relayers</strong>, so no single operator can censor or watch every bet.
        </li>
        <li>
          <strong>ERC-4337 paymasters</strong> that sponsor only pool join/withdraw, bet, reveal, and claim calls.
        </li>
        <li>Per-round and per-IP limits, spend caps, monitoring, and key rotation for any hot wallet.</li>
      </ul>

      <h2>6 · Privacy on mainnet</h2>
      <ul>
        <li>
          <strong>Bigger anonymity sets:</strong> privacy grows with the number of players per round, so mainnet rounds
          would need enough joiners before closing.
        </li>
        <li>
          <strong>Fixed denominations:</strong> every player in a tier deposits the same amount, so the deposit size
          reveals nothing.
        </li>
        <li>
          <strong>Timing delays:</strong> encourage or enforce a gap between joining and betting.
        </li>
      </ul>
      <p>
        Same limits as on <Link to="/docs/privacy">Privacy &amp; ZK</Link>: the <code>SeekerPool.deposit</code> stays
        public, a multi-party Phase 2 MPC ceremony is required for the pool circuit before real funds, and small pools or
        rounds can still leak through timing.
      </p>

      <h2>7 · Economics</h2>
      <ul>
        <li>
          <strong>Bet tiers:</strong> a few fixed bet sizes, each its own round, instead of one global amount (testnet
          uses a single <code>0.0005 ETH</code> stake).
        </li>
        <li>
          <strong>A small protocol fee</strong> on each pot to pay for callbacks, relaying, and maintenance. No fee
          level has been set.
        </li>
        <li>
          <strong>Callback gas reserves:</strong> REACT on Reactive for the RSC, plus native gas reserves at each
          destination&apos;s callback proxy, topped up from fees.
        </li>
      </ul>

      <h2>8 · Compliance and risk</h2>
      <ul>
        <li>
          <strong>Gambling rules:</strong> a game where players stake funds on an outcome can count as gambling in many
          places. Mainnet needs legal advice first.
        </li>
        <li>
          <strong>Geo-restrictions:</strong> the app may need to block some regions or need licensing in others.
        </li>
        <li>
          <strong>Smart-contract and bridge risk:</strong> cross-chain callbacks, relayers, and new code can fail. Caps
          and an audit come first.
        </li>
        <li>
          <strong>Testnet only:</strong> ChainSeek today uses test tokens with no real value. Do not send real funds to
          any address on this site.
        </li>
      </ul>

      <div className="docs-cta-row">
        <Link to="/docs/chains" className="btn btn--secondary">
          Current testnet chains <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
        <Link to="/play" className="btn btn--primary">
          Play on testnet <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
      </div>
    </div>
  );
};
