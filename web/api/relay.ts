/**
 * ChainSeek free gasless relayer (Vercel serverless function → POST /api/relay).
 *
 * Relays ONLY five sender-agnostic calls on Base Sepolia (84532):
 *   To SeekerPool (POOL_ADDRESS):
 *     - poolJoinRound(proof, root, nullifierHash, roundId, identityCommitment)  (Groth16 spend proof -> joins ChainSeekGame)
 *     - poolWithdraw(proof, root, nullifierHash, recipient)                     (Groth16 spend proof -> withdraws unspent note)
 *   To ChainSeekGame (GAME_ADDRESS):
 *     - submitSealedBet(roundId, SemaphoreProof)                                (Semaphore v4 Groth16 membership proof)
 *     - revealWinningBet(roundId, chainIdx, salt, recipient)                    ("from ANY fresh address")
 *     - claimPayout(roundId, recipient)                                         ("Callable by anyone (even a relayer)")
 *
 * Everything else (direct joinRound, deposit, openRound, closeRound, finalizeRound, arbitrary calldata/targets)
 * is rejected.
 *
 * The client never sends calldata or an arbitrary target: it sends a function name + JSON args, which are
 * validated and ABI-encoded here against hard-coded ABIs and addresses. Each call is simulated (eth_call) and
 * gas-estimated before signing; reverts are returned as errors and never broadcast. Gas limit and fee are capped.
 *
 * Secrets: RELAYER_PRIVATE_KEY is a server-only Vercel env var (never VITE_-prefixed, never in the bundle).
 */
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  decodeErrorResult,
  encodeFunctionData,
  formatEther,
  formatGwei,
  getAddress,
  http,
  isAddress,
  isHex,
  parseAbi,
  parseGwei,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

// Node env (declared locally so the API typechecks without @types/node).
declare const process: { env: Record<string, string | undefined> };

const CHAIN_ID = 84532;
/** Live ChainSeekGame (v2, 3-chain RSC). Overridable via the server-only GAME_ADDRESS env var. */
const GAME_ADDRESS = getAddress(process.env.GAME_ADDRESS || "0xaad1425609b9c36c4886deeef90461ed056c02f8");
/** Live SeekerPool (shielded deposit pool bound to GAME_ADDRESS). Overridable via server-only POOL_ADDRESS. */
const POOL_ADDRESS = getAddress(process.env.POOL_ADDRESS || "0x3CdFbD637EBce35b921e34eb75f93c50cd0A2e28");

const RELAY_ABI = parseAbi([
  // ChainSeekGame calls
  "function submitSealedBet(uint256 roundId, (uint256 merkleTreeDepth, uint256 merkleTreeRoot, uint256 nullifier, uint256 message, uint256 scope, uint256[8] points) proof) external",
  "function revealWinningBet(uint256 roundId, uint8 chainIdx, bytes32 salt, address recipient) external",
  "function claimPayout(uint256 roundId, address recipient) external",
  // SeekerPool calls
  "function joinRound((uint256[2] pA, uint256[2][2] pB, uint256[2] pC) proof, uint256 root, uint256 nullifierHash, uint256 roundId, uint256 identityCommitment) external",
  "function withdraw((uint256[2] pA, uint256[2][2] pB, uint256[2] pC) proof, uint256 root, uint256 nullifierHash, address recipient) external",
  // ChainSeekGame errors
  "error InvalidRoundState(uint8 actual, uint8 expected)",
  "error BettingWindowClosed()",
  "error WrongBetAmount(uint256 sent, uint256 expected)",
  "error WrongPrivacyMode(bool expectedZk)",
  "error InvalidProofScope(uint256 actualScope, uint256 expectedScope)",
  "error DuplicateSealedBet(uint256 sealedMessage)",
  "error RevealWindowExpired(uint256 currentTime, uint256 deadline)",
  "error NotWinningChain(uint8 revealedIdx, uint8 winningIdx)",
  "error UnknownSealedBet(uint256 sealedMessage)",
  "error AlreadyRevealed(uint256 sealedMessage)",
  "error NothingToClaim()",
  "error PayoutTransferFailed()",
  "error ZeroAddress()",
  // SeekerPool errors
  "error WrongDenomination(uint256 sent, uint256 expected)",
  "error InvalidCommitment()",
  "error DuplicateCommitment(uint256 commitment)",
  "error UnknownRoot(uint256 root)",
  "error InvalidNullifier()",
  "error NullifierAlreadySpent(uint256 nullifierHash)",
  "error InvalidProof()",
  "error TransferFailed()",
  "error Reentrancy()",
  // Semaphore v4 errors bubbled up from validateProof / addMember
  "error Semaphore__InvalidProof()",
  "error Semaphore__YouAreUsingTheSameNullifierTwice()",
  "error Semaphore__MerkleTreeRootIsExpired()",
  "error Semaphore__MerkleTreeRootIsNotPartOfTheGroup()",
  "error Semaphore__MerkleTreeDepthIsNotSupported()",
  "error Semaphore__GroupHasNoMembers()",
]);

type RelayFn = "poolJoinRound" | "poolWithdraw" | "submitSealedBet" | "revealWinningBet" | "claimPayout";

/** Hard per-function gas ceilings. */
const GAS_CAP: Record<RelayFn, bigint> = {
  poolJoinRound: 700_000n,
  poolWithdraw: 450_000n,
  submitSealedBet: 500_000n,
  revealWinningBet: 150_000n,
  claimPayout: 120_000n,
};

/** Never pay more than this per gas (Base Sepolia normally sits far below 0.01 gwei). */
const MAX_FEE_PER_GAS = parseGwei(process.env.RELAY_MAX_FEE_GWEI || "0.5");
const MAX_PRIORITY_FEE_PER_GAS = parseGwei("0.01");

/** Rate limits (best-effort, per warm function instance). */
const PER_IP_PER_MINUTE = 12;
const PER_IP_PER_HOUR = 60;
const GLOBAL_PER_MINUTE = 40;

const ALLOWED_ORIGINS = new Set([
  "https://chainseek.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

const UINT256_MAX = (1n << 256n) - 1n;
const SNARK_SCALAR_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const BN254_BASE_FIELD =
  21888242871839275222246405745257275088696311157297823662689037894645226208583n;

class RelayError extends Error {
  constructor(public status: number, message: string, public code = "bad_request") {
    super(message);
  }
}

// ---------------------------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------------------------

const hits = new Map<string, number[]>();
const globalHits: number[] = [];

function prune(list: number[], now: number, windowMs: number) {
  while (list.length && now - list[0] > windowMs) list.shift();
}

function rateLimit(ip: string) {
  const now = Date.now();
  prune(globalHits, now, 60_000);
  if (globalHits.length >= GLOBAL_PER_MINUTE) {
    throw new RelayError(429, "Relayer is busy — try again in a minute.", "rate_limited");
  }
  const list = hits.get(ip) ?? [];
  prune(list, now, 3_600_000);
  const lastMinute = list.filter((t) => now - t <= 60_000).length;
  if (lastMinute >= PER_IP_PER_MINUTE || list.length >= PER_IP_PER_HOUR) {
    throw new RelayError(429, "Rate limit reached for your IP — try again later or send from your own wallet.", "rate_limited");
  }
  list.push(now);
  globalHits.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear(); // bound memory on a long-lived instance
}

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------

function uint(value: unknown, name: string, max: bigint = UINT256_MAX): bigint {
  let v: bigint;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) v = BigInt(value);
  else if (typeof value === "string" && /^(0|[1-9][0-9]{0,77})$/.test(value)) v = BigInt(value);
  else throw new RelayError(400, `${name} must be a non-negative integer (decimal string).`);
  if (v > max) throw new RelayError(400, `${name} is out of range.`);
  return v;
}

function recipientAddress(value: unknown): `0x${string}` {
  if (typeof value !== "string" || !isAddress(value)) {
    throw new RelayError(400, "recipient must be a valid (checksummed or lower-case) EVM address.");
  }
  const addr = getAddress(value);
  if (addr === "0x0000000000000000000000000000000000000000") throw new RelayError(400, "recipient must not be the zero address.");
  return addr;
}

function bytes32(value: unknown, name: string): Hex {
  if (typeof value !== "string" || !isHex(value, { strict: true }) || value.length !== 66) {
    throw new RelayError(400, `${name} must be a 0x-prefixed 32-byte hex string.`);
  }
  return value as Hex;
}

function obj(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new RelayError(400, `${name} must be an object.`);
  return value as Record<string, unknown>;
}

function parseSpendProof(raw: unknown): {
  pA: [bigint, bigint];
  pB: [[bigint, bigint], [bigint, bigint]];
  pC: [bigint, bigint];
} {
  const p = obj(raw, "proof");
  if (!Array.isArray(p.pA) || p.pA.length !== 2) throw new RelayError(400, "proof.pA must have 2 coordinates.");
  if (!Array.isArray(p.pB) || p.pB.length !== 2 || !Array.isArray(p.pB[0]) || p.pB[0].length !== 2 || !Array.isArray(p.pB[1]) || p.pB[1].length !== 2) {
    throw new RelayError(400, "proof.pB must be a 2x2 coordinate matrix.");
  }
  if (!Array.isArray(p.pC) || p.pC.length !== 2) throw new RelayError(400, "proof.pC must have 2 coordinates.");

  const maxCoord = BN254_BASE_FIELD - 1n;
  return {
    pA: [uint(p.pA[0], "proof.pA[0]", maxCoord), uint(p.pA[1], "proof.pA[1]", maxCoord)],
    pB: [
      [uint(p.pB[0][0], "proof.pB[0][0]", maxCoord), uint(p.pB[0][1], "proof.pB[0][1]", maxCoord)],
      [uint(p.pB[1][0], "proof.pB[1][0]", maxCoord), uint(p.pB[1][1], "proof.pB[1][1]", maxCoord)],
    ],
    pC: [uint(p.pC[0], "proof.pC[0]", maxCoord), uint(p.pC[1], "proof.pC[1]", maxCoord)],
  };
}

type Built = { fn: RelayFn; to: `0x${string}`; data: Hex };

function assertTarget(rawTo: unknown, expected: `0x${string}`, label: string) {
  if (rawTo === undefined) return;
  if (typeof rawTo !== "string" || !isAddress(rawTo) || getAddress(rawTo) !== expected) {
    throw new RelayError(400, `Only the live ${label} contract can be relayed to.`);
  }
}

function buildCall(body: unknown): Built {
  const b = obj(body, "body");
  const fn = b.fn;
  const args = obj(b.args, "args");
  if (b.chainId !== undefined && Number(b.chainId) !== CHAIN_ID) {
    throw new RelayError(400, "Only Base Sepolia (84532) is supported.");
  }

  switch (fn) {
    case "poolJoinRound": {
      assertTarget(b.to, POOL_ADDRESS, "SeekerPool");
      const proof = parseSpendProof(args.proof);
      const root = uint(args.root, "root", SNARK_SCALAR_FIELD - 1n);
      const nullifierHash = uint(args.nullifierHash, "nullifierHash", SNARK_SCALAR_FIELD - 1n);
      if (nullifierHash === 0n) throw new RelayError(400, "nullifierHash must be non-zero.");
      const roundId = uint(args.roundId, "roundId", 2n ** 64n);
      const identityCommitment = uint(args.identityCommitment, "identityCommitment");
      if (identityCommitment === 0n) throw new RelayError(400, "identityCommitment must be non-zero.");
      const data = encodeFunctionData({
        abi: RELAY_ABI,
        functionName: "joinRound",
        args: [proof, root, nullifierHash, roundId, identityCommitment],
      });
      return { fn, to: POOL_ADDRESS, data };
    }
    case "poolWithdraw": {
      assertTarget(b.to, POOL_ADDRESS, "SeekerPool");
      const proof = parseSpendProof(args.proof);
      const root = uint(args.root, "root", SNARK_SCALAR_FIELD - 1n);
      const nullifierHash = uint(args.nullifierHash, "nullifierHash", SNARK_SCALAR_FIELD - 1n);
      if (nullifierHash === 0n) throw new RelayError(400, "nullifierHash must be non-zero.");
      const recipient = recipientAddress(args.recipient);
      const data = encodeFunctionData({
        abi: RELAY_ABI,
        functionName: "withdraw",
        args: [proof, root, nullifierHash, recipient],
      });
      return { fn, to: POOL_ADDRESS, data };
    }
    case "submitSealedBet": {
      assertTarget(b.to, GAME_ADDRESS, "ChainSeekGame");
      const roundId = uint(args.roundId, "roundId", 2n ** 64n);
      const p = obj(args.proof, "proof");
      const depth = uint(p.merkleTreeDepth, "proof.merkleTreeDepth", 32n);
      if (depth < 1n) throw new RelayError(400, "proof.merkleTreeDepth must be between 1 and 32.");
      const merkleTreeRoot = uint(p.merkleTreeRoot, "proof.merkleTreeRoot", SNARK_SCALAR_FIELD - 1n);
      const nullifier = uint(p.nullifier, "proof.nullifier", SNARK_SCALAR_FIELD - 1n);
      const message = uint(p.message, "proof.message");
      const scope = uint(p.scope, "proof.scope");
      if (scope !== roundId) throw new RelayError(400, "proof.scope must equal roundId.");
      if (!Array.isArray(p.points) || p.points.length !== 8) {
        throw new RelayError(400, "proof.points must be an array of 8 field elements.");
      }
      const points = p.points.map((x, i) => uint(x, `proof.points[${i}]`, BN254_BASE_FIELD - 1n)) as [
        bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint,
      ];
      const data = encodeFunctionData({
        abi: RELAY_ABI,
        functionName: "submitSealedBet",
        args: [roundId, { merkleTreeDepth: depth, merkleTreeRoot, nullifier, message, scope, points }],
      });
      return { fn, to: GAME_ADDRESS, data };
    }
    case "revealWinningBet": {
      assertTarget(b.to, GAME_ADDRESS, "ChainSeekGame");
      const roundId = uint(args.roundId, "roundId", 2n ** 64n);
      const chainIdx = Number(uint(args.chainIdx, "chainIdx", 255n));
      const salt = bytes32(args.salt, "salt");
      const recipient = recipientAddress(args.recipient);
      const data = encodeFunctionData({
        abi: RELAY_ABI,
        functionName: "revealWinningBet",
        args: [roundId, chainIdx, salt, recipient],
      });
      return { fn, to: GAME_ADDRESS, data };
    }
    case "claimPayout": {
      assertTarget(b.to, GAME_ADDRESS, "ChainSeekGame");
      const roundId = uint(args.roundId, "roundId", 2n ** 64n);
      const recipient = recipientAddress(args.recipient);
      const data = encodeFunctionData({
        abi: RELAY_ABI,
        functionName: "claimPayout",
        args: [roundId, recipient],
      });
      return { fn, to: GAME_ADDRESS, data };
    }
    default:
      throw new RelayError(
        400,
        "Function not relayable. Only poolJoinRound, poolWithdraw, submitSealedBet, revealWinningBet and claimPayout are accepted.",
        "fn_not_allowed"
      );
  }
}

function revertReason(err: unknown): string {
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName;
      if (name) return `${name}${reverted.data?.args?.length ? `(${reverted.data.args.map(String).join(", ")})` : ""}`;
      if (reverted.reason) return reverted.reason;
    }
    const raw = err.walk((e) => typeof (e as { data?: unknown }).data === "string") as { data?: string } | null;
    const data = raw?.data;
    if (typeof data === "string" && isHex(data) && data.length >= 10) {
      try {
        const d = decodeErrorResult({ abi: RELAY_ABI, data: data as Hex });
        return `${d.errorName}${d.args?.length ? `(${d.args.map(String).join(", ")})` : ""}`;
      } catch {
        /* unknown selector */
      }
    }
    return err.shortMessage;
  }
  return (err as Error)?.message || "unknown error";
}

// ---------------------------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------------------------

function rpcUrl() {
  return process.env.RELAY_RPC || process.env.BASE_SEPOLIA_RPC || "https://sepolia.base.org";
}

function relayerAccount() {
  const pk = (process.env.RELAYER_PRIVATE_KEY || "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(pk)) throw new RelayError(503, "Relayer is not configured.", "not_configured");
  return privateKeyToAccount(pk as Hex);
}

// ---------------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------------

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  const h: Record<string, string> = { "Cache-Control": "no-store", Vary: "Origin" };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
}

function json(req: Request, status: number, payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(req) },
  });
}

export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/** Public relayer info (address + balance are public on-chain anyway). */
export async function GET(req: Request) {
  try {
    const account = relayerAccount();
    const pub = createPublicClient({ chain: baseSepolia, transport: http(rpcUrl()) });
    const balance = await pub.getBalance({ address: account.address });
    return json(req, 200, {
      ok: true,
      relayer: account.address,
      chainId: CHAIN_ID,
      game: GAME_ADDRESS,
      pool: POOL_ADDRESS,
      functions: Object.keys(GAS_CAP),
      gasCaps: Object.fromEntries(Object.entries(GAS_CAP).map(([k, v]) => [k, v.toString()])),
      maxFeePerGasGwei: formatGwei(MAX_FEE_PER_GAS),
      balanceEth: formatEther(balance),
    });
  } catch (e) {
    const status = e instanceof RelayError ? e.status : 500;
    return json(req, status, { ok: false, error: (e as Error).message });
  }
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json(req, 403, { ok: false, error: "Origin not allowed." });

  try {
    const len = Number(req.headers.get("content-length") || "0");
    if (len > 8192) throw new RelayError(413, "Request body too large.");
    const text = await req.text();
    if (text.length > 8192) throw new RelayError(413, "Request body too large.");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new RelayError(400, "Body must be JSON: { fn, args }.");
    }

    // Validate before rate-limiting so malformed requests are cheap; they never reach the RPC.
    const call = buildCall(body);
    rateLimit(clientIp(req));

    const account = relayerAccount();
    const transport = http(rpcUrl());
    const pub = createPublicClient({ chain: baseSepolia, transport });

    // 1) Simulate (eth_call) from the relayer address. Reverts are reported and never broadcast.
    try {
      await pub.call({ account: account.address, to: call.to, data: call.data });
    } catch (err) {
      throw new RelayError(422, `Simulation reverted: ${revertReason(err)}`, "simulation_reverted");
    }

    // 2) Gas estimate must fit under the per-function cap.
    let gasEstimate: bigint;
    try {
      gasEstimate = await pub.estimateGas({ account: account.address, to: call.to, data: call.data });
    } catch (err) {
      throw new RelayError(422, `Gas estimation failed: ${revertReason(err)}`, "simulation_reverted");
    }
    const cap = GAS_CAP[call.fn];
    if (gasEstimate > cap) throw new RelayError(422, `Gas estimate ${gasEstimate} exceeds relayer cap ${cap}.`, "gas_cap");
    const gas = (gasEstimate * 125n) / 100n > cap ? cap : (gasEstimate * 125n) / 100n;

    // 3) Fee cap.
    const fees = await pub.estimateFeesPerGas();
    if ((fees.maxFeePerGas ?? 0n) > MAX_FEE_PER_GAS) {
      throw new RelayError(503, `Network fee ${formatGwei(fees.maxFeePerGas!)} gwei is above the relayer cap; try later or use your wallet.`, "fee_cap");
    }
    const maxPriorityFeePerGas =
      (fees.maxPriorityFeePerGas ?? 0n) > MAX_PRIORITY_FEE_PER_GAS ? MAX_PRIORITY_FEE_PER_GAS : fees.maxPriorityFeePerGas ?? 0n;

    const balance = await pub.getBalance({ address: account.address });
    if (balance < gas * MAX_FEE_PER_GAS) throw new RelayError(503, "Relayer is out of gas funds — send from your own wallet.", "relayer_empty");

    // 4) Sign & broadcast from the dedicated relayer wallet.
    const wallet = createWalletClient({ account, chain: baseSepolia, transport });
    const hash = await wallet.sendTransaction({
      to: call.to,
      data: call.data,
      gas,
      maxFeePerGas: MAX_FEE_PER_GAS,
      maxPriorityFeePerGas,
      value: 0n,
    });

    // 5) Best-effort short wait so the client gets a status (Base Sepolia ≈ 2s blocks).
    let status: "success" | "reverted" | "pending" = "pending";
    let blockNumber: string | undefined;
    try {
      const rcpt = await pub.waitForTransactionReceipt({ hash, timeout: 20_000, pollingInterval: 1_000 });
      status = rcpt.status;
      blockNumber = rcpt.blockNumber.toString();
    } catch {
      /* still pending — the client polls by hash */
    }

    return json(req, 200, {
      ok: true,
      fn: call.fn,
      hash,
      from: account.address,
      to: call.to,
      chainId: CHAIN_ID,
      status,
      blockNumber,
      explorer: `https://sepolia.basescan.org/tx/${hash}`,
    });
  } catch (e) {
    if (e instanceof RelayError) return json(req, e.status, { ok: false, code: e.code, error: e.message });
    return json(req, 502, { ok: false, code: "relay_failed", error: revertReason(e) });
  }
}
