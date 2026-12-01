// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

interface ISeekerPoolVerifier {
    function verifyProof(
        uint256[2] calldata _pA,
        uint256[2][2] calldata _pB,
        uint256[2] calldata _pC,
        uint256[3] calldata _pubSignals
    ) external view returns (bool);
}

interface IPoseidonT3 {
    function hash(uint256[2] memory inputs) external pure returns (uint256);
}

interface IChainSeekGameJoin {
    function defaultBetAmount() external view returns (uint256);
    function joinRound(uint256 roundId, uint256 identityCommitment) external payable;
}

/// @title SeekerPool
/// @notice Shielded fixed-denomination deposit pool on Base Sepolia so players can join any
///         ChainSeekGame round anonymously via a gasless relayer, or withdraw unspent notes.
/// @dev Tornado / Privacy-Pools style construction:
///      - Player generates a random note (nullifier, secret) locally (completely independent of
///        their later Semaphore v4 round identity) and deposits DENOMINATION (0.0005 ETH) with
///        `commitment = Poseidon2(nullifier, secret)` into a depth-20 incremental Merkle tree.
///      - Later, a gasless relayer submits a Groth16 proof proving membership of `commitment` in a
///        recent root, revealing `nullifierHash = Poseidon1(nullifier)`, and binding `actionHash`
///        to either `(chainId, pool, ACTION_JOIN, roundId, identityCommitment)` or
///        `(chainId, pool, ACTION_WITHDRAW, recipient)`.
///      - On a join proof, SeekerPool marks `nullifierHash` spent and forwards DENOMINATION directly
///        into `ChainSeekGame.joinRound{value: DENOMINATION}(roundId, identityCommitment)`.
///        Because the live v2 ChainSeekGame's `joinRound` does not inspect or store `msg.sender`,
///        no redeployment of ChainSeekGame / ChainSeekReactive / TreasureVaults is required, and
///        the depositing wallet never appears on any round transaction.
///      - Fully immutable: no owner, no admin withdrawal, no verifier upgradeability.
contract SeekerPool {
    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    struct SpendProof {
        uint256[2] pA;
        uint256[2][2] pB;
        uint256[2] pC;
    }

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error ZeroAddress();
    error InvalidConfig();
    error WrongDenomination(uint256 sent, uint256 expected);
    error InvalidCommitment();
    error DuplicateCommitment(uint256 commitment);
    error MerkleTreeFull();
    error UnknownRoot(uint256 root);
    error InvalidNullifier();
    error NullifierAlreadySpent(uint256 nullifierHash);
    error InvalidProof();
    error TransferFailed();
    error Reentrancy();

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event Deposited(
        uint256 indexed commitment,
        uint32 indexed leafIndex,
        uint256 timestamp,
        uint256 newRoot
    );

    event JoinedRoundFromPool(
        uint256 indexed roundId,
        uint256 indexed nullifierHash,
        uint256 identityCommitment
    );

    event Withdrawn(
        address indexed recipient,
        uint256 indexed nullifierHash
    );

    // -------------------------------------------------------------------------
    // Constants & Immutables
    // -------------------------------------------------------------------------

    /// @notice Incremental Merkle tree depth (capacity = 2^20 = 1,048,576 notes).
    uint32 public constant LEVELS = 20;

    /// @notice Circular buffer of recent Merkle roots accepted by spend proofs.
    uint32 public constant ROOT_HISTORY_SIZE = 100;

    /// @notice BN254 scalar field modulus r.
    uint256 public constant SNARK_SCALAR_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    /// @notice Nothing-up-my-sleeve empty leaf value: keccak256("chainseek-seeker-pool-v1") % r.
    uint256 public constant ZERO_VALUE =
        uint256(keccak256("chainseek-seeker-pool-v1")) % SNARK_SCALAR_FIELD;

    uint8 public constant ACTION_JOIN = 1;
    uint8 public constant ACTION_WITHDRAW = 2;

    ISeekerPoolVerifier public immutable VERIFIER;
    IChainSeekGameJoin public immutable GAME;
    IPoseidonT3 public immutable HASHER;
    uint256 public immutable DENOMINATION;

    // -------------------------------------------------------------------------
    // State
    // -------------------------------------------------------------------------

    uint32 public nextIndex;
    uint32 public currentRootIndex;

    uint256[LEVELS] public zeros;
    uint256[LEVELS] public filledSubtrees;
    uint256[ROOT_HISTORY_SIZE] public roots;

    mapping(uint256 => bool) public commitments;
    mapping(uint256 => bool) public nullifierHashes;

    uint256 private _locked = 1;

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /// @param verifier_ Deployed Groth16 verifier for SeekerPoolSpend(20).
    /// @param game_ Deployed ChainSeekGame contract on Base Sepolia.
    /// @param hasher_ Deployed PoseidonT3 contract (canonical 0xB43122Ecb241DD50062641f089876679fd06599a on Base Sepolia).
    /// @param denomination_ Fixed deposit/join denomination (must match game.defaultBetAmount()).
    constructor(
        address verifier_,
        address game_,
        address hasher_,
        uint256 denomination_
    ) {
        if (verifier_ == address(0) || game_ == address(0) || hasher_ == address(0)) {
            revert ZeroAddress();
        }
        if (denomination_ == 0 || IChainSeekGameJoin(game_).defaultBetAmount() != denomination_) {
            revert InvalidConfig();
        }

        VERIFIER = ISeekerPoolVerifier(verifier_);
        GAME = IChainSeekGameJoin(game_);
        HASHER = IPoseidonT3(hasher_);
        DENOMINATION = denomination_;

        uint256 currentZero = ZERO_VALUE;
        for (uint32 i = 0; i < LEVELS; i++) {
            zeros[i] = currentZero;
            filledSubtrees[i] = currentZero;
            currentZero = IPoseidonT3(hasher_).hash([currentZero, currentZero]);
        }
        roots[0] = currentZero;
    }

    // -------------------------------------------------------------------------
    // View Helpers
    // -------------------------------------------------------------------------

    function getLastRoot() external view returns (uint256) {
        return roots[currentRootIndex];
    }

    function isKnownRoot(uint256 root) public view returns (bool) {
        if (root == 0) return false;
        uint32 _currentRootIndex = currentRootIndex;
        uint32 i = _currentRootIndex;
        do {
            if (root == roots[i]) return true;
            if (i == 0) i = ROOT_HISTORY_SIZE;
            unchecked {
                i--;
            }
        } while (i != _currentRootIndex);
        return false;
    }

    function isSpent(uint256 nullifierHash) external view returns (bool) {
        return nullifierHashes[nullifierHash];
    }

    /// @notice Domain-separated 248-bit action hash bound into the Groth16 proof for joining a round.
    function computeJoinActionHash(
        uint256 roundId,
        uint256 identityCommitment
    ) public view returns (uint256) {
        return
            uint256(
                keccak256(
                    abi.encode(block.chainid, address(this), ACTION_JOIN, roundId, identityCommitment)
                )
            ) >> 8;
    }

    /// @notice Domain-separated 248-bit action hash bound into the Groth16 proof for withdrawing a note.
    function computeWithdrawActionHash(address recipient) public view returns (uint256) {
        return
            uint256(
                keccak256(abi.encode(block.chainid, address(this), ACTION_WITHDRAW, recipient))
            ) >> 8;
    }

    // -------------------------------------------------------------------------
    // Deposit
    // -------------------------------------------------------------------------

    /// @notice Deposits the fixed denomination and inserts `commitment = Poseidon2(nullifier, secret)`
    ///         into the depth-20 incremental Merkle tree.
    function deposit(uint256 commitment) external payable nonReentrant returns (uint32 leafIndex) {
        if (msg.value != DENOMINATION) revert WrongDenomination(msg.value, DENOMINATION);
        if (commitment == 0 || commitment >= SNARK_SCALAR_FIELD) revert InvalidCommitment();
        if (commitments[commitment]) revert DuplicateCommitment(commitment);

        commitments[commitment] = true;
        uint256 newRoot;
        (leafIndex, newRoot) = _insert(commitment);

        emit Deposited(commitment, leafIndex, block.timestamp, newRoot);
    }

    // -------------------------------------------------------------------------
    // Spend: Join Round (Relayer-Friendly)
    // -------------------------------------------------------------------------

    /// @notice Spends one unspent pool note via a Groth16 proof to join `roundId` on ChainSeekGame
    ///         with `identityCommitment`. Callable by any relayer without linking the depositor wallet.
    function joinRound(
        SpendProof calldata proof,
        uint256 root,
        uint256 nullifierHash,
        uint256 roundId,
        uint256 identityCommitment
    ) external nonReentrant {
        if (identityCommitment == 0) revert InvalidCommitment();
        uint256 actionHash = computeJoinActionHash(roundId, identityCommitment);
        _verifyAndConsume(proof, root, nullifierHash, actionHash);

        emit JoinedRoundFromPool(roundId, nullifierHash, identityCommitment);

        GAME.joinRound{ value: DENOMINATION }(roundId, identityCommitment);
    }

    // -------------------------------------------------------------------------
    // Spend: Withdraw Unused Note (Relayer-Friendly)
    // -------------------------------------------------------------------------

    /// @notice Spends one unspent pool note via a Groth16 proof and sends DENOMINATION to `recipient`.
    ///         Callable by any relayer (gasless from the user's perspective).
    function withdraw(
        SpendProof calldata proof,
        uint256 root,
        uint256 nullifierHash,
        address payable recipient
    ) external nonReentrant {
        if (recipient == address(0)) revert ZeroAddress();
        uint256 actionHash = computeWithdrawActionHash(recipient);
        _verifyAndConsume(proof, root, nullifierHash, actionHash);

        emit Withdrawn(recipient, nullifierHash);

        (bool ok, ) = recipient.call{ value: DENOMINATION }("");
        if (!ok) revert TransferFailed();
    }

    // -------------------------------------------------------------------------
    // Internal
    // -------------------------------------------------------------------------

    function _verifyAndConsume(
        SpendProof calldata proof,
        uint256 root,
        uint256 nullifierHash,
        uint256 actionHash
    ) internal {
        if (nullifierHash == 0 || nullifierHash >= SNARK_SCALAR_FIELD) revert InvalidNullifier();
        if (nullifierHashes[nullifierHash]) revert NullifierAlreadySpent(nullifierHash);
        if (!isKnownRoot(root)) revert UnknownRoot(root);

        uint256[3] memory pubSignals = [root, nullifierHash, actionHash];
        bool valid = VERIFIER.verifyProof(proof.pA, proof.pB, proof.pC, pubSignals);
        if (!valid) revert InvalidProof();

        nullifierHashes[nullifierHash] = true;
    }

    function _insert(uint256 leaf) internal returns (uint32 leafIndex, uint256 newRoot) {
        uint32 _nextIndex = nextIndex;
        if (_nextIndex >= uint32(1 << LEVELS)) revert MerkleTreeFull();

        uint32 currentIndex = _nextIndex;
        uint256 currentLevelHash = leaf;
        uint256 left;
        uint256 right;

        for (uint32 i = 0; i < LEVELS; i++) {
            if (currentIndex % 2 == 0) {
                left = currentLevelHash;
                right = zeros[i];
                filledSubtrees[i] = currentLevelHash;
            } else {
                left = filledSubtrees[i];
                right = currentLevelHash;
            }
            currentLevelHash = HASHER.hash([left, right]);
            currentIndex /= 2;
        }

        uint32 newRootIndex = (currentRootIndex + 1) % ROOT_HISTORY_SIZE;
        currentRootIndex = newRootIndex;
        roots[newRootIndex] = currentLevelHash;
        nextIndex = _nextIndex + 1;

        return (_nextIndex, currentLevelHash);
    }
}
