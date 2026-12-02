import * as THREE from 'three';

/**
 * Pure dimensional constants, rounded-trapezoid spline outline math,
 * two-tone shell boundary math, and hinge / latch / carrying-handle / tray kinematics
 * for the 1999 Apple iBook G3 Clamshell.
 *
 * Scale: 1 Three.js unit = 1 cm.
 * Real-world closed dimensions: 34.0 cm (W) x 29.0 cm (D) x 4.6 cm (H).
 * Base height: ~3.0 cm, Lid height: ~1.6 cm.
 */

export const IBOOK_DIMS = {
  width: 34.0,
  depth: 29.0,
  closedHeight: 4.6,
  halfW: 17.0,
  halfD: 14.5,
  // Base deck & lower tub heights (rubber feet rest at y = 0)
  footHeight: 0.16,
  baseBottomY: 0.16,
  baseSeamY: 2.25,
  baseDeckPeakY: 2.98,
  // Continuous rear hinge cylinder axis (cradled at rear cove; flat rear edge at d=0 -> z=-14.5)
  hingePivotY: 1.50,
  hingePivotZ: -13.90,
  hingeRadius: 0.62,
  hingeHalfSpanX: 10.8,
  handleStowTiltDeg: 68,
  // Lid dome thickness (3.0 cm base + 1.6 cm lid = 4.6 cm closed)
  lidThickness: 1.60,
  // 12.1" 4:3 display (800x600 native)
  screenWidth: 24.58,
  screenHeight: 18.44,
  screenCenterYOffset: 14.0, // distance from hinge pivot along open lid plane
  // Lid angle limits (degrees)
  minLidAngleDeg: 0,
  maxLidAngleDeg: 125,
  // Optical tray slide travel (cm)
  trayMaxSlideCm: 8.6,
} as const;

export type CameraPresetId =
  | 'hero'
  | 'front'
  | 'ports'
  | 'rear'
  | 'underside'
  | 'lid'
  | 'orthoTop'
  | 'orthoFront'
  | 'orthoSide';

export interface LatchKinematics {
  /** 0 = fully engaged/closed, 1 = fully released/retracted */
  releaseFactor: number;
  /** Rotation of top lid latch hook in radians */
  hookRotationX: number;
  /** Vertical retraction of hook in cm */
  hookRetractY: number;
  /** Subtle depression of front click bar latch button in cm */
  buttonDepressZ: number;
  /** True when lid is effectively latched shut (< 1.5 deg) */
  isLatched: boolean;
}

export interface HandleKinematics {
  /** Progress 0 (stowed flat along rear hinge line) -> 1 (lifted up and forward) */
  progress: number;
  /** Rotation around hinge/rear axis in radians */
  rotationX: number;
}

export interface TrayKinematics {
  /** Progress 0 (closed flush) -> 1 (ejected out right flank) */
  progress: number;
  /** Slide distance along outward normal in cm */
  slideOutCm: number;
}

export function clampLidAngle(angleDeg: number): number {
  if (!Number.isFinite(angleDeg)) return 0;
  return Math.max(
    IBOOK_DIMS.minLidAngleDeg,
    Math.min(IBOOK_DIMS.maxLidAngleDeg, angleDeg),
  );
}

/**
 * Converts user-facing lid angle (0° closed, 125° wide open) to Three.js
 * X-axis rotation around the rear hinge (0 rad = closed flat facing -Y).
 */
export function lidAngleDegToRotationX(angleDeg: number): number {
  const clamped = clampLidAngle(angleDeg);
  return clamped === 0 ? 0 : -(clamped * Math.PI) / 180;
}

/**
 * Computes front clamshell latch release & click-back motion as lid opens/closes.
 */
export function computeLatchState(lidAngleDeg: number): LatchKinematics {
  const angle = clampLidAngle(lidAngleDeg);
  const isLatched = angle < 1.5;

  let releaseFactor = 0;
  if (angle <= 0.2) {
    releaseFactor = 0;
  } else if (angle < 6) {
    const t = (angle - 0.2) / 5.8;
    releaseFactor = t * t * (3 - 2 * t);
  } else if (angle < 18) {
    const t = (angle - 6) / 12;
    releaseFactor = 1 - 0.45 * (t * t * (3 - 2 * t));
  } else {
    releaseFactor = 0.55;
  }

  return {
    releaseFactor,
    hookRotationX: releaseFactor * 0.48,
    hookRetractY: releaseFactor * 0.28,
    buttonDepressZ:
      angle > 0.2 && angle < 8
        ? Math.sin(((angle - 0.2) / 7.8) * Math.PI) * 0.14
        : 0,
    isLatched,
  };
}

/**
 * Computes carrying handle rotation from progress (0 stowed flat on lid rear panel -> 1 lifted 90° vertical).
 * Supports slight spring overshoot (progress slightly > 1.0) while preventing negative clip on stow.
 */
export function computeHandleState(progress: number): HandleKinematics {
  const p = Math.max(0, Math.min(1.08, Number.isFinite(progress) ? progress : 0));
  return {
    progress: p,
    rotationX: p === 0 ? 0 : -p * ((82 * Math.PI) / 180),
  };
}

/**
 * Computes optical CD-ROM tray slide travel from normalized progress (0 closed -> 1 ejected).
 */
export function computeTrayState(progress: number): TrayKinematics {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const eased = p * p * (3 - 2 * p);
  return {
    progress: p,
    slideOutCm: eased === 0 ? 0 : eased * IBOOK_DIMS.trayMaxSlideCm,
  };
}

/**
 * Exact control points (x, d) from hinge line (d=0) to front edge (d=29)
 * for the iBook G3 Clamshell rounded-trapezoid planform outline.
 */
export const CLAMSHELL_HALF_CONTROL_POINTS: ReadonlyArray<{ x: number; d: number }> = [
  { x: 11.0, d: 0.0 },
  { x: 13.5, d: 1.5 },
  { x: 14.8, d: 4.0 },
  { x: 15.8, d: 9.0 },
  { x: 16.6, d: 15.0 },
  { x: 17.0, d: 21.0 },
  { x: 16.2, d: 25.0 },
  { x: 13.5, d: 27.5 },
  { x: 8.0, d: 28.7 },
  { x: 0.0, d: 29.0 },
];

interface OutlineSample {
  x: number;
  z: number;
  phi: number;
}

const OUTLINE_SAMPLES: OutlineSample[] = (() => {
  const toZ = (d: number) => d - IBOOK_DIMS.halfD;

  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < CLAMSHELL_HALF_CONTROL_POINTS.length; i++) {
    const p = CLAMSHELL_HALF_CONTROL_POINTS[i];
    if (p.x === 0) continue;
    pts.push(new THREE.Vector3(-p.x, 0, toZ(p.d)));
  }
  pts.push(new THREE.Vector3(0, 0, toZ(29.0)));
  for (let i = CLAMSHELL_HALF_CONTROL_POINTS.length - 1; i >= 0; i--) {
    const p = CLAMSHELL_HALF_CONTROL_POINTS[i];
    if (p.x === 0) continue;
    pts.push(new THREE.Vector3(p.x, 0, toZ(p.d)));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const segCount = pts.length - 1;

  const loopPts: Array<{ x: number; z: number }> = [];
  const uFrontStart = 1 / segCount;
  const uFrontEnd = (segCount - 1) / segCount;
  const mainSteps = 220;

  for (let i = 0; i <= mainSteps; i++) {
    const t = i / mainSteps;
    const u = uFrontEnd - t * (uFrontEnd - uFrontStart);
    const v = curve.getPoint(u);
    loopPts.push({ x: v.x, z: v.z });
  }

  // Left back corner: (-13.5, 1.5) -> (-11.0, 0.0) with horizontal tangent at (-11, 0)
  const leftCornerSteps = 24;
  const pL0 = { x: -13.5, z: toZ(1.5) };
  const pL1 = { x: -13.12, z: toZ(0.85) };
  const pL2 = { x: -12.3, z: toZ(0.0) };
  const pL3 = { x: -11.0, z: toZ(0.0) };
  for (let i = 1; i <= leftCornerSteps; i++) {
    const t = i / leftCornerSteps;
    const mt = 1 - t;
    const x = mt * mt * mt * pL0.x + 3 * mt * mt * t * pL1.x + 3 * mt * t * t * pL2.x + t * t * t * pL3.x;
    const z = mt * mt * mt * pL0.z + 3 * mt * mt * t * pL1.z + 3 * mt * t * t * pL2.z + t * t * t * pL3.z;
    loopPts.push({ x, z });
  }

  // Flat straight back edge: (-11.0, 0.0) -> (+11.0, 0.0)
  const backSteps = 32;
  for (let i = 1; i <= backSteps; i++) {
    const t = i / backSteps;
    loopPts.push({ x: -11.0 + 22.0 * t, z: toZ(0.0) });
  }

  // Right back corner: (+11.0, 0.0) -> (+13.5, 1.5) with horizontal tangent at (+11, 0)
  const rightCornerSteps = 24;
  const pR0 = { x: 11.0, z: toZ(0.0) };
  const pR1 = { x: 12.3, z: toZ(0.0) };
  const pR2 = { x: 13.12, z: toZ(0.85) };
  const pR3 = { x: 13.5, z: toZ(1.5) };
  for (let i = 1; i < rightCornerSteps; i++) {
    const t = i / rightCornerSteps;
    const mt = 1 - t;
    const x = mt * mt * mt * pR0.x + 3 * mt * mt * t * pR1.x + 3 * mt * t * t * pR2.x + t * t * t * pR3.x;
    const z = mt * mt * mt * pR0.z + 3 * mt * mt * t * pR1.z + 3 * mt * t * t * pR2.z + t * t * t * pR3.z;
    loopPts.push({ x, z });
  }

  const twoPi = Math.PI * 2;
  const withPhi = loopPts.map((p) => {
    let phi = Math.atan2(p.z, p.x);
    if (phi < 0) phi += twoPi;
    return { x: p.x, z: p.z, phi };
  });
  withPhi.sort((a, b) => a.phi - b.phi);
  return withPhi;
})();

/**
 * Returns the dense closed perimeter polyline (x, z) in cm for the exact
 * rounded-trapezoid clamshell outline, scaled to (halfW, halfD).
 */
export function getClamshellPerimeterPoints(
  halfW: number = IBOOK_DIMS.halfW,
  halfD: number = IBOOK_DIMS.halfD,
): Array<{ x: number; z: number }> {
  const sx = halfW / IBOOK_DIMS.halfW;
  const sz = halfD / IBOOK_DIMS.halfD;
  return OUTLINE_SAMPLES.map((p) => ({ x: p.x * sx, z: p.z * sz }));
}

/**
 * Evaluates a point on the exact rounded-trapezoid iBook G3 clamshell outline.
 * Parameterized by polar angle theta in [0, 2*PI] around center (0, 0):
 * theta = 0 -> right side (x > 0, z = 0)
 * theta = PI/2 -> front center (x = 0, z = +14.5)
 * theta = PI -> left side (x < 0, z = 0)
 * theta = 3*PI/2 -> flat rear edge center (x = 0, z = -14.5)
 */
export function evaluateClamshellOutline(
  theta: number,
  halfW: number = IBOOK_DIMS.halfW,
  halfD: number = IBOOK_DIMS.halfD,
): { x: number; z: number } {
  const twoPi = Math.PI * 2;
  const targetPhi = ((theta % twoPi) + twoPi) % twoPi;
  const n = OUTLINE_SAMPLES.length;

  let lo = 0;
  let hi = n - 1;
  if (targetPhi < OUTLINE_SAMPLES[0].phi || targetPhi >= OUTLINE_SAMPLES[n - 1].phi) {
    const p0 = OUTLINE_SAMPLES[n - 1];
    const p1 = OUTLINE_SAMPLES[0];
    const span = p1.phi + twoPi - p0.phi;
    const delta = targetPhi >= p0.phi ? targetPhi - p0.phi : targetPhi + twoPi - p0.phi;
    const t = Math.max(0, Math.min(1, delta / Math.max(1e-7, span)));
    const sx = halfW / IBOOK_DIMS.halfW;
    const sz = halfD / IBOOK_DIMS.halfD;
    return {
      x: (p0.x + (p1.x - p0.x) * t) * sx,
      z: (p0.z + (p1.z - p0.z) * t) * sz,
    };
  }

  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (OUTLINE_SAMPLES[mid].phi <= targetPhi) lo = mid;
    else hi = mid - 1;
  }

  const p0 = OUTLINE_SAMPLES[lo];
  const p1 = OUTLINE_SAMPLES[lo + 1];
  const span = Math.max(1e-7, p1.phi - p0.phi);
  const t = Math.max(0, Math.min(1, (targetPhi - p0.phi) / span));

  const sx = halfW / IBOOK_DIMS.halfW;
  const sz = halfD / IBOOK_DIMS.halfD;

  return {
    x: (p0.x + (p1.x - p0.x) * t) * sx,
    z: (p0.z + (p1.z - p0.z) * t) * sz,
  };
}

/**
 * Finds the exact point (x, z) and outward unit normal (nx, nz) on the left or right flank
 * of the rounded-trapezoid outline at a given z coordinate.
 */
export function findOutlinePointAtZ(
  side: 'left' | 'right',
  targetZ: number,
  scaleX = 1.0,
  scaleZ = 1.0,
): { x: number; z: number; nx: number; nz: number } {
  const pts = OUTLINE_SAMPLES;
  const n = pts.length;
  const wantRight = side === 'right';

  let bestIdx = 0;
  let bestT = 0;
  let bestDist = Infinity;

  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const az = a.z * scaleZ;
    const bz = b.z * scaleZ;
    const midX = (a.x + b.x) * 0.5;
    if (wantRight ? midX <= 0 : midX >= 0) continue;
    if (Math.abs(bz - az) < 1e-4) continue; // skip flat back edge segment

    if ((az <= targetZ && targetZ <= bz) || (bz <= targetZ && targetZ <= az)) {
      const t = (targetZ - az) / (bz - az);
      return computeSampleNormal(a, b, t, scaleX, scaleZ);
    }

    const d = Math.abs(az - targetZ);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
      bestT = 0;
    }
  }

  return computeSampleNormal(pts[bestIdx], pts[(bestIdx + 1) % n], bestT, scaleX, scaleZ);
}

function computeSampleNormal(
  a: OutlineSample,
  b: OutlineSample,
  t: number,
  scaleX: number,
  scaleZ: number,
): { x: number; z: number; nx: number; nz: number } {
  const x = (a.x + (b.x - a.x) * t) * scaleX;
  const z = (a.z + (b.z - a.z) * t) * scaleZ;
  const tx = (b.x - a.x) * scaleX;
  const tz = (b.z - a.z) * scaleZ;
  // CCW outline in XZ: (+tz, -tx) points outward
  const len = Math.max(1e-6, Math.hypot(tz, -tx));
  return { x, z, nx: tz / len, nz: -tx / len };
}

/**
 * Smooth symmetric U-shaped spline v(u) for the outer lid Tangerine / frosted-white boundary:
 * u = x / 16.61 (-1 left edge to +1 right edge), v = 0 (hinge rear) to 1 (front edge).
 * Control points:
 *   u = ±1.00 -> v = 0.52 (meets side edges around bottom of Apple logo)
 *   u = ±0.85 -> v = 0.58
 *   u = ±0.65 -> v = 0.70
 *   u = ±0.40 -> v = 0.80
 *   u = ±0.20 -> v = 0.85
 *   u =  0.00 -> v = 0.87 (long, almost flat middle run)
 */
const LID_SEAM_CURVE_SAMPLES: Array<{ u: number; v: number }> = (() => {
  const ctrl: THREE.Vector3[] = [
    new THREE.Vector3(-1.08, 0.47, 0),
    new THREE.Vector3(-1.00, 0.52, 0),
    new THREE.Vector3(-0.85, 0.58, 0),
    new THREE.Vector3(-0.65, 0.70, 0),
    new THREE.Vector3(-0.40, 0.80, 0),
    new THREE.Vector3(-0.20, 0.85, 0),
    new THREE.Vector3(0.00, 0.87, 0),
    new THREE.Vector3(0.20, 0.85, 0),
    new THREE.Vector3(0.40, 0.80, 0),
    new THREE.Vector3(0.65, 0.70, 0),
    new THREE.Vector3(0.85, 0.58, 0),
    new THREE.Vector3(1.00, 0.52, 0),
    new THREE.Vector3(1.08, 0.47, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.5);
  const samples: Array<{ u: number; v: number }> = [];
  const count = 240;
  for (let i = 0; i <= count; i++) {
    const p = curve.getPoint(i / count);
    if (p.x >= 0) {
      samples.push({ u: p.x, v: p.y });
    }
  }
  samples.sort((a, b) => a.u - b.u);
  return samples;
})();

export function evaluateLidTwoToneBoundaryV(uSigned: number): number {
  const u = Math.min(1.08, Math.abs(uSigned));
  const samples = LID_SEAM_CURVE_SAMPLES;
  if (u <= samples[0].u) return samples[0].v;
  if (u >= samples[samples.length - 1].u) return samples[samples.length - 1].v;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].u <= u) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = (u - a.u) / Math.max(1e-7, b.u - a.u);
  return a.v + (b.v - a.v) * t;
}

export function lidTwoToneSeamZ(x: number): number {
  // Half-width of the clamshell outline at v = 0.52 (d ≈ 15.08) is 16.61 cm
  const u = x / 16.61;
  const v = evaluateLidTwoToneBoundaryV(u);
  return (v - 0.5) * IBOOK_DIMS.depth;
}

/**
 * Defines the vertical (Y) parting curve on the base shell between the frosted-white
 * top deck/skirt and the translucent Tangerine lower tub (for 3.0 cm base height).
 * - Front & mid sides: Tangerine tub forms a large visible band up to ~2.22 cm.
 * - Rear-left & rear-right (-Z): dips smoothly to ~1.25 cm around the Modem/Ethernet ports,
 *   so Modem & Ethernet sit in the white upper skirt while USB/FireWire/Headphone sit in Tangerine.
 */
export function baseSidePartingY(x: number, z: number): number {
  const nz = Math.max(-1, Math.min(1, z / IBOOK_DIMS.halfD));
  const rearDip = nz < -0.18 ? Math.pow((-nz - 0.18) / 0.82, 1.45) * 0.98 : 0;
  const edgeLift = (Math.abs(x) / IBOOK_DIMS.halfW) * 0.14;
  return 2.22 - rearDip + edgeLift;
}

/**
 * Smooth exponential damping helper (frame-rate independent).
 */
export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(0, dt)));
}
