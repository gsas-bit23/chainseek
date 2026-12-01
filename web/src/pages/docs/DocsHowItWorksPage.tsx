import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export const DocsHowItWorksPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker">Protocol Lifecycle</div>
      <h1 className="docs-title">How It Works</h1>
      <p className="docs-lead">
        Every round runs through four cryptographic beats—no central server holding your pick, no off-chain keeper
        dispatching cross-chain settlement, and no on-chain link between your pool deposit and your payout when using
        the default shielded path.
      </p>

      <div className="docs-steps">
        <section className="docs-step-block">
          <div className="docs-step-block__num mono">01 · Deposit to pool &amp; join anonymously</div>
          <h2>Shielded uniform deposit + relayer-submitted join</h2>
          <p>
            First, a player generates a local pool note <code>(nullifier, secret)</code> and calls{" "}
            <code>SeekerPool.deposit(commitment)</code> on <strong>Base Sepolia</strong> with the fixed{" "}
            <code>0.0005 ETH</code> denomination. This deposit is the only transaction from the player&apos;s wallet.
          </p>
          <p>
            Later, to enter an open round, the player uses a fresh Semaphore v4 identity (independent of the pool note),
            proves note membership in-browser with <code>SeekerPoolSpend(20)</code>, and submits{" "}
            <code>SeekerPool.joinRound</code> via the gasless relayer (<code>/api/relay</code>). The pool forwards{" "}
            <code>0.0005 ETH</code> into <code>ChainSeekGame.joinRound(roundId, identityCommitment)</code> and adds
            the commitment to that round&apos;s Semaphore LeanIMT group without linking the deposit wallet. (An opt-in
            direct-wallet fallback to <code>ChainSeekGame.joinRound</code> also exists, though it links that wallet to
            the round.)
          </p>
        </section>

        <section className="docs-step-block">
          <div className="docs-step-block__num mono">02 · Sealed bet + in-browser Groth16</div>
          <h2>Prove membership without revealing who you are</h2>
          <p>
            The player picks a target chain (<code>chainIdx</code>), generates a random 32-byte <code>salt</code>, and
            chooses a fresh <code>recipient</code> address. The browser computes a 248-bit BN254-safe sealed message:
          </p>
          <pre className="docs-code mono">
            <code>message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) &gt;&gt; 8</code>
          </pre>
          <p>
            Using <code>snarkjs</code> WASM in-browser, the player generates a real <strong>Semaphore v4 Groth16</strong>{" "}
            proof with <code>scope = roundId</code> and submits <code>submitSealedBet(roundId, proof)</code> via the
            gasless relayer (or any fresh wallet). The on-chain Semaphore verifier checks group membership and records
            the nullifier to block double-betting while keeping depositor, pick, and recipient unlinkable on-chain.
          </p>
        </section>

        <section className="docs-step-block">
          <div className="docs-step-block__num mono">03 · Autonomous Reactive throw</div>
          <h2>Reactive Lasna picks the landing and fires both callbacks</h2>
          <p>
            Betting locks once <code>block.number &gt;= targetBlock</code> (or if <code>bettingLocked</code> is set by a
            retarget). Once <code>block.number &gt; targetBlock</code> and while <code>blockhash(targetBlock)</code> is
            still within the 256-block EVM window, the round operator (or any unrelated wallet—<code>closeRound</code>{" "}
            is not relayed and should not be called from your deposit wallet) calls <code>closeRound(roundId)</code> on
            Base Sepolia. The contract computes <code>seed = blockhash(targetBlock) ^ roundSalt</code> and emits{" "}
            <code>RoundClosed</code>.
          </p>
          <p>
            <strong>Randomness note:</strong> <code>roundSalt</code> is passed publicly when <code>openRound</code> is
            called (it is not hidden), and a Base Sepolia sequencer could in theory influence{" "}
            <code>blockhash(targetBlock)</code>. This is fine for a testnet demo; a mainnet deployment should use
            verifiable randomness (VRF or a commit-reveal scheme stronger than a public salt plus an L2 blockhash).
          </p>
          <p>
            <code>ChainSeekReactive</code> on <strong>Reactive Lasna</strong> is subscribed to <code>RoundClosed</code>{" "}
            via the Reactive Omni System Contract (<code>0x8888...8888</code>). Its <code>react(LogRecord)</code>{" "}
            handler runs automatically, computes <code>winningIdx = seed % numChains</code> (<code>N = 3</code> on
            testnet) and a deterministic one-time stealth address, and calls <code>SYSTEM.requestCallbackV_1_0</code>{" "}
            twice:
          </p>
          <ul>
            <li>
              <strong>Destination callback:</strong> <code>TreasureVault.landTreasure(...)</code> on the winning chain
              (Base Sepolia, Ethereum Sepolia, or Unichain Sepolia), dropping a <code>0.00001 ETH</code> treasure beacon
              to the one-time stealth address.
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
          <div className="docs-step-block__num mono">04 · Reveal, claim &amp; vanish</div>
          <h2>Winners split the pot to a fresh address</h2>
          <p>
            During the reveal window, winners submit <code>revealWinningBet(roundId, chainIdx, salt, recipient)</code>{" "}
            via the gasless relayer (or any unrelated wallet). The contract recomputes the sealed message and checks
            that it matches a verified sealed bet on-chain and that <code>chainIdx == winningChainIdx</code>.
          </p>
          <p>
            After the reveal window closes, anyone calls <code>finalizeRound(roundId)</code> to lock the winner count
            and compute equal shares, and <code>claimPayout(roundId, recipient)</code> (also relayed by default) sends
            the ETH straight to the fresh recipient. If nobody guessed right or revealed, the entire pot automatically
            rolls over into the next round.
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
          <code>blockhash</code> window, <code>retargetRound</code> locks betting and rolls <code>targetBlock</code>{" "}
          forward so a round can never get stuck.
        </li>
        <li>
          <strong>Callback gas headroom:</strong> Reactive callbacks use per-chain gas limits (<code>500,000</code> on
          Base Sepolia and Unichain Sepolia, <code>850,000</code> on Ethereum Sepolia, and <code>500,000</code> for{" "}
          <code>settleRound</code>), and <code>TreasureVault</code> packs each landing into a single storage slot.
        </li>
      </ul>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary">
          Run a round in Play Arena <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
        <Link to="/docs/privacy" className="btn btn--secondary">
          Read Privacy &amp; ZK details
        </Link>
      </div>
    </div>
  );
};
