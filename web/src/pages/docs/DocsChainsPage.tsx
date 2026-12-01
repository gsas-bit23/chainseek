import React from "react";
import { ExternalLink, Radio } from "lucide-react";
import {
  CALLBACK_GAS,
  DEPLOYED,
  REACTIVE_SYSTEM_CONTRACT,
  RSC_HOST,
  SEMAPHORE_V4_BASE_SEPOLIA,
  TARGET_CHAINS,
} from "../../config/chains";

const fmtK = (n: number) => `${Math.round(n / 1000)}k`;

export const DocsChainsPage: React.FC = () => {
  const base = TARGET_CHAINS[0];
  const eth = TARGET_CHAINS[1];
  const uni = TARGET_CHAINS[2];
  const lasna = RSC_HOST;
  const gasFor = (chainId: number) => CALLBACK_GAS.landTreasure[chainId];

  return (
    <div className="docs-prose">
      <div className="docs-kicker">Network Reference</div>
      <h1 className="docs-title">Chains &amp; Roles</h1>
      <p className="docs-lead">
        ChainSeek spans four EVM testnets: exactly three destination chains where the treasure can land (Base
        Sepolia, Ethereum Sepolia, Unichain Sepolia), and Reactive Lasna acting as the autonomous cross-chain oracle.
        The RSC picks <code>seed % 3</code>, so every round lands on a chain a player can bet on. These are
        every usable testnet destination on Reactive&apos;s{" "}
        <a href="https://dev.reactive.network/origins-and-destinations" target="_blank" rel="noreferrer" className="docs-ext-link">
          origins &amp; destinations <ExternalLink size={16} strokeWidth={1.75} />
        </a>{" "}
        list (excluding Reactive Lasna itself, which hosts the RSC and cannot call back to itself).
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
                  BaseScan <ExternalLink size={16} strokeWidth={1.75} />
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
                  Etherscan <ExternalLink size={16} strokeWidth={1.75} />
                </a>
              </td>
            </tr>
            <tr>
              <td className="mono">03</td>
              <td>
                <strong>{uni.name}</strong>
              </td>
              <td className="mono">{uni.chainId}</td>
              <td>Destination [2]</td>
              <td>
                <a href={uni.explorerBase} target="_blank" rel="noreferrer" className="docs-ext-link mono">
                  Uniscan <ExternalLink size={16} strokeWidth={1.75} />
                </a>
              </td>
            </tr>
            <tr>
              <td className="mono">ORACLE</td>
              <td>
                <strong>{lasna.name}</strong>
              </td>
              <td className="mono">{lasna.chainId}</td>
              <td>RSC Host (Autonomous Oracle) · not a destination</td>
              <td>
                <a href={lasna.explorerBase} target="_blank" rel="noreferrer" className="docs-ext-link mono">
                  Reactscan <ExternalLink size={16} strokeWidth={1.75} />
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
            {DEPLOYED.gameAddress.slice(0, 10)}…{DEPLOYED.gameAddress.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
          </a>
          ), which manages rounds, Semaphore v4 group registration, sealed bet verification, round closing, reveals,
          and payouts.
        </li>
        <li>
          Hosts the immutable shielded <code>SeekerPool</code> (
          <a
            href={`${base.explorerBase}/address/${DEPLOYED.poolAddress}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.poolAddress.slice(0, 10)}…{DEPLOYED.poolAddress.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
          </a>
          ) and <code>SeekerPoolVerifier</code> (
          <a
            href={`${base.explorerBase}/address/${DEPLOYED.poolVerifierAddress}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.poolVerifierAddress.slice(0, 10)}…{DEPLOYED.poolVerifierAddress.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
          </a>
          ) for anonymous pool deposits and relayer-submitted joins.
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
            {DEPLOYED.vaultBase.slice(0, 10)}…{DEPLOYED.vaultBase.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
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
            {DEPLOYED.vaultEth.slice(0, 10)}…{DEPLOYED.vaultEth.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
          </a>
          ).
        </li>
        <li>
          When the Reactive Lasna seed selects index <code>1</code>, the Reactive relayer calls{" "}
          <code>TreasureVault.landTreasure(...)</code> via Callback Proxy <code>{eth.callbackProxy}</code>, sending the
          treasure beacon to the round&apos;s one-time stealth address on Ethereum Sepolia.
        </li>
        <li>
          Ethereum Sepolia prices new state heavily (a transfer to a never-used address costs ~207k gas there, versus
          21k on Base), and its callback proxy withholds <code>150k + 50k</code> gas for its own accounting. The v2
          vault writes a single storage slot per landing, which cut the worst-case <code>landTreasure</code>{" "}
          <code>eth_estimateGas</code> from ~778k to <code>{gasFor(eth.chainId).estimate.toLocaleString()}</code>,
          and the RSC requests <code>{fmtK(gasFor(eth.chainId).limit)}</code> callback gas for this chain (owner-settable
          per chain, capped at {fmtK(CALLBACK_GAS.max)}).
        </li>
      </ul>

      <h2>03 · Unichain Sepolia (1301) — Destination [2]</h2>
      <ul>
        <li>
          Hosts <code>TreasureVault [2]</code> (
          <a
            href={`${uni.explorerBase}/address/${DEPLOYED.vaultUnichain}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.vaultUnichain.slice(0, 10)}…{DEPLOYED.vaultUnichain.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
          </a>
          ), deployed with Unichain Sepolia&apos;s official callback proxy <code>{uni.callbackProxy}</code> and{" "}
          <code>ChainSeekReactive</code> as the only allowed sender.
        </li>
        <li>
          Configured as index 2 at deploy time. This vault&apos;s hex address is the same as the legacy v1
          Ethereum Sepolia (<code>11155111</code>) vault — a CREATE nonce coincidence; they live on different
          chains. <code>landTreasure</code> estimates{" "}
          <code>{gasFor(uni.chainId).estimate.toLocaleString()}</code> gas here, well inside its{" "}
          <code>{fmtK(gasFor(uni.chainId).limit)}</code> callback limit.
        </li>
      </ul>

      <h2>
        <Radio size={20} strokeWidth={1.75} className="docs-inline-icon" /> Reactive Lasna (5318007) — Autonomous Oracle (RSC Host)
      </h2>
      <p>
        Reactive Lasna hosts <code>ChainSeekReactive</code> (
        <a
          href={`${lasna.explorerBase}/address/${DEPLOYED.rscAddress}`}
          target="_blank"
          rel="noreferrer"
          className="docs-ext-link mono"
        >
          {DEPLOYED.rscAddress.slice(0, 10)}…{DEPLOYED.rscAddress.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
        </a>
        ), which subscribes to Base Sepolia&apos;s <code>RoundClosed</code> event through the Reactive Omni System
        Contract (<code>{REACTIVE_SYSTEM_CONTRACT}</code>) and dispatches both destination and settlement callbacks
        automatically.
      </p>

      <div className="docs-callout">
        <strong>Callback gas:</strong> each <code>landTreasure</code> callback requests a per-destination gas limit
        (Base Sepolia {fmtK(gasFor(base.chainId).limit)}, Ethereum Sepolia {fmtK(gasFor(eth.chainId).limit)}, Unichain
        Sepolia {fmtK(gasFor(uni.chainId).limit)}); <code>settleRound</code> on Base Sepolia requests{" "}
        {fmtK(CALLBACK_GAS.settleRound)}. The owner can retune them on-chain with <code>setTreasureGasLimit</code> /{" "}
        <code>setSettleGasLimit</code> within Reactive&apos;s {fmtK(CALLBACK_GAS.min)}–{fmtK(CALLBACK_GAS.max)} bounds,
        without a redeploy.
      </div>
    </div>
  );
};
