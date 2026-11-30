import React from "react";
import { ExternalLink, Radio } from "lucide-react";
import { DEPLOYED, REACTIVE_SYSTEM_CONTRACT, SEMAPHORE_V4_BASE_SEPOLIA, TARGET_CHAINS } from "../../config/chains";

export const DocsChainsPage: React.FC = () => {
  const base = TARGET_CHAINS[0];
  const eth = TARGET_CHAINS[1];
  const lasna = TARGET_CHAINS[2];

  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">Network Reference</div>
      <h1 className="docs-title">Chains &amp; Roles</h1>
      <p className="docs-lead">
        ChainSeek spans three EVM testnets: two active destination chains where the treasure can land, and Reactive
        Lasna acting as the autonomous cross-chain oracle.
      </p>

      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Index</th>
              <th>Network</th>
              <th>Chain ID</th>
              <th>Role</th>
              <th>Explorer</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="mono">01</td>
              <td>
                <strong>{base.name}</strong>
              </td>
              <td className="mono">{base.chainId}</td>
              <td>Origin + Destination [0]</td>
              <td>
                <a href={base.explorerBase} target="_blank" rel="noreferrer" className="docs-ext-link mono">
                  BaseScan <ExternalLink size={12} />
                </a>
              </td>
            </tr>
            <tr>
              <td className="mono">02</td>
              <td>
                <strong>{eth.name}</strong>
              </td>
              <td className="mono">{eth.chainId}</td>
              <td>Destination [1]</td>
              <td>
                <a href={eth.explorerBase} target="_blank" rel="noreferrer" className="docs-ext-link mono">
                  Etherscan <ExternalLink size={12} />
                </a>
              </td>
            </tr>
            <tr>
              <td className="mono">ORACLE</td>
              <td>
                <strong>{lasna.name}</strong>
              </td>
              <td className="mono">{lasna.chainId}</td>
              <td>RSC Host (Autonomous Oracle)</td>
              <td>
                <a href={lasna.explorerBase} target="_blank" rel="noreferrer" className="docs-ext-link mono">
                  Reactscan <ExternalLink size={12} />
                </a>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>01 · Base Sepolia (84532) — Origin &amp; Destination [0]</h2>
      <p>
        Base Sepolia is the home chain of the game loop and also the first treasure destination:
      </p>
      <ul>
        <li>
          Hosts <code>ChainSeekGame</code> (
          <a
            href={`${base.explorerBase}/address/${DEPLOYED.gameAddress}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.gameAddress.slice(0, 10)}…{DEPLOYED.gameAddress.slice(-6)} <ExternalLink size={11} />
          </a>
          ), which manages deposits, Semaphore v4 group registration, sealed bet verification, round closing, reveals,
          and payouts.
        </li>
        <li>
          Integrates the canonical Semaphore v4 contract (<code>{SEMAPHORE_V4_BASE_SEPOLIA}</code>).
        </li>
        <li>
          Hosts <code>TreasureVault [0]</code> (
          <a
            href={`${base.explorerBase}/address/${DEPLOYED.vaultBase}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.vaultBase.slice(0, 10)}…{DEPLOYED.vaultBase.slice(-6)} <ExternalLink size={11} />
          </a>
          ) and receives authenticated Omni callbacks through Callback Proxy <code>{base.callbackProxy}</code>.
        </li>
      </ul>

      <h2>02 · Ethereum Sepolia (11155111) — Destination [1]</h2>
      <p>
        Ethereum Sepolia serves as the cross-chain L1 testnet destination:
      </p>
      <ul>
        <li>
          Hosts <code>TreasureVault [1]</code> (
          <a
            href={`${eth.explorerBase}/address/${DEPLOYED.vaultEth}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.vaultEth.slice(0, 10)}…{DEPLOYED.vaultEth.slice(-6)} <ExternalLink size={11} />
          </a>
          ).
        </li>
        <li>
          When the Reactive Lasna seed selects index <code>1</code>, the Reactive relayer calls{" "}
          <code>TreasureVault.landTreasure(...)</code> via Callback Proxy <code>{eth.callbackProxy}</code>, sending the
          treasure beacon to the round&apos;s one-time stealth address on Ethereum Sepolia.
        </li>
      </ul>

      <h2>
        <Radio size={18} className="docs-inline-icon" /> Reactive Lasna (5318007) — Autonomous Oracle (RSC Host)
      </h2>
      <p>
        Reactive Lasna hosts <code>ChainSeekReactive</code> (
        <a
          href={`${lasna.explorerBase}/address/${DEPLOYED.rscAddress}`}
          target="_blank"
          rel="noreferrer"
          className="docs-ext-link mono"
        >
          {DEPLOYED.rscAddress.slice(0, 10)}…{DEPLOYED.rscAddress.slice(-6)} <ExternalLink size={11} />
        </a>
        ), which subscribes to Base Sepolia&apos;s <code>RoundClosed</code> event through the Reactive Omni System
        Contract (<code>{REACTIVE_SYSTEM_CONTRACT}</code>) and dispatches both destination and settlement callbacks
        automatically.
      </p>

      <div className="docs-callout">
        <strong>Why Lasna is the oracle, not a live bet target:</strong> although <code>TreasureVault [2]</code> is
        deployed on Reactive Lasna (<code>{DEPLOYED.vaultLasna}</code>), the Lasna relayer dispatches callbacks to
        external EVM destinations and does not callback to itself. Active live rounds therefore set{" "}
        <code>defaultNumChains = 2</code>, targeting <strong>Base Sepolia [0]</strong> and{" "}
        <strong>Ethereum Sepolia [1]</strong>.
      </div>
    </div>
  );
};
