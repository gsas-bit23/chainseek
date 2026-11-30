# ChainSeek

> **Anonymous Cross-Chain Hide-and-Seek Betting powered by Semaphore v4 Zero-Knowledge Proofs and Reactive Network Omni**

Built during the **Reactive Omni Buildathon (Nov–Dec 2026)** · Track: **Set It and Forget It** (Track ID `4789`).

> **TESTNET ONLY DISCLAIMER:** ChainSeek is an experimental hackathon prototype designed strictly for **free testnets** (Base Sepolia, Ethereum Sepolia, Reactive Lasna). Never deploy with or send real mainnet funds.

---

## What It Is

**ChainSeek** turns multi-chain event-driven automation into an autonomous, zero-knowledge hide-and-seek game:

1. **Players anonymously join** a round on **Base Sepolia** by depositing a uniform denomination (`0.0005 ETH`) alongside a **Semaphore v4** identity commitment (`ChainSeekGame.joinRound`).
2. **Players submit hidden sealed guesses** from any fresh relayer wallet via a **real Semaphore v4 Groth16 ZK proof** (`scope = roundId`, `message = uint256(keccak256(abi.encode(chainIdx, salt, recipient))) >> 8`). Nullifiers prevent double-betting while keeping the deposit wallet, chain pick, and payout wallet cryptographically unlinkable on-chain.
3. **Round closes** after a pre-committed future block (`targetBlock = block.number + K`), emitting `RoundClosed(roundId, seed = blockhash(targetBlock) ^ roundSalt, ...)`.
4. **Reactive Smart Contract (`ChainSeekReactive`) on Reactive Lasna** reacts autonomously via the **Reactive Omni API** (`AbstractReactive`, `SYSTEM.subscribe`, `SYSTEM.requestCallbackV_1_0` against `0x8888888888888888888888888888888888888888`), derives the winning destination chain (`winningIdx = seed % N`) and a fresh one-time stealth address, and dispatches **two cross-chain callbacks**:
   - `TreasureVault.landTreasure(...)` on the winning destination chain (**Base Sepolia**, **Ethereum Sepolia**, or **Reactive Lasna**), dropping a treasure beacon to the one-time stealth address.
   - `ChainSeekGame.settleRound(...)` back on **Base Sepolia**, recording the winning chain and starting a timestamp-based reveal window.
5. **Winners reveal & claim** from any fresh address to their chosen unlinkable `recipient`. Correct guessers split the pot equally; if nobody wins or reveals, the entire pot automatically rolls over into the next round.

---

## Architecture

```mermaid
flowchart LR
    subgraph Origin["Base Sepolia (84532)"]
        Player["Player / Fresh Relayer"]
        Sem["Semaphore v4\n0x8A1fd1...693D"]
        Game["ChainSeekGame\n(AbstractCallback)"]
        ProxyBase["Callback Proxy\n0x476F...3585"]
    end

    subgraph Lasna["Reactive Lasna (5318007)"]
        Sys["Omni System Contract\n0x8888...8888"]
        RSC["ChainSeekReactive\n(AbstractReactive)"]
        VaultLasna["TreasureVault [2]\nReactive Lasna"]
    end

    subgraph Dest["Destination Chains"]
        VaultBase["TreasureVault [0]\nBase Sepolia (84532)"]
        VaultEth["TreasureVault [1]\nEthereum Sepolia (11155111)"]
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
    Sys -->|"6a. Authenticated Callback"| VaultLasna
    VaultBase -.-> Stealth
    VaultEth -.-> Stealth
    VaultLasna -.-> Stealth
    Sys -->|"6b. Authenticated Callback"| ProxyBase
    ProxyBase -->|"settleRound(rsc, ...)"| Game
    Player -->|"7. revealWinningBet + claimPayout\n(from fresh wallet)"| Game
```

### Reactive Omni Security & Design Highlights
- **Omni API only** (no legacy `vmOnly` / `emit Callback` / `0x000...fffFfF`): inherits `AbstractReactive` + `AbstractCallback` from [`Reactive-Network/reactive-lib-omni`](https://github.com/Reactive-Network/reactive-lib-omni).
- **Double callback authentication:** both `ChainSeekGame.settleRound` and `TreasureVault.landTreasure` enforce `onlyServiceProvider` (verifying `msg.sender == callbackProxy`) AND `onlyCallbackSender(reactiveSender_)` (verifying the proxy-injected first 160-bit argument equals the Lasna RSC address).
- **Callback gas limits:** `300,000` gas (>= `100,000` minimum).
- **Base Sepolia 200ms block safety:** `revealDeadline` uses `block.timestamp` rather than block counts, and `retargetRound` prevents stuck rounds if the 256-block `blockhash` window elapses before `closeRound`.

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

## Networks & Infrastructure (Testnets Only)

| Role | Network | Chain ID | Callback Proxy / System Contract | Explorer |
| --- | --- | --- | --- | --- |
| Origin + Game + Dest `[0]` | Base Sepolia | `84532` | `0x476F44b11F5C942c58f4c8E3d0300E5710743585` | https://sepolia.basescan.org |
| Destination `[1]` | Ethereum Sepolia | `11155111` | `0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4` | https://sepolia.etherscan.io |
| Reactive RSC + Dest `[2]` | Reactive Lasna | `5318007` | `0x8888888888888888888888888888888888888888` | https://lasna.reactscan.net |

Verified live Semaphore v4 deployment on Base Sepolia (`84532`):
- `Semaphore`: `0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D`
- `SemaphoreVerifier`: `0x4DeC9E3784EcC1eE002001BfE91deEf4A48931f8`
- `PoseidonT3`: `0xB43122Ecb241DD50062641f089876679fd06599a`

Official Reactive Lasna lREACT faucet contracts (rate `1 ETH → 100 lREACT`, max `< 5 ETH/tx`):
- Base Sepolia: `0x2afaFD298b23b62760711756088F75B7409f5967`
- Ethereum Sepolia: `0x9b9BB25f1A81078C544C829c5EB7822d747Cf434`

---

## Deployment & Full-Loop Status

### Live Testnet Status
Live testnet deployment is **ready to run with one command** (`npm run deploy:testnet && npm run demo:testnet`) once testnet ETH is claimed from browser faucets (all free Base Sepolia / Eth Sepolia faucets currently enforce login, CAPTCHA, or PoW, which are never bypassed programmatically).
- Dedicated testnet deployer wallet: `0x1B3A608e0C2b5D6EaE7eddF566EF4bB487baD78d`
- Live Web UI (with **real in-browser Semaphore v4 Groth16 WASM prover** + Base Sepolia wallet mode): https://chainseek.vercel.app

### Verified Local Anvil End-to-End Run (Real Semaphore v4 Groth16 + Reactive Omni Loop)

Executed via `npm run demo:local` (full trace saved in [`deployments/local-demo-run.json`](./deployments/local-demo-run.json)):

#### Contracts Deployed (Local Anvil)
| Contract | Address |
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

#### Full-Loop Transaction Trace (Round #1 — Winner: Carol on Reactive Lasna `5318007`)
| Step | Action | Tx Hash (Local Anvil Trace) | Notes |
| --- | --- | --- | --- |
| 1 | `openRound` | `0xfa242c35323967201b2a7cfbfe478a6c46e252b7589125d7ebd3c889f0260e6b` | `targetBlock = 25`, Semaphore group `0` |
| 2a | `joinRound` (Alice) | `0xbdb6c66aef5b55f24521846d49cac028c22f0306c8c87d1b09470c4d1263261d` | `0.0005 ETH` from `0x7099...79C8` |
| 2b | `joinRound` (Bob) | `0x8c8cc8d3aa6db74513fded8dc1f5d6d3267b8bc309fddf25f01720e0079e2d63` | `0.0005 ETH` from `0x3C44...93BC` |
| 2c | `joinRound` (Carol) | `0x391535cb890e719425ea2bc5877f42d13de7fa37536357a87e62de1f851bfa46` | `0.0005 ETH` from `0x90F7...b906` |
| 3a | `submitSealedBet` (Alice) | `0x5cc1c74b0af4adf82013232ca6b0b94849a8c397753f4a5963160d699b1f49aa` | Relayer `0x15d3...6A65`, proved 546ms, 344,804 gas |
| 3b | `submitSealedBet` (Bob) | `0xcfad8d5854574f424147421d72208895c66d940ee93bc73c758e867a0fb116f8` | Relayer `0x9965...0A4dc`, proved 258ms, 327,716 gas |
| 3c | `submitSealedBet` (Carol) | `0x4d1791004954fdff7db804bae44e49c14e3424c2dad10c0a3fc6f365fbb19d71` | Relayer `0x15d3...6A65`, proved 241ms, 327,704 gas |
| 4 | `closeRound` (Origin) | `0x121d1201722da94b54ac2e49ab5964a56f099232660a1f63ff865345c79911e7` | Emits `RoundClosed(1, seed, ...)` |
| 5 | `ChainSeekReactive.react()` | `0x3296a1b1b2227a2d31adeebe3e1d2a37c1b52a0df13f5d379ac776812fb5f231` | Derives winning chain `[2]` Lasna + stealth `0xA5BC...D6A9` |
| 6a | `TreasureVault.landTreasure()` | `0x89ddc4902a5b318894b85f4292e565c03af3c8f2b1feaeb5a9ad39a868565df6` | Drops `0.0001 ETH` beacon to `0xA5BC...D6A9` |
| 6b | `ChainSeekGame.settleRound()` | `0x6f18f527abe2649122d7405b6892446c42de6648ec7c3a671ecffeea27fafe8c` | Settles Round #1, starts timestamp reveal window |
| 7 | `revealWinningBet` | `0xd74512ae136703fada7091e8f86dcceb8526a19be920868b4f1af289638c818c` | Submitted by unrelated revealer `0x976E...0aa9` |
| 8 | `finalizeRound` | `0x9e38acb8524d76caf45c89cb6fd5803da85bf122772713c11d1d46e1708acac9` | Computes `0.0015 ETH` payout |
| 9 | `claimPayout` | `0x541c9195af34c277d2695feb28120505e1d9210eecd9c7551e833cd2d17ffbd3` | Pays `+0.0015 ETH` to fresh `0x0000...ca01` |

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
This runs **9/9 tests**, including `ChainSeekRealZKTest` which deploys the real `SemaphoreVerifier` + `PoseidonT3` + `Semaphore` contracts and verifies real BN254 Groth16 proofs on-chain!

### 2. Run the one-command local end-to-end Anvil demo
```bash
npm run demo:local
```

### 3. Deploy & run the live testnet loop (Base Sepolia + Ethereum Sepolia + Reactive Lasna)
1. Fund your testnet wallet with free Base Sepolia ETH and Ethereum Sepolia ETH:
   - Eth Sepolia: https://cloud.google.com/application/web3/faucet/ethereum/sepolia
   - Base Sepolia: https://www.coinbase.com/developer-platform/products/faucet or https://console.optimism.io/faucet/
2. Convert `0.05 ETH` to `5 lREACT` on Reactive Lasna:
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

## License

MIT — see [`LICENSE`](./LICENSE).
