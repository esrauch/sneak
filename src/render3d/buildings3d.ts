import * as THREE from 'three';
import {
  buildCelCreaseLines,
  createCelCreaseMaterial,
  createCelStandardMaterial,
  setMaterialCelEnabled,
  updateMaterialCelDayNight,
  updateMaterialCelSnowCover,
} from './celMaterial';
import type { DayNightSample } from './dayNight';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type BuildingFaceKey,
  type MapMarker,
  type TerrainAtlasData,
  type UvRect,
  tileCenterX,
  tileCenterZ,
  worldToLocal,
} from './types';

export interface NookLintelAnchor {
  id: string;
  wx: number;
  wy: number;
  centerX: number;
  lintelY: number;
  frontZ: number;
  allowedBombs: string[];
}

export interface Buildings3DHandle {
  group: THREE.Group;
  nookLintels: NookLintelAnchor[];
  setCelShading(enabled: boolean): void;
  setDayNightSample(sample: DayNightSample): void;
  setSnowCover(snowCover: number): void;
  update(elapsedSec: number): void;
  dispose(): void;
}

type UvMappingMode = 'world' | 'framed';

interface FaceStyle {
  key: BuildingFaceKey;
  mode?: UvMappingMode;
}

interface BoxFaces {
  top: FaceStyle;
  bottom?: FaceStyle | null;
  south: FaceStyle;
  north: FaceStyle;
  east: FaceStyle;
  west: FaceStyle;
}

interface StaticGeomBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
}

interface EmissiveGeomBuilder {
  positions: number[];
  normals: number[];
  uvs0: number[];
  uvs1: number[];
}

const LENS_ANIM_FPS = 2.6;
const BUILDING_SECTOR_SIZE = 64;

function uniformFaces(key: BuildingFaceKey, mode: UvMappingMode = 'world'): BoxFaces {
  const s: FaceStyle = { key, mode };
  return {
    top: s,
    bottom: null,
    south: s,
    north: s,
    east: s,
    west: s,
  };
}

function topSideFaces(
  topKey: BuildingFaceKey,
  sideKey: BuildingFaceKey,
  sideMode: UvMappingMode = 'world',
  includeBottom = false,
): BoxFaces {
  const topStyle: FaceStyle = { key: topKey, mode: 'world' };
  const sideStyle: FaceStyle = { key: sideKey, mode: sideMode };
  return {
    top: topStyle,
    bottom: includeBottom ? topStyle : null,
    south: sideStyle,
    north: sideStyle,
    east: sideStyle,
    west: sideStyle,
  };
}

function pushStaticTri(
  buf: StaticGeomBuilder,
  ax: number,
  ay: number,
  az: number,
  au: number,
  av: number,
  bx: number,
  by: number,
  bz: number,
  bu: number,
  bv: number,
  cx: number,
  cy: number,
  cz: number,
  cu: number,
  cv: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  buf.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  buf.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  buf.uvs.push(au, av, bu, bv, cu, cv);
}

/**
 * Emits a planar rectangle given top-left origin O, right vector R (width), and down vector D (height).
 * By right-hand rule in (X right, Y up, Z viewer), unit(D x R) is the exact outward normal,
 * and TL -> BL -> BR -> TR is counter-clockwise outward.
 * Subdivides into <= 1.0u strips so NearestFilter pixel art never stretches.
 */
function emitPlanarFace(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  style: FaceStyle,
  ox: number,
  oy: number,
  oz: number,
  rx: number,
  ry: number,
  rz: number,
  dx: number,
  dy: number,
  dz: number,
): void {
  const width = Math.hypot(rx, ry, rz);
  const height = Math.hypot(dx, dy, dz);
  if (width <= 1e-5 || height <= 1e-5) {
    return;
  }

  // Outward normal = normalize(D x R)
  let nx = dy * rz - dz * ry;
  let ny = dz * rx - dx * rz;
  let nz = dx * ry - dy * rx;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  const uv = atlas.resolveBuildingUv(style.key);
  const uSpan = uv.u1 - uv.u0;
  const vSpan = uv.v1 - uv.v0;
  const mode = style.mode ?? 'world';

  if (mode === 'framed') {
    const cols = Math.max(1, Math.round(width));
    const rows = Math.max(1, Math.round(height));
    for (let r = 0; r < rows; r++) {
      const tf0 = r / rows;
      const tf1 = (r + 1) / rows;
      for (let c = 0; c < cols; c++) {
        const sf0 = c / cols;
        const sf1 = (c + 1) / cols;

        const tlx = ox + rx * sf0 + dx * tf0;
        const tly = oy + ry * sf0 + dy * tf0;
        const tlz = oz + rz * sf0 + dz * tf0;

        const blx = ox + rx * sf0 + dx * tf1;
        const bly = oy + ry * sf0 + dy * tf1;
        const blz = oz + rz * sf0 + dz * tf1;

        const brx = ox + rx * sf1 + dx * tf1;
        const bry = oy + ry * sf1 + dy * tf1;
        const brz = oz + rz * sf1 + dz * tf1;

        const trx = ox + rx * sf1 + dx * tf0;
        const tryPos = oy + ry * sf1 + dy * tf0;
        const trz = oz + rz * sf1 + dz * tf0;

        pushStaticTri(
          buf,
          tlx,
          tly,
          tlz,
          uv.u0,
          uv.v0,
          blx,
          bly,
          blz,
          uv.u0,
          uv.v1,
          brx,
          bry,
          brz,
          uv.u1,
          uv.v1,
          nx,
          ny,
          nz,
        );
        pushStaticTri(
          buf,
          tlx,
          tly,
          tlz,
          uv.u0,
          uv.v0,
          brx,
          bry,
          brz,
          uv.u1,
          uv.v1,
          trx,
          tryPos,
          trz,
          uv.u1,
          uv.v0,
          nx,
          ny,
          nz,
        );
      }
    }
    return;
  }

  // 'world' mode: exact 1.0 world-unit pixel density (16 texels per unit), cropping fractional strips cleanly
  const cols = Math.max(1, Math.ceil(width - 1e-4));
  const rows = Math.max(1, Math.ceil(height - 1e-4));
  const ux = rx / width;
  const uy = ry / width;
  const uz = rz / width;
  const vx = dx / height;
  const vy = dy / height;
  const vz = dz / height;

  for (let r = 0; r < rows; r++) {
    const d0 = r * 1.0;
    const d1 = Math.min(height, d0 + 1.0);
    const subH = d1 - d0;
    if (subH <= 1e-5) continue;
    const v0 = uv.v0;
    const v1 = uv.v0 + vSpan * Math.min(1, subH);

    for (let c = 0; c < cols; c++) {
      const w0 = c * 1.0;
      const w1 = Math.min(width, w0 + 1.0);
      const subW = w1 - w0;
      if (subW <= 1e-5) continue;
      const u0 = uv.u0;
      const u1 = uv.u0 + uSpan * Math.min(1, subW);

      const tlx = ox + ux * w0 + vx * d0;
      const tly = oy + uy * w0 + vy * d0;
      const tlz = oz + uz * w0 + vz * d0;

      const blx = ox + ux * w0 + vx * d1;
      const bly = oy + uy * w0 + vy * d1;
      const blz = oz + uz * w0 + vz * d1;

      const brx = ox + ux * w1 + vx * d1;
      const bry = oy + uy * w1 + vy * d1;
      const brz = oz + uz * w1 + vz * d1;

      const trx = ox + ux * w1 + vx * d0;
      const tryPos = oy + uy * w1 + vy * d0;
      const trz = oz + uz * w1 + vz * d0;

      pushStaticTri(
        buf,
        tlx,
        tly,
        tlz,
        u0,
        v0,
        blx,
        bly,
        blz,
        u0,
        v1,
        brx,
        bry,
        brz,
        u1,
        v1,
        nx,
        ny,
        nz,
      );
      pushStaticTri(
        buf,
        tlx,
        tly,
        tlz,
        u0,
        v0,
        brx,
        bry,
        brz,
        u1,
        v1,
        trx,
        tryPos,
        trz,
        u1,
        v0,
        nx,
        ny,
        nz,
      );
    }
  }
}

function emitEmissiveQuad(
  ebuf: EmissiveGeomBuilder,
  uv0: UvRect,
  uv1: UvRect,
  ox: number,
  oy: number,
  oz: number,
  rx: number,
  ry: number,
  rz: number,
  dx: number,
  dy: number,
  dz: number,
): void {
  let nx = dy * rz - dz * ry;
  let ny = dz * rx - dx * rz;
  let nz = dx * ry - dy * rx;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  const tlx = ox;
  const tly = oy;
  const tlz = oz;
  const blx = ox + dx;
  const bly = oy + dy;
  const blz = oz + dz;
  const brx = ox + rx + dx;
  const bry = oy + ry + dy;
  const brz = oz + rz + dz;
  const trx = ox + rx;
  const tryPos = oy + ry;
  const trz = oz + rz;

  ebuf.positions.push(
    tlx,
    tly,
    tlz,
    blx,
    bly,
    blz,
    brx,
    bry,
    brz,
    tlx,
    tly,
    tlz,
    brx,
    bry,
    brz,
    trx,
    tryPos,
    trz,
  );
  for (let i = 0; i < 6; i++) {
    ebuf.normals.push(nx, ny, nz);
  }
  ebuf.uvs0.push(
    uv0.u0,
    uv0.v0,
    uv0.u0,
    uv0.v1,
    uv0.u1,
    uv0.v1,
    uv0.u0,
    uv0.v0,
    uv0.u1,
    uv0.v1,
    uv0.u1,
    uv0.v0,
  );
  ebuf.uvs1.push(
    uv1.u0,
    uv1.v0,
    uv1.u0,
    uv1.v1,
    uv1.u1,
    uv1.v1,
    uv1.u0,
    uv1.v0,
    uv1.u1,
    uv1.v1,
    uv1.u1,
    uv1.v0,
  );
}

/**
 * Axis-aligned 3D block spanning [x0..x1], [y0..y1], [z0..z1].
 */
function addAxisBox(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  faces: BoxFaces,
): void {
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  if (w <= 1e-5 || h <= 1e-5 || d <= 1e-5) {
    return;
  }

  // Top (+Y)
  emitPlanarFace(buf, atlas, faces.top, x0, y1, z0, w, 0, 0, 0, 0, d);
  // Bottom (-Y)
  if (faces.bottom) {
    emitPlanarFace(buf, atlas, faces.bottom, x0, y0, z1, w, 0, 0, 0, 0, -d);
  }
  // South (+Z)
  emitPlanarFace(buf, atlas, faces.south, x0, y1, z1, w, 0, 0, 0, -h, 0);
  // North (-Z)
  emitPlanarFace(buf, atlas, faces.north, x1, y1, z0, -w, 0, 0, 0, -h, 0);
  // East (+X)
  emitPlanarFace(buf, atlas, faces.east, x1, y1, z1, 0, 0, -d, 0, -h, 0);
  // West (-X)
  emitPlanarFace(buf, atlas, faces.west, x0, y1, z0, 0, 0, d, 0, -h, 0);
}

const _rotMat = new THREE.Matrix4();
const _vO = new THREE.Vector3();
const _vR = new THREE.Vector3();
const _vD = new THREE.Vector3();

/**
 * Arbitrarily oriented 3D block centered at (cx, cy, cz) with local dimensions (sizeX, sizeY, sizeZ)
 * rotated by Euler (rotX, rotY, rotZ) in 'YXZ' order.
 */
function addOrientedBox(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  cy: number,
  cz: number,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  rotX: number,
  rotY: number,
  rotZ: number,
  faces: BoxFaces,
): void {
  if (sizeX <= 1e-5 || sizeY <= 1e-5 || sizeZ <= 1e-5) {
    return;
  }
  const hx = sizeX * 0.5;
  const hy = sizeY * 0.5;
  const hz = sizeZ * 0.5;

  _rotMat.makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ'));

  const emitLocal = (
    style: FaceStyle,
    lox: number,
    loy: number,
    loz: number,
    lrx: number,
    lry: number,
    lrz: number,
    ldx: number,
    ldy: number,
    ldz: number,
  ): void => {
    _vO.set(lox, loy, loz).applyMatrix4(_rotMat);
    _vR.set(lrx, lry, lrz).applyMatrix4(_rotMat);
    _vD.set(ldx, ldy, ldz).applyMatrix4(_rotMat);
    emitPlanarFace(
      buf,
      atlas,
      style,
      cx + _vO.x,
      cy + _vO.y,
      cz + _vO.z,
      _vR.x,
      _vR.y,
      _vR.z,
      _vD.x,
      _vD.y,
      _vD.z,
    );
  };

  emitLocal(faces.top, -hx, hy, -hz, sizeX, 0, 0, 0, 0, sizeZ);
  if (faces.bottom) {
    emitLocal(faces.bottom, -hx, -hy, hz, sizeX, 0, 0, 0, 0, -sizeZ);
  }
  emitLocal(faces.south, -hx, hy, hz, sizeX, 0, 0, 0, -sizeY, 0);
  emitLocal(faces.north, hx, hy, -hz, -sizeX, 0, 0, 0, -sizeY, 0);
  emitLocal(faces.east, hx, hy, hz, 0, 0, -sizeZ, 0, -sizeY, 0);
  emitLocal(faces.west, -hx, hy, -hz, 0, 0, sizeZ, 0, -sizeY, 0);
}

/**
 * Emits a solid 3D pitched gable roof (front & back triangular stone/wood gable walls,
 * thick angled West & East roof slope slabs with overhanging eaves, and a 3D ridge cap beam).
 * Ridge runs North-South along Z so gable pediments face South (+Z) and North (-Z).
 */
function addGableRoofNS(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  cz: number,
  yBase: number,
  yPeak: number,
  gableWidthX: number,
  gableDepthZ: number,
  eaveOverhangX: number,
  eaveOverhangZ: number,
  slopeKey: BuildingFaceKey,
  ridgeKey: BuildingFaceKey,
  gableWallKey: BuildingFaceKey,
): void {
  const halfW = gableWidthX * 0.5;
  const halfD = gableDepthZ * 0.5;
  const rise = yPeak - yBase;
  if (rise <= 0.02 || halfW <= 0.02) {
    return;
  }

  // 1. South (+Z) & North (-Z) triangular gable tympanums
  const gableUv = atlas.resolveBuildingUv(gableWallKey);
  const uMid = (gableUv.u0 + gableUv.u1) * 0.5;
  const zS = cz + halfD;
  const zN = cz - halfD;

  // South (+Z): Peak -> BL -> BR is CCW from +Z
  pushStaticTri(
    buf,
    cx,
    yPeak,
    zS,
    uMid,
    gableUv.v0,
    cx - halfW,
    yBase,
    zS,
    gableUv.u0,
    gableUv.v1,
    cx + halfW,
    yBase,
    zS,
    gableUv.u1,
    gableUv.v1,
    0,
    0,
    1,
  );
  // North (-Z): Peak -> BR_N (East) -> BL_N (West) is CCW from -Z
  pushStaticTri(
    buf,
    cx,
    yPeak,
    zN,
    uMid,
    gableUv.v0,
    cx + halfW,
    yBase,
    zN,
    gableUv.u0,
    gableUv.v1,
    cx - halfW,
    yBase,
    zN,
    gableUv.u1,
    gableUv.v1,
    0,
    0,
    -1,
  );

  // 2. Thick 3D sloped roof slabs (West & East)
  // Note: top face of West slab must have v0 at ridge (East edge) and v1 at eaves (West edge)
  const runX = halfW + eaveOverhangX;
  const dropY = rise * (runX / halfW);
  const slopeLen = Math.hypot(runX, dropY);
  const roofDepth = gableDepthZ + eaveOverhangZ * 2;
  const slabThick = 0.12;
  const angle = Math.atan2(dropY, runX);

  const slopeFaces: BoxFaces = {
    top: { key: slopeKey, mode: 'world' },
    bottom: { key: 'timber_beam', mode: 'world' },
    south: { key: ridgeKey, mode: 'world' },
    north: { key: ridgeKey, mode: 'world' },
    east: { key: ridgeKey, mode: 'world' },
    west: { key: ridgeKey, mode: 'world' },
  };

  // West slope: tilted +angle around Z (left/West side drops, right/East side rises to peak)
  const midWestX = cx - runX * 0.5;
  const midSlopeY = yPeak - dropY * 0.5;
  addOrientedBox(
    buf,
    atlas,
    midWestX,
    midSlopeY,
    cz,
    slopeLen,
    slabThick,
    roofDepth,
    0,
    0,
    angle,
    slopeFaces,
  );

  // East slope: tilted -angle around Z (right/East side drops, left/West side rises to peak)
  const midEastX = cx + runX * 0.5;
  addOrientedBox(
    buf,
    atlas,
    midEastX,
    midSlopeY,
    cz,
    slopeLen,
    slabThick,
    roofDepth,
    0,
    0,
    -angle,
    slopeFaces,
  );

  // 3. Central 3D ridge cap beam running N-S along the peak
  addAxisBox(
    buf,
    atlas,
    cx - 0.17,
    cx + 0.17,
    yPeak - 0.04,
    yPeak + 0.14,
    cz - roofDepth * 0.5 - 0.03,
    cz + roofDepth * 0.5 + 0.03,
    topSideFaces(ridgeKey, ridgeKey, 'world', true),
  );
}

/**
 * Emits a glowing 3D hanging/mounted lantern box (static iron cap & base + 4 glowing glass panes).
 */
function addGlowingLantern(
  buf: StaticGeomBuilder,
  ebuf: EmissiveGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
  halfW = 0.14,
  paneH = 0.26,
): void {
  const frameFaces = uniformFaces('mirror_frame_brass', 'framed');
  // Bottom tray
  addAxisBox(
    buf,
    atlas,
    cx - halfW - 0.02,
    cx + halfW + 0.02,
    baseY,
    baseY + 0.05,
    cz - halfW - 0.02,
    cz + halfW + 0.02,
    frameFaces,
  );
  // Top cap + ring finial
  const capY0 = baseY + 0.05 + paneH;
  addAxisBox(
    buf,
    atlas,
    cx - halfW - 0.04,
    cx + halfW + 0.04,
    capY0,
    capY0 + 0.07,
    cz - halfW - 0.04,
    cz + halfW + 0.04,
    topSideFaces('shrine_roof_top', 'timber_beam', 'framed', true),
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.06,
    cx + 0.06,
    capY0 + 0.07,
    capY0 + 0.14,
    cz - 0.06,
    cz + 0.06,
    frameFaces,
  );

  // 4 glowing panes in emissiveMesh
  const glowUv = atlas.resolveBuildingUv('lantern_glow');
  const y0 = baseY + 0.05;
  const y1 = y0 + paneH;
  const w = halfW * 2;
  // South (+Z)
  emitEmissiveQuad(ebuf, glowUv, glowUv, cx - halfW, y1, cz + halfW, w, 0, 0, 0, -paneH, 0);
  // North (-Z)
  emitEmissiveQuad(ebuf, glowUv, glowUv, cx + halfW, y1, cz - halfW, -w, 0, 0, 0, -paneH, 0);
  // East (+X)
  emitEmissiveQuad(ebuf, glowUv, glowUv, cx + halfW, y1, cz + halfW, 0, 0, -w, 0, -paneH, 0);
  // West (-X)
  emitEmissiveQuad(ebuf, glowUv, glowUv, cx - halfW, y1, cz - halfW, 0, 0, w, 0, -paneH, 0);
}

/**
 * 1. ▲1 The Old Oak Watchtower (`lookout`, wx=90, wy=562)
 */
function buildOldOakWatchtower(
  buf: StaticGeomBuilder,
  ebuf: EmissiveGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
): void {
  const plinthFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const barkFaces = topSideFaces('oak_bark_top', 'oak_bark_wall', 'world', false);
  const beamFaces = topSideFaces('oak_bark_top', 'timber_beam', 'framed', true);
  const deckFaces = topSideFaces('balcony_deck', 'timber_beam', 'world', true);
  const railFaces = uniformFaces('fence_rail', 'world');
  const recessStyle: FaceStyle = { key: 'dark_recess', mode: 'framed' };

  // Stepped cruciform/octagonal stone & root plinth (~3.4 x 3.4 footprint)
  addAxisBox(
    buf,
    atlas,
    cx - 1.7,
    cx + 1.7,
    baseY - 0.14,
    baseY + 0.18,
    cz - 1.3,
    cz + 1.3,
    plinthFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 1.3,
    cx + 1.3,
    baseY - 0.14,
    baseY + 0.18,
    cz - 1.7,
    cz + 1.7,
    plinthFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 1.42,
    cx + 1.42,
    baseY + 0.18,
    baseY + 0.35,
    cz - 1.42,
    cz + 1.42,
    plinthFaces,
  );

  // Welcoming South stone threshold steps
  addAxisBox(
    buf,
    atlas,
    cx - 0.72,
    cx + 0.72,
    baseY - 0.1,
    baseY + 0.12,
    cz + 1.42,
    cz + 1.78,
    plinthFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.62,
    cx + 0.62,
    baseY + 0.12,
    baseY + 0.25,
    cz + 1.25,
    cz + 1.56,
    plinthFaces,
  );

  // Flared ancient-oak root buttresses on all 4 corners
  const rootOffsets: ReadonlyArray<readonly [number, number]> = [
    [-1.22, -1.22],
    [1.22, -1.22],
    [-1.22, 1.22],
    [1.22, 1.22],
  ];
  for (let i = 0; i < rootOffsets.length; i++) {
    const [rx, rz] = rootOffsets[i];
    addAxisBox(
      buf,
      atlas,
      cx + rx - 0.24,
      cx + rx + 0.24,
      baseY + 0.28,
      baseY + 0.92,
      cz + rz - 0.24,
      cz + rz + 0.24,
      barkFaces,
    );
  }

  // Thick hollow 3D ancient-oak tower trunk (2.4 x 2.25 x 2.4, y = 0.35..2.60)
  // Built as U-shaped solid walls + South left/right jamb piers + upper header so the South archway
  // has a genuine 0.75u-deep 3D interior recess (z = cz + 0.45 .. cz + 1.20)!
  const trunkY0 = baseY + 0.35;
  const trunkY1 = baseY + 2.6;
  const doorHalfW = 0.48;
  const doorTopY = baseY + 1.88;
  const recessBackZ = cz + 0.48;

  // Back/core oak mass behind doorway recess (z: cz - 1.20 .. cz + 0.48)
  addAxisBox(buf, atlas, cx - 1.2, cx + 1.2, trunkY0, trunkY1, cz - 1.2, recessBackZ, barkFaces);
  // South-West jamb pier (x: cx - 1.20 .. cx - 0.48, z: recessBackZ .. cz + 1.20)
  addAxisBox(
    buf,
    atlas,
    cx - 1.2,
    cx - doorHalfW,
    trunkY0,
    trunkY1,
    recessBackZ,
    cz + 1.2,
    barkFaces,
  );
  // South-East jamb pier (x: cx + 0.48 .. cx + 1.20, z: recessBackZ .. cz + 1.20)
  addAxisBox(
    buf,
    atlas,
    cx + doorHalfW,
    cx + 1.2,
    trunkY0,
    trunkY1,
    recessBackZ,
    cz + 1.2,
    barkFaces,
  );
  // Upper oak trunk wall above doorway lintel
  addAxisBox(
    buf,
    atlas,
    cx - doorHalfW,
    cx + doorHalfW,
    doorTopY + 0.22,
    trunkY1,
    recessBackZ,
    cz + 1.2,
    barkFaces,
  );

  // Recessed dark interior back wall + doorway timber frame & architrave lintel
  emitPlanarFace(
    buf,
    atlas,
    recessStyle,
    cx - doorHalfW,
    doorTopY,
    recessBackZ + 0.01,
    doorHalfW * 2,
    0,
    0,
    0,
    -(doorTopY - trunkY0),
    0,
  );
  // Jamb timber posts & overhanging carved doorway lintel
  addAxisBox(
    buf,
    atlas,
    cx - doorHalfW - 0.14,
    cx - doorHalfW + 0.04,
    trunkY0,
    doorTopY,
    cz + 1.06,
    cz + 1.28,
    beamFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + doorHalfW - 0.04,
    cx + doorHalfW + 0.14,
    trunkY0,
    doorTopY,
    cz + 1.06,
    cz + 1.28,
    beamFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - doorHalfW - 0.24,
    cx + doorHalfW + 0.24,
    doorTopY,
    doorTopY + 0.24,
    recessBackZ,
    cz + 1.32,
    beamFaces,
  );

  // 4 corner timber_beam posts framing the oak trunk + mid-wall timber girts
  const cornerSigns: ReadonlyArray<readonly [number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (let i = 0; i < cornerSigns.length; i++) {
    const [sx, sz] = cornerSigns[i];
    const px = cx + sx * 1.16;
    const pz = cz + sz * 1.16;
    addAxisBox(buf, atlas, px - 0.14, px + 0.14, trunkY0, trunkY1, pz - 0.14, pz + 0.14, beamFaces);
  }
  addAxisBox(
    buf,
    atlas,
    cx - 1.26,
    cx + 1.26,
    baseY + 1.48,
    baseY + 1.66,
    cz - 1.26,
    cz - 1.14,
    beamFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 1.26,
    cx - 1.14,
    baseY + 1.48,
    baseY + 1.66,
    cz - 1.2,
    cz + 1.2,
    beamFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + 1.14,
    cx + 1.26,
    baseY + 1.48,
    baseY + 1.66,
    cz - 1.2,
    cz + 1.2,
    beamFaces,
  );

  // Overhanging 3D timber lookout gallery at y = 2.60..2.85 (3.3 x 0.25 x 3.3 balcony_deck)
  const deckY0 = baseY + 2.6;
  const deckY1 = baseY + 2.85;
  addAxisBox(buf, atlas, cx - 1.65, cx + 1.65, deckY0, deckY1, cz - 1.65, cz + 1.65, deckFaces);

  // 8 carved timber corbel brackets supporting the overhanging gallery
  const corbelCoords = [-0.85, 0.85];
  for (let i = 0; i < corbelCoords.length; i++) {
    const off = corbelCoords[i];
    // South & North brackets
    addAxisBox(
      buf,
      atlas,
      cx + off - 0.1,
      cx + off + 0.1,
      deckY0 - 0.28,
      deckY0,
      cz + 1.18,
      cz + 1.56,
      beamFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx + off - 0.1,
      cx + off + 0.1,
      deckY0 - 0.28,
      deckY0,
      cz - 1.56,
      cz - 1.18,
      beamFaces,
    );
    // West & East brackets
    addAxisBox(
      buf,
      atlas,
      cx - 1.56,
      cx - 1.18,
      deckY0 - 0.28,
      deckY0,
      cz + off - 0.1,
      cz + off + 0.1,
      beamFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx + 1.18,
      cx + 1.56,
      deckY0 - 0.28,
      deckY0,
      cz + off - 0.1,
      cz + off + 0.1,
      beamFaces,
    );
  }

  // Upper watchhouse cabin core on deck + 4 corner gallery posts rising to y = 3.90
  const postTopY = baseY + 3.9;
  addAxisBox(
    buf,
    atlas,
    cx - 0.82,
    cx + 0.82,
    deckY1,
    postTopY - 0.05,
    cz - 0.82,
    cz + 0.82,
    barkFaces,
  );
  // Shuttered lookout window recesses on S/E/W of upper watchhouse
  addAxisBox(
    buf,
    atlas,
    cx - 0.34,
    cx + 0.34,
    deckY1 + 0.28,
    deckY1 + 0.72,
    cz + 0.78,
    cz + 0.88,
    uniformFaces('studded_door', 'framed'),
  );

  for (let i = 0; i < cornerSigns.length; i++) {
    const [sx, sz] = cornerSigns[i];
    const px = cx + sx * 1.5;
    const pz = cz + sz * 1.5;
    addAxisBox(buf, atlas, px - 0.12, px + 0.12, deckY1, postTopY, pz - 0.12, pz + 0.12, beamFaces);
  }

  // 3D wooden perimeter handrails (fence_rail boxes on N/S/E/W around y = 3.25 + mid-rails & balusters)
  const railTop0 = baseY + 3.22;
  const railTop1 = baseY + 3.34;
  const railLow0 = baseY + 2.98;
  const railLow1 = baseY + 3.08;
  // North, West, East full rails; South split slightly with central lookout post accents
  addAxisBox(buf, atlas, cx - 1.5, cx + 1.5, railTop0, railTop1, cz - 1.56, cz - 1.44, railFaces);
  addAxisBox(buf, atlas, cx - 1.5, cx + 1.5, railLow0, railLow1, cz - 1.55, cz - 1.45, railFaces);
  addAxisBox(buf, atlas, cx - 1.5, cx + 1.5, railTop0, railTop1, cz + 1.44, cz + 1.56, railFaces);
  addAxisBox(buf, atlas, cx - 1.5, cx + 1.5, railLow0, railLow1, cz + 1.45, cz + 1.55, railFaces);
  addAxisBox(buf, atlas, cx - 1.56, cx - 1.44, railTop0, railTop1, cz - 1.5, cz + 1.5, railFaces);
  addAxisBox(buf, atlas, cx - 1.55, cx - 1.45, railLow0, railLow1, cz - 1.5, cz + 1.5, railFaces);
  addAxisBox(buf, atlas, cx + 1.44, cx + 1.56, railTop0, railTop1, cz - 1.5, cz + 1.5, railFaces);
  addAxisBox(buf, atlas, cx + 1.45, cx + 1.55, railLow0, railLow1, cz - 1.5, cz + 1.5, railFaces);

  // Intermediate vertical railing balusters
  const balusterOffsets = [-0.52, 0.52];
  for (let i = 0; i < balusterOffsets.length; i++) {
    const bo = balusterOffsets[i];
    addAxisBox(
      buf,
      atlas,
      cx + bo - 0.06,
      cx + bo + 0.06,
      deckY1,
      railTop1,
      cz + 1.45,
      cz + 1.55,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx + bo - 0.06,
      cx + bo + 0.06,
      deckY1,
      railTop1,
      cz - 1.55,
      cz - 1.45,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 1.55,
      cx - 1.45,
      deckY1,
      railTop1,
      cz + bo - 0.06,
      cz + bo + 0.06,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx + 1.45,
      cx + 1.55,
      deckY1,
      railTop1,
      cz + bo - 0.06,
      cz + bo + 0.06,
      railFaces,
    );
  }

  // 3D hanging lantern box on the South-East post arm (y ~ 2.4)
  addAxisBox(
    buf,
    atlas,
    cx + 1.5,
    cx + 1.92,
    baseY + 2.74,
    baseY + 2.86,
    cz + 1.42,
    cz + 1.56,
    beamFaces,
  );
  addGlowingLantern(buf, ebuf, atlas, cx + 1.82, baseY + 2.3, cz + 1.49, 0.15, 0.3);

  // Crowned by a tiered 3D blocky woodland roof/canopy (3 stacked stepped shingle + mossy blocks peaking at y = 4.95)
  const tier1Faces = topSideFaces('hidden_moss_roof', 'wood_shingle_slope', 'world', true);
  const tier2Faces = topSideFaces('hidden_moss_roof', 'hidden_moss_roof', 'world', true);
  addAxisBox(
    buf,
    atlas,
    cx - 1.78,
    cx + 1.78,
    baseY + 3.86,
    baseY + 4.26,
    cz - 1.78,
    cz + 1.78,
    tier1Faces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 1.28,
    cx + 1.28,
    baseY + 4.26,
    baseY + 4.64,
    cz - 1.28,
    cz + 1.28,
    tier2Faces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.74,
    cx + 0.74,
    baseY + 4.64,
    baseY + 4.95,
    cz - 0.74,
    cz + 0.74,
    tier2Faces,
  );
  // Carved timber finial spire at peak
  addAxisBox(
    buf,
    atlas,
    cx - 0.14,
    cx + 0.14,
    baseY + 4.95,
    baseY + 5.26,
    cz - 0.14,
    cz + 0.14,
    beamFaces,
  );
}

/**
 * 2. ★1 The Briar Owl Dam (`dam`, wx=154, wy=594)
 */
function buildBriarOwlDam(
  buf: StaticGeomBuilder,
  ebuf: EmissiveGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
): void {
  const masonryFaces = topSideFaces('dam_parapet', 'dam_masonry', 'world', false);
  const parapetFaces = topSideFaces('dam_parapet', 'dam_parapet', 'world', true);
  const mossFaces = topSideFaces('hidden_moss_roof', 'hidden_moss_roof', 'world', false);
  const plinthFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const brassFaces = uniformFaces('mirror_frame_brass', 'framed');
  const recessStyle: FaceStyle = { key: 'dark_recess', mode: 'framed' };

  const riverFloorY = baseY - 0.56;

  // Left & right projecting 3D stone buttress towers (~3.8 wide on X, 2.4 deep on Z)
  const towerCentersX = [cx - 1.4, cx + 1.4];
  for (let i = 0; i < towerCentersX.length; i++) {
    const tx = towerCentersX[i];
    // Stepped submerged plinth footing
    addAxisBox(
      buf,
      atlas,
      tx - 0.58,
      tx + 0.58,
      riverFloorY,
      baseY + 0.25,
      cz - 1.2,
      cz + 1.2,
      plinthFaces,
    );
    // Main buttress tower shaft (1.0 x 2.9 x 2.2)
    addAxisBox(
      buf,
      atlas,
      tx - 0.5,
      tx + 0.5,
      baseY + 0.25,
      baseY + 2.9,
      cz - 1.1,
      cz + 1.1,
      masonryFaces,
    );
    // Front battered stone buttress spur
    addAxisBox(
      buf,
      atlas,
      tx - 0.34,
      tx + 0.34,
      riverFloorY,
      baseY + 1.45,
      cz + 1.1,
      cz + 1.32,
      masonryFaces,
    );
    // Overhanging dam_parapet coping slab
    addAxisBox(
      buf,
      atlas,
      tx - 0.58,
      tx + 0.58,
      baseY + 2.9,
      baseY + 3.12,
      cz - 1.18,
      cz + 1.18,
      parapetFaces,
    );
    // Small hidden_moss_roof moss cushion on tower crown
    addAxisBox(
      buf,
      atlas,
      tx - 0.42,
      tx + 0.42,
      baseY + 3.12,
      baseY + 3.25,
      cz - 0.88,
      cz + 0.88,
      mossFaces,
    );
  }

  // Central stepped weir wall (1.8 x 2.4 x 1.8) bridging a true 3D recessed iron-portcullis sluice tunnel
  // Sluice opening spans x: [cx - 0.58 .. cx + 0.58], y: [riverFloorY .. baseY + 1.42]
  const sluiceHalfW = 0.58;
  const sluiceTopY = baseY + 1.42;
  const pierFrontZ = cz + 1.05;
  const portcullisZ = cz + 0.68; // 0.37u recessed back from front piers!
  const recessZ = cz + 0.32;

  // Weir side cheeks flanking sluice opening
  addAxisBox(
    buf,
    atlas,
    cx - 0.9,
    cx - sluiceHalfW,
    riverFloorY,
    baseY + 2.38,
    cz - 0.92,
    pierFrontZ,
    masonryFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + sluiceHalfW,
    cx + 0.9,
    riverFloorY,
    baseY + 2.38,
    cz - 0.92,
    pierFrontZ,
    masonryFaces,
  );
  // Solid backing weir wall behind tunnel recess
  addAxisBox(
    buf,
    atlas,
    cx - sluiceHalfW,
    cx + sluiceHalfW,
    riverFloorY,
    baseY + 2.38,
    cz - 0.92,
    recessZ,
    masonryFaces,
  );
  // Submerged spillway apron sill
  addAxisBox(
    buf,
    atlas,
    cx - 0.9,
    cx + 0.9,
    riverFloorY,
    baseY - 0.16,
    recessZ,
    cz + 1.24,
    plinthFaces,
  );

  // Recessed 3D dark_recess interior back plane + iron_portcullis sluice gate slab
  emitPlanarFace(
    buf,
    atlas,
    recessStyle,
    cx - sluiceHalfW,
    sluiceTopY,
    recessZ + 0.01,
    sluiceHalfW * 2,
    0,
    0,
    0,
    -(sluiceTopY - (baseY - 0.16)),
    0,
  );
  addAxisBox(
    buf,
    atlas,
    cx - sluiceHalfW,
    cx + sluiceHalfW,
    baseY - 0.16,
    sluiceTopY,
    portcullisZ - 0.08,
    portcullisZ + 0.06,
    uniformFaces('iron_portcullis', 'framed'),
  );

  // Heavy sluice lintel band & upper stepped weir wall + parapet walkway
  addAxisBox(
    buf,
    atlas,
    cx - 0.92,
    cx + 0.92,
    sluiceTopY,
    sluiceTopY + 0.34,
    cz - 0.94,
    pierFrontZ + 0.06,
    topSideFaces('dam_parapet', 'shrine_lintel', 'framed', true),
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.9,
    cx + 0.9,
    sluiceTopY + 0.34,
    baseY + 2.38,
    cz - 0.9,
    cz + 0.92,
    masonryFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.95,
    cx + 0.95,
    baseY + 2.38,
    baseY + 2.54,
    cz - 0.98,
    cz + 1.0,
    parapetFaces,
  );

  // Sculpted 3D Owl-Crest Pediment rising at top-center (y = 2.54..3.38)
  const owlFaces: BoxFaces = {
    top: { key: 'dam_parapet', mode: 'world' },
    bottom: null,
    south: { key: 'owl_relief_stone', mode: 'framed' },
    north: { key: 'owl_relief_stone', mode: 'framed' },
    east: { key: 'dam_masonry', mode: 'world' },
    west: { key: 'dam_masonry', mode: 'world' },
  };
  addAxisBox(
    buf,
    atlas,
    cx - 0.68,
    cx + 0.68,
    baseY + 2.54,
    baseY + 3.34,
    cz - 0.52,
    cz + 0.58,
    owlFaces,
  );

  // Left & right stepped horned-ear stone plume blocks
  addAxisBox(
    buf,
    atlas,
    cx - 0.78,
    cx - 0.38,
    baseY + 3.24,
    baseY + 3.58,
    cz - 0.38,
    cz + 0.48,
    parapetFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + 0.38,
    cx + 0.78,
    baseY + 3.24,
    baseY + 3.58,
    cz - 0.38,
    cz + 0.48,
    parapetFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.84,
    cx - 0.52,
    baseY + 3.58,
    baseY + 3.78,
    cz - 0.24,
    cz + 0.36,
    parapetFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + 0.52,
    cx + 0.84,
    baseY + 3.58,
    baseY + 3.78,
    cz - 0.24,
    cz + 0.36,
    parapetFaces,
  );

  // Projecting 3D bronze/gold Sunbeam lens block on South & Top using animated brass_lens_0 / brass_lens_1
  const lensX0 = cx - 0.34;
  const lensX1 = cx + 0.34;
  const lensY0 = baseY + 2.66;
  const lensY1 = baseY + 3.26;
  const lensZ0 = cz + 0.52;
  const lensZ1 = cz + 0.82;
  addAxisBox(buf, atlas, lensX0, lensX1, lensY0, lensY1, lensZ0, lensZ1, brassFaces);

  const lensUv0 = atlas.resolveBuildingUv('brass_lens_0');
  const lensUv1 = atlas.resolveBuildingUv('brass_lens_1');
  // South glowing bullseye lens face (+Z)
  emitEmissiveQuad(
    ebuf,
    lensUv0,
    lensUv1,
    lensX0 + 0.05,
    lensY1 - 0.05,
    lensZ1 + 0.012,
    lensX1 - lensX0 - 0.1,
    0,
    0,
    0,
    -(lensY1 - lensY0 - 0.1),
    0,
  );
  // Top glowing bullseye lens face (+Y) visible clearly from 60-degree camera
  emitEmissiveQuad(
    ebuf,
    lensUv0,
    lensUv1,
    lensX0 + 0.06,
    lensY1 + 0.012,
    lensZ0 + 0.04,
    lensX1 - lensX0 - 0.12,
    0,
    0,
    0,
    0,
    lensZ1 - lensZ0 - 0.08,
  );
  // North receptor bezel at laser height (y = baseY + 0.65) where Sunbeam relay hits the dam from North
  addAxisBox(
    buf,
    atlas,
    cx - 0.26,
    cx + 0.26,
    baseY + 0.42,
    baseY + 0.92,
    cz - 1.04,
    cz - 0.88,
    brassFaces,
  );
  emitEmissiveQuad(
    ebuf,
    lensUv0,
    lensUv1,
    cx + 0.2,
    baseY + 0.86,
    cz - 1.05,
    -0.4,
    0,
    0,
    0,
    -0.38,
    0,
  );
}

/**
 * 3. All 10 Nook Shrine Gatehouses (`nook`, `twin_nook`, `hidden_nook`: T01-T09, T15)
 */
function buildNookShrineGatehouse(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  marker: MapMarker,
  cx: number,
  baseY: number,
  cz: number,
): NookLintelAnchor {
  const isTwin = marker.kind === 'twin_nook';
  const isHidden = marker.kind === 'hidden_nook';

  const plinthFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const wallFaces = topSideFaces('shrine_plinth', 'shrine_wall', 'world', false);
  const leftJambFaces = isTwin
    ? topSideFaces('shrine_plinth', 'twin_jade_pillar', 'framed', false)
    : wallFaces;
  const rightJambFaces = isTwin
    ? topSideFaces('shrine_plinth', 'twin_gold_pillar', 'framed', false)
    : wallFaces;
  const lintelFaces = topSideFaces('shrine_plinth', 'shrine_lintel', 'framed', true);
  const recessStyle: FaceStyle = { key: 'dark_recess', mode: 'framed' };

  // Stepped 3D stone threshold plinth (2.6 x 0.20 x 2.2) + front threshold step
  addAxisBox(
    buf,
    atlas,
    cx - 1.3,
    cx + 1.3,
    baseY - 0.12,
    baseY + 0.2,
    cz - 1.1,
    cz + 1.1,
    plinthFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.68,
    cx + 0.68,
    baseY - 0.08,
    baseY + 0.1,
    cz + 1.1,
    cz + 1.32,
    plinthFaces,
  );

  // Sanctuary walls & front jamb pillars (0.65 wide each) framing a real 0.85u-deep 3D dark doorway recess
  // Doorway opening spans x: [cx - 0.58 .. cx + 0.58]; recess back plane at cz + 0.15; jambs out to cz + 1.00!
  const wallY0 = baseY + 0.2;
  const wallY1 = baseY + 1.65;
  const doorHalfW = 0.58;
  const recessBackZ = cz + 0.15;
  const jambFrontZ = cz + 0.95;
  const pilasterFrontZ = cz + 1.02;

  // Back sanctuary wall mass (z: cz - 0.96 .. cz + 0.15)
  addAxisBox(buf, atlas, cx - 1.23, cx + 1.23, wallY0, wallY1, cz - 0.96, recessBackZ, wallFaces);
  // Left jamb wall (0.65 wide: cx - 1.23 .. cx - 0.58, extending to cz + 0.95) + front carved pilaster
  addAxisBox(
    buf,
    atlas,
    cx - 1.23,
    cx - doorHalfW,
    wallY0,
    wallY1,
    recessBackZ,
    jambFrontZ,
    leftJambFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 1.16,
    cx - doorHalfW - 0.04,
    wallY0,
    wallY1,
    jambFrontZ,
    pilasterFrontZ,
    leftJambFaces,
  );
  // Right jamb wall (0.65 wide: cx + 0.58 .. cx + 1.23, extending to cz + 0.95) + front carved pilaster
  addAxisBox(
    buf,
    atlas,
    cx + doorHalfW,
    cx + 1.23,
    wallY0,
    wallY1,
    recessBackZ,
    jambFrontZ,
    rightJambFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + doorHalfW + 0.04,
    cx + 1.16,
    wallY0,
    wallY1,
    jambFrontZ,
    pilasterFrontZ,
    rightJambFaces,
  );

  // Recessed dark sanctuary portal plane at cz + 0.15
  emitPlanarFace(
    buf,
    atlas,
    recessStyle,
    cx - doorHalfW,
    wallY1,
    recessBackZ + 0.01,
    doorHalfW * 2,
    0,
    0,
    0,
    -(wallY1 - wallY0),
    0,
  );

  // Projecting 3D stone cornice lintel (2.6 x 0.42 x 2.18) at y = 1.65..2.07 -> frontZ = cz + 1.09
  const lintelY0 = baseY + 1.65;
  const lintelY1 = baseY + 2.07;
  const lintelFrontZ = cz + 1.09;
  addAxisBox(
    buf,
    atlas,
    cx - 1.3,
    cx + 1.3,
    lintelY0,
    lintelY1,
    cz - 1.09,
    lintelFrontZ,
    lintelFaces,
  );

  // Pitched 3D Gable Stone Roof (y = 2.07..2.95)
  const roofSlopeKey: BuildingFaceKey = isHidden ? 'hidden_moss_roof' : 'shrine_roof_slope';
  const ridgeKey: BuildingFaceKey = isHidden ? 'hidden_moss_roof' : 'shrine_roof_top';
  addGableRoofNS(
    buf,
    atlas,
    cx,
    cz,
    lintelY1,
    baseY + 2.94,
    2.44,
    2.04,
    0.22,
    0.14,
    roofSlopeKey,
    ridgeKey,
    'shrine_wall',
  );

  // Sculpted keystone block on front gable pediment
  const keystoneKey: BuildingFaceKey = isTwin
    ? marker.id === 'T08'
      ? 'twin_jade_pillar'
      : 'twin_gold_pillar'
    : isHidden
      ? 'hidden_moss_roof'
      : 'mirror_frame_brass';
  addAxisBox(
    buf,
    atlas,
    cx - 0.16,
    cx + 0.16,
    lintelY1 + 0.22,
    lintelY1 + 0.52,
    cz + 1.02,
    cz + 1.15,
    uniformFaces(keystoneKey, 'framed'),
  );

  const rawAllowed = marker.meta.allowed_bombs;
  const allowedBombs: string[] = [];
  if (Array.isArray(rawAllowed)) {
    for (let i = 0; i < rawAllowed.length; i++) {
      const b = rawAllowed[i];
      if (typeof b === 'string' && b.trim().length > 0) {
        allowedBombs.push(b.trim());
      }
    }
  }

  return {
    id: marker.id,
    wx: marker.wx,
    wy: marker.wy,
    centerX: cx,
    lintelY: baseY + 1.86,
    frontZ: lintelFrontZ,
    allowedBombs,
  };
}

/**
 * 4. All 3 Underworld Wellhouses / Stairheads (`cave`: UW-1, UW-1-EAST, UW-4)
 */
function buildCaveWellhouse(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
): void {
  const curbFaces = topSideFaces('shrine_plinth', 'shrine_wall', 'world', false);
  const stepFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const beamFaces = topSideFaces('oak_bark_top', 'timber_beam', 'framed', true);
  const recessStyle: FaceStyle = { key: 'dark_recess', mode: 'framed' };

  const curbHalf = 0.76; // 1.52 x 1.52 outer stone curb
  const innerHalf = 0.52;
  const curbTopY = baseY + 0.48;

  // 4-sided 3D stone curb walls surrounding recessed stairwell
  addAxisBox(
    buf,
    atlas,
    cx - curbHalf,
    cx + curbHalf,
    baseY - 0.1,
    curbTopY,
    cz - curbHalf,
    cz - innerHalf,
    curbFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - curbHalf,
    cx - innerHalf,
    baseY - 0.1,
    curbTopY,
    cz - innerHalf,
    cz + curbHalf,
    curbFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + innerHalf,
    cx + curbHalf,
    baseY - 0.1,
    curbTopY,
    cz - innerHalf,
    cz + curbHalf,
    curbFaces,
  );
  // Lowered South threshold curb step so descending stairs inside are clearly visible from 60° camera
  addAxisBox(
    buf,
    atlas,
    cx - innerHalf,
    cx + innerHalf,
    baseY - 0.1,
    baseY + 0.22,
    cz + innerHalf,
    cz + curbHalf,
    stepFaces,
  );

  // Dark shaft bottom plane + 2 descending stone steps inside
  emitPlanarFace(
    buf,
    atlas,
    recessStyle,
    cx - innerHalf,
    baseY + 0.03,
    cz - innerHalf,
    innerHalf * 2,
    0,
    0,
    0,
    0,
    innerHalf * 2,
  );
  addAxisBox(
    buf,
    atlas,
    cx - innerHalf + 0.02,
    cx + innerHalf - 0.02,
    baseY + 0.03,
    baseY + 0.32,
    cz + 0.18,
    cz + innerHalf,
    stepFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - innerHalf + 0.02,
    cx + innerHalf - 0.02,
    baseY + 0.03,
    baseY + 0.18,
    cz - 0.14,
    cz + 0.18,
    stepFaces,
  );

  // Left & right timber_beam posts rising to y = 1.65 + horizontal timber winch spindle
  const postTopY = baseY + 1.56;
  addAxisBox(buf, atlas, cx - 0.7, cx - 0.52, curbTopY, postTopY, cz - 0.09, cz + 0.09, beamFaces);
  addAxisBox(buf, atlas, cx + 0.52, cx + 0.7, curbTopY, postTopY, cz - 0.09, cz + 0.09, beamFaces);
  // Eave tie beams supporting roof
  addAxisBox(
    buf,
    atlas,
    cx - 0.72,
    cx - 0.5,
    postTopY - 0.14,
    postTopY,
    cz - 0.74,
    cz + 0.74,
    beamFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx + 0.5,
    cx + 0.72,
    postTopY - 0.14,
    postTopY,
    cz - 0.74,
    cz + 0.74,
    beamFaces,
  );

  // Horizontal winch axle + central rope drum + iron crank
  addAxisBox(
    buf,
    atlas,
    cx - 0.52,
    cx + 0.52,
    baseY + 1.08,
    baseY + 1.18,
    cz - 0.05,
    cz + 0.05,
    beamFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.18,
    cx + 0.18,
    baseY + 1.02,
    baseY + 1.24,
    cz - 0.11,
    cz + 0.11,
    uniformFaces('fence_rail', 'framed'),
  );
  addAxisBox(
    buf,
    atlas,
    cx + 0.7,
    cx + 0.78,
    baseY + 0.94,
    baseY + 1.18,
    cz - 0.04,
    cz + 0.04,
    uniformFaces('mirror_frame_brass', 'framed'),
  );

  // Crisp pitched 3D wood_shingle_slope gable roof (y = 1.48..2.18)
  addGableRoofNS(
    buf,
    atlas,
    cx,
    cz,
    baseY + 1.48,
    baseY + 2.16,
    1.56,
    1.52,
    0.2,
    0.14,
    'wood_shingle_slope',
    'timber_beam',
    'timber_beam',
  );
}

/**
 * 5a. Sunbeam Emitter Pedestal (`emitter`)
 */
function buildSunbeamEmitter(
  buf: StaticGeomBuilder,
  ebuf: EmissiveGeomBuilder,
  atlas: TerrainAtlasData,
  marker: MapMarker,
  cx: number,
  baseY: number,
  cz: number,
): void {
  const plinthFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const wallFaces = topSideFaces('shrine_plinth', 'shrine_wall', 'world', false);
  const brassFaces = uniformFaces('mirror_frame_brass', 'framed');

  // 3D carved stone pedestal (0.75 x 0.44 x 0.75) + brass emitter housing (y = 0.44..0.88, centered on laser y = 0.65)
  addAxisBox(
    buf,
    atlas,
    cx - 0.4,
    cx + 0.4,
    baseY - 0.08,
    baseY + 0.16,
    cz - 0.4,
    cz + 0.4,
    plinthFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.34,
    cx + 0.34,
    baseY + 0.16,
    baseY + 0.44,
    cz - 0.34,
    cz + 0.34,
    wallFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.29,
    cx + 0.29,
    baseY + 0.44,
    baseY + 0.86,
    cz - 0.29,
    cz + 0.29,
    brassFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.35,
    cx + 0.35,
    baseY + 0.86,
    baseY + 0.96,
    cz - 0.35,
    cz + 0.35,
    plinthFaces,
  );

  const dirRaw = typeof marker.meta.dir === 'string' ? marker.meta.dir.toUpperCase() : 'S';
  const lensUv0 = atlas.resolveBuildingUv('brass_lens_0');
  const lensUv1 = atlas.resolveBuildingUv('brass_lens_1');

  const ly0 = baseY + 0.48;
  const ly1 = baseY + 0.82;
  const lh = ly1 - ly0;

  if (dirRaw === 'N') {
    addAxisBox(buf, atlas, cx - 0.2, cx + 0.2, ly0, ly1, cz - 0.37, cz - 0.29, brassFaces);
    emitEmissiveQuad(
      ebuf,
      lensUv0,
      lensUv1,
      cx + 0.17,
      ly1 - 0.02,
      cz - 0.38,
      -0.34,
      0,
      0,
      0,
      -(lh - 0.04),
      0,
    );
  } else if (dirRaw === 'E') {
    addAxisBox(buf, atlas, cx + 0.29, cx + 0.37, ly0, ly1, cz - 0.2, cz + 0.2, brassFaces);
    emitEmissiveQuad(
      ebuf,
      lensUv0,
      lensUv1,
      cx + 0.38,
      ly1 - 0.02,
      cz + 0.17,
      0,
      0,
      -0.34,
      0,
      -(lh - 0.04),
      0,
    );
  } else if (dirRaw === 'W') {
    addAxisBox(buf, atlas, cx - 0.37, cx - 0.29, ly0, ly1, cz - 0.2, cz + 0.2, brassFaces);
    emitEmissiveQuad(
      ebuf,
      lensUv0,
      lensUv1,
      cx - 0.38,
      ly1 - 0.02,
      cz - 0.17,
      0,
      0,
      0.34,
      0,
      -(lh - 0.04),
      0,
    );
  } else {
    // Default 'S' (+Z)
    addAxisBox(buf, atlas, cx - 0.2, cx + 0.2, ly0, ly1, cz + 0.29, cz + 0.37, brassFaces);
    emitEmissiveQuad(
      ebuf,
      lensUv0,
      lensUv1,
      cx - 0.17,
      ly1 - 0.02,
      cz + 0.38,
      0.34,
      0,
      0,
      0,
      -(lh - 0.04),
      0,
    );
  }
}

/**
 * 5b. 45-degree Yaw-Rotated Mirror Pedestal (`mirror`)
 */
function buildMirrorPedestal(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  marker: MapMarker,
  cx: number,
  baseY: number,
  cz: number,
  hasUnderlyingColumnL: boolean,
): void {
  const plinthFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const wallFaces = topSideFaces('shrine_plinth', 'shrine_wall', 'world', false);
  const brassFaces = uniformFaces('mirror_frame_brass', 'framed');

  // If mounted on 'L' (`PER-L`), `buildStoneColumnL` builds the 0.68 x 0.55 x 0.68 column base
  if (!hasUnderlyingColumnL) {
    addAxisBox(
      buf,
      atlas,
      cx - 0.38,
      cx + 0.38,
      baseY - 0.08,
      baseY + 0.16,
      cz - 0.38,
      cz + 0.38,
      plinthFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 0.31,
      cx + 0.31,
      baseY + 0.16,
      baseY + 0.46,
      cz - 0.31,
      cz + 0.31,
      wallFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 0.36,
      cx + 0.36,
      baseY + 0.46,
      baseY + 0.55,
      cz - 0.36,
      cz + 0.36,
      plinthFaces,
    );
  }

  // Brass swivel collar
  addAxisBox(
    buf,
    atlas,
    cx - 0.18,
    cx + 0.18,
    baseY + 0.55,
    baseY + 0.61,
    cz - 0.18,
    cz + 0.18,
    brassFaces,
  );

  // '/' rotated +45° vs '\' rotated -45° around Y
  const yawRad = marker.meta.slash === '/' ? Math.PI * 0.25 : -Math.PI * 0.25;
  const mirrorFaces: BoxFaces = {
    top: { key: 'mirror_frame_brass', mode: 'framed' },
    bottom: { key: 'mirror_frame_brass', mode: 'framed' },
    south: { key: 'mirror_glass', mode: 'framed' },
    north: { key: 'mirror_glass', mode: 'framed' },
    east: { key: 'mirror_frame_brass', mode: 'framed' },
    west: { key: 'mirror_frame_brass', mode: 'framed' },
  };

  // 45-degree yaw-rotated 3D framed mirror slab (0.85 x 0.75 x 0.12)
  addOrientedBox(buf, atlas, cx, baseY + 0.96, cz, 0.85, 0.75, 0.12, 0, yawRad, 0, mirrorFaces);
}

function isWallOrFenceChar(ch: string): boolean {
  return ch === '#' || ch === '%' || ch === 'H' || ch === '=' || ch === 'I';
}

function isWalkablePathChar(ch: string): boolean {
  return (
    ch === ':' || ch === 'p' || ch === 'r' || ch === '.' || ch === ',' || ch === 'v' || ch === 'f'
  );
}

/**
 * 5c. Gate (`G`) & Locked Door (`D`)
 */
function buildGateOrDoor(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  isGate: boolean,
  cx: number,
  baseY: number,
  cz: number,
  chN: string,
  chS: string,
  chW: string,
  chE: string,
): void {
  const solidWE = isWallOrFenceChar(chW) || isWallOrFenceChar(chE);
  const solidNS = isWallOrFenceChar(chN) || isWallOrFenceChar(chS);
  let spanEW = true; // true = piers on W/E, slab faces S/N (passage N-S); false = piers on N/S, slab faces E/W
  if (solidNS && !solidWE) {
    spanEW = false;
  } else if (!solidWE && !solidNS) {
    const pathWE = (chW === ':' || chW === 'p') && (chE === ':' || chE === 'p');
    const pathNS = isWalkablePathChar(chN) || isWalkablePathChar(chS);
    if (pathWE && !pathNS) {
      spanEW = false;
    }
  }

  const pierFaces = topSideFaces('shrine_plinth', 'shrine_wall', 'world', false);
  const capFaces = topSideFaces('shrine_plinth', 'shrine_lintel', 'framed', true);
  const leafKey: BuildingFaceKey = isGate ? 'iron_portcullis' : 'studded_door';
  const leafFaces = uniformFaces(leafKey, 'framed');

  const yawRad = spanEW ? 0 : Math.PI * 0.5;

  // Left & right 3D stone gate piers (0.26 x 1.35 x 0.42) in local frame rotated by yawRad
  const pierOffsets = [-0.37, 0.37];
  for (let i = 0; i < pierOffsets.length; i++) {
    const off = pierOffsets[i];
    const px = spanEW ? cx + off : cx;
    const pz = spanEW ? cz : cz - off;
    addOrientedBox(buf, atlas, px, baseY + 0.64, pz, 0.26, 1.4, 0.42, 0, yawRad, 0, pierFaces);
    addOrientedBox(buf, atlas, px, baseY + 0.04, pz, 0.32, 0.2, 0.48, 0, yawRad, 0, capFaces);
  }

  // Top carved stone lintel bar
  addOrientedBox(buf, atlas, cx, baseY + 1.38, cz, 1.04, 0.22, 0.46, 0, yawRad, 0, capFaces);

  // Recessed 3D iron_portcullis or studded_door slab
  const slabDepth = isGate ? 0.12 : 0.16;
  addOrientedBox(buf, atlas, cx, baseY + 0.64, cz, 0.54, 1.24, slabDepth, 0, yawRad, 0, leafFaces);
}

function isChasmOrWaterChar(ch: string): boolean {
  return (
    ch === '^' ||
    ch === '~' ||
    ch === ';' ||
    ch === '|' ||
    ch === '1' ||
    ch === '2' ||
    ch === '3' ||
    ch === '4' ||
    ch === 'a' ||
    ch === 'S'
  );
}

/**
 * 5d. Raised Drawbridge (`N`)
 */
function buildRaisedDrawbridge(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
  chN: string,
  chS: string,
  chW: string,
  chE: string,
): void {
  const masonryFaces = topSideFaces('dam_parapet', 'dam_masonry', 'world', false);
  const capFaces = topSideFaces('dam_parapet', 'dam_parapet', 'world', true);
  const beamFaces = topSideFaces('oak_bark_top', 'timber_beam', 'framed', true);
  const leafFaces: BoxFaces = {
    top: { key: 'timber_beam', mode: 'framed' },
    bottom: { key: 'timber_beam', mode: 'framed' },
    south: { key: 'drawbridge_leaf', mode: 'framed' },
    north: { key: 'drawbridge_leaf', mode: 'framed' },
    east: { key: 'drawbridge_leaf', mode: 'framed' },
    west: { key: 'drawbridge_leaf', mode: 'framed' },
  };

  // Detect whether bridge span crosses East-West (chasm N/S, neighbours W/E) vs North-South (chasm W/E)
  const spanEW =
    chW === 'N' ||
    chE === 'N' ||
    ((isChasmOrWaterChar(chN) || isChasmOrWaterChar(chS)) && chN !== 'N' && chS !== 'N');

  // 78-degree raised tilt (12 degrees off vertical = 0.21 rad)
  const tiltFromVertical = THREE.MathUtils.degToRad(12);

  if (spanEW) {
    // Bridge runs East-West: flanking stone hinge blocks on North & South parapet edges
    const zOffsets = [-0.38, 0.38];
    for (let i = 0; i < zOffsets.length; i++) {
      const zo = zOffsets[i];
      addAxisBox(
        buf,
        atlas,
        cx - 0.18,
        cx + 0.18,
        baseY - 0.06,
        baseY + 0.5,
        cz + zo - 0.13,
        cz + zo + 0.13,
        masonryFaces,
      );
      addAxisBox(
        buf,
        atlas,
        cx - 0.21,
        cx + 0.21,
        baseY + 0.5,
        baseY + 0.6,
        cz + zo - 0.15,
        cz + zo + 0.15,
        capFaces,
      );
      addAxisBox(
        buf,
        atlas,
        cx - 0.24,
        cx - 0.12,
        baseY + 0.58,
        baseY + 1.18,
        cz + zo - 0.07,
        cz + zo + 0.07,
        beamFaces,
      );
    }
    // Lean West leaf up-East and East leaf up-West so multi-tile spans form an iconic raised bascule silhouette
    const leanSign = chW !== 'N' && chE === 'N' ? -1 : 1;
    addOrientedBox(
      buf,
      atlas,
      cx + leanSign * 0.08,
      baseY + 0.72,
      cz,
      0.16,
      1.35,
      0.92,
      0,
      0,
      leanSign * tiltFromVertical,
      leafFaces,
    );
  } else {
    // Bridge runs North-South (e.g. SW Bluff Wind Lift): flanking stone hinge blocks on West & East edges
    const xOffsets = [-0.38, 0.38];
    for (let i = 0; i < xOffsets.length; i++) {
      const xo = xOffsets[i];
      addAxisBox(
        buf,
        atlas,
        cx + xo - 0.13,
        cx + xo + 0.13,
        baseY - 0.06,
        baseY + 0.5,
        cz - 0.18,
        cz + 0.18,
        masonryFaces,
      );
      addAxisBox(
        buf,
        atlas,
        cx + xo - 0.15,
        cx + xo + 0.15,
        baseY + 0.5,
        baseY + 0.6,
        cz - 0.21,
        cz + 0.21,
        capFaces,
      );
      addAxisBox(
        buf,
        atlas,
        cx + xo - 0.07,
        cx + xo + 0.07,
        baseY + 0.58,
        baseY + 1.18,
        cz - 0.24,
        cz - 0.12,
        beamFaces,
      );
    }
    // Tilted 78° back toward North (-Z) so the 60° South camera sees the full sunlit drawbridge_leaf face
    addOrientedBox(
      buf,
      atlas,
      cx,
      baseY + 0.72,
      cz + 0.06,
      0.92,
      1.35,
      0.16,
      -tiltFromVertical,
      0,
      0,
      leafFaces,
    );
  }
}

/**
 * 5e. Ram Barricade (`I`)
 */
function buildRamBarricade(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
  chN: string,
  chS: string,
): void {
  const wallNS = chN === 'I' || chS === 'I' || chN === '#' || chS === '#';
  const yawRad = wallNS ? Math.PI * 0.5 : 0;

  const leafFaces = topSideFaces('timber_beam', 'drawbridge_leaf', 'framed', false);
  const beamFaces = topSideFaces('oak_bark_top', 'timber_beam', 'framed', true);

  // Heavy 3D cross-braced timber-and-iron barricade wall (0.96 x 1.05 x 0.36 core + buttress struts = ~0.62 deep)
  addOrientedBox(buf, atlas, cx, baseY + 0.5, cz, 0.96, 1.05, 0.34, 0, yawRad, 0, leafFaces);
  // Top timber cap beam
  addOrientedBox(buf, atlas, cx, baseY + 1.02, cz, 1.0, 0.14, 0.42, 0, yawRad, 0, beamFaces);

  // Diagonal timber_beam buttress struts on front & back
  const strutOffsets = [-0.28, 0.28];
  for (let i = 0; i < strutOffsets.length; i++) {
    const so = strutOffsets[i];
    if (wallNS) {
      addOrientedBox(
        buf,
        atlas,
        cx + 0.22,
        baseY + 0.44,
        cz + so,
        0.14,
        0.88,
        0.14,
        0,
        0,
        0.42,
        beamFaces,
      );
      addOrientedBox(
        buf,
        atlas,
        cx - 0.22,
        baseY + 0.44,
        cz + so,
        0.14,
        0.88,
        0.14,
        0,
        0,
        -0.42,
        beamFaces,
      );
    } else {
      addOrientedBox(
        buf,
        atlas,
        cx + so,
        baseY + 0.44,
        cz + 0.22,
        0.14,
        0.88,
        0.14,
        -0.42,
        0,
        0,
        beamFaces,
      );
      addOrientedBox(
        buf,
        atlas,
        cx + so,
        baseY + 0.44,
        cz - 0.22,
        0.14,
        0.88,
        0.14,
        0.42,
        0,
        0,
        beamFaces,
      );
    }
  }
}

/**
 * 5f. Sculpted Stone Column (`L`)
 */
function buildStoneColumnL(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
  supportsPeriscopeMirror: boolean,
): void {
  const plinthFaces = topSideFaces('shrine_plinth', 'shrine_plinth', 'world', false);
  const shaftFaces = topSideFaces('shrine_plinth', 'shrine_wall', 'world', false);
  const capFaces = topSideFaces('dam_parapet', 'dam_parapet', 'world', true);

  if (supportsPeriscopeMirror) {
    // 0.68 x 0.55 x 0.68 sculpted stone column base cleanly supporting the PER-L 45° mirror
    addAxisBox(
      buf,
      atlas,
      cx - 0.34,
      cx + 0.34,
      baseY - 0.08,
      baseY + 0.16,
      cz - 0.34,
      cz + 0.34,
      plinthFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 0.26,
      cx + 0.26,
      baseY + 0.16,
      baseY + 0.44,
      cz - 0.26,
      cz + 0.26,
      shaftFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 0.34,
      cx + 0.34,
      baseY + 0.44,
      baseY + 0.55,
      cz - 0.34,
      cz + 0.34,
      capFaces,
    );
    return;
  }

  // Standalone 0.68 x 1.15 x 0.68 sculpted column (plinth + shaft + cap)
  addAxisBox(
    buf,
    atlas,
    cx - 0.34,
    cx + 0.34,
    baseY - 0.08,
    baseY + 0.22,
    cz - 0.34,
    cz + 0.34,
    plinthFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.25,
    cx + 0.25,
    baseY + 0.22,
    baseY + 0.95,
    cz - 0.25,
    cz + 0.25,
    shaftFaces,
  );
  addAxisBox(
    buf,
    atlas,
    cx - 0.34,
    cx + 0.34,
    baseY + 0.95,
    baseY + 1.15,
    cz - 0.34,
    cz + 0.34,
    capFaces,
  );
}

function isFenceConnectChar(ch: string): boolean {
  return (
    ch === '=' || ch === '#' || ch === '%' || ch === 'H' || ch === 'G' || ch === 'D' || ch === 'I'
  );
}

/**
 * 5g. Connected 3D Post-and-Rail Wooden Fence (`=`)
 */
function buildLowFence(
  buf: StaticGeomBuilder,
  atlas: TerrainAtlasData,
  cx: number,
  baseY: number,
  cz: number,
  chN: string,
  chS: string,
  chW: string,
  chE: string,
): void {
  const postFaces = topSideFaces('oak_bark_top', 'timber_beam', 'framed', false);
  const railFaces = uniformFaces('fence_rail', 'world');

  // Center square wooden post (0.22 x 0.62 x 0.22)
  addAxisBox(
    buf,
    atlas,
    cx - 0.11,
    cx + 0.11,
    baseY - 0.08,
    baseY + 0.62,
    cz - 0.11,
    cz + 0.11,
    postFaces,
  );

  const connN = isFenceConnectChar(chN);
  const connS = isFenceConnectChar(chS);
  const connW = isFenceConnectChar(chW);
  const connE = isFenceConnectChar(chE);

  const upperY0 = baseY + 0.42;
  const upperY1 = baseY + 0.52;
  const lowerY0 = baseY + 0.18;
  const lowerY1 = baseY + 0.28;
  const railHalfT = 0.045;

  if (!connN && !connS && !connW && !connE) {
    // Standalone short E-W rail arms
    addAxisBox(
      buf,
      atlas,
      cx - 0.38,
      cx + 0.38,
      upperY0,
      upperY1,
      cz - railHalfT,
      cz + railHalfT,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 0.38,
      cx + 0.38,
      lowerY0,
      lowerY1,
      cz - railHalfT,
      cz + railHalfT,
      railFaces,
    );
    return;
  }

  if (connW) {
    addAxisBox(
      buf,
      atlas,
      cx - 0.5,
      cx - 0.11,
      upperY0,
      upperY1,
      cz - railHalfT,
      cz + railHalfT,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - 0.5,
      cx - 0.11,
      lowerY0,
      lowerY1,
      cz - railHalfT,
      cz + railHalfT,
      railFaces,
    );
  }
  if (connE) {
    addAxisBox(
      buf,
      atlas,
      cx + 0.11,
      cx + 0.5,
      upperY0,
      upperY1,
      cz - railHalfT,
      cz + railHalfT,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx + 0.11,
      cx + 0.5,
      lowerY0,
      lowerY1,
      cz - railHalfT,
      cz + railHalfT,
      railFaces,
    );
  }
  if (connN) {
    addAxisBox(
      buf,
      atlas,
      cx - railHalfT,
      cx + railHalfT,
      upperY0,
      upperY1,
      cz - 0.5,
      cz - 0.11,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - railHalfT,
      cx + railHalfT,
      lowerY0,
      lowerY1,
      cz - 0.5,
      cz - 0.11,
      railFaces,
    );
  }
  if (connS) {
    addAxisBox(
      buf,
      atlas,
      cx - railHalfT,
      cx + railHalfT,
      upperY0,
      upperY1,
      cz + 0.11,
      cz + 0.5,
      railFaces,
    );
    addAxisBox(
      buf,
      atlas,
      cx - railHalfT,
      cx + railHalfT,
      lowerY0,
      lowerY1,
      cz + 0.11,
      cz + 0.5,
      railFaces,
    );
  }
}

export function buildBramblesBuildings(
  map: BramblesMapData,
  heightfield: BramblesHeightfield,
  atlas: TerrainAtlasData,
): Buildings3DHandle {
  const group = new THREE.Group();
  group.name = 'BramblesBuildingsGroup';

  const rgbaCopy = new Uint8Array(atlas.rgba.buffer, atlas.rgba.byteOffset, atlas.rgba.byteLength);
  const buildingTex = new THREE.DataTexture(
    rgbaCopy,
    atlas.width,
    atlas.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  buildingTex.magFilter = THREE.NearestFilter;
  buildingTex.minFilter = THREE.NearestFilter;
  buildingTex.generateMipmaps = false;
  buildingTex.colorSpace = THREE.SRGBColorSpace;
  buildingTex.flipY = false;
  buildingTex.needsUpdate = true;

  const staticMat = createCelStandardMaterial({
    map: buildingTex,
    roughness: 0.88,
    metalness: 0.04,
  });

  const emissiveMat = createCelStandardMaterial({
    map: buildingTex,
    emissive: new THREE.Color(0xffeab3),
    emissiveMap: buildingTex,
    emissiveIntensity: 0.42,
    roughness: 0.42,
    metalness: 0.12,
  });

  const buildingCreaseMat = createCelCreaseMaterial({
    color: 0x2d2019,
    opacity: 0.78,
    viewDepthBias: 0.008,
  });

  const gridW = heightfield.width;
  const gridH = heightfield.height;
  const sectorsX = Math.ceil(gridW / BUILDING_SECTOR_SIZE);
  const sectorsY = Math.ceil(gridH / BUILDING_SECTOR_SIZE);

  const sectorStaticBufs: StaticGeomBuilder[] = [];
  for (let s = 0; s < sectorsX * sectorsY; s++) {
    sectorStaticBufs.push({
      positions: [],
      normals: [],
      uvs: [],
    });
  }
  const emissiveBuf: EmissiveGeomBuilder = {
    positions: [],
    normals: [],
    uvs0: [],
    uvs1: [],
  };
  const nookLintels: NookLintelAnchor[] = [];

  const fallbackStaticBuf: StaticGeomBuilder = {
    positions: [],
    normals: [],
    uvs: [],
  };

  const sectorBufForTile = (lx: number, ly: number): StaticGeomBuilder => {
    const sx = Math.min(sectorsX - 1, Math.max(0, Math.floor(lx / BUILDING_SECTOR_SIZE)));
    const sy = Math.min(sectorsY - 1, Math.max(0, Math.floor(ly / BUILDING_SECTOR_SIZE)));
    return sectorStaticBufs[sy * sectorsX + sx] ?? fallbackStaticBuf;
  };

  const charAt = (lx: number, ly: number): string => {
    if (lx < 0 || lx >= gridW || ly < 0 || ly >= gridH) {
      return '.';
    }
    return heightfield.cellAt(lx, ly).char;
  };

  const surfaceYAt = (lx: number, ly: number): number => {
    const cell = heightfield.cellAt(lx, ly);
    const gy = heightfield.groundYAt(lx, ly);
    if (!cell.isDeckSpan && cell.waterKind !== 'none') {
      return Math.max(gy, cell.waterY);
    }
    return gy;
  };

  // Track cells carrying a 'mirror' marker so 'L' (`pillar_l`) forms a seamless periscope base
  const mirrorCellSet = new Set<string>();
  for (let i = 0; i < map.markers.length; i++) {
    const m = map.markers[i];
    if (m.kind === 'mirror') {
      const { lx, ly } = worldToLocal(map.window, m.wx, m.wy);
      mirrorCellSet.add(`${lx},${ly}`);
    }
  }

  // 1. Landmark & Optical Markers (`lookout`, `dam`, `nook`, `twin_nook`, `hidden_nook`, `cave`, `emitter`, `mirror`)
  for (let i = 0; i < map.markers.length; i++) {
    const marker = map.markers[i];
    const { lx, ly } = worldToLocal(map.window, marker.wx, marker.wy);
    if (lx < 0 || lx >= gridW || ly < 0 || ly >= gridH) {
      continue;
    }

    const staticBuf = sectorBufForTile(lx, ly);
    const cx = tileCenterX(lx);
    const cz = tileCenterZ(ly);
    const baseY = surfaceYAt(lx, ly);

    if (marker.kind === 'lookout') {
      buildOldOakWatchtower(staticBuf, emissiveBuf, atlas, cx, baseY, cz);
    } else if (marker.kind === 'dam') {
      buildBriarOwlDam(staticBuf, emissiveBuf, atlas, cx, baseY, cz);
    } else if (
      marker.kind === 'nook' ||
      marker.kind === 'twin_nook' ||
      marker.kind === 'hidden_nook'
    ) {
      const anchor = buildNookShrineGatehouse(staticBuf, atlas, marker, cx, baseY, cz);
      nookLintels.push(anchor);
    } else if (marker.kind === 'cave') {
      buildCaveWellhouse(staticBuf, atlas, cx, baseY, cz);
    } else if (marker.kind === 'emitter') {
      buildSunbeamEmitter(staticBuf, emissiveBuf, atlas, marker, cx, baseY, cz);
    } else if (marker.kind === 'mirror') {
      const onColumnL = charAt(lx, ly) === 'L';
      buildMirrorPedestal(staticBuf, atlas, marker, cx, baseY, cz, onColumnL);
    }
  }

  // 2. Architectural Grid Tiles (`G`, `D`, `N`, `I`, `L`, `=`)
  for (let ly = 0; ly < gridH; ly++) {
    for (let lx = 0; lx < gridW; lx++) {
      const cell = heightfield.cellAt(lx, ly);
      const ch = cell.char;
      if (ch !== 'G' && ch !== 'D' && ch !== 'N' && ch !== 'I' && ch !== 'L' && ch !== '=') {
        continue;
      }

      const staticBuf = sectorBufForTile(lx, ly);
      const cx = tileCenterX(lx);
      const cz = tileCenterZ(ly);
      const baseY = heightfield.groundYAt(lx, ly);
      const chN = charAt(lx, ly - 1);
      const chS = charAt(lx, ly + 1);
      const chW = charAt(lx - 1, ly);
      const chE = charAt(lx + 1, ly);

      if (ch === 'G') {
        buildGateOrDoor(staticBuf, atlas, true, cx, baseY, cz, chN, chS, chW, chE);
      } else if (ch === 'D') {
        buildGateOrDoor(staticBuf, atlas, false, cx, baseY, cz, chN, chS, chW, chE);
      } else if (ch === 'N') {
        buildRaisedDrawbridge(staticBuf, atlas, cx, baseY, cz, chN, chS, chW, chE);
      } else if (ch === 'I') {
        buildRamBarricade(staticBuf, atlas, cx, baseY, cz, chN, chS);
      } else if (ch === 'L') {
        buildStoneColumnL(staticBuf, atlas, cx, baseY, cz, mirrorCellSet.has(`${lx},${ly}`));
      } else if (ch === '=') {
        buildLowFence(staticBuf, atlas, cx, baseY, cz, chN, chS, chW, chE);
      }
    }
  }

  // Assemble frustum-culled 64x64 sector static 3D architectural meshes + cel crease lines
  const staticGeometries: THREE.BufferGeometry[] = [];
  const creaseGeometries: THREE.BufferGeometry[] = [];
  const creaseLinesList: THREE.LineSegments[] = [];
  const sectorMeshes: Array<{ mesh: THREE.Mesh; sx: number; sy: number; vertCount: number }> = [];
  const sectorCreases: Array<{
    lines: THREE.LineSegments;
    sx: number;
    sy: number;
    vertCount: number;
  }> = [];

  for (let sy = 0; sy < sectorsY; sy++) {
    for (let sx = 0; sx < sectorsX; sx++) {
      const sbuf = sectorStaticBufs[sy * sectorsX + sx];
      if (!sbuf || sbuf.positions.length === 0) {
        continue;
      }

      const staticGeo = new THREE.BufferGeometry();
      staticGeo.setAttribute('position', new THREE.Float32BufferAttribute(sbuf.positions, 3));
      staticGeo.setAttribute('normal', new THREE.Float32BufferAttribute(sbuf.normals, 3));
      staticGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sbuf.uvs, 2));
      staticGeo.computeBoundingBox();
      staticGeo.computeBoundingSphere();
      staticGeometries.push(staticGeo);

      const staticMesh = new THREE.Mesh(staticGeo, staticMat);
      staticMesh.name = `BramblesBuildingsStaticMesh_${sx}_${sy}`;
      staticMesh.castShadow = true;
      staticMesh.receiveShadow = true;
      staticMesh.frustumCulled = true;
      staticMesh.matrixAutoUpdate = false;
      staticMesh.updateMatrix();
      group.add(staticMesh);
      sectorMeshes.push({ mesh: staticMesh, sx, sy, vertCount: sbuf.positions.length / 3 });

      const buildingCreases = buildCelCreaseLines(staticGeo, 28, {
        material: buildingCreaseMat,
        yOffset: 0.0015,
        includeGroundedWallBases: true,
      });
      creaseGeometries.push(buildingCreases.geometry);
      const creasePos = buildingCreases.geometry.getAttribute('position');
      const creaseVertCount = creasePos ? creasePos.count : 0;
      if (creaseVertCount > 0) {
        buildingCreases.name = `BramblesBuildingsCreaseLines_${sx}_${sy}`;
        buildingCreases.frustumCulled = true;
        buildingCreases.matrixAutoUpdate = false;
        buildingCreases.updateMatrix();
        group.add(buildingCreases);
        creaseLinesList.push(buildingCreases);
        sectorCreases.push({ lines: buildingCreases, sx, sy, vertCount: creaseVertCount });
      }
    }
  }

  // Name the densest sector mesh & crease lines with the canonical primary names for lookups
  let bestMeshIdx = 0;
  for (let i = 1; i < sectorMeshes.length; i++) {
    if ((sectorMeshes[i]?.vertCount ?? 0) > (sectorMeshes[bestMeshIdx]?.vertCount ?? 0)) {
      bestMeshIdx = i;
    }
  }
  if (sectorMeshes[bestMeshIdx]) {
    sectorMeshes[bestMeshIdx].mesh.name = 'BramblesBuildingsStaticMesh';
  }

  let bestCreaseIdx = 0;
  for (let i = 1; i < sectorCreases.length; i++) {
    if ((sectorCreases[i]?.vertCount ?? 0) > (sectorCreases[bestCreaseIdx]?.vertCount ?? 0)) {
      bestCreaseIdx = i;
    }
  }
  if (sectorCreases[bestCreaseIdx]) {
    sectorCreases[bestCreaseIdx].lines.name = 'BramblesBuildingsCreaseLines';
  }

  // Assemble animated/emissive lens & lantern mesh
  const emissiveGeo = new THREE.BufferGeometry();
  emissiveGeo.setAttribute('position', new THREE.Float32BufferAttribute(emissiveBuf.positions, 3));
  emissiveGeo.setAttribute('normal', new THREE.Float32BufferAttribute(emissiveBuf.normals, 3));
  const uvFrames: [THREE.BufferAttribute, THREE.BufferAttribute] = [
    new THREE.Float32BufferAttribute(emissiveBuf.uvs0, 2),
    new THREE.Float32BufferAttribute(emissiveBuf.uvs1, 2),
  ];
  emissiveGeo.setAttribute('uv', uvFrames[0]);
  emissiveGeo.computeBoundingBox();
  emissiveGeo.computeBoundingSphere();

  const emissiveMesh = new THREE.Mesh(emissiveGeo, emissiveMat);
  emissiveMesh.name = 'BramblesBuildingsGlowMesh';
  emissiveMesh.castShadow = false;
  emissiveMesh.receiveShadow = false;
  emissiveMesh.frustumCulled = true;
  group.add(emissiveMesh);

  let lastAnimParity = 0;
  let lastElapsedSec = 0;
  let currentPointGlowScale = 1.0;

  return {
    group,
    nookLintels,
    setCelShading(enabled: boolean): void {
      setMaterialCelEnabled(staticMat, enabled);
      setMaterialCelEnabled(emissiveMat, enabled);
      for (let i = 0; i < creaseLinesList.length; i++) {
        const lines = creaseLinesList[i];
        if (lines) {
          lines.visible = enabled;
        }
      }
    },
    setDayNightSample(sample: DayNightSample): void {
      updateMaterialCelDayNight(staticMat, sample);
      updateMaterialCelDayNight(emissiveMat, sample);
      currentPointGlowScale = sample.pointGlowScale;
      emissiveMat.emissiveIntensity =
        (0.42 + 0.08 * Math.sin(lastElapsedSec * 3.4)) * currentPointGlowScale;
    },
    setSnowCover(snowCover: number): void {
      updateMaterialCelSnowCover(staticMat, snowCover);
    },
    update(elapsedSec: number): void {
      const t = Math.max(0, elapsedSec);
      lastElapsedSec = t;
      const parity = Math.floor(t * LENS_ANIM_FPS) & 1;
      if (parity !== lastAnimParity) {
        lastAnimParity = parity;
        emissiveGeo.setAttribute('uv', uvFrames[parity]);
      }
      emissiveMat.emissiveIntensity = (0.42 + 0.08 * Math.sin(t * 3.4)) * currentPointGlowScale;
    },
    dispose(): void {
      for (let i = 0; i < staticGeometries.length; i++) {
        staticGeometries[i]?.dispose();
      }
      for (let i = 0; i < creaseGeometries.length; i++) {
        creaseGeometries[i]?.dispose();
      }
      emissiveGeo.dispose();
      staticMat.dispose();
      buildingCreaseMat.dispose();
      emissiveMat.dispose();
      buildingTex.dispose();
    },
  };
}
