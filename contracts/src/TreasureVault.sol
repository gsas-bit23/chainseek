// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";

/// @title TreasureVault
/// @notice Destination-chain callback contract deployed on each playable chain
///         (Base Sepolia, Ethereum Sepolia, Unichain Sepolia).
///         Receives authenticated `landTreasure(...)` callbacks from ChainSeekReactive
///         and drops an on-chain treasure beacon to a fresh one-time stealth address.
/// @dev Gas-lean by design: a landing writes exactly ONE new storage slot (the packed record).
///      Chains that price new state heavily (Ethereum Sepolia charges ~150k+ per fresh slot and
///      ~200k for a transfer to a never-used account) can still fit the callback under the
///      Reactive gas cap. The full treasure hash lives in the `TreasureLanded` event.
contract TreasureVault is AbstractCallback {
    struct TreasureRecord {
        address stealthRecipient;
        uint48 timestamp;
        uint40 blockNumber;
        bool landed;
        bool bountyPaid;
    }

    error OnlyOwner();
    error TreasureAlreadyLanded(uint256 roundId);

    event TreasureLanded(
        uint256 indexed roundId,
        address indexed stealthRecipient,
        bytes32 treasureHash,
        uint256 chainId,
        uint256 bountyPaid,
        uint256 timestamp
    );

    event TreasureBountyUpdated(uint256 newBounty);

    uint256 private constant FLAG_LANDED = 1;
    uint256 private constant FLAG_BOUNTY_PAID = 2;

    // Slot packing: owner is non-zero from construction, so updating the counters
    // later never creates new state.
    address public owner;
    uint48 public totalLandings;
    uint48 public lastRoundId;

    uint256 public treasureBounty;
    string public chainLabel;

    /// @dev roundId => recipient (160) | timestamp (48) | blockNumber (40) | flags (8)
    mapping(uint256 => uint256) private _records;

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    /// @param callbackProxy_ Authorized Reactive callback proxy on this chain.
    /// @param reactiveSender_ ChainSeekReactive RSC address deployed on Reactive Lasna.
    /// @param chainLabel_ Human-readable label (e.g., "Ethereum Sepolia").
    /// @param treasureBounty_ Optional native token beacon sent to the one-time stealth address (can be 0).
    constructor(
        IPayable callbackProxy_,
        address reactiveSender_,
        string memory chainLabel_,
        uint256 treasureBounty_
    ) AbstractCallback(callbackProxy_, reactiveSender_) {
        owner = msg.sender;
        chainLabel = chainLabel_;
        treasureBounty = treasureBounty_;
    }

    function setTreasureBounty(uint256 newBounty) external onlyOwner {
        treasureBounty = newBounty;
        emit TreasureBountyUpdated(newBounty);
    }

    function coverDebt() external {
        _coverDebt();
    }

    /// @notice Invoked by the local Reactive Callback Proxy on behalf of `ChainSeekReactive`.
    /// @dev First argument `reactiveSender_` is overwritten by the proxy with the requesting RSC address.
    function landTreasure(
        address reactiveSender_,
        uint256 roundId,
        address stealthRecipient,
        bytes32 treasureHash
    ) external onlyServiceProvider onlyCallbackSender(reactiveSender_) {
        if (_records[roundId] & FLAG_LANDED != 0) revert TreasureAlreadyLanded(roundId);

        uint256 record = (uint256(uint160(stealthRecipient)) << 96) |
            (uint256(uint48(block.timestamp)) << 48) |
            (uint256(uint40(block.number)) << 8) |
            FLAG_LANDED;
        _records[roundId] = record;
        unchecked {
            totalLandings += 1;
        }
        lastRoundId = uint48(roundId);

        uint256 bounty = treasureBounty;
        uint256 paid = 0;
        if (stealthRecipient != address(0) && bounty > 0 && address(this).balance >= bounty) {
            (bool ok, ) = payable(stealthRecipient).call{ value: bounty }("");
            if (ok) {
                paid = bounty;
                _records[roundId] = record | FLAG_BOUNTY_PAID; // warm, non-zero -> non-zero
            }
        }

        emit TreasureLanded(roundId, stealthRecipient, treasureHash, block.chainid, paid, block.timestamp);
    }

    function getTreasure(uint256 roundId) external view returns (TreasureRecord memory rec) {
        uint256 packed = _records[roundId];
        rec.stealthRecipient = address(uint160(packed >> 96));
        rec.timestamp = uint48(packed >> 48);
        rec.blockNumber = uint40(packed >> 8);
        rec.landed = packed & FLAG_LANDED != 0;
        rec.bountyPaid = packed & FLAG_BOUNTY_PAID != 0;
    }
}
