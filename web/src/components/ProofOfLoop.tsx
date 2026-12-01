import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";
import { PROOF_OF_LOOP, RELAYER } from "../config/chains";

export const ProofOfLoop: React.FC = () => {
  return (
    <section className="page-minimal-section">
      <div className="landing-container">
        <div className="page-top-bar">
          <div>
            <h1 className="page-top-bar__title">Proof</h1>
            <p className="page-top-bar__sub">
              Live Round #{PROOF_OF_LOOP.roundId}: every hop on-chain.
            </p>
          </div>
          <Link to="/docs/contracts" className="btn btn--ghost btn--sm">
            Details in docs <ArrowRight size={16} strokeWidth={1.75} />
          </Link>
        </div>

        <div className="proof-shell">
          {/* Summary stats */}
          <div className="proof-loop__summary">
            <div className="summary-tile">
              <span className="summary-tile__label">Winner</span>
              <strong className="summary-tile__val">{PROOF_OF_LOOP.winningChainName}</strong>
            </div>
            <div className="summary-tile">
              <span className="summary-tile__label">Loop latency</span>
              <strong className="summary-tile__val mono">~{PROOF_OF_LOOP.fullLoopSeconds}s</strong>
            </div>
            <div className="summary-tile">
              <span className="summary-tile__label">Stealth address</span>
              <a
                href={PROOF_OF_LOOP.treasureStealthUrl}
                target="_blank"
                rel="noreferrer"
                className="summary-tile__link mono"
              >
                {PROOF_OF_LOOP.treasureStealth.slice(0, 10)}…{PROOF_OF_LOOP.treasureStealth.slice(-6)}{" "}
                <ExternalLink size={16} strokeWidth={1.75} />
              </a>
            </div>
            <div className="summary-tile">
              <span className="summary-tile__label">Payout</span>
              <strong className="summary-tile__val mono">{PROOF_OF_LOOP.payoutReceivedETH} ETH</strong>
            </div>
          </div>

          {PROOF_OF_LOOP.fromCaption && (
            <p className="proof-caption mono" data-testid="from-caption">
              {PROOF_OF_LOOP.fromCaption}
            </p>
          )}

          {/* Transaction table */}
          <div className="tx-table-wrap">
            <table className="tx-table">
              <thead>
                <tr>
                  <th>Step</th>
                  <th>Action</th>
                  <th>Network</th>
                  <th>Transaction</th>
                  <th>From</th>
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
                      <a href={tx.url} target="_blank" rel="noreferrer" className="tx-link">
                        {tx.hash.slice(0, 12)}…{tx.hash.slice(-8)} <ExternalLink size={16} strokeWidth={1.75} />
                      </a>
                    </td>
                    <td className="mono" data-testid="tx-from">
                      {tx.from ? (
                        <span title={tx.from}>
                          {tx.from.slice(0, 6)}…{tx.from.slice(-4)}
                          {tx.from.toLowerCase() === RELAYER.address.toLowerCase() && (
                            <>
                              {" "}
                              <span className="from-tag">relayer</span>
                            </>
                          )}
                        </span>
                      ) : (
                        "Reactive"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
