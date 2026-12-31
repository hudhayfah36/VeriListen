import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFaceAttention,
  extractEyeGazeFromBlendshapes,
  extractHeadPoseFromMatrix,
} from './headPose';

function makeYawMatrix(yawDeg: number): number[] {
  const r = (yawDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  // Column-major Y rotation
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

test('extractHeadPoseFromMatrix recovers yaw angles accurately', () => {
  const straight = extractHeadPoseFromMatrix(makeYawMatrix(0));
  assert.equal(straight.yawDeg, 0);

  const turnedRight = extractHeadPoseFromMatrix(makeYawMatrix(30));
  assert.ok(Math.abs(turnedRight.yawDeg - 30) <= 1);

  const turnedLeft = extractHeadPoseFromMatrix(makeYawMatrix(-28));
  assert.ok(Math.abs(turnedLeft.yawDeg - -28) <= 1);
});

test('centered face looking straight ahead is scored attentive', () => {
  const gaze = extractEyeGazeFromBlendshapes([
    { categoryName: 'eyeLookOutLeft', score: 0.05 },
    { categoryName: 'eyeLookInRight', score: 0.04 },
    { categoryName: 'eyeBlinkLeft', score: 0.08 },
    { categoryName: 'eyeBlinkRight', score: 0.09 },
  ]);
  const res = evaluateFaceAttention({ yawDeg: 4, pitchDeg: -3, rollDeg: 1 }, gaze, 'balanced');
  assert.equal(res.mode, 'focused');
  assert.ok(res.confidence >= 85);
});

test('face centered in frame BUT head turned sideways flags looking_away', () => {
  const gaze = extractEyeGazeFromBlendshapes([]);
  const res = evaluateFaceAttention({ yawDeg: 28, pitchDeg: 0, rollDeg: 0 }, gaze, 'balanced');
  assert.equal(res.mode, 'looking_away');
  assert.match(res.reason, /Head turned right/i);
});

test('face centered in frame BUT looking down at phone flags looking_away', () => {
  const gaze = extractEyeGazeFromBlendshapes([]);
  const res = evaluateFaceAttention({ yawDeg: 2, pitchDeg: -24, rollDeg: 0 }, gaze, 'balanced');
  assert.equal(res.mode, 'looking_away');
  assert.match(res.reason, /Looking down/i);
});

test('face straight AND centered BUT eyes glancing sideways flags looking_away', () => {
  const gaze = extractEyeGazeFromBlendshapes([
    { categoryName: 'eyeLookOutRight', score: 0.62 },
    { categoryName: 'eyeLookInLeft', score: 0.58 },
  ]);
  const res = evaluateFaceAttention({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 }, gaze, 'balanced');
  assert.equal(res.mode, 'looking_away');
  assert.match(res.reason, /Eyes drifted right/i);
});

test('sustained closed eyes flag looking_away', () => {
  const gaze = extractEyeGazeFromBlendshapes([
    { categoryName: 'eyeBlinkLeft', score: 0.85 },
    { categoryName: 'eyeBlinkRight', score: 0.82 },
  ]);
  const res = evaluateFaceAttention({ yawDeg: 0, pitchDeg: 0, rollDeg: 0 }, gaze, 'balanced');
  assert.equal(res.mode, 'looking_away');
  assert.match(res.reason, /Eyes appear closed/i);
});
