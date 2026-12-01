import React from "react";
import { ExternalLink, Radio } from "lucide-react";
import { DEPLOYED, REACTIVE_SYSTEM_CONTRACT, SEMAPHORE_V4_BASE_SEPOLIA, TARGET_CHAINS } from "../../config/chains";

export const DocsChainsPage: React.FC = () => {
  const base = TARGET_CHAINS[0];
  const eth = TARGET_CHAINS[1];
  const lasna = TARGET_CHAINS[2];
  const uni = TARGET_CHAINS[3];

  return (
    <div className="docs-prose">
      <div className="docs-kicker mono">Network Reference</div>
      <h1 className="docs-title">Chains &amp; Roles</h1>
      <p className="docs-lead">
        ChainSeek spans four EVM testnets: three destination chains where the treasure can land (Base Sepolia,
        Ethereum Sepolia, Unichain Sepolia), and Reactive Lasna acting as the autonomous cross-chain oracle. These are
        every testnet destination on Reactive&apos;s{" "}
        <a href="https://dev.reactive.network/origins-and-destinations" target="_blank" rel="noreferrer" className="docs-ext-link">
          origins &amp; destinations <ExternalLink size={11} />
        </a>{" "}
        list.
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
              <td className="mono">03</td>
              <td>
                <strong>{uni.name}</strong>
              </td>
              <td className="mono">{uni.chainId}</td>
              <td>Destination [3]</td>
              <td>
                <a href={uni.explorerBase} target="_blank" rel="noreferrer" className="docs-ext-link mono">
                  Uniscan <ExternalLink size={11} />
                </a>
              </td>
            </tr>
            <tr>
              <td className="mono">ORACLE</td>
              <td>
                <strong>{lasna.name}</strong>
              </td>
              <td className="mono">{lasna.chainId}</td>
              <td>RSC Host (Autonomous Oracle) · legacy slot [2], not a bet target</td>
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
        <li>
          <strong>Known issue:</strong> under Ethereum Sepolia&apos;s current gas pricing, <code>landTreasure</code>{" "}
          needs about 383k–778k gas, but the RSC&apos;s fixed 500k callback limit leaves the vault only about 253k after
          proxy overhead. Round #3&apos;s callback (
          <a
            href={`${eth.explorerBase}/tx/0xfd160da6c348e8c9f183069cdb6834f808adbf73462f91d9368ec16044da5105`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            0xfd160da6…5105 <ExternalLink size={11} />
          </a>
          ) was delivered but ran out of gas, so no beacon landed. The round still settled through the separate{" "}
          <code>settleRound</code> callback on Base Sepolia, and the winner was paid. Fixing it needs a redeployed RSC
          with a higher limit.
        </li>
      </ul>

      <h2>03 · Unichain Sepolia (1301) — Destination [3]</h2>
      <ul>
        <li>
          Hosts <code>TreasureVault [3]</code> (
          <a
            href={`${uni.explorerBase}/address/${DEPLOYED.vaultUnichain}`}
            target="_blank"
            rel="noreferrer"
            className="docs-ext-link mono"
          >
            {DEPLOYED.vaultUnichain.slice(0, 10)}…{DEPLOYED.vaultUnichain.slice(-6)} <ExternalLink size={11} />
          </a>
          ), deployed with Unichain Sepolia&apos;s official callback proxy <code>{uni.callbackProxy}</code> and{" "}
          <code>ChainSeekReactive</code> as the only allowed sender.
        </li>
        <li>
          Added to the live RSC with <code>addDestination</code> (index 3). <code>landTreasure</code> needs about 142k
          gas here, well inside the 500k callback limit.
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
        <strong>Why index 2 is a dead slot:</strong> the live RSC&apos;s destination list can only be appended to. It
        was deployed as <code>[0] Base Sepolia, [1] Ethereum Sepolia, [2] Reactive Lasna</code>, and Unichain Sepolia
        was appended as <code>[3]</code>. The RSC picks <code>seed % numChains</code>, so reaching index 3 needs{" "}
        <code>defaultNumChains = 4</code>, which puts index 2 in range too. Lasna hosts the RSC and is never offered as
        a bet. If a round lands on index 2, nobody can have picked it, and the whole pot rolls over to the next round.
      </div>
    </div>
  );
};
