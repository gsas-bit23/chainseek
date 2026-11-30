// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";

/// @notice Test harness simulating Reactive Network's Omni System Contract (0x8888...8888)
///         and Callback Proxy, including injecting the requesting RSC address into the
///         first 160-bit argument of every callback payload.
contract MockSystemContract is ISystemContract {
    struct Subscription {
        address subscriber;
        uint256 chainId;
        address target;
        uint256 topic0;
        uint256 topic1;
        uint256 topic2;
        uint256 topic3;
    }

    struct QueuedCallback {
        address rscSender;
        uint256 chainId;
        address recipient;
        uint64 gasLimit;
        bytes payload;
    }

    Subscription[] public subscriptions;
    QueuedCallback[] public queuedCallbacks;

    mapping(address => uint256) public debts;

    receive() external payable override {}

    function debt(address contract_) external view override returns (uint256) {
        return debts[contract_];
    }

    function setDebt(address contract_, uint256 amount_) external {
        debts[contract_] = amount_;
    }

    function subscribe(
        uint256 chainId_,
        address contract_,
        uint256 topic0_,
        uint256 topic1_,
        uint256 topic2_,
        uint256 topic3_
    ) external override {
        subscriptions.push(
            Subscription({
                subscriber: msg.sender,
                chainId: chainId_,
                target: contract_,
                topic0: topic0_,
                topic1: topic1_,
                topic2: topic2_,
                topic3: topic3_
            })
        );
    }

    function unsubscribe(uint256, address, uint256, uint256, uint256, uint256) external override {}

    function requestCallback(CallbackVersion, bytes memory) external override {}

    function requestCallbackV_1_0(CallbackConfiguration_V_1_0 memory config_) external override {
        queuedCallbacks.push(
            QueuedCallback({
                rscSender: msg.sender,
                chainId: config_.chainId,
                recipient: config_.recipient,
                gasLimit: config_.gasLimit,
                payload: config_.payload
            })
        );
    }

    function subscriptionCount() external view returns (uint256) {
        return subscriptions.length;
    }

    function callbackCount() external view returns (uint256) {
        return queuedCallbacks.length;
    }

    function getCallback(uint256 idx) external view returns (QueuedCallback memory) {
        return queuedCallbacks[idx];
    }

    /// @notice Delivers a queued callback directly from this contract (acting as Callback Proxy),
    ///         overwriting the first ABI argument (bytes 4..36) with `cb.rscSender`.
    function deliverCallback(uint256 idx) external returns (bool ok, bytes memory ret) {
        QueuedCallback memory cb = queuedCallbacks[idx];
        bytes memory injected = injectSender(cb.payload, cb.rscSender);
        (ok, ret) = cb.recipient.call{ gas: cb.gasLimit }(injected);
    }

    /// @notice Overwrites the first ABI-encoded address parameter (offset 4..36) with `sender`.
    function injectSender(bytes memory payload, address sender) public pure returns (bytes memory out) {
        require(payload.length >= 36, "Payload too short");
        out = new bytes(payload.length);
        for (uint256 i = 0; i < payload.length; i++) {
            out[i] = payload[i];
        }
        bytes32 encodedAddr = bytes32(uint256(uint160(sender)));
        for (uint256 j = 0; j < 32; j++) {
            out[4 + j] = encodedAddr[j];
        }
    }
}
