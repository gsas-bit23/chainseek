import { RELAYER } from "../config/chains";

export type RelayFn = "submitSealedBet" | "revealWinningBet" | "claimPayout";

export interface RelayResult {
  hash: `0x${string}`;
  from: `0x${string}`;
  status: "success" | "reverted" | "pending";
  explorer: string;
}

/** True if the relayer serves this game contract (it only relays to the live ChainSeekGame). */
export function relayerServes(gameAddress: string): boolean {
  return gameAddress.toLowerCase() === RELAYER.gameAddress.toLowerCase();
}

/**
 * POST a whitelisted ChainSeekGame call to the gasless relayer. Args are plain JSON (bigints as decimal
 * strings); the server validates, ABI-encodes, simulates and only then signs with the relayer wallet.
 */
export async function relayCall(fn: RelayFn, args: Record<string, unknown>): Promise<RelayResult> {
  let res: Response;
  try {
    res = await fetch(RELAYER.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fn, chainId: 84532, to: RELAYER.gameAddress, args }),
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
