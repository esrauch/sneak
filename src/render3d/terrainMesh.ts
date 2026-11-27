import * as THREE from 'three';
import {
  applyCelShaderPatch,
  buildCelCreaseLines,
  type CelShaderPatchTarget,
  type CelUniforms,
  createCelCreaseMaterial,
  createCelStandardMaterial,
  setMaterialCelEnabled,
} from './celMaterial';
import {
  type BiomeOwner,
  type BramblesHeightfield,
  type BramblesMapData,
  type CellColumnSpec,
  type NeighbourMask8,
  type TerrainAtlasData,
  type UvRect,
  type WaterKind,
} from './types';

export interface TerrainMeshHandle {
  group: THREE.Group;
  setCelShading(enabled: boolean): void;
  setZoomSpan(spanTiles: number): void;
  update(elapsedSec: number): void;
  dispose(): void;
}

const CHUNK_SIZE = 32;
const WATER_SECTOR_SIZE = 64;
const OVERVIEW_CREASE_HIDE_SPAN = 140;
const OUT_OF_BOUNDS_LOW_Y = -1.5;
const SKIRT_EPS = 0.005;
const WATER_FPS = 3.2;
const SHORE_FOAM_WIDTH = 0.11;
const SHORE_FOAM_INSET = 0.003;
const SHORE_FOAM_Y_OFFSET = 0.005;

export interface WaterCelUniforms extends CelUniforms {
  uWaterTime: { value: number };
}

const WATER_CEL_PARS_FRAGMENT = /* glsl */ `
uniform float uWaterTime;
varying float vIsShallow;
varying vec3 vWaterWorldPos;
varying vec3 vWaterWorldNormal;

vec2 wwWaterHash22( vec2 p ) {
	vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
	p3 += dot( p3, p3.yzx + 33.33 );
	return fract( ( p3.xx + p3.yz ) * p3.zy );
}

float wwVoronoiEdge( vec2 x, float timePhase ) {
	vec2 ip = floor( x );
	vec2 fp = fract( x );
	float d1 = 8.0;
	float d2 = 8.0;
	for ( int dz = -1; dz <= 1; dz ++ ) {
		for ( int dx = -1; dx <= 1; dx ++ ) {
			vec2 g = vec2( float( dx ), float( dz ) );
			vec2 rnd = wwWaterHash22( ip + g );
			vec2 o = 0.5 + 0.38 * sin( timePhase + 6.2831853 * rnd );
			vec2 r = g + o - fp;
			float d = dot( r, r );
			if ( d < d1 ) {
				d2 = d1;
				d1 = d;
			} else if ( d < d2 ) {
				d2 = d;
			}
		}
	}
	return sqrt( d2 ) - sqrt( d1 );
}

float wwGyroidWave( vec2 q ) {
	return ( cos( q.x ) + cos( -0.5 * q.x + 0.8660254 * q.y ) + cos( -0.5 * q.x - 0.8660254 * q.y ) ) * 0.3333333;
}

vec3 evaluateWindWakerWaterLinear() {
	// Great Sea cerulean deep water vs Outset Island luminous lagoon-aqua shallows
	const vec3 deepSrgb = vec3( 0.16, 0.55, 0.86 );
	const vec3 shallowSrgb = vec3( 0.30, 0.76, 0.84 );
	const vec3 foamSrgb = vec3( 0.95, 0.99, 0.99 );
	vec3 deepLin = pow( deepSrgb, vec3( 2.2 ) );
	vec3 shallowLin = pow( shallowSrgb, vec3( 2.2 ) );
	vec3 foamLin = pow( foamSrgb, vec3( 2.2 ) );

	float shallowMix = clamp( vIsShallow, 0.0, 1.0 );
	vec3 baseCol = mix( deepLin, shallowLin, shallowMix );

	if ( abs( vWaterWorldNormal.y ) < 0.5 ) {
		// Vertical / sloped waterfall cascades: crisp downward Wind Waker foam ribbons
		float lateral = vWaterWorldPos.x + vWaterWorldPos.z;
		float rush = vWaterWorldPos.y * 5.8 + uWaterTime * 4.6;
		float stripeField = sin( lateral * 9.5 + sin( rush * 0.85 ) * 0.9 ) * 0.5 + 0.5;
		float frothField = sin( rush * 2.2 + cos( lateral * 6.0 ) * 1.4 ) * 0.5 + 0.5;
		float wfVal = stripeField * 0.65 + frothField * 0.35;
		float wfAa = clamp( fwidth( wfVal ), 0.015, 0.12 );
		float wfFoam = smoothstep( 0.54 - wfAa, 0.54 + wfAa, wfVal );
		return mix( shallowLin, foamLin, wfFoam );
	}

	// Horizontal water: 2 interfering cellular Voronoi + hex-gyroid wave fields
	vec2 p = vWaterWorldPos.xz;
	vec2 swellWarp = vec2(
		sin( p.y * 0.75 + uWaterTime * 0.45 ),
		cos( p.x * 0.72 - uWaterTime * 0.40 )
	) * 0.18;

	float edgeA = wwVoronoiEdge(
		( p + swellWarp ) * 0.56 + vec2( uWaterTime * 0.075, uWaterTime * 0.048 ),
		uWaterTime * 0.72
	);
	float edgeB = wwVoronoiEdge(
		( p - swellWarp * 0.7 ) * 0.92 + vec2( -uWaterTime * 0.062, uWaterTime * 0.082 ),
		-uWaterTime * 0.58 + 1.7
	);
	float gyroid = wwGyroidWave( p * 1.65 + vec2( uWaterTime * 0.24, -uWaterTime * 0.19 ) );

	float primaryWidth = 0.058 + 0.014 * gyroid;
	float aaA = clamp( fwidth( edgeA ), 0.005, 0.035 );
	float laceA = 1.0 - smoothstep( primaryWidth - aaA, primaryWidth + aaA, edgeA );

	// Secondary delicate cross-web cusps where both wave lattices crest together
	float cuspField = edgeA * 0.55 + edgeB * 0.45;
	float aaC = clamp( fwidth( cuspField ), 0.005, 0.035 );
	float laceB = 1.0 - smoothstep( 0.042 - aaC, 0.042 + aaC, cuspField );

	float foamMask = max( laceA, laceB * 0.85 );
	return mix( baseCol, foamLin, foamMask );
}
`;

export function applyWaterCelShaderPatch(
  shader: CelShaderPatchTarget,
  waterUniforms: WaterCelUniforms,
): void {
  applyCelShaderPatch(shader, waterUniforms);
  shader.uniforms.uWaterTime = waterUniforms.uWaterTime;

  const vertCommonAnchor = '#include <common>';
  const vertBeginAnchor = '#include <begin_vertex>';
  const fragCommonAnchor = '#include <common>';
  const fragMapAnchor = '#include <map_fragment>';

  if (
    !shader.vertexShader.includes(vertCommonAnchor) ||
    !shader.vertexShader.includes(vertBeginAnchor) ||
    !shader.fragmentShader.includes(fragCommonAnchor) ||
    !shader.fragmentShader.includes(fragMapAnchor)
  ) {
    throw new Error(
      'Water MeshStandardMaterial shader missing expected Three.js r174 #include anchors',
    );
  }

  shader.vertexShader = shader.vertexShader
    .replace(
      vertCommonAnchor,
      `${vertCommonAnchor}
attribute float aIsShallow;
varying float vIsShallow;
varying vec3 vWaterWorldPos;
varying vec3 vWaterWorldNormal;`,
    )
    .replace(
      vertBeginAnchor,
      `${vertBeginAnchor}
	vIsShallow = aIsShallow;
	vWaterWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
	vWaterWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`,
    );

  shader.fragmentShader = shader.fragmentShader
    .replace(fragCommonAnchor, `${fragCommonAnchor}\n${WATER_CEL_PARS_FRAGMENT}`)
    .replace(
      fragMapAnchor,
      `${fragMapAnchor}
	if ( uCelEnabled > 0.5 ) {
		diffuseColor.rgb = evaluateWindWakerWaterLinear();
	}`,
    );
}

export function applyTerrainRepeatUvShaderPatch(shader: CelShaderPatchTarget): void {
  const uvParsVert = '#include <uv_pars_vertex>';
  const uvVert = '#include <uv_vertex>';
  const commonFrag = '#include <common>';
  const mapFrag = '#include <map_fragment>';

  if (
    !shader.vertexShader.includes(uvParsVert) ||
    !shader.vertexShader.includes(uvVert) ||
    !shader.fragmentShader.includes(commonFrag) ||
    !shader.fragmentShader.includes(mapFrag)
  ) {
    throw new Error(
      'Terrain MeshStandardMaterial shader missing expected Three.js r174 UV/map #include anchors',
    );
  }

  shader.vertexShader = shader.vertexShader
    .replace(uvParsVert, `${uvParsVert}\nattribute vec4 aAtlasRect;\nvarying vec4 vAtlasRect;`)
    .replace(uvVert, `${uvVert}\n\tvAtlasRect = aAtlasRect;`);

  shader.fragmentShader = shader.fragmentShader
    .replace(commonFrag, `${commonFrag}\nvarying vec4 vAtlasRect;`)
    .replace(
      mapFrag,
      `#ifdef USE_MAP
\tvec2 terrainSampleUv = vAtlasRect.z > 0.0
\t\t? ( vAtlasRect.xy + fract( max( vMapUv, vec2( 0.0 ) ) ) * vAtlasRect.zw )
\t\t: vMapUv;
\tvec4 sampledDiffuseColor = texture2D( map, terrainSampleUv );
\t#ifdef DECODE_VIDEO_TEXTURE
\t\tsampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
\t#endif
\tdiffuseColor *= sampledDiffuseColor;
#endif`,
    );
}

interface CornerHeights {
  nw: number;
  ne: number;
  se: number;
  sw: number;
}

interface ChunkBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  atlasRects: number[];
  creasePositions: number[];
}

interface WaterBuffers {
  positions: number[];
  normals: number[];
  isShallow: number[];
  uvFrames: [number[], number[], number[]];
  foamPositions: number[];
  foamNormals: number[];
}

function isRoadNeighbourChar(ch: string): boolean {
  return ch === ':' || ch === 'r' || ch === 'p' || ch === 'h';
}

function isSolidNeighbourChar(ch: string): boolean {
  return ch === '#' || ch === '%' || ch === 'H';
}

function isWaterNeighbourCell(cell: CellColumnSpec): boolean {
  if (cell.waterKind !== 'none') {
    return true;
  }
  const ch = cell.char;
  return (
    ch === '~' || ch === ';' || ch === '1' || ch === '2' || ch === '3' || ch === '4' || ch === '|'
  );
}

function cellGroundCorners(cell: CellColumnSpec | null): CornerHeights {
  if (!cell) {
    return {
      nw: OUT_OF_BOUNDS_LOW_Y,
      ne: OUT_OF_BOUNDS_LOW_Y,
      se: OUT_OF_BOUNDS_LOW_Y,
      sw: OUT_OF_BOUNDS_LOW_Y,
    };
  }
  if (cell.isDeckSpan) {
    const y = cell.yUnderFloor;
    return { nw: y, ne: y, se: y, sw: y };
  }
  const high = cell.yTop;
  const low = cell.yRampLow;
  switch (cell.rampDir) {
    case 'n':
      return { nw: high, ne: high, se: low, sw: low };
    case 's':
      return { nw: low, ne: low, se: high, sw: high };
    case 'e':
      return { nw: low, ne: high, se: high, sw: low };
    case 'w':
      return { nw: high, ne: low, se: low, sw: high };
    case 'none':
      return { nw: high, ne: high, se: high, sw: high };
  }
}

function pushCreaseQuadPositions(
  creasePositions: number[],
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  x3: number,
  y3: number,
  z3: number,
): void {
  creasePositions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x3, y3, z3);
}

function pushTri(
  buf: ChunkBuffers,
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
  buf.creasePositions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  buf.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  buf.uvs.push(au, av, bu, bv, cu, cv);
  buf.atlasRects.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
}

function pushTiledQuad(
  buf: ChunkBuffers,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  x3: number,
  y3: number,
  z3: number,
  repeatU: number,
  repeatV: number,
  rectU0: number,
  rectV0: number,
  rectUSpan: number,
  rectVSpan: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  const uMax = Math.max(1e-5, repeatU - 1e-5);
  const vMax = Math.max(1e-5, repeatV - 1e-5);
  buf.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x3, y3, z3);
  buf.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
  buf.uvs.push(0, 0, 0, vMax, uMax, vMax, 0, 0, uMax, vMax, uMax, 0);
  for (let i = 0; i < 6; i++) {
    buf.atlasRects.push(rectU0, rectV0, rectUSpan, rectVSpan);
  }
}

/**
 * Emits a quad (v0 -> v1 -> v2 -> v3 in counter-clockwise outward order)
 * where v0=(u0,v0), v1=(u0,v1), v2=(u1,v1), v3=(u1,v0).
 */
function pushQuad(
  buf: ChunkBuffers,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  x3: number,
  y3: number,
  z3: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  pushTri(buf, x0, y0, z0, u0, v0, x1, y1, z1, u0, v1, x2, y2, z2, u1, v1, nx, ny, nz);
  pushTri(buf, x0, y0, z0, u0, v0, x2, y2, z2, u1, v1, x3, y3, z3, u1, v0, nx, ny, nz);
}

function emitTopSurface(
  buf: ChunkBuffers,
  lx: number,
  ly: number,
  corners: CornerHeights,
  uv: UvRect,
): void {
  const x0 = lx;
  const x1 = lx + 1;
  const z0 = ly;
  const z1 = ly + 1;

  // Compute exact outward upward normal from (SW - NW) x (SE - NW)
  const ux = 0;
  const uy = corners.sw - corners.nw;
  const uz = 1;
  const vx = 1;
  const vy = corners.se - corners.nw;
  const vz = 1;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  // NW -> SW -> SE -> NE is CCW when viewed from +Y
  pushQuad(
    buf,
    x0,
    corners.nw,
    z0,
    x0,
    corners.sw,
    z1,
    x1,
    corners.se,
    z1,
    x1,
    corners.ne,
    z0,
    uv.u0,
    uv.v0,
    uv.u1,
    uv.v1,
    nx,
    ny,
    nz,
  );
}

function emitBottomSurface(
  buf: ChunkBuffers,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  uv: UvRect,
): void {
  // NW -> NE -> SE -> SW is CCW when viewed from -Y
  pushQuad(buf, x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, uv.u0, uv.v0, uv.u1, uv.v1, 0, -1, 0);
}

/**
 * Emits clean vertical side skirts along edge (xL,zL) -> (xR,zR) (ordered left-to-right
 * when viewed from outside the cell, so TL -> BL -> BR -> TR is CCW outward).
 * Subdivides vertical walls into <= 1.0-unit bands and handles trapezoidal/triangular
 * ramp side profiles without gaps or texture stretching.
 */
function emitEdgeProfileSkirt(
  buf: ChunkBuffers,
  atlas: TerrainAtlasData,
  sideChar: string,
  owner: BiomeOwner,
  lx: number,
  ly: number,
  xL: number,
  zL: number,
  xR: number,
  zR: number,
  aL: number,
  aR: number,
  bL: number,
  bR: number,
  nx: number,
  nz: number,
): void {
  const dL = aL - bL;
  const dR = aR - bR;
  if (dL <= SKIRT_EPS && dR <= SKIRT_EPS) {
    return;
  }

  // Handle opposing ramps whose profiles cross mid-edge
  if (dL > SKIRT_EPS && dR < -SKIRT_EPS) {
    const t = dL / (dL - dR);
    const xm = xL + (xR - xL) * t;
    const zm = zL + (zR - zL) * t;
    const ym = aL + (aR - aL) * t;
    emitNonCrossingSkirt(
      buf,
      atlas,
      sideChar,
      owner,
      lx,
      ly,
      xL,
      zL,
      xm,
      zm,
      aL,
      ym,
      bL,
      ym,
      0,
      t,
      nx,
      nz,
    );
    return;
  }
  if (dL < -SKIRT_EPS && dR > SKIRT_EPS) {
    const t = dL / (dL - dR);
    const xm = xL + (xR - xL) * t;
    const zm = zL + (zR - zL) * t;
    const ym = aL + (aR - aL) * t;
    emitNonCrossingSkirt(
      buf,
      atlas,
      sideChar,
      owner,
      lx,
      ly,
      xm,
      zm,
      xR,
      zR,
      ym,
      aR,
      ym,
      bR,
      t,
      1,
      nx,
      nz,
    );
    return;
  }

  const botL = Math.min(aL, bL);
  const botR = Math.min(aR, bR);
  emitNonCrossingSkirt(
    buf,
    atlas,
    sideChar,
    owner,
    lx,
    ly,
    xL,
    zL,
    xR,
    zR,
    aL,
    aR,
    botL,
    botR,
    0,
    1,
    nx,
    nz,
  );
}

function emitNonCrossingSkirt(
  buf: ChunkBuffers,
  atlas: TerrainAtlasData,
  sideChar: string,
  owner: BiomeOwner,
  lx: number,
  ly: number,
  xL: number,
  zL: number,
  xR: number,
  zR: number,
  topL: number,
  topR: number,
  botL: number,
  botR: number,
  uFrac0: number,
  uFrac1: number,
  nx: number,
  nz: number,
): void {
  const dropL = Math.max(0, topL - botL);
  const dropR = Math.max(0, topR - botR);
  const maxDrop = Math.max(dropL, dropR);
  if (maxDrop <= SKIRT_EPS) {
    return;
  }

  const uv = atlas.resolveSideUv(sideChar, owner, maxDrop, lx, ly);
  const u0 = uv.u0 + (uv.u1 - uv.u0) * uFrac0;
  const u1 = uv.u0 + (uv.u1 - uv.u0) * uFrac1;
  const vSpanFull = uv.v1 - uv.v0;

  const isHorizontalTop = Math.abs(topL - topR) <= 1e-4;
  const isHorizontalBot = Math.abs(botL - botR) <= 1e-4;

  // Fast exact path for rectangular vertical cliff strips: single tiled quad via aAtlasRect
  if (isHorizontalTop && isHorizontalBot) {
    pushTiledQuad(
      buf,
      xL,
      topL,
      zL,
      xL,
      botL,
      zL,
      xR,
      botL,
      zR,
      xR,
      topL,
      zR,
      1.0,
      maxDrop,
      u0,
      uv.v0,
      u1 - u0,
      vSpanFull,
      nx,
      0,
      nz,
    );
    const bands = Math.max(1, Math.ceil(maxDrop - 1e-5));
    for (let b = 0; b < bands; b++) {
      const yBandTop = topL - b * 1.0;
      const yBandBot = Math.max(botL, yBandTop - 1.0);
      if (yBandTop - yBandBot <= 1e-4) {
        continue;
      }
      pushCreaseQuadPositions(
        buf.creasePositions,
        xL,
        yBandTop,
        zL,
        xL,
        yBandBot,
        zL,
        xR,
        yBandBot,
        zR,
        xR,
        yBandTop,
        zR,
      );
    }
    return;
  }

  // Trapezoidal or triangular skirt (ramps or flat cliffs abutting sloped ramps).
  // Subdivide proportionally into <= 1.0u vertical bands so tall sloped drops also tile cleanly.
  const bands = Math.max(1, Math.ceil(maxDrop - 1e-5));
  for (let b = 0; b < bands; b++) {
    const f0 = b / bands;
    const f1 = (b + 1) / bands;
    const yTL = topL - dropL * f0;
    const yBL = topL - dropL * f1;
    const yTR = topR - dropR * f0;
    const yBR = topR - dropR * f1;
    const hL = yTL - yBL;
    const hR = yTR - yBR;
    const hMax = Math.max(hL, hR);
    if (hMax <= 1e-4) {
      continue;
    }
    const v0 = uv.v0;
    const v1 = uv.v0 + vSpanFull * Math.min(1, hMax);

    if (hL <= 1e-4) {
      // Pinched on left: single CCW triangle (TL -> BR -> TR) keeping v0 along sloped top edge
      pushTri(buf, xL, yTL, zL, u0, v0, xR, yBR, zR, u1, v1, xR, yTR, zR, u1, v0, nx, 0, nz);
    } else if (hR <= 1e-4) {
      // Pinched on right: single CCW triangle (TL -> BL -> TR) keeping v0 along sloped top edge
      pushTri(buf, xL, yTL, zL, u0, v0, xL, yBL, zL, u0, v1, xR, yTR, zR, u1, v0, nx, 0, nz);
    } else {
      const v1L = uv.v0 + vSpanFull * Math.min(1, hL);
      const v1R = uv.v0 + vSpanFull * Math.min(1, hR);
      pushTri(buf, xL, yTL, zL, u0, v0, xL, yBL, zL, u0, v1L, xR, yBR, zR, u1, v1R, nx, 0, nz);
      pushTri(buf, xL, yTL, zL, u0, v0, xR, yBR, zR, u1, v1R, xR, yTR, zR, u1, v0, nx, 0, nz);
    }
  }
}

function emitBox(
  buf: ChunkBuffers,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  topUv: UvRect,
  sideUv: UvRect,
  emitBottom: boolean,
  skipSides?: { n: boolean; s: boolean; w: boolean; e: boolean },
): void {
  // Top (+Y)
  pushQuad(
    buf,
    x0,
    y1,
    z0,
    x0,
    y1,
    z1,
    x1,
    y1,
    z1,
    x1,
    y1,
    z0,
    topUv.u0,
    topUv.v0,
    topUv.u1,
    topUv.v1,
    0,
    1,
    0,
  );

  if (emitBottom) {
    emitBottomSurface(buf, x0, x1, z0, z1, y0, sideUv);
  }

  // South (+Z)
  if (!skipSides?.s) {
    pushQuad(
      buf,
      x0,
      y1,
      z1,
      x0,
      y0,
      z1,
      x1,
      y0,
      z1,
      x1,
      y1,
      z1,
      sideUv.u0,
      sideUv.v0,
      sideUv.u1,
      sideUv.v1,
      0,
      0,
      1,
    );
  }
  // North (-Z)
  if (!skipSides?.n) {
    pushQuad(
      buf,
      x1,
      y1,
      z0,
      x1,
      y0,
      z0,
      x0,
      y0,
      z0,
      x0,
      y1,
      z0,
      sideUv.u0,
      sideUv.v0,
      sideUv.u1,
      sideUv.v1,
      0,
      0,
      -1,
    );
  }
  // East (+X)
  if (!skipSides?.e) {
    pushQuad(
      buf,
      x1,
      y1,
      z1,
      x1,
      y0,
      z1,
      x1,
      y0,
      z0,
      x1,
      y1,
      z0,
      sideUv.u0,
      sideUv.v0,
      sideUv.u1,
      sideUv.v1,
      1,
      0,
      0,
    );
  }
  // West (-X)
  if (!skipSides?.w) {
    pushQuad(
      buf,
      x0,
      y1,
      z0,
      x0,
      y0,
      z0,
      x0,
      y0,
      z1,
      x0,
      y1,
      z1,
      sideUv.u0,
      sideUv.v0,
      sideUv.u1,
      sideUv.v1,
      -1,
      0,
      0,
    );
  }
}

function pushWaterQuad(
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  waterKind: WaterKind,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  x3: number,
  y3: number,
  z3: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  const shallowVal = waterKind === 'shallow' ? 1.0 : 0.0;
  wbuf.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x3, y3, z3);
  for (let i = 0; i < 6; i++) {
    wbuf.normals.push(nx, ny, nz);
    wbuf.isShallow.push(shallowVal);
  }
  for (let frame = 0; frame < 3; frame++) {
    const uv = atlas.resolveWaterUv(waterKind, frame);
    const dst = wbuf.uvFrames[frame];
    if (dst) {
      dst.push(uv.u0, uv.v0, uv.u0, uv.v1, uv.u1, uv.v1, uv.u0, uv.v0, uv.u1, uv.v1, uv.u1, uv.v0);
    }
  }
}

export function buildBramblesTerrainGroup(
  _map: BramblesMapData,
  heightfield: BramblesHeightfield,
  atlas: TerrainAtlasData,
): TerrainMeshHandle {
  const group = new THREE.Group();
  group.name = 'BramblesTerrainGroup';

  const rgbaData = new Uint8Array(atlas.rgba.buffer, atlas.rgba.byteOffset, atlas.rgba.byteLength);
  const terrainTex = new THREE.DataTexture(
    rgbaData,
    atlas.width,
    atlas.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  terrainTex.magFilter = THREE.NearestFilter;
  terrainTex.minFilter = THREE.NearestFilter;
  terrainTex.generateMipmaps = false;
  terrainTex.colorSpace = THREE.SRGBColorSpace;
  terrainTex.flipY = false;
  terrainTex.needsUpdate = true;

  const terrainMat = createCelStandardMaterial({
    map: terrainTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainCelUniforms = (terrainMat.userData as { celUniforms?: CelUniforms }).celUniforms;
  terrainMat.customProgramCacheKey = () => 'brambles-terrain-tiled-cel-v1';
  terrainMat.onBeforeCompile = (shader) => {
    if (terrainCelUniforms) {
      applyCelShaderPatch(shader, terrainCelUniforms);
    }
    applyTerrainRepeatUvShaderPatch(shader);
  };

  const waterMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    transparent: true,
    opacity: 0.94,
    roughness: 0.32,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const waterUniforms: WaterCelUniforms = {
    uCelEnabled: { value: 1.0 },
    uSunIntensity: { value: 1.62 },
    uWaterTime: { value: 0.0 },
  };
  (waterMat.userData as { celUniforms?: CelUniforms }).celUniforms = waterUniforms;
  waterMat.customProgramCacheKey = () => 'brambles-water-cel-v2';
  waterMat.onBeforeCompile = (shader) => {
    applyWaterCelShaderPatch(shader, waterUniforms);
  };

  const terrainCreaseMat = createCelCreaseMaterial({
    color: 0x2d2019,
    opacity: 0.64,
    viewDepthBias: 0.008,
  });

  const shoreFoamMat = new THREE.MeshBasicMaterial({
    color: 0xf7fcfb,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const gridW = heightfield.width;
  const gridH = heightfield.height;

  const safeCellAt = (lx: number, ly: number): CellColumnSpec | null => {
    if (lx < 0 || lx >= gridW || ly < 0 || ly >= gridH) {
      return null;
    }
    return heightfield.cellAt(lx, ly);
  };

  const computeMasks = (
    lx: number,
    ly: number,
  ): { roadMask: NeighbourMask8; waterMask: NeighbourMask8; solidMask: NeighbourMask8 } => {
    const n = safeCellAt(lx, ly - 1);
    const ne = safeCellAt(lx + 1, ly - 1);
    const e = safeCellAt(lx + 1, ly);
    const se = safeCellAt(lx + 1, ly + 1);
    const s = safeCellAt(lx, ly + 1);
    const sw = safeCellAt(lx - 1, ly + 1);
    const w = safeCellAt(lx - 1, ly);
    const nw = safeCellAt(lx - 1, ly - 1);

    return {
      roadMask: {
        n: n ? isRoadNeighbourChar(n.char) : false,
        ne: ne ? isRoadNeighbourChar(ne.char) : false,
        e: e ? isRoadNeighbourChar(e.char) : false,
        se: se ? isRoadNeighbourChar(se.char) : false,
        s: s ? isRoadNeighbourChar(s.char) : false,
        sw: sw ? isRoadNeighbourChar(sw.char) : false,
        w: w ? isRoadNeighbourChar(w.char) : false,
        nw: nw ? isRoadNeighbourChar(nw.char) : false,
      },
      waterMask: {
        n: n ? isWaterNeighbourCell(n) : false,
        ne: ne ? isWaterNeighbourCell(ne) : false,
        e: e ? isWaterNeighbourCell(e) : false,
        se: se ? isWaterNeighbourCell(se) : false,
        s: s ? isWaterNeighbourCell(s) : false,
        sw: sw ? isWaterNeighbourCell(sw) : false,
        w: w ? isWaterNeighbourCell(w) : false,
        nw: nw ? isWaterNeighbourCell(nw) : false,
      },
      solidMask: {
        n: n ? isSolidNeighbourChar(n.char) : false,
        ne: ne ? isSolidNeighbourChar(ne.char) : false,
        e: e ? isSolidNeighbourChar(e.char) : false,
        se: se ? isSolidNeighbourChar(se.char) : false,
        s: s ? isSolidNeighbourChar(s.char) : false,
        sw: sw ? isSolidNeighbourChar(sw.char) : false,
        w: w ? isSolidNeighbourChar(w.char) : false,
        nw: nw ? isSolidNeighbourChar(nw.char) : false,
      },
    };
  };

  const chunksX = Math.ceil(gridW / CHUNK_SIZE);
  const chunksY = Math.ceil(gridH / CHUNK_SIZE);
  const waterSectorsX = Math.ceil(gridW / WATER_SECTOR_SIZE);
  const waterSectorsY = Math.ceil(gridH / WATER_SECTOR_SIZE);
  const chunkGeometries: THREE.BufferGeometry[] = [];
  const creaseGeometries: THREE.BufferGeometry[] = [];
  const creaseLinesList: THREE.LineSegments[] = [];
  const waterSectorBufs: WaterBuffers[] = [];
  for (let s = 0; s < waterSectorsX * waterSectorsY; s++) {
    waterSectorBufs.push({
      positions: [],
      normals: [],
      isShallow: [],
      uvFrames: [[], [], []],
      foamPositions: [],
      foamNormals: [],
    });
  }

  for (let cy = 0; cy < chunksY; cy++) {
    const lyStart = cy * CHUNK_SIZE;
    const lyEnd = Math.min(gridH, lyStart + CHUNK_SIZE);

    for (let cx = 0; cx < chunksX; cx++) {
      const lxStart = cx * CHUNK_SIZE;
      const lxEnd = Math.min(gridW, lxStart + CHUNK_SIZE);
      const chunkW = lxEnd - lxStart;
      const chunkH = lyEnd - lyStart;

      const buf: ChunkBuffers = {
        positions: [],
        normals: [],
        uvs: [],
        atlasRects: [],
        creasePositions: [],
      };
      const flatKeys = new Array<string>(chunkW * chunkH).fill('');
      const flatY = new Float64Array(chunkW * chunkH);
      const flatUvs = new Array<UvRect | null>(chunkW * chunkH).fill(null);

      for (let ly = lyStart; ly < lyEnd; ly++) {
        for (let lx = lxStart; lx < lxEnd; lx++) {
          const cell = heightfield.cellAt(lx, ly);
          const corners = cellGroundCorners(cell);
          const { roadMask, waterMask, solidMask } = computeMasks(lx, ly);

          const cellN = safeCellAt(lx, ly - 1);
          const cellS = safeCellAt(lx, ly + 1);
          const cellW = safeCellAt(lx - 1, ly);
          const cellE = safeCellAt(lx + 1, ly);

          const cornersN = cellGroundCorners(cellN);
          const cornersS = cellGroundCorners(cellS);
          const cornersW = cellGroundCorners(cellW);
          const cornersE = cellGroundCorners(cellE);

          if (cell.isDeckSpan) {
            // 1. Recessed riverbed or pit floor + side skirts if neighbours drop lower
            const underChar = cell.yUnderFloor <= -0.8 ? '^' : 'a';
            const underTopUv = atlas.resolveTopUv(underChar, cell.owner, lx, ly);
            emitTopSurface(buf, lx, ly, corners, underTopUv);

            emitEdgeProfileSkirt(
              buf,
              atlas,
              underChar,
              cell.owner,
              lx,
              ly,
              lx,
              ly + 1,
              lx + 1,
              ly + 1,
              corners.sw,
              corners.se,
              cornersS.nw,
              cornersS.ne,
              0,
              1,
            );
            emitEdgeProfileSkirt(
              buf,
              atlas,
              underChar,
              cell.owner,
              lx,
              ly,
              lx + 1,
              ly,
              lx,
              ly,
              corners.ne,
              corners.nw,
              cornersN.se,
              cornersN.sw,
              0,
              -1,
            );
            emitEdgeProfileSkirt(
              buf,
              atlas,
              underChar,
              cell.owner,
              lx,
              ly,
              lx + 1,
              ly + 1,
              lx + 1,
              ly,
              corners.se,
              corners.ne,
              cornersE.sw,
              cornersE.nw,
              1,
              0,
            );
            emitEdgeProfileSkirt(
              buf,
              atlas,
              underChar,
              cell.owner,
              lx,
              ly,
              lx,
              ly,
              lx,
              ly + 1,
              corners.nw,
              corners.sw,
              cornersW.ne,
              cornersW.se,
              -1,
              0,
            );

            // 2. Elevated 3D planked deck box spanning [yDeckBottom .. yTop]
            const deckTopUv = atlas.resolveTopUv(
              cell.char,
              cell.owner,
              lx,
              ly,
              roadMask,
              waterMask,
              solidMask,
            );
            const deckThickness = Math.max(0.06, cell.yTop - cell.yDeckBottom);
            const deckSideBase = atlas.resolveSideUv(cell.char, cell.owner, deckThickness, lx, ly);
            const deckFasciaUv: UvRect = {
              u0: deckSideBase.u0,
              v0: deckSideBase.v0,
              u1: deckSideBase.u1,
              v1:
                deckSideBase.v0 +
                (deckSideBase.v1 - deckSideBase.v0) * Math.min(1, deckThickness * 2.5),
              pxW: deckSideBase.pxW,
              pxH: deckSideBase.pxH,
            };
            const sameDeck = (other: CellColumnSpec | null): boolean =>
              Boolean(
                other &&
                other.isDeckSpan &&
                Math.abs(other.yTop - cell.yTop) < SKIRT_EPS &&
                Math.abs(other.yDeckBottom - cell.yDeckBottom) < SKIRT_EPS,
              );

            emitBox(
              buf,
              lx,
              lx + 1,
              cell.yDeckBottom,
              cell.yTop,
              ly,
              ly + 1,
              deckTopUv,
              deckFasciaUv,
              true,
              {
                n: sameDeck(cellN),
                s: sameDeck(cellS),
                w: sameDeck(cellW),
                e: sameDeck(cellE),
              },
            );
          } else {
            // Flat ground / cliff / ramp cell
            const groundChar = cell.char === 'W' || cell.char === 'P' ? '.' : cell.char;
            const topUv = atlas.resolveTopUv(
              groundChar,
              cell.owner,
              lx,
              ly,
              roadMask,
              waterMask,
              solidMask,
            );
            if (cell.rampDir === 'none') {
              const localIdx = (ly - lyStart) * chunkW + (lx - lxStart);
              flatKeys[localIdx] =
                `${cell.yTop.toFixed(4)}:${topUv.u0.toFixed(6)},${topUv.v0.toFixed(6)}`;
              flatY[localIdx] = cell.yTop;
              flatUvs[localIdx] = topUv;
              pushCreaseQuadPositions(
                buf.creasePositions,
                lx,
                cell.yTop,
                ly,
                lx,
                cell.yTop,
                ly + 1,
                lx + 1,
                cell.yTop,
                ly + 1,
                lx + 1,
                cell.yTop,
                ly,
              );
            } else {
              emitTopSurface(buf, lx, ly, corners, topUv);
            }

            // Cardinal skirts (South +Z, North -Z, East +X, West -X)
            emitEdgeProfileSkirt(
              buf,
              atlas,
              groundChar,
              cell.owner,
              lx,
              ly,
              lx,
              ly + 1,
              lx + 1,
              ly + 1,
              corners.sw,
              corners.se,
              cornersS.nw,
              cornersS.ne,
              0,
              1,
            );
            emitEdgeProfileSkirt(
              buf,
              atlas,
              groundChar,
              cell.owner,
              lx,
              ly,
              lx + 1,
              ly,
              lx,
              ly,
              corners.ne,
              corners.nw,
              cornersN.se,
              cornersN.sw,
              0,
              -1,
            );
            emitEdgeProfileSkirt(
              buf,
              atlas,
              groundChar,
              cell.owner,
              lx,
              ly,
              lx + 1,
              ly + 1,
              lx + 1,
              ly,
              corners.se,
              corners.ne,
              cornersE.sw,
              cornersE.nw,
              1,
              0,
            );
            emitEdgeProfileSkirt(
              buf,
              atlas,
              groundChar,
              cell.owner,
              lx,
              ly,
              lx,
              ly,
              lx,
              ly + 1,
              corners.nw,
              corners.sw,
              cornersW.ne,
              cornersW.se,
              -1,
              0,
            );

            // 3D Puzzle Cubes ('W' wood crate or 'P' push stone): 0.82 x 0.78 x 0.82 box
            if (cell.char === 'W' || cell.char === 'P') {
              const boxHalfXZ = 0.41;
              const boxH = 0.78;
              const cxPos = lx + 0.5;
              const czPos = ly + 0.5;
              const boxTopUv = atlas.resolvePropBoxUv(cell.char, 'top');
              const boxSideUv = atlas.resolvePropBoxUv(cell.char, 'side');
              emitBox(
                buf,
                cxPos - boxHalfXZ,
                cxPos + boxHalfXZ,
                cell.yTop,
                cell.yTop + boxH,
                czPos - boxHalfXZ,
                czPos + boxHalfXZ,
                boxTopUv,
                boxSideUv,
                false,
              );
            }
          }

          // Animated water & waterfall quads + 1px shoreline foam rim (partitioned into 64x64 sectors)
          if (cell.waterKind !== 'none') {
            const wsx = Math.min(waterSectorsX - 1, Math.floor(lx / WATER_SECTOR_SIZE));
            const wsy = Math.min(waterSectorsY - 1, Math.floor(ly / WATER_SECTOR_SIZE));
            const sectorWaterBuf = waterSectorBufs[wsy * waterSectorsX + wsx];
            const cellNW = safeCellAt(lx - 1, ly - 1);
            const cellNE = safeCellAt(lx + 1, ly - 1);
            const cellSW = safeCellAt(lx - 1, ly + 1);
            const cellSE = safeCellAt(lx + 1, ly + 1);
            if (sectorWaterBuf) {
              emitCellWater(
                sectorWaterBuf,
                atlas,
                cell,
                lx,
                ly,
                cellN,
                cellS,
                cellW,
                cellE,
                cellNW,
                cellNE,
                cellSW,
                cellSE,
              );
            }
          }
        }
      }

      // 2D greedy merge coplanar same-UV flat cells within this 32x32 chunk (100% lossless)
      const mergedUsed = new Uint8Array(chunkW * chunkH);
      for (let j = 0; j < chunkH; j++) {
        for (let i = 0; i < chunkW; i++) {
          const baseIdx = j * chunkW + i;
          if (mergedUsed[baseIdx]) {
            continue;
          }
          const key = flatKeys[baseIdx] ?? '';
          const uv = flatUvs[baseIdx];
          if (!key || !uv) {
            mergedUsed[baseIdx] = 1;
            continue;
          }

          let rw = 1;
          for (let ii = i + 1; ii < chunkW; ii++) {
            const idx2 = j * chunkW + ii;
            if (!mergedUsed[idx2] && flatKeys[idx2] === key) {
              rw++;
            } else {
              break;
            }
          }

          let rh = 1;
          for (let jj = j + 1; jj < chunkH; jj++) {
            let rowMatches = true;
            for (let ii = i; ii < i + rw; ii++) {
              const idx2 = jj * chunkW + ii;
              if (mergedUsed[idx2] || flatKeys[idx2] !== key) {
                rowMatches = false;
                break;
              }
            }
            if (rowMatches) {
              rh++;
            } else {
              break;
            }
          }

          for (let jj = j; jj < j + rh; jj++) {
            for (let ii = i; ii < i + rw; ii++) {
              mergedUsed[jj * chunkW + ii] = 1;
            }
          }

          const x0 = lxStart + i;
          const x1 = x0 + rw;
          const z0 = lyStart + j;
          const z1 = z0 + rh;
          const yTop = flatY[baseIdx] ?? 0;

          pushTiledQuad(
            buf,
            x0,
            yTop,
            z0,
            x0,
            yTop,
            z1,
            x1,
            yTop,
            z1,
            x1,
            yTop,
            z0,
            rw,
            rh,
            uv.u0,
            uv.v0,
            uv.u1 - uv.u0,
            uv.v1 - uv.v0,
            0,
            1,
            0,
          );
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
      geo.setAttribute('aAtlasRect', new THREE.Float32BufferAttribute(buf.atlasRects, 4));
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      chunkGeometries.push(geo);

      const chunkMesh = new THREE.Mesh(geo, terrainMat);
      chunkMesh.name = `TerrainChunk_${cx}_${cy}`;
      chunkMesh.castShadow = true;
      chunkMesh.receiveShadow = true;
      chunkMesh.frustumCulled = true;

      const creaseSrcGeo = new THREE.BufferGeometry();
      creaseSrcGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(buf.creasePositions, 3),
      );
      const creaseLines = buildCelCreaseLines(creaseSrcGeo, 32, {
        material: terrainCreaseMat,
        yOffset: 0.0015,
        includeGroundedWallBases: true,
      });
      creaseSrcGeo.dispose();
      creaseLines.name = `TerrainCreases_${cx}_${cy}`;
      creaseGeometries.push(creaseLines.geometry);
      const creasePos = creaseLines.geometry.getAttribute('position');
      if (creasePos && creasePos.count > 0) {
        creaseLines.frustumCulled = true;
        chunkMesh.add(creaseLines);
        creaseLinesList.push(creaseLines);
      }

      group.add(chunkMesh);
    }
  }

  // Build frustum-culled 64x64 sector water & shore-foam meshes (skipping empty sectors)
  const waterSectors: Array<{
    geo: THREE.BufferGeometry;
    uvFrames: [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  }> = [];
  const shoreFoamGeometries: THREE.BufferGeometry[] = [];
  let namedPrimaryWater = false;
  let namedPrimaryFoam = false;

  for (let wsy = 0; wsy < waterSectorsY; wsy++) {
    for (let wsx = 0; wsx < waterSectorsX; wsx++) {
      const wbuf = waterSectorBufs[wsy * waterSectorsX + wsx];
      if (!wbuf) {
        continue;
      }

      if (wbuf.positions.length > 0) {
        const waterGeo = new THREE.BufferGeometry();
        waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wbuf.positions, 3));
        waterGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wbuf.normals, 3));
        waterGeo.setAttribute('aIsShallow', new THREE.Float32BufferAttribute(wbuf.isShallow, 1));

        const uvFrames: [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute] = [
          new THREE.Float32BufferAttribute(wbuf.uvFrames[0], 2),
          new THREE.Float32BufferAttribute(wbuf.uvFrames[1], 2),
          new THREE.Float32BufferAttribute(wbuf.uvFrames[2], 2),
        ];
        waterGeo.setAttribute('uv', uvFrames[0]);
        waterGeo.computeBoundingBox();
        waterGeo.computeBoundingSphere();

        const waterMesh = new THREE.Mesh(waterGeo, waterMat);
        waterMesh.name = namedPrimaryWater
          ? `BramblesWaterMesh_${wsx}_${wsy}`
          : 'BramblesWaterMesh';
        namedPrimaryWater = true;
        waterMesh.castShadow = false;
        waterMesh.receiveShadow = true;
        waterMesh.frustumCulled = true;
        group.add(waterMesh);
        waterSectors.push({ geo: waterGeo, uvFrames });
      }

      if (wbuf.foamPositions.length > 0) {
        const shoreFoamGeo = new THREE.BufferGeometry();
        shoreFoamGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(wbuf.foamPositions, 3),
        );
        shoreFoamGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wbuf.foamNormals, 3));
        shoreFoamGeo.computeBoundingBox();
        shoreFoamGeo.computeBoundingSphere();

        const shoreFoamMesh = new THREE.Mesh(shoreFoamGeo, shoreFoamMat);
        shoreFoamMesh.name = namedPrimaryFoam
          ? `BramblesShoreFoamMesh_${wsx}_${wsy}`
          : 'BramblesShoreFoamMesh';
        namedPrimaryFoam = true;
        shoreFoamMesh.castShadow = false;
        shoreFoamMesh.receiveShadow = false;
        shoreFoamMesh.frustumCulled = true;
        shoreFoamMesh.renderOrder = 1;
        group.add(shoreFoamMesh);
        shoreFoamGeometries.push(shoreFoamGeo);
      }
    }
  }

  let currentWaterFrame = 0;
  let celEnabled = true;
  let zoomCreasesVisible = true;

  const syncCreaseVisibility = (): void => {
    const visible = celEnabled && zoomCreasesVisible;
    for (let i = 0; i < creaseLinesList.length; i++) {
      const lines = creaseLinesList[i];
      if (lines) {
        lines.visible = visible;
      }
    }
  };

  return {
    group,
    setCelShading(enabled: boolean): void {
      celEnabled = enabled;
      setMaterialCelEnabled(terrainMat, enabled);
      setMaterialCelEnabled(waterMat, enabled);
      syncCreaseVisibility();
    },
    setZoomSpan(spanTiles: number): void {
      const showCreases = spanTiles <= OVERVIEW_CREASE_HIDE_SPAN;
      if (showCreases !== zoomCreasesVisible) {
        zoomCreasesVisible = showCreases;
        syncCreaseVisibility();
      }
    },
    update(elapsedSec: number): void {
      const clampedSec = elapsedSec > 0 ? elapsedSec : 0;
      waterUniforms.uWaterTime.value = clampedSec;
      const nextFrame = Math.floor(clampedSec * WATER_FPS) % 3;
      if (nextFrame !== currentWaterFrame) {
        currentWaterFrame = nextFrame;
        for (let i = 0; i < waterSectors.length; i++) {
          const sec = waterSectors[i];
          const nextUv = sec?.uvFrames[nextFrame];
          if (sec && nextUv) {
            sec.geo.setAttribute('uv', nextUv);
          }
        }
      }
      shoreFoamMat.opacity = 0.92 + 0.05 * Math.sin(clampedSec * WATER_FPS * Math.PI);
    },
    dispose(): void {
      for (let i = 0; i < chunkGeometries.length; i++) {
        chunkGeometries[i]?.dispose();
      }
      for (let i = 0; i < creaseGeometries.length; i++) {
        creaseGeometries[i]?.dispose();
      }
      for (let i = 0; i < waterSectors.length; i++) {
        waterSectors[i]?.geo.dispose();
      }
      for (let i = 0; i < shoreFoamGeometries.length; i++) {
        shoreFoamGeometries[i]?.dispose();
      }
      terrainMat.dispose();
      waterMat.dispose();
      terrainCreaseMat.dispose();
      shoreFoamMat.dispose();
      terrainTex.dispose();
    },
  };
}

function isDryShoreBank(neighbour: CellColumnSpec | null): boolean {
  return Boolean(neighbour && neighbour.waterKind === 'none' && !neighbour.isDeckSpan);
}

function pushShoreFoamRect(
  wbuf: WaterBuffers,
  xa: number,
  xb: number,
  za: number,
  zb: number,
  y: number,
): void {
  if (xb - xa <= 1e-4 || zb - za <= 1e-4) {
    return;
  }
  wbuf.foamPositions.push(xa, y, za, xa, y, zb, xb, y, zb, xa, y, za, xb, y, zb, xb, y, za);
  for (let i = 0; i < 6; i++) {
    wbuf.foamNormals.push(0, 1, 0);
  }
}

function emitCellWater(
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  cell: CellColumnSpec,
  lx: number,
  ly: number,
  cellN: CellColumnSpec | null,
  cellS: CellColumnSpec | null,
  cellW: CellColumnSpec | null,
  cellE: CellColumnSpec | null,
  cellNW: CellColumnSpec | null,
  cellNE: CellColumnSpec | null,
  cellSW: CellColumnSpec | null,
  cellSE: CellColumnSpec | null,
): void {
  const x0 = lx;
  const x1 = lx + 1;
  const z0 = ly;
  const z1 = ly + 1;
  const wy = cell.waterY;

  const dryN = isDryShoreBank(cellN);
  const dryS = isDryShoreBank(cellS);
  const dryW = isDryShoreBank(cellW);
  const dryE = isDryShoreBank(cellE);

  // Subtle inset from vertical riverbank walls prevents grazing Z-fighting on deeper -0.22 skirts
  const wx0 = dryW ? x0 + SHORE_FOAM_INSET : x0;
  const wx1 = dryE ? x1 - SHORE_FOAM_INSET : x1;
  const wz0 = dryN ? z0 + SHORE_FOAM_INSET : z0;
  const wz1 = dryS ? z1 - SHORE_FOAM_INSET : z1;

  // Base horizontal water quad at cell.waterY
  pushWaterQuad(
    wbuf,
    atlas,
    cell.waterKind,
    wx0,
    wy,
    wz0,
    wx0,
    wy,
    wz1,
    wx1,
    wy,
    wz1,
    wx1,
    wy,
    wz0,
    0,
    1,
    0,
  );

  // 1px-style bright shoreline foam rim along dry riverbanks (skip under deck spans so bridges stay shadowed)
  if (!cell.isDeckSpan) {
    const foamY = wy + SHORE_FOAM_Y_OFFSET;
    const fw = SHORE_FOAM_WIDTH;
    if (dryN) {
      pushShoreFoamRect(wbuf, wx0, wx1, wz0, wz0 + fw, foamY);
    }
    if (dryS) {
      pushShoreFoamRect(wbuf, wx0, wx1, wz1 - fw, wz1, foamY);
    }
    const zTrim0 = dryN ? wz0 + fw : wz0;
    const zTrim1 = dryS ? wz1 - fw : wz1;
    if (dryW) {
      pushShoreFoamRect(wbuf, wx0, wx0 + fw, zTrim0, zTrim1, foamY);
    }
    if (dryE) {
      pushShoreFoamRect(wbuf, wx1 - fw, wx1, zTrim0, zTrim1, foamY);
    }

    // Diagonal convex corner 1px foam pips where land juts into water
    if (!dryN && !dryW && isDryShoreBank(cellNW)) {
      pushShoreFoamRect(wbuf, wx0, wx0 + fw, wz0, wz0 + fw, foamY);
    }
    if (!dryN && !dryE && isDryShoreBank(cellNE)) {
      pushShoreFoamRect(wbuf, wx1 - fw, wx1, wz0, wz0 + fw, foamY);
    }
    if (!dryS && !dryW && isDryShoreBank(cellSW)) {
      pushShoreFoamRect(wbuf, wx0, wx0 + fw, wz1 - fw, wz1, foamY);
    }
    if (!dryS && !dryE && isDryShoreBank(cellSE)) {
      pushShoreFoamRect(wbuf, wx1 - fw, wx1, wz1 - fw, wz1, foamY);
    }
  }

  if (cell.waterKind !== 'waterfall') {
    return;
  }

  // Waterfall ('|') angled/vertical cascade quads connecting upper-to-lower water or cliff sluices
  let emittedCascade = false;

  const tryUpperWaterCascade = (
    neighbour: CellColumnSpec | null,
    edge: 'n' | 's' | 'w' | 'e',
  ): void => {
    if (!neighbour) {
      return;
    }
    let upperY: number | null = null;
    if (neighbour.waterKind !== 'none' && neighbour.waterY > wy + 0.02) {
      upperY = neighbour.waterY;
    } else if (
      neighbour.waterKind === 'none' &&
      !neighbour.isDeckSpan &&
      neighbour.yTop > wy + 0.25
    ) {
      // Sluice pouring off adjacent rock/canal wall into waterfall cell
      const oppositeHasWater =
        (edge === 'n' && cellS?.waterKind !== 'none') ||
        (edge === 's' && cellN?.waterKind !== 'none') ||
        (edge === 'w' && cellE?.waterKind !== 'none') ||
        (edge === 'e' && cellW?.waterKind !== 'none');
      if (oppositeHasWater) {
        upperY = Math.min(neighbour.yTop - 0.06, wy + 0.72);
      }
    }
    if (upperY === null) {
      return;
    }

    emittedCascade = true;
    const inset = 0.34;
    if (edge === 'n') {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x0,
        upperY,
        z0 + 0.02,
        x0,
        wy,
        z0 + inset,
        x1,
        wy,
        z0 + inset,
        x1,
        upperY,
        z0 + 0.02,
        0,
        0.4,
        0.92,
      );
    } else if (edge === 's') {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x1,
        upperY,
        z1 - 0.02,
        x1,
        wy,
        z1 - inset,
        x0,
        wy,
        z1 - inset,
        x0,
        upperY,
        z1 - 0.02,
        0,
        0.4,
        -0.92,
      );
    } else if (edge === 'w') {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x0 + 0.02,
        upperY,
        z1,
        x0 + inset,
        wy,
        z1,
        x0 + inset,
        wy,
        z0,
        x0 + 0.02,
        upperY,
        z0,
        0.92,
        0.4,
        0,
      );
    } else {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x1 - 0.02,
        upperY,
        z0,
        x1 - inset,
        wy,
        z0,
        x1 - inset,
        wy,
        z1,
        x1 - 0.02,
        upperY,
        z1,
        -0.92,
        0.4,
        0,
      );
    }
  };

  // Also connect downward if this waterfall cell sits higher than a lower neighbour's waterY
  const tryLowerWaterCascade = (
    neighbour: CellColumnSpec | null,
    edge: 'n' | 's' | 'w' | 'e',
  ): void => {
    if (!neighbour || neighbour.waterKind === 'none' || wy <= neighbour.waterY + 0.02) {
      return;
    }
    emittedCascade = true;
    const lowerY = neighbour.waterY;
    if (edge === 's') {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x0,
        wy,
        z1 - 0.12,
        x0,
        lowerY,
        z1 + 0.04,
        x1,
        lowerY,
        z1 + 0.04,
        x1,
        wy,
        z1 - 0.12,
        0,
        0.28,
        0.96,
      );
    } else if (edge === 'n') {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x1,
        wy,
        z0 + 0.12,
        x1,
        lowerY,
        z0 - 0.04,
        x0,
        lowerY,
        z0 - 0.04,
        x0,
        wy,
        z0 + 0.12,
        0,
        0.28,
        -0.96,
      );
    } else if (edge === 'e') {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x1 - 0.12,
        wy,
        z1,
        x1 + 0.04,
        lowerY,
        z1,
        x1 + 0.04,
        lowerY,
        z0,
        x1 - 0.12,
        wy,
        z0,
        0.96,
        0.28,
        0,
      );
    } else {
      pushWaterQuad(
        wbuf,
        atlas,
        'waterfall',
        x0 + 0.12,
        wy,
        z0,
        x0 - 0.04,
        lowerY,
        z0,
        x0 - 0.04,
        lowerY,
        z1,
        x0 + 0.12,
        wy,
        z1,
        -0.96,
        0.28,
        0,
      );
    }
  };

  tryUpperWaterCascade(cellN, 'n');
  tryUpperWaterCascade(cellS, 's');
  tryUpperWaterCascade(cellW, 'w');
  tryUpperWaterCascade(cellE, 'e');

  tryLowerWaterCascade(cellN, 'n');
  tryLowerWaterCascade(cellS, 's');
  tryLowerWaterCascade(cellW, 'w');
  tryLowerWaterCascade(cellE, 'e');

  // If upper & lower pools share similar base waterY (e.g. spillway weir rapids),
  // emit a sculpted foam weir step cascading toward South (+Z) so the waterfall reads clearly in 3D.
  if (!emittedCascade) {
    const crestY = wy + 0.18;
    const zCrest = z0 + 0.28;
    pushWaterQuad(
      wbuf,
      atlas,
      'waterfall',
      x0,
      wy,
      z0,
      x0,
      crestY,
      zCrest,
      x1,
      crestY,
      zCrest,
      x1,
      wy,
      z0,
      0,
      0.84,
      -0.54,
    );
    pushWaterQuad(
      wbuf,
      atlas,
      'waterfall',
      x0,
      crestY,
      zCrest,
      x0,
      wy,
      z1,
      x1,
      wy,
      z1,
      x1,
      crestY,
      zCrest,
      0,
      0.97,
      0.24,
    );
  }
}
