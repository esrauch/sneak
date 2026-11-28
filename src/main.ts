import {
  BRAMBLES_BOOKMARKS,
  type BookmarkSpec,
  type BramblesRenderStats,
  BramblesSceneOrchestrator,
  type WeatherMode,
} from './render3d/bramblesRenderer';
import { type ProjectionMode, type ZoomPreset } from './render3d/camera60';
import { InspectorHud } from './ui/inspectorHud';

export interface BramblesWindowApi {
  readonly bookmarks: readonly BookmarkSpec[];
  jumpToBookmark(idx: number): BookmarkSpec | null;
  setZoom(z: ZoomPreset | 'overview' | number): void;
  setProjection(mode: ProjectionMode): void;
  setPitch(deg: number): void;
  setTimeOfDay(hours: number): void;
  getTimeOfDay(): number;
  setDayNightPlaying(playing: boolean): void;
  isDayNightPlaying(): boolean;
  setWeather(mode: WeatherMode, instant?: boolean): void;
  getWeather(): WeatherMode;
  triggerLightning(): void;
  setSunAzimuth(deg: number): void;
  getSunAzimuth(): number;
  setHudVisible(visible: boolean): void;
  setCelShading(enabled: boolean): void;
  setShadowsEnabled(enabled: boolean): void;
  setRaysVisible(visible: boolean): void;
  setSightRingsVisible(visible: boolean): void;
  getStats(): BramblesRenderStats;
}

declare global {
  interface Window {
    __bramblesApp?: BramblesWindowApi;
  }
}

async function boot(): Promise<void> {
  const appEl = document.getElementById('app');
  if (!appEl) {
    throw new Error('Missing #app mount container');
  }

  const loadingEl = document.createElement('div');
  loadingEl.style.cssText =
    'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
    'color:#e8dfc4;font-size:14px;letter-spacing:0.04em;background:#121914;z-index:30;';
  loadingEl.textContent = 'Building 1. The Brambles (60° Diorama)...';
  appEl.appendChild(loadingEl);

  try {
    const orchestrator = await BramblesSceneOrchestrator.create(appEl);
    const hud = new InspectorHud(appEl, orchestrator);
    loadingEl.remove();

    window.__bramblesApp = {
      bookmarks: BRAMBLES_BOOKMARKS,
      jumpToBookmark: (idx: number) => orchestrator.flyToBookmark(idx, true),
      setZoom: (z: ZoomPreset | 'overview' | number) => orchestrator.setZoom(z, true),
      setProjection: (mode: ProjectionMode) => orchestrator.setProjection(mode, true),
      setPitch: (deg: number) => orchestrator.setPitch(deg, false, true),
      setTimeOfDay: (hours: number) => orchestrator.setTimeOfDay(hours),
      getTimeOfDay: () => orchestrator.getTimeOfDay(),
      setDayNightPlaying: (playing: boolean) => orchestrator.setDayNightPlaying(playing),
      isDayNightPlaying: () => orchestrator.isDayNightPlaying(),
      setWeather: (mode: WeatherMode, instant = false) => orchestrator.setWeather(mode, instant),
      getWeather: () => orchestrator.getWeather(),
      triggerLightning: () => orchestrator.triggerLightning(),
      setSunAzimuth: (deg: number) => orchestrator.setSunAzimuth(deg),
      getSunAzimuth: () => orchestrator.getSunAzimuth(),
      setHudVisible: (visible: boolean) => {
        hud.setVisible(visible);
        orchestrator.renderOnce();
      },
      setCelShading: (enabled: boolean) => orchestrator.setCelShading(enabled),
      setShadowsEnabled: (enabled: boolean) => orchestrator.setShadowsEnabled(enabled),
      setRaysVisible: (visible: boolean) => orchestrator.setRaysVisible(visible),
      setSightRingsVisible: (visible: boolean) => orchestrator.setSightRingsVisible(visible),
      getStats: () => orchestrator.getStats(),
    };

    let lastTimeMs = performance.now();
    const animate = (nowMs: number): void => {
      const dtSec = Math.max(0, Math.min(0.1, (nowMs - lastTimeMs) * 0.001));
      lastTimeMs = nowMs;
      orchestrator.tickFrame(dtSec);
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    loadingEl.style.color = '#ff9c8a';
    loadingEl.textContent = `Failed to initialize Brambles 3D renderer: ${message}`;
    console.error(err);
  }
}

void boot();
