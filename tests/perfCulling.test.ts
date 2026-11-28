import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildSpriteAtlas } from '../src/render3d/art/sprites60';
import { buildTerrainAtlas } from '../src/render3d/art/terrainTiles';
import { type BillboardsHandle, buildBramblesBillboards } from '../src/render3d/billboards';
import { type Buildings3DHandle, buildBramblesBuildings } from '../src/render3d/buildings3d';
import { CAMERA_PITCH_DEG, Camera60Controller, ZOOM_PRESET_SPANS } from '../src/render3d/camera60';
import { type OverlaysHandle, buildBramblesOverlays } from '../src/render3d/overlays';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import { type TerrainMeshHandle, buildBramblesTerrainGroup } from '../src/render3d/terrainMesh';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type TileSchema,
  worldToLocal,
} from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

const LEGACY_UNCULLED_TRIANGLES = 554_000;
const VIEWPORT_W = 1280;
const VIEWPORT_H = 800;
const PITCH_RAD = THREE.MathUtils.degToRad(CAMERA_PITCH_DEG);
const SIN_PITCH = Math.sin(PITCH_RAD);
const COS_PITCH = Math.cos(PITCH_RAD);

interface ZoomTriangleReport {
  span: number;
  terrainSolidTris: number;
  waterAndFoamTris: number;
  buildingTris: number;
  billboardAndShadowTris: number;
  overlayTris: number;
  coreActiveTris: number;
  totalActiveTris: number;
  visibleTerrainCreaseMeshes: number;
  shadowBillboardInstances: number;
  floraBillboardInstances: number;
  contactShadowInstances: number;
}

function loadRealFiles(): { schema: TileSchema; map: BramblesMapData } {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;
  return { schema, map };
}

function geometryTriangleCount(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index !== null) {
    return index.count / 3;
  }
  const pos = geo.getAttribute('position');
  return pos ? pos.count / 3 : 0;
}

function countVisibleGroupTriangles(
  root: THREE.Object3D,
  frustum: THREE.Frustum,
  filter?: (mesh: THREE.Mesh) => boolean,
): number {
  if (!root.visible) {
    return 0;
  }

  let total = 0;
  if (root instanceof THREE.Mesh && (!filter || filter(root))) {
    const baseTris = geometryTriangleCount(root.geometry as THREE.BufferGeometry);
    if (root instanceof THREE.InstancedMesh) {
      if (root.count > 0 && (!root.frustumCulled || frustum.intersectsObject(root))) {
        total += baseTris * root.count;
      }
    } else if (!root.frustumCulled || frustum.intersectsObject(root)) {
      total += baseTris;
    }
  }

  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    if (child) {
      total += countVisibleGroupTriangles(child, frustum, filter);
    }
  }
  return total;
}

function countAllStaticGroupTriangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      total += geometryTriangleCount(obj.geometry as THREE.BufferGeometry) * obj.count;
    } else if (obj instanceof THREE.Mesh) {
      total += geometryTriangleCount(obj.geometry as THREE.BufferGeometry);
    }
  });
  return total;
}

function countVisibleLineObjects(root: THREE.Object3D, frustum: THREE.Frustum): number {
  if (!root.visible) {
    return 0;
  }
  let count = 0;
  if (root instanceof THREE.LineSegments) {
    if (!root.frustumCulled || frustum.intersectsObject(root)) {
      count += 1;
    }
  }
  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    if (child) {
      count += countVisibleLineObjects(child, frustum);
    }
  }
  return count;
}

function evaluateSceneAtCameraView(params: {
  map: BramblesMapData;
  heightfield: BramblesHeightfield;
  scene: THREE.Scene;
  terrain: TerrainMeshHandle;
  buildings: Buildings3DHandle;
  billboards: BillboardsHandle;
  overlays: OverlaysHandle;
  targetWx: number;
  targetWy: number;
  span: number;
  yawRad?: number;
}): ZoomTriangleReport {
  const {
    map,
    heightfield,
    scene,
    terrain,
    buildings,
    billboards,
    overlays,
    targetWx,
    targetWy,
    span,
    yawRad = 0,
  } = params;

  const local = worldToLocal(map.window, targetWx, targetWy);
  const isIntX = Math.abs(local.lx - Math.round(local.lx)) < 1e-4;
  const isIntY = Math.abs(local.ly - Math.round(local.ly)) < 1e-4;
  const targetLx = THREE.MathUtils.clamp(
    isIntX ? Math.round(local.lx) + 0.5 : local.lx,
    0.5,
    heightfield.width - 0.5,
  );
  const targetLz = THREE.MathUtils.clamp(
    isIntY ? Math.round(local.ly) + 0.5 : local.ly,
    0.5,
    heightfield.height - 0.5,
  );
  const ix = Math.max(0, Math.min(heightfield.width - 1, Math.floor(targetLx)));
  const iz = Math.max(0, Math.min(heightfield.height - 1, Math.floor(targetLz)));
  const targetY = Math.max(-0.2, heightfield.groundYAt(ix, iz));

  const aspect = VIEWPORT_W / VIEWPORT_H;
  const viewHeight = span * SIN_PITCH;
  const halfCamH = viewHeight * 0.5;
  const halfCamW = halfCamH * aspect;
  const distance = Math.max(120, span * 2.2);
  const horizDist = distance * COS_PITCH;

  const camera = new THREE.OrthographicCamera(
    -halfCamW,
    halfCamW,
    halfCamH,
    -halfCamH,
    0.5,
    distance + 550,
  );
  camera.position.set(
    targetLx + Math.sin(yawRad) * horizDist,
    targetY + distance * SIN_PITCH,
    targetLz + Math.cos(yawRad) * horizDist,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(targetLx, targetY, targetLz);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);

  // Match BramblesSceneOrchestrator.updateLightingForTarget() window culling & zoom LOD
  const rawHalfH = span * 0.58 + 12;
  const rawHalfW = span * aspect * 0.55 + 12;
  const absCosY = Math.abs(Math.cos(yawRad));
  const absSinY = Math.abs(Math.sin(yawRad));
  const halfW = rawHalfW * absCosY + rawHalfH * absSinY;
  const halfH = rawHalfW * absSinY + rawHalfH * absCosY;

  billboards.setCameraYaw(yawRad);
  billboards.updateVisibleWindow(
    targetLx - halfW,
    targetLx + halfW,
    targetLz - halfH,
    targetLz + halfH,
    span,
  );
  terrain.setZoomSpan(span);

  scene.updateMatrixWorld(true);

  const projScreenMatrix = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const frustum = new THREE.Frustum().setFromProjectionMatrix(projScreenMatrix);

  const isWaterOrFoam = (m: THREE.Mesh): boolean =>
    m.name.startsWith('BramblesWaterMesh') || m.name.startsWith('BramblesShoreFoamMesh');

  const terrainSolidTris = countVisibleGroupTriangles(
    terrain.group,
    frustum,
    (m) => !isWaterOrFoam(m),
  );
  const waterAndFoamTris = countVisibleGroupTriangles(terrain.group, frustum, isWaterOrFoam);
  const buildingTris = countVisibleGroupTriangles(buildings.group, frustum);
  const billboardAndShadowTris = countVisibleGroupTriangles(billboards.group, frustum);
  const overlayTris = countVisibleGroupTriangles(overlays.group, frustum);

  const shadowMesh = billboards.group.getObjectByName(
    'shadowCastingBillboards',
  ) as THREE.InstancedMesh;
  const floraMesh = billboards.group.getObjectByName('floraBillboards') as THREE.InstancedMesh;
  const discMesh = billboards.group.getObjectByName('contactShadows') as THREE.InstancedMesh;

  const coreActiveTris =
    terrainSolidTris + waterAndFoamTris + buildingTris + billboardAndShadowTris;

  return {
    span,
    terrainSolidTris,
    waterAndFoamTris,
    buildingTris,
    billboardAndShadowTris,
    overlayTris,
    coreActiveTris,
    totalActiveTris: coreActiveTris + overlayTris,
    visibleTerrainCreaseMeshes: countVisibleLineObjects(terrain.group, frustum),
    shadowBillboardInstances: shadowMesh.count,
    floraBillboardInstances: floraMesh.count,
    contactShadowInstances: discMesh.count,
  };
}

describe('Mobile 60 FPS Frustum Culling, Bucket Compaction & Zoom LOD (275x283 Brambles)', () => {
  const { schema, map } = loadRealFiles();
  const heightfield = solveBramblesHeightfield(map, schema);
  const terrainAtlas = buildTerrainAtlas();
  const spriteAtlas = buildSpriteAtlas();

  it('instantiates Camera60Controller with an OrthographicCamera at fixed 60° pitch, updates ortho bounds on setZoomPreset & setViewportSize, and handles resetNorth() cleanly', () => {
    const stubDom = {
      clientHeight: 800,
      style: { cursor: '' },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as HTMLElement;

    let observedYaw: number | null = null;
    const ctrl = new Camera60Controller(map, heightfield, stubDom, {
      onYawChange: (yawRad) => {
        observedYaw = yawRad;
      },
    });

    expect(ctrl.camera).toBeInstanceOf(THREE.OrthographicCamera);
    expect(CAMERA_PITCH_DEG).toBe(60);

    const initState = ctrl.getState();
    expect(initState.pitchDeg).toBe(60);
    expect(initState.span).toBe(ZOOM_PRESET_SPANS['1x']);
    expect(ctrl.camera.top - ctrl.camera.bottom).toBeCloseTo(
      ZOOM_PRESET_SPANS['1x'] * Math.sin(Math.PI / 3),
      5,
    );
    expect(ctrl.camera.near).toBe(0.5);
    expect(ctrl.camera.far).toBeCloseTo(120 + 550, 5);

    ctrl.setViewportSize(1600, 800);
    expect(
      (ctrl.camera.right - ctrl.camera.left) / (ctrl.camera.top - ctrl.camera.bottom),
    ).toBeCloseTo(2.0, 5);

    ctrl.setZoomPreset('0.5x', true);
    expect(ctrl.getState().span).toBe(ZOOM_PRESET_SPANS['0.5x']);
    expect(ctrl.camera.top - ctrl.camera.bottom).toBeCloseTo(
      ZOOM_PRESET_SPANS['0.5x'] * Math.sin(Math.PI / 3),
      5,
    );

    ctrl.setZoomPreset('map', true);
    expect(ctrl.getState().span).toBe(ZOOM_PRESET_SPANS.map);
    expect(ctrl.camera.top - ctrl.camera.bottom).toBeCloseTo(
      ZOOM_PRESET_SPANS.map * Math.sin(Math.PI / 3),
      5,
    );
    expect(ctrl.camera.far).toBeCloseTo(ZOOM_PRESET_SPANS.map * 2.2 + 550, 5);

    ctrl.resetNorth();
    expect(observedYaw).toBe(0);
    expect(ctrl.getState().yawRad).toBe(0);
    expect(ctrl.getState().pitchDeg).toBe(60);

    ctrl.dispose();
  });

  it('replaces 12-tri CircleGeometry contact shadows with 2-tri procedural PlaneGeometry quads', () => {
    const buildings = buildBramblesBuildings(map, heightfield, terrainAtlas);
    const billboards = buildBramblesBillboards(
      map,
      heightfield,
      spriteAtlas,
      buildings.nookLintels,
    );

    const discMesh = billboards.group.getObjectByName('contactShadows') as
      THREE.InstancedMesh | undefined;
    expect(discMesh).toBeDefined();
    expect(discMesh!.geometry.type).toBe('PlaneGeometry');
    expect(geometryTriangleCount(discMesh!.geometry)).toBe(2);

    billboards.dispose();
    buildings.dispose();
  });

  it('cuts 1x Play active triangles below 45,000 (>12x reduction from 554k), caps Overview below 145,000, and restores 1x cleanly', () => {
    const scene = new THREE.Scene();
    const terrain = buildBramblesTerrainGroup(map, heightfield, terrainAtlas);
    const buildings = buildBramblesBuildings(map, heightfield, terrainAtlas);
    const billboards = buildBramblesBillboards(
      map,
      heightfield,
      spriteAtlas,
      buildings.nookLintels,
    );
    const overlays = buildBramblesOverlays(map, heightfield);
    overlays.setRaysVisible(true);
    overlays.setDebugRingsVisible(false);

    scene.add(terrain.group);
    scene.add(buildings.group);
    scene.add(billboards.group);
    scene.add(overlays.group);

    const totalIslandTerrainAndWaterTris = countAllStaticGroupTriangles(terrain.group);
    const totalIslandBuildingTris = countAllStaticGroupTriangles(buildings.group);

    // 1. 1x Play camera frustum around ▲1 Old Oak (90, 562) (`span = 26`)
    const play1x = evaluateSceneAtCameraView({
      map,
      heightfield,
      scene,
      terrain,
      buildings,
      billboards,
      overlays,
      targetWx: 90,
      targetWy: 562,
      span: ZOOM_PRESET_SPANS['1x'],
    });

    expect(play1x.span).toBe(26);
    expect(play1x.totalActiveTris).toBeGreaterThan(5_000);
    expect(play1x.totalActiveTris).toBeLessThan(45_000);
    expect(LEGACY_UNCULLED_TRIANGLES / play1x.totalActiveTris).toBeGreaterThan(12);

    // Confirm chunked terrain, sector water/foam, and sector buildings are frustum-culled at 1x
    expect(play1x.terrainSolidTris + play1x.waterAndFoamTris).toBeLessThan(
      totalIslandTerrainAndWaterTris * 0.25,
    );
    expect(play1x.buildingTris).toBeLessThan(totalIslandBuildingTris * 0.35);
    expect(play1x.floraBillboardInstances).toBeGreaterThan(500);
    expect(play1x.contactShadowInstances).toBeGreaterThan(500);
    expect(play1x.visibleTerrainCreaseMeshes).toBeGreaterThan(0);

    // 2. 0.5x Survey zoom (`span = 52`) around ▲1 Old Oak (90, 562)
    const survey05x = evaluateSceneAtCameraView({
      map,
      heightfield,
      scene,
      terrain,
      buildings,
      billboards,
      overlays,
      targetWx: 90,
      targetWy: 562,
      span: ZOOM_PRESET_SPANS['0.5x'],
    });
    expect(survey05x.span).toBe(52);
    expect(survey05x.totalActiveTris).toBeGreaterThan(play1x.totalActiveTris);
    expect(survey05x.totalActiveTris).toBeLessThan(95_000);

    // 3. Overview zoom (`span = 290`) triggers billboard/flora/shadow LOD + hides 1px terrain creases
    const overviewOak = evaluateSceneAtCameraView({
      map,
      heightfield,
      scene,
      terrain,
      buildings,
      billboards,
      overlays,
      targetWx: 90,
      targetWy: 562,
      span: ZOOM_PRESET_SPANS.map,
    });
    expect(overviewOak.span).toBe(290);
    expect(overviewOak.floraBillboardInstances).toBe(0);
    expect(overviewOak.contactShadowInstances).toBe(0);
    expect(overviewOak.shadowBillboardInstances).toBeGreaterThan(1_000);
    expect(overviewOak.visibleTerrainCreaseMeshes).toBe(0);
    expect(overviewOak.coreActiveTris).toBeLessThan(145_000);
    expect(overviewOak.totalActiveTris).toBeLessThan(160_000);

    // Also verify centered full-island Overview (`(137.5, 587.5)`, `span = 290`) core scene stays < 145,000
    const overviewCenter = evaluateSceneAtCameraView({
      map,
      heightfield,
      scene,
      terrain,
      buildings,
      billboards,
      overlays,
      targetWx: map.window.wx0 + heightfield.width * 0.5,
      targetWy: map.window.wy0 + heightfield.height * 0.5,
      span: ZOOM_PRESET_SPANS.map,
    });
    expect(overviewCenter.floraBillboardInstances).toBe(0);
    expect(overviewCenter.contactShadowInstances).toBe(0);
    expect(overviewCenter.visibleTerrainCreaseMeshes).toBe(0);
    expect(overviewCenter.coreActiveTris).toBeLessThan(145_000);

    // 4. Zooming back to 1x (`span = 26`) cleanly restores nearby flora, contact shadows & terrain creases
    const restored1x = evaluateSceneAtCameraView({
      map,
      heightfield,
      scene,
      terrain,
      buildings,
      billboards,
      overlays,
      targetWx: 90,
      targetWy: 562,
      span: ZOOM_PRESET_SPANS['1x'],
    });
    expect(restored1x.floraBillboardInstances).toBe(play1x.floraBillboardInstances);
    expect(restored1x.contactShadowInstances).toBe(play1x.contactShadowInstances);
    expect(restored1x.shadowBillboardInstances).toBe(play1x.shadowBillboardInstances);
    expect(restored1x.visibleTerrainCreaseMeshes).toBe(play1x.visibleTerrainCreaseMeshes);
    expect(restored1x.totalActiveTris).toBe(play1x.totalActiveTris);

    overlays.dispose();
    billboards.dispose();
    buildings.dispose();
    terrain.dispose();
  });
});
