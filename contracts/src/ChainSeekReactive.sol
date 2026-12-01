// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";
import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";

/// @title ChainSeekReactive
/// @notice Reactive Smart Contract (RSC) deployed on Reactive Lasna (chainId 5318007)
///         using the Reactive Omni API (`AbstractReactive`, `SYSTEM.subscribe`, `SYSTEM.requestCallbackV_1_0`).
/// @dev Subscribes to `RoundClosed` events on Base Sepolia (`ChainSeekGame`).
///      On each closed round, derives the winning destination chain from the committed
///      future-block-hash seed (`chainIdx = seed % N`), computes a one-time stealth address,
///      and dispatches TWO cross-chain callbacks:
///        1) `TreasureVault.landTreasure(...)` on the winning destination chain
///        2) `ChainSeekGame.settleRound(...)` back on Base Sepolia
contract ChainSeekReactive is AbstractReactive {
    struct DestinationChain {
        uint256 chainId;
        address vault;
        string name;
    }

    error OnlyOwner();
    error InvalidConfiguration();
    error AlreadyConfigured();

    event Configured(
        uint256 indexed originChainId,
        address indexed originGame,
        uint256 destinationCount
    );

    event DestinationAdded(
        uint256 indexed idx,
        uint256 indexed chainId,
        address vault,
        string name
    );

    event DestinationUpdated(
        uint256 indexed idx,
        uint256 indexed chainId,
        address vault,
        string name
    );

    /// @notice `chainId == 0` means the default treasure limit (used for chains without an override).
    event TreasureCallbackGasLimitUpdated(uint256 indexed chainId, uint64 gasLimit);
    event SettleCallbackGasLimitUpdated(uint64 gasLimit);

    event TreasureDispatched(
        uint256 indexed roundId,
        uint8 winningChainIdx,
        uint256 destinationChainId,
        address destinationVault,
        address stealthAddress,
        bytes32 treasureHash
    );

    /// @notice Topic0 for `RoundClosed(uint256,uint256,uint256,uint256,uint256)`
    uint256 public constant ROUND_CLOSED_TOPIC_0 =
        uint256(keccak256("RoundClosed(uint256,uint256,uint256,uint256,uint256)"));

    /// @notice Reactive ignores callbacks requesting less than 100,000 gas.
    uint64 public constant MIN_CALLBACK_GAS_LIMIT = 100_000;
    /// @notice Conservative ceiling: Reactive documents a 900,000 gas cap for reactive transactions.
    uint64 public constant MAX_CALLBACK_GAS_LIMIT = 900_000;

    /// @notice Gas requested for `landTreasure` on destinations without a per-chain override.
    /// @dev The destination callback proxy withholds its own accounting/payment gas
    ///      (`_extraGas` + `_maxChargeGas`), so the vault receives noticeably less than this.
    uint64 public defaultTreasureGasLimit = 500_000;
    /// @notice Gas requested for `settleRound` on the origin chain (Base Sepolia).
    uint64 public settleGasLimit = 500_000;
    /// @notice Per-destination-chain override for the `landTreasure` callback (0 = use default).
    mapping(uint256 => uint64) public treasureGasLimitByChain;

    address public owner;
    bool public configured;
    uint256 public originChainId;
    address public originGame;

    DestinationChain[] public destinations;

    mapping(uint256 => bool) public processedRounds;
    mapping(uint256 => uint8) public roundWinningChain;
    mapping(uint256 => address) public roundStealthAddress;

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    constructor() payable AbstractReactive() {
        owner = msg.sender;
    }

    /// @notice Configures the origin game contract, destination vaults, and subscribes to `RoundClosed`.
    /// @dev Deploy order: (1) deploy RSC on Lasna, (2) deploy ChainSeekGame & TreasureVaults with RSC address,
    ///      (3) call `configureAndSubscribe` on Lasna.
    function configureAndSubscribe(
        uint256 originChainId_,
        address originGame_,
        uint256[] calldata destChainIds_,
        address[] calldata destVaults_,
        string[] calldata destNames_
    ) external onlyOwner {
        if (configured) revert AlreadyConfigured();
        if (
            originChainId_ == 0 ||
            originGame_ == address(0) ||
            destChainIds_.length < 2 ||
            destChainIds_.length > type(uint8).max ||
            destChainIds_.length != destVaults_.length ||
            destChainIds_.length != destNames_.length
        ) {
            revert InvalidConfiguration();
        }

        originChainId = originChainId_;
        originGame = originGame_;

        for (uint256 i = 0; i < destChainIds_.length; i++) {
            if (destChainIds_[i] == 0 || destVaults_[i] == address(0)) {
                revert InvalidConfiguration();
            }
            destinations.push(
                DestinationChain({
                    chainId: destChainIds_[i],
                    vault: destVaults_[i],
                    name: destNames_[i]
                })
            );
        }

        configured = true;

        SYSTEM.subscribe(
            originChainId_,
            originGame_,
            ROUND_CLOSED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );

        emit Configured(originChainId_, originGame_, destChainIds_.length);
    }

    function destinationCount() external view returns (uint256) {
        return destinations.length;
    }

    /// @notice Optional owner hook to append an additional supported destination chain later.
    function addDestination(
        uint256 destChainId_,
        address destVault_,
        string calldata destName_
    ) external onlyOwner {
        if (destChainId_ == 0 || destVault_ == address(0) || destinations.length >= type(uint8).max) {
            revert InvalidConfiguration();
        }
        uint256 idx = destinations.length;
        destinations.push(
            DestinationChain({
                chainId: destChainId_,
                vault: destVault_,
                name: destName_
            })
        );
        emit DestinationAdded(idx, destChainId_, destVault_, destName_);
    }

    /// @notice Replace a destination in place (e.g. a redeployed vault), keeping index order stable.
    function updateDestination(
        uint256 idx,
        uint256 destChainId_,
        address destVault_,
        string calldata destName_
    ) external onlyOwner {
        if (idx >= destinations.length || destChainId_ == 0 || destVault_ == address(0)) {
            revert InvalidConfiguration();
        }
        destinations[idx] = DestinationChain({ chainId: destChainId_, vault: destVault_, name: destName_ });
        emit DestinationUpdated(idx, destChainId_, destVault_, destName_);
    }

    /// @notice Set the `landTreasure` gas for one destination chain, or the default when `chainId_ == 0`.
    ///         Passing `gasLimit_ == 0` with a non-zero chain clears the override.
    function setTreasureGasLimit(uint256 chainId_, uint64 gasLimit_) external onlyOwner {
        if (chainId_ == 0 || gasLimit_ != 0) _checkGasLimit(gasLimit_);
        if (chainId_ == 0) {
            defaultTreasureGasLimit = gasLimit_;
        } else {
            treasureGasLimitByChain[chainId_] = gasLimit_;
        }
        emit TreasureCallbackGasLimitUpdated(chainId_, gasLimit_);
    }

    function setSettleGasLimit(uint64 gasLimit_) external onlyOwner {
        _checkGasLimit(gasLimit_);
        settleGasLimit = gasLimit_;
        emit SettleCallbackGasLimitUpdated(gasLimit_);
    }

    /// @notice Effective `landTreasure` callback gas for a destination chain.
    function treasureGasLimitFor(uint256 chainId_) public view returns (uint64) {
        uint64 g = treasureGasLimitByChain[chainId_];
        return g == 0 ? defaultTreasureGasLimit : g;
    }

    function _checkGasLimit(uint64 gasLimit_) internal pure {
        if (gasLimit_ < MIN_CALLBACK_GAS_LIMIT || gasLimit_ > MAX_CALLBACK_GAS_LIMIT) {
            revert InvalidConfiguration();
        }
    }

    function coverDebt() external {
        _coverDebt();
    }

    /// @notice Reactive entry point invoked by the Lasna System Contract (`0x8888...8888`).
    function react(LogRecord calldata log_) external override onlySystem {
        if (!configured) return;
        if (log_.chainId != originChainId || log_.contractAddress != originGame) return;
        if (log_.topic0 != ROUND_CLOSED_TOPIC_0) return;

        uint256 roundId = log_.topic1;
        if (processedRounds[roundId]) return;
        processedRounds[roundId] = true;

        (uint256 seed, uint256 numChains, , ) =
            abi.decode(log_.data, (uint256, uint256, uint256, uint256));

        uint256 n = destinations.length;
        if (n == 0) return;
        if (numChains > 0 && numChains < n) {
            n = numChains;
        }

        uint8 winningIdx = uint8(seed % n);
        DestinationChain memory dest = destinations[winningIdx];

        bytes32 treasureHash = keccak256(
            abi.encodePacked("CHAINSEEK_TREASURE_V1", roundId, seed, dest.chainId)
        );
        address stealthAddr = address(
            uint160(
                uint256(
                    keccak256(
                        abi.encodePacked("CHAINSEEK_STEALTH_V1", roundId, seed, winningIdx)
                    )
                )
            )
        );

        roundWinningChain[roundId] = winningIdx;
        roundStealthAddress[roundId] = stealthAddr;

        // Callback 1: Drop hidden treasure beacon on the winning destination chain
        bytes memory treasurePayload = abi.encodeWithSignature(
            "landTreasure(address,uint256,address,bytes32)",
            address(0),
            roundId,
            stealthAddr,
            treasureHash
        );
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: dest.chainId,
                recipient: dest.vault,
                gasLimit: treasureGasLimitFor(dest.chainId),
                payload: treasurePayload
            })
        );

        // Callback 2: Settle round back on Base Sepolia ChainSeekGame
        bytes memory settlePayload = abi.encodeWithSignature(
            "settleRound(address,uint256,uint8,address,uint256)",
            address(0),
            roundId,
            winningIdx,
            stealthAddr,
            dest.chainId
        );
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: originChainId,
                recipient: originGame,
                gasLimit: settleGasLimit,
                payload: settlePayload
            })
        );

        emit TreasureDispatched(
            roundId,
            winningIdx,
            dest.chainId,
            dest.vault,
            stealthAddr,
            treasureHash
        );
    }
}
