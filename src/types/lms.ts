export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  TITLE_MAX: 140,
  SUMMARY_MAX: 400,
  COURSE_CODE_MAX: 24,
  NAME_MAX: 80,
  HASH_LEN: 64,
  WALLET_PATTERN: /^0x[a-fA-F0-9]{40}$/,
  MIN_ATTENTION_THRESHOLD: 75,
  EPOCH_DURATION_SECONDS: 15,
  TOKENS_PER_EPOCH: 5,
  MAX_OFFLINE_QUEUE: 100,
} as const;

export type AttentionState = 'focused' | 'looking_away' | 'absent' | 'tab_hidden' | 'paused';

export type NavTab = 'lectures' | 'teacher' | 'ledger' | 'contracts';

export interface Lecture {
  id: string;
  courseCode: string;
  moduleNumber: number;
  title: string;
  speaker: string;
  format: 'Lecture' | 'Podcast';
  durationSec: number;
  rewardPoolAttn: number;
  minAttentionPercent: number;
  merkleRootSeed: string;
  thumbnailUrl: string;
  summary: string;
  chapters: { timeSec: number; title: string }[];
  transcriptCue: string[];
  createdBy: string;
  isSeeded?: boolean;
}

export interface AttentionEpoch {
  index: number;
  startSec: number;
  endSec: number;
  focusScore: number; // 0-100
  samplesCount: number;
  focusedSamples: number;
  passed: boolean;
  /** Blinded SHA-256 commitment of local biometric metrics + salt (never raw video) */
  commitmentHash: string;
  /** Ephemeral local nonce kept only on-device until verification */
  localSalt: string;
  /** Signed attestation status */
  timestampMs: number;
}

export interface ProofSubmission {
  id: string;
  lectureId: string;
  lectureTitle: string;
  studentId: string;
  studentName: string;
  walletAddress: string;
  merkleRoot: string;
  nullifierHash: string;
  epochCount: number;
  attentionRatio: number; // 0-100
  tokensEarned: number;
  totalListeningSec: number;
  proofSignature: string;
  createdAtMs: number;
  status: 'queued_offline' | 'verified_onchain' | 'rejected';
  rejectionReason?: string;
  txHash?: string;
  blockNumber?: number;
}

export interface ChainBlock {
  blockNumber: number;
  timestampMs: number;
  prevHash: string;
  blockHash: string;
  validator: string;
  gasUsed: number;
  transactions: ChainTransaction[];
}

export interface ChainTransaction {
  txHash: string;
  proofId: string;
  fromWallet: string;
  toContract: string;
  lectureId: string;
  lectureTitle: string;
  studentName: string;
  merkleRoot: string;
  nullifierHash: string;
  attentionRatio: number;
  tokensMinted: number;
  status: 'confirmed' | 'reverted';
  note: string;
  timestampMs: number;
}

export interface StudentRosterRow {
  studentId: string;
  studentName: string;
  walletAddress: string;
  cohort: string;
  lecturesCompleted: number;
  avgAttention: number;
  pauseAlerts: number;
  attnBalance: number;
  lastVerifiedAt: number;
  proofStatus: 'Verified' | 'Partial' | 'Attention Risk';
}

export interface ContractState {
  chainId: number;
  contractAddress: string;
  tokenContractAddress: string;
  tokenSymbol: string;
  minAttentionThreshold: number;
  tokensPerEpoch: number;
  totalMintedAttn: number;
  totalVerifiedProofs: number;
  totalRejectedProofs: number;
  usedNullifiers: string[];
  balances: Record<string, number>;
  blocks: ChainBlock[];
}

export interface AppUserProfile {
  uid: string;
  displayName: string;
  walletAddress: string;
  role: 'student' | 'teacher';
  attnBalance: number;
  lecturesVerified: number;
}
