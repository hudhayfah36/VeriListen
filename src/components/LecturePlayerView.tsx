import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  AttentionEpoch,
  AttentionState,
  Lecture,
  ProofSubmission,
  VALIDATION_LIMITS,
} from '../types/lms';
import { shortenHash } from '../utils/proofCrypto';
import { AttentionCamera } from './AttentionCamera';
import { PWAInstallButton } from './PWAInstallButton';

interface LecturePlayerViewProps {
  lectures: Lecture[];
  selectedLecture: Lecture;
  onSelectLecture: (lecture: Lecture) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onResetSession: () => void;
  currentTimeSec: number;
  onSeek: (sec: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  attentionMode: AttentionState;
  smoothedScore: number;
  pauseReason: string | null;
  totalPauseEvents: number;
  cameraEnabled: boolean;
  onToggleCamera: (enabled: boolean) => void;
  onSensorSignal: (signal: {
    mode: AttentionState;
    rawConfidence: number;
    reason?: string;
  }) => void;
  simulatedMode: AttentionState;
  onSetSimulatedMode: (mode: AttentionState) => void;
  epochs: AttentionEpoch[];
  currentEpochProgressSec: number;
  onSubmitProof: () => Promise<void>;
  submittingProof: boolean;
  lastProofFeedback: { kind: 'verified' | 'queued' | 'error'; message: string } | null;
  offlineQueue: ProofSubmission[];
  isOffline: boolean;
  onToggleOfflineSimulation: () => void;
  onSyncOfflineQueue: () => Promise<void>;
  syncingQueue: boolean;
  walletAddress: string;
  attnBalance: number;
  minAttentionThreshold: number;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function LecturePlayerView({
  lectures,
  selectedLecture,
  onSelectLecture,
  isPlaying,
  onTogglePlay,
  onResetSession,
  currentTimeSec,
  onSeek,
  muted,
  onToggleMute,
  attentionMode,
  smoothedScore,
  pauseReason,
  totalPauseEvents,
  cameraEnabled,
  onToggleCamera,
  onSensorSignal,
  simulatedMode,
  onSetSimulatedMode,
  epochs,
  currentEpochProgressSec,
  onSubmitProof,
  submittingProof,
  lastProofFeedback,
  offlineQueue,
  isOffline,
  onToggleOfflineSimulation,
  onSyncOfflineQueue,
  syncingQueue,
  walletAddress,
  attnBalance,
  minAttentionThreshold,
}: LecturePlayerViewProps) {
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const progressPct = Math.min(100, (currentTimeSec / Math.max(1, selectedLecture.durationSec)) * 100);
  const avgFocus =
    epochs.length > 0
      ? Math.round(epochs.reduce((sum, e) => sum + e.focusScore, 0) / epochs.length)
      : smoothedScore;

  const activeCueIndex = Math.min(
    selectedLecture.transcriptCue.length - 1,
    Math.floor((currentTimeSec / Math.max(1, selectedLecture.durationSec)) * selectedLecture.transcriptCue.length),
  );

  const canSubmit = epochs.length >= 1;

  return (
    <div className="space-y-6">
      {/* Compact Workspace Summary Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E6EC] pb-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#64748B]">
            CS-412 Blockchain Systems · Spring Semester · Student Workspace
          </p>
          <h1 className="mt-1 text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold tracking-tight text-[#0F172A] leading-tight text-balance">
            Privacy-protected Proof of Listening
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
            Verify active lecture engagement entirely on-device. Audio pauses automatically if focus drifts, and completed epochs mint ATTN tokens through a smart contract.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleOfflineSimulation}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOffline
                ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                : 'bg-white text-[#334155] border-[#E2E6EC] hover:bg-[#F8FAFC]'
            }`}
          >
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            {isOffline ? 'Offline Queue Active' : 'Simulate Offline'}
          </button>
          <div className="text-right pl-2 border-l border-[#E2E6EC]">
            <div className="text-[11px] text-[#64748B] font-mono">
              {shortenHash(walletAddress, 6, 4)}
            </div>
            <div className="text-sm font-semibold text-[#0F172A] font-mono tabular-nums">
              {attnBalance} ATTN
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Focus Loss Auto-Pause Alert */}
      {pauseReason && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#991B1B]">Focus lost — audio paused</p>
              <p className="text-xs text-[#7F1D1D] mt-0.5">{pauseReason}</p>
            </div>
          </div>
          {!cameraEnabled && (
            <button
              type="button"
              onClick={() => onSetSimulatedMode('focused')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Restore Focus
            </button>
          )}
        </div>
      )}

      {/* Main Two-Zone Active Stage (65% Player / 35% On-Device Monitor) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Active Lecture Player Card */}
          <section className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
            <div className="relative aspect-[16/10] sm:aspect-[21/8] w-full bg-[#E2E8F0] overflow-hidden">
              {!imgErrors[selectedLecture.id] ? (
                <img
                  src={selectedLecture.thumbnailUrl}
                  alt={selectedLecture.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgErrors((prev) => ({ ...prev, [selectedLecture.id]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1D4ED8] flex items-center justify-center p-6">
                  <span className="text-white font-semibold text-center">{selectedLecture.title}</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10" />
              <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 text-white">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/85">
                  <span>{selectedLecture.courseCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>Module {selectedLecture.moduleNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedLecture.format}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedLecture.speaker}</span>
                </div>
                <h2 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight leading-snug text-balance">
                  {selectedLecture.title}
                </h2>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Live Transcript Cue */}
              <div className="bg-[#F8FAFC] border border-[#E2E6EC] rounded-lg px-4 py-3">
                <p className="text-[11px] font-medium text-[#64748B] mb-1">
                  Current transcript segment
                </p>
                <p className="text-sm text-[#1E293B] leading-relaxed">
                  “{selectedLecture.transcriptCue[activeCueIndex]}”
                </p>
              </div>

              {/* Scrubber & Controls */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#475569]">
                  <span>{formatTime(currentTimeSec)}</span>
                  <span>
                    Epoch progress: {currentEpochProgressSec}s / {VALIDATION_LIMITS.EPOCH_DURATION_SECONDS}s
                  </span>
                  <span>{formatTime(selectedLecture.durationSec)}</span>
                </div>
                <input
                  type="range"
                  aria-label="Lecture playback timeline"
                  min={0}
                  max={selectedLecture.durationSec}
                  value={Math.floor(currentTimeSec)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  className="w-full h-2 accent-[#1D4ED8] bg-[#E2E8F0] rounded-lg cursor-pointer"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {isPlaying ? 'Pause Lecture' : 'Play Lecture'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-label={muted ? 'Unmute lecture audio' : 'Mute lecture audio'}
                      className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E6EC] text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={onResetSession}
                      aria-label="Reset current listening session"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] border border-[#E2E6EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#475569] tabular-nums">
                    <span>Avg focus: <strong className="text-[#0F172A]">{avgFocus}%</strong></span>
                    <span>Pauses: <strong className="text-[#0F172A]">{totalPauseEvents}</strong></span>
                    <span>Threshold: <strong className="text-[#0F172A]">{minAttentionThreshold}%</strong></span>
                  </div>
                </div>
              </div>

              {/* Chapter Markers */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#F1F5F9]">
                {selectedLecture.chapters.map((ch) => (
                  <button
                    key={ch.timeSec}
                    type="button"
                    onClick={() => onSeek(ch.timeSec)}
                    className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                      currentTimeSec >= ch.timeSec && currentTimeSec < ch.timeSec + 45
                        ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                        : 'bg-white border-[#E2E6EC] text-[#475569] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-mono tabular-nums text-[11px] opacity-75">
                      {formatTime(ch.timeSec)}
                    </div>
                    <div className="font-medium truncate mt-0.5">{ch.title}</div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Blinded Cryptographic Epochs & Proof Submission */}
          <section className="bg-white border border-[#E2E6EC] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Verified Attention Epochs
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Each 15s listening block produces a blinded SHA-256 leaf commitment ({epochs.length} captured)
                </p>
              </div>
              <button
                type="button"
                disabled={!canSubmit || submittingProof}
                onClick={onSubmitProof}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {submittingProof
                  ? 'Signing Proof...'
                  : isOffline
                    ? 'Queue Proof Offline'
                    : 'Submit Proof On-Chain'}
              </button>
            </div>

            {lastProofFeedback && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                  lastProofFeedback.kind === 'verified'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : lastProofFeedback.kind === 'queued'
                      ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {lastProofFeedback.kind === 'verified' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0" />
                )}
                <span>{lastProofFeedback.message}</span>
              </div>
            )}

            {epochs.length === 0 ? (
              <div className="py-6 text-center border border-dashed border-[#CBD5E1] rounded-lg bg-[#F8FAFC]">
                <p className="text-sm font-medium text-[#334155]">No listening epochs sealed yet</p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Press Play and stay focused for 15 seconds to generate your first blinded SHA-256 commitment.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E6EC] text-[11px] font-medium text-[#64748B]">
                      <th className="py-2 pr-4">Epoch</th>
                      <th className="py-2 pr-4">Window</th>
                      <th className="py-2 pr-4">Commitment Hash</th>
                      <th className="py-2 pr-4 text-right">Focus</th>
                      <th className="py-2 text-right">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-xs">
                    {epochs.map((ep) => (
                      <tr key={ep.index} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#0F172A]">
                          #{ep.index + 1}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#475569]">
                          {formatTime(ep.startSec)}–{formatTime(ep.endSec)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[#334155]">
                          {shortenHash(ep.commitmentHash, 10, 8)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#0F172A]">
                          {ep.focusScore}%
                        </td>
                        <td
                          className={`py-2.5 text-right font-medium ${
                            ep.passed ? 'text-[#047857]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {ep.passed ? 'Passed' : 'Below Threshold'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right Zone: Lightweight Biometric Attention Monitor & Offline Queue */}
        <div className="lg:col-span-4 space-y-5">
          <AttentionCamera
            mode={attentionMode}
            smoothedScore={smoothedScore}
            isPlaying={isPlaying}
            cameraEnabled={cameraEnabled}
            onToggleCamera={onToggleCamera}
            onSensorSignal={onSensorSignal}
            simulatedMode={simulatedMode}
            onSetSimulatedMode={onSetSimulatedMode}
          />

          {/* Offline Proof Queue */}
          <div className="bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">Offline Proof Queue</h3>
                <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                  {offlineQueue.length} pending local bundle{offlineQueue.length === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                disabled={offlineQueue.length === 0 || isOffline || syncingQueue}
                onClick={onSyncOfflineQueue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>

            {offlineQueue.length === 0 ? (
              <p className="text-xs text-[#64748B] leading-relaxed">
                When offline on campus transit, signed Merkle proofs persist safely in local storage and sync on-chain with one click.
              </p>
            ) : (
              <ul className="divide-y divide-[#F1F5F9]">
                {offlineQueue.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{item.lectureTitle}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {shortenHash(item.merkleRoot, 8, 6)} · {item.attentionRatio}%
                      </p>
                    </div>
                    <span className="text-[#B45309] font-medium whitespace-nowrap shrink-0">
                      Queued
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Course Lecture & Podcast Library */}
      <section className="space-y-4 pt-2">
        <div className="flex items-end justify-between gap-4 border-b border-[#E2E6EC] pb-3">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Course Modules</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Select a recorded lecture or podcast episode to begin verified listening
            </p>
          </div>
          <span className="text-xs text-[#64748B] tabular-nums">
            {lectures.length} sessions available
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {lectures.map((lec) => {
            const active = lec.id === selectedLecture.id;
            return (
              <article
                key={lec.id}
                className={`flex flex-col bg-white border rounded-xl overflow-hidden transition-colors ${
                  active ? 'border-[#1D4ED8]' : 'border-[#E2E6EC] hover:border-[#CBD5E1]'
                }`}
              >
                <div className="aspect-[16/9] w-full bg-[#E2E8F0] overflow-hidden">
                  {!imgErrors[lec.id] ? (
                    <img
                      src={lec.thumbnailUrl}
                      alt={lec.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgErrors((prev) => ({ ...prev, [lec.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] flex items-center justify-center p-4 text-xs font-medium text-[#334155] text-center">
                      Module {lec.moduleNumber}
                    </div>
                  )}
                </div>
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                    <span>Module {lec.moduleNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lec.format}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTime(lec.durationSec)}</span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-[#0F172A] leading-snug line-clamp-2">
                    {lec.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B] truncate">{lec.speaker}</p>
                  <div className="mt-auto pt-4 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-[#047857] font-medium">
                      Up to {lec.rewardPoolAttn} ATTN
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectLecture(lec)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {active ? 'Active' : 'Open'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Progress strip for quick glance */}
      <div className="hidden" data-testid="player-progress-pct">
        {Math.round(progressPct)}
      </div>
    </div>
  );
}
