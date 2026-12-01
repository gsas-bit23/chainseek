import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { DEPLOYED, RELAYER } from "../../config/chains";

export const DocsPrivacyPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker">Zero-Knowledge Architecture</div>
      <h1 className="docs-title">Privacy, Seeker Pool &amp; Semaphore v4 ZK</h1>
      <p className="docs-lead">
        ChainSeek combines two independent BN254 Groth16 zero-knowledge systems on Base Sepolia: a Tornado /
        Privacy-Pools style <strong>Seeker Pool</strong> (<code>SeekerPool</code>) that unlinks deposits from round
        joins, and canonical <strong>Semaphore v4</strong> proofs that unlink round joins from sealed chain picks and
        payouts.
      </p>

      <h2>Why the Seeker Pool uses an independent note (not your Semaphore ID)</h2>
      <p>
        If a player deposited into a pool using the <em>same</em> Semaphore v4 identity commitment that they later
        inserted into a round&apos;s Semaphore group, anyone could match the deposit commitment to the round&apos;s{" "}
        <code>MemberJoined</code> event and immediately link wallet to round. Instead, <code>SeekerPool</code> uses a
        completely separate note <code>(nullifier, secret)</code> generated locally in the browser:
      </p>
      <ul>
        <li>
          <strong>Deposit (one public tx):</strong> Player calls <code>SeekerPool.deposit(commitment)</code> with the
          fixed <code>0.0005 ETH</code> denomination, where <code>commitment = Poseidon2(nullifier, secret)</code> is
          inserted into a depth-20 incremental Poseidon Merkle tree (capacity <code>2^20 = 1,048,576</code> notes,
          100-root circular history, canonical <code>PoseidonT3</code>).
        </li>
        <li>
          <strong>Anonymous Join (relayer-submitted):</strong> Later, for any open round, the player uses a fresh
          Semaphore v4 identity (click <strong>New ID</strong> in Play before joining a new round) and proves in-browser
          via <code>SeekerPoolSpend(20)</code> (Circom + <code>snarkjs</code> Groth16, 5,314 constraints) that they know
          a committed note in a recent pool root, revealing <code>nullifierHash = Poseidon1(nullifier)</code> and
          binding a domain-separated 248-bit <code>actionHash</code> to{" "}
          <code>(chainId, poolAddress, ACTION_JOIN, roundId, identityCommitment)</code>. The production relayer submits{" "}
          <code>SeekerPool.joinRound</code>, which marks <code>nullifierHash</code> spent and forwards{" "}
          <code>0.0005 ETH</code> directly into <code>ChainSeekGame.joinRound</code>.
        </li>
        <li>
          <strong>Gasless Withdraw (unused notes):</strong> Any unspent note can be withdrawn to any arbitrary address
          via the same circuit with <code>actionHash</code> bound to{" "}
          <code>(chainId, poolAddress, ACTION_WITHDRAW, recipient)</code>, submitted by the relayer so the user needs no
          gas at the destination wallet. Because <code>actionHash</code> is quadratically constrained in R1CS, the
          relayer cannot alter <code>roundId</code>, <code>identityCommitment</code>, or <code>recipient</code>, nor
          replay a join proof as a withdrawal.
        </li>
      </ul>

      <h2>End-to-end unlinkability across every hop</h2>
      <p>
        When using the default shielded pool + relayer flow, once a player deposits a note into <code>SeekerPool</code>{" "}
        (<span className="mono">{DEPLOYED.poolAddress}</span>), their depositing wallet does not appear on any round
        transaction:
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
              <td className="mono">00</td>
              <td>
                <strong>Pool Deposit</strong> (<code>SeekerPool.deposit</code>)
              </td>
              <td>Player wallet, fixed <code>0.0005 ETH</code>, Poseidon note commitment</td>
              <td>Which round will be joined, Semaphore ID, chain pick, payout address</td>
            </tr>
            <tr>
              <td className="mono">01</td>
              <td>
                <strong>Join from Pool</strong> (<code>SeekerPool.joinRound</code>)
              </td>
              <td>Relayer wallet (<span className="mono">{RELAYER.address.slice(0, 6)}…{RELAYER.address.slice(-4)}</span>), Groth16 proof, pool nullifierHash, fresh Semaphore identity commitment</td>
              <td>Which pool deposit (wallet) funded this join</td>
            </tr>
            <tr>
              <td className="mono">02</td>
              <td>
                <strong>Sealed Bet</strong> (<code>submitSealedBet</code>)
              </td>
              <td>Relayer wallet, Semaphore v4 Groth16 proof, round nullifier, 248-bit sealed message</td>
              <td>Which round member placed the bet, chain pick, recipient</td>
            </tr>
            <tr>
              <td className="mono">03</td>
              <td>
                <strong>Reveal</strong> (<code>revealWinningBet</code>)
              </td>
              <td>Relayer wallet (winners only), winning <code>chainIdx</code>, salt, recipient</td>
              <td>Which pool deposit or Semaphore identity owns the winning bet; losing picks are never revealed on-chain</td>
            </tr>
            <tr>
              <td className="mono">04</td>
              <td>
                <strong>Claim</strong> (<code>claimPayout</code>)
              </td>
              <td>Relayer wallet sends it; brand-new payout recipient receives equal ETH share</td>
              <td>No on-chain link back to any pool deposit wallet</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Free gasless relayer</h2>
      <p>
        In Live mode, both <strong>Join from Pool</strong> and <strong>Send privately via relayer</strong> are the
        defaults. Your browser proves locally and POSTs JSON arguments to <code>/api/relay</code>. A dedicated
        server-side wallet (<span className="mono">{RELAYER.address}</span>) pays gas for exactly five whitelisted
        calls on Base Sepolia: <code>poolJoinRound</code> and <code>poolWithdraw</code> on <code>SeekerPool</code>, plus{" "}
        <code>submitSealedBet</code>, <code>revealWinningBet</code>, and <code>claimPayout</code> on{" "}
        <code>ChainSeekGame</code>.
      </p>
      <ul>
        <li>
          Direct <code>joinRound</code>, <code>deposit</code>, <code>openRound</code>, <code>closeRound</code>,{" "}
          <code>finalizeRound</code>, and arbitrary calldata/targets are rejected (HTTP 400). Every accepted call is
          simulated via <code>eth_call</code> and gas-estimated under hard per-function caps before signing; reverts are
          never broadcast.
        </li>
        <li>
          Best-effort in-memory rate limits apply per warm serverless instance (12/min and 60/hr per IP; 40/min
          globally). The handler in <code>web/api/relay.ts</code> does not log client IPs, wallets, or request bodies,
          though it still receives them in transit to enforce rate limits and submit transactions.
        </li>
        <li>
          <code>SeekerPool</code> is fully immutable: no owner, no admin withdraw, no verifier upgradeability. Direct
          wallet join and own-wallet send remain opt-in fallbacks (with explicit warnings), and <code>closeRound</code>{" "}
          is gated behind an Advanced/Operator disclosure because it is not relayed.
        </li>
      </ul>

      <h2>Circuit &amp; trusted setup transparency</h2>
      <ul>
        <li>
          <strong>Circuit:</strong> <code>circuits/seeker_pool.circom</code> (<code>SeekerPoolSpend(20)</code>, 5,314
          R1CS constraints, 3 public inputs: <code>[root, nullifierHash, actionHash]</code>). Compiled with{" "}
          <code>circom 2.1.9</code>; browser and Node proving run via <code>snarkjs 0.7.5</code>.
        </li>
        <li>
          <strong>Phase 1 (Universal Powers of Tau):</strong> Official Hermez / Polygon Perpetual Powers of Tau{" "}
          <code>powersOfTau28_hez_final_14.ptau</code> (Blake2b-512{" "}
          <code>eeefbcf7c3803b52…06f17a831c1</code> verified against <code>iden3/snarkjs</code>).
        </li>
        <li>
          <strong>Phase 2 (Circuit-specific):</strong> Single-contributor testnet setup finalized with a public Base
          Sepolia blockhash beacon (block <code>65832690</code>, hash <code>0xa38abfe5…3110</code>) and verified via{" "}
          <code>snarkjs zkey verify</code>. <strong>Trust assumption:</strong> because testnet Phase 2 used a single
          contributor, a mainnet deployment must run an open multi-party Phase 2 MPC ceremony so no single party can
          know the toxic waste (which would allow forging spend proofs, though never deanonymizing deposits).
        </li>
        <li>
          <strong>Semaphore v4:</strong> Uses the canonical Semaphore v4 contracts and trusted setup deployed on Base
          Sepolia (<code>0x8A1fd199…c693D</code>). Neither <code>SeekerPool</code> nor <code>ChainSeekGame</code> has
          undergone a third-party security audit; this deployment is for testnet demonstration only.
        </li>
      </ul>

      <h2>Honest privacy &amp; operational limits</h2>
      <div className="docs-callout">
        <ol>
          <li>
            <strong>Anonymity set size:</strong> Pool unlinkability is bounded by the number of unspent/compatible
            deposits in <code>SeekerPool</code> at spend time. With only a handful of testnet deposits, the anonymity
            set is small.
          </li>
          <li>
            <strong>Deposit tx is public &amp; timing correlation:</strong> Your <code>SeekerPool.deposit</code>{" "}
            transaction is public on-chain (wallet, timestamp, <code>0.0005 ETH</code>). Depositing and immediately
            joining a round seconds later creates a timing correlation; for stronger privacy, deposit well in advance
            and wait for other deposits before joining.
          </li>
          <li>
            <strong>Relayer, RPC &amp; Semaphore artifact CDN visibility:</strong> The testnet relayer at{" "}
            <code>/api/relay</code> is a trusted liveness and metadata assumption: even though{" "}
            <code>web/api/relay.ts</code> does not log IPs, wallets, or request bodies, the relayer (and hosting
            runtime) sees your HTTP IP address, request timing, and submitted JSON payload (proofs, target contract, and
            reveal/claim recipient) in transit. The public Base Sepolia RPC (<code>sepolia.base.org</code>) also sees
            your IP. Likewise, Semaphore v4 bet proving fetches public circuit artifacts (<code>semaphore-*.wasm</code>/
            <code>.zkey</code>, parameterized only by tree depth) from <code>snark-artifacts.pse.dev</code> (whereas{" "}
            <code>SeekerPool</code> artifacts are self-hosted on this origin). No wallet address, identity, or bet
            content is sent to the CDN, though it can observe your IP and proof-generation timestamp. Anyone can also
            submit proofs from a fresh funded wallet or run their own relayer.
          </li>
          <li>
            <strong>Client-side key storage:</strong> Unspent pool notes (<code>nullifier</code>, <code>secret</code>),
            Semaphore identities, and bet salts live in browser <code>localStorage</code>. Anyone with access to your
            browser profile can read them, and clearing site data permanently destroys access to unspent pool notes and
            unrevealed winning receipts. Spent pool notes are automatically purged from <code>localStorage</code> so
            deposit and spend metadata are not kept together.
          </li>
          <li>
            <strong>Post-payout linking &amp; direct wallet paths:</strong> Moving winnings from your fresh payout
            address back into your main or deposit wallet links them on-chain. Likewise, opting into Direct wallet join,
            Own wallet send, or calling <code>closeRound</code> from your deposit wallet links that wallet to the round.
          </li>
          <li>
            <strong>Randomness limits:</strong> <code>seed = blockhash(targetBlock) ^ roundSalt</code> uses a{" "}
            <code>roundSalt</code> passed publicly in <code>openRound</code> (not hidden), and a Base Sepolia sequencer
            could in theory influence <code>blockhash(targetBlock)</code>. High-stakes mainnet games should use
            verifiable randomness (VRF or a stronger commit-reveal scheme).
          </li>
        </ol>
      </div>

      <div className="docs-cta-row">
        <Link to="/play" className="btn btn--primary">
          Try Seeker Pool &amp; Groth16 on /play <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
        <Link to="/proof" className="btn btn--secondary">
          Inspect the pool-joined round on-chain
        </Link>
      </div>
    </div>
  );
};
