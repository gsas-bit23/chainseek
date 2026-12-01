// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AbstractPayer } from "@reactive/src/base/AbstractPayer.sol";
import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";

import { ChainSeekGame } from "../src/ChainSeekGame.sol";
import { TreasureVault } from "../src/TreasureVault.sol";
import { ChainSeekReactive } from "../src/ChainSeekReactive.sol";
import { ISemaphoreV4 } from "../src/interfaces/ISemaphoreV4.sol";

import { MockSemaphore } from "./mocks/MockSemaphore.sol";
import { MockSystemContract } from "./mocks/MockSystemContract.sol";

contract ChainSeekTest is Test {
    address internal constant SYSTEM_ADDR = 0x8888888888888888888888888888888888888888;
    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant ETH_SEPOLIA = 11155111;
    uint256 internal constant UNICHAIN_SEPOLIA = 1301;

    uint256 internal constant BET_AMOUNT = 0.0005 ether;
    uint256 internal constant REVEAL_DURATION = 120;

    MockSystemContract internal system;
    MockSemaphore internal semaphore;
    ChainSeekReactive internal rsc;
    ChainSeekGame internal game;
    TreasureVault internal vaultBase;
    TreasureVault internal vaultEth;
    TreasureVault internal vaultUni;

    address internal depositorA = makeAddr("depositorA");
    address internal depositorB = makeAddr("depositorB");
    address internal depositorC = makeAddr("depositorC");
    address internal relayer1 = makeAddr("relayer1");
    address internal relayer2 = makeAddr("relayer2");
    address internal payoutA = makeAddr("payoutA");
    address internal payoutB = makeAddr("payoutB");
    address internal attacker = makeAddr("attacker");

    function setUp() public {
        // Etch MockSystemContract at Reactive's canonical 0x8888...8888 address
        MockSystemContract impl = new MockSystemContract();
        vm.etch(SYSTEM_ADDR, address(impl).code);
        system = MockSystemContract(payable(SYSTEM_ADDR));

        semaphore = new MockSemaphore();

        // 1. Deploy RSC first (Reactive Omni deployment order)
        rsc = new ChainSeekReactive{ value: 0.1 ether }();

        // 2. Deploy ChainSeekGame on Base Sepolia and TreasureVaults on all 3 destination chains
        game = new ChainSeekGame(
            IPayable(payable(SYSTEM_ADDR)),
            address(rsc),
            address(semaphore),
            BET_AMOUNT,
            3,
            REVEAL_DURATION,
            true
        );

        vaultBase = new TreasureVault(IPayable(payable(SYSTEM_ADDR)), address(rsc), "Base Sepolia", 0.0001 ether);
        vaultEth = new TreasureVault(IPayable(payable(SYSTEM_ADDR)), address(rsc), "Ethereum Sepolia", 0.0001 ether);
        vaultUni = new TreasureVault(IPayable(payable(SYSTEM_ADDR)), address(rsc), "Unichain Sepolia", 0.0001 ether);

        vm.deal(address(vaultBase), 0.01 ether);
        vm.deal(address(vaultEth), 0.01 ether);
        vm.deal(address(vaultUni), 0.01 ether);

        // 3. Configure & subscribe RSC
        uint256[] memory destIds = new uint256[](3);
        destIds[0] = BASE_SEPOLIA;
        destIds[1] = ETH_SEPOLIA;
        destIds[2] = UNICHAIN_SEPOLIA;

        address[] memory destVaults = new address[](3);
        destVaults[0] = address(vaultBase);
        destVaults[1] = address(vaultEth);
        destVaults[2] = address(vaultUni);

        string[] memory destNames = new string[](3);
        destNames[0] = "Base Sepolia";
        destNames[1] = "Ethereum Sepolia";
        destNames[2] = "Unichain Sepolia";

        rsc.configureAndSubscribe(BASE_SEPOLIA, address(game), destIds, destVaults, destNames);

        vm.deal(depositorA, 1 ether);
        vm.deal(depositorB, 1 ether);
        vm.deal(depositorC, 1 ether);
    }

    function _makeMockProof(
        uint256 roundId,
        uint256 nullifier,
        uint256 message
    ) internal pure returns (ISemaphoreV4.SemaphoreProof memory) {
        uint256[8] memory pts;
        return ISemaphoreV4.SemaphoreProof({
            merkleTreeDepth: 1,
            merkleTreeRoot: 12345,
            nullifier: nullifier,
            message: message,
            scope: roundId,
            points: pts
        });
    }

    function _triggerReactiveFromClosedRound(uint256 roundId) internal {
        ChainSeekGame.Round memory r = game.getRound(roundId);
        IReactive.LogRecord memory logRec = IReactive.LogRecord({
            chainId: BASE_SEPOLIA,
            contractAddress: address(game),
            topic0: rsc.ROUND_CLOSED_TOPIC_0(),
            topic1: roundId,
            topic2: 0,
            topic3: 0,
            data: abi.encode(r.seed, r.numChains, r.pot, r.betCount),
            blockNumber: block.number,
            opCode: 2,
            blockHash: uint256(blockhash(block.number - 1)),
            txHash: 1,
            logIndex: 0
        });

        uint256 prevCount = system.callbackCount();
        vm.prank(SYSTEM_ADDR);
        rsc.react(logRec);

        assertEq(system.callbackCount(), prevCount + 2, "RSC must emit 2 callbacks (treasure + settle)");

        // Deliver callback 1: TreasureVault.landTreasure
        (bool ok1, ) = system.deliverCallback(prevCount);
        assertTrue(ok1, "landTreasure callback failed");

        // Deliver callback 2: ChainSeekGame.settleRound
        (bool ok2, ) = system.deliverCallback(prevCount + 1);
        assertTrue(ok2, "settleRound callback failed");
    }

    function test_SubscriptionRegisteredOnConfigure() public view {
        assertEq(system.subscriptionCount(), 1);
        (address sub, uint256 cid, address target, uint256 t0, , , ) = system.subscriptions(0);
        assertEq(sub, address(rsc));
        assertEq(cid, BASE_SEPOLIA);
        assertEq(target, address(game));
        assertEq(t0, rsc.ROUND_CLOSED_TOPIC_0());
    }

    function test_FullZKLoop_UnlinkableDepositBetAndClaim() public {
        // Open round 1 with targetBlock = block.number + 10
        uint256 roundId = game.openRound(10, keccak256("salt-round-1"));
        ChainSeekGame.Round memory rOpen = game.getRound(roundId);
        assertTrue(rOpen.zkMode);
        assertEq(rOpen.targetBlock, block.number + 10);

        // Two players join anonymously from depositorA and depositorB
        vm.prank(depositorA);
        game.joinRound{ value: BET_AMOUNT }(roundId, 1001);

        vm.prank(depositorB);
        game.joinRound{ value: BET_AMOUNT }(roundId, 2002);

        // We want at least one guaranteed winner across the 3 chains, so let's also join depositorC
        vm.prank(depositorC);
        game.joinRound{ value: BET_AMOUNT }(roundId, 3003);

        // Fresh relayers submit sealed ZK bets for chains 0, 1, 2 to fresh payout addresses
        bytes32[3] memory salts = [keccak256("secret-0"), keccak256("secret-1"), keccak256("secret-2")];
        address[3] memory payouts = [payoutA, payoutB, makeAddr("payoutC")];

        vm.prank(relayer1);
        game.submitSealedBet(roundId, _makeMockProof(roundId, 9001, game.computeSealedMessage(0, salts[0], payouts[0])));

        vm.prank(relayer2);
        game.submitSealedBet(roundId, _makeMockProof(roundId, 9002, game.computeSealedMessage(1, salts[1], payouts[1])));

        vm.prank(relayer1);
        game.submitSealedBet(roundId, _makeMockProof(roundId, 9003, game.computeSealedMessage(2, salts[2], payouts[2])));

        // Double bet with same nullifier must revert
        uint256 dupMsg = game.computeSealedMessage(0, keccak256("x"), payoutA);
        vm.prank(relayer2);
        vm.expectRevert(MockSemaphore.MockSemaphore__DuplicateNullifier.selector);
        game.submitSealedBet(roundId, _makeMockProof(roundId, 9001, dupMsg));

        // Advance past targetBlock and close round
        vm.roll(rOpen.targetBlock + 1);
        game.closeRound(roundId);

        // Reactive Lasna processes RoundClosed -> fires landTreasure + settleRound
        _triggerReactiveFromClosedRound(roundId);

        ChainSeekGame.Round memory rSettled = game.getRound(roundId);
        assertEq(uint8(rSettled.state), uint8(ChainSeekGame.RoundState.Settled));
        assertTrue(rSettled.treasureStealth != address(0));

        // Check that treasure landed on the winning chain's TreasureVault and stealth address received bounty
        TreasureVault[3] memory vaults = [vaultBase, vaultEth, vaultUni];
        TreasureVault.TreasureRecord memory tr = vaults[rSettled.winningChainIdx].getTreasure(roundId);
        assertTrue(tr.landed);
        assertTrue(tr.bountyPaid);
        assertEq(vaults[rSettled.winningChainIdx].totalLandings(), 1);
        assertEq(vaults[rSettled.winningChainIdx].lastRoundId(), roundId);
        assertEq(tr.stealthRecipient, rSettled.treasureStealth);
        assertEq(rSettled.treasureStealth.balance, 0.0001 ether);

        // Winning player reveals from an unrelated fresh address
        address expectedWinner = payouts[rSettled.winningChainIdx];
        bytes32 winnerSalt = salts[rSettled.winningChainIdx];

        vm.prank(makeAddr("freshRevealer"));
        game.revealWinningBet(roundId, rSettled.winningChainIdx, winnerSalt, expectedWinner);

        // Finalize after reveal window expires (timestamp-based)
        vm.warp(rSettled.revealDeadline + 1);
        game.finalizeRound(roundId);

        // Anyone can push claim to fresh recipient
        uint256 balBefore = expectedWinner.balance;
        vm.prank(relayer2);
        game.claimPayout(roundId, expectedWinner);
        assertEq(expectedWinner.balance - balBefore, BET_AMOUNT * 3);
    }

    function test_MultipleWinnersSplitPotEqually() public {
        uint256 roundId = game.openRound(5, keccak256("split-salt"));
        ChainSeekGame.Round memory rOpen = game.getRound(roundId);

        // Join 3 players
        vm.prank(depositorA);
        game.joinRound{ value: BET_AMOUNT }(roundId, 11);
        vm.prank(depositorB);
        game.joinRound{ value: BET_AMOUNT }(roundId, 22);
        vm.prank(depositorC);
        game.joinRound{ value: BET_AMOUNT }(roundId, 33);

        // Advance to find winning chain deterministically for test setup? No, pick all 3 on every chain or use 2 winners!
        // Let's submit 3 bets: 2 on chain 0, 2 on chain 1, 2 on chain 2 by adding 3 more depositors?
        // Simpler: compute winning chain via roll, or just pick the winning chain in a commit-reveal test.
        // Actually in Foundry `blockhash(rOpen.targetBlock)` is deterministic! Let's submit 2 bets per chain (6 total):
        address[6] memory payers = [
            makeAddr("p0a"), makeAddr("p0b"),
            makeAddr("p1a"), makeAddr("p1b"),
            makeAddr("p2a"), makeAddr("p2b")
        ];
        bytes32[6] memory salts;
        for (uint256 i = 0; i < 6; i++) {
            salts[i] = keccak256(abi.encode("split", i));
            uint8 cid = uint8(i / 2);
            uint256 m = game.computeSealedMessage(cid, salts[i], payers[i]);
            game.submitSealedBet(roundId, _makeMockProof(roundId, 500 + i, m));
        }

        vm.roll(rOpen.targetBlock + 1);
        game.closeRound(roundId);
        _triggerReactiveFromClosedRound(roundId);

        ChainSeekGame.Round memory rSettled = game.getRound(roundId);
        uint256 wIdx = rSettled.winningChainIdx;

        game.revealWinningBet(roundId, uint8(wIdx), salts[wIdx * 2], payers[wIdx * 2]);
        game.revealWinningBet(roundId, uint8(wIdx), salts[wIdx * 2 + 1], payers[wIdx * 2 + 1]);

        vm.warp(rSettled.revealDeadline + 1);
        game.finalizeRound(roundId);

        uint256 expectedShare = (BET_AMOUNT * 3) / 2;
        game.claimPayout(roundId, payers[wIdx * 2]);
        game.claimPayout(roundId, payers[wIdx * 2 + 1]);

        assertEq(payers[wIdx * 2].balance, expectedShare);
        assertEq(payers[wIdx * 2 + 1].balance, expectedShare);
    }

    function test_NoWinnerRollsPotToNextRound() public {
        uint256 round1 = game.openRound(5, keccak256("rollover-1"));
        ChainSeekGame.Round memory r1 = game.getRound(round1);

        vm.prank(depositorA);
        game.joinRound{ value: BET_AMOUNT }(round1, 777);
        vm.prank(depositorB);
        game.joinRound{ value: BET_AMOUNT }(round1, 888);

        vm.roll(r1.targetBlock + 1);
        game.closeRound(round1);
        _triggerReactiveFromClosedRound(round1);

        ChainSeekGame.Round memory r1Settled = game.getRound(round1);
        vm.warp(r1Settled.revealDeadline + 1);
        game.finalizeRound(round1);

        assertEq(game.rolloverPot(), BET_AMOUNT * 2);

        // Open round 2 -> automatically inherits rolled pot!
        uint256 round2 = game.openRound(5, keccak256("rollover-2"));
        ChainSeekGame.Round memory r2 = game.getRound(round2);
        assertEq(r2.pot, BET_AMOUNT * 2);
        assertEq(game.rolloverPot(), 0);
    }

    function test_Phase2CommitRevealFallbackMode() public {
        uint256 roundId = game.openRoundWithMode(5, keccak256("fallback-salt"), false);
        ChainSeekGame.Round memory rOpen = game.getRound(roundId);
        assertFalse(rOpen.zkMode);

        bytes32 s0 = keccak256("fb-0");
        bytes32 s1 = keccak256("fb-1");
        bytes32 s2 = keccak256("fb-2");
        address pC = makeAddr("fbPayoutC");

        vm.prank(depositorA);
        game.submitCommitBet{ value: BET_AMOUNT }(roundId, game.computeSealedMessage(0, s0, payoutA));
        vm.prank(depositorB);
        game.submitCommitBet{ value: BET_AMOUNT }(roundId, game.computeSealedMessage(1, s1, payoutB));
        vm.prank(depositorC);
        game.submitCommitBet{ value: BET_AMOUNT }(roundId, game.computeSealedMessage(2, s2, pC));

        // ZK functions must revert in commit-reveal mode
        vm.prank(depositorA);
        vm.expectRevert(abi.encodeWithSelector(ChainSeekGame.WrongPrivacyMode.selector, false));
        game.joinRound{ value: BET_AMOUNT }(roundId, 123);

        vm.roll(rOpen.targetBlock + 1);
        game.closeRound(roundId);
        _triggerReactiveFromClosedRound(roundId);

        ChainSeekGame.Round memory rSettled = game.getRound(roundId);
        address winner = rSettled.winningChainIdx == 0 ? payoutA : (rSettled.winningChainIdx == 1 ? payoutB : pC);
        bytes32 wSalt = rSettled.winningChainIdx == 0 ? s0 : (rSettled.winningChainIdx == 1 ? s1 : s2);

        game.revealWinningBet(roundId, rSettled.winningChainIdx, wSalt, winner);
        vm.warp(rSettled.revealDeadline + 1);
        game.finalizeRound(roundId);
        game.claimPayout(roundId, winner);

        assertEq(winner.balance, BET_AMOUNT * 3);
    }

    function test_AuthGuards_CallbacksAndReactive() public {
        uint256 roundId = game.openRound(5, keccak256("auth-salt"));
        ChainSeekGame.Round memory rOpen = game.getRound(roundId);
        vm.roll(rOpen.targetBlock + 1);
        game.closeRound(roundId);

        // Unauthorized caller cannot invoke react()
        IReactive.LogRecord memory dummyLog;
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, attacker, SYSTEM_ADDR));
        rsc.react(dummyLog);

        // Unauthorized caller cannot invoke settleRound()
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, attacker, SYSTEM_ADDR));
        game.settleRound(address(rsc), roundId, 0, makeAddr("s"), BASE_SEPOLIA);

        // Even callback proxy cannot spoof wrong RSC sender
        vm.prank(SYSTEM_ADDR);
        vm.expectRevert(abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, attacker, address(rsc)));
        game.settleRound(attacker, roundId, 0, makeAddr("s"), BASE_SEPOLIA);

        // Unauthorized caller cannot invoke landTreasure()
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, attacker, SYSTEM_ADDR));
        vaultEth.landTreasure(address(rsc), roundId, makeAddr("s"), bytes32(uint256(1)));

        // Callback proxy cannot spoof wrong RSC sender on TreasureVault
        vm.prank(SYSTEM_ADDR);
        vm.expectRevert(abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, attacker, address(rsc)));
        vaultEth.landTreasure(attacker, roundId, makeAddr("s"), bytes32(uint256(1)));
    }

    function test_RandomnessWindow_EarlyCloseAndRetarget() public {
        uint256 roundId = game.openRound(5, keccak256("window-salt"));
        ChainSeekGame.Round memory rOpen = game.getRound(roundId);

        // Cannot close at or before targetBlock
        vm.roll(rOpen.targetBlock);
        vm.expectRevert(
            abi.encodeWithSelector(ChainSeekGame.TargetBlockNotReached.selector, rOpen.targetBlock, rOpen.targetBlock)
        );
        game.closeRound(roundId);

        // If >256 blocks pass, closeRound reverts BlockhashExpired and retargetRound rescues it
        vm.roll(rOpen.targetBlock + 260);
        vm.expectRevert(
            abi.encodeWithSelector(ChainSeekGame.BlockhashExpired.selector, rOpen.targetBlock, rOpen.targetBlock + 260)
        );
        game.closeRound(roundId);

        game.retargetRound(roundId, 4);
        ChainSeekGame.Round memory rRetargeted = game.getRound(roundId);
        assertTrue(rRetargeted.bettingLocked);

        // Betting remains locked after retarget
        vm.prank(depositorA);
        vm.expectRevert(ChainSeekGame.BettingWindowClosed.selector);
        game.joinRound{ value: BET_AMOUNT }(roundId, 42);

        // Closing after new targetBlock succeeds
        vm.roll(rRetargeted.targetBlock + 1);
        game.closeRound(roundId);
        assertEq(uint8(game.getRound(roundId).state), uint8(ChainSeekGame.RoundState.Closed));
    }

    function test_WrongScopeRejected() public {
        uint256 roundId = game.openRound(5, keccak256("scope-salt"));
        vm.prank(depositorA);
        game.joinRound{ value: BET_AMOUNT }(roundId, 100);

        ISemaphoreV4.SemaphoreProof memory badProof = _makeMockProof(roundId + 1, 77, 123);
        vm.expectRevert(abi.encodeWithSelector(ChainSeekGame.InvalidProofScope.selector, roundId + 1, roundId));
        game.submitSealedBet(roundId, badProof);
    }
    // ------------------------------------------------------------------
    // Configurable callback gas
    // ------------------------------------------------------------------

    function _closeAndReact(bytes32 salt) internal returns (uint256 roundId, uint256 firstCb) {
        roundId = game.openRound(5, salt);
        ChainSeekGame.Round memory rOpen = game.getRound(roundId);
        vm.roll(rOpen.targetBlock + 1);
        game.closeRound(roundId);
        ChainSeekGame.Round memory r = game.getRound(roundId);
        IReactive.LogRecord memory logRec = IReactive.LogRecord({
            chainId: BASE_SEPOLIA,
            contractAddress: address(game),
            topic0: rsc.ROUND_CLOSED_TOPIC_0(),
            topic1: roundId,
            topic2: 0,
            topic3: 0,
            data: abi.encode(r.seed, r.numChains, r.pot, r.betCount),
            blockNumber: block.number,
            opCode: 2,
            blockHash: 0,
            txHash: 1,
            logIndex: 0
        });
        firstCb = system.callbackCount();
        vm.prank(SYSTEM_ADDR);
        rsc.react(logRec);
    }

    function test_CallbackGas_DefaultsAndPerChainOverride() public {
        assertEq(rsc.defaultTreasureGasLimit(), 500_000);
        assertEq(rsc.settleGasLimit(), 500_000);
        assertEq(rsc.treasureGasLimitFor(ETH_SEPOLIA), 500_000);

        rsc.setTreasureGasLimit(ETH_SEPOLIA, 900_000);
        rsc.setSettleGasLimit(600_000);
        assertEq(rsc.treasureGasLimitFor(ETH_SEPOLIA), 900_000);
        assertEq(rsc.treasureGasLimitFor(BASE_SEPOLIA), 500_000);

        // Drive rounds until each destination has been hit at least once and check the requested gas.
        bool[3] memory seen;
        for (uint256 i = 0; i < 40 && !(seen[0] && seen[1] && seen[2]); i++) {
            (uint256 roundId, uint256 cb) = _closeAndReact(keccak256(abi.encode("gas", i)));
            uint8 idx = rsc.roundWinningChain(roundId);
            seen[idx] = true;
            MockSystemContract.QueuedCallback memory treasureCb = system.getCallback(cb);
            MockSystemContract.QueuedCallback memory settleCb = system.getCallback(cb + 1);
            uint64 expected = treasureCb.chainId == ETH_SEPOLIA ? 900_000 : 500_000;
            assertEq(treasureCb.gasLimit, expected, "treasure gas");
            assertEq(settleCb.gasLimit, 600_000, "settle gas");
            assertEq(settleCb.chainId, BASE_SEPOLIA);
            (bool ok, ) = system.deliverCallback(cb);
            assertTrue(ok);
        }
        assertTrue(seen[0] && seen[1] && seen[2], "all three destinations reachable with numChains=3");

        // Clearing the override falls back to the default
        rsc.setTreasureGasLimit(ETH_SEPOLIA, 0);
        assertEq(rsc.treasureGasLimitFor(ETH_SEPOLIA), 500_000);
        rsc.setTreasureGasLimit(0, 400_000);
        assertEq(rsc.treasureGasLimitFor(UNICHAIN_SEPOLIA), 400_000);
    }

    function test_CallbackGas_BoundsAndAuth() public {
        uint64 minGas = rsc.MIN_CALLBACK_GAS_LIMIT();
        uint64 maxGas = rsc.MAX_CALLBACK_GAS_LIMIT();
        assertEq(minGas, 100_000);
        assertEq(maxGas, 900_000);

        vm.expectRevert(ChainSeekReactive.InvalidConfiguration.selector);
        rsc.setTreasureGasLimit(ETH_SEPOLIA, minGas - 1);
        vm.expectRevert(ChainSeekReactive.InvalidConfiguration.selector);
        rsc.setTreasureGasLimit(ETH_SEPOLIA, maxGas + 1);
        vm.expectRevert(ChainSeekReactive.InvalidConfiguration.selector);
        rsc.setTreasureGasLimit(0, 0); // default can never be cleared
        vm.expectRevert(ChainSeekReactive.InvalidConfiguration.selector);
        rsc.setSettleGasLimit(maxGas + 1);

        vm.startPrank(attacker);
        vm.expectRevert(ChainSeekReactive.OnlyOwner.selector);
        rsc.setTreasureGasLimit(ETH_SEPOLIA, 800_000);
        vm.expectRevert(ChainSeekReactive.OnlyOwner.selector);
        rsc.setSettleGasLimit(800_000);
        vm.expectRevert(ChainSeekReactive.OnlyOwner.selector);
        rsc.updateDestination(1, ETH_SEPOLIA, attacker, "x");
        vm.stopPrank();
    }

    function test_UpdateDestinationKeepsIndexOrder() public {
        assertEq(rsc.destinationCount(), 3);
        address newVault = address(new TreasureVault(IPayable(payable(SYSTEM_ADDR)), address(rsc), "Ethereum Sepolia v2", 0));
        rsc.updateDestination(1, ETH_SEPOLIA, newVault, "Ethereum Sepolia");
        (uint256 cid, address v, ) = rsc.destinations(1);
        assertEq(cid, ETH_SEPOLIA);
        assertEq(v, newVault);
        assertEq(rsc.destinationCount(), 3);
        vm.expectRevert(ChainSeekReactive.InvalidConfiguration.selector);
        rsc.updateDestination(3, ETH_SEPOLIA, newVault, "out of range");
    }

    function test_VaultLandingIsIdempotentAndPacksRecord() public {
        address stealth = makeAddr("stealth");
        vm.prank(SYSTEM_ADDR);
        vaultEth.landTreasure(address(rsc), 7, stealth, bytes32(uint256(42)));
        TreasureVault.TreasureRecord memory tr = vaultEth.getTreasure(7);
        assertTrue(tr.landed);
        assertTrue(tr.bountyPaid);
        assertEq(tr.stealthRecipient, stealth);
        assertEq(tr.timestamp, block.timestamp);
        assertEq(tr.blockNumber, block.number);
        assertEq(stealth.balance, 0.0001 ether);

        vm.prank(SYSTEM_ADDR);
        vm.expectRevert(abi.encodeWithSelector(TreasureVault.TreasureAlreadyLanded.selector, 7));
        vaultEth.landTreasure(address(rsc), 7, stealth, bytes32(uint256(42)));

        // Zero bounty still lands the beacon, without a transfer
        vaultEth.setTreasureBounty(0);
        vm.prank(SYSTEM_ADDR);
        vaultEth.landTreasure(address(rsc), 8, makeAddr("stealth8"), bytes32(uint256(43)));
        TreasureVault.TreasureRecord memory tr8 = vaultEth.getTreasure(8);
        assertTrue(tr8.landed);
        assertFalse(tr8.bountyPaid);
        assertEq(vaultEth.totalLandings(), 2);
        assertEq(vaultEth.lastRoundId(), 8);
    }
}
