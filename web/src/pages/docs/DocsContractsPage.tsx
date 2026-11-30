import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";
import {
  DEPLOYED,
  PROOF_OF_LOOP,
  REACTIVE_SYSTEM_CONTRACT,
  SEMAPHORE_V4_BASE_SEPOLIA,
  TARGET_CHAINS,
} from "../../config/chains";

const DEPLOYED_ROWS = [
  {
    role: "RSC Host",
    network: "Reactive Lasna (5318007)",
    contract: "ChainSeekReactive",
    address: DEPLOYED.rscAddress,
    addressUrl: `https://lasna.reactscan.net/address/${DEPLOYED.rscAddress}`,
    txLabel: "Deploy",
    txUrl: "https://lasna.reactscan.net/tx/0x21c60c66574722c0f23d2fdf02826ed89bb494b3dbaee25b7f81872df1df62b3",
    extraTxLabel: "Subscribe",
    extraTxUrl: "https://lasna.reactscan.net/tx/0x1a772a7dd569cde6399b1baac46aec88f8810058b340be4b769c2f6983372f82",
  },
  {
    role: "Origin Game",
    network: "Base Sepolia (84532)",
    contract: "ChainSeekGame",
    address: DEPLOYED.gameAddress,
    addressUrl: `https://sepolia.basescan.org/address/${DEPLOYED.gameAddress}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.basescan.org/tx/0xb132cf56a152208fb247a9baee014e65a638e1a4ae292157a7587c6ed9d1afbd",
  },
  {
    role: "Destination [0]",
    network: "Base Sepolia (84532)",
    contract: "TreasureVault [0]",
    address: DEPLOYED.vaultBase,
    addressUrl: `https://sepolia.basescan.org/address/${DEPLOYED.vaultBase}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.basescan.org/tx/0xf2714539091d3311a3f16c963b43e83e8671e0eaa66aa91f60a6e825cb1873fc",
  },
  {
    role: "Destination [1]",
    network: "Ethereum Sepolia (11155111)",
    contract: "TreasureVault [1]",
    address: DEPLOYED.vaultEth,
    addressUrl: `https://sepolia.etherscan.io/address/${DEPLOYED.vaultEth}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.etherscan.org/tx/0x255684415dae18616192b0da4dbdd3b4de67c07b16fcf336c82198d70960d9ba",
  },
  {
    role: "Deployed Vault [2]",
    network: "Reactive Lasna (5318007)",
    contract: "TreasureVault [2]",
    address: DEPLOYED.vaultLasna,
    addressUrl: `https://lasna.reactscan.net/address/${DEPLOYED.vaultLasna}`,
    txLabel: "Deploy",
    txUrl: "https://lasna.reactscan.net/tx/0x5bc43a7d7e6f4d190218d60b0354feba3aea80f74c26e32a14c616076ecf2cf1",
  },
];

const CANONICAL_INFRA = [
  {
    role: "Reactive Omni System Contract",
    network: "Reactive Lasna (5318007)",
    address: REACTIVE_SYSTEM_CONTRACT,
    url: `https://lasna.reactscan.net/address/${REACTIVE_SYSTEM_CONTRACT}`,
  },
  {
    role: "Reactive Callback Proxy",
    network: "Base Sepolia (84532)",
    address: TARGET_CHAINS[0].callbackProxy,
    url: `https://sepolia.basescan.org/address/${TARGET_CHAINS[0].callbackProxy}`,
  },
  {
    role: "Reactive Callback Proxy",
    network: "Ethereum Sepolia (11155111)",
    address: TARGET_CHAINS[1].callbackProxy,
    url: `https://sepolia.etherscan.io/address/${TARGET_CHAINS[1].callbackProxy}`,
  },
  {
    role: "Semaphore v4 (Semaphore)",
    network: "Base Sepolia (84532)",
    address: SEMAPHORE_V4_BASE_SEPOLIA,
    url: `https://sepolia.basescan.org/address/${SEMAPHORE_V4_BASE_SEPOLIA}`,
  },
  {
    role: "Semaphore v4 (SemaphoreVerifier)",
    network: "Base Sepolia (84532)",
    address: "0x4DeC9E3784EcC1eE002001BfE91deEf4A48931f8",
    url: "https://sepolia.basescan.org/address/0x4DeC9E3784EcC1eE002001BfE91deEf4A48931f8",
  },
  {
    role: "Semaphore v4 (PoseidonT3)",
    network: "Base Sepolia (84532)",
    address: "0xB43122Ecb241DD50062641f089876679fd06599a",
    url: "https://sepolia.basescan.org/address/0xB43122Ecb241DD50062641f089876679fd06599a",
  },
];

export const DocsContractsPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">On-Chain Reference</div>
      <h1 className="docs-title">Contracts &amp; Proof of Loop</h1>
      <p className="docs-lead">
        All live testnet contract addresses deployed on <code>2026-11-30T04:14:05Z</code> plus the complete verified
        Round #2 end-to-end transaction trace.
      </p>

      <h2>Live Testnet Contracts</h2>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Role</th>
              <th>Network</th>
              <th>Contract</th>
              <th>Address</th>
              <th>Tx</th>
            </tr>
          </thead>
          <tbody>
            {DEPLOYED_ROWS.map((row) => (
              <tr key={row.contract}>
                <td>{row.role}</td>
                <td className="mono">{row.network}</td>
                <td>
                  <strong>{row.contract}</strong>
                </td>
                <td className="mono">
                  <a href={row.addressUrl} target="_blank" rel="noreferrer" className="docs-ext-link">
                    {row.address.slice(0, 10)}…{row.address.slice(-6)} <ExternalLink size={11} />
                  </a>
                </td>
                <td className="mono">
                  <a href={row.txUrl} target="_blank" rel="noreferrer" className="docs-ext-link">
                    {row.txLabel} <ExternalLink size={11} />
                  </a>
                  {row.extraTxUrl && (
                    <>
                      {" · "}
                      <a href={row.extraTxUrl} target="_blank" rel="noreferrer" className="docs-ext-link">
                        {row.extraTxLabel} <ExternalLink size={11} />
                      </a>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Canonical Infrastructure</h2>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Component</th>
              <th>Network</th>
              <th>Address</th>
            </tr>
          </thead>
          <tbody>
            {CANONICAL_INFRA.map((item) => (
              <tr key={`${item.role}-${item.network}`}>
                <td>{item.role}</td>
                <td className="mono">{item.network}</td>
                <td className="mono">
                  <a href={item.url} target="_blank" rel="noreferrer" className="docs-ext-link">
                    {item.address} <ExternalLink size={11} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Proof of Loop — Live Round #2</h2>
      <p>
        Completed on <code>{PROOF_OF_LOOP.completedAt}</code> with full Semaphore v4 Groth16 verification on Base
        Sepolia. From <code>closeRound</code> emitting <code>RoundClosed</code> to Reactive Lasna executing{" "}
        <code>react()</code> and dispatching both authenticated callbacks took approximately{" "}
        <strong>~{PROOF_OF_LOOP.fullLoopSeconds} seconds</strong> with zero off-chain keepers.
      </p>
      <ul>
        <li>
          <strong>Winning chain:</strong> {PROOF_OF_LOOP.winningChainName} (<code>{PROOF_OF_LOOP.winningChainId}</code>)
        </li>
        <li>
          <strong>One-time stealth treasure address:</strong>{" "}
          <a href={PROOF_OF_LOOP.treasureStealthUrl} target="_blank" rel="noreferrer" className="docs-ext-link mono">
            {PROOF_OF_LOOP.treasureStealth} <ExternalLink size={11} />
          </a>{" "}
          (<code>{PROOF_OF_LOOP.stealthBountyETH} ETH</code> beacon landed)
        </li>
        <li>
          <strong>Winner payout:</strong> <code>+{PROOF_OF_LOOP.payoutReceivedETH} ETH</code> paid to a fresh unlinkable
          recipient
        </li>
      </ul>

      <h3>4 Distinct Unlinkable Winner Wallets</h3>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Hop</th>
              <th>Role</th>
              <th>Address (Base Sepolia)</th>
            </tr>
          </thead>
          <tbody>
            {PROOF_OF_LOOP.unlinkableWallets.map((w, i) => (
              <tr key={w.role}>
                <td className="mono">0{i + 1}</td>
                <td>
                  <strong>{w.role}</strong>
                </td>
                <td className="mono">
                  <a
                    href={`https://sepolia.basescan.org/address/${w.address}`}
                    target="_blank"
                    rel="noreferrer"
                    className="docs-ext-link"
                  >
                    {w.address} <ExternalLink size={11} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Full Round #2 Transaction Table</h3>
      <div className="docs-table-wrap">
        <table className="tx-table">
          <thead>
            <tr>
              <th>Step</th>
              <th>Action</th>
              <th>Network</th>
              <th>Transaction Hash</th>
              <th>Notes</th>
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
                <td className="tx-note">{tx.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="docs-cta-row">
        <Link to="/proof" className="btn btn--outline" data-magnetic="true">
          Compact Proof view <ArrowRight size={15} />
        </Link>
        <Link to="/play" className="btn btn--primary" data-magnetic="true">
          Open Play Arena <ArrowRight size={15} />
        </Link>
      </div>
    </div>
  );
};
