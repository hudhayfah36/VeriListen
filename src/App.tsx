import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Header } from './components/Header';
import { LecturePlayerView } from './components/LecturePlayerView';
import { TeacherDashboard } from './components/TeacherDashboard';
import { ChainLedgerView } from './components/ChainLedgerView';
import { SmartContractsView } from './components/SmartContractsView';
import { useOnlineStatus } from './components/PWAInstallButton';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  buildVerifiedSeedBlocks,
  INITIAL_CONTRACT_STATE,
  SEED_LECTURES,
  SEED_ROSTER,
} from './data/seedData';
import {
  AttentionEpoch,
  AttentionState,
  ContractState,
  Lecture,
  NavTab,
  ProofSubmission,
  StudentRosterRow,
  VALIDATION_LIMITS,
} from './types/lms';
import {
  AttentionTrackerState,
  createInitialAttentionState,
  stepAttentionState,
} from './utils/attentionEngine';
import {
  computeMerkleRoot,
  computeNullifier,
  createEpochCommitment,
  deriveWalletAddress,
  generateSalt,
  signProofPayload,
} from './utils/proofCrypto';
import { validateChainIntegrity, verifyAndExecuteProofTx } from './utils/ledger';
import { lectureAudioSynth } from './utils/audioSynth';
import { localPersistence } from './utils/storage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutUser,
  testConnection,
} from './lib/firebase';

const FALLBACK_THUMBNAILS = [
  '/src/assets/images/lecture_consensus_mechanisms_1798635977141.jpg',
  '/src/assets/images/lecture_zk_proofs_1798635978149.jpg',
  '/src/assets/images/lecture_smart_contracts_1798635978050.jpg',
  '/src/assets/images/lecture_merkle_trees_1798635980111.jpg',
];

function AppShell() {
  const browserOnline = useOnlineStatus();
  const [simulateOffline, setSimulateOffline] = useState(false);
  const isOffline = !browserOnline || simulateOffline;

  const [activeTab, setActiveTab] = useState<NavTab>('lectures');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<string>(
    () =>
      localPersistence.loadDemoWallet() ||
      '0x7a2f8c1d4e9b6032a11c8e5d0f9b4a7c2e1d8034',
  );

  // Lectures & active selection
  const [customLectures, setCustomLectures] = useState<Lecture[]>(() =>
    localPersistence.loadCustomLectures(),
  );
  const lectures = useMemo(
    () => [...SEED_LECTURES, ...customLectures],
    [customLectures],
  );
  const [selectedLectureId, setSelectedLectureId] = useState<string>(
    SEED_LECTURES[0].id,
  );
  const selectedLecture = useMemo(
    () => lectures.find((l) => l.id === selectedLectureId) ?? lectures[0],
    [lectures, selectedLectureId],
  );

  // Smart contract & offline queue
  const [contractState, setContractState] = useState<ContractState>(() =>
    localPersistence.loadContractState(INITIAL_CONTRACT_STATE),
  );
  const [offlineQueue, setOfflineQueue] = useState<ProofSubmission[]>(() =>
    localPersistence.loadOfflineQueue(),
  );
  const [submissions, setSubmissions] = useState<ProofSubmission[]>(() =>
    localPersistence.loadSubmissions(),
  );

  // Player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [simulatedMode, setSimulatedMode] = useState<AttentionState>('focused');
  const [attention, setAttention] = useState<AttentionTrackerState>(() =>
    createInitialAttentionState(),
  );
  const [epochs, setEpochs] = useState<AttentionEpoch[]>([]);
  const [epochSamples, setEpochSamples] = useState<number[]>([]);
  const [epochStartSec, setEpochStartSec] = useState(0);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [lastProofFeedback, setLastProofFeedback] = useState<{
    kind: 'verified' | 'queued' | 'error';
    message: string;
  } | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const simulatedModeRef = useRef(simulatedMode);
  const cameraEnabledRef = useRef(cameraEnabled);
  const smoothedScoreRef = useRef(attention.smoothedScore);
  isPlayingRef.current = isPlaying;
  simulatedModeRef.current = simulatedMode;
  cameraEnabledRef.current = cameraEnabled;
  smoothedScoreRef.current = attention.smoothedScore;

  // Persist local offline state safely
  useEffect(() => {
    localPersistence.saveContractState(contractState);
  }, [contractState]);

  useEffect(() => {
    localPersistence.saveOfflineQueue(offlineQueue);
  }, [offlineQueue]);

  useEffect(() => {
    localPersistence.saveSubmissions(submissions);
  }, [submissions]);

  useEffect(() => {
    localPersistence.saveCustomLectures(customLectures);
  }, [customLectures]);

  // Cryptographically seal initial seeded blocks on first boot if hashes don't chain yet
  useEffect(() => {
    let cancelled = false;
    void validateChainIntegrity(contractState.blocks).then(async (res) => {
      if (cancelled || res.valid) return;
      if (contractState.blocks.length <= 3) {
        const sealedBlocks = await buildVerifiedSeedBlocks(INITIAL_CONTRACT_STATE);
        if (!cancelled) {
          setContractState((prev) => ({ ...prev, blocks: sealedBlocks }));
        }
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Firebase connection & auth subscription
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        const derived = await deriveWalletAddress(user.uid);
        setWalletAddress(derived);
        localPersistence.saveDemoWallet(derived);
      } else if (!localPersistence.loadDemoWallet()) {
        const fallbackWallet = '0x7a2f8c1d4e9b6032a11c8e5d0f9b4a7c2e1d8034';
        setWalletAddress(fallbackWallet);
        localPersistence.saveDemoWallet(fallbackWallet);
      }
    });
    return () => unsub();
  }, []);

  // Sync user's saved proofs from Firestore on login (one-time bounded getDocs)
  useEffect(() => {
    if (!authReady || !authUser || isOffline) return;
    let cancelled = false;
    async function syncFromCloud() {
      if (!authUser) return;
      try {
        const q = query(
          collection(db, 'proofs'),
          where('studentId', '==', authUser.uid),
          limit(25),
        );
        const snap = await getDocs(q);
        if (cancelled) return;
        const cloudProofs: ProofSubmission[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d && typeof d.merkleRoot === 'string') {
            cloudProofs.push({
              id: docSnap.id,
              lectureId: String(d.lectureId || ''),
              lectureTitle: String(d.lectureTitle || ''),
              studentId: String(d.studentId || authUser.uid),
              studentName: String(d.studentName || 'Student'),
              walletAddress: String(d.walletAddress || ''),
              merkleRoot: String(d.merkleRoot || ''),
              nullifierHash: String(d.nullifierHash || ''),
              epochCount: Number(d.epochCount || 0),
              attentionRatio: Number(d.attentionRatio || 0),
              tokensEarned: Number(d.tokensEarned || 0),
              totalListeningSec: Number(d.totalListeningSec || 0),
              proofSignature: String(d.proofSignature || ''),
              createdAtMs: Number(d.createdAtMs || Date.now()),
              status:
                d.status === 'verified_onchain' || d.status === 'rejected'
                  ? d.status
                  : 'queued_offline',
              txHash: typeof d.txHash === 'string' ? d.txHash : undefined,
              blockNumber:
                typeof d.blockNumber === 'number' ? d.blockNumber : undefined,
            });
          }
        });
        if (cloudProofs.length > 0) {
          setSubmissions((prev) => {
            const ids = new Set(prev.map((p) => p.id));
            return [...cloudProofs.filter((c) => !ids.has(c.id)), ...prev];
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'proofs');
      }
    }
    void syncFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, authUser, isOffline]);

  // Keep Web Audio synth synced to playback state
  useEffect(() => {
    lectureAudioSynth.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (isPlaying && !attention.shouldAutoPause) {
      lectureAudioSynth.start();
    } else {
      lectureAudioSynth.stop();
    }
    return () => lectureAudioSynth.stop();
  }, [isPlaying, attention.shouldAutoPause]);

  // Real-time tab-visibility anti-cheat detection
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && isPlayingRef.current) {
        setAttention((prev) =>
          stepAttentionState(prev, {
            mode: 'tab_hidden',
            rawConfidence: 0,
            isPlaying: true,
          }),
        );
        setIsPlaying(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const handleSensorSignal = useCallback(
    (signal: { mode: AttentionState; rawConfidence: number; reason?: string }) => {
      setAttention((prev) => {
        const next = stepAttentionState(prev, {
          mode: signal.mode,
          rawConfidence: signal.rawConfidence,
          isPlaying: isPlayingRef.current,
          reason: signal.reason,
        });
        if (next.shouldAutoPause && isPlayingRef.current) {
          setIsPlaying(false);
        }
        return next;
      });
    },
    [],
  );

  // Drive simulation sensor + lecture timer + epoch sealing at 1Hz
  useEffect(() => {
    const interval = window.setInterval(() => {
      // Only run simulation tick when webcam is off
      if (!cameraEnabledRef.current) {
        const m = simulatedModeRef.current;
        const rawConfidence = m === 'focused' ? 92 + Math.floor(Math.random() * 6) : m === 'looking_away' ? 28 : 8;
        setAttention((prev) => {
          const next = stepAttentionState(prev, {
            mode: m,
            rawConfidence,
            isPlaying: isPlayingRef.current,
          });
          if (next.shouldAutoPause && isPlayingRef.current) {
            setIsPlaying(false);
          }
          return next;
        });
      }

      if (!isPlayingRef.current) return;

      setCurrentTimeSec((prevSec) => {
        if (prevSec >= selectedLecture.durationSec) {
          setIsPlaying(false);
          return selectedLecture.durationSec;
        }
        return prevSec + 1;
      });

      setEpochSamples((prev) => {
        const currentScore = smoothedScoreRef.current;
        const sampleScore =
          simulatedModeRef.current === 'focused' || cameraEnabledRef.current
            ? currentScore
            : Math.min(currentScore, 35);
        return [...prev, sampleScore];
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [selectedLecture.durationSec]);

  // Seal a blinded cryptographic epoch every 15 active listening samples
  useEffect(() => {
    if (epochSamples.length < VALIDATION_LIMITS.EPOCH_DURATION_SECONDS) return;

    const captured = epochSamples.slice(0, VALIDATION_LIMITS.EPOCH_DURATION_SECONDS);
    setEpochSamples([]);
    const startSec = epochStartSec;
    const endSec = startSec + captured.length;
    setEpochStartSec(endSec);

    const avg = Math.round(captured.reduce((s, v) => s + v, 0) / captured.length);
    const focusedCount = captured.filter((s) => s >= 65).length;
    const passed = avg >= contractState.minAttentionThreshold;
    const salt = generateSalt(16);
    const nextIndex = epochs.length;

    void createEpochCommitment({
      studentWallet: walletAddress,
      lectureId: selectedLecture.id,
      epochIndex: nextIndex,
      focusScore: avg,
      passed,
      salt,
    }).then((commitmentHash) => {
      const epoch: AttentionEpoch = {
        index: nextIndex,
        startSec,
        endSec,
        focusScore: avg,
        samplesCount: captured.length,
        focusedSamples: focusedCount,
        passed,
        commitmentHash,
        localSalt: salt,
        timestampMs: Date.now(),
      };
      setEpochs((prev) => [...prev, epoch]);
    });
  }, [
    epochSamples,
    epochStartSec,
    epochs.length,
    walletAddress,
    selectedLecture.id,
    contractState.minAttentionThreshold,
  ]);

  const handleTogglePlay = () => {
    if (!isPlaying) {
      if (attention.shouldAutoPause) {
        if (!cameraEnabled && simulatedMode !== 'focused') {
          setSimulatedMode('focused');
        }
        setAttention((prev) => ({
          ...prev,
          shouldAutoPause: false,
          pauseReason: null,
          distractedTicks: 0,
          focusedTicks: 2,
          state: 'focused',
          smoothedScore: Math.max(prev.smoothedScore, 88),
        }));
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handleResetSession = () => {
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setEpochSamples([]);
    setEpochStartSec(0);
    setEpochs([]);
    setAttention(createInitialAttentionState());
    setSimulatedMode('focused');
    setLastProofFeedback(null);
  };

  const handleSelectLecture = (lec: Lecture) => {
    setSelectedLectureId(lec.id);
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setEpochSamples([]);
    setEpochStartSec(0);
    setEpochs([]);
    setLastProofFeedback(null);
  };

  const persistProofToFirestore = useCallback(
    async (proof: ProofSubmission) => {
      if (!authUser || isOffline) return;
      const docRef = doc(db, 'proofs', proof.id);
      try {
        await setDoc(docRef, {
          lectureId: proof.lectureId,
          lectureTitle: proof.lectureTitle,
          studentId: authUser.uid,
          studentName: proof.studentName.slice(0, VALIDATION_LIMITS.NAME_MAX),
          walletAddress: proof.walletAddress,
          merkleRoot: proof.merkleRoot,
          nullifierHash: proof.nullifierHash,
          epochCount: proof.epochCount,
          attentionRatio: proof.attentionRatio,
          tokensEarned: proof.tokensEarned,
          totalListeningSec: proof.totalListeningSec,
          proofSignature: proof.proofSignature,
          status: proof.status,
          txHash: proof.txHash || '',
          blockNumber: proof.blockNumber ?? 0,
          createdAtMs: proof.createdAtMs,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Proof saved locally; cloud sync deferred:', err);
      }
    },
    [authUser, isOffline],
  );

  const handleSubmitProof = async () => {
    if (epochs.length === 0) return;
    setSubmittingProof(true);
    setLastProofFeedback(null);

    try {
      const leafHashes = epochs.map((e) => e.commitmentHash);
      const merkleRoot = await computeMerkleRoot(leafHashes);
      const attentionRatio = Math.round(
        epochs.reduce((sum, e) => sum + e.focusScore, 0) / epochs.length,
      );
      const nullifierHash = await computeNullifier(
        walletAddress,
        selectedLecture.id,
        merkleRoot,
      );
      const proofSignature = await signProofPayload({
        studentWallet: walletAddress,
        lectureId: selectedLecture.id,
        merkleRoot,
        attentionRatio,
        epochCount: epochs.length,
      });

      const proofId = `proof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const studentName =
        authUser?.displayName || authUser?.email?.split('@')[0] || 'Ayesha Siddiqui';

      const submission: ProofSubmission = {
        id: proofId,
        lectureId: selectedLecture.id,
        lectureTitle: selectedLecture.title,
        studentId: authUser?.uid || 'local-student',
        studentName,
        walletAddress,
        merkleRoot,
        nullifierHash,
        epochCount: epochs.length,
        attentionRatio,
        tokensEarned: 0,
        totalListeningSec: epochs.length * VALIDATION_LIMITS.EPOCH_DURATION_SECONDS,
        proofSignature,
        createdAtMs: Date.now(),
        status: 'queued_offline',
      };

      if (isOffline) {
        setOfflineQueue((prev) => [...prev, submission]);
        setLastProofFeedback({
          kind: 'queued',
          message: `Saved offline (${epochs.length} epochs, ${attentionRatio}% focus). Sync whenever you reconnect.`,
        });
        setEpochs([]);
        setEpochSamples([]);
        setEpochStartSec(0);
        return;
      }

      const result = await verifyAndExecuteProofTx(contractState, submission);
      setContractState(result.nextState);

      const settled: ProofSubmission = {
        ...submission,
        status: result.verified ? 'verified_onchain' : 'rejected',
        tokensEarned: result.tx.tokensMinted,
        txHash: result.tx.txHash,
        blockNumber: result.block.blockNumber,
        rejectionReason: result.reason,
      };
      setSubmissions((prev) => [settled, ...prev]);
      await persistProofToFirestore(settled);

      if (result.verified) {
        setLastProofFeedback({
          kind: 'verified',
          message: `Block #${result.block.blockNumber} confirmed! Minted ${result.tx.tokensMinted} ATTN tokens.`,
        });
        setEpochs([]);
        setEpochSamples([]);
        setEpochStartSec(0);
      } else {
        setLastProofFeedback({
          kind: 'error',
          message: result.reason || 'Smart contract rejected this proof.',
        });
      }
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0 || isOffline) return;
    setSyncingQueue(true);
    try {
      let rollingState = contractState;
      const settledList: ProofSubmission[] = [];
      let totalMinted = 0;

      for (const queued of offlineQueue) {
        const res = await verifyAndExecuteProofTx(rollingState, queued);
        rollingState = res.nextState;
        totalMinted += res.tx.tokensMinted;
        const settled: ProofSubmission = {
          ...queued,
          status: res.verified ? 'verified_onchain' : 'rejected',
          tokensEarned: res.tx.tokensMinted,
          txHash: res.tx.txHash,
          blockNumber: res.block.blockNumber,
          rejectionReason: res.reason,
        };
        settledList.push(settled);
        await persistProofToFirestore(settled);
      }

      setContractState(rollingState);
      setSubmissions((prev) => [...settledList, ...prev]);
      setOfflineQueue([]);
      setLastProofFeedback({
        kind: 'verified',
        message: `Synced ${settledList.length} offline proof${settledList.length === 1 ? '' : 's'} on-chain (+${totalMinted} ATTN minted).`,
      });
    } finally {
      setSyncingQueue(false);
    }
  };

  const handlePublishLecture = (
    draft: Omit<Lecture, 'id' | 'createdBy' | 'merkleRootSeed' | 'thumbnailUrl'>,
  ) => {
    const newId = `lec-custom-${Date.now()}`;
    const thumb = FALLBACK_THUMBNAILS[customLectures.length % FALLBACK_THUMBNAILS.length];
    const newLecture: Lecture = {
      ...draft,
      id: newId,
      createdBy: authUser?.uid || 'faculty-demo',
      merkleRootSeed: `${draft.courseCode.toLowerCase()}-${newId}`,
      thumbnailUrl: thumb,
    };
    setCustomLectures((prev) => [...prev, newLecture]);
    setSelectedLectureId(newLecture.id);
  };

  const handleAuthClick = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authUser) {
        await signOutUser();
      } else {
        await signInWithGooglePopup();
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete sign-in right now.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  // Merge local verified proofs into Teacher Roster metrics live
  const liveRoster: StudentRosterRow[] = useMemo(() => {
    const rows = SEED_ROSTER.map((r) => ({ ...r }));
    const studentBalance = contractState.balances[walletAddress];
    if (studentBalance !== undefined) {
      const existing = rows.find((r) => r.walletAddress === walletAddress);
      if (existing) {
        existing.attnBalance = studentBalance;
        existing.lecturesCompleted = Math.max(
          existing.lecturesCompleted,
          submissions.filter((s) => s.walletAddress === walletAddress && s.status === 'verified_onchain').length + 2,
        );
      } else {
        rows.unshift({
          studentId: authUser?.uid || 'current-user',
          studentName: authUser?.displayName || 'Current Student',
          walletAddress,
          cohort: 'Section A',
          lecturesCompleted: submissions.filter(
            (s) => s.walletAddress === walletAddress && s.status === 'verified_onchain',
          ).length,
          avgAttention: 92,
          pauseAlerts: attention.totalPauseEvents,
          attnBalance: studentBalance,
          lastVerifiedAt: Date.now(),
          proofStatus: 'Verified',
        });
      }
    }
    return rows;
  }, [contractState.balances, walletAddress, submissions, authUser, attention.totalPauseEvents]);

  const currentBalance = contractState.balances[walletAddress] ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        userEmail={authUser?.email ?? null}
        onAuthClick={handleAuthClick}
        authBusy={authBusy}
      />

      {authError && (
        <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg px-4 py-2.5 flex items-center justify-between">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'lectures' && (
          <LecturePlayerView
            lectures={lectures}
            selectedLecture={selectedLecture}
            onSelectLecture={handleSelectLecture}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onResetSession={handleResetSession}
            currentTimeSec={currentTimeSec}
            onSeek={(sec) => setCurrentTimeSec(sec)}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            attentionMode={attention.state}
            smoothedScore={attention.smoothedScore}
            pauseReason={attention.pauseReason}
            totalPauseEvents={attention.totalPauseEvents}
            cameraEnabled={cameraEnabled}
            onToggleCamera={setCameraEnabled}
            onSensorSignal={handleSensorSignal}
            simulatedMode={simulatedMode}
            onSetSimulatedMode={setSimulatedMode}
            epochs={epochs}
            currentEpochProgressSec={epochSamples.length}
            onSubmitProof={handleSubmitProof}
            submittingProof={submittingProof}
            lastProofFeedback={lastProofFeedback}
            offlineQueue={offlineQueue}
            isOffline={isOffline}
            onToggleOfflineSimulation={() => setSimulateOffline((v) => !v)}
            onSyncOfflineQueue={handleSyncOfflineQueue}
            syncingQueue={syncingQueue}
            walletAddress={walletAddress}
            attnBalance={currentBalance}
            minAttentionThreshold={contractState.minAttentionThreshold}
          />
        )}

        {activeTab === 'teacher' && (
          <TeacherDashboard
            roster={liveRoster}
            contractState={contractState}
            lectures={lectures}
            onPublishLecture={handlePublishLecture}
            onUpdateThreshold={(next) =>
              setContractState((prev) => ({
                ...prev,
                minAttentionThreshold: next,
              }))
            }
            isTeacherVerified={Boolean(authUser?.emailVerified)}
          />
        )}

        {activeTab === 'ledger' && (
          <ChainLedgerView contractState={contractState} />
        )}

        {activeTab === 'contracts' && (
          <SmartContractsView contractState={contractState} />
        )}
      </main>

      <footer className="border-t border-[#E2E6EC] bg-white mt-auto">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>VeriListen · Privacy-protected Proof-of-Listening LMS</span>
          <span>All facial attention checks execute locally in browser memory · Zero raw biometric storage</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
