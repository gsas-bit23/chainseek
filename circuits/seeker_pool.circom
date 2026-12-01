pragma circom 2.1.6;

include "../node_modules/circomlib/circuits/poseidon.circom";

/// Selects (left, right) ordering for a Merkle tree sibling given selector bit s in {0, 1}.
///   s == 0 -> [in[0], in[1]] (current hash is left child)
///   s == 1 -> [in[1], in[0]] (current hash is right child)
template DualMux() {
    signal input in[2];
    signal input s;
    signal output out[2];

    s * (1 - s) === 0;
    out[0] <== (in[1] - in[0]) * s + in[0];
    out[1] <== (in[0] - in[1]) * s + in[1];
}

/// Verifies Poseidon(2) Merkle inclusion of `leaf` against `root` at depth `levels`.
template MerkleTreeChecker(levels) {
    signal input leaf;
    signal input root;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    component selectors[levels];
    component hashers[levels];

    for (var i = 0; i < levels; i++) {
        selectors[i] = DualMux();
        selectors[i].in[0] <== i == 0 ? leaf : hashers[i - 1].out;
        selectors[i].in[1] <== pathElements[i];
        selectors[i].s <== pathIndices[i];

        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== selectors[i].out[0];
        hashers[i].inputs[1] <== selectors[i].out[1];
    }

    root === hashers[levels - 1].out;
}

/// Tornado / Privacy-Pools style spend circuit for ChainSeek SeekerPool (depth 20).
/// Proves knowledge of (nullifier, secret) whose commitment Poseidon(2)(nullifier, secret)
/// sits in the pool Merkle tree rooted at `root`, reveals `nullifierHash = Poseidon(1)(nullifier)`
/// to prevent double-spends, and binds `actionHash` (join roundId + Semaphore identityCommitment
/// OR withdraw recipient, domain-separated by chainId and pool address) against relayer tampering.
template SeekerPoolSpend(levels) {
    // Public inputs
    signal input root;
    signal input nullifierHash;
    signal input actionHash;

    // Private inputs
    signal input nullifier;
    signal input secret;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    // 1. commitment = Poseidon(2)(nullifier, secret)
    component commitHasher = Poseidon(2);
    commitHasher.inputs[0] <== nullifier;
    commitHasher.inputs[1] <== secret;

    // 2. nullifierHash = Poseidon(1)(nullifier)
    //    Domain-separated from commitment (Poseidon t=2 vs t=3).
    component nullifierHasher = Poseidon(1);
    nullifierHasher.inputs[0] <== nullifier;
    nullifierHasher.out === nullifierHash;

    // 3. Verify Merkle inclusion in `root`
    component tree = MerkleTreeChecker(levels);
    tree.leaf <== commitHasher.out;
    tree.root <== root;
    for (var i = 0; i < levels; i++) {
        tree.pathElements[i] <== pathElements[i];
        tree.pathIndices[i] <== pathIndices[i];
    }

    // 4. Quadratic constraint binding actionHash into R1CS against Groth16 malleability.
    signal actionHashSquare;
    actionHashSquare <== actionHash * actionHash;
}

component main {public [root, nullifierHash, actionHash]} = SeekerPoolSpend(20);
