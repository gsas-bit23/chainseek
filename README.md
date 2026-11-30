# ChainSeek

> **Anonymous Cross-Chain Hide-and-Seek Betting powered by Semaphore v4 Zero-Knowledge Proofs and Reactive Network Omni**

Built during the **Reactive Omni Buildathon (Nov–Dec 2026)** · Track: **Set It and Forget It** (Track ID `4789`).

- **Live Web UI:** https://chainseek.vercel.app *(real in-browser Semaphore v4 Groth16 WASM prover + live Base Sepolia mode)*
- **ZK Privacy Level Achieved:** **Phase 1 — Full ZK (Semaphore v4 Groth16)** verified live on Base Sepolia + built-in Phase 2 commit-reveal config toggle (`openRoundWithMode(..., zkMode = false)`)

> **TESTNET ONLY DISCLAIMER:** ChainSeek is an experimental hackathon prototype designed strictly for **free testnets** (Base Sepolia, Ethereum Sepolia, Reactive Lasna). Never deploy with or send real mainnet funds.

---

## Network Topology

- **Reactive Smart Contract (RSC) Host:** **Reactive Lasna Testnet (`5318007`)** — hosts `ChainSeekReactive` subscribing to `RoundClosed` via the Omni System Contract (`0x8888888888888888888888888888888888888888`) and dispatching autonomous callbacks.
- **Origin & Game Chain:** **Base Sepolia (`84532`)** — hosts `ChainSeekGame` (integrated with canonical Semaphore v4 Groth16 on-chain verifier) and emits `RoundClosed`.
- **Treasure Destinations:** **Base Sepolia (`84532`)** (`TreasureVault [0]`) + **Ethereum Sepolia (`11155111`)** (`TreasureVault [1]`), plus a deployed **Reactive Lasna (`5318007`)** vault (`TreasureVault [2]`). *(Note: active live rounds set `defaultNumChains = 2` targeting Base Sepolia and Ethereum Sepolia because the Lasna relayer dispatches callbacks to external EVM destinations.)*

---

## What It Is

**ChainSeek** turns multi-chain event-driven automation into an autonomous, zero-knowledge hide-and-seek game:

1. **Players anonymously join** a round on **Base Sepolia** by depositing a uniform denomination (`0.0005 ETH`) alongside a **Semaphore v4** identity commitment (`ChainSeekGame.joinRound`).
2. **Players submit hidden sealed guesses** from any fresh relayer wallet via a **real Semaphore v4 Groth16 ZK proof** (`scope = roundId`, `message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) >> 8`). Nullifiers prevent double-betting while keeping the deposit wallet, chain pick, and payout wallet cryptographically unlinkable on-chain.
3. **Round closes** after a pre-committed future block (`targetBlock = block.number + K`), emitting `RoundClosed(roundId, seed = blockhash(targetBlock) ^ roundSalt, ...)`.
4. **Reactive Smart Contract (`ChainSeekReactive`) on Reactive Lasna** reacts autonomously via the **Reactive Omni API** (`AbstractReactive`, `SYSTEM.subscribe`, `SYSTEM.requestCallbackV_1_0` against `0x8888888888888888888888888888888888888888`), derives the winning destination chain (`winningIdx = seed % N`) and a fresh one-time stealth address, and dispatches **two cross-chain callbacks**:
   - `TreasureVault.landTreasure(...)` on the winning destination chain (**Base Sepolia** or **Ethereum Sepolia**; Lasna vault also deployed), dropping a treasure beacon to the one-time stealth address.
   - `ChainSeekGame.settleRound(...)` back on **Base Sepolia**, recording the winning chain and starting a timestamp-based reveal window.
5. **Winners reveal & claim** from any fresh address to their chosen unlinkable `recipient`. Correct guessers split the pot equally; if nobody wins or reveals, the entire pot automatically rolls over into the next round.

---

## Architecture

```mermaid
flowchart LR
    subgraph Origin["Origin: Base Sepolia (84532)"]
        Player["Player / Fresh Relayer"]
        Sem["Semaphore v4\n0x8A1fd1...693D"]
        Game["ChainSeekGame\n0x0dcba6...d06b"]
        ProxyBase["Callback Proxy\n0x476F...3585"]
    end

    subgraph Lasna["RSC Host: Reactive Lasna (5318007)"]
        Sys["Omni System Contract\n0x8888...8888"]
        RSC["ChainSeekReactive\n0xcb3044...a968"]
        VaultLasna["TreasureVault [2]\n0x9feb83...6194"]
    end

    subgraph Dest["Treasure Destinations"]
        VaultBase["TreasureVault [0]\nBase Sepolia (84532)\n0x0f4eec...91e4"]
        VaultEth["TreasureVault [1]\nEthereum Sepolia (11155111)\n0x1d9536...278b"]
        Stealth["One-Time Stealth\nTreasure Address"]
    end

    Player -->|"1. joinRound (commitment)"| Game
    Player -->|"2. submitSealedBet (Groth16 proof)"| Game
    Game <-->|"addMember / validateProof"| Sem
    Game -->|"3. emit RoundClosed(roundId, seed)"| Sys
    Sys -->|"4. react(LogRecord)"| RSC
    RSC -->|"5a. requestCallbackV_1_0\nlandTreasure()"| Sys
    RSC -->|"5b. requestCallbackV_1_0\nsettleRound()"| Sys
    Sys -->|"6a. Authenticated Callback"| VaultBase
    Sys -->|"6a. Authenticated Callback"| VaultEth
    Sys -.->|"Deployed Vault [2]"| VaultLasna
    VaultBase -.-> Stealth
    VaultEth -.-> Stealth
    Sys -->|"6b. Authenticated Callback"| ProxyBase
    ProxyBase -->|"settleRound(rsc, ...)"| Game
    Player -->|"7. revealWinningBet + claimPayout\n(from fresh wallet)"| Game
```

### Reactive Omni Security & Design Highlights
- **Omni API only** (no legacy `vmOnly` / `emit Callback` / `0x000...fffFfF`): inherits `AbstractReactive` + `AbstractCallback` from [`Reactive-Network/reactive-lib-omni`](https://github.com/Reactive-Network/reactive-lib-omni).
- **Double callback authentication:** both `ChainSeekGame.settleRound` and `TreasureVault.landTreasure` enforce `onlyServiceProvider` (verifying `msg.sender == callbackProxy`) AND `onlyCallbackSender(reactiveSender_)` (verifying the proxy-injected first 160-bit argument equals the Lasna RSC address).
- **Callback gas limits & storage packing:** `500,000` gas (`>= 100,000` minimum, leaving headroom after callback proxy overhead) and packed `TreasureVault.TreasureRecord` (3 storage slots).
- **Base Sepolia 200ms block safety:** `revealDeadline` uses `block.timestamp` rather than block counts, and `retargetRound` prevents stuck rounds if the 256-block `blockhash` window elapses before `closeRound`.

---

## Live Testnet Deployment (Verified On-Chain)

Deployed `2026-11-30T04:14:05Z` from testnet deployer [`0x1B3A608e0C2b5D6EaE7eddF566EF4bB487baD78d`](https://sepolia.basescan.org/address/0x1B3A608e0C2b5D6EaE7eddF566EF4bB487baD78d) (full deployment manifest in [`deployments/testnet.json`](./deployments/testnet.json)).

### Deployed Contract Addresses

| Role | Network (Chain ID) | Contract | Address | Deploy / Config Tx |
| --- | --- | --- | --- | --- |
| **RSC Host** | Reactive Lasna (`5318007`) | `ChainSeekReactive` | [`0xcb3044e3a6148f98af250e4b451cb3846c9ca968`](https://lasna.reactscan.net/address/0xcb3044e3a6148f98af250e4b451cb3846c9ca968) | [Deploy](https://lasna.reactscan.net/tx/0x21c60c66574722c0f23d2fdf02826ed89bb494b3dbaee25b7f81872df1df62b3) · [Subscribe](https://lasna.reactscan.net/tx/0x1a772a7dd569cde6399b1baac46aec88f8810058b340be4b769c2f6983372f82) |
| **Origin Game** | Base Sepolia (`84532`) | `ChainSeekGame` | [`0x0dcba69499b0c5ba821a124e2bb7828cde63d06b`](https://sepolia.basescan.org/address/0x0dcba69499b0c5ba821a124e2bb7828cde63d06b) | [Deploy](https://sepolia.basescan.org/tx/0xb132cf56a152208fb247a9baee014e65a638e1a4ae292157a7587c6ed9d1afbd) |
| **Destination `[0]`** | Base Sepolia (`84532`) | `TreasureVault [0]` | [`0x0f4eec041c6a577d586a506b99fe476508fd91e4`](https://sepolia.basescan.org/address/0x0f4eec041c6a577d586a506b99fe476508fd91e4) | [Deploy](https://sepolia.basescan.org/tx/0xf2714539091d3311a3f16c963b43e83e8671e0eaa66aa91f60a6e825cb1873fc) |
| **Destination `[1]`** | Ethereum Sepolia (`11155111`) | `TreasureVault [1]` | [`0x1d953612419e91f171b84ec3e211733b70b8278b`](https://sepolia.etherscan.io/address/0x1d953612419e91f171b84ec3e211733b70b8278b) | [Deploy](https://sepolia.etherscan.io/tx/0x255684415dae18616192b0da4dbdd3b4de67c07b16fcf336c82198d70960d9ba) |
| **Deployed Vault `[2]`** | Reactive Lasna (`5318007`) | `TreasureVault [2]` | [`0x9feb83efb6a57f636348101739b359c9c8866194`](https://lasna.reactscan.net/address/0x9feb83efb6a57f636348101739b359c9c8866194) | [Deploy](https://lasna.reactscan.net/tx/0x5bc43a7d7e6f4d190218d60b0354feba3aea80f74c26e32a14c616076ecf2cf1) |

### Canonical Infrastructure Used

| Role | Network | Chain ID | Address |
| --- | --- | --- | --- |
| Reactive Omni System Contract | Reactive Lasna | `5318007` | `0x8888888888888888888888888888888888888888` |
| Reactive Callback Proxy | Base Sepolia | `84532` | `0x476F44b11F5C942c58f4c8E3d0300E5710743585` |
| Reactive Callback Proxy | Ethereum Sepolia | `11155111` | `0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4` |
| Semaphore v4 (`Semaphore`) | Base Sepolia | `84532` | `0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D` |
| Semaphore v4 (`SemaphoreVerifier` / `PoseidonT3`) | Base Sepolia | `84532` | `0x4DeC9E3784EcC1eE002001BfE91deEf4A48931f8` / `0xB43122Ecb241DD50062641f089876679fd06599a` |
| Official lREACT Faucet (`1 ETH → 100 lREACT`, `< 5 ETH/tx`) | Base Sepolia / Eth Sepolia | `84532` / `11155111` | `0x2afaFD298b23b62760711756088F75B7409f5967` / `0x9b9BB25f1A81078C544C829c5EB7822d747Cf434` |

### Testnet Sepolia Funding Bridge Record
To fund Ethereum Sepolia gas for deploying and funding `TreasureVault [1]`, `0.05 Base Sepolia ETH` was bridged via the **Relay Testnets API** (`RelayDepository` `0x5feab8db4534f9f7e2669bb260c57a01ad1c12e3`, script [`scripts/bridge-relay-sepolia.mjs`](./scripts/bridge-relay-sepolia.mjs)):
- **Source Tx (Base Sepolia, `0.05 ETH`):** [`0x9cb775ddcf10c615f95dccf76e6d85cab46a7f1cfdeb1c7a35d65317a44b9ef1`](https://sepolia.basescan.org/tx/0x9cb775ddcf10c615f95dccf76e6d85cab46a7f1cfdeb1c7a35d65317a44b9ef1)
- **Destination Fill Tx (Ethereum Sepolia, `0.03498751 ETH`):** [`0x707879871f20f03fc138daf1e0ee707d6fc9e9d30a677d80c5b784a45f31dd21`](https://sepolia.etherscan.io/tx/0x707879871f20f03fc138daf1e0ee707d6fc9e9d30a677d80c5b784a45f31dd21)

---

## Live End-to-End Full Loop (Round #2 — Verified On-Chain)

Completed `2026-11-30T04:27:35Z` (full trace saved in [`deployments/testnet-loop.json`](./deployments/testnet-loop.json)):
- **Winning Chain:** `[0] Base Sepolia (84532)` · **Reactive Loop Latency:** `~2 seconds` (`RoundClosed` → Lasna `react()` → destination + settle callbacks)
- **One-Time Stealth Treasure Address:** [`0xca3f4B07f5DA96010BE34f74e06efe4B3A521198`](https://sepolia.basescan.org/address/0xca3f4B07f5DA96010BE34f74e06efe4B3A521198) (`0.00001 ETH` stealth beacon landed)
- **4 Distinct Unlinkable Wallets for Winner:**
  - Depositor: `0xE2b39882b20FaA61B333989BA8ce4E4c9669bD5b`
  - ZK Proof Relayer: `0xC24d3f3d0487355eD9f1200d754a127D1Fa2468c`
  - Revealer: `0x1bEf78D84221Ba78A7747773746bdC15F0666F44`
  - Payout Recipient: `0x83307A185f3e7798B2cAF4F5DE6aec37Aca6BD30` (`+0.001 ETH`)

### Live Full-Loop Transaction Table

| Step | Action | Network | Tx Hash & Explorer Link | Notes |
| --- | --- | --- | --- | --- |
| 1 | `openRound` | Base Sepolia (`84532`) | [`0xd0547a3d...ef9486f8`](https://sepolia.basescan.org/tx/0xd0547a3d73384b78e3c7f2624292fc5f5db27f0760da464d9a7cc433ef9486f8) | Opens Round #2 (ZK mode enabled, 2 active chains) |
| 2a | `joinRound` (Player 0) | Base Sepolia (`84532`) | [`0x351cf766...cab49db5`](https://sepolia.basescan.org/tx/0x351cf766d419f45a4fd1b9ecb5b2d7ce8ee4707cb7aa2bfd54f10456cab49db5) | `0.0005 ETH` + Semaphore commitment from `0xE2b3...bD5b` |
| 2b | `joinRound` (Player 1) | Base Sepolia (`84532`) | [`0x21f0a3f6...eae6fb65`](https://sepolia.basescan.org/tx/0x21f0a3f668760015596628e97b90c175b00a60f8e7cd4189226b5112eae6fb65) | `0.0005 ETH` + Semaphore commitment from `0xE1b9...5697` |
| 3a | `submitSealedBet` (Winner) | Base Sepolia (`84532`) | [`0xdf64ba36...c913762`](https://sepolia.basescan.org/tx/0xdf64ba365ff63b8c89beed37097ff7bca721061ce8ecf0e4787eeda85c913762) | Real Groth16 proof via relayer `0xC24d...468c` (`491ms`, `344,850` gas) |
| 3b | `submitSealedBet` (Player 1) | Base Sepolia (`84532`) | [`0xd1ff0f3a...38328f0`](https://sepolia.basescan.org/tx/0xd1ff0f3a687a6d7870875573e05345b368ffb9bf50e1d26b9b9f236bc38328f0) | Real Groth16 proof via relayer `0xC24d...468c` (`199ms`, `327,786` gas) |
| 4 | `closeRound` (**Origin `RoundClosed`**) | Base Sepolia (`84532`) | [`0x65fa1d9a...99949c7e`](https://sepolia.basescan.org/tx/0x65fa1d9a8fa2867e482165508413d2fded8c420150d0a8994acff01999949c7e) | Emits `RoundClosed(2, seed, ...)` |
| 5 | **`ChainSeekReactive.react()`** | Reactive Lasna (`5318007`) | [`0xa111dc1b...1a19e4bb`](https://lasna.reactscan.net/tx/0xa111dc1b935a1fb5d3f18ece027d330779aa7c9fa38a085f36cbd5f41a19e4bb) | Autonomous Omni reaction dispatching `landTreasure` + `settleRound` |
| 6a | **`TreasureVault.landTreasure()`** callback | Base Sepolia (`84532`) | [`0x81921f6a...b4d4c1b8`](https://sepolia.basescan.org/tx/0x81921f6a018e1ea47ebb0f41a15fdc995e8b610e143593705f1d35c6b4d4c1b8) | Drops `0.00001 ETH` beacon to stealth `0xca3f...1198` |
| 6b | **`ChainSeekGame.settleRound()`** callback | Base Sepolia (`84532`) | [`0xe079a464...bacd1a7b`](https://sepolia.basescan.org/tx/0xe079a46479e3da4f8268d1b6ee4d05f2dc4d55b56e817e4eb3fc21c8bacd1a7b) | Settles Round #2, starts timestamp reveal window |
| 7 | `revealWinningBet` | Base Sepolia (`84532`) | [`0x4392b6ad...57dcfd08`](https://sepolia.basescan.org/tx/0x4392b6ad2b90478d0aba46ea059bb533549c355fa83c815ddcb879fb57dcfd08) | Submitted by unrelated revealer `0x1bEf...6F44` |
| 8 | `finalizeRound` | Base Sepolia (`84532`) | [`0xae651d2f...1a9e9026`](https://sepolia.basescan.org/tx/0xae651d2fab4694634bcf64d491d508b602ccdb66a8a7ab1cf498cc1b1a9e9026) | Locks winner count & computes payout share |
| 9 | `claimPayout` | Base Sepolia (`84532`) | [`0x0bb7548b...3c5c3edb5`](https://sepolia.basescan.org/tx/0x0bb7548b6aff60d02b2b90d69421abb1fd10c90c6046dd4d246f38f3c5c3edb5) | Pays `+0.001 ETH` to fresh `0x8330...BD30` |

---

## Interactive Web UI — Multi-Page App (Three Animated Themes)

The ChainSeek frontend (`https://chainseek.vercel.app`) is a path-routed multi-page React + Vite app with a slim sticky header, Live/Sandbox toggle, wallet connect, shared game state, and an always-visible theme switcher persisted in `localStorage` under `chainseek_theme`. Every public page stays minimal and scannable while long-form protocol copy lives in `/docs`:

| Route | Purpose |
| --- | --- |
| `/` | Quiet minimal landing hero, live round stats strip, and 3 quick tiles linking to docs |
| `/play` | Step-by-step Play Arena (`Connect → Join → Bet → Claim`, `RoundTimeline`, and `PlayConsole`) |
| `/proof` | Compact Round #2 on-chain evidence table with explorer links |
| `/docs` | Documentation overview, lore, and section TOC (sticky sidebar + mobile nav) |
| `/docs/how-it-works` | Detailed four-beat walkthrough (Join → Seal → Throw → Claim) |
| `/docs/privacy` | Semaphore v4 Groth16 proving, nullifiers, unlinkable payouts, commit-reveal fallback, and honest limits |
| `/docs/chains` | Chain roles and explorer reference (Base Sepolia, Ethereum Sepolia, Reactive Lasna oracle) |
| `/docs/contracts` | Live testnet contract addresses, canonical infra, and full Round #2 Proof of Loop breakdown |
| `/docs/faq` | Short practical Q&A (testnets, sealed bets, losing picks, Sandbox vs Live) |
| `/chains` | Redirects (`replace`) → `/docs/chains` |
| `/how-it-works` | Redirects (`replace`) → `/docs/how-it-works` |
| `*` | Minimal themed 404 page with links to `/`, `/play`, and `/docs` |

Three switchable themes across every route (including `/docs` and 404, animated with Motion `AnimatePresence`, magnetic cursor, and `prefers-reduced-motion` support):

1. **Sonar Abyss (Default):** Deep-sea bathymetric sonar sweep across ocean bearings and the Reactive Lasna oracle hub, paired with cyan/emerald telemetry and bioluminescent typography.
2. **Paper Heist:** Midnight architectural blueprint grid with a rotating sketched vault dial, crimson wax-seal ZK envelope, dashed heist trajectory, and chalk-gold serif accents.
3. **Signal Static:** Full-bleed CRT broadcast atmosphere with procedural phosphor snow, live dual-chain carrier waveforms, subtle scanlines, and phosphor-green typography.

| Home (`/`) | Play (`/play`) |
| :---: | :---: |
| ![Home](./docs/chainseek-v5-home.png) | ![Play](./docs/chainseek-v5-play.png) |

| Docs (`/docs`) | Proof (`/proof`) |
| :---: | :---: |
| ![Docs](./docs/chainseek-v5-docs.png) | ![Proof](./docs/chainseek-v5-proof.png) |

| Sonar Abyss | Paper Heist | Signal Static |
| :---: | :---: | :---: |
| ![Sonar Abyss](./docs/chainseek-v3-sonar.png) | ![Paper Heist](./docs/chainseek-v3-heist.png) | ![Signal Static](./docs/chainseek-v3-static.png) |

---

## Privacy Model & Honest Limits

### Phase 1 — Full ZK Achieved (Semaphore v4 Groth16)
- **Unlinkable deposit → pick → payout:**
  - `joinRound` links only `depositWallet ↔ identityCommitment` with a uniform `0.0005 ETH` stake.
  - `submitSealedBet` is callable by any relayer with a real BN254 Groth16 proof (`@semaphore-protocol/proof` v4) proving group membership without revealing which identity bet, using `scope = roundId` for nullifier uniqueness and `message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) >> 8` (248-bit BN254-safe sealed commitment).
  - `revealWinningBet` and `claimPayout` are callable by anyone; only winners reveal, so losing picks remain hidden permanently.
- **Built-in Phase 2 Fallback (Config Switch, Not a Rewrite):**
  - `ChainSeekGame.openRoundWithMode(..., zkMode = false)` switches any round to commit-reveal (`submitCommitBet`) sharing the exact same sealed-message, settlement, stealth treasure, reveal, split, and rollover pipeline.

### Honest Privacy & Randomness Limits
1. **Anonymity set size:** Semaphore v4 privacy is bounded by the number of distinct depositors in that round's group. In a 2–3 player demo round, timing correlation between `joinRound` and `submitSealedBet` can narrow suspects unless players join early and relay later.
2. **Gas payer metadata:** While any third-party relayer can submit `submitSealedBet`, `revealWinningBet`, and `claimPayout`, a player who self-submits from their deposit EOA voluntarily breaks unlinkability.
3. **Randomness bias:** `blockhash(targetBlock) ^ roundSalt` is transparent, verifiable, and requires no oracle, but a sequencer/validator controlling `targetBlock` could theoretically withhold a block for 1-bit grinding on high-value pots. Appropriate for low-stakes testnet games; production high-stakes deployments should pair with VRF/drand.

---

## How to Run

### Prerequisites
- [Foundry](https://book.getfoundry.sh/) (`forge`, `anvil`, `cast`)
- Node.js 20+

### 1. Install dependencies & run Foundry unit + real Semaphore v4 Groth16 tests
```bash
npm install
cd contracts
forge install Reactive-Network/reactive-lib-omni --no-git
forge test -vv
```
This runs **9/9 tests**, including `ChainSeekRealZKTest` which deploys the real `SemaphoreVerifier` + `PoseidonT3` + `Semaphore` contracts and verifies real BN254 Groth16 proofs on-chain.

### 2. Run the one-command local end-to-end Anvil demo
```bash
npm run demo:local
```

### 3. Deploy & run a fresh live testnet loop (Base Sepolia + Ethereum Sepolia + Reactive Lasna)
1. Fund a fresh testnet wallet with Base Sepolia ETH and Ethereum Sepolia ETH (or bridge `<= 0.05` Base Sepolia ETH to Ethereum Sepolia via `node scripts/bridge-relay-sepolia.mjs 0.05`).
2. Convert `0.05–0.15 ETH` to lREACT on Reactive Lasna:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/fund-lreact.mjs --chain base --amount 0.05
   ```
3. Deploy all contracts in Reactive Omni's 4-step order & fund callback reserves:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env npm run deploy:testnet
   ```
4. Execute one full live cross-chain ZK loop (prints all explorer links):
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env npm run demo:testnet
   ```

### 4. Run the Web UI locally
```bash
cd web
npm install
npm run dev
```

---

## Appendix: Local Anvil End-to-End Trace

Executed via `npm run demo:local` (full trace saved in [`deployments/local-demo-run.json`](./deployments/local-demo-run.json)).

<details>
<summary>Local Anvil Contract Addresses & Round #1 Trace (3 players, real Groth16)</summary>

| Contract | Local Anvil Address |
| --- | --- |
| `PoseidonT3` | `0x5fbdb2315678afecb367f032d93f642f64180aa3` |
| `SemaphoreVerifier` (Groth16 BN254) | `0xe7f1725e7734ce288f8367e1bb143e90bb3f0512` |
| `Semaphore` v4 | `0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0` |
| `MockSystemContract` (Omni System) | `0x8888888888888888888888888888888888888888` |
| `ChainSeekReactive` (Lasna RSC) | `0xcf7ed3acca5a467e9e704c703e8d87f634fb0fc9` |
| `ChainSeekGame` (Origin) | `0xdc64a140aa3e981100a9beca4e685f962f0cf6c9` |
| `TreasureVault [0]` (Base Sepolia) | `0x5fc8d32690cc91d4c39d9d3abcbd16989f875707` |
| `TreasureVault [1]` (Ethereum Sepolia) | `0xa513e6e4b8f2a923d98304ec87f64353c4d5c853` |
| `TreasureVault [2]` (Reactive Lasna) | `0x8a791620dd6260079bf849dc5567adc3f2fdc318` |

Round #1 key local trace hashes (Winner: Carol on Reactive Lasna `5318007`):
- `openRound`: `0xfa242c35323967201b2a7cfbfe478a6c46e252b7589125d7ebd3c889f0260e6b`
- `closeRound`: `0x121d1201722da94b54ac2e49ab5964a56f099232660a1f63ff865345c79911e7`
- `ChainSeekReactive.react()`: `0x3296a1b1b2227a2d31adeebe3e1d2a37c1b52a0df13f5d379ac776812fb5f231`
- `TreasureVault.landTreasure()`: `0x89ddc4902a5b318894b85f4292e565c03af3c8f2b1feaeb5a9ad39a868565df6`
- `ChainSeekGame.settleRound()`: `0x6f18f527abe2649122d7405b6892446c42de6648ec7c3a671ecffeea27fafe8c`
- `claimPayout`: `0x541c9195af34c277d2695feb28120505e1d9210eecd9c7551e833cd2d17ffbd3`

</details>

---

## License

MIT — see [`LICENSE`](./LICENSE).
