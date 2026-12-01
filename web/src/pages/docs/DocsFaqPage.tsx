import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "Is ChainSeek on mainnet or testnet?",
    a: "Testnet only. ChainSeek runs strictly on free testnets: Base Sepolia (84532), Ethereum Sepolia (11155111), and Reactive Lasna (5318007). Never send real mainnet funds.",
  },
  {
    q: "How do I get testnet ETH to play live?",
    a: "Claim free Base Sepolia ETH from any public Base Sepolia faucet (such as Coinbase CDP or Alchemy faucets). Each live round join requires a uniform 0.0005 ETH stake plus a small amount of gas. If you just want to test the ZK flow without a wallet or gas, switch to Browser ZK Sandbox in the Play Arena.",
  },
  {
    q: "What is the difference between Live Base Sepolia and Browser ZK Sandbox?",
    a: "Live Base Sepolia reads and writes directly against the deployed ChainSeekGame contract on chain 84532 using your injected EVM wallet. Browser ZK Sandbox runs the exact same real Semaphore v4 Groth16 prover in-browser via snarkjs WASM and verifies your proof locally, while simulating the Reactive Lasna callback with zero gas or wallet required.",
  },
  {
    q: "What is a sealed bet?",
    a: "Instead of submitting your chosen chain in plaintext, your browser hashes (chainIdx, random 32-byte salt, payoutRecipient) and right-shifts it to a 248-bit BN254-safe message. Your Semaphore v4 Groth16 proof commits to that sealed message on-chain. Your salt and pick stay in local browser storage until you choose to reveal a winning bet.",
  },
  {
    q: "What happens if my guess loses?",
    a: "Nothing is revealed. Only winners submit revealWinningBet during the reveal window, so losing picks and their payout addresses remain private forever.",
  },
  {
    q: "What happens if nobody guesses the winning chain?",
    a: "If nobody wins or nobody reveals before the timestamp reveal deadline, finalizeRound automatically rolls the entire unclaimed pot forward into the next round.",
  },
  {
    q: "Why isn't Reactive Lasna one of the live betting targets?",
    a: "Reactive Lasna (5318007) hosts ChainSeekReactive, the autonomous oracle that listens for RoundClosed and dispatches callbacks. It is not a bet target. The live RSC keeps a legacy Lasna slot at index 2 (its destination list is append-only), so live rounds use defaultNumChains = 4: Base Sepolia [0], Ethereum Sepolia [1], Unichain Sepolia [3], and the non-bettable slot [2]. A round that lands on [2] has no winner and its pot rolls over.",
  },
  {
    q: "Can I bet twice in the same round?",
    a: "No. Each Semaphore v4 proof uses scope = roundId, which produces a deterministic nullifier for your identity in that round. Submitting a second proof with the same identity in the same round reverts on-chain.",
  },
];

export const DocsFaqPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">Reference</div>
      <h1 className="docs-title">Frequently Asked Questions</h1>
      <p className="docs-lead">
        Short, practical answers for playing ChainSeek on Base Sepolia or testing in Browser ZK Sandbox.
      </p>

      <div className="docs-faq-list">
        {FAQ_ITEMS.map((item) => (
          <section key={item.q} className="docs-faq-item">
            <h2 className="docs-faq-item__q">{item.q}</h2>
            <p className="docs-faq-item__a">{item.a}</p>
          </section>
        ))}
      </div>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary" data-magnetic="true">
          Go to Play Arena <ArrowRight size={15} />
        </Link>
        <Link to="/docs/contracts" className="btn btn--outline" data-magnetic="true">
          View Contract Addresses
        </Link>
      </div>
    </div>
  );
};
