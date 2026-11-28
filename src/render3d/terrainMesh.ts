import * as THREE from 'three';
import {
  applyCelShaderPatch,
  buildCelCreaseLines,
  type CelShaderPatchTarget,
  type CelUniforms,
  type CelUniformsInput,
  createCelCreaseMaterial,
  createCelStandardMaterial,
  createDefaultCelUniforms,
  setMaterialCelEnabled,
  updateMaterialCelDayNight,
  updateMaterialCelSnowCover,
} from './celMaterial';
import type { DayNightSample } from './dayNight';
import {
  type BiomeOwner,
  type BramblesHeightfield,
  type BramblesMapData,
  type CellColumnSpec,
  type NeighbourMask8,
  type TerrainAtlasData,
  type UvRect,
  type WaterKind,
  worldToLocal,
} from './types';

export interface TerrainMeshHandle {
  group: THREE.Group;
  setCelShading(enabled: boolean): void;
  setDayNightSample(sample: DayNightSample): void;
  setWeatherState(waterSpeedScale: number, stormBlend: number, snowCover?: number): void;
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
const SHORE_FOAM_INSET = 0.003;
const MAX_SHORE_DIST = 8.0;
const SHORE_CHAMFER_PASSES = 8;

export interface WaterCelUniforms extends CelUniforms {
  uWaterTime: { value: number };
  uWaterDayNightTint: { value: THREE.Vector3 };
  uWaterSnowCover: { value: number };
}

export type WaterCelUniformsInput = CelUniformsInput & {
  uWaterTime: { value: number };
  uWaterDayNightTint?: { value: THREE.Vector3 };
  uWaterSnowCover?: { value: number };
};

export interface HydrologyNodeSpec {
  id: string;
  kind: string;
  x: number;
  y: number;
  radius?: number;
}

export interface HydrologySegmentSpec {
  id: string;
  from: string;
  to: string;
  branch?: string;
  width?: number;
}

export interface HydrologyGraphSpec {
  stream_id?: string;
  nodes?: HydrologyNodeSpec[];
  segments?: HydrologySegmentSpec[];
}

export interface BramblesWaterFields {
  width: number;
  height: number;
  /** Per-cell flow vector [fx, fz] (length = width * height * 2). */
  cellFlow: Float32Array;
  /** Per-vertex flow vector [fx, fz] at grid corners (0..width, 0..height). */
  cornerFlow: Float32Array;
  /** Per-vertex shore distance 0..8 at grid corners (0..width, 0..height). */
  cornerShoreDist: Float32Array;
  cellFlowAt(lx: number, ly: number): { fx: number; fz: number };
  cellFlowAtWorld(wx: number, wy: number): { fx: number; fz: number };
  cornerFlowAt(vx: number, vz: number): { fx: number; fz: number };
  cornerShoreDistAt(vx: number, vz: number): number;
}

const WATER_CEL_PARS_FRAGMENT = /* glsl */ `
uniform float uWaterTime;
uniform vec3 uWaterDayNightTint;
uniform float uWaterSnowCover;
varying float vIsShallow;
varying vec2 vWaterFlow;
varying float vShoreDist;
varying float vWaterMode;
varying vec2 vWaterfallUv;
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

vec3 evaluateWindWakerWaterLinear( inout float ioAlpha ) {
	// 3-Part Wind Waker palette (sRGB -> linear)
	const vec3 deepSrgb = vec3( 0.15, 0.54, 0.86 );
	const vec3 midReefSrgb = vec3( 0.23, 0.68, 0.86 );
	const vec3 lagoonSrgb = vec3( 0.35, 0.81, 0.85 );
	const vec3 riverLaneSrgb = vec3( 0.28, 0.72, 0.90 );
	const vec3 riverWhiteSrgb = vec3( 0.96, 1.0, 1.0 );

	const vec3 wfGrooveSrgb = vec3( 0.17, 0.57, 0.88 );
	const vec3 wfSheetSrgb = vec3( 0.40, 0.85, 0.95 );
	const vec3 wfWhiteSrgb = vec3( 0.97, 1.0, 1.0 );

	vec3 deepLin = pow( deepSrgb, vec3( 2.2 ) );
	vec3 midReefLin = pow( midReefSrgb, vec3( 2.2 ) );
	vec3 lagoonLin = pow( lagoonSrgb, vec3( 2.2 ) );
	vec3 riverLaneLin = pow( riverLaneSrgb, vec3( 2.2 ) );
	vec3 riverWhiteLin = pow( riverWhiteSrgb, vec3( 2.2 ) );

	vec3 wfGrooveLin = pow( wfGrooveSrgb, vec3( 2.2 ) );
	vec3 wfSheetLin = pow( wfSheetSrgb, vec3( 2.2 ) );
	vec3 wfWhiteLin = pow( wfWhiteSrgb, vec3( 2.2 ) );

	// Regime 3B: Plunge-Pool Churning Boil Pad (vWaterMode == 3.0)
	if ( vWaterMode >= 2.5 ) {
		float uAcross = vWaterfallUv.x;
		float distImpact = clamp( vWaterfallUv.y, 0.0, 1.0 );
		float scallop = 0.14 * sin( uAcross * 8.0 ) + 0.06 * cos( uAcross * 13.0 - uWaterTime * 3.1 );

		// Scalloped splash crown right around waterfall impact (vWaterfallUv.y < 0.35)
		float crownField = distImpact + scallop * 0.45;
		float crownAa = clamp( fwidth( crownField ), 0.012, 0.065 );
		float crownFoam = 1.0 - smoothstep( 0.35 - crownAa, 0.35 + crownAa, crownField );

		// Expanding scalloped cel foam rings
		float boilArg = distImpact * 2.2 - uWaterTime * 2.6 + scallop;
		float boilPhase = fract( boilArg );
		float boilAa = clamp( fwidth( boilArg ), 0.015, 0.085 );
		float boilTaper = 1.0 - smoothstep( 0.22, 0.96, distImpact );
		float ringHalfW = 0.21 * boilTaper;
		float ringFoam = ( 1.0 - smoothstep( ringHalfW - boilAa, ringHalfW + boilAa, abs( boilPhase - 0.5 ) ) )
			* step( 0.025, boilTaper );

		float aquaCushion = 1.0 - smoothstep( 0.44, 0.68, distImpact + scallop * 0.3 );
		float whiteBoil = max( crownFoam, ringFoam );
		ioAlpha = clamp( max( whiteBoil, aquaCushion * 0.88 ), 0.0, 1.0 );
		return mix( wfSheetLin, wfWhiteLin, whiteBoil );
	}

	// Regime 3A: Vertical 3D Waterfall Curtain + Rolled Crest Lip (vWaterMode == 2.0)
	if ( vWaterMode > 1.5 || abs( vWaterWorldNormal.y ) < 0.5 ) {
		float uAcross = vWaterMode > 1.5 ? vWaterfallUv.x : ( vWaterWorldPos.x + vWaterWorldPos.z );
		float vDown = vWaterMode > 1.5 ? clamp( vWaterfallUv.y, 0.0, 1.0 ) : fract( -vWaterWorldPos.y );
		float scroll = vDown * 2.6 - uWaterTime * 3.8;

		float fluteA = sin( uAcross * 6.28318 * 1.5 );
		float fluteB = cos( uAcross * 6.28318 * 3.0 + sin( scroll ) * 0.6 );
		float streakWave = sin( scroll * 3.2 + cos( uAcross * 9.0 ) * 1.5 );
		float colField = fluteA * 0.36 + fluteB * 0.30 + streakWave * 0.34;
		float wfAa = clamp( fwidth( colField ), 0.015, 0.12 );

		// 3 flat graphic Wind Waker cel waterfall tones
		float sheetMask = smoothstep( -0.22 - wfAa, -0.22 + wfAa, colField );
		float ribbonMask = smoothstep( 0.30 - wfAa, 0.30 + wfAa, colField );

		float crestWave = 0.022 * sin( uAcross * 6.28318 * 2.0 + uWaterTime * 3.2 );
		float baseWave = 0.032 * sin( uAcross * 6.28318 * 2.5 - uWaterTime * 4.4 );
		float crestFoam = 1.0 - smoothstep( 0.125, 0.155, vDown + crestWave );
		float splashBaseFoam = smoothstep( 0.825, 0.855, vDown + baseWave );
		float whiteMask = clamp( max( ribbonMask, max( crestFoam, splashBaseFoam ) ), 0.0, 1.0 );

		vec3 wfCol = mix( wfGrooveLin, wfSheetLin, sheetMask );
		return mix( wfCol, wfWhiteLin, whiteMask );
	}

	// Regimes 1 & 2: Horizontal Surface Water (Calm Ponds, Flowing Rivers & Near-Shore Surf)
	vec2 p = vWaterWorldPos.xz;
	if ( uWaterSnowCover > 0.005 && vWaterMode < 1.5 ) {
		float wSnow = clamp( uWaterSnowCover, 0.0, 1.0 );
		vec3 glacierDeepLin = pow( vec3( 0.13, 0.46, 0.82 ), vec3( 2.2 ) );
		vec3 glacierReefLin = pow( vec3( 0.26, 0.64, 0.90 ), vec3( 2.2 ) );
		vec3 glacierLagoonLin = pow( vec3( 0.48, 0.80, 0.95 ), vec3( 2.2 ) );
		deepLin = mix( deepLin, glacierDeepLin, wSnow * 0.45 );
		midReefLin = mix( midReefLin, glacierReefLin, wSnow * 0.48 );
		lagoonLin = mix( lagoonLin, glacierLagoonLin, wSnow * 0.52 );
	}

	// 2. Near-shore 2-step lagoon-aqua shallow rim + rhythmic double-band Wind Waker surf
	float shoreWobble = 0.055 * sin( p.x * 2.2 + p.y * 1.9 + uWaterTime * 1.5 )
		+ 0.03 * cos( p.x * 3.7 - p.y * 3.1 - uWaterTime * 1.1 );
	float dShore = vShoreDist + shoreWobble;
	float shoreAa = clamp( fwidth( dShore ), 0.008, 0.045 );

	float midShallowBand = 1.0 - smoothstep( 1.10 - shoreAa, 1.10 + shoreAa, dShore );
	float innerLagoonBand = max(
		1.0 - smoothstep( 0.52 - shoreAa, 0.52 + shoreAa, dShore ),
		smoothstep( 0.45, 0.55, vIsShallow )
	);
	vec3 baseCol = mix( deepLin, midReefLin, midShallowBand );
	baseCol = mix( baseCol, lagoonLin, innerLagoonBand );

	// 1. Calm Open-Lake Voronoi Lace (far from shore only) vs Flowing River / Placid Canal Ribbons
	float flowMag = length( vWaterFlow );
	float riverMix = smoothstep( 0.22, 0.60, flowMag );
	float openWaterFade = smoothstep( 3.5, 6.8, vShoreDist );

	vec3 pondCol = baseCol;
	if ( riverMix < 0.999 && openWaterFade > 0.001 ) {
		vec2 swellWarp = vec2(
			sin( p.y * 0.62 + uWaterTime * 0.38 ),
			cos( p.x * 0.58 - uWaterTime * 0.34 )
		) * 0.20;

		float edgeA = wwVoronoiEdge(
			( p + swellWarp ) * 0.34 + vec2( uWaterTime * 0.052, uWaterTime * 0.036 ),
			uWaterTime * 0.56
		);
		float gyroid = wwGyroidWave( p * 1.15 + vec2( uWaterTime * 0.18, -uWaterTime * 0.14 ) );

		float primaryWidth = 0.032 + 0.008 * gyroid;
		float aaA = clamp( fwidth( edgeA ), 0.005, 0.028 );
		float laceA = 1.0 - smoothstep( primaryWidth - aaA, primaryWidth + aaA, edgeA );

		vec3 calmOpenTint = mix( midReefLin, riverWhiteLin, 0.78 );
		pondCol = mix( baseCol, calmOpenTint, laceA * 0.62 * openWaterFade );
	}

	vec3 riverCol = baseCol;
	if ( riverMix > 0.001 ) {
		vec2 flowDir = vWaterFlow / max( flowMag, 0.0001 );
		vec2 perpDir = vec2( -flowDir.y, flowDir.x );
		float sAlong = dot( p, flowDir );
		float sAcross = dot( p, perpDir );

		float channelCenterFade = smoothstep( 0.45, 0.95, vShoreDist );
		float briskGate = smoothstep( 0.42, 0.80, flowMag ) * channelCenterFade;
		float meander = 0.14 * sin( sAlong * 0.55 - uWaterTime * 0.85 );

		// Layer 1: Single wide (~1.5-tile), slow-drifting soft-aqua center-channel tone ribbon
		float canalAdvect = sAlong * 0.45 - uWaterTime * ( 0.65 + 0.80 * flowMag );
		float laneWave = sin( ( sAcross + meander ) * 1.8 + sin( canalAdvect * 0.65 ) * 0.32 ) * 0.5 + 0.5;
		float laneGate = sin( canalAdvect * 0.75 + sAcross * 0.85 ) * 0.5 + 0.5;
		float laneVal = laneWave * 0.72 + laneGate * 0.28;
		float laneAa = clamp( fwidth( laneVal ), 0.012, 0.065 );
		float laneMask = smoothstep( 0.58 - laneAa, 0.58 + laneAa, laneVal ) * channelCenterFade;
		float laneStrength = mix( 0.22, 0.44, briskGate );

		// Layer 2: Sparse, wide, long Wind Waker white cel current strokes (brisk streams only)
		float streamAdvect = sAlong * 0.36 - uWaterTime * ( 1.45 + 0.85 * flowMag );
		float strokeAcross = sin( ( sAcross + meander * 0.8 ) * 2.4 ) * 0.5 + 0.5;
		float strokeAlong = sin( streamAdvect + sin( sAcross * 1.2 ) * 1.6 ) * 0.5 + 0.5;
		float strokeField = strokeAcross * 0.54 + strokeAlong * 0.46;
		float strokeMask = smoothstep( 0.84, 0.88, strokeField );

		riverCol = mix( baseCol, riverLaneLin, laneMask * laneStrength );
		riverCol = mix( riverCol, riverWhiteLin, strokeMask * briskGate );
	}

	vec3 surfaceCol = mix( pondCol, riverCol, riverMix );

	// Near-shore lapping surf (vShoreDist < 1.45): outer cel foam lip + frosted ice-slush rim + secondary surf ring
	if ( vShoreDist < 1.45 ) {
		float wSnow = ( uWaterSnowCover > 0.005 && vWaterMode < 1.5 ) ? clamp( uWaterSnowCover, 0.0, 1.0 ) : 0.0;
		float lipThresh = 0.19 + 0.07 * wSnow + mix( 0.045, 0.026, wSnow ) * sin( uWaterTime * 2.0 + p.x * 1.4 + p.y * 1.6 );
		float outerLipFoam = 1.0 - smoothstep( lipThresh - shoreAa, lipThresh + shoreAa, dShore );

		if ( wSnow > 0.0 ) {
			float frostLimit = 0.19 + 0.24 * uWaterSnowCover + 0.032 * sin( p.x * 3.1 - p.y * 2.7 );
			float frostRimMask = 1.0 - smoothstep( frostLimit - shoreAa, frostLimit + shoreAa, dShore );
			vec3 frostSlushLin = pow( vec3( 0.82, 0.93, 0.99 ), vec3( 2.2 ) );
			surfaceCol = mix( surfaceCol, frostSlushLin, frostRimMask * wSnow * 0.88 );
		}

		float ringArg = dShore * 1.25 + uWaterTime * 0.42;
		float ringCoord = fract( ringArg );
		float ringAa = clamp( fwidth( ringArg ), 0.012, 0.07 );
		float ringTaper = smoothstep( 0.22, 0.36, dShore ) * ( 1.0 - smoothstep( 0.80, 1.18, dShore ) );
		ringTaper *= mix( 1.0, 0.48, riverMix );
		float halfW = 0.085 * ringTaper;
		float secondarySurfRing = ( 1.0 - smoothstep( halfW - ringAa, halfW + ringAa, abs( ringCoord - 0.52 ) ) )
			* step( 0.008, halfW );

		float shoreSurfMask = max( outerLipFoam, secondarySurfRing );
		surfaceCol = mix( surfaceCol, riverWhiteLin, shoreSurfMask );
	}

	return surfaceCol;
}
`;

export function applyWaterCelShaderPatch(
  shader: CelShaderPatchTarget,
  waterUniforms: WaterCelUniformsInput,
): void {
  applyCelShaderPatch(shader, waterUniforms);
  shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
  shader.uniforms.uWaterDayNightTint = waterUniforms.uWaterDayNightTint ?? {
    value: new THREE.Vector3(1, 1, 1),
  };
  shader.uniforms.uWaterSnowCover = waterUniforms.uWaterSnowCover ?? { value: 0.0 };

  const vertCommonAnchor = '#include <common>';
  const vertBeginAnchor = '#include <begin_vertex>';
  const fragCommonAnchor = '#include <common>';
  const fragMapAnchor = '#include <map_fragment>';
  const celDirectShadeAnchor = 'vec3 celShade = mix( bandShadow, bandSun, sunBand );';
  const celIndirectShadeAnchor =
    'reflectedLight.indirectDiffuse += material.diffuseColor * uCelShadowTint;';

  if (
    !shader.vertexShader.includes(vertCommonAnchor) ||
    !shader.vertexShader.includes(vertBeginAnchor) ||
    !shader.fragmentShader.includes(fragCommonAnchor) ||
    !shader.fragmentShader.includes(fragMapAnchor) ||
    !shader.fragmentShader.includes(celDirectShadeAnchor) ||
    !shader.fragmentShader.includes(celIndirectShadeAnchor)
  ) {
    throw new Error(
      'Water MeshStandardMaterial shader missing expected Three.js r174 / cel anchors',
    );
  }

  shader.vertexShader = shader.vertexShader
    .replace(
      vertCommonAnchor,
      `${vertCommonAnchor}
attribute float aIsShallow;
attribute vec2 aWaterFlow;
attribute float aShoreDist;
attribute float aWaterMode;
attribute vec2 aWaterfallUv;
varying float vIsShallow;
varying vec2 vWaterFlow;
varying float vShoreDist;
varying float vWaterMode;
varying vec2 vWaterfallUv;
varying vec3 vWaterWorldPos;
varying vec3 vWaterWorldNormal;`,
    )
    .replace(
      vertBeginAnchor,
      `${vertBeginAnchor}
	vIsShallow = aIsShallow;
	vWaterFlow = aWaterFlow;
	vShoreDist = aShoreDist;
	vWaterMode = aWaterMode;
	vWaterfallUv = aWaterfallUv;
	vWaterWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
	vWaterWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`,
    );

  shader.fragmentShader = shader.fragmentShader
    .replace(fragCommonAnchor, `${fragCommonAnchor}\n${WATER_CEL_PARS_FRAGMENT}`)
    .replace(
      celDirectShadeAnchor,
      `vec3 celShade = vWaterMode > 1.5
			? mix( mix( bandShadow, vec3( 0.88, 0.93, 0.99 ), 0.65 ), mix( bandSun, vec3( 1.04, 1.03, 0.98 ), 0.55 ), sunBand )
			: mix( bandShadow, bandSun, sunBand );`,
    )
    .replace(
      celIndirectShadeAnchor,
      `reflectedLight.indirectDiffuse += material.diffuseColor * ( vWaterMode > 1.5 ? mix( uCelShadowTint, vec3( 0.88, 0.93, 0.99 ), 0.65 ) : uCelShadowTint );`,
    )
    .replace(
      fragMapAnchor,
      `${fragMapAnchor}
	if ( uCelEnabled > 0.5 ) {
		float wwWaterAlpha = 1.0;
		diffuseColor.rgb = evaluateWindWakerWaterLinear( wwWaterAlpha ) * uWaterDayNightTint;
		if ( vWaterMode >= 2.5 ) {
			if ( wwWaterAlpha < 0.02 ) {
				discard;
			}
			diffuseColor.a *= wwWaterAlpha;
		}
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
  waterFlows: number[];
  shoreDists: number[];
  waterModes: number[];
  waterfallUvs: number[];
  uvFrames: [number[], number[], number[]];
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

interface WaterVertexAttrs {
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
  shoreDist: number;
  waterMode: number;
  wfU: number;
  wfV: number;
  uFrame0: [number, number];
  uFrame1: [number, number];
  uFrame2: [number, number];
}

function pushWaterTri(
  wbuf: WaterBuffers,
  shallowVal: number,
  nx: number,
  ny: number,
  nz: number,
  vA: WaterVertexAttrs,
  vB: WaterVertexAttrs,
  vC: WaterVertexAttrs,
): void {
  const verts: [WaterVertexAttrs, WaterVertexAttrs, WaterVertexAttrs] = [vA, vB, vC];
  for (let i = 0; i < 3; i++) {
    const v = verts[i];
    wbuf.positions.push(v.x, v.y, v.z);
    wbuf.normals.push(nx, ny, nz);
    wbuf.isShallow.push(shallowVal);
    wbuf.waterFlows.push(v.fx, v.fz);
    wbuf.shoreDists.push(v.shoreDist);
    wbuf.waterModes.push(v.waterMode);
    wbuf.waterfallUvs.push(v.wfU, v.wfV);
    wbuf.uvFrames[0].push(v.uFrame0[0], v.uFrame0[1]);
    wbuf.uvFrames[1].push(v.uFrame1[0], v.uFrame1[1]);
    wbuf.uvFrames[2].push(v.uFrame2[0], v.uFrame2[1]);
  }
}

function resolveAtlasWaterFrames(
  atlas: TerrainAtlasData,
  waterKind: WaterKind,
): [UvRect, UvRect, UvRect] {
  return [
    atlas.resolveWaterUv(waterKind, 0),
    atlas.resolveWaterUv(waterKind, 1),
    atlas.resolveWaterUv(waterKind, 2),
  ];
}

function pushSurfaceWaterQuad(
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  waterFields: BramblesWaterFields,
  waterKind: WaterKind,
  lx: number,
  ly: number,
  wx0: number,
  wx1: number,
  wz0: number,
  wz1: number,
  wy: number,
): void {
  const shallowVal = waterKind === 'shallow' ? 1.0 : 0.0;
  const [f0, f1, f2] = resolveAtlasWaterFrames(atlas, waterKind);

  const flowNW = waterFields.cornerFlowAt(lx, ly);
  const flowSW = waterFields.cornerFlowAt(lx, ly + 1);
  const flowSE = waterFields.cornerFlowAt(lx + 1, ly + 1);
  const flowNE = waterFields.cornerFlowAt(lx + 1, ly);

  const dNW = waterFields.cornerShoreDistAt(lx, ly);
  const dSW = waterFields.cornerShoreDistAt(lx, ly + 1);
  const dSE = waterFields.cornerShoreDistAt(lx + 1, ly + 1);
  const dNE = waterFields.cornerShoreDistAt(lx + 1, ly);

  const vNW: WaterVertexAttrs = {
    x: wx0,
    y: wy,
    z: wz0,
    fx: flowNW.fx,
    fz: flowNW.fz,
    shoreDist: dNW,
    waterMode: 0.0,
    wfU: 0.0,
    wfV: 0.0,
    uFrame0: [f0.u0, f0.v0],
    uFrame1: [f1.u0, f1.v0],
    uFrame2: [f2.u0, f2.v0],
  };
  const vSW: WaterVertexAttrs = {
    x: wx0,
    y: wy,
    z: wz1,
    fx: flowSW.fx,
    fz: flowSW.fz,
    shoreDist: dSW,
    waterMode: 0.0,
    wfU: 0.0,
    wfV: 0.0,
    uFrame0: [f0.u0, f0.v1],
    uFrame1: [f1.u0, f1.v1],
    uFrame2: [f2.u0, f2.v1],
  };
  const vSE: WaterVertexAttrs = {
    x: wx1,
    y: wy,
    z: wz1,
    fx: flowSE.fx,
    fz: flowSE.fz,
    shoreDist: dSE,
    waterMode: 0.0,
    wfU: 0.0,
    wfV: 0.0,
    uFrame0: [f0.u1, f0.v1],
    uFrame1: [f1.u1, f1.v1],
    uFrame2: [f2.u1, f2.v1],
  };
  const vNE: WaterVertexAttrs = {
    x: wx1,
    y: wy,
    z: wz0,
    fx: flowNE.fx,
    fz: flowNE.fz,
    shoreDist: dNE,
    waterMode: 0.0,
    wfU: 0.0,
    wfV: 0.0,
    uFrame0: [f0.u1, f0.v0],
    uFrame1: [f1.u1, f1.v0],
    uFrame2: [f2.u1, f2.v0],
  };

  // Pick rotation-symmetric quad diagonal so concave/convex 90-degree bank corners curve smoothly
  if (dNW + dSE >= dNE + dSW) {
    pushWaterTri(wbuf, shallowVal, 0, 1, 0, vNW, vSW, vSE);
    pushWaterTri(wbuf, shallowVal, 0, 1, 0, vNW, vSE, vNE);
  } else {
    pushWaterTri(wbuf, shallowVal, 0, 1, 0, vNW, vSW, vNE);
    pushWaterTri(wbuf, shallowVal, 0, 1, 0, vSW, vSE, vNE);
  }
}

function pushWaterfallStripQuad(
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  x0: number,
  x1: number,
  yTop: number,
  zTop: number,
  yBot: number,
  zBot: number,
  u0: number,
  u1: number,
  vTop: number,
  vBot: number,
  dirSign: 1 | -1,
): void {
  const [f0, f1, f2] = resolveAtlasWaterFrames(atlas, 'waterfall');
  const dy = Math.max(1e-4, yTop - yBot);
  const dz = Math.abs(zBot - zTop);
  const nLen = Math.hypot(dy, dz) || 1;
  const ny = dz / nLen;
  const nz = (dirSign * dy) / nLen;

  if (dirSign === 1) {
    // Pouring South (+Z): TL(x0,top) -> BL(x0,bot) -> BR(x1,bot) -> TR(x1,top)
    const vTL: WaterVertexAttrs = {
      x: x0,
      y: yTop,
      z: zTop,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u0,
      wfV: vTop,
      uFrame0: [f0.u0, f0.v0],
      uFrame1: [f1.u0, f1.v0],
      uFrame2: [f2.u0, f2.v0],
    };
    const vBL: WaterVertexAttrs = {
      x: x0,
      y: yBot,
      z: zBot,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u0,
      wfV: vBot,
      uFrame0: [f0.u0, f0.v1],
      uFrame1: [f1.u0, f1.v1],
      uFrame2: [f2.u0, f2.v1],
    };
    const vBR: WaterVertexAttrs = {
      x: x1,
      y: yBot,
      z: zBot,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u1,
      wfV: vBot,
      uFrame0: [f0.u1, f0.v1],
      uFrame1: [f1.u1, f1.v1],
      uFrame2: [f2.u1, f2.v1],
    };
    const vTR: WaterVertexAttrs = {
      x: x1,
      y: yTop,
      z: zTop,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u1,
      wfV: vTop,
      uFrame0: [f0.u1, f0.v0],
      uFrame1: [f1.u1, f1.v0],
      uFrame2: [f2.u1, f2.v0],
    };
    pushWaterTri(wbuf, 0.0, 0, ny, nz, vTL, vBL, vBR);
    pushWaterTri(wbuf, 0.0, 0, ny, nz, vTL, vBR, vTR);
  } else {
    // Pouring North (-Z): TL(x1,top) -> BL(x1,bot) -> BR(x0,bot) -> TR(x0,top)
    const vTL: WaterVertexAttrs = {
      x: x1,
      y: yTop,
      z: zTop,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u1,
      wfV: vTop,
      uFrame0: [f0.u1, f0.v0],
      uFrame1: [f1.u1, f1.v0],
      uFrame2: [f2.u1, f2.v0],
    };
    const vBL: WaterVertexAttrs = {
      x: x1,
      y: yBot,
      z: zBot,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u1,
      wfV: vBot,
      uFrame0: [f0.u1, f0.v1],
      uFrame1: [f1.u1, f1.v1],
      uFrame2: [f2.u1, f2.v1],
    };
    const vBR: WaterVertexAttrs = {
      x: x0,
      y: yBot,
      z: zBot,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u0,
      wfV: vBot,
      uFrame0: [f0.u0, f0.v1],
      uFrame1: [f1.u0, f1.v1],
      uFrame2: [f2.u0, f2.v1],
    };
    const vTR: WaterVertexAttrs = {
      x: x0,
      y: yTop,
      z: zTop,
      fx: 0,
      fz: 0,
      shoreDist: MAX_SHORE_DIST,
      waterMode: 2.0,
      wfU: u0,
      wfV: vTop,
      uFrame0: [f0.u0, f0.v0],
      uFrame1: [f1.u0, f1.v0],
      uFrame2: [f2.u0, f2.v0],
    };
    pushWaterTri(wbuf, 0.0, 0, ny, nz, vTL, vBL, vBR);
    pushWaterTri(wbuf, 0.0, 0, ny, nz, vTL, vBR, vTR);
  }
}

function pushPlungeBoilQuad(
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  u0: number,
  u1: number,
  distAtZ0: number,
  distAtZ1: number,
): void {
  const [f0, f1, f2] = resolveAtlasWaterFrames(atlas, 'shallow');
  const vNW: WaterVertexAttrs = {
    x: x0,
    y,
    z: z0,
    fx: 0,
    fz: 0,
    shoreDist: MAX_SHORE_DIST,
    waterMode: 3.0,
    wfU: u0,
    wfV: distAtZ0,
    uFrame0: [f0.u0, f0.v0],
    uFrame1: [f1.u0, f1.v0],
    uFrame2: [f2.u0, f2.v0],
  };
  const vSW: WaterVertexAttrs = {
    x: x0,
    y,
    z: z1,
    fx: 0,
    fz: 0,
    shoreDist: MAX_SHORE_DIST,
    waterMode: 3.0,
    wfU: u0,
    wfV: distAtZ1,
    uFrame0: [f0.u0, f0.v1],
    uFrame1: [f1.u0, f1.v1],
    uFrame2: [f2.u0, f2.v1],
  };
  const vSE: WaterVertexAttrs = {
    x: x1,
    y,
    z: z1,
    fx: 0,
    fz: 0,
    shoreDist: MAX_SHORE_DIST,
    waterMode: 3.0,
    wfU: u1,
    wfV: distAtZ1,
    uFrame0: [f0.u1, f0.v1],
    uFrame1: [f1.u1, f1.v1],
    uFrame2: [f2.u1, f2.v1],
  };
  const vNE: WaterVertexAttrs = {
    x: x1,
    y,
    z: z0,
    fx: 0,
    fz: 0,
    shoreDist: MAX_SHORE_DIST,
    waterMode: 3.0,
    wfU: u1,
    wfV: distAtZ0,
    uFrame0: [f0.u1, f0.v0],
    uFrame1: [f1.u1, f1.v0],
    uFrame2: [f2.u1, f2.v0],
  };
  pushWaterTri(wbuf, 1.0, 0, 1, 0, vNW, vSW, vSE);
  pushWaterTri(wbuf, 1.0, 0, 1, 0, vNW, vSE, vNE);
}

export function computeBramblesWaterFields(
  map: BramblesMapData,
  heightfield: BramblesHeightfield,
): BramblesWaterFields {
  const width = heightfield.width;
  const height = heightfield.height;
  const totalCells = width * height;
  const cornerStride = width + 1;
  const totalCorners = cornerStride * (height + 1);

  const safeCellAt = (lx: number, ly: number): CellColumnSpec | null => {
    if (lx < 0 || lx >= width || ly < 0 || ly >= height) {
      return null;
    }
    return heightfield.cellAt(lx, ly);
  };

  // 1. Parse hydrology_graph directed segments & source/sink basin exclusions
  const hydro = (map as { hydrology_graph?: HydrologyGraphSpec }).hydrology_graph;
  const nodeById = new Map<string, HydrologyNodeSpec>();
  const rawNodes = hydro?.nodes ?? [];
  for (let i = 0; i < rawNodes.length; i++) {
    const n = rawNodes[i];
    if (n) {
      nodeById.set(n.id, n);
    }
  }

  interface LocalSegment {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    ux: number;
    uz: number;
    len: number;
    maxDist: number;
    sourceExcludeAlong: number;
    sinkExcludeRadius: number;
    impoundedKind: 'none' | 'dam' | 'sluice';
  }

  const damBackwaterNodes: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < rawNodes.length; i++) {
    const n = rawNodes[i];
    if (n && (n.kind === 'dam' || n.kind === 'y_sluice')) {
      const p = worldToLocal(map.window, n.x, n.y);
      damBackwaterNodes.push({ x: p.lx + 0.5, z: p.ly + 0.5 });
    }
  }

  const localSegments: LocalSegment[] = [];
  const rawSegments = hydro?.segments ?? [];
  for (let i = 0; i < rawSegments.length; i++) {
    const seg = rawSegments[i];
    if (!seg) {
      continue;
    }
    const fromNode = nodeById.get(seg.from);
    const toNode = nodeById.get(seg.to);
    if (!fromNode || !toNode) {
      continue;
    }
    const pA = worldToLocal(map.window, fromNode.x, fromNode.y);
    const pB = worldToLocal(map.window, toNode.x, toNode.y);
    const dx = pB.lx - pA.lx;
    const dz = pB.ly - pA.ly;
    const len = Math.hypot(dx, dz);
    if (len <= 1e-4) {
      continue;
    }
    const srcRadius = fromNode.kind === 'source' ? (fromNode.radius ?? 5) : 0;
    const sinkRadius = toNode.kind === 'local_sink' ? (toNode.radius ?? 5) : 0;
    const impoundedKind: 'none' | 'dam' | 'sluice' =
      toNode.kind === 'dam' ? 'dam' : toNode.kind === 'y_sluice' ? 'sluice' : 'none';
    localSegments.push({
      ax: pA.lx + 0.5,
      az: pA.ly + 0.5,
      bx: pB.lx + 0.5,
      bz: pB.ly + 0.5,
      ux: dx / len,
      uz: dz / len,
      len,
      maxDist: (seg.width ?? 3) * 0.5 + 0.45,
      sourceExcludeAlong: srcRadius > 2 ? srcRadius - 2 : 0,
      sinkExcludeRadius: sinkRadius > 0 ? Math.max(1.8, sinkRadius * 0.45) : 0,
      impoundedKind,
    });
  }

  // Collect waterfall cells and their downstream pour direction for tailrace boosts
  const waterfallTailraces: Array<{ x: number; z: number; dz: 1 | -1 }> = [];
  for (let ly = 0; ly < height; ly++) {
    for (let lx = 0; lx < width; lx++) {
      if (heightfield.cellAt(lx, ly).waterKind !== 'waterfall') {
        continue;
      }
      const cN = safeCellAt(lx, ly - 1);
      const cS = safeCellAt(lx, ly + 1);
      const isDripVeil = Boolean(
        cN &&
        cN.waterKind !== 'none' &&
        !cN.isDeckSpan &&
        cS &&
        cS.waterKind !== 'none' &&
        !cS.isDeckSpan,
      );
      const dz: 1 | -1 = isDripVeil
        ? 1
        : effectiveWaterfallNeighbourScore(cN) < effectiveWaterfallNeighbourScore(cS)
          ? -1
          : 1;
      waterfallTailraces.push({ x: lx + 0.5, z: ly + 0.5, dz });
    }
  }

  const cellFlow = new Float32Array(totalCells * 2);
  const seededMask = new Uint8Array(totalCells);

  // Pass 1A: Explicit current tiles ('1'..'4'), directed hydrology_graph segments & waterfall tailraces
  for (let ly = 0; ly < height; ly++) {
    for (let lx = 0; lx < width; lx++) {
      const idx = ly * width + lx;
      const cell = heightfield.cellAt(lx, ly);
      if (cell.waterKind === 'none') {
        continue;
      }

      if (cell.waterKind === 'current_n' || cell.char === '1') {
        cellFlow[idx * 2] = 0.0;
        cellFlow[idx * 2 + 1] = -1.0;
        seededMask[idx] = 1;
        continue;
      }
      if (cell.waterKind === 'current_s' || cell.char === '2') {
        cellFlow[idx * 2] = 0.0;
        cellFlow[idx * 2 + 1] = 1.0;
        seededMask[idx] = 1;
        continue;
      }
      if (cell.waterKind === 'current_e' || cell.char === '3') {
        cellFlow[idx * 2] = 1.0;
        cellFlow[idx * 2 + 1] = 0.0;
        seededMask[idx] = 1;
        continue;
      }
      if (cell.waterKind === 'current_w' || cell.char === '4') {
        cellFlow[idx * 2] = -1.0;
        cellFlow[idx * 2 + 1] = 0.0;
        seededMask[idx] = 1;
        continue;
      }

      const px = lx + 0.5;
      const pz = ly + 0.5;
      let accX = 0.0;
      let accZ = 0.0;
      let weightedSpeedSum = 0.0;
      let totalSegWeight = 0.0;

      for (let s = 0; s < localSegments.length; s++) {
        const seg = localSegments[s];
        if (!seg) {
          continue;
        }
        const relX = px - seg.ax;
        const relZ = pz - seg.az;
        const along = relX * seg.ux + relZ * seg.uz;
        if (along < -1.25 || along > seg.len + 1.25) {
          continue;
        }
        if (seg.sourceExcludeAlong > 0 && along < seg.sourceExcludeAlong) {
          continue;
        }
        if (seg.sinkExcludeRadius > 0) {
          const distSink = Math.hypot(px - seg.bx, pz - seg.bz);
          if (distSink < seg.sinkExcludeRadius) {
            continue;
          }
        }
        const clampedAlong = Math.max(0, Math.min(seg.len, along));
        const nearX = seg.ax + seg.ux * clampedAlong;
        const nearZ = seg.az + seg.uz * clampedAlong;
        const perpDist = Math.hypot(px - nearX, pz - nearZ);
        if (perpDist <= seg.maxDist) {
          const w = 1.0 - (perpDist / (seg.maxDist + 0.5)) * 0.25;
          let segSpeed = 0.82 + 0.16 * w;
          if (seg.impoundedKind === 'dam') {
            const distToDam = Math.max(0, seg.len - clampedAlong);
            const nearDamT = Math.min(1.0, distToDam / 4.0);
            segSpeed = 0.28 + 0.08 * nearDamT;
          } else if (seg.impoundedKind === 'sluice') {
            segSpeed = 0.31 + 0.05 * w;
          }
          accX += seg.ux * w;
          accZ += seg.uz * w;
          weightedSpeedSum += segSpeed * w;
          totalSegWeight += w;
        }
      }

      // Free-falling waterfall tailraces within 2.5 tiles downstream (unless pooled behind a dam/sluice)
      let nearImpoundedGate = false;
      for (let b = 0; b < damBackwaterNodes.length; b++) {
        const dn = damBackwaterNodes[b];
        if (dn && Math.hypot(px - dn.x, pz - dn.z) <= 4.5) {
          nearImpoundedGate = true;
          break;
        }
      }
      if (!nearImpoundedGate) {
        for (let t = 0; t < waterfallTailraces.length; t++) {
          const wf = waterfallTailraces[t];
          if (!wf) {
            continue;
          }
          const downDist = (pz - wf.z) * wf.dz;
          const latDist = Math.abs(px - wf.x);
          if (downDist >= -0.25 && downDist <= 2.5 && latDist <= 0.75) {
            const tw = 1.0 - Math.max(0, downDist) / 3.2;
            const tailSpeed = 0.78 + 0.18 * tw;
            accZ += wf.dz * tw;
            weightedSpeedSum += tailSpeed * tw;
            totalSegWeight += tw;
          }
        }
      }

      const accLen = Math.hypot(accX, accZ);
      if (accLen > 1e-4 && totalSegWeight > 0) {
        const speed = weightedSpeedSum / totalSegWeight;
        cellFlow[idx * 2] = (accX / accLen) * speed;
        cellFlow[idx * 2 + 1] = (accZ / accLen) * speed;
        seededMask[idx] = 1;
      }
    }
  }

  // Pass 1B: Narrow-channel fallback (width <= 4 tiles, calm wide basins stay (0, 0))
  const countSpan = (lx: number, ly: number, dx: number, dz: number, maxSteps: number): number => {
    let steps = 0;
    for (let k = 1; k <= maxSteps; k++) {
      const c = safeCellAt(lx + dx * k, ly + dz * k);
      if (c && c.waterKind !== 'none') {
        steps++;
      } else {
        break;
      }
    }
    return steps;
  };

  for (let ly = 0; ly < height; ly++) {
    for (let lx = 0; lx < width; lx++) {
      const idx = ly * width + lx;
      if (seededMask[idx] === 1) {
        continue;
      }
      const cell = heightfield.cellAt(lx, ly);
      if (cell.waterKind === 'none') {
        continue;
      }

      const dryN = isDryShoreBank(safeCellAt(lx, ly - 1));
      const dryS = isDryShoreBank(safeCellAt(lx, ly + 1));
      const dryW = isDryShoreBank(safeCellAt(lx - 1, ly));
      const dryE = isDryShoreBank(safeCellAt(lx + 1, ly));

      const spanNS = 1 + countSpan(lx, ly, 0, -1, 5) + countSpan(lx, ly, 0, 1, 5);
      const spanWE = 1 + countSpan(lx, ly, -1, 0, 5) + countSpan(lx, ly, 1, 0, 5);

      const strictHoriz = dryN && dryS && !dryW && !dryE;
      const strictVert = dryW && dryE && !dryN && !dryS;
      const corridorHoriz = spanNS <= 4 && spanWE >= 6;
      const corridorVert = spanWE <= 4 && spanNS >= 6;

      if (strictHoriz || corridorHoriz) {
        // Orient toward any seeded downstream flow along +/-X, matching gentle canal speed
        let signX = 1.0;
        let refSpeed = 0.34;
        for (let step = 1; step <= 6; step++) {
          const rIdx = lx + step < width ? ly * width + (lx + step) : -1;
          const lIdx = lx - step >= 0 ? ly * width + (lx - step) : -1;
          if (rIdx >= 0 && seededMask[rIdx] === 1 && Math.abs(cellFlow[rIdx * 2] ?? 0) > 0.1) {
            const rFx = cellFlow[rIdx * 2] ?? 0.34;
            signX = rFx >= 0 ? 1.0 : -1.0;
            refSpeed = Math.min(0.55, Math.abs(rFx));
            break;
          }
          if (lIdx >= 0 && seededMask[lIdx] === 1 && Math.abs(cellFlow[lIdx * 2] ?? 0) > 0.1) {
            const lFx = cellFlow[lIdx * 2] ?? 0.34;
            signX = lFx >= 0 ? 1.0 : -1.0;
            refSpeed = Math.min(0.55, Math.abs(lFx));
            break;
          }
        }
        cellFlow[idx * 2] = refSpeed * signX;
        cellFlow[idx * 2 + 1] = 0.0;
      } else if (strictVert || corridorVert) {
        let signZ = 1.0;
        let refSpeed = 0.34;
        for (let step = 1; step <= 6; step++) {
          const dIdx = ly + step < height ? (ly + step) * width + lx : -1;
          const uIdx = ly - step >= 0 ? (ly - step) * width + lx : -1;
          if (dIdx >= 0 && seededMask[dIdx] === 1 && Math.abs(cellFlow[dIdx * 2 + 1] ?? 0) > 0.1) {
            const dFz = cellFlow[dIdx * 2 + 1] ?? 0.34;
            signZ = dFz >= 0 ? 1.0 : -1.0;
            refSpeed = Math.min(0.55, Math.abs(dFz));
            break;
          }
          if (uIdx >= 0 && seededMask[uIdx] === 1 && Math.abs(cellFlow[uIdx * 2 + 1] ?? 0) > 0.1) {
            const uFz = cellFlow[uIdx * 2 + 1] ?? 0.34;
            signZ = uFz >= 0 ? 1.0 : -1.0;
            refSpeed = Math.min(0.55, Math.abs(uFz));
            break;
          }
        }
        cellFlow[idx * 2] = 0.0;
        cellFlow[idx * 2 + 1] = refSpeed * signZ;
      }
    }
  }

  // Pass 1C: 3 bounded Jacobi smoothing passes over connected water cells
  const scratchFlow = new Float32Array(totalCells * 2);
  const dirs4: readonly [number, number][] = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  for (let pass = 0; pass < 3; pass++) {
    for (let ly = 0; ly < height; ly++) {
      for (let lx = 0; lx < width; lx++) {
        const idx = ly * width + lx;
        const cell = heightfield.cellAt(lx, ly);
        if (cell.waterKind === 'none') {
          scratchFlow[idx * 2] = 0;
          scratchFlow[idx * 2 + 1] = 0;
          continue;
        }
        const selfWeight = seededMask[idx] === 1 ? 2.0 : 1.0;
        let sumX = (cellFlow[idx * 2] ?? 0) * selfWeight;
        let sumZ = (cellFlow[idx * 2 + 1] ?? 0) * selfWeight;
        let sumW = selfWeight;

        for (let d = 0; d < 4; d++) {
          const delta = dirs4[d];
          if (!delta) {
            continue;
          }
          const nx = lx + delta[0];
          const ny = ly + delta[1];
          const nCell = safeCellAt(nx, ny);
          if (nCell && nCell.waterKind !== 'none') {
            const nIdx = ny * width + nx;
            sumX += cellFlow[nIdx * 2] ?? 0;
            sumZ += cellFlow[nIdx * 2 + 1] ?? 0;
            sumW += 1.0;
          }
        }

        scratchFlow[idx * 2] = sumX / sumW;
        scratchFlow[idx * 2 + 1] = sumZ / sumW;
      }
    }
    cellFlow.set(scratchFlow);
  }

  // Pass 1D: Sample connected water flow at all (width + 1) x (height + 1) grid corners
  const cornerFlow = new Float32Array(totalCorners * 2);
  for (let vz = 0; vz <= height; vz++) {
    for (let vx = 0; vx <= width; vx++) {
      const cIdx = vz * cornerStride + vx;
      let sumX = 0.0;
      let sumZ = 0.0;
      let count = 0;
      for (let oz = -1; oz <= 0; oz++) {
        for (let ox = -1; ox <= 0; ox++) {
          const cx = vx + ox;
          const cz = vz + oz;
          const c = safeCellAt(cx, cz);
          if (c && c.waterKind !== 'none') {
            const cellIdx = cz * width + cx;
            sumX += cellFlow[cellIdx * 2] ?? 0;
            sumZ += cellFlow[cellIdx * 2 + 1] ?? 0;
            count++;
          }
        }
      }
      if (count > 0) {
        cornerFlow[cIdx * 2] = sumX / count;
        cornerFlow[cIdx * 2 + 1] = sumZ / count;
      }
    }
  }

  // 2. Smooth Corner Shore-Distance Field (0.0 at shore bank corners, 8-pass chamfer propagation)
  const cornerShoreDist = new Float32Array(totalCorners);
  for (let vz = 0; vz <= height; vz++) {
    for (let vx = 0; vx <= width; vx++) {
      const cIdx = vz * cornerStride + vx;
      const cNW = safeCellAt(vx - 1, vz - 1);
      const cNE = safeCellAt(vx, vz - 1);
      const cSW = safeCellAt(vx - 1, vz);
      const cSE = safeCellAt(vx, vz);
      const touchesDryBank =
        isDryShoreBank(cNW) || isDryShoreBank(cNE) || isDryShoreBank(cSW) || isDryShoreBank(cSE);
      cornerShoreDist[cIdx] = touchesDryBank ? 0.0 : MAX_SHORE_DIST;
    }
  }

  const scratchDist = new Float32Array(totalCorners);
  for (let pass = 0; pass < SHORE_CHAMFER_PASSES; pass++) {
    scratchDist.set(cornerShoreDist);
    for (let vz = 0; vz <= height; vz++) {
      for (let vx = 0; vx <= width; vx++) {
        const cIdx = vz * cornerStride + vx;
        let best = cornerShoreDist[cIdx] ?? MAX_SHORE_DIST;
        if (best <= 0.0) {
          continue;
        }
        for (let dz = -1; dz <= 1; dz++) {
          const nz = vz + dz;
          if (nz < 0 || nz > height) {
            continue;
          }
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dz === 0) {
              continue;
            }
            const nx = vx + dx;
            if (nx < 0 || nx > width) {
              continue;
            }
            const stepCost = dx !== 0 && dz !== 0 ? 1.414 : 1.0;
            const cand = (cornerShoreDist[nz * cornerStride + nx] ?? MAX_SHORE_DIST) + stepCost;
            if (cand < best) {
              best = cand;
            }
          }
        }
        scratchDist[cIdx] = Math.min(MAX_SHORE_DIST, best);
      }
    }
    cornerShoreDist.set(scratchDist);
  }

  const cellFlowAt = (lx: number, ly: number): { fx: number; fz: number } => {
    const ix = Math.max(0, Math.min(width - 1, Math.floor(lx)));
    const iy = Math.max(0, Math.min(height - 1, Math.floor(ly)));
    const idx = (iy * width + ix) * 2;
    return { fx: cellFlow[idx] ?? 0, fz: cellFlow[idx + 1] ?? 0 };
  };

  const cellFlowAtWorld = (wx: number, wy: number): { fx: number; fz: number } => {
    const local = worldToLocal(map.window, wx, wy);
    return cellFlowAt(local.lx, local.ly);
  };

  const cornerFlowAt = (vx: number, vz: number): { fx: number; fz: number } => {
    const ix = Math.max(0, Math.min(width, Math.round(vx)));
    const iz = Math.max(0, Math.min(height, Math.round(vz)));
    const idx = (iz * cornerStride + ix) * 2;
    return { fx: cornerFlow[idx] ?? 0, fz: cornerFlow[idx + 1] ?? 0 };
  };

  const cornerShoreDistAt = (vx: number, vz: number): number => {
    const ix = Math.max(0, Math.min(width, Math.round(vx)));
    const iz = Math.max(0, Math.min(height, Math.round(vz)));
    return cornerShoreDist[iz * cornerStride + ix] ?? MAX_SHORE_DIST;
  };

  return {
    width,
    height,
    cellFlow,
    cornerFlow,
    cornerShoreDist,
    cellFlowAt,
    cellFlowAtWorld,
    cornerFlowAt,
    cornerShoreDistAt,
  };
}

export function buildBramblesTerrainGroup(
  map: BramblesMapData,
  heightfield: BramblesHeightfield,
  atlas: TerrainAtlasData,
): TerrainMeshHandle {
  const group = new THREE.Group();
  group.name = 'BramblesTerrainGroup';

  const waterFields = computeBramblesWaterFields(map, heightfield);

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
  terrainMat.customProgramCacheKey = () => 'brambles-terrain-tiled-cel-v3';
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
    ...createDefaultCelUniforms(),
    uWaterTime: { value: 0.0 },
    uWaterDayNightTint: { value: new THREE.Vector3(1, 1, 1) },
    uWaterSnowCover: { value: 0.0 },
  };
  (waterMat.userData as { celUniforms?: CelUniforms }).celUniforms = waterUniforms;
  waterMat.customProgramCacheKey = () => 'brambles-water-cel-v6';
  waterMat.onBeforeCompile = (shader) => {
    applyWaterCelShaderPatch(shader, waterUniforms);
  };

  const terrainCreaseMat = createCelCreaseMaterial({
    color: 0x2d2019,
    opacity: 0.64,
    viewDepthBias: 0.008,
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
      waterFlows: [],
      shoreDists: [],
      waterModes: [],
      waterfallUvs: [],
      uvFrames: [[], [], []],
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

          // Animated 3-part Wind Waker water, stone waterfall spouts & plunge-pool boils (64x64 sectors)
          if (cell.waterKind !== 'none') {
            const wsx = Math.min(waterSectorsX - 1, Math.floor(lx / WATER_SECTOR_SIZE));
            const wsy = Math.min(waterSectorsY - 1, Math.floor(ly / WATER_SECTOR_SIZE));
            const sectorWaterBuf = waterSectorBufs[wsy * waterSectorsX + wsx];
            if (sectorWaterBuf) {
              emitCellWater(
                buf,
                sectorWaterBuf,
                atlas,
                heightfield,
                waterFields,
                cell,
                lx,
                ly,
                cellN,
                cellS,
                cellW,
                cellE,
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
      chunkMesh.matrixAutoUpdate = false;
      chunkMesh.updateMatrix();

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
        creaseLines.matrixAutoUpdate = false;
        creaseLines.updateMatrix();
        chunkMesh.add(creaseLines);
        creaseLinesList.push(creaseLines);
      }

      group.add(chunkMesh);
    }
  }

  // Build frustum-culled 64x64 sector water meshes (skipping empty sectors)
  const waterSectors: Array<{
    geo: THREE.BufferGeometry;
    uvFrames: [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  }> = [];
  let namedPrimaryWater = false;

  for (let wsy = 0; wsy < waterSectorsY; wsy++) {
    for (let wsx = 0; wsx < waterSectorsX; wsx++) {
      const wbuf = waterSectorBufs[wsy * waterSectorsX + wsx];
      if (!wbuf || wbuf.positions.length === 0) {
        continue;
      }

      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wbuf.positions, 3));
      waterGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wbuf.normals, 3));
      waterGeo.setAttribute('aIsShallow', new THREE.Float32BufferAttribute(wbuf.isShallow, 1));
      waterGeo.setAttribute('aWaterFlow', new THREE.Float32BufferAttribute(wbuf.waterFlows, 2));
      waterGeo.setAttribute('aShoreDist', new THREE.Float32BufferAttribute(wbuf.shoreDists, 1));
      waterGeo.setAttribute('aWaterMode', new THREE.Float32BufferAttribute(wbuf.waterModes, 1));
      waterGeo.setAttribute('aWaterfallUv', new THREE.Float32BufferAttribute(wbuf.waterfallUvs, 2));

      const uvFrames: [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute] = [
        new THREE.Float32BufferAttribute(wbuf.uvFrames[0], 2),
        new THREE.Float32BufferAttribute(wbuf.uvFrames[1], 2),
        new THREE.Float32BufferAttribute(wbuf.uvFrames[2], 2),
      ];
      waterGeo.setAttribute('uv', uvFrames[0]);
      waterGeo.computeBoundingBox();
      waterGeo.computeBoundingSphere();

      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.name = namedPrimaryWater ? `BramblesWaterMesh_${wsx}_${wsy}` : 'BramblesWaterMesh';
      namedPrimaryWater = true;
      waterMesh.castShadow = false;
      waterMesh.receiveShadow = true;
      waterMesh.frustumCulled = true;
      waterMesh.matrixAutoUpdate = false;
      waterMesh.updateMatrix();
      group.add(waterMesh);
      waterSectors.push({ geo: waterGeo, uvFrames });
    }
  }

  let currentWaterFrame = 0;
  let lastElapsedSec: number | null = null;
  let accumWaterTime = 0;
  let currentWaterSpeedScale = 1.0;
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
    setDayNightSample(sample: DayNightSample): void {
      updateMaterialCelDayNight(terrainMat, sample);
      updateMaterialCelDayNight(waterMat, sample);
      waterUniforms.uWaterDayNightTint.value.set(
        sample.waterTint.r,
        sample.waterTint.g,
        sample.waterTint.b,
      );
    },
    setWeatherState(waterSpeedScale: number, stormBlend: number, snowCover = 0): void {
      currentWaterSpeedScale = Number.isFinite(waterSpeedScale)
        ? Math.max(0, waterSpeedScale)
        : 1.0;
      const clampedStorm = Number.isFinite(stormBlend)
        ? THREE.MathUtils.clamp(stormBlend, 0, 1)
        : 0;
      const clampedSnow = Number.isFinite(snowCover) ? THREE.MathUtils.clamp(snowCover, 0, 1) : 0;
      updateMaterialCelSnowCover(terrainMat, clampedSnow);
      waterUniforms.uWaterSnowCover.value = clampedSnow;
      const stormRoughness = THREE.MathUtils.lerp(0.92, 0.56, clampedStorm);
      terrainMat.roughness = THREE.MathUtils.lerp(stormRoughness, 0.86, clampedSnow);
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
      if (lastElapsedSec === null) {
        accumWaterTime = clampedSec * currentWaterSpeedScale;
      } else {
        const dt = clampedSec - lastElapsedSec;
        if (dt > 0) {
          accumWaterTime += dt * currentWaterSpeedScale;
        } else if (dt < 0) {
          accumWaterTime = clampedSec * currentWaterSpeedScale;
        }
      }
      lastElapsedSec = clampedSec;
      waterUniforms.uWaterTime.value = accumWaterTime;
      const nextFrame = Math.floor(accumWaterTime * WATER_FPS) % 3;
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
      terrainMat.dispose();
      waterMat.dispose();
      terrainCreaseMat.dispose();
      terrainTex.dispose();
    },
  };
}

function isDryShoreBank(neighbour: CellColumnSpec | null): boolean {
  return Boolean(neighbour && neighbour.waterKind === 'none' && !neighbour.isDeckSpan);
}

function findHorizontalWaterfallRun(
  heightfield: BramblesHeightfield,
  lx: number,
  ly: number,
): { runStartLx: number; runEndLx: number } {
  let runStartLx = lx;
  for (let step = 1; step <= heightfield.width; step++) {
    const tx = lx - step;
    if (tx >= 0 && heightfield.cellAt(tx, ly).waterKind === 'waterfall') {
      runStartLx = tx;
    } else {
      break;
    }
  }

  let runEndLx = lx;
  for (let step = 1; step <= heightfield.width; step++) {
    const tx = lx + step;
    if (tx < heightfield.width && heightfield.cellAt(tx, ly).waterKind === 'waterfall') {
      runEndLx = tx;
    } else {
      break;
    }
  }

  return { runStartLx, runEndLx };
}

function effectiveWaterfallNeighbourScore(c: CellColumnSpec | null): number {
  if (!c) {
    return 0;
  }
  if (c.waterKind !== 'none') {
    return c.waterY - 0.5;
  }
  if (c.isDeckSpan) {
    return c.yUnderFloor;
  }
  return c.yTop;
}

function emitCurvedWaterfallSheet(
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  x0: number,
  x1: number,
  u0: number,
  u1: number,
  crestY: number,
  lipDrop: number,
  poolY: number,
  zOrigin: number,
  dirSign: 1 | -1,
): number {
  const y0 = crestY;
  const y1 = crestY - lipDrop * 0.2;
  const y2 = crestY - lipDrop * 0.55;
  const y3 = crestY - lipDrop;
  const y4 = poolY;

  const z0 = zOrigin;
  const z1 = zOrigin + dirSign * 0.09;
  const z2 = zOrigin + dirSign * 0.17;
  const z3 = zOrigin + dirSign * 0.22;
  const z4 = zOrigin + dirSign * 0.25;

  pushWaterfallStripQuad(wbuf, atlas, x0, x1, y0, z0, y1, z1, u0, u1, 0.0, 0.05, dirSign);
  pushWaterfallStripQuad(wbuf, atlas, x0, x1, y1, z1, y2, z2, u0, u1, 0.05, 0.1, dirSign);
  pushWaterfallStripQuad(wbuf, atlas, x0, x1, y2, z2, y3, z3, u0, u1, 0.1, 0.14, dirSign);
  pushWaterfallStripQuad(wbuf, atlas, x0, x1, y3, z3, y4, z4, u0, u1, 0.14, 1.0, dirSign);

  return z4;
}

function emitCellWater(
  chunkBuf: ChunkBuffers,
  wbuf: WaterBuffers,
  atlas: TerrainAtlasData,
  heightfield: BramblesHeightfield,
  waterFields: BramblesWaterFields,
  cell: CellColumnSpec,
  lx: number,
  ly: number,
  cellN: CellColumnSpec | null,
  cellS: CellColumnSpec | null,
  cellW: CellColumnSpec | null,
  cellE: CellColumnSpec | null,
): void {
  const x0 = lx;
  const x1 = lx + 1;
  const z0 = ly;
  const z1 = ly + 1;

  const dryN = isDryShoreBank(cellN);
  const dryS = isDryShoreBank(cellS);
  const dryW = isDryShoreBank(cellW);
  const dryE = isDryShoreBank(cellE);

  const wx0 = dryW ? x0 + SHORE_FOAM_INSET : x0;
  const wx1 = dryE ? x1 - SHORE_FOAM_INSET : x1;
  const wz0 = dryN ? z0 + SHORE_FOAM_INSET : z0;
  const wz1 = dryS ? z1 - SHORE_FOAM_INSET : z1;

  if (cell.waterKind !== 'waterfall') {
    pushSurfaceWaterQuad(
      wbuf,
      atlas,
      waterFields,
      cell.waterKind,
      lx,
      ly,
      wx0,
      wx1,
      wz0,
      wz1,
      cell.waterY,
    );
    return;
  }

  // Group contiguous horizontal runs of '|' waterfall cells
  const { runStartLx, runEndLx } = findHorizontalWaterfallRun(heightfield, lx, ly);
  const midLx = Math.floor((runStartLx + runEndLx) * 0.5);
  const midN = ly - 1 >= 0 ? heightfield.cellAt(midLx, ly - 1) : null;
  const midS = ly + 1 < heightfield.height ? heightfield.cellAt(midLx, ly + 1) : null;

  const isRiverDripVeil = Boolean(
    midN &&
    midN.waterKind !== 'none' &&
    !midN.isDeckSpan &&
    midS &&
    midS.waterKind !== 'none' &&
    !midS.isDeckSpan,
  );

  const masonryUv = atlas.resolveBuildingUv('dam_masonry');
  const parapetUv = atlas.resolveBuildingUv('dam_parapet');
  const uAcross0 = lx - runStartLx;
  const uAcross1 = lx + 1 - runStartLx;

  if (isRiverDripVeil && midN && midS) {
    // 1. River Drip-Veil Waterfall (e.g. (153..155, 589) Briar Brook North of Owl Dam)
    const wy = Math.min(cell.waterY, midN.waterY, midS.waterY);
    pushSurfaceWaterQuad(wbuf, atlas, waterFields, 'deep', lx, ly, wx0, wx1, wz0, wz1, wy);

    // Stone Weir / Aqueduct Spout Arch: twin 0.45 x 1.65 x 0.65 outer piers + overhead y=1.28..1.52 lintel
    if (lx === runStartLx) {
      emitBox(
        chunkBuf,
        lx - 0.4,
        lx + 0.05,
        -0.13,
        1.52,
        ly + 0.175,
        ly + 0.825,
        parapetUv,
        masonryUv,
        false,
      );
    }
    if (lx === runEndLx) {
      emitBox(
        chunkBuf,
        lx + 0.95,
        lx + 1.4,
        -0.13,
        1.52,
        ly + 0.175,
        ly + 0.825,
        parapetUv,
        masonryUv,
        false,
      );
    }
    emitBox(chunkBuf, lx, lx + 1, 1.28, 1.52, ly + 0.2, ly + 0.64, parapetUv, masonryUv, true, {
      n: false,
      s: false,
      w: lx > runStartLx,
      e: lx < runEndLx,
    });

    const curtainX0 = lx === runStartLx ? lx + 0.05 : lx;
    const curtainX1 = lx === runEndLx ? lx + 0.95 : lx + 1;
    const zImpact = emitCurvedWaterfallSheet(
      wbuf,
      atlas,
      curtainX0,
      curtainX1,
      uAcross0,
      uAcross1,
      1.32,
      0.2,
      wy,
      ly + 0.5,
      1,
    );

    const boilY = wy + 0.012;
    pushPlungeBoilQuad(
      wbuf,
      atlas,
      curtainX0,
      curtainX1,
      zImpact - 0.65,
      zImpact,
      boilY,
      uAcross0,
      uAcross1,
      1.0,
      0.0,
    );
    pushPlungeBoilQuad(
      wbuf,
      atlas,
      curtainX0,
      curtainX1,
      zImpact,
      zImpact + 0.65,
      boilY,
      uAcross0,
      uAcross1,
      0.0,
      1.0,
    );
    return;
  }

  // 2. Cliff / Ravine Sluice Waterfall (e.g. (179..181, 581) & (179..181, 583))
  const scoreN = effectiveWaterfallNeighbourScore(midN);
  const scoreS = effectiveWaterfallNeighbourScore(midS);
  const pourDir: 'n' | 's' = scoreN < scoreS ? 'n' : 's';
  const dirSign: 1 | -1 = pourDir === 's' ? 1 : -1;
  const lowerCell = pourDir === 's' ? midS : midN;

  let poolY = cell.waterY;
  if (lowerCell) {
    if (lowerCell.waterKind !== 'none') {
      poolY = Math.min(cell.waterY, lowerCell.waterY);
    } else if (lowerCell.isDeckSpan) {
      poolY = Math.min(cell.waterY, lowerCell.yUnderFloor + 0.02);
    } else if (lowerCell.yTop < cell.waterY) {
      poolY = lowerCell.yTop + 0.02;
    }
  }

  pushSurfaceWaterQuad(wbuf, atlas, waterFields, 'deep', lx, ly, wx0, wx1, wz0, wz1, poolY);

  // Stone sluice lip at y = +0.78 on the upper headwall edge
  if (pourDir === 's') {
    emitBox(chunkBuf, lx, lx + 1, cell.yTop, 0.78, ly, ly + 0.26, parapetUv, masonryUv, false, {
      n: false,
      s: false,
      w: lx > runStartLx,
      e: lx < runEndLx,
    });
  } else {
    emitBox(chunkBuf, lx, lx + 1, cell.yTop, 0.78, ly + 0.74, ly + 1, parapetUv, masonryUv, false, {
      n: false,
      s: false,
      w: lx > runStartLx,
      e: lx < runEndLx,
    });
  }

  const zOrigin = pourDir === 's' ? ly + 0.22 : ly + 0.78;
  const zImpact = emitCurvedWaterfallSheet(
    wbuf,
    atlas,
    wx0,
    wx1,
    uAcross0,
    uAcross1,
    0.8,
    0.18,
    poolY,
    zOrigin,
    dirSign,
  );

  const boilY = poolY + 0.012;
  if (pourDir === 's') {
    pushPlungeBoilQuad(
      wbuf,
      atlas,
      wx0,
      wx1,
      Math.max(ly + 0.24, zImpact - 0.22),
      zImpact,
      boilY,
      uAcross0,
      uAcross1,
      0.45,
      0.0,
    );
    pushPlungeBoilQuad(
      wbuf,
      atlas,
      wx0,
      wx1,
      zImpact,
      Math.min(ly + 1.0, zImpact + 0.56),
      boilY,
      uAcross0,
      uAcross1,
      0.0,
      1.0,
    );
  } else {
    pushPlungeBoilQuad(
      wbuf,
      atlas,
      wx0,
      wx1,
      Math.max(ly, zImpact - 0.56),
      zImpact,
      boilY,
      uAcross0,
      uAcross1,
      1.0,
      0.0,
    );
    pushPlungeBoilQuad(
      wbuf,
      atlas,
      wx0,
      wx1,
      zImpact,
      Math.min(ly + 0.76, zImpact + 0.22),
      boilY,
      uAcross0,
      uAcross1,
      0.0,
      0.45,
    );
  }
}
