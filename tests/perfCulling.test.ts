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
import { mapThumbstickDeflection, snapEightWayAngle } from '../src/ui/touchControls';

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
  const rawHalfH = span * 0.58 + 5;
  const rawHalfW = span * aspect * 0.55 + 5;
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
    expect(ctrl.getMode()).toBe('follow');
    expect(stubDom.style.cursor).toBe('default');

    const initState = ctrl.getState();
    expect(initState.mode).toBe('follow');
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

  it('tracks setFollowTarget in follow mode, detaches to freecam past 6px drag slop, and eases back on setMode("follow")', () => {
    const domListeners = new Map<string, (ev: unknown) => void>();
    const winListeners = new Map<string, Array<(ev: unknown) => void>>();
    const prevWindow = (globalThis as { window?: unknown }).window;

    const fakeWindow = {
      innerHeight: 800,
      addEventListener: (type: string, cb: (ev: unknown) => void) => {
        const arr = winListeners.get(type) ?? [];
        arr.push(cb);
        winListeners.set(type, arr);
      },
      removeEventListener: (type: string, cb: (ev: unknown) => void) => {
        const arr = winListeners.get(type);
        if (!arr) return;
        const idx = arr.indexOf(cb);
        if (idx >= 0) arr.splice(idx, 1);
      },
    };
    (globalThis as { window?: unknown }).window = fakeWindow;

    const emitWin = (type: string, ev: unknown): void => {
      const arr = winListeners.get(type) ?? [];
      for (let i = 0; i < arr.length; i++) {
        arr[i]!(ev);
      }
    };

    try {
      const stubDom = {
        clientHeight: 800,
        style: { cursor: '' },
        addEventListener: (type: string, cb: (ev: unknown) => void) => {
          domListeners.set(type, cb);
        },
        removeEventListener: (type: string) => {
          domListeners.delete(type);
        },
      } as unknown as HTMLElement;

      const ctrl = new Camera60Controller(map, heightfield, stubDom);
      expect(ctrl.getMode()).toBe('follow');

      // 1. Snap follow target & verify deadzone box behavior:
      //    - Moving inside the deadzone box does NOT move the camera
      //    - Pushing past the right edge drags the camera right (keeping Sneak on the edge)
      //    - Reversing left does NOT move the camera until Sneak traverses the full box width
      ctrl.setFollowTarget(90.5, 118.5, 0.35, true);
      expect(ctrl.getState().targetLx).toBeCloseTo(90.5, 5);
      expect(ctrl.getState().targetLz).toBeCloseTo(118.5, 5);

      const { halfW, halfH } = ctrl.getFollowDeadzoneHalfExtents();
      expect(halfW).toBeGreaterThan(2);
      expect(halfH).toBeGreaterThan(2);

      // Inside box -> camera stays completely stationary
      ctrl.setFollowTarget(90.5 + halfW * 0.6, 118.5 + halfH * 0.5, 0.35, false);
      for (let step = 0; step < 15; step++) {
        ctrl.update(1 / 60);
      }
      expect(ctrl.getState().targetLx).toBeCloseTo(90.5, 5);
      expect(ctrl.getState().targetLz).toBeCloseTo(118.5, 5);

      // Push 3 tiles past right edge -> camera slides right by 3 tiles (to 93.5), NOT to Sneak's center
      const pushRightLx = 90.5 + halfW + 3.0;
      ctrl.setFollowTarget(pushRightLx, 118.5, 0.65, false);
      ctrl.update(1 / 60);
      const afterOneTick = ctrl.getState();
      expect(afterOneTick.targetLx).toBeGreaterThan(90.5);
      expect(afterOneTick.targetLx).toBeLessThan(93.5);

      // WASD is suppressed while in 'follow' mode
      emitWin('keydown', {
        code: 'KeyW',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        repeat: false,
        target: null,
        preventDefault: () => undefined,
      });
      for (let step = 0; step < 60; step++) {
        ctrl.update(1 / 60);
      }
      emitWin('keyup', { code: 'KeyW' });
      expect(ctrl.getState().targetLx).toBeCloseTo(93.5, 2);
      expect(ctrl.getState().targetLz).toBeCloseTo(118.5, 2);
      expect(ctrl.getState().targetY).toBeCloseTo(0.65, 2);

      // Flip back left inside the box (still > 93.5 - halfW) -> camera does NOT move
      ctrl.setFollowTarget(93.5 - halfW * 0.8, 118.5, 0.65, false);
      for (let step = 0; step < 20; step++) {
        ctrl.update(1 / 60);
      }
      expect(ctrl.getState().targetLx).toBeCloseTo(93.5, 2);

      // Keep walking left past the left edge of the box -> camera now moves left
      const pushLeftLx = 93.5 - halfW - 2.0;
      ctrl.setFollowTarget(pushLeftLx, 120.5, 0.65, false);
      for (let step = 0; step < 60; step++) {
        ctrl.update(1 / 60);
      }
      expect(ctrl.getState().targetLx).toBeCloseTo(91.5, 2);
      const settledCamLx = ctrl.getState().targetLx;

      // 2. Casual click / sub-6px jitter does NOT detach from 'follow'
      const pointerDown = domListeners.get('pointerdown');
      expect(pointerDown).toBeDefined();
      pointerDown!({ button: 0, pointerId: 1, clientX: 200, clientY: 200 });
      emitWin('pointermove', { pointerId: 1, clientX: 203, clientY: 203 }); // ~4.24px < 6px
      expect(ctrl.getMode()).toBe('follow');
      expect(stubDom.style.cursor).toBe('default');
      emitWin('pointerup', { pointerId: 1 });
      expect(ctrl.getMode()).toBe('follow');

      // 3. Dragging >= 6px detaches to 'freecam' and pans the inspector camera
      pointerDown!({ button: 0, pointerId: 2, clientX: 200, clientY: 200 });
      emitWin('pointermove', { pointerId: 2, clientX: 280, clientY: 200 }); // 80px >= 6px
      expect(ctrl.getMode()).toBe('freecam');
      expect(ctrl.getState().mode).toBe('freecam');
      expect(stubDom.style.cursor).toBe('grabbing');
      expect(ctrl.getState().targetLx).toBeLessThan(settledCamLx);
      emitWin('pointerup', { pointerId: 2 });
      expect(stubDom.style.cursor).toBe('grab');

      // 4. WASD pans freely in 'freecam' while Sneak's follow target stays parked at (pushLeftLx, 120.5)
      const beforePanLz = ctrl.getState().targetLz;
      emitWin('keydown', {
        code: 'KeyW',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        repeat: false,
        target: null,
        preventDefault: () => undefined,
      });
      for (let step = 0; step < 12; step++) {
        ctrl.update(1 / 60);
      }
      emitWin('keyup', { code: 'KeyW' });
      const pannedState = ctrl.getState();
      expect(pannedState.targetLz).toBeLessThan(beforePanLz - 2);

      // 5. setMode('follow') smoothly eases back across 0.30s onto (pushLeftLx, 120.5)
      ctrl.setMode('follow');
      expect(ctrl.getMode()).toBe('follow');
      expect(stubDom.style.cursor).toBe('default');
      ctrl.update(0.15);
      const midEase = ctrl.getState();
      expect(midEase.targetLz).toBeGreaterThan(pannedState.targetLz);
      expect(midEase.targetLz).toBeLessThan(120.5);

      for (let step = 0; step < 20; step++) {
        ctrl.update(1 / 60);
      }
      expect(ctrl.getState().targetLx).toBeCloseTo(pushLeftLx, 2);
      expect(ctrl.getState().targetLz).toBeCloseTo(120.5, 2);

      ctrl.dispose();
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('maps 360° virtual thumbstick deflection across dead/turn/walk zones and 8-way snap cones', () => {
    // Dead zone (< 0.22)
    expect(mapThumbstickDeflection(0.1, -0.1)).toEqual({ right: 0, forward: 0 });

    // Turn-in-place zone (0.22 <= m < 0.44) -> magnitude 0.30, up-screen dy < 0 -> forward > 0
    const turnUp = mapThumbstickDeflection(0, -0.32);
    expect(turnUp.right).toBe(0);
    expect(turnUp.forward).toBeCloseTo(0.3, 5);

    // Walk ramp at FULL (m >= 0.78) -> magnitude 1.0
    const fullEast = mapThumbstickDeflection(0.85, 0);
    expect(fullEast.right).toBeCloseTo(1, 5);
    expect(fullEast.forward).toBe(0);

    // Mid walk ramp (m = 0.61 -> halfway between 0.44 and 0.78 -> 0.42 + 0.5 * 0.58 = 0.71)
    const midSouth = mapThumbstickDeflection(0, 0.61);
    expect(midSouth.right).toBe(0);
    expect(midSouth.forward).toBeCloseTo(-0.71, 5);

    // ±10° snap cone locks near-diagonal deflection cleanly onto π/4
    const snapped = snapEightWayAngle(Math.PI / 4 + THREE.MathUtils.degToRad(6));
    expect(snapped.angle).toBeCloseTo(Math.PI / 4, 6);
    expect(snapped.lockedIndex).toBe(1);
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
