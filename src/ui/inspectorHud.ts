import {
  BRAMBLES_BOOKMARKS,
  type BramblesRenderStats,
  type BramblesSceneOrchestrator,
} from '../render3d/bramblesRenderer';
import { type ZoomPreset } from '../render3d/camera60';

interface TimePresetSpec {
  label: 'Dawn' | 'Noon' | 'Sunset' | 'Night';
  hours: number;
  clockHint: string;
}

const TIME_PRESETS: readonly TimePresetSpec[] = [
  { label: 'Dawn', hours: 6 + 50 / 60, clockHint: '06:50' },
  { label: 'Noon', hours: 12.0, clockHint: '12:00' },
  { label: 'Sunset', hours: 17.25, clockHint: '17:15' },
  { label: 'Night', hours: 23.5, clockHint: '23:30' },
];

const HUD_STYLES = `
.brambles-hud-root {
  position: absolute;
  inset: 12px;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  z-index: 20;
  font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  color: #efe7d3;
  user-select: none;
}
.brambles-hud-root.is-hidden {
  display: none;
}
.brambles-hud-bar {
  pointer-events: auto;
  background: linear-gradient(180deg, rgba(25, 34, 27, 0.90) 0%, rgba(18, 25, 20, 0.92) 100%);
  border: 1px solid rgba(212, 191, 142, 0.34);
  border-radius: 10px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 244, 214, 0.08);
  backdrop-filter: blur(6px);
  padding: 8px 11px;
}
.brambles-hud-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
}
.brambles-hud-title-group {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.brambles-hud-title {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #f6ecc9;
}
.brambles-hud-subtitle {
  font-size: 11px;
  color: #b8c2ad;
}
.brambles-hud-stats {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: #dfd7be;
  background: rgba(11, 16, 12, 0.62);
  border: 1px solid rgba(196, 178, 132, 0.22);
  border-radius: 6px;
  padding: 3px 8px;
  white-space: nowrap;
}
.brambles-hud-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.brambles-hud-sep {
  width: 1px;
  height: 18px;
  background: rgba(212, 191, 142, 0.22);
  margin: 0 2px;
}
.brambles-pill {
  appearance: none;
  border: 1px solid rgba(206, 187, 140, 0.30);
  background: rgba(38, 50, 40, 0.78);
  color: #ece3cc;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  padding: 5px 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}
.brambles-pill:hover {
  background: rgba(56, 73, 58, 0.92);
  border-color: rgba(232, 206, 144, 0.58);
}
.brambles-pill.is-active {
  background: linear-gradient(180deg, #d8ab4e 0%, #b5842e 100%);
  border-color: #f5d889;
  color: #181e16;
  box-shadow: 0 1px 6px rgba(216, 171, 78, 0.35);
}
.brambles-pill-compact {
  padding: 5px 6px;
  font-size: 10.5px;
}
.brambles-daynight-group,
.brambles-weather-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.brambles-pill-bolt.is-flashing {
  background: linear-gradient(180deg, #dff6ff 0%, #74c9f7 100%);
  border-color: #ffffff;
  color: #0d1c29;
  box-shadow: 0 0 12px rgba(132, 219, 255, 0.85);
}
.brambles-slider-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: rgba(14, 20, 16, 0.55);
  border: 1px solid rgba(206, 187, 140, 0.24);
  border-radius: 6px;
  padding: 3px 7px;
  font-size: 11px;
  color: #ded6bf;
}
.brambles-slider-wrap input[type="range"] {
  width: 72px;
  accent-color: #d8ab4e;
  cursor: pointer;
  margin: 0;
}
.brambles-slider-wrap input.brambles-time-slider {
  width: 82px;
}
.brambles-pitch-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  min-width: 28px;
  text-align: right;
  color: #f5dea0;
}
.brambles-time-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  min-width: 98px;
  text-align: right;
  color: #f5dea0;
  white-space: nowrap;
}
.brambles-hud-bookmarks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  max-width: 100%;
}
.brambles-bm-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #b7c2ac;
  margin-right: 3px;
}
.brambles-hint {
  font-size: 10px;
  color: #9aa892;
  margin-left: auto;
}
`;

function wrappedHourDistance(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 24) + 24) % 24);
  return Math.min(diff, 24 - diff);
}

function formatDayNightBadge(stats: BramblesRenderStats): string {
  const icon =
    stats.phaseLabel === 'Night' || stats.activeBody === 'moon'
      ? '🌙'
      : stats.phaseLabel === 'Sunset'
        ? '🌅'
        : '☀';
  const az = Math.round(stats.sunAzimuthDeg);
  const azText = az > 0 ? `+${az}°` : `${az}°`;
  return `${icon} ${stats.timeLabel} (${azText})`;
}

export class InspectorHud {
  private readonly orchestrator: BramblesSceneOrchestrator;
  private readonly root: HTMLDivElement;
  private readonly styleEl: HTMLStyleElement;
  private readonly statsEl: HTMLDivElement;
  private readonly bookmarkBtns: HTMLButtonElement[] = [];
  private readonly zoomBtns = new Map<ZoomPreset, HTMLButtonElement>();
  private readonly perspOrthoBtn: HTMLButtonElement;
  private readonly pitchSlider: HTMLInputElement;
  private readonly pitchValEl: HTMLSpanElement;
  private readonly dayNightPlayBtn: HTMLButtonElement;
  private readonly timeSlider: HTMLInputElement;
  private readonly timeValEl: HTMLSpanElement;
  private readonly timePresetBtns: Array<{ preset: TimePresetSpec; btn: HTMLButtonElement }> = [];
  private readonly clearWeatherBtn: HTMLButtonElement;
  private readonly stormWeatherBtn: HTMLButtonElement;
  private readonly snowWeatherBtn: HTMLButtonElement;
  private readonly boltBtn: HTMLButtonElement;
  private readonly celBtn: HTMLButtonElement;
  private readonly shadowsBtn: HTMLButtonElement;
  private readonly raysBtn: HTMLButtonElement;
  private readonly ringsBtn: HTMLButtonElement;

  private visible = true;

  public constructor(container: HTMLElement, orchestrator: BramblesSceneOrchestrator) {
    this.orchestrator = orchestrator;

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = HUD_STYLES;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.className = 'brambles-hud-root';

    // Top bar: Title + Controls + Stats
    const topBar = document.createElement('div');
    topBar.className = 'brambles-hud-bar brambles-hud-top';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'brambles-hud-title-group';
    const titleEl = document.createElement('span');
    titleEl.className = 'brambles-hud-title';
    titleEl.textContent = '1. The Brambles — 60° Diorama';
    const subEl = document.createElement('span');
    subEl.className = 'brambles-hud-subtitle';
    subEl.textContent =
      'WASD/Drag Pan · Wheel Zoom · Q/E Peek · R North · T Cycle · X Storm · B Snow · L Bolt · C Cel';
    titleGroup.append(titleEl, subEl);

    const controlsRow = document.createElement('div');
    controlsRow.className = 'brambles-hud-controls';

    // Zoom pills: 1x, 0.5x, 0.25x, Overview
    const zoomDefs: Array<{ preset: ZoomPreset; label: string }> = [
      { preset: '1x', label: '1×' },
      { preset: '0.5x', label: '0.5×' },
      { preset: '0.25x', label: '0.25×' },
      { preset: 'map', label: 'Overview' },
    ];
    for (let i = 0; i < zoomDefs.length; i++) {
      const z = zoomDefs[i];
      const btn = this.makePill(z.label, () => {
        this.orchestrator.setZoom(z.preset, false);
      });
      this.zoomBtns.set(z.preset, btn);
      controlsRow.appendChild(btn);
    }

    controlsRow.appendChild(this.makeSep());

    // [Persp 28° | Ortho]
    this.perspOrthoBtn = this.makePill('Persp 28° | Ortho', () => {
      const next = this.orchestrator.getStats().projection === 'persp' ? 'ortho' : 'persp';
      this.orchestrator.setProjection(next, true);
    });
    controlsRow.appendChild(this.perspOrthoBtn);

    // Pitch slider 35°-75° + [60°] reset
    const sliderWrap = document.createElement('label');
    sliderWrap.className = 'brambles-slider-wrap';
    const sliderLabel = document.createElement('span');
    sliderLabel.textContent = 'Pitch';
    this.pitchSlider = document.createElement('input');
    this.pitchSlider.type = 'range';
    this.pitchSlider.min = '35';
    this.pitchSlider.max = '75';
    this.pitchSlider.step = '0.5';
    this.pitchSlider.value = '60';
    this.pitchValEl = document.createElement('span');
    this.pitchValEl.className = 'brambles-pitch-val';
    this.pitchValEl.textContent = '60°';
    this.pitchSlider.addEventListener('input', () => {
      const deg = Number(this.pitchSlider.value);
      this.orchestrator.setPitch(deg, true, true);
    });
    const reset60Btn = this.makePill('60°', () => {
      this.orchestrator.setPitch(60, false, true);
    });
    sliderWrap.append(sliderLabel, this.pitchSlider, this.pitchValEl);

    // Day/Night Iteration Bar right beside Pitch: [⏸/▶] + Time scrubber + Dawn / Noon / Sunset / Night
    const dayNightGroup = document.createElement('div');
    dayNightGroup.className = 'brambles-daynight-group';

    this.dayNightPlayBtn = this.makePill('⏸', () => {
      this.orchestrator.setDayNightPlaying(!this.orchestrator.isDayNightPlaying());
    });
    this.dayNightPlayBtn.title = 'Play / Pause Day-Night Cycle (T)';

    const timeWrap = document.createElement('label');
    timeWrap.className = 'brambles-slider-wrap';
    timeWrap.title = 'Scrub Wind Waker 24h Day / Sunset / Moonlight Cycle (pauses auto-play)';
    const timeLabel = document.createElement('span');
    timeLabel.textContent = 'Time';
    this.timeSlider = document.createElement('input');
    this.timeSlider.type = 'range';
    this.timeSlider.className = 'brambles-time-slider';
    this.timeSlider.min = '0';
    this.timeSlider.max = '24';
    this.timeSlider.step = '0.05';
    this.timeSlider.value = '15.2';
    this.timeValEl = document.createElement('span');
    this.timeValEl.className = 'brambles-time-val';
    this.timeValEl.textContent = '☀ 15:12 (+32°)';
    this.timeSlider.addEventListener('input', () => {
      const hours = Number(this.timeSlider.value);
      this.orchestrator.setDayNightPlaying(false);
      this.orchestrator.setTimeOfDay(hours);
    });
    timeWrap.append(timeLabel, this.timeSlider, this.timeValEl);

    dayNightGroup.append(this.dayNightPlayBtn, timeWrap);

    for (let i = 0; i < TIME_PRESETS.length; i++) {
      const preset = TIME_PRESETS[i];
      const btn = this.makePill(preset.label, () => {
        this.orchestrator.setDayNightPlaying(false);
        this.orchestrator.setTimeOfDay(preset.hours);
      });
      btn.classList.add('brambles-pill-compact');
      btn.title = `Jump to ${preset.label} (${preset.clockHint})`;
      this.timePresetBtns.push({ preset, btn });
      dayNightGroup.appendChild(btn);
    }

    controlsRow.append(sliderWrap, reset60Btn, dayNightGroup);

    controlsRow.appendChild(this.makeSep());

    // Weather group: [☀ Clear] [⛈ Storm (X)] [❄ Snow (B)] [⚡ Bolt (L)]
    const weatherGroup = document.createElement('div');
    weatherGroup.className = 'brambles-weather-group';

    this.clearWeatherBtn = this.makePill('☀ Clear', () => {
      this.orchestrator.setWeather('clear', false);
    });
    this.clearWeatherBtn.title = 'Clear Skies';

    this.stormWeatherBtn = this.makePill('⛈ Storm (X)', () => {
      this.orchestrator.setWeather(
        this.orchestrator.getWeather() === 'storm' ? 'clear' : 'storm',
        false,
      );
    });
    this.stormWeatherBtn.title = 'Toggle Wind Waker Rain & Overcast Storm (X)';

    this.snowWeatherBtn = this.makePill('❄ Snow (B)', () => {
      this.orchestrator.setWeather(
        this.orchestrator.getWeather() === 'snow' ? 'clear' : 'snow',
        false,
      );
    });
    this.snowWeatherBtn.title = 'Toggle Wind Waker Snow Storm & Gouache Snowcaps (B)';

    this.boltBtn = this.makePill('⚡ Bolt (L)', () => {
      if (this.orchestrator.getWeather() !== 'storm') {
        this.orchestrator.setWeather('storm', false);
      }
      this.orchestrator.triggerLightning();
    });
    this.boltBtn.classList.add('brambles-pill-bolt');
    this.boltBtn.title = 'Trigger Immediate Lightning Strike & Thunderclap Flash (L)';

    weatherGroup.append(
      this.clearWeatherBtn,
      this.stormWeatherBtn,
      this.snowWeatherBtn,
      this.boltBtn,
    );
    controlsRow.appendChild(weatherGroup);

    controlsRow.appendChild(this.makeSep());

    // Layer toggles: [Cel (C)], [Shadows], [Rays], [Sight Rings], [Hide HUD (H)]
    this.celBtn = this.makePill('Cel (C)', () => {
      this.orchestrator.setCelShading(!this.orchestrator.getStats().celShadingEnabled);
    });
    this.celBtn.title = 'Toggle Unified Wind Waker 3D + Billboard + Water Cel Style (C)';
    this.shadowsBtn = this.makePill('Shadows', () => {
      this.orchestrator.setShadowsEnabled(!this.orchestrator.getStats().shadowsEnabled);
    });
    this.raysBtn = this.makePill('Rays', () => {
      this.orchestrator.setRaysVisible(!this.orchestrator.getStats().raysVisible);
    });
    this.ringsBtn = this.makePill('Sight Rings', () => {
      this.orchestrator.setSightRingsVisible(!this.orchestrator.getStats().sightRingsVisible);
    });
    const hideBtn = this.makePill('Hide HUD (H)', () => {
      this.setVisible(false);
    });

    controlsRow.append(this.celBtn, this.shadowsBtn, this.raysBtn, this.ringsBtn, hideBtn);

    this.statsEl = document.createElement('div');
    this.statsEl.className = 'brambles-hud-stats';
    this.statsEl.textContent = '60 FPS · 0 Calls · 0 Tris';

    topBar.append(titleGroup, controlsRow, this.statsEl);

    // Bottom bar: 10 Landmark Bookmark Pills
    const bottomBar = document.createElement('div');
    bottomBar.className = 'brambles-hud-bar brambles-hud-bookmarks';

    const bmLabel = document.createElement('span');
    bmLabel.className = 'brambles-bm-label';
    bmLabel.textContent = 'Landmarks';
    bottomBar.appendChild(bmLabel);

    for (let i = 0; i < BRAMBLES_BOOKMARKS.length; i++) {
      const bm = BRAMBLES_BOOKMARKS[i];
      const keyHint = i === 9 ? '0' : String(i + 1);
      const btn = this.makePill(`${keyHint}. ${bm.label}`, () => {
        this.orchestrator.flyToBookmark(bm.index, false);
      });
      btn.title = `Jump to ${bm.label} (${bm.wx}, ${bm.wy})`;
      this.bookmarkBtns.push(btn);
      bottomBar.appendChild(btn);
    }

    const hintEl = document.createElement('span');
    hintEl.className = 'brambles-hint';
    hintEl.textContent =
      'Press T for Day-Night · X for Storm · B for Snow · L for Lightning · C for Cel · H to toggle HUD';
    bottomBar.appendChild(hintEl);

    this.root.append(topBar, bottomBar);
    container.appendChild(this.root);

    this.orchestrator.setHooks({
      onToggleHud: () => this.setVisible(!this.visible),
      onStats: (stats) => this.syncFromStats(stats),
    });
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.classList.toggle('is-hidden', !visible);
    this.orchestrator.setHudVisibleFlag(visible);
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public dispose(): void {
    this.root.remove();
    this.styleEl.remove();
  }

  private makePill(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'brambles-pill';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makeSep(): HTMLDivElement {
    const sep = document.createElement('div');
    sep.className = 'brambles-hud-sep';
    return sep;
  }

  private syncFromStats(stats: BramblesRenderStats): void {
    this.statsEl.textContent =
      `${stats.fps} FPS · ${stats.drawCalls} Calls · ` +
      `${stats.triangles.toLocaleString()} Tris · (${Math.round(stats.targetWx)}, ${Math.round(stats.targetWy)})`;

    for (let i = 0; i < this.bookmarkBtns.length; i++) {
      this.bookmarkBtns[i].classList.toggle('is-active', i === stats.bookmarkIndex);
    }

    const presets: ZoomPreset[] = ['1x', '0.5x', '0.25x', 'map'];
    for (let i = 0; i < presets.length; i++) {
      const p = presets[i];
      const btn = this.zoomBtns.get(p);
      if (btn) {
        btn.classList.toggle('is-active', stats.zoomPreset === p);
      }
    }

    this.perspOrthoBtn.textContent =
      stats.projection === 'persp' ? 'Persp 28° · Ortho' : 'Persp 28° · [Ortho]';
    this.perspOrthoBtn.classList.toggle('is-active', stats.projection === 'ortho');

    this.pitchSlider.value = String(stats.pitchDeg);
    this.pitchValEl.textContent = `${Math.round(stats.pitchDeg)}°`;

    this.dayNightPlayBtn.textContent = stats.dayNightPlaying ? '⏸' : '▶';
    this.dayNightPlayBtn.classList.toggle('is-active', stats.dayNightPlaying);

    if (document.activeElement !== this.timeSlider) {
      this.timeSlider.value = stats.timeOfDayHours.toFixed(2);
    }
    this.timeValEl.textContent = formatDayNightBadge(stats);

    for (let i = 0; i < this.timePresetBtns.length; i++) {
      const item = this.timePresetBtns[i];
      const isNear =
        !stats.dayNightPlaying &&
        wrappedHourDistance(stats.timeOfDayHours, item.preset.hours) < 0.16;
      item.btn.classList.toggle('is-active', isNear);
    }

    this.clearWeatherBtn.classList.toggle('is-active', stats.weatherMode === 'clear');
    this.stormWeatherBtn.classList.toggle('is-active', stats.weatherMode === 'storm');
    this.snowWeatherBtn.classList.toggle('is-active', stats.weatherMode === 'snow');
    this.boltBtn.classList.toggle('is-flashing', stats.lightningFlash > 0.08);

    this.celBtn.classList.toggle('is-active', stats.celShadingEnabled);
    this.shadowsBtn.classList.toggle('is-active', stats.shadowsEnabled);
    this.raysBtn.classList.toggle('is-active', stats.raysVisible);
    this.ringsBtn.classList.toggle('is-active', stats.sightRingsVisible);
  }
}
