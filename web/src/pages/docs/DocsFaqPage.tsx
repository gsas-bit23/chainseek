import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "Is ChainSeek on mainnet or testnet?",
    a: "Testnet only. ChainSeek runs strictly on free testnets: Base Sepolia (84532), Ethereum Sepolia (11155111), Unichain Sepolia (1301), and Reactive Lasna (5318007). Never send real mainnet funds.",
  },
  {
    q: "How do I get testnet ETH to play live?",
    a: "Claim free Base Sepolia ETH from any public Base Sepolia faucet (such as Coinbase CDP or Alchemy faucets). Each Seeker Pool deposit requires a fixed 0.0005 ETH stake plus gas for that deposit; after that, joining a round, submitting a sealed bet, revealing, and claiming are relayed gaslessly by default. If you just want to test the ZK flow without a wallet or gas, switch to Browser ZK Sandbox in the Play Arena.",
  },
  {
    q: "What is the difference between Live Base Sepolia and Browser ZK Sandbox?",
    a: "Live Base Sepolia reads the deployed ChainSeekGame and SeekerPool contracts on chain 84532. Your injected EVM wallet sends the 0.0005 ETH Seeker Pool deposit, while pool joins, sealed bets, reveals, and claims go through the gasless relayer by default (or an opt-in wallet fallback). Browser ZK Sandbox runs the same real Semaphore v4 Groth16 prover in-browser via snarkjs WASM and verifies your proof locally, while simulating the Seeker Pool and Reactive Lasna callback with no wallet or gas required.",
  },
  {
    q: "What is a sealed bet?",
    a: "Instead of submitting your chosen chain in plaintext, your browser hashes (chainIdx, random 32-byte salt, payoutRecipient) and right-shifts it to a 248-bit BN254-safe message. Your Semaphore v4 Groth16 proof commits to that sealed message on-chain. Your salt and pick stay in local browser storage until you choose to reveal a winning bet.",
  },
  {
    q: "What happens if my guess loses?",
    a: "Nothing is revealed on-chain. Only winners submit revealWinningBet during the reveal window, so losing picks and their payout addresses are never published on-chain (the receipt only stays in your browser's localStorage until you clear it).",
  },
  {
    q: "What happens if nobody guesses the winning chain?",
    a: "If nobody wins or nobody reveals before the timestamp reveal deadline, finalizeRound automatically rolls the entire unclaimed pot forward into the next round.",
  },
  {
    q: "How is the winning chain chosen? Is it unbiasable?",
    a: "Once block.number passes targetBlock (and within the 256-block EVM blockhash window), closeRound computes seed = blockhash(targetBlock) ^ roundSalt, and the Lasna RSC selects winningChainIdx = seed % 3. Note the honest limit: roundSalt is passed publicly when the round opens, and a Base Sepolia sequencer could in theory influence blockhash(targetBlock). This is fine for a testnet demo, while a mainnet deployment should use verifiable randomness (such as VRF or a stronger commit-reveal scheme).",
  },
  {
    q: "Why isn't Reactive Lasna one of the live betting targets?",
    a: "Reactive Lasna (5318007) hosts ChainSeekReactive, the autonomous oracle that listens for RoundClosed and dispatches callbacks. It cannot call back to itself and is not a bet target or destination. The live RSC has exactly three destinations, Base Sepolia [0], Ethereum Sepolia [1] and Unichain Sepolia [2], and live rounds use defaultNumChains = 3, so every round lands on a chain someone could bet on.",
  },
  {
    q: "Can I bet twice in the same round?",
    a: "Not with the same Semaphore identity. Each Semaphore v4 proof uses scope = roundId, which produces a deterministic nullifier for your identity in that round. Submitting a second proof with the same identity in the same round reverts on-chain.",
  },
];

export const DocsFaqPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker">Reference</div>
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
        <Link to="/play" className="btn btn--primary">
          Go to Play Arena <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
        <Link to="/docs/contracts" className="btn btn--secondary">
          View Contract Addresses
        </Link>
      </div>
    </div>
  );
};
