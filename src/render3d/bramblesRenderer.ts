import * as THREE from 'three';
import { TouchControls } from '../ui/touchControls';
import { buildSpriteAtlas } from './art/sprites60';
import { buildTerrainAtlas } from './art/terrainTiles';
import { type BillboardsHandle, buildBramblesBillboards } from './billboards';
import { type Buildings3DHandle, buildBramblesBuildings } from './buildings3d';
import {
  type CameraControlMode,
  Camera60Controller,
  type Camera60State,
  type ZoomPreset,
} from './camera60';
import { type DayNightSample, evaluateDayNightCycle, formatTimeOfDay } from './dayNight';
import { loadBramblesData } from './mapLoader';
import { type OverlaysHandle, buildBramblesOverlays } from './overlays';
import { Player3DController, type Player3DInput } from './player3d';
import { solveBramblesHeightfield } from './terrainHeight';
import { type TerrainMeshHandle, buildBramblesTerrainGroup } from './terrainMesh';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type MapMarker,
  type SneakPose,
  type TileSchema,
  worldToLocal,
} from './types';
import {
  type WeatherLightingState,
  type WeatherMode,
  type WeatherSystemHandle,
  createBramblesWeatherSystem,
} from './weather';

export type { CameraControlMode } from './camera60';
export type { Player3DInput } from './player3d';
export type { WeatherMode } from './weather';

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
  cameraMode: CameraControlMode;
  pitchDeg: number;
  yawDeg: number;
  sunAzimuthDeg: number;
  timeOfDayHours: number;
  timeLabel: string;
  phaseLabel: 'Dawn' | 'Day' | 'Sunset' | 'Night';
  activeBody: 'sun' | 'moon';
  dayNightPlaying: boolean;
  weatherMode: WeatherMode;
  stormBlend: number;
  snowBlend: number;
  snowCover: number;
  lightningFlash: number;
  zoomPreset: ZoomPreset | null;
  span: number;
  targetWx: number;
  targetWy: number;
  sneakWx: number;
  sneakWy: number;
  sneakY: number;
  bookmarkIndex: number;
  celShadingEnabled: boolean;
  shadowsEnabled: boolean;
  raysVisible: boolean;
  sightRingsVisible: boolean;
  hudVisible: boolean;
}

const SHADOW_MAP_SIZE_DESKTOP = 2048;
const SHADOW_MAP_SIZE_MOBILE = 1024;
const SHADOW_SNAP_TEXELS = 16;
const POINT_LIGHT_POOL_SIZE = 4;
const BILLBOARD_BUCKET_SIZE = 16;
const INITIAL_TIME_OF_DAY_HOURS = 15.2;
const DEFAULT_DAY_NIGHT_CYCLE_SECONDS = 64;

const PLAYER_MOVE_CODES = new Set<string>([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function getTargetTagName(target: EventTarget | null): string {
  if (!target || typeof target !== 'object' || !('tagName' in target)) {
    return '';
  }
  return String((target as { tagName?: unknown }).tagName ?? '').toUpperCase();
}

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
  public readonly weather: WeatherSystemHandle;
  public readonly player: Player3DController;
  public readonly touchControls: TouchControls;

  private readonly container: HTMLElement;
  private readonly skyBgColor = new THREE.Color(0x3b5447);
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientLight: THREE.AmbientLight;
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

  private readonly playerKeysDown = new Set<string>();
  private kbRollLatched = false;

  private sneakWx = 90.5;
  private sneakWy = 564.5;
  private sneakY = 0;
  private currentBookmarkIndex = 0;
  private timeOfDayHours = INITIAL_TIME_OF_DAY_HOURS;
  private dayNightPlaying = true;
  private readonly dayNightCycleSeconds = DEFAULT_DAY_NIGHT_CYCLE_SECONDS;
  private currentSample: DayNightSample;
  private currentWeatherState: WeatherLightingState;
  private wasLightningShadowActive = false;
  private sunElevationDeg = 36;
  private sunAzimuthDeg = 32;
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
  private viewportWidth = 1280;
  private viewportHeight = 800;

  private readonly shadowMapSize: number;
  private shadowForceDirty = true;
  private lastShadowSnapX = Number.NaN;
  private lastShadowSnapY = Number.NaN;
  private lastShadowSnapZ = Number.NaN;
  private lastShadowExtent = Number.NaN;
  private lastSunAzimuth = Number.NaN;
  private lastShadowQuantizedAzimuth = Number.NaN;
  private lastShadowActiveBody: 'sun' | 'moon' = 'sun';
  private lastShadowBillboardWindowKey = '';
  private lastNotifiedCamMode: CameraControlMode = 'follow';
  private lastNotifiedZoomPreset: ZoomPreset | null = '1x';
  private lastPointLightLx = Number.NaN;
  private lastPointLightLz = Number.NaN;
  private lastPointLightGlowScale = Number.NaN;

  private onToggleHudCallback: (() => void) | null = null;
  private onStateUpdateCallback: ((stats: BramblesRenderStats) => void) | null = null;
  private readonly onResizeBound: () => void;
  private readonly onKeyDownBound: (ev: KeyboardEvent) => void;
  private readonly onKeyUpBound: (ev: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;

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
    this.renderer.setPixelRatio(this.computeTargetPixelRatio());
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.viewportWidth = Math.max(1, initW);
    this.viewportHeight = Math.max(1, initH);
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.skyBgColor;
    this.scene.matrixAutoUpdate = false;
    this.scene.updateMatrix();

    // Wind Waker / OoT 3D daylight & moonlight (compensated for Three.js r174 1/PI Lambertian BRDF)
    this.hemiLight = new THREE.HemisphereLight(0xe6f4ff, 0xdcd2be, 1.65);
    this.hemiLight.matrixAutoUpdate = false;
    this.hemiLight.updateMatrix();
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xfffaf0, 0.78);
    this.ambientLight.matrixAutoUpdate = false;
    this.ambientLight.updateMatrix();
    this.scene.add(this.ambientLight);

    const maxInitDim = Math.max(initW, initH);
    this.shadowMapSize =
      maxInitDim > 0 && maxInitDim <= 1024 ? SHADOW_MAP_SIZE_MOBILE : SHADOW_MAP_SIZE_DESKTOP;

    this.sunLight = new THREE.DirectionalLight(0xfff8e8, 1.62);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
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
    this.weather = createBramblesWeatherSystem(this.heightfield);
    this.player = new Player3DController(map, schema, this.heightfield, 90, 564);
    this.touchControls = new TouchControls(container);

    this.terrain.setCelShading(this.celShadingEnabled);
    this.buildings.setCelShading(this.celShadingEnabled);
    this.billboards.setCelShading(this.celShadingEnabled);
    this.overlays.setCelShading(this.celShadingEnabled);
    this.overlays.setRaysVisible(this.raysVisible);
    this.overlays.setDebugRingsVisible(this.sightRingsVisible);

    this.terrain.group.matrixAutoUpdate = false;
    this.terrain.group.updateMatrix();
    this.buildings.group.matrixAutoUpdate = false;
    this.buildings.group.updateMatrix();
    this.billboards.group.matrixAutoUpdate = false;
    this.billboards.group.updateMatrix();
    this.overlays.group.matrixAutoUpdate = false;
    this.overlays.group.updateMatrix();
    this.weather.group.matrixAutoUpdate = false;
    this.weather.group.updateMatrix();

    this.scene.add(this.terrain.group);
    this.scene.add(this.buildings.group);
    this.scene.add(this.billboards.group);
    this.scene.add(this.overlays.group);
    this.scene.add(this.weather.group);
    this.scene.updateMatrixWorld(true);

    // Pool of 4 PointLights dynamically assigned near camera target
    for (let i = 0; i < POINT_LIGHT_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffdca0, 0, 10, 1.6);
      pl.castShadow = false;
      pl.visible = false;
      this.pointLightPool.push(pl);
      this.scene.add(pl);
    }

    this.cameraCtrl = new Camera60Controller(map, this.heightfield, this.renderer.domElement, {
      onYawChange: (yawRad) => {
        this.billboards.setCameraYaw(yawRad);
        this.shadowForceDirty = true;
      },
      onStateChange: (state: Camera60State) => {
        const discreteChanged =
          state.mode !== this.lastNotifiedCamMode ||
          state.zoomPreset !== this.lastNotifiedZoomPreset;
        if (state.mode !== this.lastNotifiedCamMode) {
          this.touchControls.setVisibility(this.hudVisible && state.mode === 'follow');
        }
        if (discreteChanged) {
          this.lastNotifiedCamMode = state.mode;
          this.lastNotifiedZoomPreset = state.zoomPreset;
          this.emitStats();
        }
      },
      onToggleHud: () => {
        this.onToggleHudCallback?.();
      },
      onBookmarkShortcut: (idx) => {
        this.flyToBookmark(idx, false);
      },
    });
    this.cameraCtrl.setViewportSize(initW, initH);

    // Sync initial Sneak pose at (90, 564) cleanly in front of ▲1 The Old Oak Watchtower
    const initPose = this.player.getPose();
    this.applySneakPose(initPose);
    this.cameraCtrl.setFollowTarget(initPose.lx, initPose.lz, initPose.groundY, true);

    const initCamState = this.cameraCtrl.getState();
    const initBaseSample = evaluateDayNightCycle(this.timeOfDayHours);
    this.currentWeatherState = this.weather.evaluate(
      0,
      0,
      initBaseSample,
      initCamState.targetLx,
      initCamState.targetLz,
      initCamState.span,
    );
    this.currentSample = this.currentWeatherState.effectiveDayNight;
    this.syncWeatherAndLighting(0, true);

    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (ev: KeyboardEvent) => this.handleKeyDown(ev);
    this.onKeyUpBound = (ev: KeyboardEvent) => this.handleKeyUp(ev);
    this.onBlurBound = () => {
      this.playerKeysDown.clear();
      this.kbRollLatched = false;
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);

    if (typeof window !== 'undefined') {
      queueMicrotask(() => {
        const winApp = (
          window as unknown as {
            __bramblesApp?: {
              setSunAzimuth?: (deg: number) => void;
              getSunAzimuth?: () => number;
              setTimeOfDay?: (hours: number) => void;
              getTimeOfDay?: () => number;
              setDayNightPlaying?: (playing: boolean) => void;
              isDayNightPlaying?: () => boolean;
              setWeather?: (mode: WeatherMode, instant?: boolean) => void;
              getWeather?: () => WeatherMode;
              triggerLightning?: () => void;
              setCameraMode?: (mode: CameraControlMode) => void;
              getCameraMode?: () => CameraControlMode;
              stepPlayer?: (dtSec: number, input?: Partial<Player3DInput>) => SneakPose;
            };
          }
        ).__bramblesApp;
        if (winApp) {
          winApp.setSunAzimuth = (deg: number) => this.setSunAzimuth(deg);
          winApp.getSunAzimuth = () => this.getSunAzimuth();
          winApp.setTimeOfDay = (hours: number) => this.setTimeOfDay(hours);
          winApp.getTimeOfDay = () => this.getTimeOfDay();
          winApp.setDayNightPlaying = (playing: boolean) => this.setDayNightPlaying(playing);
          winApp.isDayNightPlaying = () => this.isDayNightPlaying();
          winApp.setWeather = (mode: WeatherMode, instant = false) =>
            this.setWeather(mode, instant);
          winApp.getWeather = () => this.getWeather();
          winApp.triggerLightning = () => this.triggerLightning();
          winApp.setCameraMode = (mode: CameraControlMode) => this.setCameraMode(mode);
          winApp.getCameraMode = () => this.getCameraMode();
          winApp.stepPlayer = (dtSec: number, input?: Partial<Player3DInput>) => {
            const pose = this.stepPlayer(dtSec, input);
            this.cameraCtrl.update(dtSec);
            this.renderOnce();
            return pose;
          };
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

  public setCameraMode(mode: CameraControlMode): void {
    this.cameraCtrl.setMode(mode);
    if (mode === 'freecam') {
      this.kbRollLatched = false;
      this.touchControls.consumeRollPress();
    }
    this.touchControls.setVisibility(this.hudVisible && mode === 'follow');
    this.renderOnce();
  }

  public getCameraMode(): CameraControlMode {
    return this.cameraCtrl.getMode();
  }

  public stepPlayer(dtSec: number, input: Partial<Player3DInput> = {}): SneakPose {
    const camState = this.cameraCtrl.getState();
    const fullInput: Player3DInput = {
      right: input.right ?? 0,
      forward: input.forward ?? 0,
      rollPressed: input.rollPressed ?? false,
      cameraYawRad: input.cameraYawRad ?? camState.yawRad,
    };

    const prevWx = this.sneakWx;
    const prevWy = this.sneakWy;
    const prevY = this.sneakY;

    const pose = this.player.step(dtSec, fullInput);
    this.applySneakPose(pose);
    this.cameraCtrl.setFollowTarget(pose.lx, pose.lz, pose.groundY, false);

    if (
      Math.abs(this.sneakWx - prevWx) > 1e-4 ||
      Math.abs(this.sneakWy - prevWy) > 1e-4 ||
      Math.abs(this.sneakY - prevY) > 1e-4
    ) {
      this.shadowForceDirty = true;
    }

    return pose;
  }

  public flyToBookmark(index: number, instant = false): BookmarkSpec | null {
    if (index < 0 || index >= BRAMBLES_BOOKMARKS.length) return null;
    const bm = BRAMBLES_BOOKMARKS[index];
    this.currentBookmarkIndex = index;

    const sneakPos = this.findNearestWalkableForBookmark(bm);
    const pose = this.player.teleportToWorld(sneakPos.wx, sneakPos.wy);
    this.applySneakPose(pose);
    this.shadowForceDirty = true;

    this.cameraCtrl.setFollowTarget(pose.lx, pose.lz, pose.groundY, instant);
    this.cameraCtrl.setMode('follow');
    this.touchControls.setVisibility(this.hudVisible);

    const currentSpan = this.cameraCtrl.getState().span;
    const targetPreset: ZoomPreset | undefined = currentSpan > 80 ? '1x' : undefined;
    this.cameraCtrl.flyToWorld(this.sneakWx, this.sneakWy, targetPreset, instant);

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

  public setTimeOfDay(hours: number): void {
    if (!Number.isFinite(hours)) return;
    this.timeOfDayHours = ((hours % 24) + 24) % 24;
    this.syncWeatherAndLighting(0, true);
    this.renderOnce();
  }

  public getTimeOfDay(): number {
    return this.timeOfDayHours;
  }

  public setDayNightPlaying(playing: boolean): void {
    if (this.dayNightPlaying === playing) return;
    this.dayNightPlaying = playing;
    if (!playing) {
      this.syncWeatherAndLighting(0, true);
    }
    this.renderOnce();
  }

  public isDayNightPlaying(): boolean {
    return this.dayNightPlaying;
  }

  public setWeather(mode: WeatherMode, instant = false): void {
    this.weather.setMode(mode, instant);
    this.renderOnce();
  }

  public getWeather(): WeatherMode {
    return this.weather.getMode();
  }

  public triggerLightning(): void {
    if (this.weather.getMode() !== 'storm') {
      this.weather.setMode('storm', false);
    }
    this.weather.triggerLightning();
    this.renderOnce();
  }

  public setSunAzimuth(deg: number): void {
    if (!Number.isFinite(deg)) return;
    let wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
    if (wrapped === -180 && deg > 0) {
      wrapped = 180;
    }
    // Pause auto-play and map [-60..+60] azimuth cleanly into daytime [06:00..18:00)
    this.dayNightPlaying = false;
    const clampedDayAz = THREE.MathUtils.clamp(wrapped, -60, 59.99);
    this.timeOfDayHours = 6 + ((clampedDayAz + 60) / 120) * 12;
    this.syncWeatherAndLighting(0, true);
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
    if (enabled) {
      this.shadowForceDirty = true;
    }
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
    this.touchControls.setVisibility(visible && this.cameraCtrl.getMode() === 'follow');
    this.emitStats();
  }

  public getStats(): BramblesRenderStats {
    const camState = this.cameraCtrl.getState();
    const sample = this.currentSample;
    const weatherState = this.currentWeatherState;
    return {
      fps: Math.round(this.fps),
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles,
      cameraMode: camState.mode,
      pitchDeg: Number(camState.pitchDeg.toFixed(1)),
      yawDeg: Number(THREE.MathUtils.radToDeg(camState.yawRad).toFixed(1)),
      sunAzimuthDeg: Number(this.sunAzimuthDeg.toFixed(1)),
      timeOfDayHours: Number(sample.timeHours.toFixed(2)),
      timeLabel: formatTimeOfDay(sample.timeHours),
      phaseLabel: sample.phaseLabel,
      activeBody: sample.activeBody,
      dayNightPlaying: this.dayNightPlaying,
      weatherMode: weatherState.mode,
      stormBlend: Number(weatherState.stormBlend.toFixed(3)),
      snowBlend: Number(weatherState.snowBlend.toFixed(3)),
      snowCover: Number(weatherState.snowCover.toFixed(3)),
      lightningFlash: Number(weatherState.lightningFlash.toFixed(3)),
      zoomPreset: camState.zoomPreset,
      span: Number(camState.span.toFixed(1)),
      targetWx: Number(camState.targetWx.toFixed(1)),
      targetWy: Number(camState.targetWy.toFixed(1)),
      sneakWx: this.sneakWx,
      sneakWy: this.sneakWy,
      sneakY: this.sneakY,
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
    if (this.dayNightPlaying && dtSec > 0) {
      this.timeOfDayHours =
        (((this.timeOfDayHours + (dtSec * 24) / this.dayNightCycleSeconds) % 24) + 24) % 24;
    }

    const playerInput = this.buildFramePlayerInput();
    this.stepPlayer(dtSec, playerInput);

    this.cameraCtrl.update(dtSec);
    this.syncWeatherAndLighting(dtSec, false);
    this.terrain.update(this.elapsedSec);
    this.buildings.update(this.elapsedSec);
    this.billboards.update(this.elapsedSec);
    this.overlays.update(this.elapsedSec);
    this.updateLightingForTarget();

    this.renderer.render(this.scene, this.cameraCtrl.camera);
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;

    this.frameCounter++;
    this.fpsAccumSec += dtSec;
    if (this.fpsAccumSec >= 0.25) {
      this.fps = this.frameCounter / this.fpsAccumSec;
      this.frameCounter = 0;
      this.fpsAccumSec = 0;
      this.emitStats();
    }
  }

  public renderOnce(): void {
    this.syncWeatherAndLighting(0, false);
    this.terrain.update(this.elapsedSec);
    this.buildings.update(this.elapsedSec);
    this.billboards.update(this.elapsedSec);
    this.overlays.update(this.elapsedSec);
    this.updateLightingForTarget();
    this.renderer.render(this.scene, this.cameraCtrl.camera);
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.emitStats();
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.touchControls.dispose();
    this.cameraCtrl.dispose();
    this.terrain.dispose();
    this.buildings.dispose();
    this.billboards.dispose();
    this.overlays.dispose();
    this.weather.dispose();
    this.renderer.dispose();
  }

  private applySneakPose(pose: SneakPose): void {
    this.billboards.setSneakPose(pose);
    this.sneakWx = this.map.window.wx0 + pose.lx;
    this.sneakWy = this.map.window.wy0 + pose.lz;
    this.sneakY = pose.groundY + pose.airY;
  }

  private buildFramePlayerInput(): Player3DInput {
    const camState = this.cameraCtrl.getState();
    if (camState.mode !== 'follow') {
      this.kbRollLatched = false;
      this.touchControls.consumeRollPress();
      return {
        right: 0,
        forward: 0,
        rollPressed: false,
        cameraYawRad: camState.yawRad,
      };
    }

    let kbRight = 0;
    let kbForward = 0;
    if (this.playerKeysDown.has('KeyD') || this.playerKeysDown.has('ArrowRight')) kbRight += 1;
    if (this.playerKeysDown.has('KeyA') || this.playerKeysDown.has('ArrowLeft')) kbRight -= 1;
    if (this.playerKeysDown.has('KeyW') || this.playerKeysDown.has('ArrowUp')) kbForward += 1;
    if (this.playerKeysDown.has('KeyS') || this.playerKeysDown.has('ArrowDown')) kbForward -= 1;

    const kbLen = Math.hypot(kbRight, kbForward);
    if (kbLen > 1) {
      kbRight /= kbLen;
      kbForward /= kbLen;
    }
    const normKbLen = Math.min(1, kbLen);

    const touchIn = this.touchControls.getInput();
    const touchLen = Math.hypot(touchIn.right, touchIn.forward);
    let right = touchLen > normKbLen ? touchIn.right : kbRight;
    let forward = touchLen > normKbLen ? touchIn.forward : kbForward;
    const combinedLen = Math.hypot(right, forward);
    if (combinedLen > 1) {
      right /= combinedLen;
      forward /= combinedLen;
    }

    const rollPressed = this.kbRollLatched || touchIn.consumeRollPress();
    this.kbRollLatched = false;

    return {
      right,
      forward,
      rollPressed,
      cameraYawRad: camState.yawRad,
    };
  }

  private handleKeyDown(ev: KeyboardEvent): void {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const tag = getTargetTagName(ev.target);
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }

    if (
      ev.code === 'ArrowUp' ||
      ev.code === 'ArrowDown' ||
      ev.code === 'ArrowLeft' ||
      ev.code === 'ArrowRight'
    ) {
      ev.preventDefault();
    }

    if (PLAYER_MOVE_CODES.has(ev.code)) {
      this.playerKeysDown.add(ev.code);
    }

    const isSpace = ev.code === 'Space' || ev.key === ' ';
    if (isSpace && tag !== 'BUTTON') {
      ev.preventDefault();
      if (!ev.repeat) {
        this.kbRollLatched = true;
      }
      return;
    }

    if (!ev.repeat && (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight' || ev.code === 'KeyJ')) {
      this.kbRollLatched = true;
      return;
    }

    if (ev.repeat) return;

    if (ev.code === 'KeyF' || ev.key === 'f' || ev.key === 'F') {
      ev.preventDefault();
      this.setCameraMode(this.getCameraMode() === 'follow' ? 'freecam' : 'follow');
    } else if (ev.code === 'KeyC' || ev.key === 'c' || ev.key === 'C') {
      ev.preventDefault();
      this.setCelShading(!this.celShadingEnabled);
    } else if (ev.code === 'KeyT' || ev.key === 't' || ev.key === 'T') {
      ev.preventDefault();
      this.setDayNightPlaying(!this.dayNightPlaying);
    } else if (ev.code === 'KeyX' || ev.key === 'x' || ev.key === 'X') {
      ev.preventDefault();
      this.setWeather(this.getWeather() === 'storm' ? 'clear' : 'storm', false);
    } else if (ev.code === 'KeyB' || ev.key === 'b' || ev.key === 'B') {
      ev.preventDefault();
      this.setWeather(this.getWeather() === 'snow' ? 'clear' : 'snow', false);
    } else if (ev.code === 'KeyL' || ev.key === 'l' || ev.key === 'L') {
      ev.preventDefault();
      this.triggerLightning();
    }
  }

  private handleKeyUp(ev: KeyboardEvent): void {
    this.playerKeysDown.delete(ev.code);
  }

  private computeTargetPixelRatio(): number {
    const rawDpr = window.devicePixelRatio || 1;
    const maxViewportDim = Math.max(window.innerWidth || 0, window.innerHeight || 0);
    if (maxViewportDim > 0 && maxViewportDim <= 1024 && rawDpr > 1.75) {
      return 1.75;
    }
    return Math.min(rawDpr, 2);
  }

  private updateLightBasisFromSunDir(): void {
    this.lightRight.crossVectors(this.worldUpVec, this.sunDir);
    if (this.lightRight.lengthSq() < 1e-6) {
      this.lightRight.set(1, 0, 0);
    } else {
      this.lightRight.normalize();
    }
    this.lightUp.crossVectors(this.sunDir, this.lightRight).normalize();
  }

  private applyDayNightSample(sample: DayNightSample): void {
    this.skyBgColor.setRGB(
      sample.skyBgSrgb.r,
      sample.skyBgSrgb.g,
      sample.skyBgSrgb.b,
      THREE.SRGBColorSpace,
    );
    this.sunLight.color.setRGB(
      sample.pbrSunColorSrgb.r,
      sample.pbrSunColorSrgb.g,
      sample.pbrSunColorSrgb.b,
      THREE.SRGBColorSpace,
    );
    this.sunLight.intensity = sample.pbrSunIntensity;

    this.hemiLight.color.setRGB(
      sample.pbrHemiSkySrgb.r,
      sample.pbrHemiSkySrgb.g,
      sample.pbrHemiSkySrgb.b,
      THREE.SRGBColorSpace,
    );
    this.hemiLight.groundColor.setRGB(
      sample.pbrHemiGroundSrgb.r,
      sample.pbrHemiGroundSrgb.g,
      sample.pbrHemiGroundSrgb.b,
      THREE.SRGBColorSpace,
    );
    this.hemiLight.intensity = sample.pbrHemiIntensity;

    this.ambientLight.color.setRGB(
      sample.pbrAmbientSrgb.r,
      sample.pbrAmbientSrgb.g,
      sample.pbrAmbientSrgb.b,
      THREE.SRGBColorSpace,
    );
    this.ambientLight.intensity = sample.pbrAmbientIntensity;

    this.terrain.setDayNightSample(sample);
    this.buildings.setDayNightSample(sample);
    this.billboards.setDayNightSample(sample);
    this.overlays.setDayNightSample(sample);
  }

  private syncWeatherAndLighting(dtSec: number, exactShadow: boolean): void {
    const camState = this.cameraCtrl.getState();
    const baseSample = evaluateDayNightCycle(this.timeOfDayHours);
    const weatherState = this.weather.evaluate(
      dtSec,
      this.elapsedSec,
      baseSample,
      camState.targetLx,
      camState.targetLz,
      camState.span,
    );
    this.currentWeatherState = weatherState;

    const sample = weatherState.effectiveDayNight;
    this.currentSample = sample;
    this.sunAzimuthDeg = baseSample.azimuthDeg;
    this.sunElevationDeg = baseSample.elevationDeg;

    this.applyDayNightSample(sample);
    this.billboards.setWindState(this.elapsedSec, weatherState.windStrength);
    this.billboards.setSnowCover(weatherState.snowCover);
    this.buildings.setSnowCover(weatherState.snowCover);
    this.terrain.setWeatherState(
      weatherState.waterSpeedScale,
      weatherState.stormBlend,
      weatherState.snowCover,
    );

    const lightningShadowActive = weatherState.lightningFlash > 0.15;
    const lightningTransitioned = lightningShadowActive !== this.wasLightningShadowActive;
    this.wasLightningShadowActive = lightningShadowActive;

    // Mobile 60 FPS guard: quantize shadow-map directional vector to 0.4° azimuth steps while auto-playing,
    // and update shadow map on lightning strike onset & end (~2 updates per strike every 6-8s).
    const shadowAzDeg =
      exactShadow || !this.dayNightPlaying
        ? baseSample.azimuthDeg
        : Math.round(baseSample.azimuthDeg * 2.5) / 2.5;

    if (lightningShadowActive) {
      if (lightningTransitioned || exactShadow) {
        this.sunDir
          .set(
            weatherState.lightningDir.x,
            weatherState.lightningDir.y,
            weatherState.lightningDir.z,
          )
          .normalize();
        this.updateLightBasisFromSunDir();
        this.shadowForceDirty = true;
      }
    } else if (
      lightningTransitioned ||
      exactShadow ||
      shadowAzDeg !== this.lastShadowQuantizedAzimuth ||
      baseSample.activeBody !== this.lastShadowActiveBody
    ) {
      this.lastShadowQuantizedAzimuth = shadowAzDeg;
      this.lastShadowActiveBody = baseSample.activeBody;

      const elRad = THREE.MathUtils.degToRad(this.sunElevationDeg);
      const azRad = THREE.MathUtils.degToRad(shadowAzDeg);
      const cosEl = Math.cos(elRad);
      // 0° = from South (+Z), -90° = from West (-X), +90° = from East (+X)
      this.sunDir
        .set(cosEl * Math.sin(azRad), Math.sin(elRad), cosEl * Math.cos(azRad))
        .normalize();
      this.updateLightBasisFromSunDir();
      this.shadowForceDirty = true;
    }
  }

  private emitStats(): void {
    this.onStateUpdateCallback?.(this.getStats());
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.viewportWidth = Math.max(1, w);
    this.viewportHeight = Math.max(1, h);
    this.renderer.setPixelRatio(this.computeTargetPixelRatio());
    this.renderer.setSize(w, h);
    this.cameraCtrl.setViewportSize(w, h);
    this.shadowForceDirty = true;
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

    // 1. Cull instanced billboards & contact shadows + terrain crease LOD to visible 60° ortho camera ground rect
    const aspect = Math.max(0.4, this.viewportWidth / Math.max(1, this.viewportHeight));
    const rawHalfH = state.span * 0.58 + 5;
    const rawHalfW = state.span * aspect * 0.55 + 5;
    const absCosY = Math.abs(Math.cos(state.yawRad));
    const absSinY = Math.abs(Math.sin(state.yawRad));
    const halfW = rawHalfW * absCosY + rawHalfH * absSinY;
    const halfH = rawHalfW * absSinY + rawHalfH * absCosY;

    const centerLx = state.targetWx - this.map.window.wx0;
    const centerLy = state.targetWy - this.map.window.wy0;
    const minLx = centerLx - halfW;
    const maxLx = centerLx + halfW;
    const minLy = centerLy - halfH;
    const maxLy = centerLy + halfH;

    this.billboards.updateVisibleWindow(minLx, maxLx, minLy, maxLy, state.span);
    this.terrain.setZoomSpan(state.span);

    const bucketsX = Math.ceil(this.heightfield.width / BILLBOARD_BUCKET_SIZE);
    const bucketsY = Math.ceil(this.heightfield.height / BILLBOARD_BUCKET_SIZE);
    const bx0 = Math.max(0, Math.min(bucketsX - 1, Math.floor(minLx / BILLBOARD_BUCKET_SIZE)));
    const bx1 = Math.max(0, Math.min(bucketsX - 1, Math.floor(maxLx / BILLBOARD_BUCKET_SIZE)));
    const by0 = Math.max(0, Math.min(bucketsY - 1, Math.floor(minLy / BILLBOARD_BUCKET_SIZE)));
    const by1 = Math.max(0, Math.min(bucketsY - 1, Math.floor(maxLy / BILLBOARD_BUCKET_SIZE)));
    const lodTier = state.span > 150 ? 2 : state.span > 80 ? 1 : 0;
    const billboardWindowKey = `${bx0},${bx1},${by0},${by1},${lodTier}`;

    // 2. Tight on-demand orthographic shadow frustum snapped to a coarse 16-texel light-space grid
    if (this.shadowsEnabled) {
      const baseHalfExtent = Math.round(THREE.MathUtils.clamp(state.span * 0.85 + 10, 28, 155));
      const baseTexelWorldSize = (baseHalfExtent * 2) / this.shadowMapSize;
      const snapPad = Math.ceil(baseTexelWorldSize * SHADOW_SNAP_TEXELS);
      const shadowHalfExtent = Math.min(160, baseHalfExtent + snapPad);
      const texelWorldSize = (shadowHalfExtent * 2) / this.shadowMapSize;
      const snapWorldStep = texelWorldSize * SHADOW_SNAP_TEXELS;
      const depthSnapStep = Math.max(1, snapWorldStep);

      this.rawTargetVec.set(state.targetLx, state.targetY, state.targetLz);
      const u = Math.round(this.rawTargetVec.dot(this.lightRight) / snapWorldStep) * snapWorldStep;
      const v = Math.round(this.rawTargetVec.dot(this.lightUp) / snapWorldStep) * snapWorldStep;
      const w = Math.round(this.rawTargetVec.dot(this.sunDir) / depthSnapStep) * depthSnapStep;

      this.snappedShadowTarget
        .set(0, 0, 0)
        .addScaledVector(this.lightRight, u)
        .addScaledVector(this.lightUp, v)
        .addScaledVector(this.sunDir, w);

      const snapX = this.snappedShadowTarget.x;
      const snapY = this.snappedShadowTarget.y;
      const snapZ = this.snappedShadowTarget.z;
      const shadowDirty =
        this.shadowForceDirty ||
        Math.abs(snapX - this.lastShadowSnapX) > 1e-4 ||
        Math.abs(snapY - this.lastShadowSnapY) > 1e-4 ||
        Math.abs(snapZ - this.lastShadowSnapZ) > 1e-4 ||
        shadowHalfExtent !== this.lastShadowExtent ||
        this.lastShadowQuantizedAzimuth !== this.lastSunAzimuth ||
        billboardWindowKey !== this.lastShadowBillboardWindowKey;

      if (shadowDirty) {
        this.shadowForceDirty = false;
        this.lastShadowSnapX = snapX;
        this.lastShadowSnapY = snapY;
        this.lastShadowSnapZ = snapZ;
        this.lastShadowExtent = shadowHalfExtent;
        this.lastSunAzimuth = this.lastShadowQuantizedAzimuth;
        this.lastShadowBillboardWindowKey = billboardWindowKey;

        this.sunLight.target.position.copy(this.snappedShadowTarget);
        this.sunLight.target.updateMatrixWorld();

        this.sunLight.position.copy(this.snappedShadowTarget).addScaledVector(this.sunDir, 130);

        const shadowCam = this.sunLight.shadow.camera;
        if (
          shadowCam.left !== -shadowHalfExtent ||
          shadowCam.right !== shadowHalfExtent ||
          shadowCam.top !== shadowHalfExtent ||
          shadowCam.bottom !== -shadowHalfExtent
        ) {
          shadowCam.left = -shadowHalfExtent;
          shadowCam.right = shadowHalfExtent;
          shadowCam.top = shadowHalfExtent;
          shadowCam.bottom = -shadowHalfExtent;
          shadowCam.near = 5;
          shadowCam.far = 300;
          shadowCam.updateProjectionMatrix();
        }

        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    // 3. Assign pool of 4 PointLights to the closest pointLightPositions near camera target
    const glowScale = this.currentSample.pointGlowScale;
    const pointLightMoved =
      Math.abs(state.targetLx - this.lastPointLightLx) > 0.15 ||
      Math.abs(state.targetLz - this.lastPointLightLz) > 0.15 ||
      Math.abs(glowScale - this.lastPointLightGlowScale) > 1e-3 ||
      Number.isNaN(this.lastPointLightLx);
    if (!pointLightMoved) {
      return;
    }
    this.lastPointLightLx = state.targetLx;
    this.lastPointLightLz = state.targetLz;
    this.lastPointLightGlowScale = glowScale;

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
      light.intensity = spec.intensity * this.currentSample.pointGlowScale;
      light.distance = spec.distance;
      light.position.set(spec.wx - this.map.window.wx0, spec.y, spec.wy - this.map.window.wy0);
    }
  }
}
