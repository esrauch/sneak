import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DayNightSample, RgbVec3 } from './dayNight';

export interface CelUniforms {
  uCelEnabled: { value: number };
  uSunIntensity: { value: number };
  uCelSunTint: { value: THREE.Vector3 };
  uCelShadowTint: { value: THREE.Vector3 };
  uCelRimTint: { value: THREE.Vector3 };
  uPointGlowScale: { value: number };
  uSnowCover: { value: number };
}

export type CelUniformsInput = Pick<CelUniforms, 'uCelEnabled' | 'uSunIntensity'> &
  Partial<Omit<CelUniforms, 'uCelEnabled' | 'uSunIntensity'>>;

export interface CelShaderPatchTarget {
  uniforms: Record<string, THREE.IUniform>;
  vertexShader: string;
  fragmentShader: string;
}

export interface CelStandardMaterialOptions {
  celEnabled?: boolean;
  sunIntensity?: number;
  celSunTint?: RgbVec3;
  celShadowTint?: RgbVec3;
  celRimTint?: RgbVec3;
  pointGlowScale?: number;
  snowCover?: number;
}

export interface CelCreaseOptions {
  color?: number;
  opacity?: number;
  viewDepthBias?: number;
  yOffset?: number;
  includeGroundedWallBases?: boolean;
  material?: THREE.LineBasicMaterial;
}

interface CelMaterialUserData {
  celUniforms?: CelUniforms;
}

const DEFAULT_CEL_SUN_TINT: RgbVec3 = { r: 1.07, g: 1.04, b: 0.96 };
const DEFAULT_CEL_SHADOW_TINT: RgbVec3 = { r: 0.43, g: 0.54, b: 0.72 };
const DEFAULT_CEL_RIM_TINT: RgbVec3 = { r: 0.22, g: 0.28, b: 0.34 };

const CEL_PARS_INJECTION = /* glsl */ `
uniform float uCelEnabled;
uniform float uSunIntensity;
uniform vec3 uCelSunTint;
uniform vec3 uCelShadowTint;
uniform vec3 uCelRimTint;
uniform float uPointGlowScale;
uniform float uSnowCover;
varying vec3 vCelWorldPos;
varying vec3 vCelWorldNormal;
int celLightKind = 0;
vec3 celDirUnshadowedColor = vec3( 1.0 );
float celDirHandled = 0.0;
#include <lights_physical_pars_fragment>

float celSnowGyroid( const in vec2 q ) {
	return ( cos( q.x ) + cos( -0.5 * q.x + 0.8660254 * q.y ) + cos( -0.5 * q.x - 0.8660254 * q.y ) ) * 0.3333333;
}

float celEvaluateGouacheSnowMask( const in vec3 worldPos, const in vec3 worldNormal, const in float snowCover ) {
	float upness = normalize( worldNormal ).y;
	if ( upness <= 0.36 ) {
		return 0.0;
	}
	vec2 sp = worldPos.xz;
	float gMacro = celSnowGyroid( sp * 0.42 + vec2( 1.7, -2.3 ) );
	float gMeso = celSnowGyroid( sp * 1.18 + vec2( -3.1, 0.9 ) );
	float driftNoise = clamp( 0.5 + 0.32 * gMacro + 0.18 * gMeso, 0.0, 1.0 );
	float slopeCatch = smoothstep( 0.36, 0.58, upness ) * mix( 0.76, 1.0, smoothstep( 0.58, 0.88, upness ) );
	float patchField = slopeCatch * ( 0.62 + 0.38 * driftNoise );
	float thresh = mix( 1.02, 0.22, clamp( snowCover, 0.0, 1.0 ) );
	float aa = clamp( fwidth( patchField ), 0.012, 0.055 );
	return smoothstep( thresh - aa, thresh + aa, patchField ) * step( 0.36, upness );
}

float celPeak3( const in vec3 c ) {
	return max( c.r, max( c.g, c.b ) );
}

void RE_Direct_BramblesCel(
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

	float rawNdotL = clamp( dot( geometryNormal, directLight.direction ), 0.0, 1.0 );

	if ( celLightKind == 1 ) {
		// Hard-stepped 2-ring Wind Waker torchlight / lantern pools for PointLights
		float pPeak = celPeak3( directLight.color );
		if ( pPeak <= 0.0001 ) {
			return;
		}
		float pLit = rawNdotL * pPeak;
		float outerRing = smoothstep( 0.065, 0.075, pLit );
		float innerRing = smoothstep( 0.27, 0.29, pLit );
		vec3 lightTint = directLight.color / pPeak;
		vec3 outerGlow = mix( vec3( 1.0, 0.76, 0.38 ), lightTint, 0.50 ) * ( 0.22 * uPointGlowScale );
		vec3 innerGlow = mix( vec3( 1.0, 0.92, 0.62 ), lightTint, 0.40 ) * ( 0.28 * uPointGlowScale );
		reflectedLight.directDiffuse += material.diffuseColor * ( outerGlow * outerRing + innerGlow * innerRing );
		return;
	}

	if ( celLightKind == 0 ) {
		// Pure binary 2-band Wind Waker directional + cutout cast-shadow cel split
		celDirHandled = 1.0;
		float unshadowedPeak = celPeak3( celDirUnshadowedColor );
		float denom = unshadowedPeak > 0.001 ? unshadowedPeak : max( 0.001, uSunIntensity );
		float shadowLevel = clamp( celPeak3( directLight.color ) / denom, 0.0, 1.0 );

		float ndlPass = smoothstep( 0.24, 0.27, rawNdotL );
		float shadowCut = smoothstep( 0.46, 0.54, shadowLevel );
		float sunBand = ndlPass * shadowCut;

		vec3 bandShadow = uCelShadowTint;
		vec3 bandSun = uCelSunTint;
		vec3 celShade = mix( bandShadow, bandSun, sunBand );

		// GameCube TEV shadow-state grazing rim light on non-flat 3D walls, slopes & roofs
		vec3 worldNormal = normalize( inverseTransformDirection( geometryNormal, viewMatrix ) );
		float ndv = clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 );
		float rimBand = smoothstep( 0.72, 0.76, 1.0 - ndv ) * ( 1.0 - sunBand ) * ( 1.0 - smoothstep( 0.88, 0.95, abs( worldNormal.y ) ) );
		celShade += uCelRimTint * rimBand;

		reflectedLight.directDiffuse += material.diffuseColor * celShade;

		// Crisp stepped toon glint on glossy surfaces (iron hardware roughness=0.48)
		if ( material.roughness < 0.55 ) {
			vec3 halfDir = normalize( directLight.direction + geometryViewDir );
			float dotNH = saturate( dot( geometryNormal, halfDir ) );
			float glossMask = 1.0 - smoothstep( 0.30, 0.54, material.roughness );
			float specBand = smoothstep( 0.905, 0.925, dotNH ) * sunBand * glossMask;
			reflectedLight.directSpecular += vec3( 0.22, 0.24, 0.22 ) * specBand;
		}
		return;
	}

	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}

void RE_IndirectDiffuse_BramblesCel(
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

void RE_IndirectSpecular_BramblesCel(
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
#define RE_Direct RE_Direct_BramblesCel
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_BramblesCel
#undef RE_IndirectSpecular
#define RE_IndirectSpecular RE_IndirectSpecular_BramblesCel
`;

/**
 * Creates a fresh set of Wind Waker cel-shading uniforms initialized to crisp midday defaults
 * (or custom initial overrides).
 */
export function createDefaultCelUniforms(options: CelStandardMaterialOptions = {}): CelUniforms {
  const sunTint = options.celSunTint ?? DEFAULT_CEL_SUN_TINT;
  const shadowTint = options.celShadowTint ?? DEFAULT_CEL_SHADOW_TINT;
  const rimTint = options.celRimTint ?? DEFAULT_CEL_RIM_TINT;
  return {
    uCelEnabled: { value: options.celEnabled === false ? 0.0 : 1.0 },
    uSunIntensity: { value: options.sunIntensity ?? 1.62 },
    uCelSunTint: { value: new THREE.Vector3(sunTint.r, sunTint.g, sunTint.b) },
    uCelShadowTint: { value: new THREE.Vector3(shadowTint.r, shadowTint.g, shadowTint.b) },
    uCelRimTint: { value: new THREE.Vector3(rimTint.r, rimTint.g, rimTint.b) },
    uPointGlowScale: { value: options.pointGlowScale ?? 1.0 },
    uSnowCover: { value: options.snowCover ?? 0.0 },
  };
}

export function buildPatchedLightsFragmentBegin(): string {
  const baseChunk = THREE.ShaderChunk.lights_fragment_begin;
  const pointAnchor = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
  const spotAnchor = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
  const dirAnchor = 'getDirectionalLightInfo( directionalLight, directLight );';

  if (
    !baseChunk.includes(pointAnchor) ||
    !baseChunk.includes(spotAnchor) ||
    !baseChunk.includes(dirAnchor)
  ) {
    throw new Error('Three.js lights_fragment_begin chunk missing expected light info anchors');
  }

  return baseChunk
    .replace(pointAnchor, `celLightKind = 1;\n\t\t${pointAnchor}`)
    .replace(spotAnchor, `celLightKind = 2;\n\t\t${spotAnchor}`)
    .replace(
      dirAnchor,
      `celLightKind = 0;\n\t\tcelDirUnshadowedColor = directionalLight.color;\n\t\t${dirAnchor}`,
    );
}

/**
 * Patches a Three.js r174 MeshStandardMaterial shader program with live-toggleable
 * binary 2-band Wind Waker directional + cutout cast-shadow cel shading, GameCube TEV rim light,
 * 2-ring hard-stepped point-light pools, and dynamic Day/Sunset/Night cel tint uniforms.
 */
export function applyCelShaderPatch(
  shader: CelShaderPatchTarget,
  celUniforms: CelUniformsInput,
): void {
  shader.uniforms.uCelEnabled = celUniforms.uCelEnabled;
  shader.uniforms.uSunIntensity = celUniforms.uSunIntensity;
  if (
    celUniforms.uCelSunTint &&
    celUniforms.uCelShadowTint &&
    celUniforms.uCelRimTint &&
    celUniforms.uPointGlowScale
  ) {
    shader.uniforms.uCelSunTint = celUniforms.uCelSunTint;
    shader.uniforms.uCelShadowTint = celUniforms.uCelShadowTint;
    shader.uniforms.uCelRimTint = celUniforms.uCelRimTint;
    shader.uniforms.uPointGlowScale = celUniforms.uPointGlowScale;
    shader.uniforms.uSnowCover = celUniforms.uSnowCover ?? { value: 0.0 };
  } else {
    const fallback = createDefaultCelUniforms({
      celEnabled: celUniforms.uCelEnabled.value > 0.5,
      sunIntensity: celUniforms.uSunIntensity.value,
    });
    shader.uniforms.uCelSunTint = celUniforms.uCelSunTint ?? fallback.uCelSunTint;
    shader.uniforms.uCelShadowTint = celUniforms.uCelShadowTint ?? fallback.uCelShadowTint;
    shader.uniforms.uCelRimTint = celUniforms.uCelRimTint ?? fallback.uCelRimTint;
    shader.uniforms.uPointGlowScale = celUniforms.uPointGlowScale ?? fallback.uPointGlowScale;
    shader.uniforms.uSnowCover = celUniforms.uSnowCover ?? fallback.uSnowCover;
  }

  const vertCommonAnchor = '#include <common>';
  const vertBeginAnchor = '#include <begin_vertex>';
  const parsAnchor = '#include <lights_physical_pars_fragment>';
  const beginAnchor = '#include <lights_fragment_begin>';
  const colorFragAnchor = '#include <color_fragment>';

  if (
    !shader.vertexShader.includes(vertCommonAnchor) ||
    !shader.vertexShader.includes(vertBeginAnchor)
  ) {
    throw new Error(
      'MeshStandardMaterial vertexShader missing expected Three.js r174 common/begin #include anchors',
    );
  }

  if (
    !shader.fragmentShader.includes(parsAnchor) ||
    !shader.fragmentShader.includes(beginAnchor) ||
    !shader.fragmentShader.includes(colorFragAnchor)
  ) {
    throw new Error(
      'MeshStandardMaterial fragmentShader missing expected Three.js r174 light/color #include anchors',
    );
  }

  shader.vertexShader = shader.vertexShader
    .replace(
      vertCommonAnchor,
      `${vertCommonAnchor}\nvarying vec3 vCelWorldPos;\nvarying vec3 vCelWorldNormal;`,
    )
    .replace(
      vertBeginAnchor,
      `${vertBeginAnchor}\n\tvCelWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n\tvCelWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`,
    );

  const patchedBegin = buildPatchedLightsFragmentBegin();
  shader.fragmentShader = shader.fragmentShader
    .replace(
      colorFragAnchor,
      `${colorFragAnchor}
	if ( uCelEnabled > 0.5 && uSnowCover > 0.005 ) {
		float snowMask = celEvaluateGouacheSnowMask( vCelWorldPos, vCelWorldNormal, uSnowCover );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.76, 0.83, 0.92 ), snowMask * 0.84 );
	}`,
    )
    .replace(parsAnchor, CEL_PARS_INJECTION)
    .replace(beginAnchor, patchedBegin);
}

/**
 * Creates a MeshStandardMaterial wired with Wind Waker binary 2-tone cel shading + live Day/Night uniforms.
 */
export function createCelStandardMaterial(
  params: THREE.MeshStandardMaterialParameters,
  options: CelStandardMaterialOptions = {},
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(params);
  const celUniforms = createDefaultCelUniforms(options);
  (mat.userData as CelMaterialUserData).celUniforms = celUniforms;
  mat.customProgramCacheKey = () => 'brambles-cel-standard-v4';
  mat.onBeforeCompile = (shader) => {
    applyCelShaderPatch(shader, celUniforms);
  };
  return mat;
}

/**
 * Updates `uCelEnabled` live on a cel-patched material without recompiling WebGL shaders.
 */
export function setMaterialCelEnabled(mat: THREE.Material, enabled: boolean): void {
  const celUniforms = (mat.userData as CelMaterialUserData).celUniforms;
  if (celUniforms) {
    celUniforms.uCelEnabled.value = enabled ? 1.0 : 0.0;
  }
}

export function isMaterialCelEnabled(mat: THREE.Material): boolean {
  const celUniforms = (mat.userData as CelMaterialUserData).celUniforms;
  return celUniforms ? celUniforms.uCelEnabled.value > 0.5 : false;
}

/**
 * Updates Day / Sunset / Moonlit Night cel-shading tint uniforms live on a `CelUniforms` bundle.
 */
export function updateCelUniformsDayNight(celUniforms: CelUniforms, sample: DayNightSample): void {
  celUniforms.uSunIntensity.value = sample.pbrSunIntensity;
  celUniforms.uCelSunTint.value.set(sample.celSunTint.r, sample.celSunTint.g, sample.celSunTint.b);
  celUniforms.uCelShadowTint.value.set(
    sample.celShadowTint.r,
    sample.celShadowTint.g,
    sample.celShadowTint.b,
  );
  celUniforms.uCelRimTint.value.set(sample.celRimTint.r, sample.celRimTint.g, sample.celRimTint.b);
  celUniforms.uPointGlowScale.value = sample.pointGlowScale;
}

/**
 * Updates Day / Sunset / Moonlit Night cel-shading tint uniforms live on a cel-patched material
 * without recompiling WebGL shaders.
 */
export function updateMaterialCelDayNight(mat: THREE.Material, sample: DayNightSample): void {
  const celUniforms = (mat.userData as CelMaterialUserData).celUniforms;
  if (celUniforms) {
    updateCelUniformsDayNight(celUniforms, sample);
  }
}

/**
 * Updates 0..1 Wind Waker gouache snow accumulation (`uSnowCover`) live on a `CelUniforms` bundle.
 */
export function updateCelUniformsSnowCover(celUniforms: CelUniforms, snowCover: number): void {
  celUniforms.uSnowCover.value = Number.isFinite(snowCover)
    ? THREE.MathUtils.clamp(snowCover, 0, 1)
    : 0.0;
}

/**
 * Updates 0..1 Wind Waker gouache snow accumulation (`uSnowCover`) live on a cel-patched material
 * without recompiling WebGL shaders.
 */
export function updateMaterialCelSnowCover(mat: THREE.Material, snowCover: number): void {
  const celUniforms = (mat.userData as CelMaterialUserData).celUniforms;
  if (celUniforms) {
    updateCelUniformsSnowCover(celUniforms, snowCover);
  }
}

/**
 * Creates a bold warm espresso `LineBasicMaterial` nudged slightly toward the camera in view space
 * so 1px 3D cel ink creases never Z-fight against coplanar faces in Persp or Ortho projection.
 */
export function createCelCreaseMaterial(
  options: { color?: number; opacity?: number; viewDepthBias?: number } = {},
): THREE.LineBasicMaterial {
  const color = options.color ?? 0x2d2019;
  const opacity = options.opacity ?? 0.78;
  const viewDepthBias = options.viewDepthBias ?? 0.008;

  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest: true,
  });

  const biasUniform = { value: viewDepthBias };
  mat.customProgramCacheKey = () => 'brambles-cel-crease-line-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uViewDepthBias = biasUniform;
    const commonAnchor = '#include <common>';
    const projectAnchor = '#include <project_vertex>';
    if (
      !shader.vertexShader.includes(commonAnchor) ||
      !shader.vertexShader.includes(projectAnchor)
    ) {
      return;
    }
    const biasedProject = THREE.ShaderChunk.project_vertex.replace(
      'gl_Position = projectionMatrix * mvPosition;',
      'mvPosition.z += uViewDepthBias;\n\tgl_Position = projectionMatrix * mvPosition;',
    );
    shader.vertexShader = shader.vertexShader
      .replace(commonAnchor, `${commonAnchor}\nuniform float uViewDepthBias;`)
      .replace(projectAnchor, biasedProject);
  };

  return mat;
}

/**
 * Builds true 3D geometric cel ink crease segments from an unmerged flat-shaded BufferGeometry:
 * 1. Clones ONLY `position` (and `index` if present) into a temporary geometry without `normal` or `uv`.
 * 2. Welds shared 3D corner vertices with `mergeVertices(posGeo, 1e-3)`.
 * 3. Emits edges where adjoining face normals form a dihedral crease >= `thresholdDeg`
 *    (skipping coplanar 0-deg tile seams and open flat chunk-boundary edges so meadows, cobble roads,
 *    and plazas never get grid lines!).
 */
export function buildCelCreaseGeometry(
  sourceGeo: THREE.BufferGeometry,
  thresholdDeg = 32,
  options: { yOffset?: number; includeGroundedWallBases?: boolean } = {},
): THREE.BufferGeometry {
  const outGeo = new THREE.BufferGeometry();
  const srcPos = sourceGeo.getAttribute('position');
  if (!srcPos || srcPos.count < 3) {
    outGeo.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return outGeo;
  }

  const posGeo = new THREE.BufferGeometry();
  posGeo.setAttribute('position', srcPos.clone());
  const srcIdx = sourceGeo.getIndex();
  if (srcIdx) {
    posGeo.setIndex(srcIdx.clone());
  }

  const weldedGeo = mergeVertices(posGeo, 1e-3);
  posGeo.dispose();

  const wPos = weldedGeo.getAttribute('position');
  const wIdx = weldedGeo.getIndex();
  const vertCount = wPos.count;
  const indexCount = wIdx ? wIdx.count : vertCount;
  const triCount = Math.floor(indexCount / 3);

  const triNormals = new Float32Array(triCount * 3);
  const triValid = new Uint8Array(triCount);

  for (let t = 0; t < triCount; t++) {
    const base = t * 3;
    const i0 = wIdx ? wIdx.getX(base) : base;
    const i1 = wIdx ? wIdx.getX(base + 1) : base + 1;
    const i2 = wIdx ? wIdx.getX(base + 2) : base + 2;
    if (i0 === i1 || i1 === i2 || i2 === i0) {
      continue;
    }

    const ax = wPos.getX(i0);
    const ay = wPos.getY(i0);
    const az = wPos.getZ(i0);
    const e1x = wPos.getX(i1) - ax;
    const e1y = wPos.getY(i1) - ay;
    const e1z = wPos.getZ(i1) - az;
    const e2x = wPos.getX(i2) - ax;
    const e2y = wPos.getY(i2) - ay;
    const e2z = wPos.getZ(i2) - az;

    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (len <= 1e-8) {
      continue;
    }

    triValid[t] = 1;
    triNormals[base] = nx / len;
    triNormals[base + 1] = ny / len;
    triNormals[base + 2] = nz / len;
  }

  const thresholdCos = Math.cos(THREE.MathUtils.degToRad(thresholdDeg));
  const yOffset = options.yOffset ?? 0.0015;
  const includeGroundedWallBases = options.includeGroundedWallBases ?? false;

  // Map undirected welded edge key (lo * vertCount + hi) -> first triangle index (or -1 once matched)
  const edgeFirstTri = new Map<number, number>();
  const linePositions: number[] = [];

  const pushSegment = (u: number, v: number): void => {
    linePositions.push(
      wPos.getX(u),
      wPos.getY(u) + yOffset,
      wPos.getZ(u),
      wPos.getX(v),
      wPos.getY(v) + yOffset,
      wPos.getZ(v),
    );
  };

  const triVerts = [0, 0, 0];
  for (let t = 0; t < triCount; t++) {
    if (triValid[t] === 0) {
      continue;
    }
    const base = t * 3;
    triVerts[0] = wIdx ? wIdx.getX(base) : base;
    triVerts[1] = wIdx ? wIdx.getX(base + 1) : base + 1;
    triVerts[2] = wIdx ? wIdx.getX(base + 2) : base + 2;

    const n1x = triNormals[base] ?? 0;
    const n1y = triNormals[base + 1] ?? 0;
    const n1z = triNormals[base + 2] ?? 0;

    for (let e = 0; e < 3; e++) {
      const u = triVerts[e] ?? 0;
      const v = triVerts[(e + 1) % 3] ?? 0;
      const lo = u < v ? u : v;
      const hi = u < v ? v : u;
      const key = lo * vertCount + hi;

      const prevTri = edgeFirstTri.get(key);
      if (prevTri === undefined) {
        edgeFirstTri.set(key, t);
      } else if (prevTri >= 0) {
        const pBase = prevTri * 3;
        const n0x = triNormals[pBase] ?? 0;
        const n0y = triNormals[pBase + 1] ?? 0;
        const n0z = triNormals[pBase + 2] ?? 0;
        const dot = n0x * n1x + n0y * n1y + n0z * n1z;
        if (dot <= thresholdCos) {
          pushSegment(lo, hi);
        }
        edgeFirstTri.set(key, -1);
      }
    }
  }

  // Optionally ink horizontal grounded bottom edges of open-bottom vertical walls/crates
  // (never touches horizontal ground quads or vertical chunk-boundary seams)
  if (includeGroundedWallBases) {
    for (const [key, t] of edgeFirstTri.entries()) {
      if (t < 0) {
        continue;
      }
      const ny = triNormals[t * 3 + 1] ?? 1;
      if (Math.abs(ny) >= 0.15) {
        continue;
      }
      const lo = Math.floor(key / vertCount);
      const hi = key - lo * vertCount;
      if (Math.abs(wPos.getY(lo) - wPos.getY(hi)) < 1e-3) {
        pushSegment(lo, hi);
      }
    }
  }

  weldedGeo.dispose();

  outGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  if (linePositions.length > 0) {
    outGeo.computeBoundingBox();
    outGeo.computeBoundingSphere();
  }
  return outGeo;
}

/**
 * Builds a `THREE.LineSegments` object of 3D cel ink creases from `sourceGeo`.
 */
export function buildCelCreaseLines(
  sourceGeo: THREE.BufferGeometry,
  thresholdDeg = 32,
  options: CelCreaseOptions = {},
): THREE.LineSegments {
  const creaseGeo = buildCelCreaseGeometry(sourceGeo, thresholdDeg, {
    yOffset: options.yOffset,
    includeGroundedWallBases: options.includeGroundedWallBases,
  });
  const creaseMat =
    options.material ??
    createCelCreaseMaterial({
      color: options.color,
      opacity: options.opacity,
      viewDepthBias: options.viewDepthBias,
    });
  const lines = new THREE.LineSegments(creaseGeo, creaseMat);
  lines.castShadow = false;
  lines.receiveShadow = false;
  lines.renderOrder = 1;
  return lines;
}
