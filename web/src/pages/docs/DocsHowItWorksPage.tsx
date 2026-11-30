import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export const DocsHowItWorksPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">Protocol Lifecycle</div>
      <h1 className="docs-title">How It Works</h1>
      <p className="docs-lead">
        Every round runs through four cryptographic beats—no central server holding your pick, no off-chain keeper
        triggering settlement, and no on-chain link between who joined and who got paid.
      </p>

      <div className="docs-steps">
        <section className="docs-step-block">
          <div className="docs-step-block__num mono">01 · JOIN ANONYMOUSLY</div>
          <h2>Uniform deposit + Semaphore commitment</h2>
          <p>
            A player generates a fresh Semaphore v4 identity locally in the browser and calls{" "}
            <code>ChainSeekGame.joinRound(roundId, identityCommitment)</code> on <strong>Base Sepolia</strong> with a
            fixed <code>0.0005 ETH</code> stake.
          </p>
          <p>
            The contract adds the commitment to that round&apos;s Semaphore LeanIMT group. Because every player deposits
            the exact same amount and sends no chain guess at join time, the deposit transaction reveals only that an
            address entered the anonymity set.
          </p>
        </section>

        <section className="docs-step-block">
          <div className="docs-step-block__num mono">02 · SEALED BET + IN-BROWSER GROTH16</div>
          <h2>Prove membership without revealing who you are</h2>
          <p>
            The player picks a target chain (<code>chainIdx</code>), generates a random 32-byte <code>salt</code>, and
            chooses a fresh unlinkable <code>recipient</code> address. The browser computes a 248-bit BN254-safe sealed
            message:
          </p>
          <pre className="docs-code mono">
            <code>message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) &gt;&gt; 8</code>
          </pre>
          <p>
            Using <code>snarkjs</code> WASM in-browser, the player generates a real <strong>Semaphore v4 Groth16</strong>{" "}
            proof with <code>scope = roundId</code> and submits <code>submitSealedBet(roundId, proof)</code> from any
            fresh relayer wallet. The on-chain Semaphore verifier checks group membership and records the nullifier to
            block double-betting while keeping depositor, pick, and recipient unlinkable.
          </p>
        </section>

        <section className="docs-step-block">
          <div className="docs-step-block__num mono">03 · AUTONOMOUS REACTIVE THROW</div>
          <h2>Reactive Lasna picks the landing and fires both callbacks</h2>
          <p>
            Once the pre-committed future block (<code>targetBlock = block.number + K</code>) passes, anyone calls{" "}
            <code>closeRound(roundId)</code> on Base Sepolia. The contract computes{" "}
            <code>seed = blockhash(targetBlock) ^ roundSalt</code> and emits <code>RoundClosed</code>.
          </p>
          <p>
            <code>ChainSeekReactive</code> on <strong>Reactive Lasna</strong> is subscribed to <code>RoundClosed</code>{" "}
            via the Reactive Omni System Contract (<code>0x8888...8888</code>). Its <code>react(LogRecord)</code>{" "}
            handler runs automatically, computes <code>winningIdx = seed % numChains</code> and a deterministic one-time
            stealth address, and calls <code>SYSTEM.requestCallbackV_1_0</code> twice:
          </p>
          <ul>
            <li>
              <strong>Destination callback:</strong> <code>TreasureVault.landTreasure(...)</code> on the winning chain
              (Base Sepolia or Ethereum Sepolia), dropping a <code>0.00001 ETH</code> treasure beacon to the one-time
              stealth address.
            </li>
            <li>
              <strong>Settlement callback:</strong> <code>ChainSeekGame.settleRound(...)</code> back on Base Sepolia,
              recording the winning chain and opening a timestamp-based reveal window.
            </li>
          </ul>
          <p>
            Both destination callbacks enforce double authentication: <code>onlyServiceProvider</code> (verifying{" "}
            <code>msg.sender</code> is the chain&apos;s Callback Proxy) and <code>onlyCallbackSender</code> (verifying
            the injected first argument equals the Lasna RSC address).
          </p>
        </section>

        <section className="docs-step-block">
          <div className="docs-step-block__num mono">04 · REVEAL, CLAIM &amp; VANISH</div>
          <h2>Winners split the pot to a fresh address</h2>
          <p>
            During the reveal window, winners submit <code>revealWinningBet(roundId, chainIdx, salt, recipient)</code>{" "}
            from any unrelated wallet. The contract recomputes the sealed message and checks that it matches a verified
            sealed bet on-chain and that <code>chainIdx == winningChainIdx</code>.
          </p>
          <p>
            After the reveal window closes, anyone calls <code>finalizeRound(roundId)</code> to lock the winner count
            and compute equal shares, and <code>claimPayout(roundId, recipient)</code> sends the ETH straight to the
            fresh recipient. If nobody guessed right or revealed, the entire pot automatically rolls over into the next
            round.
          </p>
        </section>
      </div>

      <h2>Safety details for fast L2 blocks</h2>
      <ul>
        <li>
          <strong>Timestamp reveal window:</strong> Base Sepolia produces blocks every ~200ms, so{" "}
          <code>revealDeadline</code> uses <code>block.timestamp</code> rather than block counts.
        </li>
        <li>
          <strong>Retarget guard:</strong> if nobody calls <code>closeRound</code> within the 256-block EVM{" "}
          <code>blockhash</code> window, <code>retargetRound</code> safely rolls <code>targetBlock</code> forward so a
          round can never get stuck.
        </li>
        <li>
          <strong>Callback gas headroom:</strong> Reactive callbacks are dispatched with <code>500,000</code> gas and
          packed 3-slot vault records.
        </li>
      </ul>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary" data-magnetic="true">
          Run a round in Play Arena <ArrowRight size={15} />
        </Link>
        <Link to="/docs/privacy" className="btn btn--outline" data-magnetic="true">
          Read Privacy &amp; ZK details
        </Link>
      </div>
    </div>
  );
};
