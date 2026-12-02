import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  IBOOK_DIMS,
  evaluateClamshellOutline,
  findOutlinePointAtZ,
  lidTwoToneSeamZ,
  baseSidePartingY,
} from './kinematics';
import { KEY_ATLAS_COLS, KEY_ATLAS_ROWS } from './textures';

export interface LeftPortSpec {
  kind: 'modem' | 'ethernet' | 'usb' | 'firewire' | 'headphone';
  z: number;
  w: number;
  h: number;
  y: number;
}

export const LEFT_PORT_SPECS: ReadonlyArray<LeftPortSpec> = [
  { kind: 'modem', z: -8.2, w: 1.12, h: 1.04, y: 1.76 },
  { kind: 'ethernet', z: -5.4, w: 1.54, h: 1.14, y: 1.71 },
  { kind: 'usb', z: -1.7, w: 1.44, h: 0.66, y: 1.59 },
  { kind: 'firewire', z: 1.3, w: 1.24, h: 0.68, y: 1.59 },
  { kind: 'headphone', z: 4.2, w: 0.78, h: 0.78, y: 1.61 },
];

export const RIGHT_ODD_BAY = {
  zMin: -5.2,
  zMax: 7.6,
  yMin: 1.06,
  yMax: 2.02,
} as const;

/**
 * Builds an accurate 2D Apple logo THREE.Shape (body + detached leaf)
 * centered at (0, 0) with approximate unit height = 1.0 (pointing +Y).
 */
export function createAppleLogoShapes(scale = 1): THREE.Shape[] {
  const s = scale * 0.5;

  // Main apple body (with classic top cleft, bottom dimple, and right bite)
  const body = new THREE.Shape();
  body.moveTo(0.0 * s, 0.56 * s);
  // Top-right shoulder into bite
  body.bezierCurveTo(0.28 * s, 0.72 * s, 0.68 * s, 0.64 * s, 0.80 * s, 0.34 * s);
  // Right bite arc (concave inward)
  body.bezierCurveTo(0.55 * s, 0.22 * s, 0.54 * s, -0.18 * s, 0.84 * s, -0.32 * s);
  // Lower-right curve down to right lobe
  body.bezierCurveTo(0.74 * s, -0.68 * s, 0.50 * s, -0.94 * s, 0.28 * s, -0.94 * s);
  // Bottom dimple
  body.bezierCurveTo(0.14 * s, -0.94 * s, 0.08 * s, -0.86 * s, 0.0 * s, -0.86 * s);
  body.bezierCurveTo(-0.08 * s, -0.86 * s, -0.14 * s, -0.94 * s, -0.28 * s, -0.94 * s);
  // Left bottom lobe up to left shoulder
  body.bezierCurveTo(-0.56 * s, -0.94 * s, -0.88 * s, -0.50 * s, -0.88 * s, 0.02 * s);
  body.bezierCurveTo(-0.88 * s, 0.48 * s, -0.54 * s, 0.72 * s, -0.24 * s, 0.68 * s);
  body.bezierCurveTo(-0.10 * s, 0.66 * s, -0.04 * s, 0.56 * s, 0.0 * s, 0.56 * s);

  // Detached tilted leaf above top cleft
  const leaf = new THREE.Shape();
  leaf.moveTo(0.02 * s, 0.68 * s);
  leaf.bezierCurveTo(0.02 * s, 0.92 * s, 0.20 * s, 1.12 * s, 0.42 * s, 1.14 * s);
  leaf.bezierCurveTo(0.42 * s, 0.90 * s, 0.24 * s, 0.70 * s, 0.02 * s, 0.68 * s);

  return [body, leaf];
}

/**
 * Generates an extruded Apple logo geometry, optionally conformed to a dome height function.
 */
export function createAppleLogoGeometry(
  scale: number,
  depth: number,
  bevelSize = 0.04,
  conformHeightFn?: (x: number, z: number) => number,
  faceDown = false,
): THREE.BufferGeometry {
  const shapes = createAppleLogoShapes(scale);
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize * 0.85,
    bevelSegments: 4,
    curveSegments: 24,
  });

  // -PI/2 puts extruded thickness toward +Y (top) and leaf toward -Z (hinge when closed).
  // +PI/2 puts extruded thickness toward -Y (inner bezel / bottom shell) and leaf toward +Z.
  geo.rotateX(faceDown ? Math.PI / 2 : -Math.PI / 2);

  if (conformHeightFn) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      pos.setY(i, y + conformHeightFn(x, z));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return geo;
}

/**
 * Generates a 2D squircle THREE.Shape matching the iBook G3 clamshell outline.
 */
export function createClamshellOutlineShape(
  inset = 0,
  segments = 160,
): THREE.Shape {
  const halfW = IBOOK_DIMS.halfW - inset;
  const halfD = IBOOK_DIMS.halfD - inset;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const { x, z } = evaluateClamshellOutline(theta, halfW, halfD);
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  return shape;
}

function smoothstepRange(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the smooth 1.60 cm soft-pillow dome elevation of the outer lid in local lid coordinates:
 * - Lid rim sits at y = 0.0 (resting cleanly on BaseTopDeck at world y = 3.00 cm).
 * - Dome crowns smoothly to +1.60 cm in the center (world y = 4.60 cm total closed height).
 */
export function lidDomeSurfaceY(x: number, z: number): number {
  const nx = Math.min(1, Math.abs(x) / 14.5);
  const nz = Math.min(1, Math.abs(z) / IBOOK_DIMS.halfD);
  const r = Math.min(1, Math.pow(Math.pow(nx, 2.6) + Math.pow(nz, 2.6), 1 / 2.6));
  const dome = Math.sqrt(Math.max(0, 1 - Math.pow(r, 2.2)));
  return 0.72 + 0.88 * Math.pow(dome, 0.58);
}

/**
 * Builds the continuous, pillowed 1.60 cm two-tone Outer Lid Shell partitioned cleanly along
 * `z = lidTwoToneSeamZ(x)`:
 * - White shell overlaps the Tangerine apron with a crisp stepped bevel/lip along `sd = 0`.
 * - Rear center trims smoothly back to the ~64-degree slanted rear handle panel so nothing juts onto the lid top.
 */
export function createTwoToneLidOuterGeometries(): {
  whiteGeo: THREE.BufferGeometry;
  tangerineGeo: THREE.BufferGeometry;
} {
  const radialSteps = 44;
  const angularSteps = 220;

  interface RingProfile {
    scale: number;
    yAtScale: number;
  }

  const profiles: RingProfile[] = [];
  // Inner pillow dome rings (r = 0.015 .. 0.945), peaking at 1.60 cm and rolling over cleanly
  for (let i = 0; i < radialSteps; i++) {
    const t = i / (radialSteps - 1);
    const scale = 0.015 + t * 0.935;
    const dome = Math.sqrt(Math.max(0, 1 - Math.pow(scale, 2.35)));
    profiles.push({
      scale,
      yAtScale: 0.82 + 0.78 * Math.pow(dome, 0.56),
    });
  }

  // Smooth rounded quarter-circle edge roll wrapping down to lid rim (y = 0.0)
  const rollSteps = 14;
  for (let i = 1; i <= rollSteps; i++) {
    const a = (i / rollSteps) * (Math.PI * 0.5);
    const scale = 0.95 + 0.05 * Math.sin(a);
    const drop = (1 - Math.cos(a)) * 0.82;
    profiles.push({
      scale,
      yAtScale: Math.max(0.0, 0.82 - drop),
    });
  }

  const vertsWhite: number[] = [];
  const uvsWhite: number[] = [];
  const vertsOrange: number[] = [];
  const uvsOrange: number[] = [];

  const tiltRad = (IBOOK_DIMS.handleStowTiltDeg * Math.PI) / 180;
  const tanTilt = Math.tan(tiltRad);
  const hingeRelY = IBOOK_DIMS.hingePivotY - 3.0; // world hinge Y relative to lid rim (3.00)

  type Vtx = { x: number; y: number; z: number; u: number; v: number; sd: number };
  const gridPts: Vtx[][] = [];

  for (let r = 0; r < profiles.length; r++) {
    const prof = profiles[r];
    const row: Vtx[] = [];
    for (let a = 0; a <= angularSteps; a++) {
      const theta = (a / angularSteps) * Math.PI * 2;
      const base = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW * prof.scale, IBOOK_DIMS.halfD * prof.scale);
      let x = base.x;
      let y = prof.yAtScale;
      let z = base.z;

      // Trim the rear center cleanly behind the 64-degree slanted rear handle panel
      if (z < -11.5 && Math.abs(x) < 11.6) {
        const latW = 1 - smoothstepRange(9.6, 11.4, Math.abs(x));
        if (latW > 0) {
          const zPanelLimit = IBOOK_DIMS.hingePivotZ + (y - hingeRelY) / tanTilt + 0.16;
          if (z < zPanelLimit) {
            z = z + (zPanelLimit - z) * latW;
            // Subtle crisp top lip roll right behind the slanted handle recess
            if (y > 1.25) {
              y -= 0.06 * latW * smoothstepRange(-12.3, zPanelLimit, z);
            }
          }
        }
      }

      const u = x / IBOOK_DIMS.width + 0.5;
      const v = z / IBOOK_DIMS.depth + 0.5;
      const sd = z - lidTwoToneSeamZ(x);
      row.push({ x, y, z, u, v, sd });
    }
    gridPts.push(row);
  }

  const pushTri = (outPos: number[], outUv: number[], a: Vtx, b: Vtx, c: Vtx) => {
    outPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    outUv.push(a.u, a.v, b.u, b.v, c.u, c.v);
  };

  // White upper shell overlaps the Tangerine lower apron slightly with a crisp stepped bevel edge
  const whiteLift = 0.024;
  const orangeUnderDip = (sd: number) => {
    const t = smoothstepRange(0.16, -0.06, sd);
    return -0.026 * t;
  };

  const clipSide = (
    poly: Vtx[],
    threshold: number,
    sign: 1 | -1,
    outPos: number[],
    outUv: number[],
    isWhite: boolean,
  ) => {
    const inside = (v: Vtx) => (v.sd - threshold) * sign >= 0;
    const intersect = (p1: Vtx, p2: Vtx): Vtx => {
      const d1 = (p1.sd - threshold) * sign;
      const d2 = (p2.sd - threshold) * sign;
      const t = d1 / (d1 - d2);
      return {
        x: p1.x + (p2.x - p1.x) * t,
        y: p1.y + (p2.y - p1.y) * t,
        z: p1.z + (p2.z - p1.z) * t,
        u: p1.u + (p2.u - p1.u) * t,
        v: p1.v + (p2.v - p1.v) * t,
        sd: threshold,
      };
    };

    const out: Vtx[] = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      const prev = poly[(i + poly.length - 1) % poly.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn !== prevIn) out.push(intersect(prev, cur));
      if (curIn) out.push(cur);
    }

    if (out.length < 3) return;

    const adjustVtx = (v: Vtx): Vtx => {
      if (isWhite) {
        return { ...v, y: v.y + whiteLift };
      }
      const dip = orangeUnderDip(v.sd);
      return { ...v, y: v.y + dip };
    };

    const adj = out.map(adjustVtx);
    for (let i = 1; i + 1 < adj.length; i++) {
      pushTri(outPos, outUv, adj[0], adj[i], adj[i + 1]);
    }

    // Add a crisp physical lip wall stepping down from the proud white shell onto the orange apron at sd = 0
    if (isWhite) {
      for (let i = 0; i < out.length; i++) {
        const a = out[i];
        const b = out[(i + 1) % out.length];
        if (Math.abs(a.sd - threshold) < 1e-4 && Math.abs(b.sd - threshold) < 1e-4) {
          const aTop: Vtx = { ...a, y: a.y + whiteLift };
          const bTop: Vtx = { ...b, y: b.y + whiteLift };
          const aBot: Vtx = { ...a, y: a.y - 0.016 };
          const bBot: Vtx = { ...b, y: b.y - 0.016 };
          pushTri(outPos, outUv, aTop, bTop, bBot);
          pushTri(outPos, outUv, aTop, bBot, aBot);
        }
      }
    }
  };

  const clipTriangle = (a: Vtx, b: Vtx, c: Vtx) => {
    clipSide([a, b, c], 0.0, -1, vertsWhite, uvsWhite, true);
    clipSide([a, b, c], -0.20, 1, vertsOrange, uvsOrange, false);
  };

  for (let r = 0; r < gridPts.length - 1; r++) {
    const row0 = gridPts[r];
    const row1 = gridPts[r + 1];
    for (let a = 0; a < angularSteps; a++) {
      const p00 = row0[a];
      const p10 = row1[a];
      const p11 = row1[a + 1];
      const p01 = row0[a + 1];
      clipTriangle(p00, p01, p11);
      clipTriangle(p00, p11, p10);
    }
  }

  const centerVtx: Vtx = {
    x: 0,
    y: profiles[0].yAtScale,
    z: 0,
    u: 0.5,
    v: 0.5,
    sd: -lidTwoToneSeamZ(0),
  };
  const firstRow = gridPts[0];
  for (let a = 0; a < angularSteps; a++) {
    clipTriangle(centerVtx, firstRow[a + 1], firstRow[a]);
  }

  const finalize = (posArr: number[], uvArr: number[]) => {
    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    const welded = mergeVertices(raw, 1e-4);
    raw.dispose();
    welded.computeVertexNormals();
    if (welded.index) welded.computeTangents();
    return welded;
  };

  return {
    whiteGeo: finalize(vertsWhite, uvsWhite),
    tangerineGeo: finalize(vertsOrange, uvsOrange),
  };
}

/**
 * Clips a polygon against a rectangular cutout [zMin, zMax] x [yMin, yMax],
 * returning the exterior polygon pieces (leaving a clean real opening in the mesh).
 */
function clipPolygonOutsideRect<T extends { z: number; y: number }>(
  poly: T[],
  zMin: number,
  zMax: number,
  yMin: number,
  yMax: number,
  lerpVtx: (a: T, b: T, t: number) => T,
): T[][] {
  if (poly.length < 3) return [];
  let pZMin = Infinity;
  let pZMax = -Infinity;
  let pYMin = Infinity;
  let pYMax = -Infinity;
  for (const v of poly) {
    if (v.z < pZMin) pZMin = v.z;
    if (v.z > pZMax) pZMax = v.z;
    if (v.y < pYMin) pYMin = v.y;
    if (v.y > pYMax) pYMax = v.y;
  }
  if (pZMax <= zMin || pZMin >= zMax || pYMax <= yMin || pYMin >= yMax) {
    return [poly];
  }

  const splitHalfPlane = (
    input: T[],
    valFn: (v: T) => number,
    thresh: number,
    keepGreater: boolean,
  ): T[] => {
    const out: T[] = [];
    const inside = (v: T) => (keepGreater ? valFn(v) >= thresh : valFn(v) <= thresh);
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn !== prevIn) {
        const d1 = valFn(prev) - thresh;
        const d2 = valFn(cur) - thresh;
        const t = d1 / (d1 - d2);
        out.push(lerpVtx(prev, cur, t));
      }
      if (curIn) out.push(cur);
    }
    return out;
  };

  const pieces: T[][] = [];
  let rem = poly;

  const leftOut = splitHalfPlane(rem, (v) => v.z, zMin, false);
  if (leftOut.length >= 3) pieces.push(leftOut);
  rem = splitHalfPlane(rem, (v) => v.z, zMin, true);
  if (rem.length < 3) return pieces;

  const rightOut = splitHalfPlane(rem, (v) => v.z, zMax, true);
  if (rightOut.length >= 3) pieces.push(rightOut);
  rem = splitHalfPlane(rem, (v) => v.z, zMax, false);
  if (rem.length < 3) return pieces;

  const botOut = splitHalfPlane(rem, (v) => v.y, yMin, false);
  if (botOut.length >= 3) pieces.push(botOut);
  rem = splitHalfPlane(rem, (v) => v.y, yMin, true);
  if (rem.length < 3) return pieces;

  const topOut = splitHalfPlane(rem, (v) => v.y, yMax, true);
  if (topOut.length >= 3) pieces.push(topOut);

  return pieces;
}

/**
 * Builds the ~3.0 cm tall fat-domed Base Lower Shell (translucent Tangerine tub) and
 * Base Upper Side Skirt (frosted white outer shoulder) split along `baseSidePartingY(x, z)`,
 * with REAL physical openings cut cleanly for all 5 left-side ports and the right-side CD-ROM bay.
 */
export function createBaseShellGeometries(): {
  bottomTubGeo: THREE.BufferGeometry;
  upperSkirtGeo: THREE.BufferGeometry;
} {
  const angularSteps = 180;

  // Cross-section rings: fat domed belly underneath (thickest in middle/back, rounded lip at front),
  // rising up the rounded side wall to meet BaseTopDeck at y ≈ 2.90 cm.
  const rings: Array<{ scale: number; yBase: number; isBelly: boolean }> = [
    { scale: 0.02, yBase: IBOOK_DIMS.baseBottomY + 0.04, isBelly: true },
    { scale: 0.45, yBase: IBOOK_DIMS.baseBottomY + 0.02, isBelly: true },
    { scale: 0.72, yBase: IBOOK_DIMS.baseBottomY + 0.06, isBelly: true },
    { scale: 0.85, yBase: IBOOK_DIMS.baseBottomY + 0.18, isBelly: true },
    { scale: 0.925, yBase: IBOOK_DIMS.baseBottomY + 0.40, isBelly: false },
    { scale: 0.968, yBase: IBOOK_DIMS.baseBottomY + 0.72, isBelly: false },
    { scale: 0.992, yBase: IBOOK_DIMS.baseBottomY + 1.06, isBelly: false },
    { scale: 1.0, yBase: IBOOK_DIMS.baseBottomY + 1.46, isBelly: false },
    { scale: 0.995, yBase: IBOOK_DIMS.baseBottomY + 1.86, isBelly: false },
    { scale: 0.980, yBase: IBOOK_DIMS.baseBottomY + 2.22, isBelly: false },
    { scale: 0.958, yBase: IBOOK_DIMS.baseBottomY + 2.50, isBelly: false },
    { scale: 0.934, yBase: IBOOK_DIMS.baseBottomY + 2.68, isBelly: false },
    { scale: 0.912, yBase: IBOOK_DIMS.baseBottomY + 2.74, isBelly: false },
  ];

  type BVtx = { x: number; y: number; z: number; u: number; v: number; sd: number };
  const grid: BVtx[][] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const row: BVtx[] = [];
    for (let a = 0; a <= angularSteps; a++) {
      const theta = (a / angularSteps) * Math.PI * 2;
      const pt = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW * ring.scale, IBOOK_DIMS.halfD * ring.scale);
      const u = pt.x / IBOOK_DIMS.width + 0.5;
      const v = pt.z / IBOOK_DIMS.depth + 0.5;
      // Front rounded lip: bottom rises subtly forward of z=+6 so front nose feels sleek
      const frontLipLift =
        ring.isBelly && pt.z > 5.0
          ? Math.pow((pt.z - 5.0) / 9.5, 1.7) * 0.28 * Math.min(1, ring.scale / 0.85)
          : 0;
      let y = ring.yBase + frontLipLift;

      // Cradle the rear hinge barrels cleanly along the back center edge
      if (!ring.isBelly && pt.z < -12.6 && Math.abs(pt.x) < 11.4) {
        const lat = 1 - smoothstepRange(9.8, 11.4, Math.abs(pt.x));
        const rearT = smoothstepRange(-12.6, -14.2, pt.z);
        const cradleMaxY = IBOOK_DIMS.hingePivotY - IBOOK_DIMS.hingeRadius - 0.04;
        if (y > cradleMaxY) {
          y = y - (y - cradleMaxY) * lat * rearT;
        }
      }

      const parting = baseSidePartingY(pt.x, pt.z);
      const sd = r <= 4 ? -1.0 : y - parting;
      row.push({ x: pt.x, y, z: pt.z, u, v, sd });
    }
    grid.push(row);
  }

  const posBottom: number[] = [];
  const uvBottom: number[] = [];
  const posUpper: number[] = [];
  const uvUpper: number[] = [];

  const lerpBVtx = (p1: BVtx, p2: BVtx, t: number): BVtx => ({
    x: p1.x + (p2.x - p1.x) * t,
    y: p1.y + (p2.y - p1.y) * t,
    z: p1.z + (p2.z - p1.z) * t,
    u: p1.u + (p2.u - p1.u) * t,
    v: p1.v + (p2.v - p1.v) * t,
    sd: p1.sd + (p2.sd - p1.sd) * t,
  });

  const leftCutouts = LEFT_PORT_SPECS.map((ps) => ({
    zMin: ps.z - ps.w * 0.5,
    zMax: ps.z + ps.w * 0.5,
    yMin: ps.y - ps.h * 0.5,
    yMax: ps.y + ps.h * 0.5,
  }));

  const pushTriWithCutouts = (
    outPos: number[],
    outUv: number[],
    a: BVtx,
    b: BVtx,
    c: BVtx,
    applyCutouts: boolean,
  ) => {
    let polys: BVtx[][] = [[a, b, c]];
    if (applyCutouts) {
      const avgX = (a.x + b.x + c.x) / 3;
      if (avgX < -6.0) {
        for (const cut of leftCutouts) {
          const nextPolys: BVtx[][] = [];
          for (const poly of polys) {
            nextPolys.push(...clipPolygonOutsideRect(poly, cut.zMin, cut.zMax, cut.yMin, cut.yMax, lerpBVtx));
          }
          polys = nextPolys;
          if (polys.length === 0) break;
        }
      } else if (avgX > 6.0) {
        polys = clipPolygonOutsideRect(
          [a, b, c],
          RIGHT_ODD_BAY.zMin,
          RIGHT_ODD_BAY.zMax,
          RIGHT_ODD_BAY.yMin,
          RIGHT_ODD_BAY.yMax,
          lerpBVtx,
        );
      }
    }

    for (const poly of polys) {
      for (let i = 1; i + 1 < poly.length; i++) {
        const p0 = poly[0];
        const p1 = poly[i];
        const p2 = poly[i + 1];
        outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        outUv.push(p0.u, p0.v, p1.u, p1.v, p2.u, p2.v);
      }
    }
  };

  const clipSide = (
    poly: BVtx[],
    threshold: number,
    sign: 1 | -1,
    outPos: number[],
    outUv: number[],
    applyCutouts: boolean,
  ) => {
    const inside = (v: BVtx) => (v.sd - threshold) * sign >= 0;
    const intersect = (p1: BVtx, p2: BVtx): BVtx => {
      const d1 = (p1.sd - threshold) * sign;
      const d2 = (p2.sd - threshold) * sign;
      const t = d1 / (d1 - d2);
      return { ...lerpBVtx(p1, p2, t), sd: threshold };
    };
    const out: BVtx[] = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      const prev = poly[(i + poly.length - 1) % poly.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn !== prevIn) out.push(intersect(prev, cur));
      if (curIn) out.push(cur);
    }
    for (let i = 1; i + 1 < out.length; i++) {
      pushTriWithCutouts(outPos, outUv, out[0], out[i], out[i + 1], applyCutouts);
    }
  };

  const clipTri = (a: BVtx, b: BVtx, c: BVtx, applyCutouts: boolean) => {
    const gap = 0.015;
    clipSide([a, b, c], -gap, -1, posBottom, uvBottom, applyCutouts);
    clipSide([a, b, c], gap, 1, posUpper, uvUpper, applyCutouts);
  };

  for (let r = 0; r < grid.length - 1; r++) {
    const r0 = grid[r];
    const r1 = grid[r + 1];
    const applyCutouts = r >= 4;
    for (let a = 0; a < angularSteps; a++) {
      clipTri(r0[a], r1[a], r1[a + 1], applyCutouts);
      clipTri(r0[a], r1[a + 1], r0[a + 1], applyCutouts);
    }
  }

  const centerBtm: BVtx = { x: 0, y: rings[0].yBase, z: 0, u: 0.5, v: 0.5, sd: -1 };
  for (let a = 0; a < angularSteps; a++) {
    clipTri(centerBtm, grid[0][a], grid[0][a + 1], false);
  }

  const toGeo = (p: number[], u: number[]) => {
    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    raw.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    const welded = mergeVertices(raw, 1e-4);
    raw.dispose();
    welded.computeVertexNormals();
    if (welded.index) welded.computeTangents();
    return welded;
  };

  return {
    bottomTubGeo: toGeo(posBottom, uvBottom),
    upperSkirtGeo: toGeo(posUpper, uvUpper),
  };
}

/**
 * Helper to add a rounded-rectangle Path/Hole to a THREE.Shape.
 */
export function createRoundedRectPath(
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number,
  ccw = true,
): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.9, hh * 0.9);
  const p = new THREE.Shape();
  if (ccw) {
    p.moveTo(cx - hw + rad, cy - hh);
    p.lineTo(cx + hw - rad, cy - hh);
    p.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + rad);
    p.lineTo(cx + hw, cy + hh - rad);
    p.quadraticCurveTo(cx + hw, cy + hh, cx + hw - rad, cy + hh);
    p.lineTo(cx - hw + rad, cy + hh);
    p.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - rad);
    p.lineTo(cx - hw, cy - hh + rad);
    p.quadraticCurveTo(cx - hw, cy - hh, cx - hw + rad, cy - hh);
  } else {
    // Clockwise for holes
    p.moveTo(cx - hw + rad, cy - hh);
    p.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + rad);
    p.lineTo(cx - hw, cy + hh - rad);
    p.quadraticCurveTo(cx - hw, cy + hh, cx - hw + rad, cy + hh);
    p.lineTo(cx + hw - rad, cy + hh);
    p.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - rad);
    p.lineTo(cx + hw, cy - hh + rad);
    p.quadraticCurveTo(cx + hw, cy - hh, cx + hw - rad, cy - hh);
    p.lineTo(cx - hw + rad, cy - hh);
  }
  return p;
}

/**
 * Builds the frosted white Base Top Deck plate with beveled cutouts for:
 * - Keyboard well
 * - Trackpad well
 * - Tangerine click bar front pocket
 * Includes vertex colors for subtle soft orange rim bleed fading inward over ~1.5 cm.
 */
export function createBaseTopDeckGeometry(): THREE.BufferGeometry {
  const shape = createClamshellOutlineShape(0.60, 160);

  // Keyboard well hole
  shape.holes.push(createRoundedRectPath(0, -3.45, 25.4, 10.25, 0.45, false));
  // Trackpad well hole
  shape.holes.push(createRoundedRectPath(0, 6.25, 7.15, 5.75, 0.72, false));
  // Click bar notch
  shape.holes.push(createRoundedRectPath(0, 10.65, 8.95, 2.25, 1.05, false));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.14,
    bevelSegments: 4,
    curveSegments: 32,
  });

  geo.rotateX(Math.PI / 2);
  // Top surface sits at ~2.98 cm (3.0 cm base height), dipping smoothly into the rear hinge cove
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.min(1, Math.hypot(x / IBOOK_DIMS.halfW, z / IBOOK_DIMS.halfD));

    // Gentle rear hinge cove depression behind speaker/power row
    if (z < -12.0 && Math.abs(x) < 10.8) {
      const coveW =
        smoothstepRange(-12.0, -13.6, z) * (1 - smoothstepRange(9.4, 10.8, Math.abs(x)));
      y -= coveW * 0.48;
    }

    pos.setY(i, y + 2.81 + (1 - r * r) * 0.05);

    // Subtle soft orange light bleed fading ~1.5 cm inward from the front & side Tangerine deck rim
    const theta = Math.atan2(z, x);
    const edgePt = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW, IBOOK_DIMS.halfD);
    const distFromEdge = Math.hypot(edgePt.x - x, edgePt.z - z);
    const frontSideMask = smoothstepRange(-8.6, -5.5, z);
    const glow = Math.max(0, 1 - smoothstepRange(0.38, 1.95, distFromEdge)) * frontSideMask;
    colors[i * 3 + 0] = 1.0;
    colors[i * 3 + 1] = 1.0 - glow * 0.19;
    colors[i * 3 + 2] = 1.0 - glow * 0.36;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  if (geo.index) geo.computeTangents();
  return geo;
}

/**
 * Builds the thin translucent Tangerine perimeter lip wrapping along the front & sides of BaseTopDeck
 * (~0.38 cm wide along sides, ~0.52 cm wide at front lip, tapering cleanly into the rear white shoulder).
 */
export function createBasePerimeterRimGeometry(): THREE.BufferGeometry {
  const segs = 160;
  const pos: number[] = [];
  const uv: number[] = [];

  // Build ring across angles from z >= -8.2 (right rear shoulder -> front -> left rear shoulder)
  const samples: Array<{
    ox: number;
    oz: number;
    ix: number;
    iz: number;
    by: number;
    ty: number;
  }> = [];

  for (let i = 0; i <= segs; i++) {
    // Angle sweep from -0.24*PI (rear-right) through +PI/2 (front) to +1.24*PI (rear-left)
    const theta = -0.23 * Math.PI + (i / segs) * (1.46 * Math.PI);
    const outer = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW * 0.996, IBOOK_DIMS.halfD * 0.996);
    const frontWeight = smoothstepRange(4.0, 14.0, outer.z);
    const endTaper = smoothstepRange(-8.4, -5.6, outer.z);
    const rimW = (0.37 + frontWeight * 0.15) * endTaper;
    const len = Math.max(1e-5, Math.hypot(outer.x, outer.z));
    const nx = outer.x / len;
    const nz = outer.z / len;

    const ix = outer.x - nx * rimW;
    const iz = outer.z - nz * rimW;
    const partingY = baseSidePartingY(outer.x, outer.z);
    const r = Math.min(1, Math.hypot(ix / IBOOK_DIMS.halfW, iz / IBOOK_DIMS.halfD));
    const deckTopY = 2.95 + (1 - r * r) * 0.05;
    samples.push({
      ox: outer.x,
      oz: outer.z,
      ix,
      iz,
      by: partingY - 0.04,
      ty: deckTopY + 0.015,
    });
  }

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
  ) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const amidX = (a.ox + a.ix) * 0.5;
    const amidZ = (a.oz + a.iz) * 0.5;
    const bmidX = (b.ox + b.ix) * 0.5;
    const bmidZ = (b.oz + b.iz) * 0.5;

    // Outer shoulder wall up from parting seam
    pushQuad([a.ox, a.by, a.oz], [a.ox, a.ty - 0.12, a.oz], [b.ox, b.ty - 0.12, b.oz], [b.ox, b.by, b.oz]);
    // Outer chamfer bevel up to top crest
    pushQuad([a.ox, a.ty - 0.12, a.oz], [amidX, a.ty, amidZ], [bmidX, b.ty, bmidZ], [b.ox, b.ty - 0.12, b.oz]);
    // Top rim band into white deck edge
    pushQuad([amidX, a.ty, amidZ], [a.ix, a.ty - 0.05, a.iz], [b.ix, b.ty - 0.05, b.iz], [bmidX, b.ty, bmidZ]);
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const welded = mergeVertices(raw, 1e-4);
  raw.dispose();
  welded.computeVertexNormals();
  if (welded.index) welded.computeTangents();
  return welded;
}

/**
 * Helper computing the dynamic rim width around the open lid bezel:
 * ~0.92 cm across top, ~0.68 cm along sides, tapering to ~0.44 cm near hinge.
 */
function lidBezelRimWidth(zWorld: number): number {
  const vNorm = Math.max(0, Math.min(1, (zWorld + IBOOK_DIMS.halfD) / IBOOK_DIMS.depth));
  const topBlend = smoothstepRange(0.65, 0.96, vNorm);
  const hingeBlend = 1 - smoothstepRange(0.04, 0.34, vNorm);
  return 0.68 + topBlend * 0.24 - hingeBlend * 0.22;
}

/**
 * Builds the frosted white Lid Inner Bezel with a crisp beveled 4:3 screen opening,
 * inset cleanly inside the outer translucent Tangerine rim and wrapping down onto the rear hinge barrels.
 * Includes vertex colors for a soft warm orange edge glow along the outer margin.
 */
export function createLidInnerBezelGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segments = 180;
  const zCenter = -IBOOK_DIMS.hingePivotZ;
  const bevelSize = 0.16;

  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const ptOuter = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW, IBOOK_DIMS.halfD);
    const rimW = lidBezelRimWidth(ptOuter.z);
    const inset = Math.max(0.24, rimW - bevelSize);
    const len = Math.max(1e-5, Math.hypot(ptOuter.x, ptOuter.z));
    const lx = ptOuter.x - (ptOuter.x / len) * inset;
    const zWorld = ptOuter.z - (ptOuter.z / len) * inset;
    // Wrap lower bezel edge neatly up to the hinge barrels (radius 0.62 -> z_lid >= 0.64)
    const lz = Math.max(0.64, zWorld + zCenter);
    if (i === 0) shape.moveTo(lx, lz);
    else shape.lineTo(lx, lz);
  }

  const screenZCenter = IBOOK_DIMS.screenCenterYOffset;
  shape.holes.push(
    createRoundedRectPath(
      0,
      screenZCenter,
      IBOOK_DIMS.screenWidth,
      IBOOK_DIMS.screenHeight,
      0.38,
      false,
    ),
  );

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize,
    bevelSegments: 5,
    curveSegments: 32,
  });

  geo.rotateX(Math.PI / 2);

  // Wrap lower bezel center (z_lid < 2.9, below small Apple logo) smoothly toward the hinge barrels,
  // and paint subtle warm orange edge glow on the outer bezel margin.
  const bPos = geo.attributes.position;
  const colors = new Float32Array(bPos.count * 3);
  const lidBodyOffsetY = 3.25 - IBOOK_DIMS.hingePivotY;

  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    let y = bPos.getY(i);
    const z = bPos.getZ(i);

    if (z < 2.95) {
      const wrapT = smoothstepRange(2.95, 0.64, z);
      const latMask = 1 - smoothstepRange(9.6, 12.6, Math.abs(x));
      // Pull lower lip down toward hinge barrel top (+0.62 in lidGroup -> +0.62 - lidBodyOffsetY - 0.19 in bezel local)
      const targetFrontY = IBOOK_DIMS.hingeRadius - 0.04 - lidBodyOffsetY - 0.19;
      y = y + (targetFrontY + 0.38 - y) * wrapT * latMask * 0.72;
      bPos.setY(i, y);
    }

    const zWorld = z - zCenter;
    const theta = Math.atan2(zWorld, x);
    const outer = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW, IBOOK_DIMS.halfD);
    const distFromOuter = Math.hypot(outer.x - x, outer.z - zWorld);
    const rimW = lidBezelRimWidth(outer.z);
    const glow = Math.max(0, 1 - smoothstepRange(rimW * 0.85, rimW + 1.05, distFromOuter));
    colors[i * 3 + 0] = 1.0;
    colors[i * 3 + 1] = 1.0 - glow * 0.16;
    colors[i * 3 + 2] = 1.0 - glow * 0.32;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  bPos.needsUpdate = true;
  geo.computeVertexNormals();
  if (geo.index) geo.computeTangents();
  return geo;
}

/**
 * Builds the continuous translucent Tangerine perimeter rim framing the open Lid Inner Bezel
 * (~0.92 cm top, ~0.68 cm sides, ~0.44 cm near hinge), tucked seamlessly under the outer dome shell
 * and wrapping around the lower hinge corners.
 */
export function createLidPerimeterRimGeometry(): THREE.BufferGeometry {
  const segs = 200;
  const pos: number[] = [];
  const uv: number[] = [];
  const zCenter = -IBOOK_DIMS.hingePivotZ;
  const lidBodyOffsetY = 3.25 - IBOOK_DIMS.hingePivotY;

  interface RimSample {
    ox: number;
    oz: number;
    mx: number;
    mz: number;
    ix: number;
    iz: number;
    yWrap: number;
  }

  const samples: RimSample[] = [];
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const outer = evaluateClamshellOutline(theta, IBOOK_DIMS.halfW * 0.996, IBOOK_DIMS.halfD * 0.996);
    const rimW = lidBezelRimWidth(outer.z);
    const len = Math.max(1e-5, Math.hypot(outer.x, outer.z));
    const nx = outer.x / len;
    const nz = outer.z / len;

    // Inner edge tucks 0.14 cm behind LidInnerBezel's outer perimeter for zero gap
    const ix = outer.x - nx * (rimW + 0.14);
    const izWorld = outer.z - nz * (rimW + 0.14);
    const mx = outer.x - nx * (rimW * 0.45);
    const mzWorld = outer.z - nz * (rimW * 0.45);

    const oz = Math.max(0.58, outer.z + zCenter);
    const mz = Math.max(0.60, mzWorld + zCenter);
    const iz = Math.max(0.64, izWorld + zCenter);

    // Match lower center hinge-wrap drop
    let yWrap = 0;
    if (oz < 2.95) {
      const wrapT = smoothstepRange(2.95, 0.58, oz);
      const latMask = 1 - smoothstepRange(9.6, 12.6, Math.abs(outer.x));
      const targetFrontY = IBOOK_DIMS.hingeRadius - 0.04 - lidBodyOffsetY;
      yWrap = (targetFrontY - -0.34) * wrapT * latMask * 0.68;
    }

    samples.push({
      ox: outer.x,
      oz,
      mx,
      mz,
      ix,
      iz,
      yWrap,
    });
  }

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
  ) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];

    const yOuter = -0.235 + a.yWrap;
    const yOuterB = -0.235 + b.yWrap;
    const yCrest = -0.36 + a.yWrap;
    const yCrestB = -0.36 + b.yWrap;
    const yInner = -0.32 + a.yWrap;
    const yInnerB = -0.32 + b.yWrap;

    // Front-facing rounded outer roll (visible from front open view)
    pushQuad([a.ox, yOuter, a.oz], [a.mx, yCrest, a.mz], [b.mx, yCrestB, b.mz], [b.ox, yOuterB, b.oz]);
    // Inner face meeting LidInnerBezel edge
    pushQuad([a.mx, yCrest, a.mz], [a.ix, yInner, a.iz], [b.ix, yInnerB, b.iz], [b.mx, yCrestB, b.mz]);
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const welded = mergeVertices(raw, 1e-4);
  raw.dispose();
  welded.computeVertexNormals();
  if (welded.index) welded.computeTangents();
  return welded;
}

/**
 * Builds the upturned short Tangerine corner J-hooks curling upward from the outer ends
 * of the left/right hinge barrels beside the lid's lower corners.
 */
export function createHingeCornerHookGeometry(side: 'left' | 'right'): THREE.BufferGeometry {
  const s = side === 'right' ? 1 : -1;
  const pts = [
    new THREE.Vector3(s * 10.25, 0.0, 0.0),
    new THREE.Vector3(s * 10.78, 0.14, 0.18),
    new THREE.Vector3(s * 11.24, 0.56, 0.58),
    new THREE.Vector3(s * 11.42, 1.06, 1.18),
    new THREE.Vector3(s * 11.40, 1.38, 1.82),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const geo = new THREE.TubeGeometry(curve, 28, 0.45, 20, false);

  // Taper tip gently into the lid's lower corner rim
  const pos = geo.attributes.position;
  const radialSegs = 20;
  const tubularSegs = 28;
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const center = curve.getPointAt(t);
    const scale = 1.0 - smoothstepRange(0.55, 1.0, t) * 0.34;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      if (idx >= pos.count) continue;
      pos.setXYZ(
        idx,
        center.x + (pos.getX(idx) - center.x) * scale,
        center.y + (pos.getY(idx) - center.y) * scale,
        center.z + (pos.getZ(idx) - center.z) * scale,
      );
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single sculpted concave keycap BufferGeometry with rounded corners,
 * tapered skirt, beveled rim, concave top finger dish, and UVs mapped to its atlas cell.
 */
export function createSculptedKeycapGeometry(
  w: number,
  d: number,
  height: number,
  atlasIndex: number,
): THREE.BufferGeometry {
  const segsX = 6;
  const segsZ = 6;
  const col = atlasIndex % KEY_ATLAS_COLS;
  const row = Math.floor(atlasIndex / KEY_ATLAS_COLS);
  const uMin = (col + 0.04) / KEY_ATLAS_COLS;
  const uMax = (col + 0.96) / KEY_ATLAS_COLS;
  const vMin = (row + 0.04) / KEY_ATLAS_ROWS;
  const vMax = (row + 0.96) / KEY_ATLAS_ROWS;

  // Build top dish grid + tapered skirt
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const topScale = 0.84;
  const cornerR = Math.min(0.14, Math.min(w, d) * 0.16);
  const dishDepth = 0.055;

  // Helper to round a rectangle coordinate
  const clampRound = (nx: number, nz: number, sx: number, sz: number) => {
    const x = nx * (sx * 0.5);
    const z = nz * (sz * 0.5);
    const ix = sx * 0.5 - cornerR;
    const iz = sz * 0.5 - cornerR;
    const dx = Math.max(0, Math.abs(x) - ix);
    const dz = Math.max(0, Math.abs(z) - iz);
    if (dx > 0 && dz > 0) {
      const len = Math.hypot(dx, dz);
      const rx = ix + (dx / len) * cornerR;
      const rz = iz + (dz / len) * cornerR;
      return { x: Math.sign(x) * rx, z: Math.sign(z) * rz };
    }
    return { x, z };
  };

  // Top face vertices: (segsZ + 1) x (segsX + 1)
  for (let iz = 0; iz <= segsZ; iz++) {
    const tz = iz / segsZ;
    const nz = tz * 2 - 1;
    for (let ix = 0; ix <= segsX; ix++) {
      const tx = ix / segsX;
      const nx = tx * 2 - 1;
      const pt = clampRound(nx, nz, w * topScale, d * topScale);
      // Concave cylindrical/spherical finger dish across top
      const dish = dishDepth * (1 - nx * nx * 0.85) * (1 - nz * nz * 0.35);
      positions.push(pt.x, height - dish, pt.z);
      uvs.push(uMin + tx * (uMax - uMin), vMin + tz * (vMax - vMin));
    }
  }

  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * (segsX + 1) + ix;
      const b = a + 1;
      const c = a + (segsX + 1);
      const dIdx = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, dIdx);
    }
  }

  // Skirt perimeter loop (3 vertical rings: top rim, mid bevel, base skirt)
  const perimeterCount = 24;
  const skirtRings = [
    { scale: topScale, y: height - 0.015 },
    { scale: topScale + 0.06, y: height * 0.72 },
    { scale: 1.0, y: 0 },
  ];
  const skirtStart = positions.length / 3;
  // Blank corner of atlas cell for sides so text doesn't bleed onto key sides
  const blankU = uMin + 0.02 * (uMax - uMin);
  const blankV = vMin + 0.02 * (vMax - vMin);

  for (let r = 0; r < skirtRings.length; r++) {
    const sr = skirtRings[r];
    for (let i = 0; i <= perimeterCount; i++) {
      const a = (i / perimeterCount) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      // Map circle angle to rounded square perimeter
      const m = Math.max(Math.abs(cos), Math.abs(sin));
      const nx = cos / m;
      const nz = sin / m;
      const pt = clampRound(nx, nz, w * sr.scale, d * sr.scale);
      positions.push(pt.x, sr.y, pt.z);
      uvs.push(blankU, blankV);
    }
  }

  const stride = perimeterCount + 1;
  for (let r = 0; r < skirtRings.length - 1; r++) {
    for (let i = 0; i < perimeterCount; i++) {
      const a = skirtStart + r * stride + i;
      const b = a + 1;
      const c = a + stride;
      const dIdx = c + 1;
      indices.push(a, b, c);
      indices.push(b, dIdx, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Tangerine pill-shaped Trackpad Click Bar using a beveled Capsule/Pill Shape.
 */
export function createClickBarGeometry(w = 8.4, d = 1.95, h = 0.42): THREE.BufferGeometry {
  const shape = createRoundedRectPath(0, 0, w, d, d * 0.48, true);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 5,
    curveSegments: 24,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  if (geo.index) geo.computeTangents();
  return geo;
}

/**
 * Builds the flat, flexible ergonomic Tangerine Carrying Handle strap loop with morph targets
 * for soft rubbery deformation between Stowed (hugging the rear hinge) and Lifted (smooth arch).
 * Attached right at the two ends of the hinge cylinder (x = ±10.85, y = 0, z = 0).
 */
/**
 * Builds the hollow, glassy translucent Tangerine stadium-ring Carrying Handle tube:
 * - Outer dimensions: ~21.2 cm wide x ~3.8 cm deep, tube diameter ~0.90 cm (radius 0.45).
 * - Rotated to its stowed ~64-degree rear slant inside `carryHandlePivot` so in Top/Ortho Top view
 *   only a thin ~2 cm strip is visible behind the lid dome, and lifting swings 90° backward with no clipping.
 */
export function createCarryHandleTubeGeometries(): {
  outerTubeGeo: THREE.BufferGeometry;
  innerLumenGeo: THREE.BufferGeometry;
} {
  const halfX = 10.15; // + 2 * 0.45 radius = 21.2 cm outer length
  const zHinge = 0.0;
  const zFront = 2.90; // + 2 * 0.45 radius = 3.80 cm outer ring depth
  const yPlane = 0.0;
  const cornerR = 1.45;
  const midZ = (zHinge + zFront) * 0.5;
  const arcCenterX = halfX - cornerR;

  const pts: THREE.Vector3[] = [];
  const straightSamples = 14;
  const arcSamples = 24;

  // Hinge bar (-arcCenterX -> +arcCenterX along zHinge)
  for (let i = 0; i < straightSamples; i++) {
    const t = i / straightSamples;
    pts.push(new THREE.Vector3(-arcCenterX + 2 * arcCenterX * t, yPlane, zHinge));
  }
  // Right U-turn arc (-PI/2 -> +PI/2)
  for (let i = 0; i < arcSamples; i++) {
    const a = -Math.PI * 0.5 + (i / arcSamples) * Math.PI;
    pts.push(
      new THREE.Vector3(
        arcCenterX + Math.cos(a) * cornerR,
        yPlane,
        midZ + Math.sin(a) * cornerR,
      ),
    );
  }
  // Front handle bar (+arcCenterX -> -arcCenterX along zFront)
  for (let i = 0; i < straightSamples; i++) {
    const t = i / straightSamples;
    pts.push(new THREE.Vector3(arcCenterX - 2 * arcCenterX * t, yPlane, zFront));
  }
  // Left U-turn arc (+PI/2 -> +3*PI/2)
  for (let i = 0; i < arcSamples; i++) {
    const a = Math.PI * 0.5 + (i / arcSamples) * Math.PI;
    pts.push(
      new THREE.Vector3(
        -arcCenterX + Math.cos(a) * cornerR,
        yPlane,
        midZ + Math.sin(a) * cornerR,
      ),
    );
  }

  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
  const outerTubeGeo = new THREE.TubeGeometry(curve, 180, 0.45, 28, true);
  const innerLumenGeo = new THREE.TubeGeometry(curve, 140, 0.19, 18, true);

  const stowTiltRad = (-IBOOK_DIMS.handleStowTiltDeg * Math.PI) / 180;
  outerTubeGeo.rotateX(stowTiltRad);
  innerLumenGeo.rotateX(stowTiltRad);
  return { outerTubeGeo, innerLumenGeo };
}

/**
 * Builds the recessed frosted white rear panel, its raised perimeter rim,
 * and the centered rectangular finger notch inside the steeply slanted ~64-degree rear handle bay.
 */
export function createRearPanelGeometries(): {
  panelGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
  notchGeo: THREE.BufferGeometry;
} {
  // Framed cleanly inside the stowed tube inner opening (z_r = 0.45 .. 2.45)
  const panelShape = createRoundedRectPath(0, 1.45, 18.6, 1.88, 0.92, true);
  const notchHole = createRoundedRectPath(0, 2.02, 4.9, 0.54, 0.14, false);
  panelShape.holes.push(notchHole);

  const panelGeo = new THREE.ExtrudeGeometry(panelShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 28,
  });
  panelGeo.rotateX(Math.PI / 2);
  panelGeo.computeVertexNormals();

  // Raised perimeter rim hugging the inner contour of the stowed handle ring
  const rimOuter = createRoundedRectPath(0, 1.45, 19.0, 2.04, 0.98, true);
  rimOuter.holes.push(createRoundedRectPath(0, 1.45, 18.3, 1.60, 0.78, false));
  const rimGeo = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 28,
  });
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.computeVertexNormals();

  // Recessed floor plate inside the centered finger notch
  const notchShape = createRoundedRectPath(0, 2.02, 5.05, 0.62, 0.15, true);
  const notchGeo = new THREE.ExtrudeGeometry(notchShape, {
    depth: 0.06,
    bevelEnabled: false,
  });
  notchGeo.rotateX(Math.PI / 2);
  notchGeo.computeVertexNormals();

  return { panelGeo, rimGeo, notchGeo };
}

/**
 * Builds chamfered port bezel collar geometry in XY (normal along +Z before rotation).
 * Supports authentic RJ-11/RJ-45 T-notched, USB rectangular, and FireWire D-shape silhouettes.
 */
export function createPortBezelGeometry(
  kind: 'modem' | 'ethernet' | 'usb' | 'firewire',
  w: number,
  h: number,
): THREE.BufferGeometry {
  const outer = createRoundedRectPath(0, 0, w + 0.16, h + 0.16, 0.12, true);
  const inner = new THREE.Path();
  const hw = w * 0.46;
  const hh = h * 0.44;

  if (kind === 'firewire') {
    // Authentic D-shape IEEE 1394 FireWire opening (flat left, chamfered top-right & bottom-right)
    const ch = hw * 0.52;
    inner.moveTo(-hw, -hh);
    inner.lineTo(hw - ch, -hh);
    inner.lineTo(hw, -hh + ch);
    inner.lineTo(hw, hh - ch);
    inner.lineTo(hw - ch, hh);
    inner.lineTo(-hw, hh);
    inner.lineTo(-hw, -hh);
  } else if (kind === 'modem' || kind === 'ethernet') {
    // Authentic RJ-11 / RJ-45 notched T-latch opening
    const notchW = hw * 0.44;
    const notchH = hh * 0.28;
    inner.moveTo(-hw, -hh);
    inner.lineTo(hw, -hh);
    inner.lineTo(hw, hh - notchH);
    inner.lineTo(notchW, hh - notchH);
    inner.lineTo(notchW, hh);
    inner.lineTo(-notchW, hh);
    inner.lineTo(-notchW, hh - notchH);
    inner.lineTo(-hw, hh - notchH);
    inner.lineTo(-hw, -hh);
  } else {
    // USB clean rounded rectangle
    const r = 0.08;
    inner.moveTo(-hw + r, -hh);
    inner.lineTo(hw - r, -hh);
    inner.quadraticCurveTo(hw, -hh, hw, -hh + r);
    inner.lineTo(hw, hh - r);
    inner.quadraticCurveTo(hw, hh, hw - r, hh);
    inner.lineTo(-hw + r, hh);
    inner.quadraticCurveTo(-hw, hh, -hw, hh - r);
    inner.lineTo(-hw, -hh + r);
    inner.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  }

  // Ensure hole winding is clockwise
  const pts = inner.getPoints(16);
  const hole = new THREE.Path();
  for (let i = pts.length - 1; i >= 0; i--) {
    if (i === pts.length - 1) hole.moveTo(pts[i].x, pts[i].y);
    else hole.lineTo(pts[i].x, pts[i].y);
  }
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2); // outer face at -X, extends inward toward +X
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the right-side CD-ROM tray face (contoured to the exact right-side spline)
 * and the sliding internal tray bed with a molded circular 12 cm disc recess.
 */
export function createRightOpticalTrayGeometries(): {
  trayFaceGeo: THREE.BufferGeometry;
  traySeamGeo: THREE.BufferGeometry;
  trayBedGeo: THREE.BufferGeometry;
} {
  const zSteps = 24;
  const yMin = RIGHT_ODD_BAY.yMin + 0.03;
  const yMax = RIGHT_ODD_BAY.yMax - 0.03;
  const zMin = RIGHT_ODD_BAY.zMin + 0.05;
  const zMax = RIGHT_ODD_BAY.zMax - 0.05;
  const thickness = 0.28;

  // Build contoured curved tray face panel following exact right flank profile
  const buildCurvedPanel = (y0: number, y1: number, xOffset: number, depth: number) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const ptsOut: Array<{ x: number; z: number; nx: number; nz: number }> = [];
    for (let i = 0; i <= zSteps; i++) {
      const z = zMin + (i / zSteps) * (zMax - zMin);
      // Side wall at y≈1.54 sits near scale ~0.996
      const p = findOutlinePointAtZ('right', z, 0.996, 0.996);
      ptsOut.push(p);
    }

    const pushQuad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
    ) => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    };

    for (let i = 0; i < zSteps; i++) {
      const p0 = ptsOut[i];
      const p1 = ptsOut[i + 1];
      const ox0 = p0.x + p0.nx * xOffset;
      const oz0 = p0.z + p0.nz * xOffset;
      const ox1 = p1.x + p1.nx * xOffset;
      const oz1 = p1.z + p1.nz * xOffset;

      const ix0 = ox0 - p0.nx * depth;
      const iz0 = oz0 - p0.nz * depth;
      const ix1 = ox1 - p1.nx * depth;
      const iz1 = oz1 - p1.nz * depth;

      // Outer curved face
      pushQuad([ox0, y0, oz0], [ox0, y1, oz0], [ox1, y1, oz1], [ox1, y0, oz1]);
      // Top bevel cap
      pushQuad([ox0, y1, oz0], [ix0, y1, iz0], [ix1, y1, iz1], [ox1, y1, oz1]);
      // Bottom bevel cap
      pushQuad([ix0, y0, iz0], [ox0, y0, oz0], [ox1, y0, oz1], [ix1, y0, iz1]);
      // Inner face
      pushQuad([ix1, y0, iz1], [ix1, y1, iz1], [ix0, y1, iz0], [ix0, y0, iz0]);
    }
    // End caps
    const f = ptsOut[0];
    const b = ptsOut[zSteps];
    pushQuad(
      [f.x + f.nx * xOffset, y0, f.z + f.nz * xOffset],
      [f.x + f.nx * (xOffset - depth), y0, f.z + f.nz * (xOffset - depth)],
      [f.x + f.nx * (xOffset - depth), y1, f.z + f.nz * (xOffset - depth)],
      [f.x + f.nx * xOffset, y1, f.z + f.nz * xOffset],
    );
    pushQuad(
      [b.x + b.nx * xOffset, y1, b.z + b.nz * xOffset],
      [b.x + b.nx * (xOffset - depth), y1, b.z + b.nz * (xOffset - depth)],
      [b.x + b.nx * (xOffset - depth), y0, b.z + b.nz * (xOffset - depth)],
      [b.x + b.nx * xOffset, y0, b.z + b.nz * xOffset],
    );

    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    raw.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const welded = mergeVertices(raw, 1e-4);
    raw.dispose();
    welded.computeVertexNormals();
    if (welded.index) welded.computeTangents();
    return welded;
  };

  const trayFaceGeo = buildCurvedPanel(yMin, yMax, 0.02, thickness);
  // Subtle dark recessed seam backing rim framing the tray face
  const traySeamGeo = buildCurvedPanel(RIGHT_ODD_BAY.yMin, RIGHT_ODD_BAY.yMax, -0.02, 0.34);

  // Horizontal sliding tray sled contoured to follow the right-flank curve flush behind trayFace
  const midZ = (RIGHT_ODD_BAY.zMin + RIGHT_ODD_BAY.zMax) * 0.5;
  const edgePt = findOutlinePointAtZ('right', midZ, 0.99, 0.99);
  const innerLeftX = edgePt.x - 12.2;
  const bedShape = new THREE.Shape();
  const bedZMin = zMin + 0.08;
  const bedZMax = zMax - 0.08;
  bedShape.moveTo(innerLeftX, bedZMin);
  for (let i = 0; i <= zSteps; i++) {
    const z = bedZMin + (i / zSteps) * (bedZMax - bedZMin);
    const pt = findOutlinePointAtZ('right', z, 0.986, 0.986);
    bedShape.lineTo(pt.x, z);
  }
  bedShape.lineTo(innerLeftX, bedZMax);
  bedShape.lineTo(innerLeftX, bedZMin);

  // Circular 12 cm disc well cutout (r = 5.80 cm)
  const discWell = new THREE.Path();
  discWell.absarc(edgePt.x - 6.35, midZ, 5.80, 0, Math.PI * 2, true);
  bedShape.holes.push(discWell);

  const trayBedGeo = new THREE.ExtrudeGeometry(bedShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 36,
  });
  trayBedGeo.rotateX(Math.PI / 2);
  trayBedGeo.translate(0, 1.44, 0);
  trayBedGeo.computeVertexNormals();

  return { trayFaceGeo, traySeamGeo, trayBedGeo };
}

