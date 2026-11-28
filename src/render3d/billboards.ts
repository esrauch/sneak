import * as THREE from 'three';
import type { NookLintelAnchor } from './buildings3d';
import { CAMERA_PITCH_DEG } from './camera60';
import {
  buildPatchedLightsFragmentBegin,
  type CelShaderPatchTarget,
  type CelUniforms,
} from './celMaterial';
import type { DayNightSample } from './dayNight';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type SneakPose,
  type SneakSpriteKey,
  type SpriteAtlasData,
  type SpriteEntry,
  type UvRect,
  tileCenterX,
  tileCenterZ,
  worldToLocal,
} from './types';

export interface PointLightSpec {
  wx: number;
  wy: number;
  y: number;
  color: number;
  intensity: number;
  distance: number;
}

export interface BillboardsHandle {
  group: THREE.Group;
  pointLightPositions: Array<{
    wx: number;
    wy: number;
    y: number;
    color: number;
    intensity: number;
    distance: number;
  }>;
  setCameraYaw(yawRad: number): void;
  setSneakWorldPos(wx: number, wy: number): void;
  setSneakPose(pose: SneakPose): void;
  setCelShading(enabled: boolean): void;
  setSunDirection(sunDir: THREE.Vector3): void;
  setDayNightSample(sample: DayNightSample): void;
  setWindState(elapsedSec: number, windStrength: number): void;
  setSnowCover(snowCover: number): void;
  /** Culls instanced billboards & contact shadows to [minLx..maxLx, minLy..maxLy] + zoom LOD. */
  updateVisibleWindow(
    minLx: number,
    maxLx: number,
    minLy: number,
    maxLy: number,
    spanTiles: number,
  ): void;
  update(elapsedSec: number): void;
  dispose(): void;
}

export interface BillboardCelSharedUniforms {
  uNormalMap: { value: THREE.DataTexture };
  uCelEnabled: { value: number };
  uSunDirWorld: { value: THREE.Vector3 };
  uCameraYaw: { value: number };
  uSunIntensity: { value: number };
  uCelSunTint?: { value: THREE.Vector3 };
  uCelShadowTint?: { value: THREE.Vector3 };
  uCelRimTint?: { value: THREE.Vector3 };
  uPointGlowScale?: { value: number };
  uWindTime?: { value: number };
  uWindStrength?: { value: number };
  uSnowCover?: { value: number };
}

export interface BillboardCelRoleOptions {
  isFlora: boolean;
  yawFollow: boolean;
}

interface BillboardMaterialUserData {
  celUniforms?: CelUniforms;
}

type LodVisibilityTier = 0 | 1 | 2;

interface PendingBillboard {
  baseX: number;
  baseY: number;
  baseZ: number;
  lateralOffset: number;
  planeUpOffset: number;
  forwardOffset: number;
  scaleX: number;
  scaleY: number;
  frame0: UvRect;
  frame1: UvRect;
  animated: boolean;
  maxLodTier: LodVisibilityTier;
}

interface PendingShadowDisc {
  x: number;
  y: number;
  z: number;
  radius: number;
}

interface PendingLintelPlaque {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  frame0: UvRect;
  frame1: UvRect;
  animated: boolean;
}

interface StaticAnimatedBatch {
  indices: Int32Array;
  frame0Rects: Float32Array;
  frame1Rects: Float32Array;
}

interface BillboardBucket {
  countLod0: number;
  countLod1: number;
  countLod2: number;
  baseX: Float32Array;
  baseY: Float32Array;
  baseZ: Float32Array;
  lateralOffset: Float32Array;
  planeUpOffset: Float32Array;
  forwardOffset: Float32Array;
  scaleX: Float32Array;
  scaleY: Float32Array;
  uv0Rects: Float32Array;
  animCountLod0: number;
  animCountLod1: number;
  animCountLod2: number;
  animLocalIndices: Int32Array;
  animFrame0Rects: Float32Array;
  animFrame1Rects: Float32Array;
}

interface ShadowDiscBucket {
  countLod0: number;
  countLod1: number;
  matrices: Float32Array;
}

interface DynamicBillboardBatchBuffers {
  mesh: THREE.InstancedMesh;
  uvAttr: THREE.InstancedBufferAttribute;
  heroCount: number;
  heroAnimCount: number;
  baseX: Float32Array;
  baseY: Float32Array;
  baseZ: Float32Array;
  lateralOffset: Float32Array;
  planeUpOffset: Float32Array;
  forwardOffset: Float32Array;
  scaleX: Float32Array;
  scaleY: Float32Array;
  activeAnimCount: number;
  animIndices: Int32Array;
  animFrame0Rects: Float32Array;
  animFrame1Rects: Float32Array;
}

const BUCKET_SIZE = 16;

const BILLBOARD_CEL_PARS_INJECTION = /* glsl */ `
uniform sampler2D uNormalMap;
uniform float uCelEnabled;
uniform vec3 uSunDirWorld;
uniform float uCameraYaw;
uniform float uSunIntensity;
uniform vec3 uCelSunTint;
uniform vec3 uCelShadowTint;
uniform vec3 uCelRimTint;
uniform float uPointGlowScale;
uniform float uSnowCover;
uniform float uIsFlora;
uniform float uYawFollow;
varying vec2 vBbQuadUv;
varying float vUvFlipX;
varying float vWindMask;
int celLightKind = 0;
vec3 celDirUnshadowedColor = vec3( 1.0 );
float celDirHandled = 0.0;
#include <lights_physical_pars_fragment>

float celPeak3( const in vec3 c ) {
	return max( c.r, max( c.g, c.b ) );
}

vec2 billboardSampleUv() {
#ifdef USE_MAP
	return vMapUv;
#else
	return vec2( 0.5 );
#endif
}

vec3 applyBillboardSnowAlbedo( const in vec3 baseColor ) {
	if ( uCelEnabled < 0.5 || uSnowCover <= 0.005 || vWindMask < 0.5 ) {
		return baseColor;
	}
	if ( uYawFollow < 0.5 && uIsFlora < 0.5 ) {
		return baseColor;
	}
	vec4 nSample = texture2D( uNormalMap, billboardSampleUv() );
	if ( nSample.a < 0.5 ) {
		return baseColor;
	}
	vec3 localN = normalize( nSample.xyz * 2.0 - 1.0 );
	localN.x *= vUvFlipX;
	float cover = clamp( uSnowCover, 0.0, 1.0 );
	float snowMask = 0.0;
	if ( uIsFlora > 0.5 ) {
		float floraWave = 0.5 + 0.5 * sin( vBbQuadUv.x * 9.4 );
		float floraField = 0.52 + 0.30 * ( 1.0 - vBbQuadUv.y ) + 0.18 * floraWave;
		float floraThresh = mix( 1.02, 0.36, cover );
		float floraAa = clamp( fwidth( floraField ), 0.018, 0.08 );
		snowMask = smoothstep( floraThresh - floraAa, floraThresh + floraAa, floraField );
	} else if ( localN.y > 0.48 ) {
		float crownField = localN.y + 0.06 * sin( localN.x * 5.0 );
		float crownThresh = mix( 0.98, 0.52, cover );
		float crownAa = clamp( max( fwidth( crownField ), 0.025 ), 0.02, 0.065 );
		snowMask = smoothstep( crownThresh - crownAa, crownThresh + crownAa, crownField ) * step( 0.48, localN.y );
	}
	return mix( baseColor, vec3( 0.78, 0.85, 0.94 ), snowMask * 0.82 );
}

void RE_Direct_BramblesBillboardCel(
	const in IncidentLight directLight,
	const in vec3 geometryPosition,
	const in vec3 geometryNormal,
	const in vec3 geometryViewDir,
	const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material,
	inout ReflectedLight reflectedLight
) {
	if ( uCelEnabled < 0.5 ) {
		RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		return;
	}

	vec4 nSample = texture2D( uNormalMap, billboardSampleUv() );
	vec3 localN = normalize( nSample.xyz * 2.0 - 1.0 );
	localN.x *= vUvFlipX;
	float effYaw = uCameraYaw * uYawFollow;
	float cY = cos( effYaw );
	float sY = sin( effYaw );
	vec3 worldN = normalize( vec3(
		localN.x * cY + localN.z * sY,
		localN.y,
		-localN.x * sY + localN.z * cY
	) );

	if ( celLightKind == 1 ) {
		if ( nSample.a < 0.5 ) {
			return;
		}
		float pPeak = celPeak3( directLight.color );
		if ( pPeak <= 0.0001 ) {
			return;
		}
		vec3 viewN = normalize( ( viewMatrix * vec4( worldN, 0.0 ) ).xyz );
		float pNdotL = clamp( dot( viewN, directLight.direction ), 0.0, 1.0 );
		float pLit = pNdotL * pPeak;
		float outerRing = smoothstep( 0.065, 0.075, pLit );
		float innerRing = smoothstep( 0.27, 0.29, pLit );
		vec3 lightTint = directLight.color / pPeak;
		vec3 outerGlow = mix( vec3( 1.0, 0.76, 0.38 ), lightTint, 0.50 ) * ( 0.22 * uPointGlowScale );
		vec3 innerGlow = mix( vec3( 1.0, 0.92, 0.62 ), lightTint, 0.40 ) * ( 0.28 * uPointGlowScale );
		reflectedLight.directDiffuse += material.diffuseColor * ( outerGlow * outerRing + innerGlow * innerRing );
		return;
	}

	if ( celLightKind == 0 ) {
		celDirHandled = 1.0;
		float unshadowedPeak = celPeak3( celDirUnshadowedColor );
		float denom = unshadowedPeak > 0.001 ? unshadowedPeak : max( 0.001, uSunIntensity );
		float shadowLevel = clamp( celPeak3( directLight.color ) / denom, 0.0, 1.0 );
		float shadowCut = smoothstep( 0.46, 0.54, shadowLevel );

		// Dark sepia INK outline / eye pupil vs bright flame/spark core (alpha = 0 in normalRgba)
		if ( nSample.a < 0.5 ) {
			vec3 inkHarmonize = clamp( mix( uCelShadowTint, uCelSunTint, 0.55 ), vec3( 0.45 ), vec3( 1.05 ) );
			vec3 floraInkCut = uIsFlora > 0.5
				? mix( vec3( 0.80, 0.84, 0.90 ), vec3( 1.0 ), shadowCut )
				: vec3( 1.0 );
			vec3 inkShade = celPeak3( material.diffuseColor ) > 0.55
				? vec3( 1.0 )
				: ( inkHarmonize * floraInkCut );
			reflectedLight.directDiffuse += material.diffuseColor * inkShade;
			return;
		}

		float rawNdotL = clamp( dot( worldN, normalize( uSunDirWorld ) ), 0.0, 1.0 );

		if ( uIsFlora > 0.5 ) {
			// Ground flora tufts & wildflowers (localN = (0,1,0)) lockstep with ground shadow underneath
			float sunBand = smoothstep( 0.24, 0.27, rawNdotL ) * shadowCut;
			vec3 celShade = mix( uCelShadowTint, uCelSunTint, sunBand );
			reflectedLight.directDiffuse += material.diffuseColor * celShade;
			return;
		}

		// Trees, crowns, Sneak, Wardens, props & 3D shrine lintel crests:
		// binary 2-band puff/cylinder/dome cel split + GameCube shadow-side silhouette rim
		float sunBand = smoothstep( 0.26, 0.30, rawNdotL ) * shadowCut;
		vec3 celShade = mix( uCelShadowTint, uCelSunTint, sunBand );
		float rimBand = ( 1.0 - sunBand ) * smoothstep( 0.62, 0.68, 1.0 - clamp( localN.z, 0.0, 1.0 ) );
		celShade += uCelRimTint * rimBand;
		reflectedLight.directDiffuse += material.diffuseColor * celShade;
		return;
	}

	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}

void RE_IndirectDiffuse_BramblesBillboardCel(
	const in vec3 irradiance,
	const in vec3 geometryPosition,
	const in vec3 geometryNormal,
	const in vec3 geometryViewDir,
	const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material,
	inout ReflectedLight reflectedLight
) {
	if ( uCelEnabled < 0.5 ) {
		RE_IndirectDiffuse_Physical( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		return;
	}
	if ( celDirHandled < 0.5 ) {
		reflectedLight.indirectDiffuse += material.diffuseColor * uCelShadowTint;
	}
}

void RE_IndirectSpecular_BramblesBillboardCel(
	const in vec3 radiance,
	const in vec3 irradiance,
	const in vec3 clearcoatRadiance,
	const in vec3 geometryPosition,
	const in vec3 geometryNormal,
	const in vec3 geometryViewDir,
	const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material,
	inout ReflectedLight reflectedLight
) {
	if ( uCelEnabled < 0.5 ) {
		RE_IndirectSpecular_Physical( radiance, irradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		return;
	}
}

#undef RE_Direct
#define RE_Direct RE_Direct_BramblesBillboardCel
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_BramblesBillboardCel
#undef RE_IndirectSpecular
#define RE_IndirectSpecular RE_IndirectSpecular_BramblesBillboardCel
`;

function hash01(x: number, y: number, salt: number): number {
  let h =
    (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function isTwoFrameAnimated(entry: SpriteEntry): boolean {
  const f0 = entry.frames[0];
  const f1 = entry.frames[1];
  return f0.u0 !== f1.u0 || f0.v0 !== f1.v0 || f0.u1 !== f1.u1 || f0.v1 !== f1.v1;
}

function createBottomPivotedBillboardGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  // Shift plane so bottom edge sits on y = 0 (ground contact) and top edge is at y = +1.
  geo.translate(0, 0.5, 0);

  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    // With flipY = false: top vertices (vy = 1) get v = 0 (v0), bottom vertices (vy = 0) get v = 1 (v1).
    uv.setXY(i, vx + 0.5, 1.0 - vy);
  }
  uv.needsUpdate = true;
  return geo;
}

function createCenterPivotedPlaqueGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    uv.setXY(i, vx + 0.5, 0.5 - vy);
  }
  uv.needsUpdate = true;
  return geo;
}

function applyBillboardDepthUvPatch(
  material: THREE.MeshDepthMaterial,
  windUniforms: { uWindTime: { value: number }; uWindStrength: { value: number } },
  cacheKey: string,
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;

    const uvParsAnchor = '#include <uv_pars_vertex>';
    const uvVertAnchor = '#include <uv_vertex>';
    const beginVertAnchor = '#include <begin_vertex>';

    if (
      !shader.vertexShader.includes(uvParsAnchor) ||
      !shader.vertexShader.includes(uvVertAnchor) ||
      !shader.vertexShader.includes(beginVertAnchor)
    ) {
      throw new Error(
        'Billboard MeshDepthMaterial vertexShader missing expected UV/begin #include anchors',
      );
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        uvParsAnchor,
        `${uvParsAnchor}\nattribute vec4 aUvRect;\n#ifdef USE_INSTANCING\nattribute float aWindMask;\n#endif\nuniform float uWindTime;\nuniform float uWindStrength;`,
      )
      .replace(
        uvVertAnchor,
        `${uvVertAnchor}\n#ifdef USE_MAP\n  vMapUv = aUvRect.xy + uv * aUvRect.zw;\n#endif`,
      )
      .replace(
        beginVertAnchor,
        `${beginVertAnchor}
#ifdef USE_INSTANCING
  vec2 bbWindOriginXZ = vec2( instanceMatrix[ 3 ].x, instanceMatrix[ 3 ].z );
  float bbWindMask = aWindMask;
#else
  vec2 bbWindOriginXZ = vec2( modelMatrix[ 3 ].x, modelMatrix[ 3 ].z );
  float bbWindMask = 1.0;
#endif
  float hFrac = clamp( position.y, 0.0, 1.0 );
  float bend = hFrac * hFrac;
  bend *= bbWindMask;
  transformed.x += bend * uWindStrength * (
    sin( uWindTime * 3.4 + bbWindOriginXZ.x * 0.55 + bbWindOriginXZ.y * 0.42 ) +
    0.45 * sin( uWindTime * 6.7 + bbWindOriginXZ.x * 1.1 ) +
    0.35
  );`,
      );
  };
}

function applyContactShadowDiscPatch(material: THREE.MeshBasicMaterial, cacheKey: string): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nvarying vec2 vDiscUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vDiscUv = uv * 2.0 - 1.0;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvarying vec2 vDiscUv;')
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `vec4 diffuseColor = vec4( diffuse, opacity );
	float r2 = dot( vDiscUv, vDiscUv );
	if ( r2 > 1.0 ) discard;
	diffuseColor.a *= 1.0 - smoothstep( 0.72, 1.0, r2 );`,
      );
  };
}

/**
 * Patches a billboard MeshStandardMaterial shader program with per-instance `aUvRect` UVs
 * and baked 3D normal-mapped binary Wind Waker cel lighting + GameCube silhouette rim light.
 */
export function applyBillboardCelShaderPatch(
  shader: CelShaderPatchTarget,
  sharedUniforms: BillboardCelSharedUniforms,
  role: BillboardCelRoleOptions,
): void {
  shader.uniforms.uNormalMap = sharedUniforms.uNormalMap;
  shader.uniforms.uCelEnabled = sharedUniforms.uCelEnabled;
  shader.uniforms.uSunDirWorld = sharedUniforms.uSunDirWorld;
  shader.uniforms.uCameraYaw = sharedUniforms.uCameraYaw;
  shader.uniforms.uSunIntensity = sharedUniforms.uSunIntensity;
  shader.uniforms.uCelSunTint = sharedUniforms.uCelSunTint ?? {
    value: new THREE.Vector3(1.07, 1.04, 0.96),
  };
  shader.uniforms.uCelShadowTint = sharedUniforms.uCelShadowTint ?? {
    value: new THREE.Vector3(0.43, 0.54, 0.72),
  };
  shader.uniforms.uCelRimTint = sharedUniforms.uCelRimTint ?? {
    value: new THREE.Vector3(0.22, 0.28, 0.34),
  };
  shader.uniforms.uPointGlowScale = sharedUniforms.uPointGlowScale ?? { value: 1.0 };
  shader.uniforms.uWindTime = sharedUniforms.uWindTime ?? { value: 0.0 };
  shader.uniforms.uWindStrength = sharedUniforms.uWindStrength ?? { value: 0.0 };
  shader.uniforms.uSnowCover = sharedUniforms.uSnowCover ?? { value: 0.0 };
  shader.uniforms.uWindSwayMask = { value: role.yawFollow ? 1.0 : 0.0 };
  shader.uniforms.uIsFlora = { value: role.isFlora ? 1.0 : 0.0 };
  shader.uniforms.uYawFollow = { value: role.yawFollow ? 1.0 : 0.0 };

  const uvParsAnchor = '#include <uv_pars_vertex>';
  const uvVertAnchor = '#include <uv_vertex>';
  const beginVertAnchor = '#include <begin_vertex>';
  const parsAnchor = '#include <lights_physical_pars_fragment>';
  const beginAnchor = '#include <lights_fragment_begin>';
  const colorFragAnchor = '#include <color_fragment>';

  if (
    !shader.vertexShader.includes(uvParsAnchor) ||
    !shader.vertexShader.includes(uvVertAnchor) ||
    !shader.vertexShader.includes(beginVertAnchor)
  ) {
    throw new Error(
      'Billboard MeshStandardMaterial vertexShader missing expected UV/begin #include anchors',
    );
  }
  if (
    !shader.fragmentShader.includes(parsAnchor) ||
    !shader.fragmentShader.includes(beginAnchor) ||
    !shader.fragmentShader.includes(colorFragAnchor)
  ) {
    throw new Error(
      'Billboard MeshStandardMaterial fragmentShader missing expected Three.js r174 light/color #include anchors',
    );
  }

  shader.vertexShader = shader.vertexShader
    .replace(
      uvParsAnchor,
      `${uvParsAnchor}\nattribute vec4 aUvRect;\n#ifdef USE_INSTANCING\nattribute float aWindMask;\n#endif\nvarying vec2 vBbQuadUv;\nvarying float vUvFlipX;\nvarying float vWindMask;\nuniform float uWindTime;\nuniform float uWindStrength;\nuniform float uWindSwayMask;`,
    )
    .replace(
      uvVertAnchor,
      `${uvVertAnchor}\n  vBbQuadUv = uv;\n  vUvFlipX = aUvRect.z < -0.00001 ? -1.0 : 1.0;\n#ifdef USE_MAP\n  vMapUv = aUvRect.xy + uv * aUvRect.zw;\n#endif`,
    )
    .replace(
      beginVertAnchor,
      `${beginVertAnchor}
#ifdef USE_INSTANCING
  vec2 bbWindOriginXZ = vec2( instanceMatrix[ 3 ].x, instanceMatrix[ 3 ].z );
  float bbWindMask = aWindMask;
#else
  vec2 bbWindOriginXZ = vec2( modelMatrix[ 3 ].x, modelMatrix[ 3 ].z );
  float bbWindMask = 1.0;
#endif
  vWindMask = bbWindMask;
  float hFrac = clamp( position.y, 0.0, 1.0 );
  float bend = hFrac * hFrac * uWindSwayMask;
  bend *= bbWindMask;
  transformed.x += bend * uWindStrength * (
    sin( uWindTime * 3.4 + bbWindOriginXZ.x * 0.55 + bbWindOriginXZ.y * 0.42 ) +
    0.45 * sin( uWindTime * 6.7 + bbWindOriginXZ.x * 1.1 ) +
    0.35
  );`,
    );

  const patchedBegin = buildPatchedLightsFragmentBegin();
  shader.fragmentShader = shader.fragmentShader
    .replace(
      colorFragAnchor,
      `${colorFragAnchor}\n\tdiffuseColor.rgb = applyBillboardSnowAlbedo( diffuseColor.rgb );`,
    )
    .replace(parsAnchor, BILLBOARD_CEL_PARS_INJECTION)
    .replace(beginAnchor, patchedBegin);
}

function createBillboardCelStandardMaterial(
  spriteTex: THREE.DataTexture,
  sharedUniforms: Required<BillboardCelSharedUniforms>,
  role: BillboardCelRoleOptions,
  cacheKey: string,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: spriteTex,
    alphaTest: 0.5,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  (mat.userData as BillboardMaterialUserData).celUniforms = {
    uCelEnabled: sharedUniforms.uCelEnabled,
    uSunIntensity: sharedUniforms.uSunIntensity,
    uCelSunTint: sharedUniforms.uCelSunTint,
    uCelShadowTint: sharedUniforms.uCelShadowTint,
    uCelRimTint: sharedUniforms.uCelRimTint,
    uPointGlowScale: sharedUniforms.uPointGlowScale,
    uSnowCover: sharedUniforms.uSnowCover,
  };
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    applyBillboardCelShaderPatch(shader, sharedUniforms, role);
  };
  return mat;
}

function bakeOrderedBillboardBucket(
  ordered: readonly PendingBillboard[],
  countLod0: number,
  countLod1: number,
  countLod2: number,
): BillboardBucket {
  const baseX = new Float32Array(countLod0);
  const baseY = new Float32Array(countLod0);
  const baseZ = new Float32Array(countLod0);
  const lateralOffset = new Float32Array(countLod0);
  const planeUpOffset = new Float32Array(countLod0);
  const forwardOffset = new Float32Array(countLod0);
  const scaleX = new Float32Array(countLod0);
  const scaleY = new Float32Array(countLod0);
  const uv0Rects = new Float32Array(countLod0 * 4);

  let animCountLod0 = 0;
  let animCountLod1 = 0;
  let animCountLod2 = 0;
  for (let i = 0; i < countLod0; i++) {
    if (ordered[i].animated) {
      animCountLod0++;
      if (i < countLod1) animCountLod1++;
      if (i < countLod2) animCountLod2++;
    }
  }

  const animLocalIndices = new Int32Array(animCountLod0);
  const animFrame0Rects = new Float32Array(animCountLod0 * 4);
  const animFrame1Rects = new Float32Array(animCountLod0 * 4);

  let animCursor = 0;
  for (let i = 0; i < countLod0; i++) {
    const it = ordered[i];
    baseX[i] = it.baseX;
    baseY[i] = it.baseY;
    baseZ[i] = it.baseZ;
    lateralOffset[i] = it.lateralOffset;
    planeUpOffset[i] = it.planeUpOffset;
    forwardOffset[i] = it.forwardOffset;
    scaleX[i] = it.scaleX;
    scaleY[i] = it.scaleY;

    const f0 = it.frame0;
    const o4 = i * 4;
    uv0Rects[o4] = f0.u0;
    uv0Rects[o4 + 1] = f0.v0;
    uv0Rects[o4 + 2] = f0.u1 - f0.u0;
    uv0Rects[o4 + 3] = f0.v1 - f0.v0;

    if (it.animated) {
      const f1 = it.frame1;
      const a4 = animCursor * 4;
      animLocalIndices[animCursor] = i;
      animFrame0Rects[a4] = f0.u0;
      animFrame0Rects[a4 + 1] = f0.v0;
      animFrame0Rects[a4 + 2] = f0.u1 - f0.u0;
      animFrame0Rects[a4 + 3] = f0.v1 - f0.v0;

      animFrame1Rects[a4] = f1.u0;
      animFrame1Rects[a4 + 1] = f1.v0;
      animFrame1Rects[a4 + 2] = f1.u1 - f1.u0;
      animFrame1Rects[a4 + 3] = f1.v1 - f1.v0;
      animCursor++;
    }
  }

  return {
    countLod0,
    countLod1,
    countLod2,
    baseX,
    baseY,
    baseZ,
    lateralOffset,
    planeUpOffset,
    forwardOffset,
    scaleX,
    scaleY,
    uv0Rects,
    animCountLod0,
    animCountLod1,
    animCountLod2,
    animLocalIndices,
    animFrame0Rects,
    animFrame1Rects,
  };
}

function buildShadowBillboardBucket(items: readonly PendingBillboard[]): BillboardBucket {
  const tier2: PendingBillboard[] = [];
  const tier1: PendingBillboard[] = [];
  const tier0: PendingBillboard[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.maxLodTier === 2) {
      tier2.push(it);
    } else if (it.maxLodTier === 1) {
      tier1.push(it);
    } else {
      tier0.push(it);
    }
  }
  const countLod2 = tier2.length;
  const countLod1 = countLod2 + tier1.length;
  const ordered = tier2.concat(tier1, tier0);
  return bakeOrderedBillboardBucket(ordered, ordered.length, countLod1, countLod2);
}

function buildFloraBillboardBucket(items: readonly PendingBillboard[]): BillboardBucket {
  // Interleave in 4 deterministic spatial phases so taking the [0..countLod1) prefix yields an even 1-in-4 stride!
  const ordered: PendingBillboard[] = [];
  let countLod1 = 0;
  for (let phase = 0; phase < 4; phase++) {
    for (let i = phase; i < items.length; i += 4) {
      ordered.push(items[i]);
      if (phase === 0) {
        countLod1++;
      }
    }
  }
  return bakeOrderedBillboardBucket(ordered, ordered.length, countLod1, 0);
}

function buildShadowDiscBucket(discs: readonly PendingShadowDisc[]): ShadowDiscBucket {
  const large: PendingShadowDisc[] = [];
  const small: PendingShadowDisc[] = [];
  for (let i = 0; i < discs.length; i++) {
    const d = discs[i];
    if (d.radius >= 0.9) {
      large.push(d);
    } else {
      small.push(d);
    }
  }
  const countLod1 = large.length;
  const ordered = large.concat(small);
  const countLod0 = ordered.length;
  const matrices = new Float32Array(countLod0 * 16);

  for (let i = 0; i < countLod0; i++) {
    const d = ordered[i];
    const m = i * 16;
    matrices[m] = d.radius;
    matrices[m + 5] = 1;
    matrices[m + 10] = d.radius;
    matrices[m + 12] = d.x;
    matrices[m + 13] = d.y;
    matrices[m + 14] = d.z;
    matrices[m + 15] = 1;
  }

  return { countLod0, countLod1, matrices };
}

function createDynamicBillboardBatch(
  heroItem: PendingBillboard | null,
  buckets: readonly BillboardBucket[],
  baseGeo: THREE.PlaneGeometry,
  material: THREE.MeshStandardMaterial,
  depthMaterial: THREE.MeshDepthMaterial | null,
  castShadow: boolean,
): DynamicBillboardBatchBuffers {
  const heroCount = heroItem !== null ? 1 : 0;
  // Hero slot 0 is exclusively driven by `setSneakPose()`, never clobbered by 3 Hz static anim parity.
  const heroAnimCount = 0;

  let staticTotal = 0;
  let staticAnimTotal = 0;
  for (let i = 0; i < buckets.length; i++) {
    staticTotal += buckets[i].countLod0;
    staticAnimTotal += buckets[i].animCountLod0;
  }

  const totalCap = Math.max(1, heroCount + staticTotal);
  const animCap = Math.max(1, heroAnimCount + staticAnimTotal);

  const geo = baseGeo.clone();
  const uvArray = new Float32Array(totalCap * 4);
  const uvAttr = new THREE.InstancedBufferAttribute(uvArray, 4);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aUvRect', uvAttr);

  const windMaskArray = new Float32Array(totalCap);
  windMaskArray.fill(1.0);
  if (heroCount > 0) {
    windMaskArray[0] = 0.0;
  }
  const windMaskAttr = new THREE.InstancedBufferAttribute(windMaskArray, 1);
  geo.setAttribute('aWindMask', windMaskAttr);

  const mesh = new THREE.InstancedMesh(geo, material, totalCap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = heroCount;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = !castShadow;
  mesh.frustumCulled = false;
  if (depthMaterial !== null) {
    mesh.customDepthMaterial = depthMaterial;
  }

  const baseX = new Float32Array(totalCap);
  const baseY = new Float32Array(totalCap);
  const baseZ = new Float32Array(totalCap);
  const lateralOffset = new Float32Array(totalCap);
  const planeUpOffset = new Float32Array(totalCap);
  const forwardOffset = new Float32Array(totalCap);
  const scaleX = new Float32Array(totalCap);
  const scaleY = new Float32Array(totalCap);

  const animIndices = new Int32Array(animCap);
  const animFrame0Rects = new Float32Array(animCap * 4);
  const animFrame1Rects = new Float32Array(animCap * 4);

  if (heroItem !== null) {
    baseX[0] = heroItem.baseX;
    baseY[0] = heroItem.baseY;
    baseZ[0] = heroItem.baseZ;
    lateralOffset[0] = heroItem.lateralOffset;
    planeUpOffset[0] = heroItem.planeUpOffset;
    forwardOffset[0] = heroItem.forwardOffset;
    scaleX[0] = heroItem.scaleX;
    scaleY[0] = heroItem.scaleY;

    const f0 = heroItem.frame0;
    uvArray[0] = f0.u0;
    uvArray[1] = f0.v0;
    uvArray[2] = f0.u1 - f0.u0;
    uvArray[3] = f0.v1 - f0.v0;
  }

  return {
    mesh,
    uvAttr,
    heroCount,
    heroAnimCount,
    baseX,
    baseY,
    baseZ,
    lateralOffset,
    planeUpOffset,
    forwardOffset,
    scaleX,
    scaleY,
    activeAnimCount: heroAnimCount,
    animIndices,
    animFrame0Rects,
    animFrame1Rects,
  };
}

function packVisibleBillboardBuckets(
  batch: DynamicBillboardBatchBuffers,
  buckets: readonly BillboardBucket[],
  bucketCols: number,
  bx0: number,
  bx1: number,
  by0: number,
  by1: number,
  lodTier: LodVisibilityTier,
): void {
  let cursor = batch.heroCount;
  let animCursor = batch.heroAnimCount;

  const dstBx = batch.baseX;
  const dstBy = batch.baseY;
  const dstBz = batch.baseZ;
  const dstLat = batch.lateralOffset;
  const dstPup = batch.planeUpOffset;
  const dstFwd = batch.forwardOffset;
  const dstSx = batch.scaleX;
  const dstSy = batch.scaleY;
  const dstUv = batch.uvAttr.array as Float32Array;
  const dstAnimIdx = batch.animIndices;
  const dstF0 = batch.animFrame0Rects;
  const dstF1 = batch.animFrame1Rects;

  for (let by = by0; by <= by1; by++) {
    const rowBase = by * bucketCols;
    for (let bx = bx0; bx <= bx1; bx++) {
      const b = buckets[rowBase + bx];
      const take = lodTier === 2 ? b.countLod2 : lodTier === 1 ? b.countLod1 : b.countLod0;
      if (take === 0) continue;

      const srcBx = b.baseX;
      const srcBy = b.baseY;
      const srcBz = b.baseZ;
      const srcLat = b.lateralOffset;
      const srcPup = b.planeUpOffset;
      const srcFwd = b.forwardOffset;
      const srcSx = b.scaleX;
      const srcSy = b.scaleY;
      const srcUv = b.uv0Rects;

      for (let i = 0; i < take; i++) {
        const dstI = cursor + i;
        dstBx[dstI] = srcBx[i];
        dstBy[dstI] = srcBy[i];
        dstBz[dstI] = srcBz[i];
        dstLat[dstI] = srcLat[i];
        dstPup[dstI] = srcPup[i];
        dstFwd[dstI] = srcFwd[i];
        dstSx[dstI] = srcSx[i];
        dstSy[dstI] = srcSy[i];

        const d4 = dstI * 4;
        const s4 = i * 4;
        dstUv[d4] = srcUv[s4];
        dstUv[d4 + 1] = srcUv[s4 + 1];
        dstUv[d4 + 2] = srcUv[s4 + 2];
        dstUv[d4 + 3] = srcUv[s4 + 3];
      }

      const animTake =
        lodTier === 2 ? b.animCountLod2 : lodTier === 1 ? b.animCountLod1 : b.animCountLod0;
      if (animTake > 0) {
        const srcAnimIdx = b.animLocalIndices;
        const srcF0 = b.animFrame0Rects;
        const srcF1 = b.animFrame1Rects;
        for (let a = 0; a < animTake; a++) {
          const dstA = animCursor + a;
          dstAnimIdx[dstA] = cursor + srcAnimIdx[a];
          const d4 = dstA * 4;
          const s4 = a * 4;
          dstF0[d4] = srcF0[s4];
          dstF0[d4 + 1] = srcF0[s4 + 1];
          dstF0[d4 + 2] = srcF0[s4 + 2];
          dstF0[d4 + 3] = srcF0[s4 + 3];

          dstF1[d4] = srcF1[s4];
          dstF1[d4 + 1] = srcF1[s4 + 1];
          dstF1[d4 + 2] = srcF1[s4 + 2];
          dstF1[d4 + 3] = srcF1[s4 + 3];
        }
        animCursor += animTake;
      }

      cursor += take;
    }
  }

  batch.mesh.count = cursor;
  batch.activeAnimCount = animCursor;
  if (cursor > 0) {
    batch.uvAttr.clearUpdateRanges();
    batch.uvAttr.addUpdateRange(0, cursor * 4);
    batch.uvAttr.needsUpdate = true;
  }
}

function buildStaticLintelPlaqueBatch(
  plaques: PendingLintelPlaque[],
  material: THREE.MeshStandardMaterial,
  depthMaterial: THREE.MeshDepthMaterial,
): {
  mesh: THREE.InstancedMesh;
  uvAttr: THREE.InstancedBufferAttribute;
  anim: StaticAnimatedBatch;
} {
  const count = plaques.length;
  const plaqueCap = Math.max(1, count);
  const geo = createCenterPivotedPlaqueGeometry();
  const uvArray = new Float32Array(plaqueCap * 4);
  const uvAttr = new THREE.InstancedBufferAttribute(uvArray, 4);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aUvRect', uvAttr);

  const windMaskArray = new Float32Array(plaqueCap);
  windMaskArray.fill(1.0);
  geo.setAttribute('aWindMask', new THREE.InstancedBufferAttribute(windMaskArray, 1));

  const mesh = new THREE.InstancedMesh(geo, material, plaqueCap);
  mesh.count = count;
  mesh.name = 'nookLintelPlaques';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.customDepthMaterial = depthMaterial;

  let animCount = 0;
  for (let i = 0; i < count; i++) {
    if (plaques[i].animated) {
      animCount++;
    }
  }
  const animIndices = new Int32Array(animCount);
  const frame0Rects = new Float32Array(animCount * 4);
  const frame1Rects = new Float32Array(animCount * 4);

  const mat4 = new THREE.Matrix4();
  let animCursor = 0;
  for (let i = 0; i < count; i++) {
    const p = plaques[i];
    // Flat rotation = 0 facing South (+Z) flush against the 3D stone shrine lintel
    mat4.makeScale(p.scaleX, p.scaleY, 1);
    mat4.setPosition(p.x, p.y, p.z);
    mesh.setMatrixAt(i, mat4);

    const f0 = p.frame0;
    const o4 = i * 4;
    uvArray[o4] = f0.u0;
    uvArray[o4 + 1] = f0.v0;
    uvArray[o4 + 2] = f0.u1 - f0.u0;
    uvArray[o4 + 3] = f0.v1 - f0.v0;

    if (p.animated) {
      const f1 = p.frame1;
      const a4 = animCursor * 4;
      animIndices[animCursor] = i;
      frame0Rects[a4] = f0.u0;
      frame0Rects[a4 + 1] = f0.v0;
      frame0Rects[a4 + 2] = f0.u1 - f0.u0;
      frame0Rects[a4 + 3] = f0.v1 - f0.v0;

      frame1Rects[a4] = f1.u0;
      frame1Rects[a4 + 1] = f1.v0;
      frame1Rects[a4 + 2] = f1.u1 - f1.u0;
      frame1Rects[a4 + 3] = f1.v1 - f1.v0;
      animCursor++;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  uvAttr.needsUpdate = true;

  return {
    mesh,
    uvAttr,
    anim: {
      indices: animIndices,
      frame0Rects,
      frame1Rects,
    },
  };
}

function updateBatchMatricesForAngles(
  batch: DynamicBillboardBatchBuffers,
  quat: THREE.Quaternion,
): void {
  const count = batch.mesh.count;
  if (count === 0) return;

  // Precompute unit rotation basis columns from quaternion once for the active visible batch.
  const qx = quat.x;
  const qy = quat.y;
  const qz = quat.z;
  const qw = quat.w;

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  const r00 = 1 - (yy + zz);
  const r10 = xy + wz;
  const r20 = xz - wy;

  const r01 = xy - wz;
  const r11 = 1 - (xx + zz);
  const r21 = yz + wx;

  const r02 = xz + wy;
  const r12 = yz - wx;
  const r22 = 1 - (xx + yy);

  const out = batch.mesh.instanceMatrix.array;
  const bx = batch.baseX;
  const by = batch.baseY;
  const bz = batch.baseZ;
  const lat = batch.lateralOffset;
  const pup = batch.planeUpOffset;
  const fwd = batch.forwardOffset;
  const sxArr = batch.scaleX;
  const syArr = batch.scaleY;

  for (let i = 0; i < count; i++) {
    const sx = sxArr[i];
    const sy = syArr[i];
    const lo = lat[i];
    const uo = pup[i];
    const fo = fwd[i];
    const m = i * 16;

    out[m] = r00 * sx;
    out[m + 1] = r10 * sx;
    out[m + 2] = r20 * sx;
    out[m + 3] = 0;

    out[m + 4] = r01 * sy;
    out[m + 5] = r11 * sy;
    out[m + 6] = r21 * sy;
    out[m + 7] = 0;

    out[m + 8] = r02;
    out[m + 9] = r12;
    out[m + 10] = r22;
    out[m + 11] = 0;

    out[m + 12] = bx[i] + r00 * lo + r01 * uo + r02 * fo;
    out[m + 13] = by[i] + r10 * lo + r11 * uo + r12 * fo;
    out[m + 14] = bz[i] + r20 * lo + r21 * uo + r22 * fo;
    out[m + 15] = 1;
  }

  batch.mesh.instanceMatrix.clearUpdateRanges();
  batch.mesh.instanceMatrix.addUpdateRange(0, count * 16);
  batch.mesh.instanceMatrix.needsUpdate = true;
}

export function buildBramblesBillboards(
  map: BramblesMapData,
  heightfield: BramblesHeightfield,
  atlas: SpriteAtlasData,
  nookLintels: readonly NookLintelAnchor[] = [],
): BillboardsHandle {
  const group = new THREE.Group();
  group.name = 'brambles-billboards';

  const rgbaCopy = new Uint8Array(atlas.rgba);
  const spriteTex = new THREE.DataTexture(
    rgbaCopy,
    atlas.width,
    atlas.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  spriteTex.magFilter = THREE.NearestFilter;
  spriteTex.minFilter = THREE.NearestFilter;
  spriteTex.generateMipmaps = false;
  spriteTex.colorSpace = THREE.SRGBColorSpace;
  spriteTex.flipY = false;
  spriteTex.needsUpdate = true;

  let normalCopy: Uint8Array;
  if (atlas.normalRgba && atlas.normalRgba.length === atlas.rgba.length) {
    normalCopy = new Uint8Array(atlas.normalRgba);
  } else {
    normalCopy = new Uint8Array(atlas.width * atlas.height * 4);
    for (let p = 0; p < normalCopy.length; p += 4) {
      normalCopy[p] = 128;
      normalCopy[p + 1] = 255;
      normalCopy[p + 2] = 128;
      normalCopy[p + 3] = 255;
    }
  }

  const normalTex = new THREE.DataTexture(
    normalCopy,
    atlas.width,
    atlas.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  normalTex.magFilter = THREE.NearestFilter;
  normalTex.minFilter = THREE.NearestFilter;
  normalTex.generateMipmaps = false;
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.flipY = false;
  normalTex.needsUpdate = true;

  // Default sun direction: 36° elevation, -58° WSW azimuth
  const defaultElRad = THREE.MathUtils.degToRad(36);
  const defaultAzRad = THREE.MathUtils.degToRad(-58);
  const defaultSunDir = new THREE.Vector3(
    Math.cos(defaultElRad) * Math.sin(defaultAzRad),
    Math.sin(defaultElRad),
    Math.cos(defaultElRad) * Math.cos(defaultAzRad),
  ).normalize();

  const sharedCelUniforms: Required<BillboardCelSharedUniforms> = {
    uNormalMap: { value: normalTex },
    uCelEnabled: { value: 1.0 },
    uSunDirWorld: { value: defaultSunDir },
    uCameraYaw: { value: 0.0 },
    uSunIntensity: { value: 1.62 },
    uCelSunTint: { value: new THREE.Vector3(1.07, 1.04, 0.96) },
    uCelShadowTint: { value: new THREE.Vector3(0.43, 0.54, 0.72) },
    uCelRimTint: { value: new THREE.Vector3(0.22, 0.28, 0.34) },
    uPointGlowScale: { value: 1.0 },
    uWindTime: { value: 0.0 },
    uWindStrength: { value: 0.018 },
    uSnowCover: { value: 0.0 },
  };

  const shadowStandardMat = createBillboardCelStandardMaterial(
    spriteTex,
    sharedCelUniforms,
    { isFlora: false, yawFollow: true },
    'brambles-billboard-cel-shadow-v6',
  );
  const floraStandardMat = createBillboardCelStandardMaterial(
    spriteTex,
    sharedCelUniforms,
    { isFlora: true, yawFollow: true },
    'brambles-billboard-cel-flora-v6',
  );
  const plaqueStandardMat = createBillboardCelStandardMaterial(
    spriteTex,
    sharedCelUniforms,
    { isFlora: false, yawFollow: false },
    'brambles-billboard-cel-plaque-v6',
  );

  const shadowDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: spriteTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
  applyBillboardDepthUvPatch(
    shadowDepthMat,
    {
      uWindTime: sharedCelUniforms.uWindTime,
      uWindStrength: sharedCelUniforms.uWindStrength,
    },
    'brambles-billboard-depth-v3',
  );

  const plaqueDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: spriteTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
  applyBillboardDepthUvPatch(
    plaqueDepthMat,
    {
      uWindTime: sharedCelUniforms.uWindTime,
      uWindStrength: { value: 0.0 },
    },
    'brambles-billboard-plaque-depth-v3',
  );

  const w = heightfield.width;
  const h = heightfield.height;
  const bucketCols = Math.max(1, Math.ceil(w / BUCKET_SIZE));
  const bucketRows = Math.max(1, Math.ceil(h / BUCKET_SIZE));
  const bucketTotal = bucketCols * bucketRows;

  const shadowBucketItems: PendingBillboard[][] = [];
  const floraBucketItems: PendingBillboard[][] = [];
  const discBucketItems: PendingShadowDisc[][] = [];
  for (let b = 0; b < bucketTotal; b++) {
    shadowBucketItems.push([]);
    floraBucketItems.push([]);
    discBucketItems.push([]);
  }

  const lintelPlaques: PendingLintelPlaque[] = [];
  const pointLightPositions: PointLightSpec[] = [];

  // Prevent 2D ground props (e.g. 'T' brazier under Sunbeam Emitters) from spawning inside 3D building footprints
  const suppressedPropCells = new Set<string>();
  for (let i = 0; i < map.markers.length; i++) {
    const m = map.markers[i];
    const { lx, ly } = worldToLocal(map.window, m.wx, m.wy);
    if (m.kind === 'emitter' || m.kind === 'mirror' || m.kind === 'cave') {
      suppressedPropCells.add(`${lx},${ly}`);
    } else if (
      m.kind === 'lookout' ||
      m.kind === 'dam' ||
      m.kind === 'nook' ||
      m.kind === 'twin_nook' ||
      m.kind === 'hidden_nook'
    ) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          suppressedPropCells.add(`${lx + dx},${ly + dy}`);
        }
      }
    }
  }

  const surfaceYAt = (lx: number, ly: number): number => {
    const cell = heightfield.cellAt(lx, ly);
    const gy = heightfield.groundYAt(lx, ly);
    if (!cell.isDeckSpan && cell.waterKind !== 'none') {
      return Math.max(gy, cell.waterY);
    }
    return gy;
  };

  const resolveBucketIndex = (x: number, z: number): number => {
    const bx = Math.max(0, Math.min(bucketCols - 1, Math.floor(x / BUCKET_SIZE)));
    const by = Math.max(0, Math.min(bucketRows - 1, Math.floor(z / BUCKET_SIZE)));
    return by * bucketCols + bx;
  };

  const pushStaticSprite = (
    entry: SpriteEntry,
    baseX: number,
    baseY: number,
    baseZ: number,
    groundYForDisc: number,
    maxLodTier: LodVisibilityTier,
    lateralOffset = 0,
    planeUpOffset = 0,
    forwardOffset = 0,
  ): void => {
    const bIdx = resolveBucketIndex(baseX, baseZ);
    const rec: PendingBillboard = {
      baseX,
      baseY,
      baseZ,
      lateralOffset,
      planeUpOffset,
      forwardOffset,
      scaleX: entry.worldW,
      scaleY: entry.worldH,
      frame0: entry.frames[0],
      frame1: entry.frames[1],
      animated: isTwoFrameAnimated(entry),
      maxLodTier,
    };

    if (entry.castsShadow) {
      shadowBucketItems[bIdx].push(rec);
    } else {
      floraBucketItems[bIdx].push(rec);
    }

    if (entry.shadowRadius > 0.001) {
      discBucketItems[bIdx].push({
        x: baseX,
        y: groundYForDisc + 0.015,
        z: baseZ,
        radius: entry.shadowRadius,
      });
    }
  };

  // 1. All 3,501 map.trees ([wx, wy, size, variant])
  for (let i = 0; i < map.trees.length; i++) {
    const [wx, wy, size, variant] = map.trees[i];
    const { lx, ly } = worldToLocal(map.window, wx, wy);
    if (lx < 0 || lx >= w || ly < 0 || ly >= h) continue;
    if (suppressedPropCells.has(`${lx},${ly}`)) continue;

    const entry = atlas.getTreeSprite(size, variant);
    const jx = (hash01(wx, wy, 11) * 2 - 1) * 0.18;
    const jz = (hash01(wx, wy, 23) * 2 - 1) * 0.18;
    const groundY = heightfield.groundYAt(lx, ly);
    const tier: LodVisibilityTier = entry.worldH >= 1.5 ? 2 : entry.worldH >= 1.2 ? 1 : 0;
    pushStaticSprite(entry, tileCenterX(lx) + jx, groundY, tileCenterZ(ly) + jz, groundY, tier);
  }

  // 2. Dense woodland rim crowns: every 'k' cell within Chebyshev distance 3 of any non-'k' cell
  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      if (heightfield.cellAt(lx, ly).char !== 'k') continue;

      let minCheb = 99;
      for (let dy = -3; dy <= 3; dy++) {
        const ny = ly + dy;
        if (ny < 0 || ny >= h) continue;
        const ady = Math.abs(dy);
        for (let dx = -3; dx <= 3; dx++) {
          const nx = lx + dx;
          if (nx < 0 || nx >= w) continue;
          if (heightfield.cellAt(nx, ny).char !== 'k') {
            const cheb = Math.max(Math.abs(dx), ady);
            if (cheb < minCheb) {
              minCheb = cheb;
            }
          }
        }
      }

      if (minCheb > 3) continue;

      const crownCount = minCheb === 1 || hash01(lx, ly, 31) < 0.45 ? 2 : 1;
      const groundY = heightfield.groundYAt(lx, ly);
      for (let c = 0; c < crownCount; c++) {
        const variant = Math.floor(hash01(lx, ly, 41 + c * 17) * 3);
        const entry = atlas.getThicketCrownSprite(variant);
        const jx = (hash01(lx, ly, 53 + c * 19) * 2 - 1) * 0.34;
        const jz = (hash01(lx, ly, 67 + c * 29) * 2 - 1) * 0.34;
        const yLift = 0.05 + hash01(lx, ly, 79 + c * 37) * 0.3;
        // At 1x & 0.5x (lodTier 0), render 100% of double/interior crowns;
        // at 0.25x (lodTier 1), render primary crown per rim tile;
        // at 290-tile Overview (lodTier 2), render outer-edge silhouette crowns.
        const crownTier: LodVisibilityTier =
          minCheb === 1 && c === 0 && ((lx + ly) & 1) === 0 ? 2 : c === 0 ? 1 : 0;
        pushStaticSprite(
          entry,
          tileCenterX(lx) + jx,
          groundY + yLift,
          tileCenterZ(ly) + jz,
          groundY,
          crownTier,
        );
      }
    }
  }

  // 3. Grid cell props & 'T' brazier point lights
  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      const cell = heightfield.cellAt(lx, ly);
      const ch = cell.char;
      const groundY = heightfield.groundYAt(lx, ly);

      if (ch === 'T') {
        pointLightPositions.push({
          wx: map.window.wx0 + lx + 0.5,
          wy: map.window.wy0 + ly + 0.5,
          y: groundY + 1.15,
          color: 0xffdca0,
          intensity: 0.95,
          distance: 10.5,
        });
      }

      if (suppressedPropCells.has(`${lx},${ly}`)) continue;

      const entry = atlas.getTilePropSprite(ch, lx, ly);
      if (entry === null) continue;

      const isFlora = ch === '"' || ch === 'f' || ch === 'v';
      const jx = isFlora ? (hash01(lx, ly, 101) * 2 - 1) * 0.25 : 0;
      const jz = isFlora ? (hash01(lx, ly, 109) * 2 - 1) * 0.25 : 0;
      const propTier: LodVisibilityTier = entry.worldH >= 1.5 ? 2 : entry.worldH >= 1.2 ? 1 : 0;
      pushStaticSprite(
        entry,
        tileCenterX(lx) + jx,
        groundY,
        tileCenterZ(ly) + jz,
        groundY,
        propTier,
      );
    }
  }

  const use3DLintelPlaques = nookLintels.length > 0;

  // 4. Map markers + landmark point lights (and fallback billboard crests only when no 3D lintels provided)
  for (let i = 0; i < map.markers.length; i++) {
    const marker = map.markers[i];
    const { lx, ly } = worldToLocal(map.window, marker.wx, marker.wy);
    if (lx < 0 || lx >= w || ly < 0 || ly >= h) continue;

    const groundY = surfaceYAt(lx, ly);
    const cx = tileCenterX(lx);
    const cz = tileCenterZ(ly);

    const entry = atlas.getMarkerSprite(marker);
    if (entry !== null) {
      const markerTier: LodVisibilityTier = entry.worldH >= 1.5 ? 2 : entry.worldH >= 1.2 ? 1 : 0;
      pushStaticSprite(entry, cx, groundY, cz, groundY, markerTier);
    }

    const isNook =
      marker.kind === 'nook' || marker.kind === 'twin_nook' || marker.kind === 'hidden_nook';

    if (isNook) {
      pointLightPositions.push({
        wx: marker.wx + 0.5,
        wy: marker.wy + 1.65,
        y: groundY + 1.65,
        color: 0xb8e6dc,
        intensity: 0.85,
        distance: 10.0,
      });

      if (!use3DLintelPlaques) {
        const allowed = marker.meta.allowed_bombs;
        if (Array.isArray(allowed) && allowed.length > 0) {
          const spacing = 0.58;
          const startOffset = -((allowed.length - 1) * spacing) * 0.5;
          for (let b = 0; b < allowed.length; b++) {
            const bombType = allowed[b];
            if (typeof bombType !== 'string') continue;
            const crest = atlas.getBombCrestSprite(bombType);
            if (crest === null) continue;
            pushStaticSprite(
              crest,
              cx,
              groundY,
              cz,
              groundY,
              0,
              startOffset + b * spacing,
              2.25,
              0.18,
            );
          }
        }
      }
    } else if (marker.kind === 'lookout') {
      // Warm hanging lantern point light on East balcony post of ▲1 The Old Oak Watchtower
      pointLightPositions.push({
        wx: marker.wx + 2.3,
        wy: marker.wy + 2.0,
        y: groundY + 2.45,
        color: 0xffdca0,
        intensity: 1.05,
        distance: 12.5,
      });
    } else if (marker.kind === 'dam' || marker.kind === 'emitter' || marker.kind === 'mirror') {
      const isDam = marker.kind === 'dam';
      pointLightPositions.push({
        wx: marker.wx + 0.5,
        wy: marker.wy + (isDam ? 1.5 : 0.5),
        y: groundY + (isDam ? 2.95 : 1.25),
        color: 0xffdca0,
        intensity: isDam ? 1.1 : 0.9,
        distance: isDam ? 14.0 : 9.5,
      });
    }
  }

  // 4b. Static 3D Nook Bomb Crest plaques bolted flush against each 3D stone shrine lintel
  for (let i = 0; i < nookLintels.length; i++) {
    const anchor = nookLintels[i];
    const allowed = anchor.allowedBombs;
    if (allowed.length === 0) continue;

    const spacing = 0.52;
    const startOffset = -((allowed.length - 1) * spacing) * 0.5;
    for (let b = 0; b < allowed.length; b++) {
      const crest = atlas.getBombCrestSprite(allowed[b]);
      if (crest === null) continue;
      lintelPlaques.push({
        x: anchor.centerX + startOffset + b * spacing,
        y: anchor.lintelY,
        z: anchor.frontZ + 0.02,
        scaleX: Math.min(0.46, crest.worldW * 0.76),
        scaleY: Math.min(0.42, crest.worldH * 0.74),
        frame0: crest.frames[0],
        frame1: crest.frames[1],
        animated: isTwoFrameAnimated(crest),
      });
    }
  }

  // 5. Sneak hero sprite permanently reserved at index 0 of shadowCastingBillboards & contactShadows
  const sneakInit = worldToLocal(map.window, 90, 564);
  const sneakClampedLx = Math.max(0, Math.min(Math.max(0, w - 1), Math.floor(sneakInit.lx)));
  const sneakClampedLy = Math.max(0, Math.min(Math.max(0, h - 1), Math.floor(sneakInit.ly)));
  const sneakInitGroundY = w > 0 && h > 0 ? surfaceYAt(sneakClampedLx, sneakClampedLy) : 0;
  const sneakEntry = atlas.getSneakSprite();
  const sneakPending: PendingBillboard = {
    baseX: tileCenterX(sneakClampedLx),
    baseY: sneakInitGroundY,
    baseZ: tileCenterZ(sneakClampedLy),
    lateralOffset: 0,
    planeUpOffset: 0,
    forwardOffset: 0,
    scaleX: sneakEntry.worldW,
    scaleY: sneakEntry.worldH,
    frame0: sneakEntry.frames[0],
    frame1: sneakEntry.frames[1],
    animated: isTwoFrameAnimated(sneakEntry),
    maxLodTier: 2,
  };
  const sneakDiscRadius = sneakEntry.shadowRadius;
  const sneakHasDisc = sneakDiscRadius > 0.001;

  // Bake compact 32x32 spatial buckets
  const shadowBuckets: BillboardBucket[] = [];
  const floraBuckets: BillboardBucket[] = [];
  const discBuckets: ShadowDiscBucket[] = [];
  let staticDiscTotal = 0;
  for (let b = 0; b < bucketTotal; b++) {
    shadowBuckets.push(buildShadowBillboardBucket(shadowBucketItems[b]));
    floraBuckets.push(buildFloraBillboardBucket(floraBucketItems[b]));
    const db = buildShadowDiscBucket(discBucketItems[b]);
    discBuckets.push(db);
    staticDiscTotal += db.countLod0;
  }

  // Build the 2 camera-facing billboard InstancedMeshes
  const unitBillboardGeo = createBottomPivotedBillboardGeometry();
  const shadowBatch = createDynamicBillboardBatch(
    sneakEntry.castsShadow ? sneakPending : null,
    shadowBuckets,
    unitBillboardGeo,
    shadowStandardMat,
    shadowDepthMat,
    true,
  );
  shadowBatch.mesh.name = 'shadowCastingBillboards';

  const floraBatch = createDynamicBillboardBatch(
    sneakEntry.castsShadow ? null : sneakPending,
    floraBuckets,
    unitBillboardGeo,
    floraStandardMat,
    null,
    false,
  );
  floraBatch.mesh.name = 'floraBillboards';
  unitBillboardGeo.dispose();

  // Build static 3D InstancedMesh for Nook Bomb Crest lintel plaques
  const plaqueBatch = buildStaticLintelPlaqueBatch(
    lintelPlaques,
    plaqueStandardMat,
    plaqueDepthMat,
  );

  // Build 1 InstancedMesh of 2-triangle procedural oval contact-shadow quads (6x fewer tris than CircleGeometry(1, 12))
  const discGeo = new THREE.PlaneGeometry(2, 2);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    color: 0x2b3e58,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  applyContactShadowDiscPatch(discMat, 'brambles-contact-shadow-disc-v1');

  const discHeroCount = sneakHasDisc ? 1 : 0;
  const discCapacity = Math.max(1, discHeroCount + staticDiscTotal);
  const discMesh = new THREE.InstancedMesh(discGeo, discMat, discCapacity);
  discMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  discMesh.count = discHeroCount;
  discMesh.name = 'contactShadows';
  discMesh.renderOrder = 1;
  discMesh.frustumCulled = false;

  const discOut = discMesh.instanceMatrix.array;
  if (sneakHasDisc) {
    discOut[0] = sneakDiscRadius;
    discOut[5] = 1;
    discOut[10] = sneakDiscRadius;
    discOut[12] = sneakPending.baseX;
    discOut[13] = sneakInitGroundY + 0.015;
    discOut[14] = sneakPending.baseZ;
    discOut[15] = 1;
  }

  discMesh.matrixAutoUpdate = false;
  discMesh.updateMatrix();
  shadowBatch.mesh.matrixAutoUpdate = false;
  shadowBatch.mesh.updateMatrix();
  floraBatch.mesh.matrixAutoUpdate = false;
  floraBatch.mesh.updateMatrix();
  plaqueBatch.mesh.matrixAutoUpdate = false;
  plaqueBatch.mesh.updateMatrix();

  group.add(discMesh);
  group.add(shadowBatch.mesh);
  group.add(floraBatch.mesh);
  group.add(plaqueBatch.mesh);

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quat = new THREE.Quaternion();
  const fixedBillboardTiltX = -(Math.PI / 2 - THREE.MathUtils.degToRad(CAMERA_PITCH_DEG));
  let currentYawRad = Number.NaN;
  let lastFrameParity = -1;

  const applyDynamicAnimFrame = (
    batch: DynamicBillboardBatchBuffers,
    frameParity: number,
  ): void => {
    const animCount = batch.activeAnimCount;
    if (animCount === 0 || batch.mesh.count === 0) return;

    const indices = batch.animIndices;
    const src = frameParity === 0 ? batch.animFrame0Rects : batch.animFrame1Rects;
    const dst = batch.uvAttr.array as Float32Array;
    // Coalesce nearby animated instances (gap <= 8) into compact bufferSubData update ranges
    let runStart = -1;
    let runEnd = -1;
    for (let i = 0; i < animCount; i++) {
      const idx = indices[i];
      const instIdx = idx * 4;
      const srcIdx = i * 4;
      dst[instIdx] = src[srcIdx];
      dst[instIdx + 1] = src[srcIdx + 1];
      dst[instIdx + 2] = src[srcIdx + 2];
      dst[instIdx + 3] = src[srcIdx + 3];

      if (runStart < 0) {
        runStart = idx;
        runEnd = idx + 1;
      } else if (idx <= runEnd + 8) {
        runEnd = idx + 1;
      } else {
        batch.uvAttr.addUpdateRange(runStart * 4, (runEnd - runStart) * 4);
        runStart = idx;
        runEnd = idx + 1;
      }
    }
    if (runStart >= 0) {
      batch.uvAttr.addUpdateRange(runStart * 4, (runEnd - runStart) * 4);
    }
    batch.uvAttr.needsUpdate = true;
  };

  const applyStaticAnimFrame = (
    uvAttr: THREE.InstancedBufferAttribute,
    anim: StaticAnimatedBatch,
    frameParity: number,
  ): void => {
    const indices = anim.indices;
    if (indices.length === 0) return;

    const src = frameParity === 0 ? anim.frame0Rects : anim.frame1Rects;
    const dst = uvAttr.array as Float32Array;
    for (let i = 0; i < indices.length; i++) {
      const instIdx = indices[i] * 4;
      const srcIdx = i * 4;
      dst[instIdx] = src[srcIdx];
      dst[instIdx + 1] = src[srcIdx + 1];
      dst[instIdx + 2] = src[srcIdx + 2];
      dst[instIdx + 3] = src[srcIdx + 3];
    }
    uvAttr.needsUpdate = true;
  };

  let cachedBx0 = -1;
  let cachedBx1 = -1;
  let cachedBy0 = -1;
  let cachedBy1 = -1;
  let cachedLodTier = -1;

  const updateVisibleWindow = (
    minLx: number,
    maxLx: number,
    minLy: number,
    maxLy: number,
    spanTiles: number,
  ): void => {
    const loX = Math.min(minLx, maxLx);
    const hiX = Math.max(minLx, maxLx);
    const loY = Math.min(minLy, maxLy);
    const hiY = Math.max(minLy, maxLy);

    const bx0 = Math.max(0, Math.min(bucketCols - 1, Math.floor(loX / BUCKET_SIZE)));
    const bx1 = Math.max(0, Math.min(bucketCols - 1, Math.floor(hiX / BUCKET_SIZE)));
    const by0 = Math.max(0, Math.min(bucketRows - 1, Math.floor(loY / BUCKET_SIZE)));
    const by1 = Math.max(0, Math.min(bucketRows - 1, Math.floor(hiY / BUCKET_SIZE)));
    const lodTier: LodVisibilityTier = spanTiles > 150 ? 2 : spanTiles > 80 ? 1 : 0;

    if (
      bx0 === cachedBx0 &&
      bx1 === cachedBx1 &&
      by0 === cachedBy0 &&
      by1 === cachedBy1 &&
      lodTier === cachedLodTier
    ) {
      return;
    }
    cachedBx0 = bx0;
    cachedBx1 = bx1;
    cachedBy0 = by0;
    cachedBy1 = by1;
    cachedLodTier = lodTier;

    packVisibleBillboardBuckets(
      shadowBatch,
      shadowBuckets,
      bucketCols,
      bx0,
      bx1,
      by0,
      by1,
      lodTier,
    );
    updateBatchMatricesForAngles(shadowBatch, quat);
    if (lastFrameParity === 1) {
      applyDynamicAnimFrame(shadowBatch, 1);
    }

    if (lodTier === 2 && floraBatch.heroCount === 0) {
      floraBatch.mesh.count = 0;
      floraBatch.activeAnimCount = 0;
    } else {
      packVisibleBillboardBuckets(
        floraBatch,
        floraBuckets,
        bucketCols,
        bx0,
        bx1,
        by0,
        by1,
        lodTier,
      );
      updateBatchMatricesForAngles(floraBatch, quat);
      if (lastFrameParity === 1) {
        applyDynamicAnimFrame(floraBatch, 1);
      }
    }

    if (lodTier === 2) {
      discMesh.count = 0;
    } else {
      let discCursor = discHeroCount;
      for (let by = by0; by <= by1; by++) {
        const rowBase = by * bucketCols;
        for (let bx = bx0; bx <= bx1; bx++) {
          const b = discBuckets[rowBase + bx];
          const take = lodTier === 1 ? b.countLod1 : b.countLod0;
          if (take === 0) continue;
          const srcMat = b.matrices;
          const floatLen = take * 16;
          const dstBase = discCursor * 16;
          for (let f = 0; f < floatLen; f++) {
            discOut[dstBase + f] = srcMat[f];
          }
          discCursor += take;
        }
      }
      discMesh.count = discCursor;
      if (discCursor > 0) {
        discMesh.instanceMatrix.clearUpdateRanges();
        discMesh.instanceMatrix.addUpdateRange(0, discCursor * 16);
        discMesh.instanceMatrix.needsUpdate = true;
      }
    }
  };

  const setCameraYaw = (yawRad: number): void => {
    if (Math.abs(yawRad - currentYawRad) < 1e-5) {
      return;
    }
    currentYawRad = yawRad;
    sharedCelUniforms.uCameraYaw.value = yawRad;

    euler.set(fixedBillboardTiltX, yawRad, 0, 'YXZ');
    quat.setFromEuler(euler);

    updateBatchMatricesForAngles(shadowBatch, quat);
    updateBatchMatricesForAngles(floraBatch, quat);
  };

  // Initialize fixed 60° pitch, 0 yaw and default 1x Play window around ▲1 Old Oak / Sneak
  setCameraYaw(0);
  updateVisibleWindow(
    sneakClampedLx - 38,
    sneakClampedLx + 38,
    sneakClampedLy - 30,
    sneakClampedLy + 30,
    26,
  );

  const resolveSneakSpriteKey = (pose: SneakPose): SneakSpriteKey => {
    if (pose.anim === 'roll') {
      return 'sneak_roll';
    }
    if (pose.anim === 'hop' || pose.anim === 'run') {
      const secondHalf = pose.frame >= 2;
      if (pose.facing === 'n') {
        return secondHalf ? 'sneak_n_run_b' : 'sneak_n_run';
      }
      if (pose.facing === 's') {
        return secondHalf ? 'sneak_s_run_b' : 'sneak_s_run';
      }
      return secondHalf ? 'sneak_e_run_b' : 'sneak_e_run';
    }
    return pose.facing === 'n'
      ? 'sneak_n_idle'
      : pose.facing === 's'
        ? 'sneak_s_idle'
        : 'sneak_e_idle';
  };

  const setSneakPose = (pose: SneakPose): void => {
    const spriteKey = resolveSneakSpriteKey(pose);
    const entry =
      typeof atlas.getSneakAnimSprite === 'function'
        ? atlas.getSneakAnimSprite(spriteKey)
        : sneakEntry;
    const flipX = pose.facing === 'w';
    const frameIdx = (pose.frame & 1) as 0 | 1;
    const rect = entry.frames[frameIdx];

    const targetBatch = sneakEntry.castsShadow ? shadowBatch : floraBatch;
    const uvArr = targetBatch.uvAttr.array as Float32Array;
    const nextU0 = Math.fround(flipX ? rect.u1 : rect.u0);
    const nextV0 = Math.fround(rect.v0);
    const nextUw = Math.fround(flipX ? -(rect.u1 - rect.u0) : rect.u1 - rect.u0);
    const nextVh = Math.fround(rect.v1 - rect.v0);
    if (uvArr[0] !== nextU0 || uvArr[1] !== nextV0 || uvArr[2] !== nextUw || uvArr[3] !== nextVh) {
      uvArr[0] = nextU0;
      uvArr[1] = nextV0;
      uvArr[2] = nextUw;
      uvArr[3] = nextVh;
      targetBatch.uvAttr.addUpdateRange(0, 4);
      targetBatch.uvAttr.needsUpdate = true;
    }

    const bx0 = pose.lx;
    const by0 = pose.groundY + pose.airY;
    const bz0 = pose.lz;
    const sx0 = entry.worldW * pose.squashX;
    const sy0 = entry.worldH * pose.squashY;

    targetBatch.baseX[0] = bx0;
    targetBatch.baseY[0] = by0;
    targetBatch.baseZ[0] = bz0;
    targetBatch.scaleX[0] = sx0;
    targetBatch.scaleY[0] = sy0;

    const qx = quat.x;
    const qy = quat.y;
    const qz = quat.z;
    const qw = quat.w;
    const x2 = qx + qx;
    const y2 = qy + qy;
    const z2 = qz + qz;
    const xx = qx * x2;
    const xy = qx * y2;
    const xz = qx * z2;
    const yy = qy * y2;
    const yz = qy * z2;
    const zz = qz * z2;
    const wxQ = qw * x2;
    const wyQ = qw * y2;
    const wzQ = qw * z2;

    const r00 = 1 - (yy + zz);
    const r10 = xy + wzQ;
    const r20 = xz - wyQ;
    const r01 = xy - wzQ;
    const r11 = 1 - (xx + zz);
    const r21 = yz + wxQ;
    const r02 = xz + wyQ;
    const r12 = yz - wxQ;
    const r22 = 1 - (xx + yy);

    const lo = targetBatch.lateralOffset[0];
    const uo = targetBatch.planeUpOffset[0];
    const fo = targetBatch.forwardOffset[0];
    const out = targetBatch.mesh.instanceMatrix.array;
    out[0] = r00 * sx0;
    out[1] = r10 * sx0;
    out[2] = r20 * sx0;
    out[3] = 0;
    out[4] = r01 * sy0;
    out[5] = r11 * sy0;
    out[6] = r21 * sy0;
    out[7] = 0;
    out[8] = r02;
    out[9] = r12;
    out[10] = r22;
    out[11] = 0;
    out[12] = bx0 + r00 * lo + r01 * uo + r02 * fo;
    out[13] = by0 + r10 * lo + r11 * uo + r12 * fo;
    out[14] = bz0 + r20 * lo + r21 * uo + r22 * fo;
    out[15] = 1;
    targetBatch.mesh.instanceMatrix.addUpdateRange(0, 16);
    targetBatch.mesh.instanceMatrix.needsUpdate = true;

    if (sneakHasDisc) {
      const isSideGallop =
        (pose.anim === 'run' || pose.anim === 'hop') &&
        (pose.facing === 'e' || pose.facing === 'w');
      const baseShadowR = entry.shadowRadius * (isSideGallop ? 1.32 : 1.0);
      const scaledRadius = baseShadowR / (1 + Math.max(0, pose.airY) * 1.15);
      discOut[0] = scaledRadius;
      discOut[1] = 0;
      discOut[2] = 0;
      discOut[3] = 0;
      discOut[4] = 0;
      discOut[5] = 1;
      discOut[6] = 0;
      discOut[7] = 0;
      discOut[8] = 0;
      discOut[9] = 0;
      discOut[10] = scaledRadius;
      discOut[11] = 0;
      discOut[12] = pose.lx;
      discOut[13] = pose.groundY + 0.015;
      discOut[14] = pose.lz;
      discOut[15] = 1;
      if (discMesh.count > 0) {
        discMesh.instanceMatrix.addUpdateRange(0, 16);
        discMesh.instanceMatrix.needsUpdate = true;
      }
    }
  };

  const setSneakWorldPos = (wx: number, wy: number): void => {
    const local = worldToLocal(map.window, wx, wy);
    const isIntX = Math.abs(local.lx - Math.round(local.lx)) < 1e-4;
    const isIntY = Math.abs(local.ly - Math.round(local.ly)) < 1e-4;
    const px = isIntX ? Math.round(local.lx) + 0.5 : local.lx;
    const pz = isIntY ? Math.round(local.ly) + 0.5 : local.ly;

    const tileLx = Math.max(0, Math.min(Math.max(0, w - 1), Math.floor(px)));
    const tileLy = Math.max(0, Math.min(Math.max(0, h - 1), Math.floor(pz)));
    const groundY = w > 0 && h > 0 ? surfaceYAt(tileLx, tileLy) : 0;

    setSneakPose({
      lx: px,
      lz: pz,
      groundY,
      airY: 0,
      facing: 's',
      anim: 'idle',
      frame: 0,
      squashX: 1,
      squashY: 1,
    });
  };

  let celEnabled = true;
  let currentContactShadowOpacity = 0.22;

  const setCelShading = (enabled: boolean): void => {
    celEnabled = enabled;
    sharedCelUniforms.uCelEnabled.value = enabled ? 1.0 : 0.0;
    discMat.opacity = enabled ? currentContactShadowOpacity : currentContactShadowOpacity * 0.75;
  };

  const setSunDirection = (sunDir: THREE.Vector3): void => {
    sharedCelUniforms.uSunDirWorld.value.copy(sunDir).normalize();
  };

  const setDayNightSample = (sample: DayNightSample): void => {
    sharedCelUniforms.uSunDirWorld.value
      .set(sample.lightDir.x, sample.lightDir.y, sample.lightDir.z)
      .normalize();
    sharedCelUniforms.uSunIntensity.value = sample.pbrSunIntensity;
    sharedCelUniforms.uCelSunTint.value.set(
      sample.celSunTint.r,
      sample.celSunTint.g,
      sample.celSunTint.b,
    );
    sharedCelUniforms.uCelShadowTint.value.set(
      sample.celShadowTint.r,
      sample.celShadowTint.g,
      sample.celShadowTint.b,
    );
    sharedCelUniforms.uCelRimTint.value.set(
      sample.celRimTint.r,
      sample.celRimTint.g,
      sample.celRimTint.b,
    );
    sharedCelUniforms.uPointGlowScale.value = sample.pointGlowScale;
    currentContactShadowOpacity = sample.contactShadowOpacity;
    discMat.opacity = celEnabled ? sample.contactShadowOpacity : sample.contactShadowOpacity * 0.75;
  };

  const setWindState = (elapsedSec: number, windStrength: number): void => {
    sharedCelUniforms.uWindTime.value = Math.max(0, elapsedSec);
    sharedCelUniforms.uWindStrength.value = Math.max(0, windStrength);
  };

  const setSnowCover = (snowCover: number): void => {
    sharedCelUniforms.uSnowCover.value = Number.isFinite(snowCover)
      ? THREE.MathUtils.clamp(snowCover, 0, 1)
      : 0.0;
  };

  const update = (elapsedSec: number): void => {
    const safeSec = Math.max(0, elapsedSec);
    sharedCelUniforms.uWindTime.value = safeSec;
    const parity = Math.floor(safeSec * 3) & 1;
    if (parity === lastFrameParity) return;
    lastFrameParity = parity;
    applyDynamicAnimFrame(shadowBatch, parity);
    applyDynamicAnimFrame(floraBatch, parity);
    applyStaticAnimFrame(plaqueBatch.uvAttr, plaqueBatch.anim, parity);
  };

  const dispose = (): void => {
    shadowBatch.mesh.geometry.dispose();
    floraBatch.mesh.geometry.dispose();
    plaqueBatch.mesh.geometry.dispose();
    discGeo.dispose();
    shadowStandardMat.dispose();
    floraStandardMat.dispose();
    plaqueStandardMat.dispose();
    shadowDepthMat.dispose();
    plaqueDepthMat.dispose();
    discMat.dispose();
    spriteTex.dispose();
    normalTex.dispose();
  };

  return {
    group,
    pointLightPositions,
    setCameraYaw,
    setSneakWorldPos,
    setSneakPose,
    setCelShading,
    setSunDirection,
    setDayNightSample,
    setWindState,
    setSnowCover,
    updateVisibleWindow,
    update,
    dispose,
  };
}
