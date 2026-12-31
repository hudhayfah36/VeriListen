import { AttentionState } from '../types/lms';

/**
 * Lightweight on-device attention state machine.
 * Smooths raw frame focus scores with an exponential moving average (EMA)
 * and enforces a short grace period before triggering auto-pause so natural blinks
 * never interrupt lectures.
 */

export interface AttentionTrackerState {
  smoothedScore: number; // 0-100
  distractedTicks: number;
  focusedTicks: number;
  state: AttentionState;
  shouldAutoPause: boolean;
  pauseReason: string | null;
  totalPauseEvents: number;
  totalFocusedSamples: number;
  totalSamples: number;
}

export const ATTENTION_CONFIG = {
  EMA_ALPHA: 0.45,
  FOCUS_THRESHOLD: 62,
  PAUSE_AFTER_TICKS: 2, // 2 ticks (~2 seconds) of away/absent triggers pause
  RESUME_AFTER_TICKS: 2,
} as const;

export function createInitialAttentionState(): AttentionTrackerState {
  return {
    smoothedScore: 94,
    distractedTicks: 0,
    focusedTicks: 0,
    state: 'focused',
    shouldAutoPause: false,
    pauseReason: null,
    totalPauseEvents: 0,
    totalFocusedSamples: 0,
    totalSamples: 0,
  };
}

export function stepAttentionState(
  prev: AttentionTrackerState,
  signal: {
    mode: AttentionState;
    rawConfidence: number; // 0-100
    isPlaying: boolean;
    reason?: string;
  },
): AttentionTrackerState {
  const clampedRaw = Math.max(0, Math.min(100, signal.rawConfidence));
  const smoothedScore = Math.round(
    prev.smoothedScore * (1 - ATTENTION_CONFIG.EMA_ALPHA) + clampedRaw * ATTENTION_CONFIG.EMA_ALPHA,
  );

  // Explicit tab hidden pauses immediately for anti-cheat integrity
  if (signal.mode === 'tab_hidden') {
    const newlyPaused = !prev.shouldAutoPause;
    return {
      ...prev,
      smoothedScore: Math.min(smoothedScore, 20),
      distractedTicks: prev.distractedTicks + 1,
      focusedTicks: 0,
      state: 'tab_hidden',
      shouldAutoPause: true,
      pauseReason: 'You switched away from this lecture tab. Audio paused to protect your proof.',
      totalPauseEvents: prev.totalPauseEvents + (newlyPaused && signal.isPlaying ? 1 : 0),
      totalSamples: prev.totalSamples + (signal.isPlaying ? 1 : 0),
    };
  }

  const isAttentive = signal.mode === 'focused' && smoothedScore >= ATTENTION_CONFIG.FOCUS_THRESHOLD;

  if (isAttentive) {
    const focusedTicks = prev.focusedTicks + 1;
    const canResume = focusedTicks >= ATTENTION_CONFIG.RESUME_AFTER_TICKS;
    return {
      ...prev,
      smoothedScore,
      focusedTicks,
      distractedTicks: 0,
      state: 'focused',
      shouldAutoPause: canResume ? false : prev.shouldAutoPause,
      pauseReason: canResume ? null : prev.pauseReason,
      totalFocusedSamples: prev.totalFocusedSamples + (signal.isPlaying ? 1 : 0),
      totalSamples: prev.totalSamples + (signal.isPlaying ? 1 : 0),
    };
  }

  const distractedTicks = prev.distractedTicks + 1;
  const triggerPause = distractedTicks >= ATTENTION_CONFIG.PAUSE_AFTER_TICKS;
  const newlyPaused = triggerPause && !prev.shouldAutoPause;
  const reason =
    signal.reason ||
    (signal.mode === 'absent'
      ? 'No face detected in frame. Audio paused automatically.'
      : 'Gaze drifted away from screen. Audio paused to maintain verified listening.');

  return {
    ...prev,
    smoothedScore,
    focusedTicks: 0,
    distractedTicks,
    state: signal.mode === 'absent' ? 'absent' : 'looking_away',
    shouldAutoPause: triggerPause ? true : prev.shouldAutoPause,
    pauseReason: triggerPause ? reason : prev.pauseReason,
    totalPauseEvents: prev.totalPauseEvents + (newlyPaused && signal.isPlaying ? 1 : 0),
    totalSamples: prev.totalSamples + (signal.isPlaying ? 1 : 0),
  };
}

/**
 * Lightweight pixel-level presence & centering heuristic executed on a tiny 64x48 canvas.
 * Runs in < 1.5ms on mobile browsers without loading heavy WASM neural networks.
 * Analyzes skin-tone luminance ratios & horizontal centroid balance to infer presence and gaze drift.
 */
export function analyzeLightweightFrame(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): { mode: AttentionState; confidence: number; centroidX: number } {
  let skinPixels = 0;
  let sumX = 0;
  let totalChecked = 0;

  // Stride by 2 pixels for ultra-fast mobile execution
  for (let y = Math.floor(height * 0.1); y < Math.floor(height * 0.9); y += 2) {
    for (let x = Math.floor(width * 0.08); x < Math.floor(width * 0.92); x += 2) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      totalChecked++;

      // Simple YCbCr skin-range approximation (lighting-tolerant, zero external model)
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma > 40 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) {
        skinPixels++;
        sumX += x / width;
      }
    }
  }

  if (totalChecked === 0) {
    return { mode: 'absent', confidence: 0, centroidX: 0.5 };
  }

  const coverage = skinPixels / totalChecked;
  if (coverage < 0.035) {
    return { mode: 'absent', confidence: Math.round(coverage * 600), centroidX: 0.5 };
  }

  const centroidX = sumX / skinPixels;
  const offsetFromCenter = Math.abs(centroidX - 0.5);
  if (offsetFromCenter > 0.24) {
    return {
      mode: 'looking_away',
      confidence: Math.max(15, Math.round(68 - offsetFromCenter * 150)),
      centroidX,
    };
  }

  const confidence = Math.min(98, Math.round(74 + (0.24 - offsetFromCenter) * 90 + Math.min(coverage, 0.25) * 40));
  return { mode: 'focused', confidence, centroidX };
}
