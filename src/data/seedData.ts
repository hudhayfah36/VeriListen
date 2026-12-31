import { ContractState, Lecture, StudentRosterRow } from '../types/lms';
import { sha256Hex } from '../utils/proofCrypto';

export const PROOF_CONTRACT_ADDRESS = '0x9A4F2C81E6B7D09145F08E22A1B3C4D5E6F70819';
export const TOKEN_CONTRACT_ADDRESS = '0x4E1B7D09A3C8F2216B9D5E44C7A8F1029384756A';

const GENESIS_TS = 1798549500000;
const BLOCK1_TS = 1798630200000;
const BLOCK2_TS = 1798633380000;

export const SEED_LECTURES: Lecture[] = [
  {
    id: 'lec-consensus-01',
    courseCode: 'CS-412',
    moduleNumber: 1,
    title: 'Byzantine Fault Tolerance and Modern Consensus',
    speaker: 'Dr. Tariq Mahmood',
    format: 'Lecture',
    durationSec: 180,
    rewardPoolAttn: 60,
    minAttentionPercent: 75,
    merkleRootSeed: 'cs412-module-01-consensus',
    thumbnailUrl: '/src/assets/images/lecture_consensus_mechanisms_1798635977141.jpg',
    summary: 'How distributed nodes agree on transaction ordering under partial synchrony, comparing PBFT, Proof of Work, and Proof of Stake finality.',
    chapters: [
      { timeSec: 0, title: 'The Byzantine Generals Problem' },
      { timeSec: 45, title: 'Safety vs. Liveness Guarantees' },
      { timeSec: 100, title: 'Proof of Stake Checkpoints & Finality' },
      { timeSec: 145, title: 'Fork Choice Rules in Practice' },
    ],
    transcriptCue: [
      'When two honest validators propose blocks at the same height, consensus relies on a deterministic fork-choice rule rather than a central clock.',
      'Classical PBFT tolerates fewer than one-third malicious replicas, requiring quadratic message complexity across the committee.',
      'Proof of Stake replaces physical energy expenditure with economic collateral that can be slashed upon provable equivocation.',
      'Once a supermajority attests across two consecutive epochs, the checkpoint becomes economically finalized and irreversible.',
    ],
    createdBy: 'university-seed',
    isSeeded: true,
  },
  {
    id: 'lec-zkproofs-02',
    courseCode: 'CS-412',
    moduleNumber: 2,
    title: 'Zero-Knowledge Proofs for Student Privacy',
    speaker: 'Prof. Nadia Qureshi',
    format: 'Podcast',
    durationSec: 180,
    rewardPoolAttn: 65,
    minAttentionPercent: 75,
    merkleRootSeed: 'cs412-module-02-zkp',
    thumbnailUrl: '/src/assets/images/lecture_zk_proofs_1798635978149.jpg',
    summary: 'Constructing blinded commitments so students prove active lecture attendance without uploading raw webcam images or facial embeddings.',
    chapters: [
      { timeSec: 0, title: 'Why Raw Biometric Upload Fails Privacy' },
      { timeSec: 45, title: 'Salted Commitments & Binding Properties' },
      { timeSec: 105, title: 'Completeness, Soundness, Zero-Knowledge' },
      { timeSec: 145, title: 'Nullifiers to Block Replay Proofs' },
    ],
    transcriptCue: [
      'A privacy-preserving LMS never needs your face. It only needs a cryptographic guarantee that an attentive listener was present during each epoch.',
      'By hashing quantized attention scores together with a fresh client-side random salt, commitments stay binding yet mathematically opaque.',
      'Nullifier hashes let smart contracts confirm a proof has never been claimed before without linking multiple sessions to the same raw identity.',
      'This architecture pushes sensitive computation to the edge while anchoring lightweight audit receipts on a transparent public ledger.',
    ],
    createdBy: 'university-seed',
    isSeeded: true,
  },
  {
    id: 'lec-contracts-03',
    courseCode: 'CS-412',
    moduleNumber: 3,
    title: 'Smart Contract Reward Economics and Verification',
    speaker: 'Dr. Hassan Raza',
    format: 'Lecture',
    durationSec: 180,
    rewardPoolAttn: 70,
    minAttentionPercent: 75,
    merkleRootSeed: 'cs412-module-03-contracts',
    thumbnailUrl: '/src/assets/images/lecture_smart_contracts_1798635978050.jpg',
    summary: 'Designing ERC-20 participation tokens, gas-efficient calldata verification, and automated reward distribution triggered by on-chain proofs.',
    chapters: [
      { timeSec: 0, title: 'Designing Deterministic State Transitions' },
      { timeSec: 50, title: 'Nullifier Mapping & Reentrancy Safety' },
      { timeSec: 110, title: 'ERC-20 ATTN Token Mint Policies' },
      { timeSec: 150, title: 'Decentralized Governance of Thresholds' },
    ],
    transcriptCue: [
      'Every state change inside a smart contract must be deterministic so independent nodes arrive at the exact same token balance.',
      'Before minting ATTN tokens, ProofOfListening.sol marks the nullifier spent using checks-effects-interactions to prevent double claims.',
      'Batching multiple fifteen-second listening epochs into a single Merkle root reduces gas costs by more than eighty percent.',
      'Faculty committees can adjust the minimum attention threshold transparently through time-locked governance proposals.',
    ],
    createdBy: 'university-seed',
    isSeeded: true,
  },
  {
    id: 'lec-merkle-04',
    courseCode: 'CS-412',
    moduleNumber: 4,
    title: 'Merkle Trees and Offline Proof Synchronization',
    speaker: 'Prof. Sana Malik',
    format: 'Podcast',
    durationSec: 180,
    rewardPoolAttn: 60,
    minAttentionPercent: 75,
    merkleRootSeed: 'cs412-module-04-merkle',
    thumbnailUrl: '/src/assets/images/lecture_merkle_trees_1798635980111.jpg',
    summary: 'Aggregating offline listening epochs locally on mobile devices and syncing compact inclusion proofs once connectivity returns.',
    chapters: [
      { timeSec: 0, title: 'Local-First Architectures for Campus Wi-Fi' },
      { timeSec: 45, title: 'Hashing Pairs into a Compact Root' },
      { timeSec: 100, title: 'Logarithmic Inclusion Verification' },
      { timeSec: 145, title: 'Handling Delayed Settlement & Ordering' },
    ],
    transcriptCue: [
      'Students commuting with intermittent mobile coverage should never lose participation credit for genuinely completed lectures.',
      'Each local listening epoch appends one SHA-256 leaf hash to an offline queue stored securely in browser memory.',
      'When connectivity resumes, the client computes a single 32-byte Merkle root and submits the compact bundle to the contract.',
      'Teachers can independently spot-check any individual epoch using only log-base-two sibling hashes.',
    ],
    createdBy: 'university-seed',
    isSeeded: true,
  },
];

export const SEED_ROSTER: StudentRosterRow[] = [
  {
    studentId: 'stu-01',
    studentName: 'Ayesha Siddiqui',
    walletAddress: '0x7a2f8c1d4e9b6032a11c8e5d0f9b4a7c2e1d8034',
    cohort: 'Section A',
    lecturesCompleted: 4,
    avgAttention: 95,
    pauseAlerts: 1,
    attnBalance: 245,
    lastVerifiedAt: Date.now() - 1000 * 60 * 35,
    proofStatus: 'Verified',
  },
  {
    studentId: 'stu-02',
    studentName: 'Bilal Ahmed',
    walletAddress: '0x3c91d4a7e2b5804f1c6a9d3e7b2f8015a4c6e922',
    cohort: 'Section A',
    lecturesCompleted: 4,
    avgAttention: 89,
    pauseAlerts: 3,
    attnBalance: 210,
    lastVerifiedAt: Date.now() - 1000 * 60 * 90,
    proofStatus: 'Verified',
  },
  {
    studentId: 'stu-03',
    studentName: 'Zainab Farooq',
    walletAddress: '0x9f12b6e3c8d47105a2e9c4f1d6b80327e5a1c448',
    cohort: 'Section B',
    lecturesCompleted: 3,
    avgAttention: 92,
    pauseAlerts: 2,
    attnBalance: 184,
    lastVerifiedAt: Date.now() - 1000 * 60 * 140,
    proofStatus: 'Verified',
  },
  {
    studentId: 'stu-04',
    studentName: 'Hamza Tariq',
    walletAddress: '0x5e40a1c9b7d38261f4e0a8c5d9b21734c6e8f019',
    cohort: 'Section B',
    lecturesCompleted: 3,
    avgAttention: 78,
    pauseAlerts: 6,
    attnBalance: 120,
    lastVerifiedAt: Date.now() - 1000 * 60 * 260,
    proofStatus: 'Partial',
  },
  {
    studentId: 'stu-05',
    studentName: 'Mariam Iqbal',
    walletAddress: '0x2d87c5a1f4b9603e7c2d1a8f5b4e9063d1c7a855',
    cohort: 'Section A',
    lecturesCompleted: 4,
    avgAttention: 96,
    pauseAlerts: 0,
    attnBalance: 268,
    lastVerifiedAt: Date.now() - 1000 * 60 * 18,
    proofStatus: 'Verified',
  },
  {
    studentId: 'stu-06',
    studentName: 'Usman Khalid',
    walletAddress: '0x8b64e2d0c3a79518f1b4d6e2c9a05738e4b1c260',
    cohort: 'Section C',
    lecturesCompleted: 2,
    avgAttention: 64,
    pauseAlerts: 11,
    attnBalance: 45,
    lastVerifiedAt: Date.now() - 1000 * 60 * 60 * 19,
    proofStatus: 'Attention Risk',
  },
];

export const INITIAL_ATTENTION_SERIES = [
  { label: '00:00', focused: 94, paused: 6, classAvg: 91 },
  { label: '00:30', focused: 91, paused: 9, classAvg: 88 },
  { label: '01:00', focused: 88, paused: 12, classAvg: 86 },
  { label: '01:30', focused: 84, paused: 16, classAvg: 85 },
  { label: '02:00', focused: 90, paused: 10, classAvg: 87 },
  { label: '02:30', focused: 93, paused: 7, classAvg: 90 },
  { label: '03:00', focused: 89, paused: 11, classAvg: 88 },
];

export const INITIAL_CONTRACT_STATE: ContractState = {
  chainId: 31337,
  contractAddress: PROOF_CONTRACT_ADDRESS,
  tokenContractAddress: TOKEN_CONTRACT_ADDRESS,
  tokenSymbol: 'ATTN',
  minAttentionThreshold: 75,
  tokensPerEpoch: 5,
  totalMintedAttn: 1072,
  totalVerifiedProofs: 14,
  totalRejectedProofs: 1,
  usedNullifiers: [
    '9a2e4f1c8b7d0e6a3f2c1b9d8e7a6f5c4b3a2e1d0f9c8b7a6e5d4c3b2a1f0e91',
    '4c8d1f2e7a6b9034e5d2c1b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a982',
  ],
  balances: {
    '0x7a2f8c1d4e9b6032a11c8e5d0f9b4a7c2e1d8034': 245,
    '0x3c91d4a7e2b5804f1c6a9d3e7b2f8015a4c6e922': 210,
    '0x9f12b6e3c8d47105a2e9c4f1d6b80327e5a1c448': 184,
    '0x5e40a1c9b7d38261f4e0a8c5d9b21734c6e8f019': 120,
    '0x2d87c5a1f4b9603e7c2d1a8f5b4e9063d1c7a855': 268,
    '0x8b64e2d0c3a79518f1b4d6e2c9a05738e4b1c260': 45,
  },
  blocks: [
    {
      blockNumber: 0,
      timestampMs: GENESIS_TS,
      prevHash: '0'.repeat(64),
      blockHash: '8b3d6f2a9c4e1b7d0f5a8c2e6b9d4f1a7c3e8b2d5f0a9c4e1b7d6f2a3c8e5b10',
      validator: '0x0000...GenesisAuthority',
      gasUsed: 0,
      transactions: [],
    },
    {
      blockNumber: 1,
      timestampMs: BLOCK1_TS,
      prevHash: '8b3d6f2a9c4e1b7d0f5a8c2e6b9d4f1a7c3e8b2d5f0a9c4e1b7d6f2a3c8e5b10',
      blockHash: '3e7a1c9d4f2b8e05a6c3d7f1b4e8a2c9d5f0b3e7a1c6d4f8b2e9a5c3d7f1b042',
      validator: '0x71C9...UniValidator01',
      gasUsed: 68420,
      transactions: [
        {
          txHash: 'a4f1c9e2d7b38054f6c2a8d1e9b4f7c3a2d8e5b1c6f4a9d2e7b3c8f1a5d6e290',
          proofId: 'seed-proof-01',
          fromWallet: '0x7a2f8c1d4e9b6032a11c8e5d0f9b4a7c2e1d8034',
          toContract: PROOF_CONTRACT_ADDRESS,
          lectureId: 'lec-consensus-01',
          lectureTitle: 'Byzantine Fault Tolerance and Modern Consensus',
          studentName: 'Ayesha Siddiqui',
          merkleRoot: 'd4b7e2a9c1f80635b2e4d9a7c6f1b8e3a5d2c9f4b7e0a1d6c8f3b5e2a9d4c701',
          nullifierHash: '9a2e4f1c8b7d0e6a3f2c1b9d8e7a6f5c4b3a2e1d0f9c8b7a6e5d4c3b2a1f0e91',
          attentionRatio: 95,
          tokensMinted: 24,
          status: 'confirmed',
          note: 'Verified proof & minted 24 ATTN',
          timestampMs: BLOCK1_TS,
        },
      ],
    },
    {
      blockNumber: 2,
      timestampMs: BLOCK2_TS,
      prevHash: '3e7a1c9d4f2b8e05a6c3d7f1b4e8a2c9d5f0b3e7a1c6d4f8b2e9a5c3d7f1b042',
      blockHash: 'f2b9d4e7a1c83065b4e2f9d7a1c3e8b5d2f6a0c9e4b7d1f8a3c5e2b9d4f7a188',
      validator: '0x71C9...UniValidator01',
      gasUsed: 29110,
      transactions: [
        {
          txHash: 'c7e2b4d9a1f85036e2c4b7d1a9f6e3c8b5d2a7f4e1c9b6d3a8f5e2c7b4d1a093',
          proofId: 'seed-proof-02',
          fromWallet: '0x8b64e2d0c3a79518f1b4d6e2c9a05738e4b1c260',
          toContract: PROOF_CONTRACT_ADDRESS,
          lectureId: 'lec-zkproofs-02',
          lectureTitle: 'Zero-Knowledge Proofs for Student Privacy',
          studentName: 'Usman Khalid',
          merkleRoot: '7e1b4d9c2a6f8035e1b7d4c9a2f6e8b3d5a1c7f4e9b2d6a8c3f5e1b7d4a9c204',
          nullifierHash: '4c8d1f2e7a6b9034e5d2c1b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a982',
          attentionRatio: 64,
          tokensMinted: 0,
          status: 'reverted',
          note: 'Attention 64% is below contract threshold (75%).',
          timestampMs: BLOCK2_TS,
        },
      ],
    },
  ],
};

/**
 * Re-seal initial seeded blocks using real SHA-256 hash chaining so the
 * interactive chain integrity audit cryptographically passes out of the box.
 */
export async function buildVerifiedSeedBlocks(base: ContractState): Promise<ContractState['blocks']> {
  const blocks = base.blocks.map((b) => ({ ...b, transactions: [...b.transactions] }));
  if (blocks.length === 0) return blocks;
  blocks[0].blockHash = await sha256Hex(`VL-BLOCK|0|${blocks[0].prevHash}|GENESIS|${blocks[0].timestampMs}`);
  for (let i = 1; i < blocks.length; i++) {
    const prev = blocks[i - 1];
    const curr = blocks[i];
    curr.prevHash = prev.blockHash;
    const txHash = curr.transactions[0]?.txHash ?? 'GENESIS';
    curr.blockHash = await sha256Hex(`VL-BLOCK|${curr.blockNumber}|${curr.prevHash}|${txHash}|${curr.timestampMs}`);
  }
  return blocks;
}

export const SOLIDITY_PROOF_CONTRACT = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IAttentionToken {
    function mint(address recipient, uint256 amount) external;
}

/// @title ProofOfListening — Privacy-Protected University LMS Verifier
/// @notice Accepts blinded SHA-256 Merkle roots instead of raw biometric video.
///         Prevents replay attacks using a nullifier registry and mints ATTN tokens.
contract ProofOfListening {
    IAttentionToken public immutable attentionToken;
    address public governance;
    uint256 public minAttentionPercent = 75;
    uint256 public tokensPerEpoch = 5 * 1e18;

    mapping(bytes32 => bool) public usedNullifiers;
    mapping(bytes32 => uint256) public lectureRootsCount;

    event ProofVerified(
        address indexed student,
        string indexed lectureId,
        bytes32 merkleRoot,
        bytes32 nullifierHash,
        uint256 attentionPercent,
        uint256 rewardMinted
    );

    error ReplayDetected(bytes32 nullifierHash);
    error InsufficientAttention(uint256 submitted, uint256 required);
    error InvalidEpochCount();
    error Unauthorized();

    constructor(address tokenAddress) {
        attentionToken = IAttentionToken(tokenAddress);
        governance = msg.sender;
    }

    function submitListeningProof(
        string calldata lectureId,
        bytes32 merkleRoot,
        bytes32 nullifierHash,
        uint256 epochCount,
        uint256 attentionPercent,
        bytes32 attestationSig
    ) external {
        // 1. Ensure nullifier binds to sender, lecture, and Merkle root
        bytes32 expectedNullifier = sha256(
            abi.encodePacked("VL-NULLIFIER|", msg.sender, "|", lectureId, "|", merkleRoot)
        );
        require(nullifierHash == expectedNullifier, "Invalid nullifier binding");

        // 2. Prevent double-claiming / replay attacks
        if (usedNullifiers[nullifierHash]) {
            revert ReplayDetected(nullifierHash);
        }

        // 3. Enforce course attention threshold & valid epoch count
        if (epochCount == 0) revert InvalidEpochCount();
        if (attentionPercent < minAttentionPercent) {
            revert InsufficientAttention(attentionPercent, minAttentionPercent);
        }

        // 4. Verify non-zero cryptographic attestation commitment
        require(attestationSig != bytes32(0), "Missing signature commitment");

        // Checks-Effects-Interactions: mark nullifier spent before minting
        usedNullifiers[nullifierHash] = true;
        lectureRootsCount[keccak256(bytes(lectureId))] += 1;

        uint256 passingEpochs = (epochCount * attentionPercent) / 100;
        if (passingEpochs == 0) passingEpochs = 1;

        uint256 multiplier = attentionPercent >= 92 ? 120
            : (attentionPercent >= 85 ? 110 : 100);
        uint256 reward = (passingEpochs * tokensPerEpoch * multiplier) / 100;

        attentionToken.mint(msg.sender, reward);

        emit ProofVerified(
            msg.sender,
            lectureId,
            merkleRoot,
            nullifierHash,
            attentionPercent,
            reward
        );
    }

    function setMinAttentionPercent(uint256 nextThreshold) external {
        if (msg.sender != governance) revert Unauthorized();
        require(nextThreshold >= 50 && nextThreshold <= 100, "Threshold out of range");
        minAttentionPercent = nextThreshold;
    }
}`;

export const SOLIDITY_TOKEN_CONTRACT = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AttentionToken (ATTN) — Non-Custodial Course Participation Token
/// @notice Only the verified ProofOfListening contract may mint new ATTN rewards.
contract AttentionToken {
    string public constant name = "VeriListen Attention Token";
    string public constant symbol = "ATTN";
    uint8 public constant decimals = 18;

    uint256 public totalSupply;
    address public minter;
    address public admin;

    mapping(address => uint256) public balanceOf;
    event Transfer(address indexed from, address indexed to, uint256 value);

    constructor() {
        admin = msg.sender;
    }

    function setMinter(address verifierContract) external {
        require(msg.sender == admin, "Only admin");
        require(minter == address(0), "Minter already locked");
        minter = verifierContract;
    }

    function mint(address recipient, uint256 amount) external {
        require(msg.sender == minter, "Only ProofOfListening contract");
        totalSupply += amount;
        balanceOf[recipient] += amount;
        emit Transfer(address(0), recipient, amount);
    }
}`;
