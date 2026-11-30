// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { ISemaphoreV4 } from "./interfaces/ISemaphoreV4.sol";

/// @title ChainSeekGame
/// @notice Origin-chain game contract (Base Sepolia) for ChainSeek: anonymous cross-chain
///         hide-and-seek betting powered by Semaphore v4 ZK proofs and Reactive Network Omni.
/// @dev Supports Phase 1 (Full ZK via Semaphore v4) and Phase 2 (Commit-Reveal fallback)
///      via per-round configuration (`zkMode`), sharing identical sealed-bet, settle, reveal,
///      split-payout, and pot-rollover mechanics.
///      Timers (`revealDeadline`) use `block.timestamp` (required for Base Sepolia 200ms blocks).
///      Randomness commits to a future `targetBlock` and derives `seed = blockhash(targetBlock) ^ roundSalt`.
contract ChainSeekGame is AbstractCallback {
    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    enum RoundState {
        None,
        Open,
        Closed,
        Settled,
        Finalized
    }

    struct Round {
        uint256 roundId;
        RoundState state;
        bool zkMode;
        uint256 semaphoreGroupId;
        uint256 betAmount;
        uint256 numChains;
        uint256 targetBlock;
        bytes32 roundSalt;
        uint256 seed;
        uint256 pot;
        uint256 memberCount;
        uint256 betCount;
        uint256 closedAt;
        uint8 winningChainIdx;
        uint256 destinationChainId;
        address treasureStealth;
        uint256 revealDeadline;
        uint256 winnerCount;
        uint256 payoutPerWinner;
        bool bettingLocked;
    }

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error OnlyOwner();
    error InvalidConfig();
    error InvalidRoundState(RoundState actual, RoundState expected);
    error BettingWindowClosed();
    error TargetBlockNotReached(uint256 currentBlock, uint256 targetBlock);
    error BlockhashExpired(uint256 targetBlock, uint256 currentBlock);
    error BlockhashNotExpired();
    error WrongBetAmount(uint256 sent, uint256 expected);
    error WrongPrivacyMode(bool expectedZk);
    error InvalidProofScope(uint256 actualScope, uint256 expectedScope);
    error DuplicateSealedBet(uint256 sealedMessage);
    error InvalidChainIndex(uint8 chainIdx, uint256 numChains);
    error RevealWindowExpired(uint256 currentTime, uint256 deadline);
    error RevealWindowStillOpen(uint256 currentTime, uint256 deadline);
    error NotWinningChain(uint8 revealedIdx, uint8 winningIdx);
    error UnknownSealedBet(uint256 sealedMessage);
    error AlreadyRevealed(uint256 sealedMessage);
    error NothingToClaim();
    error PayoutTransferFailed();
    error ZeroAddress();

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event RoundOpened(
        uint256 indexed roundId,
        bool zkMode,
        uint256 semaphoreGroupId,
        uint256 betAmount,
        uint256 numChains,
        uint256 targetBlock,
        uint256 startingPot
    );

    event MemberJoined(
        uint256 indexed roundId,
        uint256 indexed semaphoreGroupId,
        uint256 identityCommitment,
        uint256 memberCount
    );

    event SealedBetSubmitted(
        uint256 indexed roundId,
        uint256 indexed sealedMessage,
        uint256 nullifier,
        uint256 betCount
    );

    event CommitBetSubmitted(
        uint256 indexed roundId,
        uint256 indexed sealedMessage,
        uint256 betCount
    );

    event RoundRetargeted(
        uint256 indexed roundId,
        uint256 newTargetBlock
    );

    /// @notice Observed by ChainSeekReactive on Reactive Lasna (topic0 subscribed via SYSTEM.subscribe).
    event RoundClosed(
        uint256 indexed roundId,
        uint256 seed,
        uint256 numChains,
        uint256 totalPot,
        uint256 betCount
    );

    event RoundSettled(
        uint256 indexed roundId,
        uint8 winningChainIdx,
        uint256 destinationChainId,
        address treasureStealth,
        uint256 revealDeadline
    );

    event WinnerRevealed(
        uint256 indexed roundId,
        address indexed recipient,
        uint256 sealedMessage,
        uint256 winnerCount
    );

    event RoundFinalized(
        uint256 indexed roundId,
        uint256 winnerCount,
        uint256 payoutPerWinner
    );

    event RoundRolledOver(
        uint256 indexed roundId,
        uint256 rolledAmount
    );

    event PayoutClaimed(
        uint256 indexed roundId,
        address indexed recipient,
        uint256 amount
    );

    event DefaultZkModeUpdated(bool enabled);
    event DefaultNumChainsUpdated(uint256 numChains);
    event RevealDurationUpdated(uint256 revealDurationSeconds);

    // -------------------------------------------------------------------------
    // State
    // -------------------------------------------------------------------------

    address public owner;
    ISemaphoreV4 public immutable SEMAPHORE;

    uint256 public currentRoundId;
    uint256 public defaultBetAmount;
    uint256 public defaultNumChains;
    uint256 public revealDurationSeconds;
    bool public defaultZkEnabled;

    /// @notice Unclaimed / no-winner pot carried into the next opened round.
    uint256 public rolloverPot;

    /// @notice Total ETH earmarked for active/unclaimed player pots (informational accounting).
    uint256 public totalGameFunds;

    mapping(uint256 => Round) internal _rounds;
    mapping(uint256 => mapping(uint256 => bool)) public sealedMessages;
    mapping(uint256 => mapping(uint256 => bool)) public revealedMessages;
    mapping(uint256 => mapping(address => uint256)) public winningShares;

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /// @param callbackProxy_ Base Sepolia Reactive callback proxy (0x476F44b11F5C942c58f4c8E3d0300E5710743585).
    /// @param reactiveSender_ ChainSeekReactive RSC address deployed on Reactive Lasna.
    /// @param semaphore_ Semaphore v4 contract address (0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D on Base Sepolia, or 0 for commit-reveal only).
    /// @param defaultBetAmount_ Fixed bet denomination in wei (e.g., 0.0005 ether).
    /// @param defaultNumChains_ Number of destination chains (e.g., 3: Base Sepolia, Eth Sepolia, Lasna).
    /// @param revealDurationSeconds_ Timestamp-based reveal window after settle (e.g., 120 seconds).
    /// @param defaultZkEnabled_ Whether new rounds default to Semaphore v4 ZK mode.
    constructor(
        IPayable callbackProxy_,
        address reactiveSender_,
        address semaphore_,
        uint256 defaultBetAmount_,
        uint256 defaultNumChains_,
        uint256 revealDurationSeconds_,
        bool defaultZkEnabled_
    ) AbstractCallback(callbackProxy_, reactiveSender_) {
        if (defaultBetAmount_ == 0 || defaultNumChains_ < 2 || revealDurationSeconds_ == 0) {
            revert InvalidConfig();
        }
        if (defaultZkEnabled_ && semaphore_ == address(0)) {
            revert InvalidConfig();
        }
        owner = msg.sender;
        SEMAPHORE = ISemaphoreV4(semaphore_);
        defaultBetAmount = defaultBetAmount_;
        defaultNumChains = defaultNumChains_;
        revealDurationSeconds = revealDurationSeconds_;
        defaultZkEnabled = defaultZkEnabled_;
    }

    // -------------------------------------------------------------------------
    // Pure Helpers
    // -------------------------------------------------------------------------

    /// @notice Computes the BN254-safe 248-bit sealed bet message used both as the Semaphore v4
    ///         proof `message` and in commit-reveal fallback mode.
    /// @dev Right-shifting keccak256 by 8 bits guarantees `message < SNARK_SCALAR_FIELD`.
    function computeSealedMessage(
        uint8 chainIdx,
        bytes32 salt,
        address recipient
    ) public pure returns (uint256) {
        return uint256(keccak256(abi.encode(chainIdx, salt, recipient))) >> 8;
    }

    function getRound(uint256 roundId) external view returns (Round memory) {
        return _rounds[roundId];
    }

    // -------------------------------------------------------------------------
    // Admin / Operational
    // -------------------------------------------------------------------------

    function setDefaultZkEnabled(bool enabled) external onlyOwner {
        if (enabled && address(SEMAPHORE) == address(0)) revert InvalidConfig();
        defaultZkEnabled = enabled;
        emit DefaultZkModeUpdated(enabled);
    }

    function setRevealDuration(uint256 durationSeconds) external onlyOwner {
        if (durationSeconds == 0) revert InvalidConfig();
        revealDurationSeconds = durationSeconds;
        emit RevealDurationUpdated(durationSeconds);
    }

    function setDefaultNumChains(uint256 numChains_) external onlyOwner {
        if (numChains_ < 2 || numChains_ > type(uint8).max) revert InvalidConfig();
        defaultNumChains = numChains_;
        emit DefaultNumChainsUpdated(numChains_);
    }

    function coverDebt() external {
        _coverDebt();
    }

    // -------------------------------------------------------------------------
    // Round Lifecycle
    // -------------------------------------------------------------------------

    /// @notice Opens a new round with a committed future `targetBlock = block.number + targetBlockOffset`.
    /// @param targetBlockOffset Number of blocks ahead for future-block-hash randomness (must be >= 2).
    /// @param roundSalt Additional salt mixed into the round seed at close.
    function openRound(
        uint256 targetBlockOffset,
        bytes32 roundSalt
    ) external returns (uint256 roundId) {
        return _openRound(targetBlockOffset, roundSalt, defaultZkEnabled);
    }

    /// @notice Opens a new round explicitly specifying ZK vs commit-reveal mode.
    function openRoundWithMode(
        uint256 targetBlockOffset,
        bytes32 roundSalt,
        bool zkMode
    ) external returns (uint256 roundId) {
        return _openRound(targetBlockOffset, roundSalt, zkMode);
    }

    function _openRound(
        uint256 targetBlockOffset,
        bytes32 roundSalt,
        bool zkMode
    ) internal returns (uint256 roundId) {
        if (targetBlockOffset < 2) revert InvalidConfig();
        if (zkMode && address(SEMAPHORE) == address(0)) revert InvalidConfig();

        roundId = ++currentRoundId;

        uint256 groupId = 0;
        if (zkMode) {
            groupId = SEMAPHORE.createGroup(address(this), 24 hours);
        }

        uint256 startingPot = rolloverPot;
        rolloverPot = 0;

        Round storage r = _rounds[roundId];
        r.roundId = roundId;
        r.state = RoundState.Open;
        r.zkMode = zkMode;
        r.semaphoreGroupId = groupId;
        r.betAmount = defaultBetAmount;
        r.numChains = defaultNumChains;
        r.targetBlock = block.number + targetBlockOffset;
        r.roundSalt = roundSalt;
        r.pot = startingPot;

        emit RoundOpened(
            roundId,
            zkMode,
            groupId,
            r.betAmount,
            r.numChains,
            r.targetBlock,
            startingPot
        );
    }

    // -------------------------------------------------------------------------
    // Phase 1: Full ZK (Semaphore v4) Join + Anonymous Sealed Bet
    // -------------------------------------------------------------------------

    /// @notice Step 1 (ZK): Player deposits the fixed bet denomination and registers their
    ///         Semaphore identity commitment into the round's anonymity set.
    /// @dev The deposit wallet is only associated with `identityCommitment`, never with the pick or payout address.
    function joinRound(uint256 roundId, uint256 identityCommitment) external payable {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Open) revert InvalidRoundState(r.state, RoundState.Open);
        if (!r.zkMode) revert WrongPrivacyMode(false);
        if (r.bettingLocked || block.number >= r.targetBlock) revert BettingWindowClosed();
        if (msg.value != r.betAmount) revert WrongBetAmount(msg.value, r.betAmount);

        SEMAPHORE.addMember(r.semaphoreGroupId, identityCommitment);

        r.pot += msg.value;
        totalGameFunds += msg.value;
        r.memberCount += 1;

        emit MemberJoined(roundId, r.semaphoreGroupId, identityCommitment, r.memberCount);
    }

    /// @notice Step 2 (ZK): Any address (e.g., fresh relayer) submits a Semaphore v4 Groth16 proof
    ///         proving group membership and committing `proof.message = computeSealedMessage(chainIdx, salt, recipient)`.
    /// @dev `proof.scope` must equal `roundId`, so the Semaphore nullifier prevents double-betting per identity.
    function submitSealedBet(
        uint256 roundId,
        ISemaphoreV4.SemaphoreProof calldata proof
    ) external {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Open) revert InvalidRoundState(r.state, RoundState.Open);
        if (!r.zkMode) revert WrongPrivacyMode(false);
        if (r.bettingLocked || block.number >= r.targetBlock) revert BettingWindowClosed();
        if (proof.scope != roundId) revert InvalidProofScope(proof.scope, roundId);
        if (sealedMessages[roundId][proof.message]) revert DuplicateSealedBet(proof.message);

        sealedMessages[roundId][proof.message] = true;
        r.betCount += 1;

        // Verifies Groth16 ZK proof, root membership, and records nullifier to block double bets.
        SEMAPHORE.validateProof(r.semaphoreGroupId, proof);

        emit SealedBetSubmitted(roundId, proof.message, proof.nullifier, r.betCount);
    }

    // -------------------------------------------------------------------------
    // Phase 2: Commit-Reveal Fallback Mode
    // -------------------------------------------------------------------------

    /// @notice Commit-reveal fallback bet (when `round.zkMode == false`).
    ///         Still hides the chain pick and payout recipient until reveal.
    function submitCommitBet(uint256 roundId, uint256 sealedMessage) external payable {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Open) revert InvalidRoundState(r.state, RoundState.Open);
        if (r.zkMode) revert WrongPrivacyMode(true);
        if (r.bettingLocked || block.number >= r.targetBlock) revert BettingWindowClosed();
        if (msg.value != r.betAmount) revert WrongBetAmount(msg.value, r.betAmount);
        if (sealedMessages[roundId][sealedMessage]) revert DuplicateSealedBet(sealedMessage);

        sealedMessages[roundId][sealedMessage] = true;
        r.pot += msg.value;
        totalGameFunds += msg.value;
        r.betCount += 1;

        emit CommitBetSubmitted(roundId, sealedMessage, r.betCount);
    }

    // -------------------------------------------------------------------------
    // Close Round → Triggers Reactive Lasna RSC
    // -------------------------------------------------------------------------

    /// @notice If `blockhash(targetBlock)` expired (>255 blocks elapsed without closing),
    ///         locks betting and rolls `targetBlock` forward so the round can still close safely.
    function retargetRound(uint256 roundId, uint256 newOffset) external {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Open) revert InvalidRoundState(r.state, RoundState.Open);
        if (newOffset < 2) revert InvalidConfig();
        if (block.number <= r.targetBlock + 255) revert BlockhashNotExpired();

        r.bettingLocked = true;
        r.targetBlock = block.number + newOffset;

        emit RoundRetargeted(roundId, r.targetBlock);
    }

    /// @notice Closes an open round after `targetBlock` (and within 256 blocks) and emits
    ///         `RoundClosed(roundId, seed, numChains, totalPot, betCount)` for the Lasna RSC.
    function closeRound(uint256 roundId) external {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Open) revert InvalidRoundState(r.state, RoundState.Open);
        if (block.number <= r.targetBlock) {
            revert TargetBlockNotReached(block.number, r.targetBlock);
        }

        bytes32 bh = blockhash(r.targetBlock);
        if (bh == bytes32(0)) {
            revert BlockhashExpired(r.targetBlock, block.number);
        }

        uint256 seed = uint256(bh) ^ uint256(r.roundSalt);
        r.state = RoundState.Closed;
        r.seed = seed;
        r.closedAt = block.timestamp;

        emit RoundClosed(roundId, seed, r.numChains, r.pot, r.betCount);
    }

    // -------------------------------------------------------------------------
    // Reactive Callback: Settle Round (from Lasna RSC via Callback Proxy)
    // -------------------------------------------------------------------------

    /// @notice Invoked by the Base Sepolia Reactive Callback Proxy on behalf of `ChainSeekReactive`.
    /// @dev First argument `reactiveSender_` is overwritten by the proxy with the requesting RSC address.
    function settleRound(
        address reactiveSender_,
        uint256 roundId,
        uint8 winningChainIdx,
        address treasureStealth,
        uint256 destinationChainId
    ) external onlyServiceProvider onlyCallbackSender(reactiveSender_) {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Closed) revert InvalidRoundState(r.state, RoundState.Closed);
        if (winningChainIdx >= r.numChains) revert InvalidChainIndex(winningChainIdx, r.numChains);

        r.state = RoundState.Settled;
        r.winningChainIdx = winningChainIdx;
        r.treasureStealth = treasureStealth;
        r.destinationChainId = destinationChainId;
        r.revealDeadline = block.timestamp + revealDurationSeconds;

        emit RoundSettled(
            roundId,
            winningChainIdx,
            destinationChainId,
            treasureStealth,
            r.revealDeadline
        );
    }

    // -------------------------------------------------------------------------
    // Reveal, Finalize & Unlinkable Claim
    // -------------------------------------------------------------------------

    /// @notice Step 3: Winner reveals `(chainIdx, salt, recipient)` from ANY fresh address.
    ///         Only winning picks need to be revealed; losing picks stay hidden forever.
    function revealWinningBet(
        uint256 roundId,
        uint8 chainIdx,
        bytes32 salt,
        address recipient
    ) external {
        if (recipient == address(0)) revert ZeroAddress();

        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Settled) revert InvalidRoundState(r.state, RoundState.Settled);
        if (block.timestamp > r.revealDeadline) {
            revert RevealWindowExpired(block.timestamp, r.revealDeadline);
        }
        if (chainIdx != r.winningChainIdx) {
            revert NotWinningChain(chainIdx, r.winningChainIdx);
        }

        uint256 sealedMsg = computeSealedMessage(chainIdx, salt, recipient);
        if (!sealedMessages[roundId][sealedMsg]) revert UnknownSealedBet(sealedMsg);
        if (revealedMessages[roundId][sealedMsg]) revert AlreadyRevealed(sealedMsg);

        revealedMessages[roundId][sealedMsg] = true;
        winningShares[roundId][recipient] += 1;
        r.winnerCount += 1;

        emit WinnerRevealed(roundId, recipient, sealedMsg, r.winnerCount);
    }

    /// @notice Finalizes the round after `revealDeadline`. Splits pot equally among revealed winners,
    ///         or rolls the entire pot over to the next round if nobody won/revealed.
    function finalizeRound(uint256 roundId) external {
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Settled) revert InvalidRoundState(r.state, RoundState.Settled);
        if (block.timestamp <= r.revealDeadline) {
            revert RevealWindowStillOpen(block.timestamp, r.revealDeadline);
        }

        r.state = RoundState.Finalized;

        if (r.winnerCount == 0) {
            rolloverPot += r.pot;
            emit RoundRolledOver(roundId, r.pot);
        } else {
            uint256 share = r.pot / r.winnerCount;
            uint256 dust = r.pot % r.winnerCount;
            r.payoutPerWinner = share;
            if (dust > 0) {
                rolloverPot += dust;
            }
            emit RoundFinalized(roundId, r.winnerCount, share);
        }
    }

    /// @notice Sends the finalized payout to `recipient`. Callable by anyone (even a relayer).
    function claimPayout(uint256 roundId, address recipient) external {
        if (recipient == address(0)) revert ZeroAddress();
        Round storage r = _rounds[roundId];
        if (r.state != RoundState.Finalized) {
            revert InvalidRoundState(r.state, RoundState.Finalized);
        }

        uint256 shares = winningShares[roundId][recipient];
        if (shares == 0) revert NothingToClaim();

        winningShares[roundId][recipient] = 0;
        uint256 amount = shares * r.payoutPerWinner;
        totalGameFunds -= amount;

        emit PayoutClaimed(roundId, recipient, amount);

        (bool ok, ) = payable(recipient).call{ value: amount }("");
        if (!ok) revert PayoutTransferFailed();
    }
}
