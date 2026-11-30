import { useCallback, useEffect, useMemo, useState } from "react";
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
import {
  BASE_SEPOLIA_CHAIN,
  DEPLOYED,
  GAME_ABI,
  PROOF_OF_LOOP,
  TARGET_CHAINS,
} from "../config/chains";
import {
  computeSealedMessage,
  createFreshIdentity,
  generateBrowserSemaphoreProof,
  generateRandomSalt,
  type LocalIdentityState,
  type SealedBetReceipt,
} from "../lib/zk";
import type {
  ActivityEntry,
  ChainSeekGameController,
  RoundStateLabel,
  RoundView,
  VisualPulseState,
} from "../types/theme";

const STATE_LABELS: RoundStateLabel[] = ["Open", "Open", "Closed", "Settled", "Finalized"];
const STORAGE_ID_KEY = "chainseek_semaphore_identity_v4";
const STORAGE_BETS_KEY = "chainseek_sealed_bets_v4";

function makeRandomAddress(): `0x${string}` {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return toHex(bytes) as `0x${string}`;
}

function makeInitialLiveRound(): RoundView {
  return {
    roundId: PROOF_OF_LOOP.roundId,
    state: "Finalized",
    zkMode: true,
    betAmountWei: parseEther("0.0005"),
    potWei: parseEther("0.001"),
    memberCount: 2,
    betCount: 2,
    targetBlock: 0,
    winningChainIdx: PROOF_OF_LOOP.winningChainIdx,
    treasureStealth: PROOF_OF_LOOP.treasureStealth,
    revealDeadline: 0,
    winnerCount: 1,
    payoutPerWinnerWei: parseEther("0.001"),
  };
}

function makeInitialSandboxRound(): RoundView {
  return {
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
  };
}

export function useChainSeekGame(): ChainSeekGameController {
  const [mode, setModeState] = useState<"sandbox" | "live">(DEPLOYED.gameAddress ? "live" : "sandbox");
  const [gameAddress, setGameAddress] = useState<string>(DEPLOYED.gameAddress);
  const [walletAddr, setWalletAddr] = useState<`0x${string}` | null>(null);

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

  const [round, setRound] = useState<RoundView>(() =>
    DEPLOYED.gameAddress ? makeInitialLiveRound() : makeInitialSandboxRound()
  );

  const [sandboxGroup, setSandboxGroup] = useState<bigint[]>(() => [
    BigInt(createFreshIdentity("peer-alpha").commitment),
    BigInt(createFreshIdentity("peer-beta").commitment),
  ]);
  const [joinedRound, setJoinedRound] = useState<boolean>(false);

  const [selectedChain, setSelectedChain] = useState<number>(0);
  const [payoutRecipient, setPayoutRecipient] = useState<string>(() => makeRandomAddress());
  const [proving, setProving] = useState<boolean>(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pulses, setPulses] = useState<VisualPulseState>({
    betSeq: 0,
    betChainIdx: 0,
    closeSeq: 0,
    revealSeq: 0,
  });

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
      time: "LIVE #2",
      text: "Verified Round #2: Lasna RSC reacted in ~2s → Base Sepolia treasure landed at 0xca3f...1198.",
      link: "https://lasna.reactscan.net/tx/0xa111dc1b935a1fb5d3f18ece027d330779aa7c9fa38a085f36cbd5f41a19e4bb",
    },
    {
      time: new Date().toLocaleTimeString(),
      text: "ChainSeek initialized. Semaphore v4 Groth16 browser prover armed.",
    },
  ]);

  const pushLog = useCallback((text: string, link?: string) => {
    setLogs((prev) => [{ time: new Date().toLocaleTimeString(), text, link }, ...prev].slice(0, 25));
  }, []);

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

  const publicClient = useMemo(
    () =>
      createPublicClient({
        chain: BASE_SEPOLIA_CHAIN,
        transport: http("https://sepolia.base.org"),
      }),
    []
  );

  const triggerDemoPulse = useCallback(
    (kind: "bet" | "close" | "reveal") => {
      setPulses((prev) => {
        if (kind === "bet") {
          return { ...prev, betSeq: prev.betSeq + 1, betChainIdx: selectedChain };
        }
        if (kind === "close") {
          return { ...prev, closeSeq: prev.closeSeq + 1 };
        }
        return { ...prev, revealSeq: prev.revealSeq + 1 };
      });
    },
    [selectedChain]
  );

  const connectWallet = useCallback(async () => {
    setError(null);
    const eth = (window as unknown as { ethereum?: { request: (a: unknown) => Promise<unknown> } }).ethereum;
    if (!eth) {
      setError("No injected EVM wallet detected (MetaMask). Switch to Browser ZK Sandbox to test real in-browser Groth16 proofs!");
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
  }, [pushLog]);

  const refreshLiveRound = useCallback(async () => {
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
    } catch {
      // Keep live Round #2 fallback snapshot silently when offline/rate-limited
    }
  }, [gameAddress, publicClient]);

  const setMode = useCallback(
    (nextMode: "sandbox" | "live") => {
      setError(null);
      setModeState(nextMode);
      if (nextMode === "sandbox") {
        setJoinedRound(false);
        setRound(makeInitialSandboxRound());
        pushLog("Switched to Browser ZK Sandbox — generate real Semaphore v4 Groth16 proofs with no gas.");
      } else {
        setRound(makeInitialLiveRound());
        pushLog("Switched to Live Base Sepolia — syncing live contract state.");
      }
    },
    [pushLog]
  );

  useEffect(() => {
    if (mode === "live" && isAddress(gameAddress)) {
      void refreshLiveRound();
    }
  }, [mode, gameAddress, refreshLiveRound]);

  const handleRegenerateIdentity = useCallback(() => {
    const fresh = createFreshIdentity();
    setIdentity(fresh);
    setJoinedRound(false);
    pushLog(`Generated fresh Semaphore v4 identity commitment: ${fresh.commitment.slice(0, 18)}...`);
  }, [pushLog]);

  const handleJoinRound = useCallback(async () => {
    setError(null);
    if (mode === "sandbox") {
      const c = BigInt(identity.commitment);
      setSandboxGroup((prev) => (prev.includes(c) ? prev : [...prev, c]));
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
      setError("Connect wallet and ensure a deployed Base Sepolia ChainSeekGame address is configured.");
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
  }, [gameAddress, identity.commitment, mode, publicClient, pushLog, refreshLiveRound, round.betAmountWei, round.roundId, walletAddr]);

  const handleGenerateAndSubmitBet = useCallback(async () => {
    setError(null);
    if (!isAddress(payoutRecipient)) {
      setError("Enter a valid EVM payout recipient address (ideally a fresh unlinkable address).");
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
      setPulses((prev) => ({ ...prev, betSeq: prev.betSeq + 1, betChainIdx: selectedChain }));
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
          `[Sandbox] REAL Semaphore v4 Groth16 proof verified in ${proveMs}ms (depth=${proof.merkleTreeDepth})! Pick sealed.`
        );
      }

      setSavedBets((prev) => [receipt, ...prev]);
      setPulses((prev) => ({ ...prev, betSeq: prev.betSeq + 1, betChainIdx: selectedChain }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProving(false);
    }
  }, [gameAddress, identity.commitment, identity.exported, mode, payoutRecipient, publicClient, pushLog, refreshLiveRound, round.roundId, round.zkMode, sandboxGroup, selectedChain, walletAddr]);

  const handleSimulateCloseAndReact = useCallback(async () => {
    setError(null);
    setPulses((prev) => ({ ...prev, closeSeq: prev.closeSeq + 1 }));

    if (mode === "live") {
      if (!walletAddr || !isAddress(gameAddress)) {
        setError("Connect wallet to call closeRound on Base Sepolia.");
        return;
      }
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

    setRound((prev) => ({ ...prev, state: "Closed" }));
    pushLog(`[Sandbox] Round #${round.roundId} closed on Base Sepolia → RoundClosed(seed) emitted.`);

    window.setTimeout(() => {
      const seedBytes = generateRandomSalt();
      const seedNum = BigInt(seedBytes);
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
      setPulses((prev) => ({ ...prev, revealSeq: prev.revealSeq + 1 }));
      pushLog(
        `[Sandbox] Lasna RSC reacted! Dispatched TreasureLanded → ${dest.name} (stealth ${stealthAddr.slice(0, 10)}...) + settleRound → Base Sepolia.`
      );
    }, 1200);
  }, [gameAddress, mode, publicClient, pushLog, refreshLiveRound, round.roundId, walletAddr]);

  const handleRevealAndClaim = useCallback(
    async (bet: SealedBetReceipt) => {
      setError(null);
      if (round.winningChainIdx !== bet.chainIdx) {
        setError("This sealed bet picked a different chain — keep it unrevealed to preserve privacy!");
        return;
      }

      setPulses((prev) => ({ ...prev, revealSeq: prev.revealSeq + 1 }));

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

      if (!walletAddr || !isAddress(gameAddress)) {
        setError("Connect any fresh wallet on Base Sepolia to submit revealWinningBet.");
        return;
      }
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
    },
    [gameAddress, mode, publicClient, pushLog, refreshLiveRound, round.potWei, round.winningChainIdx, walletAddr]
  );

  const handleClaimPayout = useCallback(
    async (bet: SealedBetReceipt) => {
      setError(null);
      if (mode === "sandbox") {
        pushLog(`[Sandbox] Payout already credited to ${bet.recipient.slice(0, 10)}...`);
        return;
      }
      if (!walletAddr || !isAddress(gameAddress)) {
        setError("Connect wallet on Base Sepolia to call claimPayout.");
        return;
      }
      setBusy("Claiming payout...");
      try {
        const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
        const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
        const hash = await wc.writeContract({
          address: gameAddress as `0x${string}`,
          abi: GAME_ABI,
          functionName: "claimPayout",
          args: [BigInt(bet.roundId), bet.recipient],
        });
        pushLog(`claimPayout tx: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
        await publicClient.waitForTransactionReceipt({ hash });
        await refreshLiveRound();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [gameAddress, mode, publicClient, pushLog, refreshLiveRound, walletAddr]
  );

  const handleStartNewSandboxRound = useCallback(() => {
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
  }, [pushLog, round]);

  const latestBet = useMemo(
    () => savedBets.find((b) => b.roundId === round.roundId) || null,
    [savedBets, round.roundId]
  );

  return {
    mode,
    setMode,
    gameAddress,
    setGameAddress,
    walletAddr,
    connectWallet,
    refreshLiveRound,
    identity,
    handleRegenerateIdentity,
    round,
    setZkModeLocal: (zk: boolean) => setRound((r) => ({ ...r, zkMode: zk })),
    joinedRound,
    handleJoinRound,
    selectedChain,
    setSelectedChain,
    payoutRecipient,
    setPayoutRecipient,
    regenerateRecipient: () => setPayoutRecipient(makeRandomAddress()),
    proving,
    busy,
    error,
    clearError: () => setError(null),
    savedBets,
    latestBet,
    handleGenerateAndSubmitBet,
    handleSimulateCloseAndReact,
    handleRevealAndClaim,
    handleClaimPayout,
    handleStartNewSandboxRound,
    logs,
    pulses,
    triggerDemoPulse,
  };
}
