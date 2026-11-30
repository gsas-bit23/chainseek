// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

/// @title ISemaphoreV4
/// @notice Minimal Semaphore v4 interface matching official @semaphore-protocol/contracts v4
///         deployed on Base Sepolia (0x8A1fd199516489B0Fb7153EB5f075cDAC83c693D).
interface ISemaphoreV4 {
    struct SemaphoreProof {
        uint256 merkleTreeDepth;
        uint256 merkleTreeRoot;
        uint256 nullifier;
        uint256 message;
        uint256 scope;
        uint256[8] points;
    }

    function createGroup(address admin) external returns (uint256);

    function createGroup(address admin, uint256 merkleTreeDuration) external returns (uint256);

    function addMember(uint256 groupId, uint256 identityCommitment) external;

    function validateProof(uint256 groupId, SemaphoreProof calldata proof) external;

    function verifyProof(uint256 groupId, SemaphoreProof calldata proof) external view returns (bool);
}
