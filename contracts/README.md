# ChainSeek Contracts

Solidity contracts and Foundry test suite for **ChainSeek** (testnets only). See the root [`README.md`](../README.md) for architecture, live v2 testnet addresses, and full end-to-end instructions.

## Contracts (`src/`)

- [`ChainSeekGame.sol`](./src/ChainSeekGame.sol) — Origin-chain game on Base Sepolia (`84532`): fixed `0.0005 ETH` stake, Semaphore v4 Groth16 sealed bets (plus commit-reveal toggle), future-blockhash + public salt round close, Reactive `settleRound` callback, winner reveals, equal split payouts, and pot rollover.
- [`ChainSeekReactive.sol`](./src/ChainSeekReactive.sol) — Reactive Smart Contract (RSC) on Reactive Lasna (`5318007`) using the Reactive Omni API (`AbstractReactive`, `SYSTEM.subscribe`, `SYSTEM.requestCallbackV_1_0`). Dispatches `TreasureVault.landTreasure` (500k gas on Base/Unichain, 850k on Ethereum Sepolia) and `ChainSeekGame.settleRound` (500k gas).
- [`TreasureVault.sol`](./src/TreasureVault.sol) — Single-slot destination vault deployed on Base Sepolia, Ethereum Sepolia, and Unichain Sepolia; sends a `0.00001 ETH` beacon to the round's one-time stealth address.
- [`SeekerPool.sol`](./src/SeekerPool.sol) — Immutable depth-20 Poseidon shielded deposit pool (`0.0005 ETH`) on Base Sepolia so players can join rounds or withdraw unused notes via a gasless relayer without linking their deposit wallet.
- [`SeekerPoolVerifier.sol`](./src/SeekerPoolVerifier.sol) — Groth16 verifier for [`circuits/seeker_pool.circom`](../circuits/seeker_pool.circom) (`SeekerPoolSpend(20)`).

## Build & Test

First install Node dependencies at the repository root (Foundry remaps Semaphore v4 and `poseidon-solidity` from `../node_modules`), then install the gitignored Foundry libraries and run tests:

```bash
# from repo root
npm install
cd contracts
forge install foundry-rs/forge-std Reactive-Network/reactive-lib-omni --no-git
forge build
forge test -vv
```

This runs **20/20 tests** across `ChainSeekTest`, `ChainSeekRealZKTest`, and `SeekerPoolTest`.

## Deployment & Demos

Deployments and live loops are driven by Node scripts in [`../scripts/`](../scripts/) rather than `forge script` (see the root [`README.md`](../README.md#how-to-run)):

- `npm run demo:local` — local Anvil end-to-end demo (run from repo root after `forge build` / `forge test`)
- `node scripts/redeploy-3chain.mjs` — deploy v2 `ChainSeekReactive`, `ChainSeekGame`, and the 3 `TreasureVault` contracts on testnets
- `node scripts/deploy-pool.mjs` — deploy `SeekerPoolVerifier` + `SeekerPool` on Base Sepolia
- `node scripts/demo-testnet.mjs --relay https://chainseek.vercel.app/api/relay` — run a live shielded testnet round
