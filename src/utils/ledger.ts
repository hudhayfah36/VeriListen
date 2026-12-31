import { ChainBlock, ChainTransaction, ContractState, ProofSubmission } from '../types/lms';
import { calculateTokenReward, computeNullifier, sha256Hex, signProofPayload } from './proofCrypto';

/**
 * Pure deterministic smart-contract simulation mirroring ProofOfListening.sol & AttentionToken.sol.
 * Verifies:
 *  1) Valid 64-char SHA-256 Merkle root
 *  2) Unique nullifier (blocks replay attacks)
 *  3) Attention ratio >= contract minAttentionThreshold
 *  4) Valid cryptographic signature commitment
 *  5) Chains block hashes immutably via prevHash
 */

export async function verifyAndExecuteProofTx(
  state: ContractState,
  submission: ProofSubmission,
  timestampMs = Date.now(),
): Promise<{
  nextState: ContractState;
  tx: ChainTransaction;
  block: ChainBlock;
  verified: boolean;
  reason?: string;
}> {
  const prevBlock = state.blocks[state.blocks.length - 1];
  const prevHash = prevBlock ? prevBlock.blockHash : '0'.repeat(64);
  const blockNumber = (prevBlock ? prevBlock.blockNumber : 0) + 1;

  const expectedNullifier = await computeNullifier(
    submission.walletAddress,
    submission.lectureId,
    submission.merkleRoot,
  );
  const expectedSig = await signProofPayload({
    studentWallet: submission.walletAddress,
    lectureId: submission.lectureId,
    merkleRoot: submission.merkleRoot,
    attentionRatio: submission.attentionRatio,
    epochCount: submission.epochCount,
  });

  let reason: string | undefined;
  if (!/^[a-f0-9]{64}$/i.test(submission.merkleRoot)) {
    reason = 'Invalid Merkle root format (expected 32-byte hex).';
  } else if (expectedNullifier !== submission.nullifierHash) {
    reason = 'Nullifier mismatch: proof does not bind to wallet and Merkle root.';
  } else if (state.usedNullifiers.includes(submission.nullifierHash)) {
    reason = 'Replay blocked: this nullifier has already been settled on-chain.';
  } else if (expectedSig !== submission.proofSignature) {
    reason = 'Invalid attestation signature commitment.';
  } else if (submission.attentionRatio < state.minAttentionThreshold) {
    reason = `Attention ${submission.attentionRatio}% is below contract threshold (${state.minAttentionThreshold}%).`;
  } else if (submission.epochCount < 1) {
    reason = 'Proof contains zero completed listening epochs.';
  }

  const verified = !reason;
  const passingEpochs = verified
    ? Math.max(1, Math.round((submission.epochCount * submission.attentionRatio) / 100))
    : 0;
  const tokensMinted = verified
    ? calculateTokenReward({
        passingEpochs,
        attentionRatio: submission.attentionRatio,
        minThreshold: state.minAttentionThreshold,
        tokensPerEpoch: state.tokensPerEpoch,
      })
    : 0;

  const txHash = await sha256Hex(
    `VL-TX|${blockNumber}|${submission.nullifierHash}|${timestampMs}|${verified ? '1' : '0'}`,
  );

  const tx: ChainTransaction = {
    txHash,
    proofId: submission.id,
    fromWallet: submission.walletAddress,
    toContract: state.contractAddress,
    lectureId: submission.lectureId,
    lectureTitle: submission.lectureTitle,
    studentName: submission.studentName,
    merkleRoot: submission.merkleRoot,
    nullifierHash: submission.nullifierHash,
    attentionRatio: submission.attentionRatio,
    tokensMinted,
    status: verified ? 'confirmed' : 'reverted',
    note: verified
      ? `Verified proof & minted ${tokensMinted} ${state.tokenSymbol}`
      : reason || 'Contract validation failed',
    timestampMs,
  };

  const blockHash = await sha256Hex(`VL-BLOCK|${blockNumber}|${prevHash}|${txHash}|${timestampMs}`);
  const block: ChainBlock = {
    blockNumber,
    timestampMs,
    prevHash,
    blockHash,
    validator: '0x71C9...UniValidator01',
    gasUsed: verified ? 68420 : 29110,
    transactions: [tx],
  };

  const prevBal = state.balances[submission.walletAddress] ?? 0;
  const nextBalances = verified
    ? { ...state.balances, [submission.walletAddress]: prevBal + tokensMinted }
    : state.balances;

  const nextState: ContractState = {
    ...state,
    totalMintedAttn: state.totalMintedAttn + tokensMinted,
    totalVerifiedProofs: state.totalVerifiedProofs + (verified ? 1 : 0),
    totalRejectedProofs: state.totalRejectedProofs + (verified ? 0 : 1),
    usedNullifiers: verified
      ? [...state.usedNullifiers, submission.nullifierHash]
      : state.usedNullifiers,
    balances: nextBalances,
    blocks: [...state.blocks, block],
  };

  return { nextState, tx, block, verified, reason };
}

/**
 * Cryptographically verify block-hash chaining across the entire ledger.
 */
export async function validateChainIntegrity(blocks: ChainBlock[]): Promise<{
  valid: boolean;
  checkedBlocks: number;
  brokenAtBlock?: number;
}> {
  if (blocks.length === 0) {
    return { valid: true, checkedBlocks: 0 };
  }
  for (let i = 1; i < blocks.length; i++) {
    const prev = blocks[i - 1];
    const curr = blocks[i];
    if (curr.prevHash !== prev.blockHash) {
      return { valid: false, checkedBlocks: i, brokenAtBlock: curr.blockNumber };
    }
    const txHash = curr.transactions[0]?.txHash ?? 'GENESIS';
    const expectedHash = await sha256Hex(
      `VL-BLOCK|${curr.blockNumber}|${curr.prevHash}|${txHash}|${curr.timestampMs}`,
    );
    if (curr.blockHash !== expectedHash) {
      return { valid: false, checkedBlocks: i, brokenAtBlock: curr.blockNumber };
    }
  }
  return { valid: true, checkedBlocks: blocks.length };
}
