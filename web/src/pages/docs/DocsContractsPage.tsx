import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";
import {
  CALLBACK_GAS,
  DEPLOYED,
  LEGACY_V1,
  PROOF_OF_LOOP,
  REACTIVE_SYSTEM_CONTRACT,
  RELAYER,
  SEMAPHORE_V4_BASE_SEPOLIA,
  TARGET_CHAINS,
} from "../../config/chains";

type ContractRow = {
  role: string;
  network: string;
  contract: string;
  address: string;
  addressUrl: string;
  txLabel: string;
  txUrl: string;
  extraTxLabel?: string;
  extraTxUrl?: string;
};

const DEPLOYED_ROWS: ContractRow[] = [
  {
    role: "RSC Host",
    network: "Reactive Lasna (5318007)",
    contract: "ChainSeekReactive",
    address: DEPLOYED.rscAddress,
    addressUrl: `https://lasna.reactscan.net/address/${DEPLOYED.rscAddress}`,
    txLabel: "Deploy",
    txUrl: "https://lasna.reactscan.net/tx/0x8940109db3dbfeac6fc04c1320e6ff5249a3693265c91eb77334d260dde8cc58",
    extraTxLabel: "Subscribe (3 destinations)",
    extraTxUrl: "https://lasna.reactscan.net/tx/0xf5027eacdb0cb4c9d8028134b717b0ca9fdd6cc33c1b16f259398d66b5087e13",
  },
  {
    role: "Origin Game",
    network: "Base Sepolia (84532)",
    contract: "ChainSeekGame",
    address: DEPLOYED.gameAddress,
    addressUrl: `https://sepolia.basescan.org/address/${DEPLOYED.gameAddress}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.basescan.org/tx/0x38b1d1b090ab15bc1223c1dd25d58c6ea8fbd366f60afd87b201a2d86977cf2a",
  },
  {
    role: "Shielded Join Pool",
    network: "Base Sepolia (84532)",
    contract: "SeekerPool",
    address: DEPLOYED.poolAddress,
    addressUrl: `https://sepolia.basescan.org/address/${DEPLOYED.poolAddress}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.basescan.org/tx/0xa6910603ce0eecd6126bec25fb2622a6daeceb3d8eb16f1e571a366c41e80ec2",
  },
  {
    role: "Pool Groth16 Verifier",
    network: "Base Sepolia (84532)",
    contract: "SeekerPoolVerifier",
    address: DEPLOYED.poolVerifierAddress,
    addressUrl: `https://sepolia.basescan.org/address/${DEPLOYED.poolVerifierAddress}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.basescan.org/tx/0x78c6c1cd05217689b42e06f8919cc238630332bb9975feffc58d821792298b70",
  },
  {
    role: "Destination [0]",
    network: "Base Sepolia (84532)",
    contract: "TreasureVault [0]",
    address: DEPLOYED.vaultBase,
    addressUrl: `https://sepolia.basescan.org/address/${DEPLOYED.vaultBase}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.basescan.org/tx/0xed81a1c4295437665ceff40f6765771e63cb171057062651a753ca63508c442b",
  },
  {
    role: "Destination [1]",
    network: "Ethereum Sepolia (11155111)",
    contract: "TreasureVault [1]",
    address: DEPLOYED.vaultEth,
    addressUrl: `https://sepolia.etherscan.io/address/${DEPLOYED.vaultEth}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.etherscan.io/tx/0x5b9466de29513eca88652906c674bc4fca067b401c2b1606c421a28d6bfa2f3f",
    extraTxLabel: "setTreasureGasLimit 850k",
    extraTxUrl: "https://lasna.reactscan.net/tx/0xcb94c2abc0cb6ff87d571881a8fcbccfbd6dd9eb8e7e273f2e5393f80499993b",
  },
  {
    role: "Destination [2]",
    network: "Unichain Sepolia (1301)",
    contract: "TreasureVault [2]",
    address: DEPLOYED.vaultUnichain,
    addressUrl: `https://sepolia.uniscan.xyz/address/${DEPLOYED.vaultUnichain}`,
    txLabel: "Deploy",
    txUrl: "https://sepolia.uniscan.xyz/tx/0x2c80d832eb6383dad5795c72275eb0b788a1b70e1639afe887456c4257a9f74f",
  },
  {
    role: "Gasless Relayer (EOA)",
    network: "Base Sepolia (84532)",
    contract: "POST /api/relay",
    address: RELAYER.address,
    addressUrl: `https://sepolia.basescan.org/address/${RELAYER.address}`,
    txLabel: "Funding",
    txUrl: "https://sepolia.basescan.org/tx/0x50f446e3700070f9a432747a4962d99b98f27d0c44b07765d9666a3798e36b0f",
  },
];

/** Superseded v1 deployment (rounds #2–#6). Kept for the historical record. */
const LEGACY_ROWS = [
  { contract: "ChainSeekReactive (v1, 4 slots)", network: "Reactive Lasna (5318007)", address: LEGACY_V1.rscAddress, url: `https://lasna.reactscan.net/address/${LEGACY_V1.rscAddress}` },
  { contract: "ChainSeekGame (v1)", network: "Base Sepolia (84532)", address: LEGACY_V1.gameAddress, url: `https://sepolia.basescan.org/address/${LEGACY_V1.gameAddress}` },
  { contract: "TreasureVault [0] (v1)", network: "Base Sepolia (84532)", address: LEGACY_V1.vaultBase, url: `https://sepolia.basescan.org/address/${LEGACY_V1.vaultBase}` },
  { contract: "TreasureVault [1] (v1)", network: "Ethereum Sepolia (11155111)", address: LEGACY_V1.vaultEth, url: `https://sepolia.etherscan.io/address/${LEGACY_V1.vaultEth}` },
  { contract: "TreasureVault [2] (v1, Lasna slot)", network: "Reactive Lasna (5318007)", address: LEGACY_V1.vaultLasna, url: `https://lasna.reactscan.net/address/${LEGACY_V1.vaultLasna}` },
  { contract: "TreasureVault [3] (v1)", network: "Unichain Sepolia (1301)", address: LEGACY_V1.vaultUnichain, url: `https://sepolia.uniscan.xyz/address/${LEGACY_V1.vaultUnichain}` },
];

const GAS_ROWS = TARGET_CHAINS.map((c) => ({
  name: `${c.name} landTreasure`,
  limit: CALLBACK_GAS.landTreasure[c.chainId].limit,
  estimate: CALLBACK_GAS.landTreasure[c.chainId].estimate as number | null,
})).concat([{ name: "Base Sepolia settleRound", limit: CALLBACK_GAS.settleRound, estimate: null }]);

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
    role: "Reactive Callback Proxy",
    network: "Unichain Sepolia (1301)",
    address: TARGET_CHAINS[2].callbackProxy,
    url: `https://sepolia.uniscan.xyz/address/${TARGET_CHAINS[2].callbackProxy}`,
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

const FromCell: React.FC<{ from: string }> = ({ from }) => (
  <span title={from}>
    {from.slice(0, 6)}…{from.slice(-4)}
    {from.toLowerCase() === RELAYER.address.toLowerCase() && (
      <>
        {" "}
        <span className="from-tag">relayer</span>
      </>
    )}
  </span>
);

export const DocsContractsPage: React.FC = () => {
  return (
    <div className="docs-prose">
      <div className="docs-kicker">On-Chain Reference</div>
      <h1 className="docs-title">Contracts &amp; Proof of Loop</h1>
      <p className="docs-lead">
        Live v2 testnet contracts: a 3-destination RSC (Base Sepolia, Ethereum Sepolia, Unichain Sepolia) with
        per-chain callback gas, <code>ChainSeekGame</code> (<code>defaultNumChains = 3</code>), three vaults bound to
        the RSC, and the immutable shielded <code>SeekerPool</code> + <code>SeekerPoolVerifier</code> so round joins are
        relayer-submitted and unlinkable. Because <code>ChainSeekGame.joinRound</code> is <code>external payable</code>,
        uses an immutable <code>0.0005 ETH</code> denomination, and never checks or logs <code>msg.sender</code>,{" "}
        <code>SeekerPool</code> forwards ETH directly into the live v2 game without redeploying the RSC or vaults.
        Below is the full trace of the latest pool-joined round, Round #{PROOF_OF_LOOP.roundId}.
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
                    {row.address.slice(0, 10)}…{row.address.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
                  </a>
                </td>
                <td className="mono">
                  <a href={row.txUrl} target="_blank" rel="noreferrer" className="docs-ext-link">
                    {row.txLabel} <ExternalLink size={16} strokeWidth={1.75} />
                  </a>
                  {row.extraTxUrl && (
                    <>
                      {" · "}
                      <a href={row.extraTxUrl} target="_blank" rel="noreferrer" className="docs-ext-link">
                        {row.extraTxLabel} <ExternalLink size={16} strokeWidth={1.75} />
                      </a>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Callback Gas (on-chain, owner-settable)</h2>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Callback</th>
              <th>Requested gas</th>
              <th>eth_estimateGas from proxy</th>
            </tr>
          </thead>
          <tbody>
            {GAS_ROWS.map((g) => (
              <tr key={g.name}>
                <td>{g.name}</td>
                <td className="mono">{g.limit.toLocaleString()}</td>
                <td className="mono">{g.estimate ? g.estimate.toLocaleString() : "—"}</td>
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
                    {item.address} <ExternalLink size={16} strokeWidth={1.75} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Proof of Loop — Live Round #{PROOF_OF_LOOP.roundId}</h2>
      <p>
        Completed on <code>{PROOF_OF_LOOP.completedAt}</code> with shielded SeekerPool Groth16 joins and Semaphore v4
        Groth16 sealed bets on Base Sepolia. From <code>closeRound</code> emitting <code>RoundClosed</code> to Reactive
        Lasna executing <code>react()</code> and dispatching both authenticated callbacks took approximately{" "}
        <strong>~{PROOF_OF_LOOP.fullLoopSeconds} seconds</strong> with zero off-chain keepers.
      </p>
      <ul>
        <li>
          <strong>Winning chain:</strong> {PROOF_OF_LOOP.winningChainName} (<code>{PROOF_OF_LOOP.winningChainId}</code>)
        </li>
        <li>
          <strong>One-time stealth treasure address:</strong>{" "}
          <a href={PROOF_OF_LOOP.treasureStealthUrl} target="_blank" rel="noreferrer" className="docs-ext-link mono">
            {PROOF_OF_LOOP.treasureStealth} <ExternalLink size={16} strokeWidth={1.75} />
          </a>{" "}
          ({PROOF_OF_LOOP.beaconNote})
        </li>
        <li>
          <strong>Winner payout:</strong> <code>+{PROOF_OF_LOOP.payoutReceivedETH} ETH</code> paid to a fresh unlinkable
          recipient
        </li>
      </ul>

      {PROOF_OF_LOOP.fromCaption && <p className="docs-callout">{PROOF_OF_LOOP.fromCaption}</p>}

      <h3>Winner Transaction Roles &amp; Addresses</h3>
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
                    {w.address} <ExternalLink size={16} strokeWidth={1.75} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Full Round #{PROOF_OF_LOOP.roundId} Transaction Table</h3>
      <div className="docs-table-wrap">
        <table className="tx-table">
          <thead>
            <tr>
              <th>Step</th>
              <th>Action</th>
              <th>Network</th>
              <th>Transaction Hash</th>
              <th>From</th>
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
                  <span className={`net-badge net-badge--${tx.chainId}`}>{tx.network}</span>
                </td>
                <td className="mono">
                  <a href={tx.url} target="_blank" rel="noreferrer" className="tx-link">
                    {tx.hash.slice(0, 12)}…{tx.hash.slice(-8)} <ExternalLink size={16} strokeWidth={1.75} />
                  </a>
                </td>
                <td className="mono">{tx.from ? <FromCell from={tx.from} /> : "Reactive"}</td>
                <td className="tx-note">{tx.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Superseded v1 Contracts (historical)</h2>
      <p>
        Rounds #2–#6 ran on the v1 game. Its RSC had a legacy Reactive Lasna destination slot and a fixed 500k
        callback gas, which Ethereum Sepolia&apos;s <code>landTreasure</code> outgrew. v2 replaces all of it. Note that
        the v2 Unichain Sepolia (<code>1301</code>) vault shares the same hex address (<code>0x1d953612…b8278b</code>)
        as the superseded v1 Ethereum Sepolia (<code>11155111</code>) vault because <code>CREATE</code> is nonce-based
        — they are separate contracts on different chains.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Contract</th>
              <th>Network</th>
              <th>Address</th>
            </tr>
          </thead>
          <tbody>
            {LEGACY_ROWS.map((row) => (
              <tr key={row.contract}>
                <td>{row.contract}</td>
                <td className="mono">{row.network}</td>
                <td className="mono">
                  <a href={row.url} target="_blank" rel="noreferrer" className="docs-ext-link">
                    {row.address.slice(0, 10)}…{row.address.slice(-6)} <ExternalLink size={16} strokeWidth={1.75} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="docs-cta-row">
        <Link to="/proof" className="btn btn--secondary">
          Compact Proof view <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
        <Link to="/play" className="btn btn--primary">
          Open Play Arena <ArrowRight size={16} strokeWidth={1.75} />
        </Link>
      </div>
    </div>
  );
};
