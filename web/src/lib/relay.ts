import { RELAYER } from "../config/chains";

export type RelayFn =
  | "poolJoinRound"
  | "poolWithdraw"
  | "submitSealedBet"
  | "revealWinningBet"
  | "claimPayout";

export interface RelayResult {
  hash: `0x${string}`;
  from: `0x${string}`;
  to?: `0x${string}`;
  status: "success" | "reverted" | "pending";
  explorer: string;
}

/** True if the relayer serves this game contract (it only relays to the live ChainSeekGame). */
export function relayerServes(gameAddress: string): boolean {
  return gameAddress.toLowerCase() === RELAYER.gameAddress.toLowerCase();
}

/** True if the relayer serves this SeekerPool contract. */
export function relayerServesPool(poolAddress: string): boolean {
  return poolAddress.toLowerCase() === RELAYER.poolAddress.toLowerCase();
}

/**
 * POST a whitelisted ChainSeekGame or SeekerPool call to the gasless relayer.
 * Args are plain JSON (bigints as decimal strings); the server validates, ABI-encodes,
 * simulates, and only then signs with the relayer wallet.
 */
export async function relayCall(fn: RelayFn, args: Record<string, unknown>): Promise<RelayResult> {
  const to = fn === "poolJoinRound" || fn === "poolWithdraw" ? RELAYER.poolAddress : RELAYER.gameAddress;
  let res: Response;
  try {
    res = await fetch(RELAYER.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fn, chainId: 84532, to, args }),
    });
  } catch (e) {
    throw new Error(`Relayer unreachable (${(e as Error).message}). Switch to "own wallet" to send directly.`);
  }
  const data = (await res.json().catch(() => null)) as (Partial<RelayResult> & { ok?: boolean; error?: string }) | null;
  if (!res.ok || !data?.ok || !data.hash) {
    throw new Error(`Relayer: ${data?.error || `HTTP ${res.status}`}`);
  }
  return data as RelayResult;
}
