import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildSpriteAtlas } from '../src/render3d/art/sprites60';
import { buildTerrainAtlas } from '../src/render3d/art/terrainTiles';
import { applyBillboardCelShaderPatch, buildBramblesBillboards } from '../src/render3d/billboards';
import { buildBramblesBuildings } from '../src/render3d/buildings3d';
import {
  buildCelCreaseLines,
  type CelUniforms,
  createCelCreaseMaterial,
  createCelStandardMaterial,
  createDefaultCelUniforms,
  isMaterialCelEnabled,
  setMaterialCelEnabled,
  updateCelUniformsSnowCover,
  updateMaterialCelDayNight,
  updateMaterialCelSnowCover,
} from '../src/render3d/celMaterial';
import { evaluateDayNightCycle } from '../src/render3d/dayNight';
import { buildBramblesOverlays } from '../src/render3d/overlays';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import { applyWaterCelShaderPatch, buildBramblesTerrainGroup } from '../src/render3d/terrainMesh';
import type { BramblesMapData, TileSchema } from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

function loadRealFiles(): { schema: TileSchema; map: BramblesMapData } {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;
  return { schema, map };
}

function buildUnmergedCoplanarGrid(cols: number, rows: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (let z = 0; z < rows; z++) {
    for (let x = 0; x < cols; x++) {
      const x0 = x;
      const x1 = x + 1;
      const z0 = z;
      const z1 = z + 1;
      // Two CCW triangles per flat tile with independent per-tile UVs
      positions.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
      for (let k = 0; k < 6; k++) {
        normals.push(0, 1, 0);
      }
      uvs.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function buildUnmergedUnitBox(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
    nx: number,
    ny: number,
    nz: number,
  ): void => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
    for (let k = 0; k < 6; k++) {
      normals.push(nx, ny, nz);
    }
    uvs.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
  };

  // +Y top, -Y bottom, +Z south, -Z north, +X east, -X west
  pushQuad(0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0);
  pushQuad(0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, -1, 0);
  pushQuad(0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1);
  pushQuad(1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, -1);
  pushQuad(1, 1, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0);
  pushQuad(0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, -1, 0, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function resolveAllShaderChunks(glsl: string): string {
  const step = (src: string): string =>
    src.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_m, name: string) => {
      const chunk = (THREE.ShaderChunk as Record<string, string | undefined>)[name];
      expect(chunk).toBeDefined();
      return chunk ?? '';
    });
  return step(step(step(glsl)));
}

function countDeclarations(glsl: string): Map<string, number> {
  const counts = new Map<string, number>();
  const re = /^\s*(uniform|varying|attribute)\s+(?:highp\s+|mediump\s+|lowp\s+)?\w+\s+(\w+)/gm;
  for (const m of glsl.matchAll(re)) {
    const key = `${m[1]}:${m[2]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function expectNoDuplicateDeclarations(glsl: string, baseGlsl: string): void {
  const baseCounts = countDeclarations(resolveAllShaderChunks(baseGlsl));
  const counts = countDeclarations(glsl);
  for (const [key, count] of counts.entries()) {
    const maxAllowed = Math.max(1, baseCounts.get(key) ?? 0);
    expect(count, `Duplicate GLSL declaration: ${key}`).toBeLessThanOrEqual(maxAllowed);
  }
}

describe('celMaterial (Binary 2-Tone Wind Waker cel shader, billboard normals, water & ink)', () => {
  it('produces 0 crease segments on a flat 4x4 coplanar grid of unmerged quads', () => {
    const flatGrid = buildUnmergedCoplanarGrid(4, 4);
    const lines = buildCelCreaseLines(flatGrid, 32, { includeGroundedWallBases: true });
    const pos = lines.geometry.getAttribute('position');

    expect(pos.count).toBe(0);

    flatGrid.dispose();
    lines.geometry.dispose();
    (lines.material as THREE.Material).dispose();
  });

  it('produces exact 12 cube edge segments (24 vertices) on a unit 3D box of 6 unmerged faces', () => {
    const boxGeo = buildUnmergedUnitBox();
    const lines = buildCelCreaseLines(boxGeo, 32);
    const pos = lines.geometry.getAttribute('position');

    expect(pos.count).toBe(24);
    expect(pos.count / 2).toBe(12);

    boxGeo.dispose();
    lines.geometry.dispose();
    (lines.material as THREE.Material).dispose();
  });

  it('patches Three.js r174 ShaderLib.standard with binary 2-band cel + TEV rim (no bandMid)', () => {
    const mat = createCelStandardMaterial({ roughness: 0.9, metalness: 0.02 });
    expect(isMaterialCelEnabled(mat)).toBe(true);

    const mockShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;

    mat.onBeforeCompile(mockShader, {} as THREE.WebGLRenderer);

    expect(mockShader.uniforms.uCelEnabled?.value).toBe(1.0);
    expect(mockShader.uniforms.uPointGlowScale?.value).toBe(1.0);
    expect(mockShader.uniforms.uSnowCover?.value).toBe(0.0);
    expect((mockShader.uniforms.uCelSunTint?.value as THREE.Vector3).x).toBeCloseTo(1.07, 2);
    expect((mockShader.uniforms.uCelShadowTint?.value as THREE.Vector3).z).toBeCloseTo(0.72, 2);
    expect((mockShader.uniforms.uCelRimTint?.value as THREE.Vector3).z).toBeCloseTo(0.34, 2);
    expect(mockShader.vertexShader).toContain('varying vec3 vCelWorldPos;');
    expect(mockShader.vertexShader).toContain('varying vec3 vCelWorldNormal;');
    expect(mockShader.fragmentShader).toContain('uniform float uCelEnabled;');
    expect(mockShader.fragmentShader).toContain('uniform vec3 uCelSunTint;');
    expect(mockShader.fragmentShader).toContain('uniform vec3 uCelShadowTint;');
    expect(mockShader.fragmentShader).toContain('uniform vec3 uCelRimTint;');
    expect(mockShader.fragmentShader).toContain('uniform float uPointGlowScale;');
    expect(mockShader.fragmentShader).toContain('uniform float uSnowCover;');
    expect(mockShader.fragmentShader).toContain('celEvaluateGouacheSnowMask');
    expect(mockShader.fragmentShader).toContain('vec3( 0.76, 0.83, 0.92 )');
    expect(mockShader.fragmentShader).toContain('RE_Direct_BramblesCel');
    expect(mockShader.fragmentShader).toContain('celDirUnshadowedColor = directionalLight.color;');
    expect(mockShader.fragmentShader).not.toContain('bandMid');
    expect(mockShader.fragmentShader).not.toContain('const vec3 bandShadow');
    expect(mockShader.fragmentShader).not.toContain('const vec3 bandSun');
    expect(mockShader.fragmentShader).toContain('vec3 bandShadow = uCelShadowTint;');
    expect(mockShader.fragmentShader).toContain('vec3 bandSun = uCelSunTint;');
    expect(mockShader.fragmentShader).toContain(
      'vec3 celShade = mix( bandShadow, bandSun, sunBand );',
    );
    expect(mockShader.fragmentShader).toContain(
      'reflectedLight.indirectDiffuse += material.diffuseColor * uCelShadowTint;',
    );
    expect(mockShader.fragmentShader).toContain('rimBand');
    expect(mockShader.fragmentShader).toContain('smoothstep( 0.46, 0.54, shadowLevel )');
    expect(mockShader.fragmentShader).not.toContain('#include <lights_fragment_begin>');

    // Live gouache snow accumulation updates without shader recompilation
    updateMaterialCelSnowCover(mat, 0.72);
    expect(mockShader.uniforms.uSnowCover?.value).toBeCloseTo(0.72, 4);
    updateMaterialCelSnowCover(mat, 1.5);
    expect(mockShader.uniforms.uSnowCover?.value).toBe(1.0);
    updateMaterialCelSnowCover(mat, -0.2);
    expect(mockShader.uniforms.uSnowCover?.value).toBe(0.0);

    // Live Day -> Sunset -> Night uniform updates without shader recompilation
    const sunsetSample = evaluateDayNightCycle(17.2);
    updateMaterialCelDayNight(mat, sunsetSample);
    expect((mockShader.uniforms.uCelSunTint?.value as THREE.Vector3).x).toBeGreaterThan(1.1);
    expect(mockShader.uniforms.uPointGlowScale?.value).toBeCloseTo(sunsetSample.pointGlowScale, 4);

    const nightSample = evaluateDayNightCycle(0.0);
    updateMaterialCelDayNight(mat, nightSample);
    expect((mockShader.uniforms.uCelShadowTint?.value as THREE.Vector3).x).toBeCloseTo(0.13, 2);
    expect((mockShader.uniforms.uCelShadowTint?.value as THREE.Vector3).y).toBeCloseTo(0.21, 2);
    expect((mockShader.uniforms.uCelShadowTint?.value as THREE.Vector3).z).toBeCloseTo(0.43, 2);
    expect((mockShader.uniforms.uCelSunTint?.value as THREE.Vector3).x).toBeCloseTo(0.27, 2);
    expect((mockShader.uniforms.uCelSunTint?.value as THREE.Vector3).y).toBeCloseTo(0.39, 2);
    expect((mockShader.uniforms.uCelSunTint?.value as THREE.Vector3).z).toBeCloseTo(0.66, 2);
    expect(mockShader.uniforms.uPointGlowScale?.value).toBeCloseTo(2.25, 3);

    const defaultUniforms = createDefaultCelUniforms({
      celEnabled: false,
      pointGlowScale: 1.5,
      snowCover: 0.35,
    });
    expect(defaultUniforms.uCelEnabled.value).toBe(0.0);
    expect(defaultUniforms.uPointGlowScale.value).toBe(1.5);
    expect(defaultUniforms.uSnowCover.value).toBeCloseTo(0.35, 4);
    updateCelUniformsSnowCover(defaultUniforms, 0.9);
    expect(defaultUniforms.uSnowCover.value).toBeCloseTo(0.9, 4);

    const resolvedVert = resolveAllShaderChunks(mockShader.vertexShader);
    expect(resolvedVert).not.toContain('#include');
    expectNoDuplicateDeclarations(resolvedVert, THREE.ShaderLib.standard.vertexShader);
    const resolvedFrag = resolveAllShaderChunks(mockShader.fragmentShader);
    expect(resolvedFrag).not.toContain('#include');
    expectNoDuplicateDeclarations(resolvedFrag, THREE.ShaderLib.standard.fragmentShader);

    const lineMat = createCelCreaseMaterial();
    expect(lineMat.color.getHex()).toBe(0x2d2019);
    expect(lineMat.opacity).toBeCloseTo(0.78, 2);

    const mockLineShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms),
      vertexShader: THREE.ShaderLib.basic.vertexShader,
      fragmentShader: THREE.ShaderLib.basic.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    lineMat.onBeforeCompile(mockLineShader, {} as THREE.WebGLRenderer);
    const resolvedLineVert = resolveAllShaderChunks(mockLineShader.vertexShader);
    expect(resolvedLineVert).not.toContain('#include');
    expect(resolvedLineVert).toContain('mvPosition.z += uViewDepthBias;');
    lineMat.dispose();

    setMaterialCelEnabled(mat, false);
    expect(isMaterialCelEnabled(mat)).toBe(false);
    expect(mockShader.uniforms.uCelEnabled?.value).toBe(0.0);

    setMaterialCelEnabled(mat, true);
    expect(isMaterialCelEnabled(mat)).toBe(true);
    expect(mockShader.uniforms.uCelEnabled?.value).toBe(1.0);

    mat.dispose();
  });

  it('patches billboard normal-cel shader and procedural Wind Waker water shader cleanly on Three.js r174', () => {
    const dummyNormalTex = new THREE.DataTexture(new Uint8Array([128, 255, 128, 255]), 1, 1);
    dummyNormalTex.colorSpace = THREE.NoColorSpace;

    const bbShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    applyBillboardCelShaderPatch(
      bbShader,
      {
        uNormalMap: { value: dummyNormalTex },
        uCelEnabled: { value: 1.0 },
        uSunDirWorld: { value: new THREE.Vector3(-0.68, 0.59, 0.43).normalize() },
        uCameraYaw: { value: 0.0 },
        uSunIntensity: { value: 1.62 },
      },
      { isFlora: false, yawFollow: true },
    );

    expect(bbShader.fragmentShader).toContain('RE_Direct_BramblesBillboardCel');
    expect(bbShader.fragmentShader).toContain('uNormalMap');
    expect(bbShader.fragmentShader).toContain('uSunDirWorld');
    expect(bbShader.fragmentShader).toContain('applyBillboardSnowAlbedo');
    expect(bbShader.uniforms.uSnowCover?.value).toBe(0.0);
    const resolvedBbVert = resolveAllShaderChunks(bbShader.vertexShader);
    const resolvedBbFrag = resolveAllShaderChunks(bbShader.fragmentShader);
    expect(resolvedBbVert).not.toContain('#include');
    expect(resolvedBbFrag).not.toContain('#include');
    expectNoDuplicateDeclarations(resolvedBbVert, THREE.ShaderLib.standard.vertexShader);
    expectNoDuplicateDeclarations(resolvedBbFrag, THREE.ShaderLib.standard.fragmentShader);

    const waterShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    applyWaterCelShaderPatch(waterShader, {
      uCelEnabled: { value: 1.0 },
      uSunIntensity: { value: 1.62 },
      uWaterTime: { value: 2.5 },
    });

    expect(waterShader.vertexShader).toContain('attribute float aIsShallow;');
    expect(waterShader.fragmentShader).toContain('evaluateWindWakerWaterLinear');
    expect(waterShader.fragmentShader).toContain('uniform float uWaterSnowCover;');
    expect(waterShader.uniforms.uWaterSnowCover?.value).toBe(0.0);
    const resolvedWaterVert = resolveAllShaderChunks(waterShader.vertexShader);
    const resolvedWaterFrag = resolveAllShaderChunks(waterShader.fragmentShader);
    expect(resolvedWaterVert).not.toContain('#include');
    expect(resolvedWaterFrag).not.toContain('#include');
    expectNoDuplicateDeclarations(resolvedWaterVert, THREE.ShaderLib.standard.vertexShader);
    expectNoDuplicateDeclarations(resolvedWaterFrag, THREE.ShaderLib.standard.fragmentShader);

    dummyNormalTex.dispose();
  });

  it('toggles unified cel shading cleanly across terrainMesh, buildings3d, billboards, and overlays', () => {
    const { schema, map } = loadRealFiles();
    const heightfield = solveBramblesHeightfield(map, schema);
    const terrainAtlas = buildTerrainAtlas();
    const spriteAtlas = buildSpriteAtlas();

    const terrain = buildBramblesTerrainGroup(map, heightfield, terrainAtlas);
    const buildings = buildBramblesBuildings(map, heightfield, terrainAtlas);
    const billboards = buildBramblesBillboards(
      map,
      heightfield,
      spriteAtlas,
      buildings.nookLintels,
    );
    const overlays = buildBramblesOverlays(map, heightfield);

    const buildingCreases = buildings.group.getObjectByName('BramblesBuildingsCreaseLines') as
      THREE.LineSegments | undefined;
    expect(buildingCreases).toBeDefined();
    expect(buildingCreases!.visible).toBe(true);
    expect(buildingCreases!.geometry.getAttribute('position').count).toBeGreaterThan(400);

    const buildingStaticMesh = buildings.group.getObjectByName('BramblesBuildingsStaticMesh') as
      THREE.Mesh | undefined;
    expect(buildingStaticMesh).toBeDefined();
    expect(isMaterialCelEnabled(buildingStaticMesh!.material as THREE.Material)).toBe(true);

    const waterMesh = terrain.group.getObjectByName('BramblesWaterMesh') as THREE.Mesh | undefined;
    expect(waterMesh).toBeDefined();
    expect(waterMesh!.geometry.getAttribute('aIsShallow')).toBeDefined();
    expect(isMaterialCelEnabled(waterMesh!.material as THREE.Material)).toBe(true);

    const shadowBillboards = billboards.group.getObjectByName('shadowCastingBillboards') as
      THREE.InstancedMesh | undefined;
    const floraBillboards = billboards.group.getObjectByName('floraBillboards') as
      THREE.InstancedMesh | undefined;
    const lintelPlaques = billboards.group.getObjectByName('nookLintelPlaques') as
      THREE.InstancedMesh | undefined;
    expect(shadowBillboards).toBeDefined();
    expect(floraBillboards).toBeDefined();
    expect(lintelPlaques).toBeDefined();
    expect(isMaterialCelEnabled(shadowBillboards!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(floraBillboards!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(lintelPlaques!.material as THREE.Material)).toBe(true);

    // Sweep sun direction & advance water time
    billboards.setSunDirection(new THREE.Vector3(0.6, 0.58, 0.55));
    terrain.update(1.75);

    // Toggle Cel OFF
    terrain.setCelShading(false);
    buildings.setCelShading(false);
    billboards.setCelShading(false);
    overlays.setCelShading(false);

    expect(buildingCreases!.visible).toBe(false);
    expect(isMaterialCelEnabled(buildingStaticMesh!.material as THREE.Material)).toBe(false);
    expect(isMaterialCelEnabled(waterMesh!.material as THREE.Material)).toBe(false);
    expect(isMaterialCelEnabled(shadowBillboards!.material as THREE.Material)).toBe(false);
    expect(isMaterialCelEnabled(floraBillboards!.material as THREE.Material)).toBe(false);
    expect(isMaterialCelEnabled(lintelPlaques!.material as THREE.Material)).toBe(false);

    const firstChunk = terrain.group.getObjectByName('TerrainChunk_0_0') as THREE.Mesh | undefined;
    expect(firstChunk).toBeDefined();
    expect(isMaterialCelEnabled(firstChunk!.material as THREE.Material)).toBe(false);

    // Toggle Cel back ON
    terrain.setCelShading(true);
    buildings.setCelShading(true);
    billboards.setCelShading(true);
    overlays.setCelShading(true);

    expect(buildingCreases!.visible).toBe(true);
    expect(isMaterialCelEnabled(buildingStaticMesh!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(firstChunk!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(waterMesh!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(shadowBillboards!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(floraBillboards!.material as THREE.Material)).toBe(true);
    expect(isMaterialCelEnabled(lintelPlaques!.material as THREE.Material)).toBe(true);

    // Live snow cover propagation across terrain, static buildings (glow mesh stays snow-free), water & billboards
    terrain.setWeatherState(0.55, 0, 0.85);
    buildings.setSnowCover(0.85);
    billboards.setSnowCover(0.85);

    const terrainStdMat = firstChunk!.material as THREE.MeshStandardMaterial;
    expect(terrainStdMat.roughness).toBeCloseTo(THREE.MathUtils.lerp(0.92, 0.86, 0.85), 4);
    expect((terrainStdMat.userData.celUniforms as CelUniforms).uSnowCover.value).toBeCloseTo(
      0.85,
      4,
    );

    const waterUniforms = (waterMesh!.material as THREE.Material).userData.celUniforms as
      (CelUniforms & { uWaterSnowCover: { value: number } }) | undefined;
    expect(waterUniforms?.uSnowCover.value).toBe(0.0);
    expect(waterUniforms?.uWaterSnowCover.value).toBeCloseTo(0.85, 4);

    const staticBldgUniforms = (buildingStaticMesh!.material as THREE.Material).userData
      .celUniforms as CelUniforms;
    expect(staticBldgUniforms.uSnowCover.value).toBeCloseTo(0.85, 4);

    const glowMesh = buildings.group.getObjectByName('BramblesBuildingsGlowMesh') as
      THREE.Mesh | undefined;
    expect(glowMesh).toBeDefined();
    expect(
      ((glowMesh!.material as THREE.Material).userData.celUniforms as CelUniforms).uSnowCover.value,
    ).toBe(0.0);

    expect(
      ((shadowBillboards!.material as THREE.Material).userData.celUniforms as CelUniforms)
        .uSnowCover.value,
    ).toBeCloseTo(0.85, 4);

    terrain.dispose();
    buildings.dispose();
    billboards.dispose();
    overlays.dispose();
  });
});
