// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";

/// @title TreasureVault
/// @notice Destination-chain callback contract deployed on each playable chain
///         (Base Sepolia, Ethereum Sepolia, Reactive Lasna).
///         Receives authenticated `landTreasure(...)` callbacks from ChainSeekReactive
///         and drops an on-chain treasure beacon to a fresh one-time stealth address.
contract TreasureVault is AbstractCallback {
    struct TreasureRecord {
        address stealthRecipient;
        uint48 timestamp;
        uint40 blockNumber;
        bool landed;
        bytes32 treasureHash;
        uint128 roundId;
        uint128 bountyPaid;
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

    address public owner;
    string public chainLabel;
    uint256 public treasureBounty;
    uint256 public totalLandings;
    uint256 public lastRoundId;

    mapping(uint256 => TreasureRecord) public treasures;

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
        if (treasures[roundId].landed) revert TreasureAlreadyLanded(roundId);

        uint256 plannedBounty = (stealthRecipient != address(0) &&
            treasureBounty > 0 &&
            address(this).balance >= treasureBounty)
            ? treasureBounty
            : 0;

        treasures[roundId] = TreasureRecord({
            stealthRecipient: stealthRecipient,
            timestamp: uint48(block.timestamp),
            blockNumber: uint40(block.number),
            landed: true,
            treasureHash: treasureHash,
            roundId: uint128(roundId),
            bountyPaid: uint128(plannedBounty)
        });

        totalLandings += 1;
        lastRoundId = roundId;

        uint256 paid = 0;
        if (plannedBounty > 0) {
            (bool ok, ) = payable(stealthRecipient).call{ value: plannedBounty }("");
            if (ok) {
                paid = plannedBounty;
            } else {
                treasures[roundId].bountyPaid = 0;
            }
        }

        emit TreasureLanded(
            roundId,
            stealthRecipient,
            treasureHash,
            block.chainid,
            paid,
            block.timestamp
        );
    }

    function getTreasure(uint256 roundId) external view returns (TreasureRecord memory) {
        return treasures[roundId];
    }
}
