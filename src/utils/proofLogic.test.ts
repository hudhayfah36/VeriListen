import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTokenReward,
  computeMerkleRoot,
  computeNullifier,
  createEpochCommitment,
  getMerkleProof,
  sha256Hex,
  signProofPayload,
  verifyMerkleProof,
} from './proofCrypto';
import { createInitialAttentionState, stepAttentionState } from './attentionEngine';
import { validateChainIntegrity, verifyAndExecuteProofTx } from './ledger';
import type { ContractState, ProofSubmission } from '../types/lms';

const TEST_WALLET = '0x1111111111111111111111111111111111111111';

test('blinded epoch commitments are deterministic and hide raw input differences inside salt', async () => {
  const c1 = await createEpochCommitment({
    studentWallet: TEST_WALLET,
    lectureId: 'lec-01',
    epochIndex: 0,
    focusScore: 91,
    passed: true,
    salt: 'fixed-salt-a',
  });
  const c2 = await createEpochCommitment({
    studentWallet: TEST_WALLET,
    lectureId: 'lec-01',
    epochIndex: 0,
    focusScore: 91,
    passed: true,
    salt: 'fixed-salt-b',
  });
  assert.equal(c1.length, 64);
  assert.notEqual(c1, c2);
});

test('Merkle root and inclusion proof verify legitimately and reject tampered leaves', async () => {
  const leaves = await Promise.all([
    sha256Hex('epoch-0'),
    sha256Hex('epoch-1'),
    sha256Hex('epoch-2'),
    sha256Hex('epoch-3'),
  ]);
  const root = await computeMerkleRoot(leaves);
  const proof = await getMerkleProof(leaves, 2);

  assert.equal(await verifyMerkleProof(leaves[2], proof, root), true);
  assert.equal(await verifyMerkleProof(leaves[1], proof, root), false);
});

test('token reward applies focus quality multiplier and zero reward below threshold', () => {
  assert.equal(
    calculateTokenReward({ passingEpochs: 4, attentionRatio: 70, minThreshold: 75, tokensPerEpoch: 5 }),
    0,
  );
  assert.equal(
    calculateTokenReward({ passingEpochs: 4, attentionRatio: 80, minThreshold: 75, tokensPerEpoch: 5 }),
    20,
  );
  assert.equal(
    calculateTokenReward({ passingEpochs: 4, attentionRatio: 95, minThreshold: 75, tokensPerEpoch: 5 }),
    24,
  );
});

test('attention engine auto-pauses after grace ticks when looking away and resumes when focused', () => {
  let s = createInitialAttentionState();
  s = stepAttentionState(s, { mode: 'looking_away', rawConfidence: 20, isPlaying: true });
  assert.equal(s.shouldAutoPause, false); // grace tick 1
  s = stepAttentionState(s, { mode: 'looking_away', rawConfidence: 15, isPlaying: true });
  assert.equal(s.shouldAutoPause, true); // triggers pause on tick 2
  assert.equal(s.totalPauseEvents, 1);

  s = stepAttentionState(s, { mode: 'focused', rawConfidence: 95, isPlaying: false });
  assert.equal(s.shouldAutoPause, true); // wait 1 tick to stabilize
  s = stepAttentionState(s, { mode: 'focused', rawConfidence: 96, isPlaying: false });
  assert.equal(s.shouldAutoPause, false); // resumed cleanly
});

test('tab hidden immediately pauses playback for anti-cheat integrity', () => {
  const s = stepAttentionState(createInitialAttentionState(), {
    mode: 'tab_hidden',
    rawConfidence: 0,
    isPlaying: true,
  });
  assert.equal(s.shouldAutoPause, true);
  assert.equal(s.state, 'tab_hidden');
});

test('smart contract ledger settles valid proofs, mints ATTN, and rejects replay nullifiers', async () => {
  const genesisHash = await sha256Hex('VL-BLOCK|0|GENESIS');
  const initialState: ContractState = {
    chainId: 31337,
    contractAddress: '0x2222222222222222222222222222222222222222',
    tokenContractAddress: '0x3333333333333333333333333333333333333333',
    tokenSymbol: 'ATTN',
    minAttentionThreshold: 75,
    tokensPerEpoch: 5,
    totalMintedAttn: 0,
    totalVerifiedProofs: 0,
    totalRejectedProofs: 0,
    usedNullifiers: [],
    balances: {},
    blocks: [
      {
        blockNumber: 0,
        timestampMs: 1700000000000,
        prevHash: '0'.repeat(64),
        blockHash: genesisHash,
        validator: 'Genesis',
        gasUsed: 0,
        transactions: [],
      },
    ],
  };

  const leaf = await sha256Hex('sample-epoch');
  const merkleRoot = await computeMerkleRoot([leaf]);
  const nullifierHash = await computeNullifier(TEST_WALLET, 'lec-01', merkleRoot);
  const proofSignature = await signProofPayload({
    studentWallet: TEST_WALLET,
    lectureId: 'lec-01',
    merkleRoot,
    attentionRatio: 94,
    epochCount: 4,
  });

  const sub: ProofSubmission = {
    id: 'proof-1',
    lectureId: 'lec-01',
    lectureTitle: 'Consensus Mechanisms',
    studentId: 'stu-1',
    studentName: 'Ayesha',
    walletAddress: TEST_WALLET,
    merkleRoot,
    nullifierHash,
    epochCount: 4,
    attentionRatio: 94,
    tokensEarned: 0,
    totalListeningSec: 60,
    proofSignature,
    createdAtMs: 1700000010000,
    status: 'queued_offline',
  };

  const first = await verifyAndExecuteProofTx(initialState, sub, 1700000015000);
  assert.equal(first.verified, true);
  assert.equal(first.tx.tokensMinted, 24);
  assert.equal(first.nextState.balances[TEST_WALLET], 24);

  // Replay attack must fail
  const replay = await verifyAndExecuteProofTx(first.nextState, sub, 1700000020000);
  assert.equal(replay.verified, false);
  assert.match(replay.reason || '', /Replay blocked/i);

  const integrity = await validateChainIntegrity(replay.nextState.blocks);
  assert.equal(integrity.valid, true);
  assert.equal(integrity.checkedBlocks, 3);
});

test('seeded initial blocks pass chain integrity verification once sealed', async () => {
  const { buildVerifiedSeedBlocks, INITIAL_CONTRACT_STATE } = await import('../data/seedData');
  const sealed = await buildVerifiedSeedBlocks(INITIAL_CONTRACT_STATE);
  const res = await validateChainIntegrity(sealed);
  assert.equal(res.valid, true);
  assert.equal(res.checkedBlocks, 3);
});
