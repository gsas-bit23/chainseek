import React, { useEffect, useState } from "react";
import {
  createPublicClient,
  createWalletClient,
  custom,
  formatEther,
  http,
  isAddress,
  keccak256,
  parseEther,
  toHex,
} from "viem";
import { Shield, Radar, Wallet, Sparkles, Lock, Unlock, ExternalLink, RefreshCw } from "lucide-react";
import {
  BASE_SEPOLIA_CHAIN,
  DEPLOYED,
  GAME_ABI,
  REACTIVE_SYSTEM_CONTRACT,
  SEMAPHORE_V4_BASE_SEPOLIA,
  TARGET_CHAINS,
} from "./config/chains";
import {
  computeSealedMessage,
  createFreshIdentity,
  generateBrowserSemaphoreProof,
  generateRandomSalt,
  type LocalIdentityState,
  type SealedBetReceipt,
} from "./lib/zk";
import { ChainRadar } from "./components/ChainRadar";

type RoundStateLabel = "Open" | "Closed" | "Settled" | "Finalized";
const STATE_LABELS: RoundStateLabel[] = ["Open", "Open", "Closed", "Settled", "Finalized"];

interface RoundView {
  roundId: number;
  state: RoundStateLabel;
  zkMode: boolean;
  betAmountWei: bigint;
  potWei: bigint;
  memberCount: number;
  betCount: number;
  targetBlock: number;
  winningChainIdx: number | null;
  treasureStealth: string | null;
  revealDeadline: number;
  winnerCount: number;
  payoutPerWinnerWei: bigint;
}

interface ActivityEntry {
  time: string;
  text: string;
  link?: string;
}

const STORAGE_ID_KEY = "chainseek_semaphore_identity_v4";
const STORAGE_BETS_KEY = "chainseek_sealed_bets_v4";

function makeRandomAddress(): `0x${string}` {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return toHex(bytes) as `0x${string}`;
}

export function App() {
  const [mode, setMode] = useState<"sandbox" | "live">(DEPLOYED.gameAddress ? "live" : "sandbox");
  const [gameAddress, setGameAddress] = useState<string>(DEPLOYED.gameAddress);
  const [walletAddr, setWalletAddr] = useState<`0x${string}` | null>(null);

  // Semaphore v4 identity stored locally in browser (never leaves client)
  const [identity, setIdentity] = useState<LocalIdentityState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ID_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    const fresh = createFreshIdentity();
    try {
      localStorage.setItem(STORAGE_ID_KEY, JSON.stringify(fresh));
    } catch {}
    return fresh;
  });

  // Sandbox / Live Round state
  const [round, setRound] = useState<RoundView>({
    roundId: 1,
    state: "Open",
    zkMode: true,
    betAmountWei: parseEther("0.0005"),
    potWei: parseEther("0.0010"),
    memberCount: 2,
    betCount: 1,
    targetBlock: 24501200,
    winningChainIdx: null,
    treasureStealth: null,
    revealDeadline: 0,
    winnerCount: 0,
    payoutPerWinnerWei: 0n,
  });

  // Sandbox anonymity set (seeded with 2 other simulated players so you aren't alone in the Merkle tree)
  const [sandboxGroup, setSandboxGroup] = useState<bigint[]>(() => [
    BigInt(createFreshIdentity("peer-alpha").commitment),
    BigInt(createFreshIdentity("peer-beta").commitment),
  ]);
  const [joinedRound, setJoinedRound] = useState<boolean>(false);

  // Bet builder state
  const [selectedChain, setSelectedChain] = useState<number>(1);
  const [payoutRecipient, setPayoutRecipient] = useState<string>(() => makeRandomAddress());
  const [proving, setProving] = useState<boolean>(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [savedBets, setSavedBets] = useState<SealedBetReceipt[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_BETS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [logs, setLogs] = useState<ActivityEntry[]>([
    {
      time: new Date().toLocaleTimeString(),
      text: "ChainSeek initialized. Semaphore v4 Groth16 browser prover ready.",
    },
  ]);

  const pushLog = (text: string, link?: string) => {
    setLogs((prev) => [{ time: new Date().toLocaleTimeString(), text, link }, ...prev].slice(0, 25));
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ID_KEY, JSON.stringify(identity));
    } catch {}
  }, [identity]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BETS_KEY, JSON.stringify(savedBets));
    } catch {}
  }, [savedBets]);

  const publicClient = createPublicClient({
    chain: BASE_SEPOLIA_CHAIN,
    transport: http("https://sepolia.base.org"),
  });

  const connectWallet = async () => {
    setError(null);
    const eth = (window as unknown as { ethereum?: { request: (a: unknown) => Promise<unknown> } }).ethereum;
    if (!eth) {
      setError("No injected EVM wallet detected (MetaMask). You can still test real in-browser ZK proofs in Sandbox Mode!");
      return;
    }
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as `0x${string}`[];
      if (accounts[0]) {
        setWalletAddr(accounts[0]);
        pushLog(`Wallet connected: ${accounts[0].slice(0, 8)}...${accounts[0].slice(-6)}`);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const refreshLiveRound = async () => {
    if (!isAddress(gameAddress)) return;
    try {
      const currentId = (await publicClient.readContract({
        address: gameAddress as `0x${string}`,
        abi: GAME_ABI,
        functionName: "currentRoundId",
      })) as bigint;
      if (currentId === 0n) return;
      const r = (await publicClient.readContract({
        address: gameAddress as `0x${string}`,
        abi: GAME_ABI,
        functionName: "getRound",
        args: [currentId],
      })) as unknown as {
        roundId: bigint;
        state: number;
        zkMode: boolean;
        betAmount: bigint;
        pot: bigint;
        memberCount: bigint;
        betCount: bigint;
        targetBlock: bigint;
        winningChainIdx: number;
        treasureStealth: string;
        revealDeadline: bigint;
        winnerCount: bigint;
        payoutPerWinner: bigint;
      };
      setRound({
        roundId: Number(r.roundId),
        state: STATE_LABELS[r.state] || "Open",
        zkMode: r.zkMode,
        betAmountWei: r.betAmount,
        potWei: r.pot,
        memberCount: Number(r.memberCount),
        betCount: Number(r.betCount),
        targetBlock: Number(r.targetBlock),
        winningChainIdx: r.state >= 3 ? Number(r.winningChainIdx) : null,
        treasureStealth: r.state >= 3 ? r.treasureStealth : null,
        revealDeadline: Number(r.revealDeadline),
        winnerCount: Number(r.winnerCount),
        payoutPerWinnerWei: r.payoutPerWinner,
      });
    } catch (e) {
      setError(`Failed to fetch round from Base Sepolia: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    if (mode === "live" && isAddress(gameAddress)) {
      refreshLiveRound();
    }
  }, [mode, gameAddress]);

  const handleRegenerateIdentity = () => {
    const fresh = createFreshIdentity();
    setIdentity(fresh);
    setJoinedRound(false);
    pushLog(`Generated fresh Semaphore v4 identity commitment: ${fresh.commitment.slice(0, 18)}...`);
  };

  const handleJoinRound = async () => {
    setError(null);
    if (mode === "sandbox") {
      const c = BigInt(identity.commitment);
      if (!sandboxGroup.includes(c)) {
        setSandboxGroup((prev) => [...prev, c]);
      }
      setJoinedRound(true);
      setRound((prev) => ({
        ...prev,
        memberCount: prev.memberCount + 1,
        potWei: prev.potWei + prev.betAmountWei,
      }));
      pushLog(
        `[Sandbox] Joined Round #${round.roundId} anonymity group with commitment ${identity.commitment.slice(0, 16)}... (+0.0005 ETH)`
      );
      return;
    }

    if (!walletAddr || !isAddress(gameAddress)) {
      setError("Connect wallet and enter deployed ChainSeekGame address on Base Sepolia.");
      return;
    }
    setBusy("Joining round...");
    try {
      const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
      const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
      const hash = await wc.writeContract({
        address: gameAddress as `0x${string}`,
        abi: GAME_ABI,
        functionName: "joinRound",
        args: [BigInt(round.roundId), BigInt(identity.commitment)],
        value: round.betAmountWei,
      });
      pushLog(`joinRound tx sent: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
      await publicClient.waitForTransactionReceipt({ hash });
      setJoinedRound(true);
      await refreshLiveRound();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateAndSubmitBet = async () => {
    setError(null);
    if (!isAddress(payoutRecipient)) {
      setError("Enter a valid EVM payout recipient address (ideally a fresh address).");
      return;
    }

    const salt = generateRandomSalt();
    const recipient = payoutRecipient as `0x${string}`;

    if (!round.zkMode) {
      const sealedMsg = computeSealedMessage(selectedChain, salt, recipient);
      const receipt: SealedBetReceipt = {
        roundId: round.roundId,
        chainIdx: selectedChain,
        salt,
        recipient,
        sealedMessage: sealedMsg.toString(),
        zkMode: false,
      };
      setSavedBets((prev) => [receipt, ...prev]);
      setRound((prev) => ({ ...prev, betCount: prev.betCount + 1 }));
      pushLog(`Submitted Phase 2 commit-reveal sealed bet for Round #${round.roundId}.`);
      return;
    }

    setProving(true);
    try {
      let commitments = sandboxGroup;
      if (mode === "sandbox") {
        const myC = BigInt(identity.commitment);
        if (!commitments.includes(myC)) {
          commitments = [...commitments, myC];
          setSandboxGroup(commitments);
          setJoinedRound(true);
        }
      } else if (isAddress(gameAddress)) {
        const events = await publicClient.getLogs({
          address: gameAddress as `0x${string}`,
          event: GAME_ABI.find((x) => x.type === "event" && x.name === "MemberJoined") as never,
          args: { roundId: BigInt(round.roundId) } as never,
          fromBlock: "earliest",
        });
        commitments = events.map((ev) => (ev as unknown as { args: { identityCommitment: bigint } }).args.identityCommitment);
        if (commitments.length === 0) {
          throw new Error("No Semaphore group members found on-chain for this round. Join first!");
        }
      }

      pushLog("Generating real Semaphore v4 Groth16 proof in browser (snarkjs WASM)...");
      const { proof, sealedMessage, proveMs, verified } = await generateBrowserSemaphoreProof({
        exportedIdentity: identity.exported,
        groupCommitments: commitments,
        roundId: BigInt(round.roundId),
        chainIdx: selectedChain,
        salt,
        recipient,
      });

      if (!verified) {
        throw new Error("Generated Semaphore v4 proof failed local verification.");
      }

      const receipt: SealedBetReceipt = {
        roundId: round.roundId,
        chainIdx: selectedChain,
        salt,
        recipient,
        sealedMessage: sealedMessage.toString(),
        nullifier: proof.nullifier.toString(),
        merkleTreeRoot: proof.merkleTreeRoot.toString(),
        merkleTreeDepth: proof.merkleTreeDepth,
        proveMs,
        verifiedOffchain: verified,
        zkMode: true,
        proof,
      };

      if (mode === "live") {
        if (!walletAddr || !isAddress(gameAddress)) {
          throw new Error("Connect wallet (ideally a fresh relayer wallet) to submit proof on Base Sepolia.");
        }
        const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
        const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
        const hash = await wc.writeContract({
          address: gameAddress as `0x${string}`,
          abi: GAME_ABI,
          functionName: "submitSealedBet",
          args: [
            BigInt(round.roundId),
            {
              merkleTreeDepth: BigInt(proof.merkleTreeDepth),
              merkleTreeRoot: BigInt(proof.merkleTreeRoot),
              nullifier: BigInt(proof.nullifier),
              message: BigInt(proof.message),
              scope: BigInt(proof.scope),
              points: proof.points.map((p) => BigInt(p)) as [
                bigint,
                bigint,
                bigint,
                bigint,
                bigint,
                bigint,
                bigint,
                bigint,
              ],
            },
          ],
        });
        pushLog(
          `Submitted real Semaphore v4 proof in ${proveMs}ms! Tx: ${hash.slice(0, 12)}...`,
          `https://sepolia.basescan.org/tx/${hash}`
        );
        await publicClient.waitForTransactionReceipt({ hash });
        await refreshLiveRound();
      } else {
        setRound((prev) => ({ ...prev, betCount: prev.betCount + 1 }));
        pushLog(
          `[Sandbox] REAL Semaphore v4 Groth16 proof generated & verified in ${proveMs}ms (depth=${proof.merkleTreeDepth})! Pick hidden.`
        );
      }

      setSavedBets((prev) => [receipt, ...prev]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProving(false);
    }
  };

  const handleSimulateCloseAndReact = async () => {
    setError(null);
    if (mode === "live") {
      if (!walletAddr || !isAddress(gameAddress)) return;
      setBusy("Closing round on Base Sepolia...");
      try {
        const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
        const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
        const hash = await wc.writeContract({
          address: gameAddress as `0x${string}`,
          abi: GAME_ABI,
          functionName: "closeRound",
          args: [BigInt(round.roundId)],
        });
        pushLog(`RoundClosed emitted on Base Sepolia: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
        await publicClient.waitForTransactionReceipt({ hash });
        await refreshLiveRound();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
      return;
    }

    // Sandbox reactive loop simulation
    setRound((prev) => ({ ...prev, state: "Closed" }));
    pushLog(`[Sandbox] Round #${round.roundId} closed on Base Sepolia -> RoundClosed(seed) emitted.`);

    setTimeout(() => {
      const seedBytes = generateRandomSalt();
      const seedNum = BigInt(seedBytes);
      // In sandbox, favor letting user see a win or true random
      const winIdx = Number(seedNum % 3n);
      const stealthHash = keccak256(seedBytes);
      const stealthAddr = `0x${stealthHash.slice(26)}`;
      const dest = TARGET_CHAINS[winIdx];

      setRound((prev) => ({
        ...prev,
        state: "Settled",
        winningChainIdx: winIdx,
        treasureStealth: stealthAddr,
        revealDeadline: Math.floor(Date.now() / 1000) + 120,
      }));
      pushLog(
        `[Sandbox] Lasna RSC reacted! Dispatched TreasureLanded -> ${dest.name} (stealth ${stealthAddr.slice(0, 10)}...) + settleRound -> Base Sepolia.`
      );
    }, 1100);
  };

  const handleRevealAndClaim = async (bet: SealedBetReceipt) => {
    setError(null);
    if (round.winningChainIdx !== bet.chainIdx) {
      setError("This sealed bet picked a different chain — keep it unrevealed to preserve privacy!");
      return;
    }

    if (mode === "sandbox") {
      setRound((prev) => ({
        ...prev,
        state: "Finalized",
        winnerCount: 1,
        payoutPerWinnerWei: prev.potWei,
      }));
      pushLog(
        `[Sandbox] Revealed winning bet from fresh address & claimed ${formatEther(round.potWei)} ETH to unlinkable recipient ${bet.recipient.slice(0, 10)}...!`
      );
      return;
    }

    if (!walletAddr || !isAddress(gameAddress)) return;
    setBusy("Revealing winning bet...");
    try {
      const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
      const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
      const hash = await wc.writeContract({
        address: gameAddress as `0x${string}`,
        abi: GAME_ABI,
        functionName: "revealWinningBet",
        args: [BigInt(bet.roundId), bet.chainIdx, bet.salt, bet.recipient],
      });
      pushLog(`revealWinningBet tx: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
      await publicClient.waitForTransactionReceipt({ hash });
      await refreshLiveRound();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleStartNewSandboxRound = () => {
    const nextId = round.roundId + 1;
    setJoinedRound(false);
    setPayoutRecipient(makeRandomAddress());
    setRound({
      roundId: nextId,
      state: "Open",
      zkMode: round.zkMode,
      betAmountWei: parseEther("0.0005"),
      potWei: round.winnerCount === 0 && round.state !== "Open" ? round.potWei : parseEther("0.0010"),
      memberCount: 2,
      betCount: 1,
      targetBlock: round.targetBlock + 250,
      winningChainIdx: null,
      treasureStealth: null,
      revealDeadline: 0,
      winnerCount: 0,
      payoutPerWinnerWei: 0n,
    });
    pushLog(`[Sandbox] Opened Round #${nextId} (rolled over unclaimed pot if no winners).`);
  };

  const latestBet = savedBets.find((b) => b.roundId === round.roundId) || null;

  return (
    <div className="app-shell">
      <div className="testnet-banner">
        <span>
          <strong>TESTNET ONLY</strong> — Built for the Reactive Omni Buildathon (Set It &amp; Forget It). Uses free Base Sepolia, Ethereum Sepolia &amp; Reactive Lasna testnets only. Never send real funds.
        </span>
        <span className="mono">Semaphore v4 + Reactive Omni</span>
      </div>

      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Radar size={22} />
          </div>
          <div>
            <h1>ChainSeek</h1>
            <p>Anonymous cross-chain hide-and-seek betting powered by Semaphore v4 ZK &amp; Reactive Lasna</p>
          </div>
        </div>

        <div className="topbar-actions">
          <span className="pill">Phase 1: Full ZK (Semaphore v4)</span>
          <button
            className={`btn ${mode === "sandbox" ? "btn-accent" : ""}`}
            onClick={() => setMode(mode === "sandbox" ? "live" : "sandbox")}
          >
            {mode === "sandbox" ? "Mode: Browser ZK Sandbox" : "Mode: Live Base Sepolia"}
          </button>
          <button className="btn btn-primary" onClick={connectWallet}>
            <Wallet size={15} />
            {walletAddr ? `${walletAddr.slice(0, 6)}...${walletAddr.slice(-4)}` : "Connect Wallet"}
          </button>
        </div>
      </header>

      {mode === "live" && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 260 }}>
              <label className="small muted" style={{ display: "block", marginBottom: 4 }}>
                Base Sepolia ChainSeekGame Contract Address
              </label>
              <input
                className="input mono"
                value={gameAddress}
                onChange={(e) => setGameAddress(e.target.value)}
                placeholder="0x... (paste deployed Base Sepolia ChainSeekGame address)"
              />
            </div>
            <button className="btn" style={{ marginTop: 18 }} onClick={refreshLiveRound}>
              <RefreshCw size={14} /> Refresh On-Chain
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          className="card"
          style={{
            borderColor: "rgba(248,113,113,0.45)",
            background: "rgba(248,113,113,0.1)",
            color: "#fecaca",
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <div className="stats-row">
        <div className="stat-box">
          <div className="stat-label">Active Round</div>
          <div className="stat-val">
            #{round.roundId} · {round.state}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Prize Pot</div>
          <div className="stat-val">{formatEther(round.potWei)} ETH</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Anonymity Set / Bets</div>
          <div className="stat-val">
            {round.memberCount} IDs · {round.betCount} Sealed
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Privacy Mode</div>
          <div className="stat-val" style={{ color: "#6ee7b7" }}>
            {round.zkMode ? "Semaphore v4 ZK" : "Commit-Reveal"}
          </div>
        </div>
      </div>

      <div className="grid-main">
        {/* LEFT COLUMN: Radar + Reactive Loop Controls + Activity */}
        <div>
          <div className="card">
            <div className="card-title">
              <span className="card-title-left">
                <Radar size={16} color="#10b981" /> Cross-Chain Treasure Radar
              </span>
              <span className="pill pill-blue">3 Chains Active</span>
            </div>

            <ChainRadar
              roundState={round.state}
              selectedChainIdx={selectedChain}
              winningChainIdx={round.winningChainIdx}
              stealthAddress={round.treasureStealth}
              onSelectChain={(idx) => setSelectedChain(idx)}
            />

            <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 14, flexWrap: "wrap" }}>
              {round.state === "Open" && (
                <button className="btn btn-gold" onClick={handleSimulateCloseAndReact} disabled={!!busy}>
                  <Sparkles size={15} />
                  {mode === "sandbox" ? "Close Round & Trigger Lasna RSC" : "Close Round (Base Sepolia)"}
                </button>
              )}
              {mode === "sandbox" && round.state !== "Open" && (
                <button className="btn" onClick={handleStartNewSandboxRound}>
                  <RefreshCw size={14} /> Open Next Round
                </button>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <span className="card-title-left">
                <Shield size={16} color="#38bdf8" /> 3-Hop Unlinkability Model
              </span>
            </div>
            <div className="privacy-hops">
              <div className="hop-box">
                <strong>1. Anonymous Join</strong>
                Deposit 0.0005 ETH + Semaphore v4 commitment into the round&apos;s LeanIMT group.
              </div>
              <div className="hop-box">
                <strong>2. Groth16 Sealed Bet</strong>
                Any relayer submits your ZK proof with <span className="mono">scope = roundId</span> &amp; sealed pick hash.
              </div>
              <div className="hop-box">
                <strong>3. Fresh Payout Claim</strong>
                Winners reveal <span className="mono">(chain, salt, recipient)</span> from any fresh wallet. Losers stay private.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <span>Live Event Feed</span>
              <span className="small muted">Lasna + Base + Sepolia</span>
            </div>
            <div className="log-list">
              {logs.map((l, i) => (
                <div className="log-item" key={i}>
                  <span>{l.text}</span>
                  <span className="muted mono small" style={{ whiteSpace: "nowrap" }}>
                    {l.link ? (
                      <a href={l.link} target="_blank" rel="noreferrer">
                        tx <ExternalLink size={11} />
                      </a>
                    ) : (
                      l.time
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Identity -> Join -> ZK Sealed Bet -> Reveal & Claim */}
        <div>
          <div className="card">
            <div className="card-title">
              <span className="card-title-left">
                <Lock size={16} color="#10b981" /> Step 1 — Semaphore v4 Identity &amp; Join
              </span>
              <button className="btn" style={{ padding: "5px 10px", fontSize: 11.5 }} onClick={handleRegenerateIdentity}>
                New Identity
              </button>
            </div>
            <div className="field">
              <label>Identity Commitment (safe to post on-chain; secret trapdoor stays in browser)</label>
              <div className="input mono small" style={{ wordBreak: "break-all" }}>
                {identity.commitment}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span className="small muted">
                Fixed stake: <strong>{formatEther(round.betAmountWei)} ETH</strong> (uniform denomination hides stake size)
              </span>
              <button
                className="btn btn-primary"
                onClick={handleJoinRound}
                disabled={round.state !== "Open" || !!busy}
              >
                {joinedRound ? "Joined Group ✓" : `Join Round #${round.roundId} (${formatEther(round.betAmountWei)} ETH)`}
              </button>
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <span className="card-title-left">
                <Sparkles size={16} color="#38bdf8" /> Step 2 — Generate ZK Proof &amp; Submit Sealed Bet
              </span>
              <label className="small muted" style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={round.zkMode}
                  onChange={(e) => setRound((r) => ({ ...r, zkMode: e.target.checked }))}
                  disabled={mode === "live"}
                />
                Full ZK Mode
              </label>
            </div>

            <div className="field">
              <label>Predict which chain the Reactive Lasna treasure will land on</label>
              <div className="chain-picker">
                {TARGET_CHAINS.map((c) => (
                  <button
                    key={c.chainId}
                    type="button"
                    className={`chain-btn ${selectedChain === c.idx ? "active" : ""}`}
                    onClick={() => setSelectedChain(c.idx)}
                  >
                    <span className="chain-name">{c.name}</span>
                    <span className="chain-id">Chain {c.chainId}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Fresh Payout Recipient Address (unlinkable to your deposit wallet)</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input mono"
                  value={payoutRecipient}
                  onChange={(e) => setPayoutRecipient(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPayoutRecipient(makeRandomAddress())}
                  title="Generate fresh random payout address"
                >
                  Fresh
                </button>
              </div>
            </div>

            <button
              className="btn btn-accent"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={handleGenerateAndSubmitBet}
              disabled={proving || round.state !== "Open" || !!busy}
            >
              {proving
                ? "Proving Semaphore v4 Groth16 in WASM..."
                : round.zkMode
                  ? "Generate Real Semaphore v4 Proof & Submit Sealed Bet"
                  : "Submit Commit-Reveal Sealed Bet"}
            </button>

            {latestBet && (
              <div className="proof-box mono">
                <div>
                  <span className="tag tag-green">SEALED BET STORED</span>
                  {latestBet.zkMode
                    ? `Groth16 Verified: ${latestBet.verifiedOffchain ? "YES" : "NO"} (${latestBet.proveMs}ms, depth=${latestBet.merkleTreeDepth})`
                    : "Phase 2 Commit-Reveal"}
                </div>
                <div style={{ marginTop: 6 }}>
                  <span className="muted">Hidden Pick:</span> {TARGET_CHAINS[latestBet.chainIdx]?.name} (local only)
                </div>
                <div>
                  <span className="muted">Sealed Msg (248-bit):</span> {latestBet.sealedMessage.slice(0, 28)}...
                </div>
                {latestBet.nullifier && (
                  <div>
                    <span className="muted">Nullifier (scope={latestBet.roundId}):</span>{" "}
                    {latestBet.nullifier.slice(0, 28)}...
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title">
              <span className="card-title-left">
                <Unlock size={16} color="#fbbf24" /> Step 3 — Reveal &amp; Claim Winnings
              </span>
              <span className="small muted">{savedBets.length} local receipt(s)</span>
            </div>

            {savedBets.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                Submit a sealed bet above. Your local bet salt &amp; recipient stay in browser storage until you choose to reveal a winning pick.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {savedBets.slice(0, 4).map((b, idx) => {
                  const isCurrentRound = b.roundId === round.roundId;
                  const isWin = isCurrentRound && round.winningChainIdx === b.chainIdx;
                  return (
                    <div className="hop-box" key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <div>
                        <strong>
                          Round #{b.roundId} · Pick: {TARGET_CHAINS[b.chainIdx]?.name}
                        </strong>
                        <div className="mono small muted">
                          Payout: {b.recipient.slice(0, 10)}...{b.recipient.slice(-6)}
                        </div>
                      </div>
                      <button
                        className={`btn ${isWin ? "btn-gold" : ""}`}
                        disabled={!isCurrentRound || (round.state !== "Settled" && round.state !== "Finalized")}
                        onClick={() => handleRevealAndClaim(b)}
                      >
                        {isWin ? "Reveal & Claim Pot!" : round.state === "Open" ? "Waiting for Settle" : "Not Winning Chain"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="footer">
        <div>
          Built during the <strong>Reactive Omni Buildathon (Nov–Dec 2026)</strong> · Track: Set It and Forget It
        </div>
        <div className="mono">
          Semaphore v4 (Base Sepolia): {SEMAPHORE_V4_BASE_SEPOLIA.slice(0, 10)}... · Omni System:{" "}
          {REACTIVE_SYSTEM_CONTRACT.slice(0, 10)}...
        </div>
      </footer>
    </div>
  );
}
export default App;
