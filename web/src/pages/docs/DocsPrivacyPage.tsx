import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export const DocsPrivacyPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">Zero-Knowledge Architecture</div>
      <h1 className="docs-title">Privacy &amp; Semaphore v4 ZK</h1>
      <p className="docs-lead">
        ChainSeek achieves full Phase 1 zero-knowledge betting using canonical Semaphore v4 Groth16 proofs verified
        on-chain on Base Sepolia, plus a built-in commit-reveal fallback toggle.
      </p>

      <h2>Semaphore v4 Groth16 in the browser</h2>
      <p>
        When you seal a bet in either <strong>Live Base Sepolia</strong> or <strong>Browser ZK Sandbox</strong> mode,
        your browser runs the real <code>@semaphore-protocol/proof</code> v4 prover over BN254 via{" "}
        <code>snarkjs</code> WASM. Your identity secret never leaves your device—only the zero-knowledge proof,
        nullifier, Merkle root, and 248-bit sealed message are broadcast.
      </p>

      <h2>How the 4-wallet unlinkability works</h2>
      <p>
        A player can complete an entire winning round across four completely unrelated on-chain addresses:
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Hop</th>
              <th>Action</th>
              <th>What is public on-chain</th>
              <th>What stays hidden</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="mono">01</td>
              <td>
                <strong>Join</strong> (<code>joinRound</code>)
              </td>
              <td>Depositor wallet, uniform <code>0.0005 ETH</code> stake, identity commitment</td>
              <td>Future chain pick, payout address</td>
            </tr>
            <tr>
              <td className="mono">02</td>
              <td>
                <strong>Bet</strong> (<code>submitSealedBet</code>)
              </td>
              <td>Any relayer wallet, Groth16 proof, nullifier, 248-bit sealed hash</td>
              <td>Which depositor placed the bet, chain pick, recipient</td>
            </tr>
            <tr>
              <td className="mono">03</td>
              <td>
                <strong>Reveal</strong> (<code>revealWinningBet</code>)
              </td>
              <td>Any revealer wallet, winning <code>chainIdx</code>, salt, recipient</td>
              <td>Which depositor or identity owns the bet</td>
            </tr>
            <tr>
              <td className="mono">04</td>
              <td>
                <strong>Claim</strong> (<code>claimPayout</code>)
              </td>
              <td>Fresh payout recipient receives equal ETH share</td>
              <td>No link back to the depositor wallet</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Key cryptographic primitives</h2>
      <ul>
        <li>
          <strong>Identity commitment:</strong> derived locally from a random Semaphore v4 secret trapdoor and added to
          the round&apos;s LeanIMT group when you call <code>joinRound</code>.
        </li>
        <li>
          <strong>Nullifier (no double-betting):</strong> each proof binds <code>scope = roundId</code>. Semaphore
          deterministically derives a unique nullifier per identity per round—reusing an identity in the same round
          reverts on-chain without revealing which member tried.
        </li>
        <li>
          <strong>248-bit sealed message:</strong>{" "}
          <code>uint256(keccak256(abi.encode(chainIdx, salt, recipient))) &gt;&gt; 8</code> fits safely inside the
          BN254 scalar field and binds the chain pick, 32-byte salt, and fresh payout recipient together.
        </li>
        <li>
          <strong>Losing picks stay private forever:</strong> only winners ever call <code>revealWinningBet</code>. If
          your pick did not match the winning chain, you simply never reveal your salt—your guess and recipient never
          appear on-chain.
        </li>
      </ul>

      <h2>Commit-reveal fallback (<code>zkMode = false</code>)</h2>
      <p>
        <code>ChainSeekGame</code> also supports a config-level Phase 2 fallback via{" "}
        <code>openRoundWithMode(..., zkMode = false)</code>. In commit-reveal rounds, players call{" "}
        <code>submitCommitBet(roundId, sealedMessage)</code> directly with their stake, reusing the exact same sealed
        message format, Reactive Lasna settlement, stealth treasure landing, reveal, split, and rollover pipeline.
      </p>

      <h2>Honest privacy &amp; randomness limits</h2>
      <div className="docs-callout">
        <ol>
          <li>
            <strong>Anonymity set size:</strong> Semaphore privacy is bounded by the number of distinct depositors in a
            round. In a 2–3 player demo round, timing correlation between <code>joinRound</code> and{" "}
            <code>submitSealedBet</code> can narrow suspects unless players join early and relay later.
          </li>
          <li>
            <strong>Gas payer metadata:</strong> any third-party relayer can submit <code>submitSealedBet</code>,{" "}
            <code>revealWinningBet</code>, and <code>claimPayout</code>. Self-submitting from your original deposit EOA
            voluntarily links those hops.
          </li>
          <li>
            <strong>Randomness bias:</strong> <code>blockhash(targetBlock) ^ roundSalt</code> is transparent and
            oracle-free, but a sequencer controlling <code>targetBlock</code> could theoretically withhold a block for
            1-bit grinding on high-value pots. Suitable for testnet games; high-stakes production deployments should
            pair with VRF or drand.
          </li>
        </ol>
      </div>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary" data-magnetic="true">
          Generate a Groth16 proof in Sandbox <ArrowRight size={15} />
        </Link>
        <Link to="/proof" className="btn btn--outline" data-magnetic="true">
          See 4-wallet proof on-chain
        </Link>
      </div>
    </div>
  );
};
