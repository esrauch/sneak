import * as THREE from 'three';
import type { NookLintelAnchor } from './buildings3d';
import {
  buildPatchedLightsFragmentBegin,
  type CelShaderPatchTarget,
  type CelUniforms,
} from './celMaterial';
import {
  type BramblesHeightfield,
  type BramblesMapData,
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
  setCameraAngles(pitchDeg: number, yawRad: number): void;
  setSneakWorldPos(wx: number, wy: number): void;
  setCelShading(enabled: boolean): void;
  setSunDirection(sunDir: THREE.Vector3): void;
  update(elapsedSec: number): void;
  dispose(): void;
}

export interface BillboardCelSharedUniforms {
  uNormalMap: { value: THREE.DataTexture };
  uCelEnabled: { value: number };
  uSunDirWorld: { value: THREE.Vector3 };
  uCameraYaw: { value: number };
  uSunIntensity: { value: number };
}

export interface BillboardCelRoleOptions {
  isFlora: boolean;
  yawFollow: boolean;
}

interface BillboardMaterialUserData {
  celUniforms?: CelUniforms;
}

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

interface AnimatedBatch {
  indices: Int32Array;
  frame0Rects: Float32Array;
  frame1Rects: Float32Array;
}

interface BillboardBatchBuffers {
  mesh: THREE.InstancedMesh;
  uvAttr: THREE.InstancedBufferAttribute;
  baseX: Float32Array;
  baseY: Float32Array;
  baseZ: Float32Array;
  lateralOffset: Float32Array;
  planeUpOffset: Float32Array;
  forwardOffset: Float32Array;
  scaleX: Float32Array;
  scaleY: Float32Array;
  anim: AnimatedBatch;
}

const BILLBOARD_CEL_PARS_INJECTION = /* glsl */ `
uniform sampler2D uNormalMap;
uniform float uCelEnabled;
uniform vec3 uSunDirWorld;
uniform float uCameraYaw;
uniform float uSunIntensity;
uniform float uIsFlora;
uniform float uYawFollow;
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
		vec3 outerGlow = mix( vec3( 1.0, 0.76, 0.38 ), lightTint, 0.50 ) * 0.22;
		vec3 innerGlow = mix( vec3( 1.0, 0.92, 0.62 ), lightTint, 0.40 ) * 0.28;
		reflectedLight.directDiffuse += material.diffuseColor * ( outerGlow * outerRing + innerGlow * innerRing );
		return;
	}

	if ( celLightKind == 0 ) {
		celDirHandled = 1.0;
		float unshadowedPeak = celPeak3( celDirUnshadowedColor );
		float denom = unshadowedPeak > 0.001 ? unshadowedPeak : max( 0.001, uSunIntensity );
		float shadowLevel = clamp( celPeak3( directLight.color ) / denom, 0.0, 1.0 );
		float shadowCut = smoothstep( 0.46, 0.54, shadowLevel );

		// Dark sepia INK outline / eye pupil / bright flame-core pixel (alpha = 0 in normalRgba)
		if ( nSample.a < 0.5 ) {
			vec3 inkShade = uIsFlora > 0.5
				? mix( vec3( 0.72, 0.78, 0.86 ), vec3( 1.0 ), shadowCut )
				: vec3( 1.0 );
			reflectedLight.directDiffuse += material.diffuseColor * inkShade;
			return;
		}

		const vec3 bandShadow = vec3( 0.43, 0.54, 0.72 );
		const vec3 bandSun = vec3( 1.07, 1.04, 0.96 );
		float rawNdotL = clamp( dot( worldN, normalize( uSunDirWorld ) ), 0.0, 1.0 );

		if ( uIsFlora > 0.5 ) {
			// Ground flora tufts & wildflowers (localN = (0,1,0)) lockstep with ground shadow underneath
			float sunBand = smoothstep( 0.24, 0.27, rawNdotL ) * shadowCut;
			vec3 celShade = mix( bandShadow, bandSun, sunBand );
			reflectedLight.directDiffuse += material.diffuseColor * celShade;
			return;
		}

		// Trees, crowns, Sneak, Wardens, props & 3D shrine lintel crests:
		// binary 2-band puff/cylinder/dome cel split + GameCube shadow-side silhouette rim
		float sunBand = smoothstep( 0.26, 0.30, rawNdotL ) * shadowCut;
		vec3 celShade = mix( bandShadow, bandSun, sunBand );
		float rimBand = ( 1.0 - sunBand ) * smoothstep( 0.62, 0.68, 1.0 - clamp( localN.z, 0.0, 1.0 ) );
		celShade += vec3( 0.22, 0.28, 0.34 ) * rimBand;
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
		reflectedLight.indirectDiffuse += material.diffuseColor * vec3( 0.43, 0.54, 0.72 );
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

function applyBillboardDepthUvPatch(material: THREE.MeshDepthMaterial, cacheKey: string): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute vec4 aUvRect;')
      .replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = aUvRect.xy + uv * aUvRect.zw;\n#endif',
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
  shader.uniforms.uIsFlora = { value: role.isFlora ? 1.0 : 0.0 };
  shader.uniforms.uYawFollow = { value: role.yawFollow ? 1.0 : 0.0 };

  const uvParsAnchor = '#include <uv_pars_vertex>';
  const uvVertAnchor = '#include <uv_vertex>';
  const parsAnchor = '#include <lights_physical_pars_fragment>';
  const beginAnchor = '#include <lights_fragment_begin>';

  if (!shader.vertexShader.includes(uvParsAnchor) || !shader.vertexShader.includes(uvVertAnchor)) {
    throw new Error(
      'Billboard MeshStandardMaterial vertexShader missing expected UV #include anchors',
    );
  }
  if (!shader.fragmentShader.includes(parsAnchor) || !shader.fragmentShader.includes(beginAnchor)) {
    throw new Error(
      'Billboard MeshStandardMaterial fragmentShader missing expected Three.js r174 light #include anchors',
    );
  }

  shader.vertexShader = shader.vertexShader
    .replace(uvParsAnchor, `${uvParsAnchor}\nattribute vec4 aUvRect;`)
    .replace(
      uvVertAnchor,
      `${uvVertAnchor}\n#ifdef USE_MAP\n  vMapUv = aUvRect.xy + uv * aUvRect.zw;\n#endif`,
    );

  const patchedBegin = buildPatchedLightsFragmentBegin();
  shader.fragmentShader = shader.fragmentShader
    .replace(parsAnchor, BILLBOARD_CEL_PARS_INJECTION)
    .replace(beginAnchor, patchedBegin);
}

function createBillboardCelStandardMaterial(
  spriteTex: THREE.DataTexture,
  sharedUniforms: BillboardCelSharedUniforms,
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
  };
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    applyBillboardCelShaderPatch(shader, sharedUniforms, role);
  };
  return mat;
}

function buildBillboardBatch(
  items: PendingBillboard[],
  baseGeo: THREE.PlaneGeometry,
  material: THREE.MeshStandardMaterial,
  depthMaterial: THREE.MeshDepthMaterial | null,
  castShadow: boolean,
): BillboardBatchBuffers {
  const count = items.length;
  const geo = baseGeo.clone();
  const uvArray = new Float32Array(Math.max(1, count) * 4);
  const uvAttr = new THREE.InstancedBufferAttribute(uvArray, 4);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aUvRect', uvAttr);

  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count));
  mesh.count = count;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = !castShadow;
  mesh.frustumCulled = false;
  if (depthMaterial !== null) {
    mesh.customDepthMaterial = depthMaterial;
  }

  const baseX = new Float32Array(count);
  const baseY = new Float32Array(count);
  const baseZ = new Float32Array(count);
  const lateralOffset = new Float32Array(count);
  const planeUpOffset = new Float32Array(count);
  const forwardOffset = new Float32Array(count);
  const scaleX = new Float32Array(count);
  const scaleY = new Float32Array(count);

  let animCount = 0;
  for (let i = 0; i < count; i++) {
    if (items[i].animated) {
      animCount++;
    }
  }

  const animIndices = new Int32Array(animCount);
  const frame0Rects = new Float32Array(animCount * 4);
  const frame1Rects = new Float32Array(animCount * 4);

  let animCursor = 0;
  for (let i = 0; i < count; i++) {
    const it = items[i];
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
    uvArray[o4] = f0.u0;
    uvArray[o4 + 1] = f0.v0;
    uvArray[o4 + 2] = f0.u1 - f0.u0;
    uvArray[o4 + 3] = f0.v1 - f0.v0;

    if (it.animated) {
      const f1 = it.frame1;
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

  uvAttr.needsUpdate = true;

  return {
    mesh,
    uvAttr,
    baseX,
    baseY,
    baseZ,
    lateralOffset,
    planeUpOffset,
    forwardOffset,
    scaleX,
    scaleY,
    anim: {
      indices: animIndices,
      frame0Rects,
      frame1Rects,
    },
  };
}

function buildStaticLintelPlaqueBatch(
  plaques: PendingLintelPlaque[],
  material: THREE.MeshStandardMaterial,
  depthMaterial: THREE.MeshDepthMaterial,
): { mesh: THREE.InstancedMesh; uvAttr: THREE.InstancedBufferAttribute; anim: AnimatedBatch } {
  const count = plaques.length;
  const geo = createCenterPivotedPlaqueGeometry();
  const uvArray = new Float32Array(Math.max(1, count) * 4);
  const uvAttr = new THREE.InstancedBufferAttribute(uvArray, 4);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aUvRect', uvAttr);

  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count));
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

function updateBatchMatricesForAngles(batch: BillboardBatchBuffers, quat: THREE.Quaternion): void {
  const count = batch.mesh.count;
  if (count === 0) return;

  // Precompute unit rotation basis columns from quaternion once for the whole batch.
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

  const sharedCelUniforms: BillboardCelSharedUniforms = {
    uNormalMap: { value: normalTex },
    uCelEnabled: { value: 1.0 },
    uSunDirWorld: { value: defaultSunDir },
    uCameraYaw: { value: 0.0 },
    uSunIntensity: { value: 1.62 },
  };

  const shadowStandardMat = createBillboardCelStandardMaterial(
    spriteTex,
    sharedCelUniforms,
    { isFlora: false, yawFollow: true },
    'brambles-billboard-cel-shadow-v2',
  );
  const floraStandardMat = createBillboardCelStandardMaterial(
    spriteTex,
    sharedCelUniforms,
    { isFlora: true, yawFollow: true },
    'brambles-billboard-cel-flora-v2',
  );
  const plaqueStandardMat = createBillboardCelStandardMaterial(
    spriteTex,
    sharedCelUniforms,
    { isFlora: false, yawFollow: false },
    'brambles-billboard-cel-plaque-v2',
  );

  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: spriteTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
  applyBillboardDepthUvPatch(depthMat, 'brambles-billboard-depth-v1');

  const shadowItems: PendingBillboard[] = [];
  const floraItems: PendingBillboard[] = [];
  const shadowDiscs: PendingShadowDisc[] = [];
  const lintelPlaques: PendingLintelPlaque[] = [];
  const pointLightPositions: PointLightSpec[] = [];

  const w = heightfield.width;
  const h = heightfield.height;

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

  const pushSprite = (
    entry: SpriteEntry,
    baseX: number,
    baseY: number,
    baseZ: number,
    groundYForDisc: number,
    lateralOffset = 0,
    planeUpOffset = 0,
    forwardOffset = 0,
  ): { isShadowBatch: boolean; batchIndex: number; discIndex: number } => {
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
    };

    let batchIndex: number;
    if (entry.castsShadow) {
      batchIndex = shadowItems.length;
      shadowItems.push(rec);
    } else {
      batchIndex = floraItems.length;
      floraItems.push(rec);
    }

    let discIndex = -1;
    if (entry.shadowRadius > 0.001) {
      discIndex = shadowDiscs.length;
      shadowDiscs.push({
        x: baseX,
        y: groundYForDisc + 0.015,
        z: baseZ,
        radius: entry.shadowRadius,
      });
    }

    return { isShadowBatch: entry.castsShadow, batchIndex, discIndex };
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
    pushSprite(entry, tileCenterX(lx) + jx, groundY, tileCenterZ(ly) + jz, groundY);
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
        pushSprite(entry, tileCenterX(lx) + jx, groundY + yLift, tileCenterZ(ly) + jz, groundY);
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
      pushSprite(entry, tileCenterX(lx) + jx, groundY, tileCenterZ(ly) + jz, groundY);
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
      pushSprite(entry, cx, groundY, cz, groundY);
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
            pushSprite(crest, cx, groundY, cz, groundY, startOffset + b * spacing, 2.25, 0.18);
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

  // 5. Sneak hero sprite, initially at (90, 564) in front of ▲1 The Old Oak
  const sneakInit = worldToLocal(map.window, 90, 564);
  const sneakClampedLx = Math.max(0, Math.min(w - 1, Math.floor(sneakInit.lx)));
  const sneakClampedLy = Math.max(0, Math.min(h - 1, Math.floor(sneakInit.ly)));
  const sneakInitGroundY = surfaceYAt(sneakClampedLx, sneakClampedLy);
  const sneakEntry = atlas.getSneakSprite();
  const sneakSlot = pushSprite(
    sneakEntry,
    tileCenterX(sneakClampedLx),
    sneakInitGroundY,
    tileCenterZ(sneakClampedLy),
    sneakInitGroundY,
  );

  // Build the 2 camera-facing billboard InstancedMeshes
  const unitBillboardGeo = createBottomPivotedBillboardGeometry();
  const shadowBatch = buildBillboardBatch(
    shadowItems,
    unitBillboardGeo,
    shadowStandardMat,
    depthMat,
    true,
  );
  shadowBatch.mesh.name = 'shadowCastingBillboards';

  const floraBatch = buildBillboardBatch(
    floraItems,
    unitBillboardGeo,
    floraStandardMat,
    null,
    false,
  );
  floraBatch.mesh.name = 'floraBillboards';
  unitBillboardGeo.dispose();

  // Build static 3D InstancedMesh for Nook Bomb Crest lintel plaques
  const plaqueBatch = buildStaticLintelPlaqueBatch(lintelPlaques, plaqueStandardMat, depthMat);

  // Build 1 InstancedMesh of grounded cool cobalt-slate contact-shadow discs
  const discGeo = new THREE.CircleGeometry(1, 12);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    color: 0x2b3e58,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const discCount = shadowDiscs.length;
  const discMesh = new THREE.InstancedMesh(discGeo, discMat, Math.max(1, discCount));
  discMesh.count = discCount;
  discMesh.name = 'contactShadows';
  discMesh.renderOrder = 1;
  discMesh.frustumCulled = false;

  const dummyMatrix = new THREE.Matrix4();
  for (let i = 0; i < discCount; i++) {
    const d = shadowDiscs[i];
    dummyMatrix.makeScale(d.radius, 1, d.radius);
    dummyMatrix.setPosition(d.x, d.y, d.z);
    discMesh.setMatrixAt(i, dummyMatrix);
  }
  discMesh.instanceMatrix.needsUpdate = true;

  group.add(discMesh);
  group.add(shadowBatch.mesh);
  group.add(floraBatch.mesh);
  group.add(plaqueBatch.mesh);

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quat = new THREE.Quaternion();
  let currentPitchDeg = Number.NaN;
  let currentYawRad = Number.NaN;

  const setCameraAngles = (pitchDeg: number, yawRad: number): void => {
    if (Math.abs(pitchDeg - currentPitchDeg) < 1e-5 && Math.abs(yawRad - currentYawRad) < 1e-5) {
      return;
    }
    currentPitchDeg = pitchDeg;
    currentYawRad = yawRad;
    sharedCelUniforms.uCameraYaw.value = yawRad;

    const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
    euler.set(-(Math.PI / 2 - pitchRad), yawRad, 0, 'YXZ');
    quat.setFromEuler(euler);

    updateBatchMatricesForAngles(shadowBatch, quat);
    updateBatchMatricesForAngles(floraBatch, quat);
  };

  // Initialize default 60° pitch, 0 yaw
  setCameraAngles(60, 0);

  const setSneakWorldPos = (wx: number, wy: number): void => {
    const local = worldToLocal(map.window, wx, wy);
    const isIntX = Math.abs(local.lx - Math.round(local.lx)) < 1e-4;
    const isIntY = Math.abs(local.ly - Math.round(local.ly)) < 1e-4;
    const px = isIntX ? Math.round(local.lx) + 0.5 : local.lx;
    const pz = isIntY ? Math.round(local.ly) + 0.5 : local.ly;

    const tileLx = Math.max(0, Math.min(w - 1, Math.floor(px)));
    const tileLy = Math.max(0, Math.min(h - 1, Math.floor(pz)));
    const groundY = surfaceYAt(tileLx, tileLy);

    const targetBatch = sneakSlot.isShadowBatch ? shadowBatch : floraBatch;
    const idx = sneakSlot.batchIndex;
    targetBatch.baseX[idx] = px;
    targetBatch.baseY[idx] = groundY;
    targetBatch.baseZ[idx] = pz;

    const m = idx * 16;
    targetBatch.mesh.instanceMatrix.array[m + 12] = px;
    targetBatch.mesh.instanceMatrix.array[m + 13] = groundY;
    targetBatch.mesh.instanceMatrix.array[m + 14] = pz;
    targetBatch.mesh.instanceMatrix.needsUpdate = true;

    if (sneakSlot.discIndex >= 0) {
      const r = shadowDiscs[sneakSlot.discIndex].radius;
      dummyMatrix.makeScale(r, 1, r);
      dummyMatrix.setPosition(px, groundY + 0.015, pz);
      discMesh.setMatrixAt(sneakSlot.discIndex, dummyMatrix);
      discMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const setCelShading = (enabled: boolean): void => {
    sharedCelUniforms.uCelEnabled.value = enabled ? 1.0 : 0.0;
    discMat.opacity = enabled ? 0.22 : 0.16;
  };

  const setSunDirection = (sunDir: THREE.Vector3): void => {
    sharedCelUniforms.uSunDirWorld.value.copy(sunDir).normalize();
  };

  let lastFrameParity = -1;
  const applyAnimFrame = (
    uvAttr: THREE.InstancedBufferAttribute,
    anim: AnimatedBatch,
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

  const update = (elapsedSec: number): void => {
    const parity = Math.floor(Math.max(0, elapsedSec) * 3) & 1;
    if (parity === lastFrameParity) return;
    lastFrameParity = parity;
    applyAnimFrame(shadowBatch.uvAttr, shadowBatch.anim, parity);
    applyAnimFrame(floraBatch.uvAttr, floraBatch.anim, parity);
    applyAnimFrame(plaqueBatch.uvAttr, plaqueBatch.anim, parity);
  };

  const dispose = (): void => {
    shadowBatch.mesh.geometry.dispose();
    floraBatch.mesh.geometry.dispose();
    plaqueBatch.mesh.geometry.dispose();
    discGeo.dispose();
    shadowStandardMat.dispose();
    floraStandardMat.dispose();
    plaqueStandardMat.dispose();
    depthMat.dispose();
    discMat.dispose();
    spriteTex.dispose();
    normalTex.dispose();
  };

  return {
    group,
    pointLightPositions,
    setCameraAngles,
    setSneakWorldPos,
    setCelShading,
    setSunDirection,
    update,
    dispose,
  };
}
