// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { Semaphore } from "@semaphore-protocol/contracts/Semaphore.sol";
import { ISemaphoreVerifier } from "@semaphore-protocol/contracts/interfaces/ISemaphoreVerifier.sol";
import { SemaphoreVerifier } from "@semaphore-protocol/contracts/base/SemaphoreVerifier.sol";
import { PoseidonT3 } from "poseidon-solidity/PoseidonT3.sol";

import { ChainSeekGame } from "../src/ChainSeekGame.sol";
import { ChainSeekReactive } from "../src/ChainSeekReactive.sol";
import { SeekerPool } from "../src/SeekerPool.sol";
import { SeekerPoolVerifier } from "../src/SeekerPoolVerifier.sol";

import { MockSystemContract } from "./mocks/MockSystemContract.sol";
import { RealSemaphoreProofFixture } from "./fixtures/RealSemaphoreProofFixture.sol";
import { RealSeekerPoolFixture } from "./fixtures/RealSeekerPoolFixture.sol";

/// @dev Thin wrapper contract exposing PoseidonT3.hash(uint256[2]) via staticcall for local tests,
///      matching the canonical PoseidonT3 deployment on Base Sepolia (0xB43122Ecb241DD50062641f089876679fd06599a).
contract LocalPoseidonT3 {
    function hash(uint256[2] memory inputs) external pure returns (uint256) {
        return PoseidonT3.hash(inputs);
    }
}

contract SeekerPoolTest is Test {
    address internal constant SYSTEM_ADDR = 0x8888888888888888888888888888888888888888;
    uint256 internal constant BET_AMOUNT = 0.0005 ether;

    SeekerPoolVerifier internal poolVerifier;
    LocalPoseidonT3 internal hasher;
    SemaphoreVerifier internal semaphoreVerifier;
    Semaphore internal realSemaphore;
    ChainSeekReactive internal rsc;
    ChainSeekGame internal game;
    SeekerPool internal pool;

    address internal depositor0 = makeAddr("depositor0");
    address internal depositor1 = makeAddr("depositor1");
    address internal depositor2 = makeAddr("depositor2");
    address internal relayer = makeAddr("productionRelayer");
    address internal attacker = makeAddr("attacker");

    function setUp() public {
        MockSystemContract impl = new MockSystemContract();
        vm.etch(SYSTEM_ADDR, address(impl).code);

        poolVerifier = new SeekerPoolVerifier();
        hasher = new LocalPoseidonT3();
        semaphoreVerifier = new SemaphoreVerifier();
        realSemaphore = new Semaphore(ISemaphoreVerifier(address(semaphoreVerifier)));

        rsc = new ChainSeekReactive{ value: 0.1 ether }();
        game = new ChainSeekGame(
            IPayable(payable(SYSTEM_ADDR)),
            address(rsc),
            address(realSemaphore),
            BET_AMOUNT,
            3,
            120,
            true
        );

        // Deploy SeekerPool at the exact deterministic address used in RealSeekerPoolFixture (chainId 31337)
        deployCodeTo(
            "SeekerPool.sol:SeekerPool",
            abi.encode(address(poolVerifier), address(game), address(hasher), BET_AMOUNT),
            RealSeekerPoolFixture.TEST_POOL_ADDR
        );
        pool = SeekerPool(RealSeekerPoolFixture.TEST_POOL_ADDR);

        vm.deal(depositor0, 1 ether);
        vm.deal(depositor1, 1 ether);
        vm.deal(depositor2, 1 ether);
        vm.deal(attacker, 1 ether);
    }

    function _depositThreeNotes() internal {
        vm.prank(depositor0);
        uint32 idx0 = pool.deposit{ value: BET_AMOUNT }(RealSeekerPoolFixture.NOTE0_COMMITMENT);
        assertEq(idx0, 0);

        vm.prank(depositor1);
        uint32 idx1 = pool.deposit{ value: BET_AMOUNT }(RealSeekerPoolFixture.NOTE1_COMMITMENT);
        assertEq(idx1, 1);
        assertEq(pool.getLastRoot(), RealSeekerPoolFixture.ROOT_AFTER_2);

        vm.prank(depositor2);
        uint32 idx2 = pool.deposit{ value: BET_AMOUNT }(RealSeekerPoolFixture.NOTE2_COMMITMENT);
        assertEq(idx2, 2);
        assertEq(pool.getLastRoot(), RealSeekerPoolFixture.ROOT_AFTER_3);
    }

    function test_DepositUpdatesMerkleTreeAndRootHistory() public {
        uint256 emptyRoot = pool.getLastRoot();
        assertTrue(pool.isKnownRoot(emptyRoot));
        assertFalse(pool.isKnownRoot(0));

        _depositThreeNotes();

        assertEq(pool.nextIndex(), 3);
        assertEq(address(pool).balance, BET_AMOUNT * 3);
        assertTrue(pool.commitments(RealSeekerPoolFixture.NOTE0_COMMITMENT));
        assertTrue(pool.isKnownRoot(emptyRoot));
        assertTrue(pool.isKnownRoot(RealSeekerPoolFixture.ROOT_AFTER_2));
        assertTrue(pool.isKnownRoot(RealSeekerPoolFixture.ROOT_AFTER_3));
    }

    function test_DepositWrongDenominationReverts() public {
        vm.prank(depositor0);
        vm.expectRevert(
            abi.encodeWithSelector(SeekerPool.WrongDenomination.selector, 0.0004 ether, BET_AMOUNT)
        );
        pool.deposit{ value: 0.0004 ether }(RealSeekerPoolFixture.NOTE0_COMMITMENT);

        vm.prank(depositor0);
        vm.expectRevert(
            abi.encodeWithSelector(SeekerPool.WrongDenomination.selector, 0.001 ether, BET_AMOUNT)
        );
        pool.deposit{ value: 0.001 ether }(RealSeekerPoolFixture.NOTE0_COMMITMENT);
    }

    function test_DepositInvalidOrDuplicateCommitmentReverts() public {
        vm.prank(depositor0);
        vm.expectRevert(SeekerPool.InvalidCommitment.selector);
        pool.deposit{ value: BET_AMOUNT }(0);

        uint256 fieldMod = pool.SNARK_SCALAR_FIELD();
        vm.prank(depositor0);
        vm.expectRevert(SeekerPool.InvalidCommitment.selector);
        pool.deposit{ value: BET_AMOUNT }(fieldMod);

        vm.prank(depositor0);
        pool.deposit{ value: BET_AMOUNT }(RealSeekerPoolFixture.NOTE0_COMMITMENT);

        vm.prank(depositor1);
        vm.expectRevert(
            abi.encodeWithSelector(
                SeekerPool.DuplicateCommitment.selector,
                RealSeekerPoolFixture.NOTE0_COMMITMENT
            )
        );
        pool.deposit{ value: BET_AMOUNT }(RealSeekerPoolFixture.NOTE0_COMMITMENT);
    }

    function test_ConstructorValidation() public {
        vm.expectRevert(SeekerPool.ZeroAddress.selector);
        new SeekerPool(address(0), address(game), address(hasher), BET_AMOUNT);

        vm.expectRevert(SeekerPool.InvalidConfig.selector);
        new SeekerPool(address(poolVerifier), address(game), address(hasher), 0.001 ether);
    }

    function test_RealGroth16_JoinRoundAndSemaphoreBetAndWithdraw() public {
        _depositThreeNotes();

        uint256 roundId = game.openRound(10, keccak256("pool-test-round"));
        assertEq(roundId, RealSeekerPoolFixture.ROUND_ID);

        // Relayer (NOT depositor0) joins Round #1 with Alice's Semaphore commitment using Note 0 proof
        vm.prank(relayer);
        pool.joinRound(
            RealSeekerPoolFixture.join0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            roundId,
            RealSeekerPoolFixture.ALICE_IDENTITY
        );

        // Relayer joins Round #1 with Bob's Semaphore commitment using Note 1 proof against EARLIER root
        vm.prank(relayer);
        pool.joinRound(
            RealSeekerPoolFixture.join1EarlyRootProof(),
            RealSeekerPoolFixture.ROOT_AFTER_2,
            RealSeekerPoolFixture.NOTE1_NULLIFIER_HASH,
            roundId,
            RealSeekerPoolFixture.BOB_IDENTITY
        );

        assertTrue(pool.isSpent(RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH));
        assertTrue(pool.isSpent(RealSeekerPoolFixture.NOTE1_NULLIFIER_HASH));
        assertFalse(pool.isSpent(RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH));

        ChainSeekGame.Round memory r = game.getRound(roundId);
        assertEq(r.memberCount, 2);
        assertEq(r.pot, BET_AMOUNT * 2);
        assertEq(address(pool).balance, BET_AMOUNT);

        // Both pool-joined identities can immediately submit REAL Semaphore v4 Groth16 sealed bets via relayer!
        vm.prank(relayer);
        game.submitSealedBet(roundId, RealSemaphoreProofFixture.aliceProof());
        vm.prank(relayer);
        game.submitSealedBet(roundId, RealSemaphoreProofFixture.bobProof());

        r = game.getRound(roundId);
        assertEq(r.betCount, 2);

        // Note 2 is unused -> withdraw gaslessly via relayer to fresh recipient
        address recipient = RealSeekerPoolFixture.WITHDRAW_RECIPIENT;
        uint256 balBefore = recipient.balance;
        vm.prank(relayer);
        pool.withdraw(
            RealSeekerPoolFixture.withdraw2Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH,
            payable(recipient)
        );

        assertEq(recipient.balance - balBefore, BET_AMOUNT);
        assertEq(address(pool).balance, 0);
        assertTrue(pool.isSpent(RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH));
    }

    function test_DoubleSpendReverts_SameActionAndCrossAction() public {
        _depositThreeNotes();
        uint256 roundId = game.openRound(10, keccak256("double-spend"));

        vm.prank(relayer);
        pool.joinRound(
            RealSeekerPoolFixture.join0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            roundId,
            RealSeekerPoolFixture.ALICE_IDENTITY
        );

        // 1. Replaying identical join proof reverts
        vm.prank(relayer);
        vm.expectRevert(
            abi.encodeWithSelector(
                SeekerPool.NullifierAlreadySpent.selector,
                RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH
            )
        );
        pool.joinRound(
            RealSeekerPoolFixture.join0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            roundId,
            RealSeekerPoolFixture.ALICE_IDENTITY
        );

        // 2. Trying to withdraw the ALREADY-JOINED note 0 with a valid withdraw proof reverts
        vm.prank(relayer);
        vm.expectRevert(
            abi.encodeWithSelector(
                SeekerPool.NullifierAlreadySpent.selector,
                RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH
            )
        );
        pool.withdraw(
            RealSeekerPoolFixture.doubleSpendWithdraw0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            payable(RealSeekerPoolFixture.WITHDRAW_RECIPIENT)
        );

        // 3. Withdrawing Note 2 twice reverts
        vm.prank(relayer);
        pool.withdraw(
            RealSeekerPoolFixture.withdraw2Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH,
            payable(RealSeekerPoolFixture.WITHDRAW_RECIPIENT)
        );

        vm.prank(relayer);
        vm.expectRevert(
            abi.encodeWithSelector(
                SeekerPool.NullifierAlreadySpent.selector,
                RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH
            )
        );
        pool.withdraw(
            RealSeekerPoolFixture.withdraw2Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH,
            payable(RealSeekerPoolFixture.WITHDRAW_RECIPIENT)
        );
    }

    function test_TamperedActionOrUnauthorizedSpendReverts() public {
        _depositThreeNotes();
        uint256 round1 = game.openRound(10, keccak256("r1"));
        uint256 round2 = game.openRound(10, keccak256("r2"));

        // 1. Relayer tries to redirect join0Proof to a different roundId -> InvalidProof
        vm.prank(attacker);
        vm.expectRevert(SeekerPool.InvalidProof.selector);
        pool.joinRound(
            RealSeekerPoolFixture.join0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            round2,
            RealSeekerPoolFixture.ALICE_IDENTITY
        );

        // 2. Relayer tries to swap identityCommitment -> InvalidProof
        vm.prank(attacker);
        vm.expectRevert(SeekerPool.InvalidProof.selector);
        pool.joinRound(
            RealSeekerPoolFixture.join0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            round1,
            RealSeekerPoolFixture.BOB_IDENTITY
        );

        // 3. Attacker tries to redirect withdraw2Proof to attacker address -> InvalidProof
        vm.prank(attacker);
        vm.expectRevert(SeekerPool.InvalidProof.selector);
        pool.withdraw(
            RealSeekerPoolFixture.withdraw2Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE2_NULLIFIER_HASH,
            payable(attacker)
        );

        // 4. Cross-action replay: join proof passed to withdraw -> InvalidProof
        vm.prank(attacker);
        vm.expectRevert(SeekerPool.InvalidProof.selector);
        pool.withdraw(
            RealSeekerPoolFixture.join0Proof(),
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            payable(RealSeekerPoolFixture.WITHDRAW_RECIPIENT)
        );

        // 5. Unknown root -> UnknownRoot
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(SeekerPool.UnknownRoot.selector, 12345));
        pool.joinRound(
            RealSeekerPoolFixture.join0Proof(),
            12345,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            round1,
            RealSeekerPoolFixture.ALICE_IDENTITY
        );

        // 6. Corrupted proof point -> InvalidProof
        SeekerPool.SpendProof memory bad = RealSeekerPoolFixture.join0Proof();
        bad.pA[0] = bad.pA[0] + 1;
        vm.prank(attacker);
        vm.expectRevert(SeekerPool.InvalidProof.selector);
        pool.joinRound(
            bad,
            RealSeekerPoolFixture.ROOT_AFTER_3,
            RealSeekerPoolFixture.NOTE0_NULLIFIER_HASH,
            round1,
            RealSeekerPoolFixture.ALICE_IDENTITY
        );
    }
}
