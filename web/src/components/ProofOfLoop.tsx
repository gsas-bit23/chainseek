import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";
import { PROOF_OF_LOOP, RELAYER } from "../config/chains";
import type { ThemeId } from "../types/theme";

interface ProofOfLoopProps {
  theme: ThemeId;
}

export const ProofOfLoop: React.FC<ProofOfLoopProps> = ({ theme }) => {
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
          <Link to="/docs/contracts" className="btn btn--outline btn--sm" data-magnetic="true">
            Details in docs <ArrowRight size={14} />
          </Link>
        </div>

        <div className={`proof-shell proof-shell--compact hud panel--${theme}`}>
          {/* Compact key results */}
          <div className="proof-loop__summary">
            <div className="summary-tile">
              <span className="summary-tile__label mono">Winner</span>
              <strong className="summary-tile__val">{PROOF_OF_LOOP.winningChainName}</strong>
            </div>
            <div className="summary-tile">
              <span className="summary-tile__label mono">Loop Latency</span>
              <strong className="summary-tile__val">~{PROOF_OF_LOOP.fullLoopSeconds}s</strong>
            </div>
            <div className="summary-tile">
              <span className="summary-tile__label mono">Stealth Address</span>
              <a
                href={PROOF_OF_LOOP.treasureStealthUrl}
                target="_blank"
                rel="noreferrer"
                className="summary-tile__link mono"
                data-magnetic="true"
              >
                {PROOF_OF_LOOP.treasureStealth.slice(0, 10)}…{PROOF_OF_LOOP.treasureStealth.slice(-6)}{" "}
                <ExternalLink size={12} />
              </a>
            </div>
            <div className="summary-tile">
              <span className="summary-tile__label mono">Payout</span>
              <strong className="summary-tile__val">{PROOF_OF_LOOP.payoutReceivedETH} ETH</strong>
            </div>
          </div>

          {PROOF_OF_LOOP.fromCaption && (
            <p className="proof-caption mono" data-testid="from-caption">
              {PROOF_OF_LOOP.fromCaption}
            </p>
          )}

          {/* Compact Tx Hash Table (latest live round) */}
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
                      <span className={`net-badge net-badge--${tx.chainId} mono`}>{tx.network}</span>
                    </td>
                    <td className="mono">
                      <a href={tx.url} target="_blank" rel="noreferrer" className="tx-link" data-magnetic="true">
                        {tx.hash.slice(0, 12)}…{tx.hash.slice(-8)} <ExternalLink size={11} />
                      </a>
                    </td>
                    <td className="mono" data-testid="tx-from">
                      {tx.from ? (
                        <span title={tx.from}>
                          {tx.from.slice(0, 6)}…{tx.from.slice(-4)}
                          {tx.from.toLowerCase() === RELAYER.address.toLowerCase() && (
                            <span className="from-tag"> relayer</span>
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
