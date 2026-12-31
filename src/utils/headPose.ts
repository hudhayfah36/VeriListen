import { AttentionState } from '../types/lms';

export type SensitivityPreset = 'strict' | 'balanced' | 'relaxed';

export interface GazeThresholds {
  maxYawDeg: number;
  maxPitchDeg: number;
  maxEyeLookOffset: number; // blendshape score 0..1
  maxEyeBlink: number; // blendshape score 0..1
}

export const SENSITIVITY_PRESETS: Record<SensitivityPreset, GazeThresholds> = {
  strict: {
    maxYawDeg: 14,
    maxPitchDeg: 13,
    maxEyeLookOffset: 0.34,
    maxEyeBlink: 0.58,
  },
  balanced: {
    maxYawDeg: 19,
    maxPitchDeg: 17,
    maxEyeLookOffset: 0.42,
    maxEyeBlink: 0.65,
  },
  relaxed: {
    maxYawDeg: 25,
    maxPitchDeg: 22,
    maxEyeLookOffset: 0.52,
    maxEyeBlink: 0.72,
  },
};

export interface HeadPoseAngles {
  yawDeg: number; // + right, - left
  pitchDeg: number; // + up, - down
  rollDeg: number;
}

export interface EyeGazeMetrics {
  horizontalGaze: number; // 0 (center) .. 1 (hard left/right)
  verticalGaze: number; // 0 (center) .. 1 (hard up/down)
  eyeClosedScore: number; // 0 (open) .. 1 (closed)
  direction: 'center' | 'left' | 'right' | 'up' | 'down' | 'closed';
}

export interface FaceAttentionEvaluation {
  mode: AttentionState;
  confidence: number; // 0..100
  pose: HeadPoseAngles;
  gaze: EyeGazeMetrics;
  reason: string;
}

const RAD_TO_DEG = 180 / Math.PI;

/**
 * Extract Euler angles (yaw, pitch, roll in degrees) from a MediaPipe
 * column-major 4x4 facial transformation matrix.
 */
export function extractHeadPoseFromMatrix(matrix: ArrayLike<number>): HeadPoseAngles {
  // Column-major layout:
  // m[0] m[4] m[8]  m[12]
  // m[1] m[5] m[9]  m[13]
  // m[2] m[6] m[10] m[14]
  const r00 = matrix[0] ?? 1;
  const r10 = matrix[1] ?? 0;
  const r20 = matrix[2] ?? 0;
  const r21 = matrix[6] ?? 0;
  const r22 = matrix[10] ?? 1;

  const sy = Math.hypot(r00, r10);
  const singular = sy < 1e-6;

  let pitchRad: number;
  let yawRad: number;
  let rollRad: number;

  if (!singular) {
    pitchRad = Math.atan2(r21, r22);
    yawRad = Math.atan2(-r20, sy);
    rollRad = Math.atan2(r10, r00);
  } else {
    pitchRad = Math.atan2(-r20, sy);
    yawRad = 0;
    rollRad = 0;
  }

  return {
    yawDeg: Math.round(yawRad * RAD_TO_DEG),
    pitchDeg: Math.round(pitchRad * RAD_TO_DEG),
    rollDeg: Math.round(rollRad * RAD_TO_DEG),
  };
}

/**
 * Fallback 3D landmark head-pose estimator using nose tip (1), left cheek (234),
 * right cheek (454), forehead (10), and chin (152) when no matrix is provided.
 */
export function extractHeadPoseFromLandmarks(
  landmarks: ReadonlyArray<{ x: number; y: number; z?: number }>,
): HeadPoseAngles {
  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  const forehead = landmarks[10];
  const chin = landmarks[152];

  if (!nose || !leftCheek || !rightCheek || !forehead || !chin) {
    return { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  }

  const faceWidth = Math.max(0.01, Math.abs(rightCheek.x - leftCheek.x));
  const midX = (leftCheek.x + rightCheek.x) / 2;
  const yawNorm = (nose.x - midX) / (faceWidth * 0.5);

  const faceHeight = Math.max(0.01, Math.abs(chin.y - forehead.y));
  const midY = (forehead.y + chin.y) / 2;
  // Normal nose sits slightly below midpoint (~+0.08); looking down pushes nose lower
  const pitchNorm = (midY - nose.y) / (faceHeight * 0.5) + 0.08;

  const rollDeg = Math.round(
    Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * RAD_TO_DEG,
  );

  return {
    yawDeg: Math.max(-90, Math.min(90, Math.round(yawNorm * 65))),
    pitchDeg: Math.max(-90, Math.min(90, Math.round(pitchNorm * 70))),
    rollDeg,
  };
}

/**
 * Extract eye-gaze drift and eye-closed blendshape metrics from MediaPipe FaceLandmarker output.
 * Detects eye movement even when the user's face stays perfectly centered in frame.
 */
export function extractEyeGazeFromBlendshapes(
  categories: ReadonlyArray<{ categoryName: string; score: number }>,
): EyeGazeMetrics {
  const map: Record<string, number> = {};
  for (const c of categories) {
    map[c.categoryName] = c.score;
  }

  const lookLeft = Math.max(map.eyeLookOutLeft ?? 0, map.eyeLookInRight ?? 0);
  const lookRight = Math.max(map.eyeLookInLeft ?? 0, map.eyeLookOutRight ?? 0);
  const lookUp = Math.max(map.eyeLookUpLeft ?? 0, map.eyeLookUpRight ?? 0);
  const lookDown = Math.max(map.eyeLookDownLeft ?? 0, map.eyeLookDownRight ?? 0);

  const blinkLeft = map.eyeBlinkLeft ?? 0;
  const blinkRight = map.eyeBlinkRight ?? 0;
  const eyeClosedScore = Math.min(1, (blinkLeft + blinkRight) / 2);

  const horizontalGaze = Math.max(lookLeft, lookRight);
  const verticalGaze = Math.max(lookUp, lookDown);

  let direction: EyeGazeMetrics['direction'] = 'center';
  if (eyeClosedScore >= 0.65) {
    direction = 'closed';
  } else if (horizontalGaze >= verticalGaze && horizontalGaze >= 0.35) {
    direction = lookLeft >= lookRight ? 'left' : 'right';
  } else if (verticalGaze > horizontalGaze && verticalGaze >= 0.35) {
    direction = lookDown >= lookUp ? 'down' : 'up';
  }

  return {
    horizontalGaze: Number(horizontalGaze.toFixed(2)),
    verticalGaze: Number(verticalGaze.toFixed(2)),
    eyeClosedScore: Number(eyeClosedScore.toFixed(2)),
    direction,
  };
}

/**
 * Combine 3D head pose + iris/eye blendshapes into an accurate attention verdict.
 */
export function evaluateFaceAttention(
  pose: HeadPoseAngles,
  gaze: EyeGazeMetrics,
  preset: SensitivityPreset = 'balanced',
): FaceAttentionEvaluation {
  const t = SENSITIVITY_PRESETS[preset];
  const absYaw = Math.abs(pose.yawDeg);
  const absPitch = Math.abs(pose.pitchDeg);

  // 1. Sustained eyes closed check
  if (gaze.eyeClosedScore >= t.maxEyeBlink) {
    return {
      mode: 'looking_away',
      confidence: Math.max(10, Math.round(35 - (gaze.eyeClosedScore - t.maxEyeBlink) * 60)),
      pose,
      gaze,
      reason: 'Eyes appear closed — keeping lecture paused until you look back.',
    };
  }

  // 2. Head yaw (turned left/right)
  if (absYaw > t.maxYawDeg) {
    const side = pose.yawDeg > 0 ? 'right' : 'left';
    const penalty = (absYaw - t.maxYawDeg) * 1.8;
    return {
      mode: 'looking_away',
      confidence: Math.max(10, Math.round(52 - penalty)),
      pose,
      gaze,
      reason: `Head turned ${side} (${absYaw}°). Please face the screen to resume.`,
    };
  }

  // 3. Head pitch (looking down at phone / up at ceiling)
  if (absPitch > t.maxPitchDeg) {
    const vertical = pose.pitchDeg < 0 ? 'down' : 'up';
    const penalty = (absPitch - t.maxPitchDeg) * 1.7;
    return {
      mode: 'looking_away',
      confidence: Math.max(12, Math.round(54 - penalty)),
      pose,
      gaze,
      reason: `Looking ${vertical} (${absPitch}°). Keep attention on the lecture window.`,
    };
  }

  // 4. Eye gaze off-screen EVEN WHEN head stays centered!
  const maxEyeOffset = Math.max(gaze.horizontalGaze, gaze.verticalGaze);
  if (maxEyeOffset >= t.maxEyeLookOffset) {
    const dirLabel = gaze.direction === 'center' ? 'away' : gaze.direction;
    return {
      mode: 'looking_away',
      confidence: Math.max(18, Math.round(58 - (maxEyeOffset - t.maxEyeLookOffset) * 85)),
      pose,
      gaze,
      reason: `Eyes drifted ${dirLabel} from the screen even with head centered.`,
    };
  }

  // Attentive — compute nuanced confidence score reflecting pose & eye centering
  const yawPenalty = (absYaw / t.maxYawDeg) * 12;
  const pitchPenalty = (absPitch / t.maxPitchDeg) * 10;
  const eyePenalty = (maxEyeOffset / t.maxEyeLookOffset) * 10;
  const confidence = Math.max(66, Math.min(99, Math.round(98 - yawPenalty - pitchPenalty - eyePenalty)));

  return {
    mode: 'focused',
    confidence,
    pose,
    gaze,
    reason: 'Head pose and eye gaze centered on screen.',
  };
}
