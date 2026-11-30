// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISemaphoreV4 } from "../../src/interfaces/ISemaphoreV4.sol";

/// @notice Lightweight Semaphore v4 mock for fast unit tests (nullifier, group membership, toggleable failure).
contract MockSemaphore is ISemaphoreV4 {
    error MockSemaphore__DuplicateNullifier();
    error MockSemaphore__GroupNotFound();
    error MockSemaphore__InvalidProof();

    uint256 public groupCounter;
    bool public rejectAllProofs;

    mapping(uint256 => address) public groupAdmins;
    mapping(uint256 => uint256[]) internal _members;
    mapping(uint256 => mapping(uint256 => bool)) public usedNullifiers;

    function setRejectAllProofs(bool reject_) external {
        rejectAllProofs = reject_;
    }

    function createGroup(address admin) external override returns (uint256 groupId) {
        groupId = ++groupCounter;
        groupAdmins[groupId] = admin;
    }

    function createGroup(address admin, uint256) external override returns (uint256 groupId) {
        groupId = ++groupCounter;
        groupAdmins[groupId] = admin;
    }

    function addMember(uint256 groupId, uint256 identityCommitment) external override {
        if (groupAdmins[groupId] == address(0)) revert MockSemaphore__GroupNotFound();
        _members[groupId].push(identityCommitment);
    }

    function memberCount(uint256 groupId) external view returns (uint256) {
        return _members[groupId].length;
    }

    function validateProof(uint256 groupId, SemaphoreProof calldata proof) external override {
        if (groupAdmins[groupId] == address(0)) revert MockSemaphore__GroupNotFound();
        if (rejectAllProofs) revert MockSemaphore__InvalidProof();
        if (usedNullifiers[groupId][proof.nullifier]) revert MockSemaphore__DuplicateNullifier();
        usedNullifiers[groupId][proof.nullifier] = true;
    }

    function verifyProof(uint256 groupId, SemaphoreProof calldata) external view override returns (bool) {
        if (groupAdmins[groupId] == address(0)) return false;
        return !rejectAllProofs;
    }
}
