# ChainSeek

> **Anonymous Cross-Chain Hide-and-Seek Betting powered by Semaphore v4 Zero-Knowledge Proofs and Reactive Network Omni**

Built during the **Reactive Omni Buildathon (Nov–Dec 2026)** · Track: **Set It and Forget It** (Track ID `4789`).

- **Live Web UI:** https://chainseek.vercel.app *(real in-browser SeekerPool + Semaphore v4 Groth16 WASM provers + live Base Sepolia mode)*
- **ZK Privacy Level Achieved:** **Phase 1+ — Shielded Seeker Pool Groth16 Joins + Semaphore v4 Groth16 Sealed Bets** verified live on Base Sepolia + built-in Phase 2 commit-reveal config toggle (`openRoundWithMode(..., zkMode = false)`)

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
- **Gasless relayer:** `POST /api/relay` (Vercel serverless, server-side key) sends `poolJoinRound`, `poolWithdraw` (on `SeekerPool`), `submitSealedBet`, `revealWinningBet`, and `claimPayout` (on `ChainSeekGame`) from relayer [`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`](https://sepolia.basescan.org/address/0x7B4562454cfecD2AA92AC45636CFDdf04f168E55), so in the default flow no round transaction comes from a player's deposit wallet. (`closeRound` is not relayed and is gated under Advanced/Operator in the UI.)

---

## What It Is

**ChainSeek** turns multi-chain event-driven automation into an autonomous, zero-knowledge hide-and-seek game:

1. **Players deposit to the shielded pool & join anonymously:** A player deposits a fixed `0.0005 ETH` note into `SeekerPool` on **Base Sepolia** (their only public wallet tx), then joins any open round via the gasless relayer with a `SeekerPoolSpend(20)` Groth16 proof and a fresh **Semaphore v4** identity commitment (`SeekerPool.joinRound` → `ChainSeekGame.joinRound`). (An opt-in direct-wallet fallback to `ChainSeekGame.joinRound` also exists, though it links that wallet to the round.)
2. **Players submit hidden sealed guesses** through the gasless relayer (or any fresh wallet) via a **real Semaphore v4 Groth16 ZK proof** (`scope = roundId`, `message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) >> 8`). Nullifiers prevent double-betting while keeping the deposit wallet, chain pick, and payout wallet cryptographically unlinkable on-chain.
3. **Round closes** after a pre-committed future block (`targetBlock = block.number + K`; betting locks once `block.number >= targetBlock`), when an operator or unrelated wallet calls `closeRound` (not relayed) within the 256-block `blockhash` window, emitting `RoundClosed(roundId, seed = blockhash(targetBlock) ^ roundSalt, ...)`. *Honest randomness note: `roundSalt` is public when `openRound` is called and a Base Sepolia sequencer could in theory influence `blockhash(targetBlock)`—see Honest Privacy & Trust Limits below.*
4. **Reactive Smart Contract (`ChainSeekReactive`) on Reactive Lasna** reacts autonomously via the **Reactive Omni API** (`AbstractReactive`, `SYSTEM.subscribe`, `SYSTEM.requestCallbackV_1_0` against `0x8888888888888888888888888888888888888888`), derives the winning destination chain (`winningIdx = seed % 3`) and a fresh one-time stealth address, and dispatches **two cross-chain callbacks**:
   - `TreasureVault.landTreasure(...)` on the winning destination chain (**Base Sepolia**, **Ethereum Sepolia**, or **Unichain Sepolia**), dropping a `0.00001 ETH` treasure beacon to the one-time stealth address.
   - `ChainSeekGame.settleRound(...)` back on **Base Sepolia**, recording the winning chain and starting a timestamp-based reveal window.
5. **Winners reveal & claim** via the gasless relayer (or any fresh address) to their chosen unlinkable `recipient`. Correct guessers split the pot equally; if nobody wins or reveals, the entire pot automatically rolls over into the next round.

---

## Architecture

```mermaid
flowchart LR
    subgraph Origin["Origin: Base Sepolia (84532)"]
        Player["Player Wallet / Gasless Relayer"]
        Pool["SeekerPool\n0x3CdF...2e28"]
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

    Player -->|"0. deposit (0.0005 ETH, note)"| Pool
    Pool -->|"1. joinRound (Groth16 via relayer)"| Game
    Player -->|"2. submitSealedBet (Groth16 via relayer)"| Game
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
| **Shielded Join Pool** | Base Sepolia (`84532`) | `SeekerPool` (depth-20 Poseidon, immutable) | [`0x3CdFbD637EBce35b921e34eb75f93c50cd0A2e28`](https://sepolia.basescan.org/address/0x3CdFbD637EBce35b921e34eb75f93c50cd0A2e28) | [Deploy](https://sepolia.basescan.org/tx/0xa6910603ce0eecd6126bec25fb2622a6daeceb3d8eb16f1e571a366c41e80ec2) |
| **Pool Groth16 Verifier** | Base Sepolia (`84532`) | `SeekerPoolVerifier` (`SeekerPoolSpend(20)`) | [`0x93a1781BC67A5DB9e9b20058b902B57b2c414A88`](https://sepolia.basescan.org/address/0x93a1781BC67A5DB9e9b20058b902B57b2c414A88) | [Deploy](https://sepolia.basescan.org/tx/0x78c6c1cd05217689b42e06f8919cc238630332bb9975feffc58d821792298b70) |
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

## Latest Clean Live Loops (v2 Game `0xaad14256…02f8` + Shielded `SeekerPool` `0x3CdF…2e28`)

Four clean relayed rounds ran on the v2 3-chain game through the **production** relayer `https://chainseek.vercel.app/api/relay` (`0x7B4562454cfecD2AA92AC45636CFDdf04f168E55`), culminating in **Round #5 (`v2-5`)** where **joins themselves are anonymous via `SeekerPool` Groth16 proofs** (0/14 round txs came from any player deposit wallet). **Every Reactive callback (`landTreasure` and `settleRound`) succeeded with zero OOG and zero `CallbackFailure`** (full traces in [`deployments/testnet-loop.json`](./deployments/testnet-loop.json)):

- **v2 Round #5 (`v2-5`, featured on `/proof` — Shielded SeekerPool joins):** 3 player wallets deposited `0.0005 ETH` notes into `SeekerPool`; all 3 joins, 3 bets, 1 reveal, and 1 claim came from the production relayer (`8` relayed txs, `0` player deposit wallets on any round tx) · landed on `[1] Ethereum Sepolia (11155111)` · `~2s` loop latency · `landTreasure` succeeded ([`0x984c3251…07788fd0`](https://sepolia.etherscan.io/tx/0x984c3251f106768798ad154b838704c6a400725c44042d28f46781d507788fd0), `0.00001 ETH` stealth beacon landed) · `+0.0015 ETH` claimed via relayer to fresh wallet `0x6D1d…0072`.
- **v2 Rounds #1–#3 (`v2-1`..`v2-3`, pre-pool):** landed on Base Sepolia (`v2-1`), Ethereum Sepolia (`v2-2`, `v2-3`) · `~1–2s` loop latency · all preserved in `deployments/testnet-loop.json`.
- *Unichain Sepolia (`1301`)* did not roll during these rounds (`seed % 3`); its v2 vault (`0x1d953612419e91f171b84ec3e211733b70b8278b` on chain `1301`) is registered at index `[2]`, funded (`0.003 + 0.0005 ETH`), and estimates `91,132` gas against its `500,000` limit.

### Featured Clean Round: Shielded Pool-Joined v2 Round #5 (`2026-12-01T01:44:47Z`)

- **Game / Pool / RSC:** `0xaad1425609b9c36c4886deeef90461ed056c02f8` / `0x3CdFbD637EBce35b921e34eb75f93c50cd0A2e28` (Base Sepolia `84532`) / `0xf9158925ceea7480f353c67811ba8a0cb4bfb867` (Reactive Lasna `5318007`)
- **Winning chain:** `[1] Ethereum Sepolia (11155111)` · `numChains = 3` · settle latency `~2s`
- **One-time stealth treasure address:** [`0x53F77B6CE6ccf213DF4FaE6C05Ac667F4979b9D2`](https://sepolia.etherscan.io/address/0x53F77B6CE6ccf213DF4FaE6C05Ac667F4979b9D2) (`0.00001 ETH` beacon landed)
- **Winner payout:** `+0.0015 ETH` to fresh recipient [`0x6D1d2C49923a17ff5d1ee56180590ce79a5c0072`](https://sepolia.basescan.org/address/0x6D1d2C49923a17ff5d1ee56180590ce79a5c0072)

| Step | Action | Network | Tx | `from` | Sender |
| --- | --- | --- | --- | --- | --- |
| 00a | `SeekerPool.deposit` (`0.0005 ETH`) | Base Sepolia (`84532`) | [`0xe2e8f9fc…ccca2d61`](https://sepolia.basescan.org/tx/0xe2e8f9fcd3c6c173822b1efa0d35952e684bb27c10a48fe0e20cf663ccca2d61) | `0xbb9d…a98f` | player wallet (only public link) |
| 00b | `SeekerPool.deposit` (`0.0005 ETH`) | Base Sepolia (`84532`) | [`0x65bf0c49…3ab0ffd7`](https://sepolia.basescan.org/tx/0x65bf0c495eebf50da4a1dbd2badc5e2437687ed89c344704f4c9d57d3ab0ffd7) | `0xc723…8e51` | player wallet (only public link) |
| 00c | `SeekerPool.deposit` (`0.0005 ETH`) | Base Sepolia (`84532`) | [`0x094e907f…0df422b2`](https://sepolia.basescan.org/tx/0x094e907f5b99f371b058ef35bff2888ed23eb294e4fe9e6de688ee000df422b2) | `0xf2b4…f121` | player wallet (only public link) |
| 01 | `openRound` | Base Sepolia (`84532`) | [`0xb5bfd04e…05bf7533`](https://sepolia.basescan.org/tx/0xb5bfd04e78b6630d930443fa2783f15861584ffb67f589656bc915db05bf7533) | `0x1b3a…d78d` | owner |
| 02a | `SeekerPool.joinRound` (`453,296` gas) | Base Sepolia (`84532`) | [`0x583a9fd2…acd693e8`](https://sepolia.basescan.org/tx/0x583a9fd247577c7bbaaef05c3fff0c69a9356f8265cc981e744010e5acd693e8) | `0x7b45…8e55` | **relayer** |
| 02b | `SeekerPool.joinRound` (`441,166` gas) | Base Sepolia (`84532`) | [`0xf9d4a2ea…8d0da297`](https://sepolia.basescan.org/tx/0xf9d4a2eaf09fe6adc04ee98f158868393e4de180b884493b06601b1c8d0da297) | `0x7b45…8e55` | **relayer** |
| 02c | `SeekerPool.joinRound` (`429,329` gas) | Base Sepolia (`84532`) | [`0xad926179…ceccdfbd5`](https://sepolia.basescan.org/tx/0xad926179d01203486788144a72b9c1b6321ba604e9c0a31b2336896ceccdfbd5) | `0x7b45…8e55` | **relayer** |
| 03a | `submitSealedBet` (`344,886` gas) | Base Sepolia (`84532`) | [`0x9299a781…c2bf728e`](https://sepolia.basescan.org/tx/0x9299a781400f60138c4826b939ebcfb80223ce5225aad84eb57eac1ec2bf728e) | `0x7b45…8e55` | **relayer** |
| 03b | `submitSealedBet` (`327,774` gas) | Base Sepolia (`84532`) | [`0x408b74a8…0d73bb4b`](https://sepolia.basescan.org/tx/0x408b74a8ae6d5f4f1be70d926e009d6283534977068ec0f5f06dde400d73bb4b) | `0x7b45…8e55` | **relayer** |
| 03c | `submitSealedBet` (`327,774` gas) | Base Sepolia (`84532`) | [`0x78fde2fc…3cf07ebc`](https://sepolia.basescan.org/tx/0x78fde2fc497523ad2da772a8607cc5420cfe19a6152cbf6294aaa45a3cf07ebc) | `0x7b45…8e55` | **relayer** |
| 04 | `closeRound` (`RoundClosed`) | Base Sepolia (`84532`) | [`0x423fb357…9a4c04b0a`](https://sepolia.basescan.org/tx/0x423fb35765066c252551e91cca2d0a6c95938dbf9a4b4ee4718d6609a4c04b0a) | `0x1b3a…d78d` | owner |
| 05 | `ChainSeekReactive.react()` | Reactive Lasna (`5318007`) | [`0xf26d6f71…1335cccd`](https://lasna.reactscan.net/tx/0xf26d6f71d057962e3cba2b44676b60f4f6eba60c90a9a3a7e3f2f9691335cccd) | `0x038e…6b82` | Reactive |
| 06a | `TreasureVault.landTreasure()` | Ethereum Sepolia (`11155111`) | [`0x984c3251…07788fd0`](https://sepolia.etherscan.io/tx/0x984c3251f106768798ad154b838704c6a400725c44042d28f46781d507788fd0) | `0xf9f6…14b0` | Reactive (`status 0x1`, `0.00001 ETH` beacon) |
| 06b | `ChainSeekGame.settleRound()` | Base Sepolia (`84532`) | [`0x15a2d4f9…8ee84be56`](https://sepolia.basescan.org/tx/0x15a2d4f9be62535a32df05802d98b71333ea6b7cef2f2d067624d9d8ee84be56) | `0xf9f6…14b0` | Reactive (`status 0x1`) |
| 07 | `revealWinningBet` | Base Sepolia (`84532`) | [`0xbbc3701a…08157911`](https://sepolia.basescan.org/tx/0xbbc3701a596e79952b529fe7366e7fc441c37b3ac5e4e2667f13208008157911) | `0x7b45…8e55` | **relayer** |
| 08 | `finalizeRound` | Base Sepolia (`84532`) | [`0xc2ff7a1c…1e29c9fd53`](https://sepolia.basescan.org/tx/0xc2ff7a1c5bcd351be9ca1ca36156d72a90e0434972073b968077071e29c9fd53) | `0x1b3a…d78d` | owner |
| 09 | `claimPayout` | Base Sepolia (`84532`) | [`0xcd6364d9…aff819b7`](https://sepolia.basescan.org/tx/0xcd6364d98976fb891259afa917199083314d09510b0779e25eaf0bdcaff819b7) | `0x7b45…8e55` | **relayer** (`+0.0015 ETH` to `0x6D1d…0072`) |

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

## Interactive Web UI — Multi-Page App (Three Dark Themes)

The ChainSeek frontend (`https://chainseek.vercel.app`) is a path-routed multi-page React + Vite app with a slim sticky header, Live/Sandbox toggle, wallet connect, shared game state, and an always-visible theme switcher persisted in `localStorage` under `chainseek_theme`. Every public page stays minimal and scannable while long-form protocol copy lives in `/docs`:

| Route | Purpose |
| --- | --- |
| `/` | Quiet minimal landing hero, live round stats strip, and 3 quick tiles linking to docs |
| `/play` | Step-by-step Play Arena (`Connect → Join → Bet → Claim`, `RoundTimeline`, and `PlayConsole`) |
| `/proof` | Compact on-chain evidence table for the latest clean relayed round, with `from` addresses and explorer links |
| `/docs` | Documentation overview, lore, and section TOC (sticky sidebar + mobile nav) |
| `/docs/how-it-works` | Detailed four-beat walkthrough (Pool Deposit & Join → Seal → Throw → Claim) |
| `/docs/privacy` | Seeker Pool and Semaphore v4 Groth16 proving, gasless relayer, trusted setup, and honest limits |
| `/docs/chains` | Chain roles, per-chain callback gas limits, and explorer reference (Base Sepolia, Ethereum Sepolia, Unichain Sepolia, Reactive Lasna oracle) |
| `/docs/contracts` | Live v2 testnet contract addresses, callback gas table, canonical infra, the gasless relayer, latest clean Proof of Loop, and superseded v1 history |
| `/docs/mainnet` | Mainnet Roadmap: a plan, not a live product (phases, possible Reactive mainnet destinations, hardening, risks) |
| `/docs/faq` | Short practical Q&A (testnets, sealed bets, losing picks, randomness, Sandbox vs Live) |
| `/chains` | Redirects (`replace`) → `/docs/chains` |
| `/how-it-works` | Redirects (`replace`) → `/docs/how-it-works` |
| `*` | Minimal themed 404 page with links to `/`, `/play`, and `/docs` |

Three switchable dark themes across every route (including `/docs` and 404, with Motion `AnimatePresence` route transitions, `prefers-reduced-motion` support, and a theme-matched broken-C logo; no light mode):

1. **Sonar Abyss (Default):** Deep-navy palette (`#050d17`) with cyan (`#22D3EE`) accents and a glowing sonar-ring broken-C logo.
2. **Paper Heist:** Midnight blueprint-blue palette (`#08162b`) with crimson (`#E53935`) accents, gold (`#F4D35E`) highlights, and a gold-coin broken-C logo.
3. **Signal Static:** Pitch-dark palette (`#050608`) with phosphor-green (`#39FF14`) accents and a chromatic-offset broken-C logo.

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

## Privacy Model, Seeker Pool Design & Honest Limits

### Shielded Seeker Pool (`SeekerPool.sol` + `circuits/seeker_pool.circom`)
- **Why an independent pool note (not reusing the Semaphore identity):** Reusing a player's Semaphore v4 identity commitment as their pool leaf would immediately leak `deposit ↔ round join` when that commitment later appears in `MemberJoined`. Instead, each player generates an independent random pool note `(nullifier, secret)` locally, deposits `0.0005 ETH` with `commitment = Poseidon2(nullifier, secret)` into a depth-20 incremental Poseidon Merkle tree (`PoseidonT3`, 100-root history, capacity `2^20`), and later joins *any* round with a fresh Semaphore v4 identity via a Groth16 spend proof submitted by the gasless relayer.
- **Circuit & action binding:** `SeekerPoolSpend(20)` (5,314 R1CS constraints, 3 public inputs `[root, nullifierHash, actionHash]`) enforces `commitment = Poseidon2(nullifier, secret)`, `nullifierHash = Poseidon1(nullifier)`, depth-20 Merkle inclusion, and a quadratic constraint on `actionHash = keccak256(abi.encode(chainId, poolAddress, actionType, ...)) >> 8`. The relayer cannot tamper with `roundId`, `identityCommitment`, or `recipient`, nor replay a join proof as a withdrawal. Unused notes can be withdrawn gaslessly to any address via `SeekerPool.withdraw`.
- **Keeping live v2 `ChainSeekGame` / RSC / Vaults intact:** Because the live v2 `ChainSeekGame.joinRound(roundId, identityCommitment)` is `external payable`, enforces an immutable `0.0005 ETH` `defaultBetAmount` (no setter), and never checks or logs `msg.sender`, `SeekerPool` forwards `0.0005 ETH` directly into `ChainSeekGame.joinRound` after verifying the Groth16 proof. No admin hooks, proxies, or RSC/vault redeployments are introduced; `SeekerPool` itself is fully immutable (no owner, no admin withdraw).
- **Trusted setup transparency:**
  - **Phase 1:** Official Hermez / Polygon Perpetual Powers of Tau `powersOfTau28_hez_final_14.ptau` (Blake2b-512 `eeefbcf7c3803b523c94112023c7ff89558f9b8e0cf5d6cdcba3ade60f168af4a181c9c21774b94fbae6c90411995f7d854d02ebd93fb66043dbb06f17a831c1` verified against `iden3/snarkjs`).
  - **Phase 2:** Single-contributor testnet setup finalized with a public Base Sepolia blockhash beacon (block `65832690`, hash `0xa38abfe543271f5b186bbaee492c72950af1e1379b24c339ea8c397e63f63110`) and verified with `snarkjs zkey verify`. Mainnet production requires a multi-party Phase 2 MPC ceremony.
- **Semaphore v4 sealed bets & Phase 2 fallback:** Once joined into a round's Semaphore v4 group, `submitSealedBet` verifies a canonical Semaphore v4 Groth16 proof (`scope = roundId`, 248-bit sealed message) via the relayer; `revealWinningBet` and `claimPayout` also go through the relayer so losing picks are never revealed on-chain and payouts land on fresh addresses. `openRoundWithMode(..., zkMode = false)` preserves the commit-reveal fallback.

### Honest Privacy & Trust Limits
1. **Anonymity set size:** Pool unlinkability is bounded by the number of unspent/compatible deposits in `SeekerPool` at spend time (and Semaphore bet privacy by the number of members in the round). Small testnet pools offer limited anonymity.
2. **Public deposit tx & timing correlation:** `SeekerPool.deposit` is still a public on-chain transaction from your wallet. Depositing and immediately joining a round seconds later creates a timing link; deposit ahead of time and wait for other deposits to widen the anonymity set.
3. **Relayer, RPC & Semaphore CDN metadata:** The testnet relayer (`/api/relay`, best-effort rate limits: 12/min & 60/hr per IP, 40/min global per warm instance) is a trusted liveness and metadata assumption: `web/api/relay.ts` does not log IPs, wallets, or request bodies, but the relayer and hosting runtime still see your HTTP IP and submitted request payload in transit. The public Base Sepolia RPC (`sepolia.base.org`) also sees your IP. Semaphore v4 bet proving fetches circuit artifacts from `snark-artifacts.pse.dev` (the CDN sees your IP and timestamp, not your wallet or bet; `SeekerPool` artifacts are self-hosted on this origin). Anyone can also submit proofs from a fresh funded wallet or run their own relayer.
4. **Browser key storage:** Unspent pool notes (`nullifier`, `secret`), Semaphore identities, and bet receipts live in browser `localStorage`; anyone with access to the browser profile can read them, and clearing site data loses access to unspent notes. Spent pool notes are automatically purged from `localStorage`.
5. **Post-payout linking & direct wallet paths:** Moving winnings from the fresh payout address back to a main or deposit wallet links them on-chain. Using Direct wallet join, Own wallet send, or calling `closeRound` (not relayed; gated under Advanced/Operator in `/play`) from your deposit wallet also links that wallet to the round.
6. **No third-party audit & testnet randomness:** Neither `SeekerPool` nor `ChainSeekGame` has been audited. `roundSalt` is set publicly when `openRound` is called (not hidden), and a Base Sepolia sequencer could in theory influence `blockhash(targetBlock)`. This is for testnet demos only; mainnet should use verifiable randomness (VRF or a stronger commit-reveal scheme) plus a multi-party Phase 2 MPC setup for `SeekerPool`.

---

## How to Run

### Prerequisites
- [Foundry](https://book.getfoundry.sh/) (`forge`, `anvil`, `cast`)
- Node.js 20+

### 1. Install dependencies & run Foundry unit + real Groth16 tests
```bash
npm install
cd contracts
forge install foundry-rs/forge-std Reactive-Network/reactive-lib-omni --no-git
forge test -vv
cd ..
```
This builds `contracts/out/` and runs **20/20 tests**, including `SeekerPoolTest` (real `SeekerPoolSpend(20)` Groth16 proofs verified by `SeekerPoolVerifier`, double-spend & action-tamper reverts, withdrawal, and end-to-end pool join → Semaphore v4 bet), `ChainSeekRealZKTest` (real `SemaphoreVerifier` + `PoseidonT3` + `Semaphore`), and callback gas/destination tests.

### 2. Run the one-command local end-to-end Anvil demo
Run from the repo root after step 1 (requires compiled `contracts/out/` artifacts and `anvil` on `PATH`):
```bash
npm run demo:local
```

### 3. Deploy & run a fresh live testnet loop (Base Sepolia + Ethereum Sepolia + Unichain Sepolia + Reactive Lasna)
1. Fund a fresh testnet wallet with Base Sepolia ETH, Ethereum Sepolia ETH, and Unichain Sepolia ETH.
2. Convert `0.05–0.15 ETH` to lREACT on Reactive Lasna:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/fund-lreact.mjs --chain base --amount 0.05
   ```
3. Deploy the 3-chain v2 contracts in Reactive Omni's 4-step order, fund callback reserves, set per-chain gas limits, and deploy `SeekerPool` + `SeekerPoolVerifier`:
   ```bash
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/redeploy-3chain.mjs
   WALLET_ENV=/path/to/chainseek-wallet.env node scripts/deploy-pool.mjs
   ```
4. Execute one full live cross-chain ZK loop (prints all explorer links). Add `--relay <url>` to send `poolJoinRound`, `submitSealedBet`, `revealWinningBet`, and `claimPayout` through the HTTP relayer:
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

Executed via `npm run demo:local` (full trace saved in [`deployments/local-demo-run.json`](./deployments/local-demo-run.json)). Note: the local Anvil script uses direct joins and three mock vaults (including a local mock Lasna slot) for fast offline testing without the testnet `SeekerPool` or HTTP relayer.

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
