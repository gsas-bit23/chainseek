import type { AbiEvent } from "viem";

/** Minimal client surface we need (structural, so chain-specific viem clients such as Base's fit). */
export interface LogClient {
  getLogs: (args: {
    address: `0x${string}`;
    event: AbiEvent;
    args?: never;
    fromBlock: bigint;
    toBlock: bigint;
  }) => Promise<ReadonlyArray<{ blockNumber: bigint | null }>>;
}

/**
 * The public Base Sepolia RPC (https://sepolia.base.org) rejects eth_getLogs spanning more than
 * 200 blocks ("eth_getLogs is limited to a 200 range"), so every live log query is chunked.
 */
export const LOG_CHUNK_BLOCKS = 200n;
/** Chunks fetched in parallel per batch (keeps public-RPC load modest). */
export const LOG_CONCURRENCY = 5;
/** How far below targetBlock we search for RoundOpened (~11h of 2s Base blocks). */
export const MAX_OPEN_LOOKBACK_BLOCKS = 20_000n;
/** Recent window used if RoundOpened cannot be located. */
export const FALLBACK_WINDOW_BLOCKS = 20_000n;

type Range = { from: bigint; to: bigint };

function chunkRanges(from: bigint, to: bigint, descending: boolean): Range[] {
  const ranges: Range[] = [];
  for (let start = from; start <= to; start += LOG_CHUNK_BLOCKS) {
    const end = start + LOG_CHUNK_BLOCKS - 1n < to ? start + LOG_CHUNK_BLOCKS - 1n : to;
    ranges.push({ from: start, to: end });
  }
  return descending ? ranges.reverse() : ranges;
}

/**
 * Fetch logs over [fromBlock, toBlock] in ascending 200-block chunks (LOG_CONCURRENCY at a time).
 * If `stopAfter` is given, stops as soon as at least that many logs have been collected
 * (e.g. the round's on-chain memberCount), so a long-open round does not scan to the chain tip.
 */
export async function getLogsChunked<T = unknown>(
  client: LogClient,
  params: {
    address: `0x${string}`;
    event: AbiEvent;
    args?: Record<string, unknown>;
    fromBlock: bigint;
    toBlock: bigint;
    stopAfter?: number;
  }
): Promise<T[]> {
  const out: T[] = [];
  const ranges = chunkRanges(params.fromBlock, params.toBlock, false);
  for (let i = 0; i < ranges.length; i += LOG_CONCURRENCY) {
    const batch = ranges.slice(i, i + LOG_CONCURRENCY);
    const results = await Promise.all(
      batch.map((r) =>
        client.getLogs({
          address: params.address,
          event: params.event,
          args: params.args as never,
          fromBlock: r.from,
          toBlock: r.to,
        })
      )
    );
    for (const logs of results) out.push(...(logs as unknown as T[]));
    if (params.stopAfter !== undefined && params.stopAfter > 0 && out.length >= params.stopAfter) break;
  }
  return out;
}

/**
 * Locate the block a round was opened in by scanning backwards (newest chunk first) for
 * RoundOpened(roundId). openRound and retargetRound both set targetBlock = block.number + offset,
 * so the open block is always <= targetBlock and the scan starts at min(latest, targetBlock).
 * Returns null if not found within MAX_OPEN_LOOKBACK_BLOCKS.
 */
export async function findRoundOpenBlock(
  client: LogClient,
  params: { address: `0x${string}`; event: AbiEvent; roundId: bigint; targetBlock: bigint; latest: bigint }
): Promise<bigint | null> {
  const top = params.targetBlock > 0n && params.targetBlock < params.latest ? params.targetBlock : params.latest;
  const floor = top > MAX_OPEN_LOOKBACK_BLOCKS ? top - MAX_OPEN_LOOKBACK_BLOCKS : 0n;
  const ranges = chunkRanges(floor, top, true);
  for (let i = 0; i < ranges.length; i += LOG_CONCURRENCY) {
    const batch = ranges.slice(i, i + LOG_CONCURRENCY);
    const results = await Promise.all(
      batch.map((r) =>
        client.getLogs({
          address: params.address,
          event: params.event,
          args: { roundId: params.roundId } as never,
          fromBlock: r.from,
          toBlock: r.to,
        })
      )
    );
    for (let j = 0; j < results.length; j++) {
      const hit = results[j][0];
      if (hit) return hit.blockNumber ?? batch[j].from;
    }
  }
  return null;
}
