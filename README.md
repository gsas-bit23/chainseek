# ChainSeek

> **Anonymous Cross-Chain Hide-and-Seek Betting powered by Semaphore v4 Zero-Knowledge Proofs and Reactive Network Omni**

Built during the **Reactive Omni Buildathon (Nov–Dec 2026)** · Track: **Set It and Forget It** (Track ID `4789`).

- **Live Web UI:** https://chainseek.vercel.app *(real in-browser Semaphore v4 Groth16 WASM prover + live Base Sepolia mode)*
- **ZK Privacy Level Achieved:** **Phase 1 — Full ZK (Semaphore v4 Groth16)** verified live on Base Sepolia + built-in Phase 2 commit-reveal config toggle (`openRoundWithMode(..., zkMode = false)`)

> **TESTNET ONLY DISCLAIMER:** ChainSeek is an experimental hackathon prototype designed strictly for **free testnets** (Base Sepolia, Ethereum Sepolia, Unichain Sepolia, Reactive Lasna). A mainnet *plan* lives at [`/docs/mainnet`](https://chainseek.vercel.app/docs/mainnet); nothing is deployed on mainnet. Never deploy with or send real mainnet funds.

---

## Network Topology

- **Reactive Smart Contract (RSC) Host:** **Reactive Lasna Testnet (`5318007`)** — hosts `ChainSeekReactive` subscribing to `RoundClosed` via the Omni System Contract (`0x8888888888888888888888888888888888888888`) and dispatching autonomous callbacks.
- **Origin & Game Chain:** **Base Sepolia (`84532`)** — hosts `ChainSeekGame` (integrated with canonical Semaphore v4 Groth16 on-chain verifier) and emits `RoundClosed`.
- **Treasure Destinations (every testnet destination on [Reactive's list](https://dev.reactive.network/origins-and-destinations) except Lasna itself):** **Base Sepolia (`84532`)** (`TreasureVault [0]`), **Ethereum Sepolia (`11155111`)** (`TreasureVault [1]`), and **Unichain Sepolia (`1301`)** (`TreasureVault [3]`, added live with `addDestination`).
- **Legacy slot `[2]` (Reactive Lasna):** the live RSC's destination array is append-only and was deployed as `[Base, Eth Sepolia, Lasna]`. Unichain became `[3]`, so `defaultNumChains = 4` and index 2 is reachable. Lasna is **never offered as a bet**; a round that lands on `[2]` has no winner and its pot rolls over (this happened in Round #4).
- **Gasless relayer:** `POST /api/relay` (Vercel serverless, server-side key) sends `submitSealedBet`, `revealWinningBet`, and `claimPayout` from relayer [`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`](https://sepolia.basescan.org/address/0x7B4562454cfecD2AA92AC45636CFDdf04f168E55), so those hops never come from the joining wallet.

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
| **Destination `[3]`** | Unichain Sepolia (`1301`) | `TreasureVault [3]` | [`0x986a46e8318b8e72411851e20ced97d4a79debda`](https://sepolia.uniscan.xyz/address/0x986a46e8318b8e72411851e20ced97d4a79debda) | [Deploy](https://sepolia.uniscan.xyz/tx/0xa90bedf45f4b9b56674bf89c2fef0af74de423fb213713ca098a1f4ca1064603) · [depositTo](https://sepolia.uniscan.xyz/tx/0xa802dececf819409137e987f37f59d848fb1161ae70d16aac5f8707b8198bd0f) · [addDestination](https://lasna.reactscan.net/tx/0x6a3c43409cf1f0158a9230e06c437c804ff5c839c70c935f9d99854ff537be64) · [setDefaultNumChains(4)](https://sepolia.basescan.org/tx/0x597e781d7e287858dea386b1a2c41f4352cc789230ccf50dffc6db2f95722713) |
| **Gasless Relayer (EOA)** | Base Sepolia (`84532`) | `web/api/relay.ts` | [`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`](https://sepolia.basescan.org/address/0x7B4562454cfecD2AA92AC45636CFDdf04f168E55) | [Funding 0.01 ETH](https://sepolia.basescan.org/tx/0x50f446e3700070f9a432747a4962d99b98f27d0c44b07765d9666a3798e36b0f) |
| **Legacy slot `[2]` (not a bet target)** | Reactive Lasna (`5318007`) | `TreasureVault [2]` | [`0x9feb83efb6a57f636348101739b359c9c8866194`](https://lasna.reactscan.net/address/0x9feb83efb6a57f636348101739b359c9c8866194) | [Deploy](https://lasna.reactscan.net/tx/0x5bc43a7d7e6f4d190218d60b0354feba3aea80f74c26e32a14c616076ecf2cf1) |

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

### Known issue: Ethereum Sepolia beacon runs out of callback gas
The RSC's `TREASURE_CALLBACK_GAS_LIMIT` is a fixed `500,000`. Under Ethereum Sepolia's current gas pricing, `landTreasure` needs about 383k–778k gas (`eth_estimateGas` from the callback proxy), but the proxy forwards only about 253k to the vault. Round #3's callback ([`0xfd160da6…5105`](https://sepolia.etherscan.io/tx/0xfd160da6c348e8c9f183069cdb6834f808adbf73462f91d9368ec16044da5105)) was delivered and failed with out-of-gas (`CallbackFailure`). The round still settled through the separate `settleRound` callback on Base Sepolia, and the winner was paid. Base Sepolia and Unichain Sepolia need about 142k–151k and fit. Fixing it needs a redeployed RSC, which was not done.

---

## Latest Live Loop (Round #6, gasless relayer, Verified On-Chain)

Completed `2026-12-01T00:13:06.962Z` through the **production** relayer `https://chainseek.vercel.app/api/relay`. **Join from player wallets; bet, reveal, and claim from the relayer** [`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`](https://sepolia.basescan.org/address/0x7B4562454cfecD2AA92AC45636CFDdf04f168E55). `from` values were read back on-chain.
- **Winning chain:** `[1] Ethereum Sepolia (11155111)` · `numChains = 4` · settle latency ~1s
- **Payout:** `+0.0045 ETH` (this round's pot plus the Round #4 and #5 rollovers) to fresh recipient [`0x7B8EaDEf3148852Db727c37475dFEA7EB828f99a`](https://sepolia.basescan.org/address/0x7B8EaDEf3148852Db727c37475dFEA7EB828f99a)
- **Beacon:** the Ethereum Sepolia `landTreasure` callback was delivered but ran out of gas (known issue above); settlement and payout were unaffected.
- **Rounds #4 and #5** (also relayed bets) both landed on the legacy Lasna slot `[2]`, so they had no winner and rolled over. No round has landed on Unichain Sepolia yet; its vault is registered and funded, and its callback needs about 142k gas, inside the limit.

| Step | Tx | `from` | Sender |
| --- | --- | --- | --- |
| `openRound` | [`0xb1106101…b79d1e64`](https://sepolia.basescan.org/tx/0xb11061016cc0c978f45429f46129c0643921b5361406211afef22491b79d1e64) | `0x1b3a…d78d` | owner |
| `joinRound` | [`0x280f1bda…f44ae292`](https://sepolia.basescan.org/tx/0x280f1bda18a1a971bc771bad07aea9c52c0de0317b58c8d9ead7a517f44ae292) | `0x6f1b…3e3b` | player wallet |
| `joinRound` | [`0xda8d8225…7336a1b3`](https://sepolia.basescan.org/tx/0xda8d8225ff43e2710507c0889c9b2bb2e9f6afba3929b1ceb75bbed67336a1b3) | `0xfbda…e848` | player wallet |
| `joinRound` | [`0xaca2d36f…04d05219`](https://sepolia.basescan.org/tx/0xaca2d36fff55b746a5f09b78ff392cc96c6a3561172d78961bf4917204d05219) | `0x987b…3718` | player wallet |
| `submitSealedBet` | [`0xb6e53e6e…eb5d9a36`](https://sepolia.basescan.org/tx/0xb6e53e6e6f1ca35fcb236bdc4e8414bf35f2b2b46acf6f90e1404b29eb5d9a36) | `0x7b45…8e55` | **relayer** |
| `submitSealedBet` | [`0xed308567…78071ca1`](https://sepolia.basescan.org/tx/0xed30856734273559360f39049c06ca8c6c26d27095cb654a5430756878071ca1) | `0x7b45…8e55` | **relayer** |
| `submitSealedBet` | [`0x9fb37353…57c1c4ea`](https://sepolia.basescan.org/tx/0x9fb3735362b0d27742b3ebfc469a6575bfa4c3d41e34e912d6c1ed0c57c1c4ea) | `0x7b45…8e55` | **relayer** |
| `closeRound` | [`0xa4c4fdb0…9bf8fa67`](https://sepolia.basescan.org/tx/0xa4c4fdb0fe7d902d70c8709ef818a2729a865136c3103e5259e72fb79bf8fa67) | `0x1b3a…d78d` | owner |
| `ChainSeekReactive.react()` | [`0x68da2df9…56150d98`](https://lasna.reactscan.net/tx/0x68da2df9637ef2c124b356207c604c23f982c02303911f0b705e5ecc56150d98) | — | Reactive |
| `landTreasure callback (Eth Sepolia, failed: out of gas)` | [`0xdbd0398d…98ceab7d`](https://sepolia.etherscan.io/tx/0xdbd0398d7ffd42e15337331f64880f42bb5acb82819b080ad57c2d8598ceab7d) | — | Reactive |
| `settleRound callback` | [`0xa0bffc35…5924a22d`](https://sepolia.basescan.org/tx/0xa0bffc3563d2a2f14d51738d8aeba357e4f1f556d7c6d397c2803ac45924a22d) | — | Reactive |
| `revealWinningBet` | [`0x74e90564…a89c0612`](https://sepolia.basescan.org/tx/0x74e905641062503a4922d2d368c47255d645cb932966f929df2c44d0a89c0612) | `0x7b45…8e55` | **relayer** |
| `finalizeRound` | [`0xe25d535d…95e7cdb3`](https://sepolia.basescan.org/tx/0xe25d535d1d2b4ff6d2fbbb7767e7cf65aa7644f07397aa2b2d119e3495e7cdb3) | `0x1b3a…d78d` | owner |
| `claimPayout` | [`0x0fcc98d0…b5c0fc56`](https://sepolia.basescan.org/tx/0x0fcc98d0a3800e728d0c16c4850c69ec987c303941c845b04dafbe92b5c0fc56) | `0x7b45…8e55` | **relayer** |

---

## Earlier Live Loop (Round #2 — Verified On-Chain)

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
| `/proof` | Compact on-chain evidence table for the latest relayed round, with `from` addresses and explorer links |
| `/docs` | Documentation overview, lore, and section TOC (sticky sidebar + mobile nav) |
| `/docs/how-it-works` | Detailed four-beat walkthrough (Join → Seal → Throw → Claim) |
| `/docs/privacy` | Semaphore v4 Groth16 proving, nullifiers, unlinkable payouts, commit-reveal fallback, and honest limits |
| `/docs/chains` | Chain roles and explorer reference (Base Sepolia, Ethereum Sepolia, Unichain Sepolia, Reactive Lasna oracle) |
| `/docs/contracts` | Live testnet contract addresses, canonical infra, the gasless relayer, and the latest live round's Proof of Loop |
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
4. Execute one full live cross-chain ZK loop (prints all explorer links). Add `--relay <url>` to send bet/reveal/claim through the HTTP relayer:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env npm run demo:testnet
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/demo-testnet.mjs --relay https://chainseek.vercel.app/api/relay
   node scripts/sync-proof-of-loop.mjs   # regenerate the /proof data from deployments/testnet-loop.json
   ```
5. Add another Reactive testnet destination to the live deployment (deploy vault, fund reserves, `addDestination`, `setDefaultNumChains`):
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/add-destination.mjs --chain 1301
   ```
6. The relayer needs `RELAYER_PRIVATE_KEY` as a **server-only** Vercel env var (never `VITE_`-prefixed).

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
