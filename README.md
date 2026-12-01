# ChainSeek

> **Anonymous Cross-Chain Hide-and-Seek Betting powered by Semaphore v4 Zero-Knowledge Proofs and Reactive Network Omni**

Built during the **Reactive Omni Buildathon (Nov–Dec 2026)** · Track: **Set It and Forget It** (Track ID `4789`).

- **Live Web UI:** https://chainseek.vercel.app *(real in-browser Semaphore v4 Groth16 WASM prover + live Base Sepolia mode)*
- **ZK Privacy Level Achieved:** **Phase 1 — Full ZK (Semaphore v4 Groth16)** verified live on Base Sepolia + built-in Phase 2 commit-reveal config toggle (`openRoundWithMode(..., zkMode = false)`)

> **TESTNET ONLY DISCLAIMER:** ChainSeek is an experimental hackathon prototype designed strictly for **free testnets** (Base Sepolia, Ethereum Sepolia, Unichain Sepolia, Reactive Lasna). A mainnet *plan* lives at [`/docs/mainnet`](https://chainseek.vercel.app/docs/mainnet); nothing is deployed on mainnet. Never deploy with or send real mainnet funds.

---

## Network Topology

- **Reactive Smart Contract (RSC) Host:** **Reactive Lasna Testnet (`5318007`)** — hosts `ChainSeekReactive` subscribing to `RoundClosed` via the Omni System Contract (`0x8888888888888888888888888888888888888888`) and dispatching autonomous callbacks. Reactive Lasna is the oracle host only, not a betting destination.
- **Origin & Game Chain:** **Base Sepolia (`84532`)** — hosts `ChainSeekGame` (`defaultNumChains = 3`, integrated with canonical Semaphore v4 Groth16 on-chain verifier) and emits `RoundClosed`.
- **Treasure Destinations (exactly 3 playable chains — every testnet destination on [Reactive's list](https://dev.reactive.network/origins-and-destinations) except Lasna itself):**
  - `[0]` **Base Sepolia (`84532`)** — `TreasureVault [0]`
  - `[1]` **Ethereum Sepolia (`11155111`)** — `TreasureVault [1]`
  - `[2]` **Unichain Sepolia (`1301`)** — `TreasureVault [2]`
  - The RSC picks `seed % 3`, so every round lands on a chain a player can bet on.
- **Gasless relayer:** `POST /api/relay` (Vercel serverless, server-side key) sends `submitSealedBet`, `revealWinningBet`, and `claimPayout` from relayer [`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`](https://sepolia.basescan.org/address/0x7B4562454cfecD2AA92AC45636CFDdf04f168E55), so those hops never come from the joining wallet.

---

## What It Is

**ChainSeek** turns multi-chain event-driven automation into an autonomous, zero-knowledge hide-and-seek game:

1. **Players anonymously join** a round on **Base Sepolia** by depositing a uniform denomination (`0.0005 ETH`) alongside a **Semaphore v4** identity commitment (`ChainSeekGame.joinRound`).
2. **Players submit hidden sealed guesses** through the gasless relayer (or any fresh wallet) via a **real Semaphore v4 Groth16 ZK proof** (`scope = roundId`, `message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) >> 8`). Nullifiers prevent double-betting while keeping the deposit wallet, chain pick, and payout wallet cryptographically unlinkable on-chain.
3. **Round closes** after a pre-committed future block (`targetBlock = block.number + K`), emitting `RoundClosed(roundId, seed = blockhash(targetBlock) ^ roundSalt, ...)`.
4. **Reactive Smart Contract (`ChainSeekReactive`) on Reactive Lasna** reacts autonomously via the **Reactive Omni API** (`AbstractReactive`, `SYSTEM.subscribe`, `SYSTEM.requestCallbackV_1_0` against `0x8888888888888888888888888888888888888888`), derives the winning destination chain (`winningIdx = seed % 3`) and a fresh one-time stealth address, and dispatches **two cross-chain callbacks**:
   - `TreasureVault.landTreasure(...)` on the winning destination chain (**Base Sepolia**, **Ethereum Sepolia**, or **Unichain Sepolia**), dropping a `0.00001 ETH` treasure beacon to the one-time stealth address.
   - `ChainSeekGame.settleRound(...)` back on **Base Sepolia**, recording the winning chain and starting a timestamp-based reveal window.
5. **Winners reveal & claim** via the gasless relayer (or any fresh address) to their chosen unlinkable `recipient`. Correct guessers split the pot equally; if nobody wins or reveals, the entire pot automatically rolls over into the next round.

---

## Architecture

```mermaid
flowchart LR
    subgraph Origin["Origin: Base Sepolia (84532)"]
        Player["Player / Gasless Relayer"]
        Sem["Semaphore v4\n0x8A1fd1...693D"]
        Game["ChainSeekGame (v2)\n0xaad142...02f8"]
        ProxyBase["Callback Proxy\n0x476F...3585"]
    end

    subgraph Lasna["RSC Host: Reactive Lasna (5318007)"]
        Sys["Omni System Contract\n0x8888...8888"]
        RSC["ChainSeekReactive (v2)\n0xf91589...b867"]
    end

    subgraph Dest["Treasure Destinations (3 Playable Chains)"]
        VaultBase["TreasureVault [0]\nBase Sepolia (84532)\n0x5ba548...39e7"]
        VaultEth["TreasureVault [1]\nEthereum Sepolia (11155111)\n0x6673c5...f04b"]
        VaultUni["TreasureVault [2]\nUnichain Sepolia (1301)\n0x1d9536...278b"]
        Stealth["One-Time Stealth\nTreasure Address"]
    end

    Player -->|"1. joinRound (commitment)"| Game
    Player -->|"2. submitSealedBet (Groth16 proof)"| Game
    Game <-->|"addMember / validateProof"| Sem
    Game -->|"3. emit RoundClosed(roundId, seed)"| Sys
    Sys -->|"4. react(LogRecord)"| RSC
    RSC -->|"5a. requestCallbackV_1_0\nlandTreasure()"| Sys
    RSC -->|"5b. requestCallbackV_1_0\nsettleRound()"| Sys
    Sys -->|"6a. Authenticated Callback (500k)"| VaultBase
    Sys -->|"6a. Authenticated Callback (850k)"| VaultEth
    Sys -->|"6a. Authenticated Callback (500k)"| VaultUni
    VaultBase -.-> Stealth
    VaultEth -.-> Stealth
    VaultUni -.-> Stealth
    Sys -->|"6b. Authenticated Callback (500k)"| ProxyBase
    ProxyBase -->|"settleRound(rsc, ...)"| Game
    Player -->|"7. revealWinningBet + claimPayout\n(via relayer)"| Game
```

### Reactive Omni Security & Design Highlights
- **Omni API only** (no legacy `vmOnly` / `emit Callback` / `0x000...fffFfF`): inherits `AbstractReactive` + `AbstractCallback` from [`Reactive-Network/reactive-lib-omni`](https://github.com/Reactive-Network/reactive-lib-omni).
- **Double callback authentication:** both `ChainSeekGame.settleRound` and `TreasureVault.landTreasure` enforce `onlyServiceProvider` (verifying `msg.sender == callbackProxy`) AND `onlyCallbackSender(reactiveSender_)` (verifying the proxy-injected first 160-bit argument equals the Lasna RSC address).
- **Configurable per-chain callback gas & single-slot vault storage:** `ChainSeekReactive` supports owner-settable per-destination gas limits (`setTreasureGasLimit`, `setSettleGasLimit`, bounded `100,000`–`900,000`) and in-place vault replacement (`updateDestination`). `TreasureVault` packs each landing into a single storage slot (`stealthRecipient`, `timestamp`, `blockNumber`, `landed`, `bountyPaid`), cutting Ethereum Sepolia's `landTreasure` gas well inside its `850,000` callback limit.
- **Base Sepolia 200ms block safety:** `revealDeadline` uses `block.timestamp` rather than block counts, and `retargetRound` prevents stuck rounds if the 256-block `blockhash` window elapses before `closeRound`.

---

## Live Testnet Deployment (v2 — Verified On-Chain)

Deployed `2026-12-01T00:32:05Z` from testnet deployer [`0x1B3A608e0C2b5D6EaE7eddF566EF4bB487baD78d`](https://sepolia.basescan.org/address/0x1B3A608e0C2b5D6EaE7eddF566EF4bB487baD78d) (full deployment manifest including funding txs and superseded v1 addresses in [`deployments/testnet.json`](./deployments/testnet.json)).

### Deployed Contract Addresses (v2)

| Role | Network (Chain ID) | Contract | Address | Deploy / Config Tx |
| --- | --- | --- | --- | --- |
| **RSC Host** | Reactive Lasna (`5318007`) | `ChainSeekReactive` | [`0xf9158925ceea7480f353c67811ba8a0cb4bfb867`](https://lasna.reactscan.net/address/0xf9158925ceea7480f353c67811ba8a0cb4bfb867) | [Deploy](https://lasna.reactscan.net/tx/0x8940109db3dbfeac6fc04c1320e6ff5249a3693265c91eb77334d260dde8cc58) · [Reserve 0.6 lREACT](https://lasna.reactscan.net/tx/0x29d17ae169dfce8a7655e2a31ec87c5aa16a5e764f7b8217727c55f908f18d75) · [Subscribe (3 dest)](https://lasna.reactscan.net/tx/0xf5027eacdb0cb4c9d8028134b717b0ca9fdd6cc33c1b16f259398d66b5087e13) |
| **Origin Game** | Base Sepolia (`84532`) | `ChainSeekGame` (`defaultNumChains = 3`) | [`0xaad1425609b9c36c4886deeef90461ed056c02f8`](https://sepolia.basescan.org/address/0xaad1425609b9c36c4886deeef90461ed056c02f8) | [Deploy](https://sepolia.basescan.org/tx/0x38b1d1b090ab15bc1223c1dd25d58c6ea8fbd366f60afd87b201a2d86977cf2a) · [depositTo 0.005 ETH](https://sepolia.basescan.org/tx/0x78077dc0f1d2373882bf68b0f3a11a0aa55af3d6259a73b2808d42db9e6e696b) |
| **Destination `[0]`** | Base Sepolia (`84532`) | `TreasureVault [0]` | [`0x5ba5481a104ac0d5a482294f02ff066e273b39e7`](https://sepolia.basescan.org/address/0x5ba5481a104ac0d5a482294f02ff066e273b39e7) | [Deploy](https://sepolia.basescan.org/tx/0xed81a1c4295437665ceff40f6765771e63cb171057062651a753ca63508c442b) · [depositTo 0.004 ETH](https://sepolia.basescan.org/tx/0x2dd30111e6cf9be807a144af93d9f94a48402388bbab25f886b9b05d679c5cd6) |
| **Destination `[1]`** | Ethereum Sepolia (`11155111`) | `TreasureVault [1]` | [`0x6673c5c6e68ebabaaa3d7d5b353bced27367f04b`](https://sepolia.etherscan.io/address/0x6673c5c6e68ebabaaa3d7d5b353bced27367f04b) | [Deploy](https://sepolia.etherscan.io/tx/0x5b9466de29513eca88652906c674bc4fca067b401c2b1606c421a28d6bfa2f3f) · [depositTo 0.002 ETH](https://sepolia.etherscan.io/tx/0x4ff510d459c34ac73e1e4c5703a647000e4f6afd7f0fa1f94b990709373ba2d7) · [setTreasureGasLimit 850k](https://lasna.reactscan.net/tx/0xcb94c2abc0cb6ff87d571881a8fcbccfbd6dd9eb8e7e273f2e5393f80499993b) |
| **Destination `[2]`** | Unichain Sepolia (`1301`) | `TreasureVault [2]`\* | [`0x1d953612419e91f171b84ec3e211733b70b8278b`](https://sepolia.uniscan.xyz/address/0x1d953612419e91f171b84ec3e211733b70b8278b) | [Deploy](https://sepolia.uniscan.xyz/tx/0x2c80d832eb6383dad5795c72275eb0b788a1b70e1639afe887456c4257a9f74f) · [depositTo 0.003 ETH](https://sepolia.uniscan.xyz/tx/0xab9548a954c1d12fb9e4e381b7bb1295fb8b7f0d94247a6d9874b0c7c22dc322) |
| **Gasless Relayer (EOA)** | Base Sepolia (`84532`) | `web/api/relay.ts` | [`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`](https://sepolia.basescan.org/address/0x7B4562454cfecD2AA92AC45636CFDdf04f168E55) | [Funding 0.01 ETH](https://sepolia.basescan.org/tx/0x50f446e3700070f9a432747a4962d99b98f27d0c44b07765d9666a3798e36b0f) |

\* *Note:* `0x1d953612419e91f171b84ec3e211733b70b8278b` on **Unichain Sepolia (`1301`)** happens to match the hex address of the superseded v1 **Ethereum Sepolia (`11155111`)** vault because `CREATE` is nonce-based. Always check the chain ID / explorer (`sepolia.uniscan.xyz` for v2 Unichain `1301`).

### Callback Gas Limits (On-Chain, Owner-Settable)

| Callback | Chain ID | Requested Gas | `eth_estimateGas` (from proxy) | Observed Live Gas Used |
| --- | --- | --- | --- | --- |
| Base Sepolia `landTreasure` | `84532` | `500,000` | `91,132` | `129,587` (v2 Round #1) |
| Ethereum Sepolia `landTreasure` | `11155111` | `850,000` | `344,582` | `390,607` (v2 Rounds #2 & #3) |
| Unichain Sepolia `landTreasure` | `1301` | `500,000` | `91,132` | — *(not yet rolled)* |
| Base Sepolia `settleRound` | `84532` | `500,000` | — | `162,914` (v2 Round #3) |

### Canonical Infrastructure Used

| Role | Network | Chain ID | Address |
| --- | --- | --- | --- |
| Reactive Omni System Contract | Reactive Lasna | `5318007` | `0x8888888888888888888888888888888888888888` |
| Reactive Callback Proxy | Base Sepolia | `84532` | `0x476F44b11F5C942c58f4c8E3d0300E5710743585` |
| Reactive Callback Proxy | Ethereum Sepolia | `11155111` | `0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4` |
| Reactive Callback Proxy | Unichain Sepolia | `1301` | `0x775c9B990ADe401060B78D0e98684eEf8d2466C1` |
| Semaphore v4 (`Semaphore`) | Base Sepolia | `84532` | `0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D` |
| Semaphore v4 (`SemaphoreVerifier` / `PoseidonT3`) | Base Sepolia | `84532` | `0x4DeC9E3784EcC1eE002001BfE91deEf4A48931f8` / `0xB43122Ecb241DD50062641f089876679fd06599a` |
| Official lREACT Faucet (`1 ETH → 100 lREACT`, `< 5 ETH/tx`) | Base Sepolia / Eth Sepolia | `84532` / `11155111` | `0x2afaFD298b23b62760711756088F75B7409f5967` / `0x9b9BB25f1A81078C544C829c5EB7822d747Cf434` |

### Testnet Sepolia Funding Bridge Record
To fund Ethereum Sepolia gas for deploying and funding `TreasureVault [1]`, `0.05 Base Sepolia ETH` was bridged via the **Relay Testnets API** (`RelayDepository` `0x5feab8db4534f9f7e2669bb260c57a01ad1c12e3`, script [`scripts/bridge-relay-sepolia.mjs`](./scripts/bridge-relay-sepolia.mjs)):
- **Source Tx (Base Sepolia, `0.05 ETH`):** [`0x9cb775ddcf10c615f95dccf76e6d85cab46a7f1cfdeb1c7a35d65317a44b9ef1`](https://sepolia.basescan.org/tx/0x9cb775ddcf10c615f95dccf76e6d85cab46a7f1cfdeb1c7a35d65317a44b9ef1)
- **Destination Fill Tx (Ethereum Sepolia, `0.03498751 ETH`):** [`0x707879871f20f03fc138daf1e0ee707d6fc9e9d30a677d80c5b784a45f31dd21`](https://sepolia.etherscan.io/tx/0x707879871f20f03fc138daf1e0ee707d6fc9e9d30a677d80c5b784a45f31dd21)

Unichain Sepolia funding (Relay testnets does not support chain `1301`, so it went via Ethereum Sepolia and the canonical OP Stack bridge, [`scripts/bridge-unichain-native.mjs`](./scripts/bridge-unichain-native.mjs)):
- **Base Sepolia → Ethereum Sepolia, 0.03 ETH (Relay):** [source](https://sepolia.basescan.org/tx/0xd4df2c8da6f5af288dfac6a155d6df5c4031a6fadae918fa911c8171feaaf442) · [fill](https://sepolia.etherscan.io/tx/0x3e273f9b68f3e3f9ee550d1d2a8291dcdf42906847da149c918da8a898d99666)
- **Ethereum Sepolia → Unichain Sepolia, 0.025 ETH (L1StandardBridge `0xea58fcA6849d79EAd1f26608855c2D6407d54Ce2`):** [L1 deposit](https://sepolia.etherscan.io/tx/0xb60c87bb583a9abd8a301f4baf81b884a50ebbe2879e9a14c5598073ccebc5a7) · [L2 credit](https://sepolia.uniscan.xyz/tx/0x8c5d86cc00a45786221381b37bb18babfe989a2632899072837af99104b46441)

---

## Latest Clean Live Loops (v2 Game `0xaad14256…02f8`, Gasless Relayer)

Three consecutive full relayed rounds ran on the v2 3-chain game through the **production** relayer `https://chainseek.vercel.app/api/relay` (`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`). **Every Reactive callback (`landTreasure` and `settleRound`) succeeded with zero OOG and zero `CallbackFailure`** (full traces in [`deployments/testnet-loop.json`](./deployments/testnet-loop.json)):

- **v2 Round #1 (`v2-1`):** landed on `[0] Base Sepolia (84532)` · `~2s` loop latency · `landTreasure` succeeded ([`0x75cbe989…fa201739`](https://sepolia.basescan.org/tx/0x75cbe98929f1e4f5a441da18736570c1f93a49576731e34bd97df736fa201739), `129,587` gas, `0.00001 ETH` stealth beacon landed) · `+0.0015 ETH` claimed via relayer.
- **v2 Round #2 (`v2-2`):** landed on `[1] Ethereum Sepolia (11155111)` · `~1s` loop latency · `landTreasure` succeeded ([`0xbf889ad9…93abddb3e`](https://sepolia.etherscan.io/tx/0xbf889ad98026a12bac9ee33f45de30089701f6d6c8bc31f34bf841093abddb3e), `390,607` gas, `0.00001 ETH` stealth beacon landed) · `+0.0015 ETH` claimed via relayer.
- **v2 Round #3 (`v2-3`, featured on `/proof`):** landed on `[1] Ethereum Sepolia (11155111)` · `~1s` loop latency · `landTreasure` succeeded ([`0xa067d118…77de4fe2`](https://sepolia.etherscan.io/tx/0xa067d11883b9c34e9ec94a8b523d0b83509b44d11a9eba95491eb26677de4fe2), `390,607` gas, `0.00001 ETH` stealth beacon landed) · `+0.0015 ETH` claimed via relayer.
- *Unichain Sepolia (`1301`)* did not roll during these 3 rounds (`seed % 3` rolled `0, 1, 1`); its v2 vault (`0x1d953612419e91f171b84ec3e211733b70b8278b` on chain `1301`) is registered at index `[2]`, funded (`0.003 + 0.0005 ETH`), and estimates `91,132` gas against its `500,000` limit.

### Featured Clean Round: v2 Round #3 (`2026-12-01T00:48:36Z`)

- **Game / RSC:** `0xaad1425609b9c36c4886deeef90461ed056c02f8` (Base Sepolia `84532`) / `0xf9158925ceea7480f353c67811ba8a0cb4bfb867` (Reactive Lasna `5318007`)
- **Winning chain:** `[1] Ethereum Sepolia (11155111)` · `numChains = 3` · settle latency `~1s`
- **One-time stealth treasure address:** [`0xb9F4a4c16cdc35E84Ac49D7F268FB1385bcC8a7f`](https://sepolia.etherscan.io/address/0xb9F4a4c16cdc35E84Ac49D7F268FB1385bcC8a7f) (`0.00001 ETH` beacon landed)
- **Winner payout:** `+0.0015 ETH` to fresh recipient [`0x7e3048fD97F5c293ab89C37E5eC56a302db835AF`](https://sepolia.basescan.org/address/0x7e3048fD97F5c293ab89C37E5eC56a302db835AF)

| Step | Action | Network | Tx | `from` | Sender |
| --- | --- | --- | --- | --- | --- |
| 01 | `openRound` | Base Sepolia (`84532`) | [`0x7fdf9eac…3aebd6f98`](https://sepolia.basescan.org/tx/0x7fdf9eaca51609181bfc62a576b3ab9572d39c4098ab4d30f7723473aebd6f98) | `0x1b3a…d78d` | owner |
| 02a | `joinRound` (pick `[0]` Base) | Base Sepolia (`84532`) | [`0x4ba99d18…fccf2741`](https://sepolia.basescan.org/tx/0x4ba99d180c2421de1b3ea66309f11b1c3997e3ed9c21f7e9ecf7fd94fccf2741) | `0x4a8a…cc66` | player wallet |
| 02b | `joinRound` (pick `[1]` Eth) | Base Sepolia (`84532`) | [`0x84941054…e8af4feb`](https://sepolia.basescan.org/tx/0x8494105431626394e7e780d2b13345929954a0417a5df295d657fd1be8af4feb) | `0x503a…1cd4` | player wallet |
| 02c | `joinRound` (pick `[2]` Uni) | Base Sepolia (`84532`) | [`0x81458dc8…8845c69a2`](https://sepolia.basescan.org/tx/0x81458dc8a294ec4a8af8793b956f4abdef905f45c2fc53a82c059578845c69a2) | `0xe2c2…fa5e` | player wallet |
| 03a | `submitSealedBet` (`344,874` gas) | Base Sepolia (`84532`) | [`0xd940e945…cd8feece`](https://sepolia.basescan.org/tx/0xd940e945e5a96bcbf45f6a9b77d478df35688327c1836ba2499eefcbcd8feece) | `0x7b45…8e55` | **relayer** |
| 03b | `submitSealedBet` (`327,762` gas) | Base Sepolia (`84532`) | [`0xfe71fcb8…fc521ca3`](https://sepolia.basescan.org/tx/0xfe71fcb810a5f5e3639e093ae520fd766544387bb580dd7271d99100fc521ca3) | `0x7b45…8e55` | **relayer** |
| 03c | `submitSealedBet` (`327,750` gas) | Base Sepolia (`84532`) | [`0x7f02410d…de3d902`](https://sepolia.basescan.org/tx/0x7f02410d9422fc9a4dcaa4f09e48aa97bda2407cee2355b2e48ac947ade3d902) | `0x7b45…8e55` | **relayer** |
| 04 | `closeRound` (`RoundClosed`) | Base Sepolia (`84532`) | [`0x86116214…2f5c461f`](https://sepolia.basescan.org/tx/0x86116214f2430fdcb262c233347475d315f6f8b0f449406af92dcd912f5c461f) | `0x1b3a…d78d` | owner |
| 05 | `ChainSeekReactive.react()` | Reactive Lasna (`5318007`) | [`0x37a82362…66b52293`](https://lasna.reactscan.net/tx/0x37a82362b0d2bf1aaee4f823c16eb2d046d7efc90f2755c625a13ff966b52293) | — | Reactive |
| 06a | `TreasureVault.landTreasure()` | Ethereum Sepolia (`11155111`) | [`0xa067d118…77de4fe2`](https://sepolia.etherscan.io/tx/0xa067d11883b9c34e9ec94a8b523d0b83509b44d11a9eba95491eb26677de4fe2) | — | Reactive (`status 0x1`, `0.00001 ETH` beacon) |
| 06b | `ChainSeekGame.settleRound()` | Base Sepolia (`84532`) | [`0x4ac6049d…5de4e930`](https://sepolia.basescan.org/tx/0x4ac6049d1a4eaa187c4b5a31c955fccc5512dcf4764a63f5d789a2885de4e930) | — | Reactive (`status 0x1`) |
| 07 | `revealWinningBet` | Base Sepolia (`84532`) | [`0x2a493928…d3bd7a274`](https://sepolia.basescan.org/tx/0x2a49392875d9a7fec534ecdd284cfc326c3cfac95f6c35d2280c2c7d3bd7a274) | `0x7b45…8e55` | **relayer** |
| 08 | `finalizeRound` | Base Sepolia (`84532`) | [`0xbf244596…5a0c7c45`](https://sepolia.basescan.org/tx/0xbf244596126f1da929e5bd65365a29f6b3b6fcf5b2520c78f5e68f865a0c7c45) | `0x1b3a…d78d` | owner |
| 09 | `claimPayout` | Base Sepolia (`84532`) | [`0x5fddd0f8…931dfb6b`](https://sepolia.basescan.org/tx/0x5fddd0f8deeafc5c68ceb9fd4a75aba6318e7e1fd161846f184e342d931dfb6b) | `0x7b45…8e55` | **relayer** |

---

## Historical v1 Deployment (Superseded — Rounds #2–#6)

Rounds `#2`–`#6` ran on the initial v1 deployment (preserved in `deployments/testnet.json#legacyV1` and `deployments/testnet-loop.json`). The v1 RSC had a 4-slot append-only destination array including a non-bettable Lasna slot `[2]` (which caused Rounds #4 and #5 to roll over) and a fixed 500k callback gas (which caused Ethereum Sepolia `landTreasure` to OOG in Rounds #3 and #6). Redeploying v2 resolved both issues permanently.

<details>
<summary>Superseded v1 Contract Addresses</summary>

| Contract | Network (Chain ID) | Address |
| --- | --- | --- |
| `ChainSeekReactive` (v1) | Reactive Lasna (`5318007`) | [`0xcb3044e3a6148f98af250e4b451cb3846c9ca968`](https://lasna.reactscan.net/address/0xcb3044e3a6148f98af250e4b451cb3846c9ca968) |
| `ChainSeekGame` (v1) | Base Sepolia (`84532`) | [`0x0dcba69499b0c5ba821a124e2bb7828cde63d06b`](https://sepolia.basescan.org/address/0x0dcba69499b0c5ba821a124e2bb7828cde63d06b) |
| `TreasureVault [0]` (v1) | Base Sepolia (`84532`) | [`0x0f4eec041c6a577d586a506b99fe476508fd91e4`](https://sepolia.basescan.org/address/0x0f4eec041c6a577d586a506b99fe476508fd91e4) |
| `TreasureVault [1]` (v1) | Ethereum Sepolia (`11155111`) | [`0x1d953612419e91f171b84ec3e211733b70b8278b`](https://sepolia.etherscan.io/address/0x1d953612419e91f171b84ec3e211733b70b8278b) |
| `TreasureVault [2]` (v1, Lasna slot) | Reactive Lasna (`5318007`) | [`0x9feb83efb6a57f636348101739b359c9c8866194`](https://lasna.reactscan.net/address/0x9feb83efb6a57f636348101739b359c9c8866194) |
| `TreasureVault [3]` (v1) | Unichain Sepolia (`1301`) | [`0x986a46e8318b8e72411851e20ced97d4a79debda`](https://sepolia.uniscan.xyz/address/0x986a46e8318b8e72411851e20ced97d4a79debda) |

</details>

---

## Interactive Web UI — Multi-Page App (Three Animated Themes)

The ChainSeek frontend (`https://chainseek.vercel.app`) is a path-routed multi-page React + Vite app with a slim sticky header, Live/Sandbox toggle, wallet connect, shared game state, and an always-visible theme switcher persisted in `localStorage` under `chainseek_theme`. Every public page stays minimal and scannable while long-form protocol copy lives in `/docs`:

| Route | Purpose |
| --- | --- |
| `/` | Quiet minimal landing hero, live round stats strip, and 3 quick tiles linking to docs |
| `/play` | Step-by-step Play Arena (`Connect → Join → Bet → Claim`, `RoundTimeline`, and `PlayConsole`) |
| `/proof` | Compact on-chain evidence table for the latest clean relayed round, with `from` addresses and explorer links |
| `/docs` | Documentation overview, lore, and section TOC (sticky sidebar + mobile nav) |
| `/docs/how-it-works` | Detailed four-beat walkthrough (Join → Seal → Throw → Claim) |
| `/docs/privacy` | Semaphore v4 Groth16 proving, nullifiers, unlinkable payouts, commit-reveal fallback, and honest limits |
| `/docs/chains` | Chain roles, per-chain callback gas limits, and explorer reference (Base Sepolia, Ethereum Sepolia, Unichain Sepolia, Reactive Lasna oracle) |
| `/docs/contracts` | Live v2 testnet contract addresses, callback gas table, canonical infra, the gasless relayer, latest clean Proof of Loop, and superseded v1 history |
| `/docs/mainnet` | Mainnet Roadmap: a plan, not a live product (phases, possible Reactive mainnet destinations, hardening, risks) |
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
2. **Gas payer metadata:** the free relayer (`/api/relay`, default in Live mode) sends `submitSealedBet`, `revealWinningBet`, and `claimPayout`, so those hops are unlinked from the joining wallet. What stays visible: the public `joinRound` deposit, and timing correlation in small rounds. The relayer operator can also see request IPs. Choosing **Own wallet** and sending from the deposit EOA links the hops yourself.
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
This runs **13/13 tests**, including `ChainSeekRealZKTest` (which deploys the real `SemaphoreVerifier` + `PoseidonT3` + `Semaphore` contracts and verifies real BN254 Groth16 proofs on-chain) and callback gas/destination tests.

### 2. Run the one-command local end-to-end Anvil demo
```bash
npm run demo:local
```

### 3. Deploy & run a fresh live testnet loop (Base Sepolia + Ethereum Sepolia + Unichain Sepolia + Reactive Lasna)
1. Fund a fresh testnet wallet with Base Sepolia ETH, Ethereum Sepolia ETH, and Unichain Sepolia ETH.
2. Convert `0.05–0.15 ETH` to lREACT on Reactive Lasna:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/fund-lreact.mjs --chain base --amount 0.05
   ```
3. Deploy the 3-chain v2 contracts in Reactive Omni's 4-step order, fund callback reserves, and set per-chain gas limits:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/redeploy-3chain.mjs
   ```
4. Execute one full live cross-chain ZK loop (prints all explorer links). Add `--relay <url>` to send bet/reveal/claim through the HTTP relayer:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/demo-testnet.mjs --relay https://chainseek.vercel.app/api/relay
   node scripts/sync-proof-of-loop.mjs   # regenerate the /proof data from deployments/testnet-loop.json
   ```
5. The relayer needs `RELAYER_PRIVATE_KEY` as a **server-only** Vercel env var (never `VITE_`-prefixed).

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
