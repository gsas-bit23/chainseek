import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  PLAYABLE_CHAINS,
  POOL_ABI,
  PROOF_OF_LOOP,
  TARGET_CHAINS,
} from "../config/chains";
import {
  computePoolJoinActionHash,
  computePoolWithdrawActionHash,
  computeSealedMessage,
  createFreshIdentity,
  createPoolNote,
  generateBrowserPoolSpendProof,
  generateBrowserSemaphoreProof,
  generateRandomSalt,
  type LocalIdentityState,
  type SealedBetReceipt,
} from "../lib/zk";
import { relayCall, relayerServes, relayerServesPool } from "../lib/relay";
import { FALLBACK_WINDOW_BLOCKS, findRoundOpenBlock, getLogsChunked, type LogClient } from "../lib/logs";
import type {
  ActivityEntry,
  ChainSeekGameController,
  GameMode,
  JoinVia,
  RoundStateLabel,
  RoundView,
  SendVia,
  StoredBetReceipt,
  StoredPoolNote,
  VisualPulseState,
} from "../types/theme";

const STATE_LABELS: RoundStateLabel[] = ["Open", "Open", "Closed", "Settled", "Finalized"];
const STORAGE_ID_KEY = "chainseek_semaphore_identity_v4";
/**
 * v5 receipts carry `mode` + `gameAddress` (+ `sandboxSession` for sandbox). Legacy v4 receipts were
 * untagged (matched by roundId only), so they are intentionally NOT read: they could make a sandbox
 * Round #2 receipt look like it belongs to live Round #2.
 */
const STORAGE_BETS_KEY = "chainseek_sealed_bets_v5";
const LEGACY_BETS_KEY = "chainseek_sealed_bets_v4";
const STORAGE_POOL_NOTES_KEY = "chainseek_pool_notes_v1";

const ROUND_OPENED_EVENT = GAME_ABI.find((x) => x.type === "event" && x.name === "RoundOpened") as never;
const MEMBER_JOINED_EVENT = GAME_ABI.find((x) => x.type === "event" && x.name === "MemberJoined") as never;
const POOL_DEPOSITED_EVENT = POOL_ABI.find((x) => x.type === "event" && x.name === "Deposited") as never;

function makeNonce(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return toHex(bytes).slice(2);
}

function isStoredReceipt(x: unknown): x is StoredBetReceipt {
  const r = x as Partial<StoredBetReceipt> | null;
  return (
    !!r &&
    typeof r.id === "string" &&
    (r.mode === "sandbox" || r.mode === "live") &&
    typeof r.gameAddress === "string" &&
    typeof r.roundId === "number"
  );
}

function loadStoredBets(): StoredBetReceipt[] {
  try {
    const raw = localStorage.getItem(STORAGE_BETS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // Strip any legacy *From wallet fields from older builds so no wallet address remains in localStorage.
    return parsed.filter(isStoredReceipt).map((b) => {
      const clean = { ...b } as StoredBetReceipt & Record<string, unknown>;
      delete clean.betFrom;
      delete clean.revealFrom;
      delete clean.claimFrom;
      return clean as StoredBetReceipt;
    });
  } catch {
    return [];
  }
}

function isStoredPoolNote(x: unknown): x is StoredPoolNote {
  const n = x as Partial<StoredPoolNote> | null;
  return (
    !!n &&
    typeof n.id === "string" &&
    (n.mode === "sandbox" || n.mode === "live") &&
    typeof n.poolAddress === "string" &&
    typeof n.nullifier === "string" &&
    typeof n.secret === "string" &&
    typeof n.commitment === "string" &&
    typeof n.nullifierHash === "string"
  );
}

function loadStoredPoolNotes(): StoredPoolNote[] {
  try {
    const raw = localStorage.getItem(STORAGE_POOL_NOTES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // Purge spent notes and strip deposit/spend tx metadata so localStorage never links deposit tx <-> spend tx/round.
    return parsed
      .filter(isStoredPoolNote)
      .filter((n) => !n.spentAt)
      .map((n) => ({
        id: n.id,
        mode: n.mode,
        poolAddress: n.poolAddress,
        nullifier: n.nullifier,
        secret: n.secret,
        commitment: n.commitment,
        nullifierHash: n.nullifierHash,
        leafIndex: n.leafIndex,
        depositedAt: n.depositedAt,
      }));
  } catch {
    return [];
  }
}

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
    potWei: parseEther(PROOF_OF_LOOP.potETH),
    memberCount: PROOF_OF_LOOP.memberCount,
    betCount: PROOF_OF_LOOP.memberCount,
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
  const [mode, setModeState] = useState<GameMode>(DEPLOYED.gameAddress ? "live" : "sandbox");
  const [gameAddress, setGameAddress] = useState<string>(DEPLOYED.gameAddress);
  const poolAddress = DEPLOYED.poolAddress;
  const [walletAddr, setWalletAddr] = useState<`0x${string}` | null>(null);
  // Live mode: pool-join, bet, reveal, claim, and withdraw go through the free gasless relayer by default.
  const [sendVia, setSendVia] = useState<SendVia>("relayer");
  const [joinVia, setJoinVia] = useState<JoinVia>("pool");
  const [poolDepositCount, setPoolDepositCount] = useState<number>(0);
  const [poolProving, setPoolProving] = useState<boolean>(false);
  const [allPoolNotes, setAllPoolNotes] = useState<StoredPoolNote[]>(loadStoredPoolNotes);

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

  // All receipts across modes/contracts; only the current scope is exposed to the UI.
  const [allBets, setAllBets] = useState<StoredBetReceipt[]>(loadStoredBets);
  // Sandbox rounds restart at #1 each session; bind sandbox receipts to this session's nonce.
  const [sandboxSession, setSandboxSession] = useState<string>(makeNonce);
  // Cache of RoundOpened block per `${gameAddress}:${roundId}` for bounded getLogs.
  const openBlockCache = useRef<Map<string, bigint>>(new Map());

  const [logs, setLogs] = useState<ActivityEntry[]>([
    {
      time: `LIVE #${PROOF_OF_LOOP.roundId}`,
      text: PROOF_OF_LOOP.summaryLine,
      link: PROOF_OF_LOOP.lasnaReactUrl,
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
      localStorage.setItem(STORAGE_BETS_KEY, JSON.stringify(allBets));
      localStorage.removeItem(LEGACY_BETS_KEY);
    } catch {}
  }, [allBets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_POOL_NOTES_KEY, JSON.stringify(allPoolNotes));
    } catch {}
  }, [allPoolNotes]);

  const scopeAddress = gameAddress.toLowerCase();
  const poolScope = poolAddress.toLowerCase();

  const poolNotes = useMemo(
    () => allPoolNotes.filter((n) => n.mode === mode && n.poolAddress === poolScope),
    [allPoolNotes, mode, poolScope]
  );

  const removePoolNote = useCallback((id: string) => {
    setAllPoolNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const savedBets = useMemo(
    () => allBets.filter((b) => b.mode === mode && b.gameAddress === scopeAddress),
    [allBets, mode, scopeAddress]
  );

  const isBetForCurrentRound = useCallback(
    (b: StoredBetReceipt) =>
      b.mode === mode &&
      b.gameAddress === scopeAddress &&
      b.roundId === round.roundId &&
      (mode === "live" || b.sandboxSession === sandboxSession),
    [mode, round.roundId, sandboxSession, scopeAddress]
  );

  const makeStoredReceipt = useCallback(
    (r: SealedBetReceipt): StoredBetReceipt => ({
      ...r,
      id: makeNonce(),
      mode,
      gameAddress: scopeAddress,
      sandboxSession: mode === "sandbox" ? sandboxSession : undefined,
      createdAt: Date.now(),
    }),
    [mode, sandboxSession, scopeAddress]
  );

  const patchBet = useCallback((id: string, patch: Partial<StoredBetReceipt>) => {
    setAllBets((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }, []);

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
      if (isAddress(poolAddress)) {
        try {
          const nextIdx = (await publicClient.readContract({
            address: poolAddress as `0x${string}`,
            abi: POOL_ABI,
            functionName: "nextIndex",
          })) as number;
          setPoolDepositCount(Number(nextIdx));
        } catch {
          // ignore if pool RPC fails transiently
        }
      }
    } catch {
      // Keep the latest verified round snapshot silently when offline/rate-limited
    }
  }, [gameAddress, poolAddress, publicClient]);

  const setMode = useCallback(
    (nextMode: GameMode) => {
      setError(null);
      setModeState(nextMode);
      if (nextMode === "sandbox") {
        setJoinedRound(false);
        setSandboxSession(makeNonce());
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

  const loadPoolCommitments = useCallback(async (): Promise<bigint[]> => {
    const addr = poolAddress as `0x${string}`;
    const total = Number(
      await publicClient.readContract({
        address: addr,
        abi: POOL_ABI,
        functionName: "nextIndex",
      })
    );
    if (total === 0) return [];
    const latest = await publicClient.getBlockNumber();
    const events = await getLogsChunked<{ args: { commitment: bigint; leafIndex: number } }>(
      publicClient as unknown as LogClient,
      {
        address: addr,
        event: POOL_DEPOSITED_EVENT,
        fromBlock: DEPLOYED.poolDeployBlock,
        toBlock: latest,
        stopAfter: total,
      }
    );
    events.sort((a, b) => Number(a.args.leafIndex) - Number(b.args.leafIndex));
    return events.map((ev) => ev.args.commitment);
  }, [poolAddress, publicClient]);

  const handleDepositToPool = useCallback(async () => {
    setError(null);
    const noteSecret = createPoolNote();

    if (mode === "sandbox") {
      const stored: StoredPoolNote = {
        ...noteSecret,
        id: makeNonce(),
        mode: "sandbox",
        poolAddress: poolScope,
        leafIndex: poolNotes.length,
        depositedAt: Date.now(),
      };
      setAllPoolNotes((prev) => [stored, ...prev]);
      pushLog(
        `[Sandbox] Deposited 0.0005 ETH note into SeekerPool (commitment ${noteSecret.commitment.slice(0, 14)}…).`
      );
      return;
    }

    if (!walletAddr || !isAddress(poolAddress)) {
      setError("Connect your wallet on Base Sepolia to deposit 0.0005 ETH into the Seeker Pool.");
      return;
    }

    setBusy("Depositing note to Seeker Pool...");
    try {
      const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
      const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
      const hash = await wc.writeContract({
        address: poolAddress as `0x${string}`,
        abi: POOL_ABI,
        functionName: "deposit",
        args: [BigInt(noteSecret.commitment)],
        value: round.betAmountWei,
      });
      pushLog(
        `SeekerPool deposit sent (0.0005 ETH): ${hash.slice(0, 12)}...`,
        `https://sepolia.basescan.org/tx/${hash}`
      );
      await publicClient.waitForTransactionReceipt({ hash });
      const stored: StoredPoolNote = {
        ...noteSecret,
        id: makeNonce(),
        mode: "live",
        poolAddress: poolScope,
        depositedAt: Date.now(),
      };
      setAllPoolNotes((prev) => [stored, ...prev]);
      await refreshLiveRound();
      pushLog(
        `Saved shielded pool note locally (commitment ${noteSecret.commitment.slice(0, 14)}…). Join any round privately via relayer.`
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [mode, poolAddress, poolNotes.length, poolScope, publicClient, pushLog, refreshLiveRound, round.betAmountWei, walletAddr]);

  const handleWithdrawFromPool = useCallback(
    async (note: StoredPoolNote) => {
      setError(null);
      if (note.spentAt) return;
      if (!isAddress(payoutRecipient)) {
        setError("Enter a valid EVM address in Payout address before withdrawing.");
        return;
      }
      const recipient = payoutRecipient as `0x${string}`;

      if (mode === "sandbox") {
        removePoolNote(note.id);
        pushLog(`[Sandbox] Withdrew unused pool note to ${recipient.slice(0, 10)}… (gasless relayer).`);
        return;
      }

      setPoolProving(true);
      setBusy("Proving pool withdrawal...");
      try {
        const commitments = await loadPoolCommitments();
        const leafIndex = commitments.findIndex((c) => c === BigInt(note.commitment));
        if (leafIndex < 0) {
          throw new Error("Pool deposit commitment not found on-chain yet. Wait a block and retry.");
        }
        const actionHash = computePoolWithdrawActionHash(BASE_SEPOLIA_CHAIN.id, poolAddress, recipient);
        pushLog("Generating SeekerPool Groth16 withdrawal proof in browser (snarkjs WASM)...");
        const { proof, root, nullifierHash, proveMs, verified } = await generateBrowserPoolSpendProof({
          note,
          commitments,
          leafIndex,
          actionHash,
        });
        if (!verified) throw new Error("Generated SeekerPool withdrawal proof failed local verification.");

        const useRelayer = sendVia === "relayer" && relayerServesPool(poolAddress);
        let hash: `0x${string}`;
        if (useRelayer) {
          const res = await relayCall("poolWithdraw", {
            proof,
            root: root.toString(),
            nullifierHash: nullifierHash.toString(),
            recipient,
          });
          hash = res.hash;
          pushLog(
            `Pool withdraw relayed from ${res.from.slice(0, 8)}… (${proveMs}ms proof) → ${recipient.slice(0, 8)}…`,
            res.explorer
          );
          if (res.status !== "success") await publicClient.waitForTransactionReceipt({ hash });
        } else {
          if (!walletAddr) {
            throw new Error("Connect a fresh wallet or switch to the relayer to submit the withdrawal.");
          }
          const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
          const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
          hash = await wc.writeContract({
            address: poolAddress as `0x${string}`,
            abi: POOL_ABI,
            functionName: "withdraw",
            args: [
              {
                pA: [BigInt(proof.pA[0]), BigInt(proof.pA[1])],
                pB: [
                  [BigInt(proof.pB[0][0]), BigInt(proof.pB[0][1])],
                  [BigInt(proof.pB[1][0]), BigInt(proof.pB[1][1])],
                ],
                pC: [BigInt(proof.pC[0]), BigInt(proof.pC[1])],
              },
              root,
              nullifierHash,
              recipient,
            ],
          });
          pushLog(`Pool withdraw tx: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
          await publicClient.waitForTransactionReceipt({ hash });
        }
        removePoolNote(note.id);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPoolProving(false);
        setBusy(null);
      }
    },
    [loadPoolCommitments, mode, payoutRecipient, poolAddress, publicClient, pushLog, removePoolNote, sendVia, walletAddr]
  );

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
      const unspent = poolNotes.find((n) => !n.spentAt);
      if (unspent) {
        removePoolNote(unspent.id);
      }
      pushLog(
        `[Sandbox] Joined Round #${round.roundId} anonymity group with commitment ${identity.commitment.slice(0, 16)}... (+0.0005 ETH)`
      );
      return;
    }

    // Default live path: anonymous join from shielded SeekerPool via Groth16 proof + gasless relayer
    if (joinVia === "pool") {
      const note = poolNotes.find((n) => !n.spentAt);
      if (!note) {
        setError("No unspent Seeker Pool note in this browser. Deposit 0.0005 ETH to the pool first, or choose Direct wallet fallback.");
        return;
      }
      setPoolProving(true);
      setBusy("Proving anonymous pool join...");
      try {
        const commitments = await loadPoolCommitments();
        const leafIndex = commitments.findIndex((c) => c === BigInt(note.commitment));
        if (leafIndex < 0) {
          throw new Error("Pool deposit commitment not found on-chain yet. Wait a block and retry.");
        }
        const roundIdBn = BigInt(round.roundId);
        const idCommitmentBn = BigInt(identity.commitment);
        const actionHash = computePoolJoinActionHash(
          BASE_SEPOLIA_CHAIN.id,
          poolAddress,
          roundIdBn,
          idCommitmentBn
        );
        pushLog("Generating SeekerPool Groth16 spend proof in browser (snarkjs WASM)...");
        const { proof, root, nullifierHash, proveMs, verified } = await generateBrowserPoolSpendProof({
          note,
          commitments,
          leafIndex,
          actionHash,
        });
        if (!verified) throw new Error("Generated SeekerPool spend proof failed local verification.");

        const useRelayer = sendVia === "relayer" && relayerServesPool(poolAddress) && relayerServes(gameAddress);
        let hash: `0x${string}`;
        if (useRelayer) {
          const res = await relayCall("poolJoinRound", {
            proof,
            root: root.toString(),
            nullifierHash: nullifierHash.toString(),
            roundId: String(round.roundId),
            identityCommitment: identity.commitment,
          });
          hash = res.hash;
          pushLog(
            `Joined Round #${round.roundId} from SeekerPool via relayer ${res.from.slice(0, 8)}… (${proveMs}ms proof). Tx: ${hash.slice(0, 12)}...`,
            res.explorer
          );
          if (res.status !== "success") await publicClient.waitForTransactionReceipt({ hash });
        } else {
          if (!walletAddr) {
            throw new Error("Connect a fresh wallet or switch to the relayer to submit the pool join proof.");
          }
          const eth = (window as unknown as { ethereum: Parameters<typeof custom>[0] }).ethereum;
          const wc = createWalletClient({ account: walletAddr, chain: BASE_SEPOLIA_CHAIN, transport: custom(eth) });
          hash = await wc.writeContract({
            address: poolAddress as `0x${string}`,
            abi: POOL_ABI,
            functionName: "joinRound",
            args: [
              {
                pA: [BigInt(proof.pA[0]), BigInt(proof.pA[1])],
                pB: [
                  [BigInt(proof.pB[0][0]), BigInt(proof.pB[0][1])],
                  [BigInt(proof.pB[1][0]), BigInt(proof.pB[1][1])],
                ],
                pC: [BigInt(proof.pC[0]), BigInt(proof.pC[1])],
              },
              root,
              nullifierHash,
              roundIdBn,
              idCommitmentBn,
            ],
          });
          pushLog(`SeekerPool joinRound tx sent: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
          await publicClient.waitForTransactionReceipt({ hash });
        }
        removePoolNote(note.id);
        setJoinedRound(true);
        await refreshLiveRound();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPoolProving(false);
        setBusy(null);
      }
      return;
    }

    // Direct wallet fallback (public joinRound on ChainSeekGame)
    if (!walletAddr || !isAddress(gameAddress)) {
      setError("Connect wallet and ensure a deployed Base Sepolia ChainSeekGame address is configured.");
      return;
    }
    setBusy("Joining round directly...");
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
      pushLog(`Direct joinRound tx sent: ${hash.slice(0, 12)}...`, `https://sepolia.basescan.org/tx/${hash}`);
      await publicClient.waitForTransactionReceipt({ hash });
      setJoinedRound(true);
      await refreshLiveRound();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [gameAddress, identity.commitment, joinVia, loadPoolCommitments, mode, poolAddress, poolNotes, publicClient, pushLog, refreshLiveRound, removePoolNote, round.betAmountWei, round.roundId, sendVia, walletAddr]);

  const handleGenerateAndSubmitBet = useCallback(async () => {
    setError(null);
    if (!TARGET_CHAINS[selectedChain]) {
      setError("Pick one of the three destination chains.");
      return;
    }
    const useRelayer = mode === "live" && sendVia === "relayer" && relayerServes(gameAddress);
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
      setAllBets((prev) => [makeStoredReceipt(receipt), ...prev]);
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
        const addr = gameAddress as `0x${string}`;
        const roundIdBn = BigInt(round.roundId);
        const latest = await publicClient.getBlockNumber();
        const cacheKey = `${addr.toLowerCase()}:${round.roundId}`;
        let fromBlock = openBlockCache.current.get(cacheKey) ?? null;
        if (fromBlock === null) {
          fromBlock = await findRoundOpenBlock(publicClient as unknown as LogClient, {
            address: addr,
            event: ROUND_OPENED_EVENT,
            roundId: roundIdBn,
            targetBlock: BigInt(round.targetBlock),
            latest,
          });
          if (fromBlock !== null) openBlockCache.current.set(cacheKey, fromBlock);
        }
        if (fromBlock === null) {
          fromBlock = latest > FALLBACK_WINDOW_BLOCKS ? latest - FALLBACK_WINDOW_BLOCKS : 0n;
          pushLog(`RoundOpened(#${round.roundId}) not found nearby — scanning the last ${FALLBACK_WINDOW_BLOCKS} blocks for members.`);
        }
        const events = await getLogsChunked<{ args: { identityCommitment: bigint } }>(publicClient as unknown as LogClient, {
          address: addr,
          event: MEMBER_JOINED_EVENT,
          args: { roundId: roundIdBn },
          fromBlock,
          toBlock: latest,
          // Stop once every on-chain member has been seen (avoids scanning to the tip on long rounds).
          stopAfter: round.memberCount,
        });
        commitments = events.map((ev) => ev.args.identityCommitment);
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

      const receipt: SealedBetReceipt & Pick<StoredBetReceipt, "betTx"> = {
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

      if (mode === "live" && useRelayer) {
        const res = await relayCall("submitSealedBet", {
          roundId: String(round.roundId),
          proof: {
            merkleTreeDepth: String(proof.merkleTreeDepth),
            merkleTreeRoot: String(proof.merkleTreeRoot),
            nullifier: String(proof.nullifier),
            message: String(proof.message),
            scope: String(proof.scope),
            points: proof.points.map((p) => String(p)),
          },
        });
        pushLog(
          `Sealed bet relayed gaslessly from relayer ${res.from.slice(0, 8)}… (proof ${proveMs}ms). Tx: ${res.hash.slice(0, 12)}...`,
          res.explorer
        );
        receipt.betTx = res.hash;
        if (res.status !== "success") await publicClient.waitForTransactionReceipt({ hash: res.hash });
        await refreshLiveRound();
      } else if (mode === "live") {
        if (!walletAddr || !isAddress(gameAddress)) {
          throw new Error("Connect a wallet (ideally a fresh one) or switch to the relayer to submit the proof on Base Sepolia.");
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
        receipt.betTx = hash;
        await publicClient.waitForTransactionReceipt({ hash });
        await refreshLiveRound();
      } else {
        setRound((prev) => ({ ...prev, betCount: prev.betCount + 1 }));
        pushLog(
          `[Sandbox] REAL Semaphore v4 Groth16 proof verified in ${proveMs}ms (depth=${proof.merkleTreeDepth})! Pick sealed.`
        );
      }

      setAllBets((prev) => [makeStoredReceipt(receipt), ...prev]);
      setPulses((prev) => ({ ...prev, betSeq: prev.betSeq + 1, betChainIdx: selectedChain }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProving(false);
    }
  }, [gameAddress, identity.commitment, identity.exported, makeStoredReceipt, mode, payoutRecipient, publicClient, pushLog, refreshLiveRound, round.memberCount, round.roundId, round.targetBlock, round.zkMode, sandboxGroup, selectedChain, sendVia, walletAddr]);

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
      const winIdx = PLAYABLE_CHAINS[Number(seedNum % BigInt(PLAYABLE_CHAINS.length))].idx;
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
    async (bet: StoredBetReceipt) => {
      setError(null);
      if (!isBetForCurrentRound(bet)) {
        setError("This receipt belongs to a different round, mode, or contract.");
        return;
      }
      if (bet.claimedAt || (mode === "live" && bet.revealedAt)) {
        // Already revealed/claimed — never re-submit or append duplicate log lines.
        return;
      }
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
        const now = Date.now();
        patchBet(bet.id, { revealedAt: now, claimedAt: now });
        pushLog(
          `[Sandbox] Revealed winning bet from fresh address & claimed ${formatEther(round.potWei)} ETH to unlinkable recipient ${bet.recipient.slice(0, 10)}...!`
        );
        return;
      }

      const useRelayer = sendVia === "relayer" && relayerServes(gameAddress);
      if (useRelayer) {
        setBusy("Revealing winning bet via relayer...");
        try {
          const res = await relayCall("revealWinningBet", {
            roundId: String(bet.roundId),
            chainIdx: bet.chainIdx,
            salt: bet.salt,
            recipient: bet.recipient,
          });
          pushLog(`revealWinningBet relayed from ${res.from.slice(0, 8)}…: ${res.hash.slice(0, 12)}...`, res.explorer);
          const rcpt = res.status === "success" ? { status: "success" as const } : await publicClient.waitForTransactionReceipt({ hash: res.hash });
          if (rcpt.status === "success") patchBet(bet.id, { revealedAt: Date.now(), revealTx: res.hash });
          await refreshLiveRound();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(null);
        }
        return;
      }
      if (!walletAddr || !isAddress(gameAddress)) {
        setError("Connect any fresh wallet on Base Sepolia (or switch to the relayer) to submit revealWinningBet.");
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
        const rcpt = await publicClient.waitForTransactionReceipt({ hash });
        if (rcpt.status === "success") patchBet(bet.id, { revealedAt: Date.now(), revealTx: hash });
        await refreshLiveRound();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [gameAddress, isBetForCurrentRound, mode, patchBet, publicClient, pushLog, refreshLiveRound, round.potWei, round.winningChainIdx, sendVia, walletAddr]
  );

  const handleClaimPayout = useCallback(
    async (bet: StoredBetReceipt) => {
      setError(null);
      if (!isBetForCurrentRound(bet) || bet.claimedAt) return;
      if (mode === "sandbox") {
        pushLog(`[Sandbox] Payout already credited to ${bet.recipient.slice(0, 10)}...`);
        return;
      }
      if (sendVia === "relayer" && relayerServes(gameAddress)) {
        setBusy("Claiming payout via relayer...");
        try {
          const res = await relayCall("claimPayout", { roundId: String(bet.roundId), recipient: bet.recipient });
          pushLog(`claimPayout relayed from ${res.from.slice(0, 8)}…: ${res.hash.slice(0, 12)}...`, res.explorer);
          const rcpt = res.status === "success" ? { status: "success" as const } : await publicClient.waitForTransactionReceipt({ hash: res.hash });
          if (rcpt.status === "success") patchBet(bet.id, { claimedAt: Date.now(), claimTx: res.hash });
          await refreshLiveRound();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(null);
        }
        return;
      }
      if (!walletAddr || !isAddress(gameAddress)) {
        setError("Connect wallet on Base Sepolia (or switch to the relayer) to call claimPayout.");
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
        const rcpt = await publicClient.waitForTransactionReceipt({ hash });
        if (rcpt.status === "success") patchBet(bet.id, { claimedAt: Date.now(), claimTx: hash });
        await refreshLiveRound();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [gameAddress, isBetForCurrentRound, mode, patchBet, publicClient, pushLog, refreshLiveRound, sendVia, walletAddr]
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

  const latestBet = useMemo(() => savedBets.find(isBetForCurrentRound) || null, [savedBets, isBetForCurrentRound]);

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
    joinVia,
    setJoinVia,
    poolAddress,
    poolDepositCount,
    poolNotes,
    poolProving,
    handleDepositToPool,
    handleWithdrawFromPool,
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
    isBetForCurrentRound,
    sendVia,
    setSendVia,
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
