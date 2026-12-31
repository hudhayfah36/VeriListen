/**
 * Pure cryptographic primitives for privacy-protected Proof-of-Listening.
 * Works identically in browsers (Web Crypto) and Node.js 22 (node:crypto globalThis.crypto).
 * Never transmits raw biometric frames — only blinded SHA-256 commitments & Merkle roots.
 */

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function generateSalt(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

/**
 * Derive a deterministic EVM-compatible wallet address from a user/student identifier.
 */
export async function deriveWalletAddress(seed: string): Promise<string> {
  const digest = await sha256Hex(`verilisten:wallet:${seed}`);
  return `0x${digest.slice(0, 40)}`;
}

/**
 * Create a privacy-preserving blinded commitment for one listening epoch.
 * Raw face landmarks, camera pixels, and images are NEVER included — only quantized focus outcome + salt.
 */
export async function createEpochCommitment(params: {
  studentWallet: string;
  lectureId: string;
  epochIndex: number;
  focusScore: number;
  passed: boolean;
  salt: string;
}): Promise<string> {
  const quantizedBand = Math.round(params.focusScore / 5) * 5;
  const payload = [
    'VL-EPOCH-V1',
    params.studentWallet.toLowerCase(),
    params.lectureId,
    String(params.epochIndex),
    String(quantizedBand),
    params.passed ? '1' : '0',
    params.salt,
  ].join('|');
  return sha256Hex(payload);
}

/**
 * Build a deterministic binary SHA-256 Merkle root from ordered leaf hashes.
 */
export async function computeMerkleRoot(leafHashes: string[]): Promise<string> {
  if (leafHashes.length === 0) {
    return sha256Hex('VL-EMPTY-TREE');
  }
  let level = leafHashes.slice();
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      const combined = await sha256Hex(`${left}:${right}`);
      next.push(combined);
    }
    level = next;
  }
  return level[0];
}

/**
 * Compute a unique nullifier hash so a student cannot replay the same proof twice on-chain.
 */
export async function computeNullifier(
  studentWallet: string,
  lectureId: string,
  merkleRoot: string,
): Promise<string> {
  return sha256Hex(`VL-NULLIFIER|${studentWallet.toLowerCase()}|${lectureId}|${merkleRoot}`);
}

/**
 * Compute a deterministic local attestation signature binding wallet, lecture, root, and score.
 */
export async function signProofPayload(params: {
  studentWallet: string;
  lectureId: string;
  merkleRoot: string;
  attentionRatio: number;
  epochCount: number;
}): Promise<string> {
  const msg = `VL-SIG|${params.studentWallet.toLowerCase()}|${params.lectureId}|${params.merkleRoot}|${params.attentionRatio}|${params.epochCount}`;
  return sha256Hex(msg);
}

/**
 * Compute Merkle inclusion proof sibling path for a given leaf index.
 */
export async function getMerkleProof(
  leafHashes: string[],
  targetIndex: number,
): Promise<{ sibling: string; position: 'left' | 'right' }[]> {
  if (leafHashes.length <= 1 || targetIndex < 0 || targetIndex >= leafHashes.length) {
    return [];
  }
  const proof: { sibling: string; position: 'left' | 'right' }[] = [];
  let level = leafHashes.slice();
  let idx = targetIndex;
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1;
    const sibling = siblingIdx < level.length ? level[siblingIdx] : level[idx];
    proof.push({ sibling, position: isRight ? 'left' : 'right' });
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(await sha256Hex(`${left}:${right}`));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return proof;
}

/**
 * Verify a single leaf's Merkle inclusion proof against an expected root.
 */
export async function verifyMerkleProof(
  leafHash: string,
  proof: { sibling: string; position: 'left' | 'right' }[],
  expectedRoot: string,
): Promise<boolean> {
  let current = leafHash;
  for (const step of proof) {
    current =
      step.position === 'left'
        ? await sha256Hex(`${step.sibling}:${current}`)
        : await sha256Hex(`${current}:${step.sibling}`);
  }
  return current === expectedRoot;
}

/**
 * Calculate ATTN token reward based on verified passing epochs and focus quality multiplier.
 */
export function calculateTokenReward(params: {
  passingEpochs: number;
  attentionRatio: number;
  minThreshold: number;
  tokensPerEpoch: number;
}): number {
  if (params.passingEpochs <= 0 || params.attentionRatio < params.minThreshold) {
    return 0;
  }
  const base = params.passingEpochs * params.tokensPerEpoch;
  const focusBonus = params.attentionRatio >= 92 ? 1.2 : params.attentionRatio >= 85 ? 1.1 : 1.0;
  return Math.round(base * focusBonus);
}

export function shortenHash(hash: string, leading = 6, trailing = 4): string {
  if (!hash) return '';
  if (hash.length <= leading + trailing + 3) return hash;
  return `${hash.slice(0, leading)}...${hash.slice(-trailing)}`;
}
