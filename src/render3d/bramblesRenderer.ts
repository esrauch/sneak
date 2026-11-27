import * as THREE from 'three';
import { buildSpriteAtlas } from './art/sprites60';
import { buildTerrainAtlas } from './art/terrainTiles';
import { type BillboardsHandle, buildBramblesBillboards } from './billboards';
import { type Buildings3DHandle, buildBramblesBuildings } from './buildings3d';
import {
  Camera60Controller,
  type Camera60State,
  type ProjectionMode,
  type ZoomPreset,
} from './camera60';
import { loadBramblesData } from './mapLoader';
import { type OverlaysHandle, buildBramblesOverlays } from './overlays';
import { solveBramblesHeightfield } from './terrainHeight';
import { type TerrainMeshHandle, buildBramblesTerrainGroup } from './terrainMesh';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type MapMarker,
  type TileSchema,
  worldToLocal,
} from './types';

export interface BookmarkSpec {
  index: number;
  label: string;
  wx: number;
  wy: number;
}

export const BRAMBLES_BOOKMARKS: readonly BookmarkSpec[] = [
  { index: 0, label: '▲1 Old Oak', wx: 90, wy: 562 },
  { index: 1, label: 'Rope Drawbridge', wx: 103, wy: 561 },
  { index: 2, label: 'Owl Periscope & Well', wx: 127, wy: 549 },
  { index: 3, label: '★1 Briar Owl Dam', wx: 154, wy: 594 },
  { index: 4, label: 'Tidy Gatekeeper (T05)', wx: 201, wy: 562 },
  { index: 5, label: 'Boar Barricade', wx: 66, wy: 518 },
  { index: 6, label: 'Mirror Pond Ferry', wx: 151, wy: 493 },
  { index: 7, label: 'SW Bluff Wind Lift', wx: 42, wy: 641 },
  { index: 8, label: 'Twin Nooks T08↔T15', wx: 229, wy: 672 },
  { index: 9, label: 'T09 Canopy Maze', wx: 154, wy: 706 },
];

export interface BramblesRenderStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  pitchDeg: number;
  yawDeg: number;
  sunAzimuthDeg: number;
  projection: ProjectionMode;
  zoomPreset: ZoomPreset | null;
  span: number;
  targetWx: number;
  targetWy: number;
  sneakWx: number;
  sneakWy: number;
  bookmarkIndex: number;
  celShadingEnabled: boolean;
  shadowsEnabled: boolean;
  raysVisible: boolean;
  sightRingsVisible: boolean;
  hudVisible: boolean;
}

const SHADOW_MAP_SIZE = 4096;
const POINT_LIGHT_POOL_SIZE = 12;
const DEFAULT_SUN_ELEVATION_DEG = 36;
const DEFAULT_SUN_AZIMUTH_DEG = -58;

export class BramblesSceneOrchestrator {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly cameraCtrl: Camera60Controller;
  public readonly map: BramblesMapData;
  public readonly schema: TileSchema;
  public readonly heightfield: BramblesHeightfield;
  public readonly terrain: TerrainMeshHandle;
  public readonly buildings: Buildings3DHandle;
  public readonly billboards: BillboardsHandle;
  public readonly overlays: OverlaysHandle;

  private readonly container: HTMLElement;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly sunDir = new THREE.Vector3();
  private readonly lightRight = new THREE.Vector3();
  private readonly lightUp = new THREE.Vector3();
  private readonly worldUpVec = new THREE.Vector3(0, 1, 0);
  private readonly snappedShadowTarget = new THREE.Vector3();
  private readonly rawTargetVec = new THREE.Vector3();

  private readonly pointLightPool: THREE.PointLight[] = [];
  private readonly topLightIndices = new Int32Array(POINT_LIGHT_POOL_SIZE);
  private readonly topLightDistSq = new Float64Array(POINT_LIGHT_POOL_SIZE);

  private readonly walkableChars = new Set<string>();
  private readonly markerCoords = new Set<string>();
  private readonly buildingFootprintCoords = new Set<string>();
  private readonly bigLandmarkByCoord = new Map<string, MapMarker>();

  private sneakWx = 90;
  private sneakWy = 564;
  private currentBookmarkIndex = 0;
  private sunElevationDeg = DEFAULT_SUN_ELEVATION_DEG;
  private sunAzimuthDeg = DEFAULT_SUN_AZIMUTH_DEG;
  private celShadingEnabled = true;
  private shadowsEnabled = true;
  private raysVisible = true;
  private sightRingsVisible = false;
  private hudVisible = true;

  private fps = 60;
  private frameCounter = 0;
  private fpsAccumSec = 0;
  private lastDrawCalls = 0;
  private lastTriangles = 0;
  private elapsedSec = 0;

  private onToggleHudCallback: (() => void) | null = null;
  private onStateUpdateCallback: ((stats: BramblesRenderStats) => void) | null = null;
  private readonly onResizeBound: () => void;
  private readonly onKeyDownBound: (ev: KeyboardEvent) => void;

  public constructor(container: HTMLElement, schema: TileSchema, map: BramblesMapData) {
    this.container = container;
    this.schema = schema;
    this.map = map;

    for (let i = 0; i < schema.tiles.length; i++) {
      const td = schema.tiles[i];
      if (td.walkable) {
        this.walkableChars.add(td.char);
      }
    }
    for (let i = 0; i < map.markers.length; i++) {
      const m = map.markers[i];
      this.markerCoords.add(`${m.wx},${m.wy}`);

      if (
        m.kind === 'lookout' ||
        m.kind === 'dam' ||
        m.kind === 'nook' ||
        m.kind === 'twin_nook' ||
        m.kind === 'hidden_nook'
      ) {
        this.bigLandmarkByCoord.set(`${m.wx},${m.wy}`, m);
        const rx = m.kind === 'dam' ? 2 : 1;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            this.buildingFootprintCoords.add(`${m.wx + dx},${m.wy + dy}`);
          }
        }
      } else if (m.kind === 'cave' || m.kind === 'emitter' || m.kind === 'mirror') {
        this.buildingFootprintCoords.add(`${m.wx},${m.wy}`);
      }
    }

    this.heightfield = solveBramblesHeightfield(map, schema);
    const terrainAtlas = buildTerrainAtlas();
    const spriteAtlas = buildSpriteAtlas();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.cursor = 'grab';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x3b5447);

    // Wind Waker / OoT 3D daylight (compensated for Three.js r174 1/PI Lambertian BRDF + warm travertine bounce)
    const hemiLight = new THREE.HemisphereLight(0xe6f4ff, 0xdcd2be, 1.65);
    this.scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfffaf0, 0.78);
    this.scene.add(ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8e8, 1.62);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build terrain, 3D blocky buildings, billboards (with flush lintel bomb crests), and overlays
    this.terrain = buildBramblesTerrainGroup(map, this.heightfield, terrainAtlas);
    this.buildings = buildBramblesBuildings(map, this.heightfield, terrainAtlas);
    this.billboards = buildBramblesBillboards(
      map,
      this.heightfield,
      spriteAtlas,
      this.buildings.nookLintels,
    );
    this.overlays = buildBramblesOverlays(map, this.heightfield);

    this.updateSunVectors();
    this.terrain.setCelShading(this.celShadingEnabled);
    this.buildings.setCelShading(this.celShadingEnabled);
    this.billboards.setCelShading(this.celShadingEnabled);
    this.overlays.setCelShading(this.celShadingEnabled);
    this.overlays.setRaysVisible(this.raysVisible);
    this.overlays.setDebugRingsVisible(this.sightRingsVisible);

    this.scene.add(this.terrain.group);
    this.scene.add(this.buildings.group);
    this.scene.add(this.billboards.group);
    this.scene.add(this.overlays.group);

    // Pool of 12 PointLights dynamically assigned near camera target
    for (let i = 0; i < POINT_LIGHT_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffdca0, 0, 10, 1.6);
      pl.castShadow = false;
      pl.visible = false;
      this.pointLightPool.push(pl);
      this.scene.add(pl);
    }

    this.cameraCtrl = new Camera60Controller(map, this.heightfield, this.renderer.domElement, {
      onAnglesChange: (pitchDeg, yawRad) => {
        this.billboards.setCameraAngles(pitchDeg, yawRad);
      },
      onStateChange: (_state: Camera60State) => {
        this.emitStats();
      },
      onToggleHud: () => {
        this.onToggleHudCallback?.();
      },
      onBookmarkShortcut: (idx) => {
        this.flyToBookmark(idx, false);
      },
    });
    this.cameraCtrl.setViewportSize(initW, initH);

    // Ensure initial Sneak position at (90, 564) cleanly in front of ▲1 The Old Oak Watchtower
    this.sneakWx = 90;
    this.sneakWy = 564;
    this.billboards.setSneakWorldPos(this.sneakWx, this.sneakWy);

    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat) return;
      const target = ev.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (ev.code === 'KeyC' || ev.key === 'c' || ev.key === 'C') {
        ev.preventDefault();
        this.setCelShading(!this.celShadingEnabled);
      }
    };
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);

    if (typeof window !== 'undefined') {
      queueMicrotask(() => {
        const winApp = (
          window as unknown as {
            __bramblesApp?: {
              setSunAzimuth?: (deg: number) => void;
              getSunAzimuth?: () => number;
            };
          }
        ).__bramblesApp;
        if (winApp) {
          winApp.setSunAzimuth = (deg: number) => this.setSunAzimuth(deg);
          winApp.getSunAzimuth = () => this.getSunAzimuth();
        }
      });
    }

    this.updateLightingForTarget();
    this.renderOnce();
  }

  public static async create(
    container: HTMLElement,
    baseUrl = '',
  ): Promise<BramblesSceneOrchestrator> {
    const { schema, map } = await loadBramblesData(baseUrl);
    return new BramblesSceneOrchestrator(container, schema, map);
  }

  public setHooks(hooks: {
    onToggleHud?: () => void;
    onStats?: (stats: BramblesRenderStats) => void;
  }): void {
    this.onToggleHudCallback = hooks.onToggleHud ?? null;
    this.onStateUpdateCallback = hooks.onStats ?? null;
    this.emitStats();
  }

  public flyToBookmark(index: number, instant = false): BookmarkSpec | null {
    if (index < 0 || index >= BRAMBLES_BOOKMARKS.length) return null;
    const bm = BRAMBLES_BOOKMARKS[index];
    this.currentBookmarkIndex = index;

    const sneakPos = this.findNearestWalkableForBookmark(bm);
    this.sneakWx = sneakPos.wx;
    this.sneakWy = sneakPos.wy;
    this.billboards.setSneakWorldPos(this.sneakWx, this.sneakWy);

    const currentSpan = this.cameraCtrl.getState().span;
    const targetPreset: ZoomPreset | undefined = currentSpan > 80 ? '1x' : undefined;
    this.cameraCtrl.flyToWorld(bm.wx, bm.wy, targetPreset, instant);

    if (instant) {
      this.renderOnce();
    } else {
      this.emitStats();
    }
    return bm;
  }

  public setZoom(z: ZoomPreset | 'overview' | number, instant = false): void {
    if (typeof z === 'number') {
      this.cameraCtrl.setZoomSpan(z, instant);
    } else {
      const normalized: ZoomPreset = z === 'overview' ? 'map' : z;
      if (
        normalized === '1x' ||
        normalized === '0.5x' ||
        normalized === '0.25x' ||
        normalized === 'map'
      ) {
        this.cameraCtrl.setZoomPreset(normalized, instant);
      }
    }
    if (instant) {
      this.renderOnce();
    }
  }

  public setProjection(mode: ProjectionMode, renderImmediate = false): void {
    this.cameraCtrl.setProjection(mode);
    if (renderImmediate) {
      this.renderOnce();
    }
  }

  public setPitch(deg: number, snapNear60 = false, renderImmediate = false): void {
    this.cameraCtrl.setPitch(deg, snapNear60);
    if (renderImmediate) {
      this.renderOnce();
    }
  }

  public setSunAzimuth(deg: number): void {
    if (!Number.isFinite(deg)) return;
    let wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
    if (wrapped === -180 && deg > 0) {
      wrapped = 180;
    }
    this.sunAzimuthDeg = wrapped;
    this.updateSunVectors();
    this.renderOnce();
  }

  public getSunAzimuth(): number {
    return this.sunAzimuthDeg;
  }

  public setCelShading(enabled: boolean): void {
    this.celShadingEnabled = enabled;
    this.terrain.setCelShading(enabled);
    this.buildings.setCelShading(enabled);
    this.billboards.setCelShading(enabled);
    this.overlays.setCelShading(enabled);
    this.renderOnce();
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;
    this.renderer.shadowMap.enabled = enabled;
    this.sunLight.castShadow = enabled;
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (Array.isArray(obj.material)) {
          for (let i = 0; i < obj.material.length; i++) {
            obj.material[i].needsUpdate = true;
          }
        } else if (obj.material) {
          obj.material.needsUpdate = true;
        }
      }
    });
    this.renderOnce();
  }

  public setRaysVisible(visible: boolean): void {
    this.raysVisible = visible;
    this.overlays.setRaysVisible(visible);
    this.renderOnce();
  }

  public setSightRingsVisible(visible: boolean): void {
    this.sightRingsVisible = visible;
    this.overlays.setDebugRingsVisible(visible);
    this.renderOnce();
  }

  public setHudVisibleFlag(visible: boolean): void {
    this.hudVisible = visible;
    this.emitStats();
  }

  public getStats(): BramblesRenderStats {
    const camState = this.cameraCtrl.getState();
    return {
      fps: Math.round(this.fps),
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles,
      pitchDeg: Number(camState.pitchDeg.toFixed(1)),
      yawDeg: Number(THREE.MathUtils.radToDeg(camState.yawRad).toFixed(1)),
      sunAzimuthDeg: Number(this.sunAzimuthDeg.toFixed(1)),
      projection: camState.projection,
      zoomPreset: camState.zoomPreset,
      span: Number(camState.span.toFixed(1)),
      targetWx: Number(camState.targetWx.toFixed(1)),
      targetWy: Number(camState.targetWy.toFixed(1)),
      sneakWx: this.sneakWx,
      sneakWy: this.sneakWy,
      bookmarkIndex: this.currentBookmarkIndex,
      celShadingEnabled: this.celShadingEnabled,
      shadowsEnabled: this.shadowsEnabled,
      raysVisible: this.raysVisible,
      sightRingsVisible: this.sightRingsVisible,
      hudVisible: this.hudVisible,
    };
  }

  public tickFrame(dtSec: number): void {
    this.elapsedSec += dtSec;
    this.cameraCtrl.update(dtSec);
    this.terrain.update(this.elapsedSec);
    this.buildings.update(this.elapsedSec);
    this.billboards.update(this.elapsedSec);
    this.overlays.update(this.elapsedSec);
    this.updateLightingForTarget();

    this.renderer.render(this.scene, this.cameraCtrl.activeCamera);
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;

    this.frameCounter++;
    this.fpsAccumSec += dtSec;
    if (this.fpsAccumSec >= 0.35) {
      this.fps = this.frameCounter / this.fpsAccumSec;
      this.frameCounter = 0;
      this.fpsAccumSec = 0;
      this.emitStats();
    }
  }

  public renderOnce(): void {
    this.terrain.update(this.elapsedSec);
    this.buildings.update(this.elapsedSec);
    this.billboards.update(this.elapsedSec);
    this.overlays.update(this.elapsedSec);
    this.updateLightingForTarget();
    this.renderer.render(this.scene, this.cameraCtrl.activeCamera);
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.emitStats();
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.cameraCtrl.dispose();
    this.terrain.dispose();
    this.buildings.dispose();
    this.billboards.dispose();
    this.overlays.dispose();
    this.renderer.dispose();
  }

  private updateSunVectors(): void {
    const elRad = THREE.MathUtils.degToRad(this.sunElevationDeg);
    const azRad = THREE.MathUtils.degToRad(this.sunAzimuthDeg);
    const cosEl = Math.cos(elRad);
    // 0° = from South (+Z), -90° = from West (-X), +90° = from East (+X)
    this.sunDir.set(cosEl * Math.sin(azRad), Math.sin(elRad), cosEl * Math.cos(azRad)).normalize();
    this.lightRight.crossVectors(this.worldUpVec, this.sunDir).normalize();
    this.lightUp.crossVectors(this.sunDir, this.lightRight).normalize();
    this.billboards.setSunDirection(this.sunDir);
  }

  private emitStats(): void {
    this.onStateUpdateCallback?.(this.getStats());
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.cameraCtrl.setViewportSize(w, h);
    this.renderOnce();
  }

  private isWalkableWorldTile(wx: number, wy: number): boolean {
    const { lx, ly } = worldToLocal(this.map.window, wx, wy);
    if (lx < 0 || lx >= this.heightfield.width || ly < 0 || ly >= this.heightfield.height) {
      return false;
    }
    const ch = this.heightfield.cellAt(lx, ly).char;
    return this.walkableChars.has(ch);
  }

  private findNearestWalkableForBookmark(bm: BookmarkSpec): { wx: number; wy: number } {
    // Multi-tile 3D buildings (`lookout`, `dam`, `nook`, `twin_nook`, `hidden_nook`) span |dy| <= 1,
    // so stand cleanly 2 tiles South (wy + 2) directly in front of their 3D entrance!
    const bigLandmark = this.bigLandmarkByCoord.get(`${bm.wx},${bm.wy}`);
    if (bigLandmark) {
      const frontWy = bm.wy + 2;
      if (
        this.isWalkableWorldTile(bm.wx, frontWy) &&
        !this.buildingFootprintCoords.has(`${bm.wx},${frontWy}`) &&
        !this.markerCoords.has(`${bm.wx},${frontWy}`)
      ) {
        return { wx: bm.wx, wy: frontWy };
      }
      for (let dx = -1; dx <= 1; dx++) {
        const candWx = bm.wx + dx;
        if (
          this.isWalkableWorldTile(candWx, frontWy) &&
          !this.buildingFootprintCoords.has(`${candWx},${frontWy}`) &&
          !this.markerCoords.has(`${candWx},${frontWy}`)
        ) {
          return { wx: candWx, wy: frontWy };
        }
      }
    }

    return this.findNearestWalkableNear(bm.wx, bm.wy, 4);
  }

  private findNearestWalkableNear(
    centerWx: number,
    centerWy: number,
    maxRadius: number,
  ): { wx: number; wy: number } {
    const landmarkChars = new Set(['d', 'x', 'A', 'u', 'L']);
    let bestOpenWx = centerWx;
    let bestOpenWy = centerWy;
    let bestOpenScore = Number.POSITIVE_INFINITY;

    let bestAnyWx = centerWx;
    let bestAnyWy = centerWy;
    let bestAnyDist = Number.POSITIVE_INFINITY;

    for (let dy = -maxRadius; dy <= maxRadius; dy++) {
      for (let dx = -maxRadius; dx <= maxRadius; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius + 0.01) continue;

        const wx = Math.round(centerWx + dx);
        const wy = Math.round(centerWy + dy);
        const { lx, ly } = worldToLocal(this.map.window, wx, wy);
        if (lx < 0 || lx >= this.heightfield.width || ly < 0 || ly >= this.heightfield.height) {
          continue;
        }

        const ch = this.heightfield.cellAt(lx, ly).char;
        if (!this.walkableChars.has(ch)) continue;

        const key = `${wx},${wy}`;
        const insideBuilding = this.buildingFootprintCoords.has(key);

        if (!insideBuilding && dist < bestAnyDist) {
          bestAnyDist = dist;
          bestAnyWx = wx;
          bestAnyWy = wy;
        }

        const hasMarker = this.markerCoords.has(key);
        if (!insideBuilding && !hasMarker && !landmarkChars.has(ch)) {
          // Slightly prefer standing South (in front of the landmark toward the 60° camera)
          const frontBias = dy > 0 ? -0.18 : dy < 0 ? 0.25 : 0;
          const score = dist + frontBias;
          if (score < bestOpenScore) {
            bestOpenScore = score;
            bestOpenWx = wx;
            bestOpenWy = wy;
          }
        }
      }
    }

    if (bestOpenScore < Number.POSITIVE_INFINITY) {
      return { wx: bestOpenWx, wy: bestOpenWy };
    }
    if (bestAnyDist < Number.POSITIVE_INFINITY) {
      return { wx: bestAnyWx, wy: bestAnyWy };
    }
    return { wx: centerWx, wy: centerWy };
  }

  private updateLightingForTarget(): void {
    const state = this.cameraCtrl.getState();

    // 1. Tight 4096x4096 orthographic shadow frustum snapped to light-space texel grid
    if (this.shadowsEnabled) {
      const quantizedSpan = Math.ceil(state.span / 16) * 16;
      const halfExtent = THREE.MathUtils.clamp(quantizedSpan * 0.9, 30, 110);
      const texelWorldSize = (halfExtent * 2) / SHADOW_MAP_SIZE;

      this.rawTargetVec.set(state.targetLx, state.targetY, state.targetLz);
      const u =
        Math.round(this.rawTargetVec.dot(this.lightRight) / texelWorldSize) * texelWorldSize;
      const v = Math.round(this.rawTargetVec.dot(this.lightUp) / texelWorldSize) * texelWorldSize;
      const w = this.rawTargetVec.dot(this.sunDir);

      this.snappedShadowTarget
        .set(0, 0, 0)
        .addScaledVector(this.lightRight, u)
        .addScaledVector(this.lightUp, v)
        .addScaledVector(this.sunDir, w);

      this.sunLight.target.position.copy(this.snappedShadowTarget);
      this.sunLight.target.updateMatrixWorld();

      this.sunLight.position.copy(this.snappedShadowTarget).addScaledVector(this.sunDir, 110);

      const shadowCam = this.sunLight.shadow.camera;
      if (
        shadowCam.left !== -halfExtent ||
        shadowCam.right !== halfExtent ||
        shadowCam.top !== halfExtent ||
        shadowCam.bottom !== -halfExtent
      ) {
        shadowCam.left = -halfExtent;
        shadowCam.right = halfExtent;
        shadowCam.top = halfExtent;
        shadowCam.bottom = -halfExtent;
        shadowCam.near = 10;
        shadowCam.far = 230;
        shadowCam.updateProjectionMatrix();
      }
    }

    // 2. Assign pool of 12 PointLights to the closest pointLightPositions near camera target
    const candidates = this.billboards.pointLightPositions;
    this.topLightIndices.fill(-1);
    this.topLightDistSq.fill(Number.POSITIVE_INFINITY);

    const maxSearchDistSq = 135 * 135;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const lx = c.wx - this.map.window.wx0;
      const lz = c.wy - this.map.window.wy0;
      const dx = lx - state.targetLx;
      const dz = lz - state.targetLz;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxSearchDistSq) continue;

      // Insert into sorted top-12 fixed-size arrays
      if (dSq >= this.topLightDistSq[POINT_LIGHT_POOL_SIZE - 1]) continue;

      let insertAt = POINT_LIGHT_POOL_SIZE - 1;
      for (let k = POINT_LIGHT_POOL_SIZE - 1; k > 0; k--) {
        if (dSq < this.topLightDistSq[k - 1]) {
          this.topLightDistSq[k] = this.topLightDistSq[k - 1];
          this.topLightIndices[k] = this.topLightIndices[k - 1];
          insertAt = k - 1;
        } else {
          break;
        }
      }
      this.topLightDistSq[insertAt] = dSq;
      this.topLightIndices[insertAt] = i;
    }

    for (let k = 0; k < POINT_LIGHT_POOL_SIZE; k++) {
      const light = this.pointLightPool[k];
      const idx = this.topLightIndices[k];
      if (idx < 0) {
        light.visible = false;
        continue;
      }
      const spec = candidates[idx];
      light.visible = true;
      light.color.setHex(spec.color);
      light.intensity = spec.intensity;
      light.distance = spec.distance;
      light.position.set(spec.wx - this.map.window.wx0, spec.y, spec.wy - this.map.window.wy0);
    }
  }
}
