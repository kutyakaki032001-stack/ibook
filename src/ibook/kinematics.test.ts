import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IBOOK_DIMS,
  clampLidAngle,
  lidAngleDegToRotationX,
  computeLatchState,
  computeHandleState,
  computeTrayState,
  evaluateClamshellOutline,
  findOutlinePointAtZ,
  getClamshellPerimeterPoints,
  evaluateLidTwoToneBoundaryV,
  lidTwoToneSeamZ,
  baseSidePartingY,
  dampValue,
} from './kinematics';

test('IBOOK_DIMS matches real 34 x 29 x 4.6 cm scale (3.0 cm base + 1.6 cm lid) and 4:3 screen', () => {
  assert.equal(IBOOK_DIMS.width, 34.0);
  assert.equal(IBOOK_DIMS.depth, 29.0);
  assert.equal(IBOOK_DIMS.closedHeight, 4.6);
  assert.ok(Math.abs(IBOOK_DIMS.baseDeckPeakY + IBOOK_DIMS.lidThickness - 4.58) < 0.05);
  const aspect = IBOOK_DIMS.screenWidth / IBOOK_DIMS.screenHeight;
  assert.ok(Math.abs(aspect - 4 / 3) < 0.005, `Expected 4:3 aspect, got ${aspect}`);
});

test('clampLidAngle clamps within [0, 125] degrees and handles NaN', () => {
  assert.equal(clampLidAngle(-15), 0);
  assert.equal(clampLidAngle(0), 0);
  assert.equal(clampLidAngle(95), 95);
  assert.equal(clampLidAngle(150), 125);
  assert.equal(clampLidAngle(Number.NaN), 0);
});

test('lidAngleDegToRotationX converts 0 deg -> 0 rad and 90 deg -> -PI/2 rad', () => {
  assert.equal(lidAngleDegToRotationX(0), 0);
  assert.ok(Math.abs(lidAngleDegToRotationX(90) + Math.PI / 2) < 1e-6);
});

test('computeLatchState latches when closed, peaks release during initial opening, and stays unlatched', () => {
  const closed = computeLatchState(0);
  assert.equal(closed.isLatched, true);
  assert.equal(closed.releaseFactor, 0);
  assert.equal(closed.hookRotationX, 0);

  const opening = computeLatchState(6);
  assert.equal(opening.isLatched, false);
  assert.ok(opening.releaseFactor > 0.9, 'Latch should be strongly retracted at 6 deg');
  assert.ok(opening.hookRotationX > 0.4);
  assert.ok(opening.buttonDepressZ > 0);

  const open = computeLatchState(105);
  assert.equal(open.isLatched, false);
  assert.equal(open.buttonDepressZ, 0);
});

test('computeHandleState and computeTrayState map [0, 1] smoothly', () => {
  const stowed = computeHandleState(0);
  assert.equal(stowed.rotationX, 0);
  const lifted = computeHandleState(1);
  assert.ok(Math.abs(lifted.rotationX + (82 * Math.PI) / 180) < 1e-5);

  const trayClosed = computeTrayState(0);
  assert.equal(trayClosed.slideOutCm, 0);
  const trayEjected = computeTrayState(1);
  assert.ok(trayEjected.slideOutCm > 7.5);
});

test('rounded-trapezoid outline matches control points: flat back, wide front-shoulder (34cm), curved front', () => {
  const pts = getClamshellPerimeterPoints();
  const maxWidthX = Math.max(...pts.map((p) => p.x));
  const minZ = Math.min(...pts.map((p) => p.z));
  const maxZ = Math.max(...pts.map((p) => p.z));

  assert.ok(Math.abs(maxWidthX - 17.0) < 0.05, `Expected max X=17.0, got ${maxWidthX}`);
  assert.ok(Math.abs(minZ + 14.5) < 0.02, `Expected rear z=-14.5, got ${minZ}`);
  assert.ok(Math.abs(maxZ - 14.5) < 0.02, `Expected front z=+14.5, got ${maxZ}`);

  // Widest point occurs forward of center (around d=21 -> z=+6.5)
  const backRearWidth = findOutlinePointAtZ('right', -14.5).x;
  const frontShoulderWidth = findOutlinePointAtZ('right', 21.0 - 14.5).x;
  assert.ok(Math.abs(backRearWidth - 11.0) < 0.15, `Expected rear half-width ~11, got ${backRearWidth}`);
  assert.ok(Math.abs(frontShoulderWidth - 17.0) < 0.15, `Expected d=21 half-width ~17, got ${frontShoulderWidth}`);
  assert.ok(frontShoulderWidth > backRearWidth + 5);

  // Flat back edge check between x=-10 and +10
  const backPts = pts.filter((p) => p.z < -14.48);
  assert.ok(backPts.length >= 10, 'Back edge should have flat collinear samples');

  // Symmetry check on evaluateClamshellOutline
  const r = evaluateClamshellOutline(0.4);
  const l = evaluateClamshellOutline(Math.PI - 0.4);
  assert.ok(Math.abs(r.x + l.x) < 0.35);
});

test('two-tone U-boundary spline matches control points and base parting curve sweeps toward rear', () => {
  const expected: Array<[number, number]> = [
    [0.0, 0.87],
    [0.2, 0.85],
    [0.4, 0.80],
    [0.65, 0.70],
    [0.85, 0.58],
    [1.0, 0.52],
  ];
  for (const [u, v] of expected) {
    assert.ok(Math.abs(evaluateLidTwoToneBoundaryV(u) - v) < 0.008, `u=${u}`);
    assert.ok(Math.abs(evaluateLidTwoToneBoundaryV(-u) - v) < 0.008, `u=-${u}`);
  }
  assert.ok(lidTwoToneSeamZ(0) > 10.5);
  assert.ok(Math.abs(lidTwoToneSeamZ(16.61) - 0.58) < 0.25);
  assert.ok(lidTwoToneSeamZ(0) > lidTwoToneSeamZ(12));
  assert.ok(baseSidePartingY(16, 8) > baseSidePartingY(16, -12));
});

test('dampValue approaches target monotonically', () => {
  const next = dampValue(0, 100, 10, 0.016);
  assert.ok(next > 0 && next < 100);
});
