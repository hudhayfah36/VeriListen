import { useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { AttentionState } from '../types/lms';
import {
  evaluateFaceAttention,
  extractEyeGazeFromBlendshapes,
  extractHeadPoseFromLandmarks,
  extractHeadPoseFromMatrix,
  HeadPoseAngles,
  EyeGazeMetrics,
  SensitivityPreset,
} from '../utils/headPose';
import { Camera, CameraOff, Eye, EyeOff, ShieldCheck, UserX } from 'lucide-react';

interface AttentionCameraProps {
  mode: AttentionState;
  smoothedScore: number;
  isPlaying: boolean;
  cameraEnabled: boolean;
  onToggleCamera: (enabled: boolean) => void;
  onSensorSignal: (signal: {
    mode: AttentionState;
    rawConfidence: number;
    reason?: string;
  }) => void;
  simulatedMode: AttentionState;
  onSetSimulatedMode: (mode: AttentionState) => void;
}

/**
 * Privacy-preserving on-device attention verification powered by
 * MediaPipe FaceLandmarker (478 3D face landmarks + 4x4 head pose matrix + eye gaze blendshapes).
 * Runs 100% locally in WebAssembly from /mediapipe/ with zero network uploads.
 */
export function AttentionCamera({
  mode,
  smoothedScore,
  cameraEnabled,
  onToggleCamera,
  onSensorSignal,
  simulatedMode,
  onSetSimulatedMode,
}: AttentionCameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onSensorSignalRef = useRef(onSensorSignal);
  onSensorSignalRef.current = onSensorSignal;

  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [sensitivity, setSensitivity] = useState<SensitivityPreset>('balanced');
  const sensitivityRef = useRef<SensitivityPreset>(sensitivity);
  sensitivityRef.current = sensitivity;

  const [livePose, setLivePose] = useState<HeadPoseAngles>({
    yawDeg: 0,
    pitchDeg: 0,
    rollDeg: 0,
  });
  const [liveGaze, setLiveGaze] = useState<EyeGazeMetrics>({
    horizontalGaze: 0,
    verticalGaze: 0,
    eyeClosedScore: 0,
    direction: 'center',
  });
  const [liveVerdictText, setLiveVerdictText] = useState('Head pose and eye gaze centered.');

  // Initialize webcam + local MediaPipe FaceLandmarker
  useEffect(() => {
    if (!cameraEnabled) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraError(null);
      if (modelStatus === 'loading') setModelStatus('idle');
      return;
    }

    let cancelled = false;

    async function startCameraAndModel() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access is not supported in this browser.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraError(null);

        if (!landmarkerRef.current) {
          setModelStatus('loading');
          const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
          if (cancelled) return;

          try {
            landmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: '/mediapipe/face_landmarker.task',
                delegate: 'GPU',
              },
              runningMode: 'VIDEO',
              numFaces: 1,
              outputFaceBlendshapes: true,
              outputFacialTransformationMatrixes: true,
            });
          } catch {
            // CPU fallback if GPU WebGL delegate is unavailable on device
            landmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: '/mediapipe/face_landmarker.task',
                delegate: 'CPU',
              },
              runningMode: 'VIDEO',
              numFaces: 1,
              outputFaceBlendshapes: true,
              outputFacialTransformationMatrixes: true,
            });
          }
        }

        if (!cancelled) {
          setModelStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setModelStatus('error');
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Unable to initialize camera or FaceLandmarker model.',
          );
          onToggleCamera(false);
        }
      }
    }

    void startCameraAndModel();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraEnabled, onToggleCamera]);

  useEffect(() => {
    return () => {
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  // Run MediaPipe FaceLandmarker inference loop (~4 FPS — fast on mobile & instant detection)
  useEffect(() => {
    if (!cameraEnabled || modelStatus !== 'ready') return;

    let lastVideoTime = -1;
    let lastEmitMs = 0;
    let lastFrameTs = 0;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      const overlay = overlayCanvasRef.current;
      if (!video || !landmarker || video.readyState < 2 || video.videoWidth === 0) return;

      const rawNow = Math.floor(performance.now());
      const nowMs = Math.max(lastFrameTs + 1, rawNow);
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      lastFrameTs = nowMs;

      if (overlay && (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight)) {
        overlay.width = video.videoWidth;
        overlay.height = video.videoHeight;
      }

      let result;
      try {
        result = landmarker.detectForVideo(video, nowMs);
      } catch {
        return;
      }

      const w = overlay ? overlay.width : video.videoWidth;
      const h = overlay ? overlay.height : video.videoHeight;
      const ctx = overlay?.getContext('2d') ?? null;
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
      }

      if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
        setLiveVerdictText('No face detected in frame.');
        setLivePose({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 });
        if (nowMs - lastEmitMs >= 500) {
          lastEmitMs = nowMs;
          onSensorSignalRef.current({
            mode: 'absent',
            rawConfidence: 8,
            reason: 'No face detected in frame. Audio paused automatically.',
          });
        }
        return;
      }

      const landmarks = result.faceLandmarks[0];
      const rawMatrix = result.facialTransformationMatrixes?.[0]?.data;
      const pose = rawMatrix
        ? extractHeadPoseFromMatrix(rawMatrix)
        : extractHeadPoseFromLandmarks(landmarks);

      // Negate yaw for mirrored selfie preview so turning YOUR head left reads as left
      const adjustedPose: HeadPoseAngles = {
        yawDeg: -pose.yawDeg,
        pitchDeg: pose.pitchDeg,
        rollDeg: pose.rollDeg,
      };

      const categories = result.faceBlendshapes?.[0]?.categories ?? [];
      const gaze = extractEyeGazeFromBlendshapes(categories);
      const verdict = evaluateFaceAttention(adjustedPose, gaze, sensitivityRef.current);

      setLivePose(adjustedPose);
      setLiveGaze(gaze);
      setLiveVerdictText(verdict.reason);

      // Draw privacy-safe geometric landmark contour & head-direction vector (no raw identity data leaves RAM)
      if (ctx) {
        const strokeColor =
          verdict.mode === 'focused' ? '#34D399' : '#FBBF24';

        // Key contour points (oval + eyes + nose bridge) mirrored horizontally
        const drawPts = (indices: number[], close = false) => {
          ctx.beginPath();
          indices.forEach((idx, i) => {
            const p = landmarks[idx];
            if (!p) return;
            const x = (1 - p.x) * w;
            const y = p.y * h;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          if (close) ctx.closePath();
          ctx.stroke();
        };

        ctx.lineWidth = 1.4;
        ctx.strokeStyle = strokeColor;
        ctx.globalAlpha = 0.8;
        drawPts([10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], true);
        drawPts([33, 160, 158, 133, 153, 144], true);
        drawPts([362, 385, 387, 263, 373, 380], true);

        // Head-pose direction vector arrow from nose tip
        const nose = landmarks[1];
        if (nose) {
          const nx = (1 - nose.x) * w;
          const ny = nose.y * h;
          const vx = Math.sin((adjustedPose.yawDeg * Math.PI) / 180) * 56;
          const vy = -Math.sin((adjustedPose.pitchDeg * Math.PI) / 180) * 56;
          ctx.globalAlpha = 1;
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = verdict.mode === 'focused' ? '#34D399' : '#F87171';
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(nx + vx, ny + vy);
          ctx.stroke();

          ctx.fillStyle = verdict.mode === 'focused' ? '#34D399' : '#F87171';
          ctx.beginPath();
          ctx.arc(nx + vx, ny + vy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (nowMs - lastEmitMs >= 650) {
        lastEmitMs = nowMs;
        onSensorSignalRef.current({
          mode: verdict.mode,
          rawConfidence: verdict.confidence,
          reason: verdict.mode === 'focused' ? undefined : verdict.reason,
        });
      }
    }, 240);

    return () => window.clearInterval(timer);
  }, [cameraEnabled, modelStatus]);

  const statusMeta =
    mode === 'focused'
      ? { label: 'Attentive', color: 'text-[#047857]' }
      : mode === 'looking_away'
        ? { label: 'Looking away', color: 'text-[#B45309]' }
        : mode === 'absent'
          ? { label: 'No face detected', color: 'text-[#B91C1C]' }
          : mode === 'tab_hidden'
            ? { label: 'Tab hidden', color: 'text-[#B91C1C]' }
            : { label: 'Paused', color: 'text-[#475569]' };

  const modelLabel =
    cameraEnabled && modelStatus === 'ready'
      ? 'MediaPipe FaceLandmarker · 478 pts'
      : cameraEnabled && modelStatus === 'loading'
        ? 'Loading FaceLandmarker WASM...'
        : 'Simulated gaze · Local RAM';

  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#0F172A]">On-Device Attention Monitor</h3>
          <p className="mt-0.5 text-xs text-[#64748B] truncate">{modelLabel}</p>
        </div>
        <button
          type="button"
          onClick={() => onToggleCamera(!cameraEnabled)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            cameraEnabled
              ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]'
              : 'bg-white text-[#334155] border-[#E2E6EC] hover:bg-[#F8FAFC]'
          }`}
        >
          {cameraEnabled ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
          {cameraEnabled ? 'Stop Camera' : 'Use Webcam'}
        </button>
      </div>

      {/* Privacy-shielded viewport */}
      <div className="relative aspect-[16/10] w-full rounded-lg overflow-hidden bg-[#0F172A] border border-[#E2E6EC]">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`w-full h-full object-cover scale-x-[-1] blur-[6px] opacity-60 transition-opacity ${
            cameraEnabled ? 'block' : 'hidden'
          }`}
        />
        <canvas
          ref={overlayCanvasRef}
          width={480}
          height={360}
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
            cameraEnabled && modelStatus === 'ready' ? 'block' : 'hidden'
          }`}
        />

        {cameraEnabled && modelStatus === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F172A]/80 text-white px-4 text-center">
            <p className="text-xs font-medium">Initializing local FaceLandmarker model...</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Runs 100% in browser WebAssembly · 3.6 MB cached offline
            </p>
          </div>
        )}

        {!cameraEnabled && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#0F172A] to-[#1E293B]">
            <div className="relative w-28 h-20 flex items-center justify-center mb-3">
              <div
                className={`absolute w-14 h-16 rounded-[45%] border-2 transition-transform duration-300 ${
                  simulatedMode === 'focused'
                    ? 'border-[#34D399] translate-x-0'
                    : simulatedMode === 'looking_away'
                      ? 'border-[#FBBF24] translate-x-8 rotate-12 opacity-90'
                      : 'border-[#F87171] opacity-25 scale-90'
                }`}
              />
              <div className="w-full h-full border border-white/15 rounded-lg" />
            </div>
            <p className="text-xs font-medium text-white">
              {simulatedMode === 'focused'
                ? 'Centered gaze verified on-device'
                : simulatedMode === 'looking_away'
                  ? 'Off-axis gaze detected — auto-pause armed'
                  : 'Viewer absent from frame — lecture paused'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Enable webcam to run 3D head-pose & eye-gaze tracking
            </p>
          </div>
        )}

        {/* Measured bottom scrim with live local score */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3.5 py-2.5 flex items-center justify-between text-xs text-white">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
            <span>{statusMeta.label}</span>
          </span>
          <span className="font-mono tabular-nums text-white/95">
            {smoothedScore}% focus
          </span>
        </div>
      </div>

      {cameraError && (
        <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2">
          {cameraError}
        </p>
      )}

      {/* Live 3D head-pose & eye-gaze telemetry when webcam is running */}
      {cameraEnabled && modelStatus === 'ready' && (
        <div className="space-y-2.5 border-t border-[#F1F5F9] pt-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#F8FAFC] border border-[#E2E6EC] rounded-lg py-1.5 px-2">
              <div className="text-[10px] text-[#64748B]">Yaw</div>
              <div className="text-xs font-mono font-semibold tabular-nums text-[#0F172A]">
                {livePose.yawDeg}°
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E6EC] rounded-lg py-1.5 px-2">
              <div className="text-[10px] text-[#64748B]">Pitch</div>
              <div className="text-xs font-mono font-semibold tabular-nums text-[#0F172A]">
                {livePose.pitchDeg}°
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E6EC] rounded-lg py-1.5 px-2">
              <div className="text-[10px] text-[#64748B]">Eye Gaze</div>
              <div className="text-xs font-mono font-semibold text-[#0F172A] capitalize">
                {liveGaze.direction}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#475569] leading-snug">{liveVerdictText}</p>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-[#64748B]">Sensitivity</span>
            <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
              {(['strict', 'balanced', 'relaxed'] as SensitivityPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSensitivity(p)}
                  className={`px-2 py-1 text-[11px] font-medium rounded capitalize cursor-pointer ${
                    sensitivity === p
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Explicit focus state */}
      <div className="flex items-center justify-between text-xs text-[#475569] border-t border-[#F1F5F9] pt-3">
        <span>
          Status: <strong className={statusMeta.color}>{statusMeta.label}</strong>
        </span>
        <span className="font-mono tabular-nums">Score {smoothedScore}/100</span>
      </div>

      {!cameraEnabled && (
        <div>
          <p className="text-[11px] font-medium text-[#64748B] mb-2">
            Simulate attention signal
          </p>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F5F9] rounded-lg">
            <button
              type="button"
              onClick={() => onSetSimulatedMode('focused')}
              className={`inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                simulatedMode === 'focused'
                  ? 'bg-white text-[#047857] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Focused
            </button>
            <button
              type="button"
              onClick={() => onSetSimulatedMode('looking_away')}
              className={`inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                simulatedMode === 'looking_away'
                  ? 'bg-white text-[#B45309] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              Look Away
            </button>
            <button
              type="button"
              onClick={() => onSetSimulatedMode('absent')}
              className={`inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                simulatedMode === 'absent'
                  ? 'bg-white text-[#B91C1C] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UserX className="w-3.5 h-3.5" />
              Absent
            </button>
          </div>
        </div>
      )}

      <p className="text-xs text-[#64748B] leading-relaxed">
        Uses local <span className="font-medium text-[#334155]">MediaPipe FaceLandmarker</span> (478 3D landmarks, head-pose matrix, and eye-gaze blendshapes) in browser memory. Zero frames leave your device.
      </p>
    </div>
  );
}
