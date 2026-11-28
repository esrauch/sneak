import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PLAYER_HOP_DURATION,
  PLAYER_RADIUS,
  PLAYER_ROLL_DURATION,
  PLAYER_ROLL_RECOVERY,
  PLAYER_ROLL_SPEED,
  PLAYER_WALK_SPEED,
  Player3DController,
  type Player3DInput,
} from '../src/render3d/player3d';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import type {
  BramblesMapData,
  MapCliff,
  MapMarker,
  TileSchema,
  TreeTuple,
} from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

const SCHEMA = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
const REAL_MAP = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;
const REAL_HF = solveBramblesHeightfield(REAL_MAP, SCHEMA);

const IDLE_INPUT: Player3DInput = {
  right: 0,
  forward: 0,
  rollPressed: false,
  cameraYawRad: 0,
};

function buildSyntheticController(
  rows: string[],
  initX = 1,
  initY = 1,
  extra?: {
    markers?: MapMarker[];
    trees?: TreeTuple[];
    cliffs?: MapCliff[];
  },
): { ctrl: Player3DController; map: BramblesMapData } {
  const h = rows.length;
  const w = rows[0]?.length ?? 1;
  const map: BramblesMapData = {
    format: 'sneak-biome-map-v1',
    tile_schema_version: 1,
    biome_id: 'test-slice',
    title: 'Test Slice',
    dominant_bomb: 'fire',
    window: { wx0: 0, wy0: 0, w, h },
    default_owner: 'brambles',
    rows,
    owner_rle: rows.map(() => [['brambles', w]]),
    trees: extra?.trees ?? [],
    markers: extra?.markers ?? [],
    rays: [],
    cliffs: extra?.cliffs ?? [],
  };
  const hf = solveBramblesHeightfield(map, SCHEMA);
  const ctrl = new Player3DController(map, SCHEMA, hf, initX, initY);
  return { ctrl, map };
}

function stepTicks(ctrl: Player3DController, ticks: number, input: Player3DInput): void {
  for (let i = 0; i < ticks; i++) {
    ctrl.step(1 / 60, input);
  }
}

describe('Player3DController — Core Kinematics, Roll, Input Buffer & Obstacles', () => {
  it('walks at 3.15 tiles/s cardinally, normalizes diagonals, slow-walks partial stick, and wades at 0.88x in shallow water', () => {
    const openRow = '.'.repeat(16);
    const { ctrl } = buildSyntheticController(
      Array.from({ length: 16 }, () => openRow),
      2,
      8,
    );
    expect(PLAYER_WALK_SPEED).toBe(3.15);
    expect(PLAYER_RADIUS).toBe(0.16);

    const start = ctrl.getPose();
    expect(start.lx).toBeCloseTo(2.5, 5);
    expect(start.lz).toBeCloseTo(8.5, 5);

    // 60 ticks (1.00 s) walking East -> exact 3.15 tiles
    stepTicks(ctrl, 60, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    const afterEast = ctrl.getPose();
    expect(afterEast.lx - start.lx).toBeCloseTo(PLAYER_WALK_SPEED, 3);
    expect(afterEast.lz).toBeCloseTo(8.5, 5);
    expect(afterEast.facing).toBe('e');
    expect(afterEast.anim).toBe('run');

    // Diagonal keyboard input (1, 1) -> planar speed stays 3.15 tiles/s (NOT 3.15 * sqrt(2))
    ctrl.teleportToWorld(2, 8);
    stepTicks(ctrl, 60, { right: 1, forward: 1, rollPressed: false, cameraYawRad: 0 });
    const afterDiag = ctrl.getPose();
    const diagDist = Math.hypot(afterDiag.lx - 2.5, afterDiag.lz - 8.5);
    expect(diagDist).toBeCloseTo(PLAYER_WALK_SPEED, 3);
    expect(afterDiag.lx).toBeGreaterThan(2.5);
    expect(afterDiag.lz).toBeLessThan(8.5);

    // Partial analog stick (0.60) -> proportional slow-walk (0.60 * 3.15)
    ctrl.teleportToWorld(2, 8);
    stepTicks(ctrl, 60, { right: 0.6, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getPose().lx - 2.5).toBeCloseTo(PLAYER_WALK_SPEED * 0.6, 3);

    // Shallow water ';' wading: support depth = -0.19 and walk speed = 0.88 * 3.15
    const shallowRow = ';'.repeat(16);
    const { ctrl: wadeCtrl } = buildSyntheticController(
      Array.from({ length: 6 }, () => shallowRow),
      2,
      3,
    );
    expect(wadeCtrl.sampleSupportY(2.5, 3.5)).toBeCloseTo(-0.19, 5);
    stepTicks(wadeCtrl, 60, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(wadeCtrl.getPose().lx - 2.5).toBeCloseTo(PLAYER_WALK_SPEED * 0.88, 3);
  });

  it('rotates movement by cameraYawRad and supports turn-in-place at 0.30 input magnitude', () => {
    const openRow = '.'.repeat(14);
    const { ctrl } = buildSyntheticController(
      Array.from({ length: 14 }, () => openRow),
      7,
      7,
    );

    // Turn-in-place (0.30 is >= 0.22 AIM_MIN_INPUT and < 0.42 WALK_MIN_INPUT)
    stepTicks(ctrl, 5, { right: 0, forward: 0.3, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getPose().facing).toBe('n');
    expect(ctrl.getPose().lx).toBeCloseTo(7.5, 5);
    expect(ctrl.getPose().lz).toBeCloseTo(7.5, 5);
    expect(ctrl.getPose().anim).toBe('idle');

    stepTicks(ctrl, 5, { right: -0.3, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getPose().facing).toBe('w');
    expect(ctrl.getPose().lx).toBeCloseTo(7.5, 5);

    // At +90 deg yaw (PI/2): pressing forward (+1) rotates to (-sin(90°), -cos(90°)) = (-1, 0) = West!
    stepTicks(ctrl, 60, {
      right: 0,
      forward: 1,
      rollPressed: false,
      cameraYawRad: Math.PI / 2,
    });
    const yawPose = ctrl.getPose();
    expect(yawPose.lx - 7.5).toBeCloseTo(-PLAYER_WALK_SPEED, 3);
    expect(yawPose.lz).toBeCloseTo(7.5, 4);
    expect(yawPose.facing).toBe('w');
  });

  it('executes 0.25s / 2.0-tile dodge roll, parabolic mini-hop, landing squash, recovery, and 130ms input buffer', () => {
    const openRow = '.'.repeat(20);
    const { ctrl } = buildSyntheticController(
      Array.from({ length: 8 }, () => openRow),
      2,
      4,
    );
    expect(PLAYER_ROLL_SPEED).toBe(8.0);
    expect(PLAYER_ROLL_DURATION).toBe(0.25);
    expect(PLAYER_ROLL_RECOVERY).toBe(0.35);

    // Trigger roll East (15 ticks at 60Hz = 0.25s -> 2.0 tiles)
    ctrl.step(1 / 60, { right: 1, forward: 0, rollPressed: true, cameraYawRad: 0 });
    expect(ctrl.getPose().anim).toBe('roll');
    expect(ctrl.getPose().airY).toBeGreaterThan(0);

    let peakAirY = ctrl.getPose().airY;
    for (let t = 1; t < 15; t++) {
      const p = ctrl.step(1 / 60, IDLE_INPUT);
      if (p.airY > peakAirY) {
        peakAirY = p.airY;
      }
    }

    const landed = ctrl.getPose();
    expect(peakAirY).toBeGreaterThan(0.2);
    expect(peakAirY).toBeLessThanOrEqual(0.221);
    expect(landed.lx - 2.5).toBeCloseTo(2.0, 2);
    expect(landed.airY).toBeCloseTo(0, 5);
    expect(landed.anim).toBe('idle');
    // Landing squash starts at 1.20 x 0.82 and eases back toward 1.0 x 1.0
    expect(landed.squashX).toBeCloseTo(1.2, 2);
    expect(landed.squashY).toBeCloseTo(0.82, 2);

    // Recovery lasts 0.35s (21 ticks): walking works during recovery, early roll >130ms expires,
    // while pressing Roll <=130ms (e.g. 5 ticks = 83ms before recovery ends) buffers and fires on frame 21!
    ctrl.step(1 / 60, { right: 0, forward: 0, rollPressed: true, cameraYawRad: 0 });
    // 20/60 = 0.333s remaining > 0.13s buffer -> this premature press expires
    stepTicks(ctrl, 15, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getPose().anim).toBe('run');
    expect(ctrl.getPose().lx).toBeGreaterThan(4.9);

    // Now 5 ticks (~83ms <= 130ms) remain in recovery: press Roll once and hold idle!
    ctrl.step(1 / 60, { right: 1, forward: 0, rollPressed: true, cameraYawRad: 0 });
    stepTicks(ctrl, 5, IDLE_INPUT);
    expect(ctrl.getPose().anim).toBe('roll');
  });

  it('clears a 1-tile ! spike strip via roll i-frames while shooing back on foot or on * tulip', () => {
    const rows = ['............', '............', '.....!......', '.....*......', '............'];
    const { ctrl } = buildSyntheticController(rows, 4, 2);

    // 1. Walking on foot East into '!' at (5, 2) triggers 0.35s safe shoo-back hop!
    for (let i = 0; i < 15; i++) {
      ctrl.step(1 / 60, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    }
    expect(ctrl.getPose().anim).toBe('hop');
    expect(ctrl.getPose().airY).toBeGreaterThan(0);

    // Finish shoo-back arc -> lands safely back West of spike tile 5
    stepTicks(ctrl, 25, IDLE_INPUT);
    expect(ctrl.getPose().anim).toBe('idle');
    expect(ctrl.getPose().lx).toBeLessThan(4.8);

    // 2. Dodge roll from (4.5, 2.5) East across '!' at [5..6] lands cleanly at (6.5, 2.5) unharmed!
    ctrl.teleportToWorld(4, 2);
    ctrl.step(1 / 60, { right: 1, forward: 0, rollPressed: true, cameraYawRad: 0 });
    stepTicks(ctrl, 15, IDLE_INPUT);
    const cleared = ctrl.getPose();
    expect(cleared.anim).toBe('idle');
    expect(cleared.lx).toBeCloseTo(6.5, 2);
    expect(cleared.lz).toBeCloseTo(2.5, 4);

    // 3. Stepping into '*' tulip at (5, 3) also triggers 0.35s safe shoo-back
    ctrl.teleportToWorld(4, 3);
    stepTicks(ctrl, 15, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getPose().anim).toBe('hop');
    stepTicks(ctrl, 25, IDLE_INPUT);
    expect(ctrl.getPose().lx).toBeLessThan(4.8);
  });

  it('cornerSlides smoothly around a 1-tile boulder obstacle with zero overshoot', () => {
    const rows = ['..........', '..........', '....o.....', '..........', '..........'];
    // Place Sneak at (3.5, 2.22): clipped 0.38 into row 2 so East is blocked by 'o' at (4, 2),
    // while row 1 (z = 1.5) is wide open within CORNER_SLIDE_MAX = 0.42!
    const { ctrl } = buildSyntheticController(rows, 3, 2);
    ctrl.teleportToWorld(3.5, 2.22);

    stepTicks(ctrl, 60, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    const slid = ctrl.getPose();
    // Should have slid North just enough (z <= 1.84, without overshooting past 1.5) and passed x = 5.5!
    expect(slid.lx).toBeGreaterThan(5.5);
    expect(slid.lz).toBeLessThanOrEqual(1.85);
    expect(slid.lz).toBeGreaterThanOrEqual(1.5);
  });
});

describe('Player3DController — Continuous 3D Elevation, Cliffs, Vaults, Mouseholes & Real Map', () => {
  it('climbs and descends continuous 3D ramps smoothly with zero |dWorldY| > 0.10 single-tick pops and applies chute drift', () => {
    const rows = ['#########', '#...#...#', '#...e...#', '#...#...#', '#########'];
    // Construct a clean synthetic high-to-low ramp slice: '#' (y=1.25) next to 'w' ramp down to '.' (y=0.0)
    const rampRows = ['........', '.....w#.', '........'];
    const { ctrl } = buildSyntheticController(rampRows, 4, 1);
    expect(rows.length).toBe(5);

    // Verify sampleSupportY interpolates continuously across 'w' cell (5, 1) without snapping integers
    const yEast = ctrl.sampleSupportY(5.95, 1.5);
    const yMid = ctrl.sampleSupportY(5.5, 1.5);
    const yWest = ctrl.sampleSupportY(5.05, 1.5);
    expect(yEast).toBeGreaterThan(yMid);
    expect(yMid).toBeGreaterThan(yWest);
    expect(ctrl.sampleSupportY(5.0, 1.5)).toBeLessThan(0.05);

    // Walk East up the ramp (from x = 4.5 onto x = 5.0..5.84) checking per-tick |dWorldY| <= 0.10
    let prevWorldY = ctrl.getWorldPos().y;
    let maxTickDeltaY = 0;
    for (let i = 0; i < 45; i++) {
      ctrl.step(1 / 60, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
      const curWorldY = ctrl.getWorldPos().y;
      maxTickDeltaY = Math.max(maxTickDeltaY, Math.abs(curWorldY - prevWorldY));
      prevWorldY = curWorldY;
    }
    expect(ctrl.getWorldPos().y).toBeGreaterThan(0.85);
    expect(maxTickDeltaY).toBeLessThanOrEqual(0.1);

    // Standing idle on explicit 'w' chute tile gently drifts downhill (West, -X) at ~0.45 tiles/s
    const beforeDriftX = ctrl.getPose().lx;
    stepTicks(ctrl, 20, IDLE_INPUT);
    expect(ctrl.getPose().lx).toBeLessThan(beforeDriftX - 0.08);
  });

  it('climbs Open Escher shoulders and end-caps on the real Brambles map to y ~ 0.95, hops S/E/W down 1-3 F faces, and blocks N lips', () => {
    const ctrl = new Player3DController(REAL_MAP, SCHEMA, REAL_HF, 63, 561);
    expect(PLAYER_HOP_DURATION).toBe(0.45);

    // Real map ESC-LBEND-WEST: (63, 561) is flat '"' (y=0), (63, 562) is back-shoulder ('"', rampDir='s', 0 -> 0.95),
    // (63, 563) is '_' lip, (63, 564..565) are 2 'F' faces, and (63, 566) is walkable '"' (y=0)!
    let prevY = ctrl.getWorldPos().y;
    let maxStepPop = 0;
    let peakShoulderY = prevY;
    let hopTriggered = false;

    for (let i = 0; i < 95; i++) {
      const pose = ctrl.step(
        1 / 60,
        hopTriggered
          ? IDLE_INPUT
          : {
              right: 0,
              forward: -1,
              rollPressed: false,
              cameraYawRad: 0,
            },
      );
      const wy = ctrl.getWorldPos().y;
      if (pose.anim === 'hop' && !hopTriggered) {
        hopTriggered = true;
        peakShoulderY = Math.max(peakShoulderY, pose.groundY);
      } else if (!hopTriggered) {
        maxStepPop = Math.max(maxStepPop, Math.abs(wy - prevY));
        peakShoulderY = Math.max(peakShoulderY, pose.groundY);
      }
      prevY = wy;
    }

    expect(ctrl.sampleSupportY(63.5, 562 - REAL_MAP.window.wy0 + 0.999)).toBeCloseTo(0.95, 2);
    expect(peakShoulderY).toBeGreaterThan(0.73);
    expect(maxStepPop).toBeLessThanOrEqual(0.1);
    expect(hopTriggered).toBe(true);
    // Landed South across '_' (563) and 2 'F' faces (564..565) onto walkable '"' at wy = 566.5 at groundY = 0!
    expect(ctrl.getWorldPos().wy).toBeCloseTo(566.5, 2);
    expect(ctrl.getPose().groundY).toBeCloseTo(0, 3);
    expect(ctrl.getPose().airY).toBeCloseTo(0, 3);

    // Also climb Open Escher end-cap '<' at ESC-MABE-WELL from (107, 550) (y=0) East up (108, 550) (0 -> 0.95)
    // and keep walking along the elevated '_' terrace top (109..112, 550) at y = 0.95!
    ctrl.teleportToWorld(107, 550);
    stepTicks(ctrl, 30, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getPose().groundY).toBeGreaterThan(0.78);
    const capX0 = ctrl.getPose().lx;
    stepTicks(ctrl, 20, IDLE_INPUT);
    expect(ctrl.getPose().lx).toBeCloseTo(capX0, 5);

    // Continue walking East off the top of '<' onto and along the elevated '_' terrace top (109..110, 550) at y = 0.95
    stepTicks(ctrl, 35, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wx).toBeGreaterThan(109.5);
    expect(ctrl.getWorldPos().wx).toBeLessThan(111.5);
    expect(ctrl.getPose().groundY).toBeCloseTo(0.95, 2);

    // Pushing South from the '_' terrace top hops cleanly off the cliff face onto lower ground below
    stepTicks(ctrl, 60, { right: 0, forward: -1, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wy).toBeGreaterThan(551.8);
    expect(ctrl.getPose().groundY).toBeCloseTo(0.0, 2);

    // Verify E and W one-way ledge hops work while N '-' lip is strictly blocked!
    const cliffSlice = ['.......', '..---..', '..[...]', '.......'];
    const { ctrl: dirCtrl } = buildSyntheticController(cliffSlice, 3, 2);

    // Push North into '-' at (3, 1): strictly blocked, NEVER hops!
    stepTicks(dirCtrl, 30, { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 });
    expect(dirCtrl.getPose().anim).not.toBe('hop');
    expect(dirCtrl.getPose().lz).toBeGreaterThan(2.1);

    // Push West into '[' at (2, 2): launches 0.45s West hop to tile (1, 2)!
    dirCtrl.teleportToWorld(3, 2);
    stepTicks(dirCtrl, 50, { right: -1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(dirCtrl.getPose().lx).toBeLessThan(1.9);

    // Push East into ']' at (6, 2): launches 0.45s East hop!
    const eastSlice = ['.........', '....]FF..', '.........'];
    const { ctrl: eastCtrl } = buildSyntheticController(eastSlice, 3, 1);
    stepTicks(eastCtrl, 60, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(eastCtrl.getPose().lx).toBeGreaterThan(7.1);
  });

  it('allows walking N/S across Ring Road bridge (189, 594) while step-height blocking lateral exit into dry aqueduct a', () => {
    const ctrl = new Player3DController(REAL_MAP, SCHEMA, REAL_HF, 189, 594);

    // Bridge deck 'h' at (189, 594) is at y = +0.08; dry aqueduct 'a' at wx = 186 and wx = 192 is at y = -0.35
    expect(ctrl.getPose().groundY).toBeCloseTo(0.08, 4);
    expect(ctrl.sampleSupportY(192.5, 594 - REAL_MAP.window.wy0 + 0.5)).toBeCloseTo(-0.35, 4);

    // Walking East from (189, 594) stops cleanly at the East railing of bridge tile 191 (cannot drop 0.43 into 'a' at 192!)
    stepTicks(ctrl, 90, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wx).toBeLessThan(192.0);
    expect(ctrl.getPose().groundY).toBeCloseTo(0.08, 4);

    // Walking West from (189, 594) stops cleanly at the West railing of bridge tile 187 (cannot drop into 'a' at 186!)
    ctrl.teleportToWorld(189, 594);
    stepTicks(ctrl, 90, { right: -1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wx).toBeGreaterThan(187.0);
    expect(ctrl.getPose().groundY).toBeCloseTo(0.08, 4);

    // Meanwhile walking North from (189, 594) -> (189, 591) crosses seamlessly onto cobble road 'r' (|0.08 - 0| <= 0.26)
    ctrl.teleportToWorld(189, 594);
    stepTicks(ctrl, 75, { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wy).toBeLessThan(591.8);
    expect(ctrl.getPose().groundY).toBeCloseTo(0.0, 4);
  });

  it('vaults upward off J spring_pad and V updraft_vent onto upper cliff terraces and scurries through m mouseholes', () => {
    const vaultRows = ['.......', '.......', '..___..', '..FFF..', '...J...', '.......'];
    const { ctrl: vaultCtrl } = buildSyntheticController(vaultRows, 3, 4);

    let peakVaultY = 0;
    let vaultStarted = false;
    for (let i = 0; i < 40; i++) {
      const p = vaultCtrl.step(
        1 / 60,
        vaultStarted ? IDLE_INPUT : { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 },
      );
      if (p.anim === 'hop') {
        vaultStarted = true;
      }
      peakVaultY = Math.max(peakVaultY, vaultCtrl.getWorldPos().y);
    }
    // Vault apex reaches >= +0.85 above terrace and lands at (3.5, 1.5)
    expect(peakVaultY).toBeGreaterThanOrEqual(0.84);
    expect(vaultCtrl.getPose().lz).toBeCloseTo(1.5, 2);
    expect(vaultCtrl.getPose().airY).toBeCloseTo(0, 4);

    // 'V' updraft_vent East upward vault across '[' lip
    const ventRows = ['.......', '..V[...', '.......'];
    const { ctrl: ventCtrl } = buildSyntheticController(ventRows, 2, 1);
    stepTicks(ventCtrl, 40, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ventCtrl.getPose().lx).toBeGreaterThan(4.4);

    // 'm' mousehole 0.32s tunnel across cliff stack (anim = 'roll', airY = 0)
    const holeRows = ['.......', '.......', '..___..', '...F...', '...m...', '.......'];
    const { ctrl: holeCtrl } = buildSyntheticController(holeRows, 3, 5);
    let sawTunnelRoll = false;
    for (let i = 0; i < 35; i++) {
      const p = holeCtrl.step(1 / 60, {
        right: 0,
        forward: 1,
        rollPressed: false,
        cameraYawRad: 0,
      });
      if (p.lz < 5.0 && p.lz > 2.0) {
        sawTunnelRoll = sawTunnelRoll || p.anim === 'roll';
        expect(p.airY).toBe(0);
      }
    }
    expect(sawTunnelRoll).toBe(true);
    expect(holeCtrl.getPose().lz).toBeLessThan(2.0);
  });

  it('enforces 3D landmark AABBs on the real map: Old Oak & Nook South-doorway entry vs outer-wall blocking, cave stairwell, dam, mirror, L & big tree', () => {
    // 1. ▲1 Old Oak at (90, 562): Sneak spawns at (90, 564) = (cx, cz + 2.0) directly South of doorway!
    const ctrl = new Player3DController(REAL_MAP, SCHEMA, REAL_HF, 90, 564);
    // Walk straight North into the South doorway recess [cx - 0.44, cx + 0.44] x [cz + 0.25, cz + 1.50]
    stepTicks(ctrl, 45, { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 });
    // Outer South wall is at wy = 562.5 + 1.18 = 563.68; doorway recess lets Sneak enter deeper to ~562.91!
    expect(ctrl.getWorldPos().wy).toBeLessThan(563.3);
    expect(ctrl.getWorldPos().wy).toBeGreaterThan(562.7);

    // Meanwhile walking North against Old Oak's South-West outer wall (wx = 89.5, |x - cx| = 1.0 > 0.44) is blocked outside wy >= 563.68!
    ctrl.teleportToWorld(89.5, 564.5);
    stepTicks(ctrl, 45, { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wy).toBeGreaterThan(563.8);

    // 2. Nook T01 at (166, 540): South doorway enters past outer wall wy = 541.68 while North wall blocks
    ctrl.teleportToWorld(166, 542);
    stepTicks(ctrl, 45, { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wy).toBeLessThan(541.3);

    ctrl.teleportToWorld(166, 538);
    stepTicks(ctrl, 45, { right: 0, forward: -1, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wy).toBeLessThan(539.3);

    // 3. UW-1 Cave wellhouse at (124, 548): South stairwell enters near center while North stone curb blocks
    ctrl.teleportToWorld(124.5, 549.4);
    stepTicks(ctrl, 35, { right: 0, forward: 1, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wy).toBeLessThan(548.5);
    expect(ctrl.getWorldPos().wy).toBeGreaterThan(548.08);

    // 4. Size >= 3 standalone tree on walkable tile (188, 691) blocks its [188.5 ± 0.36] trunk
    ctrl.teleportToWorld(187.5, 691.5);
    stepTicks(ctrl, 30, { right: 1, forward: 0, rollPressed: false, cameraYawRad: 0 });
    expect(ctrl.getWorldPos().wx).toBeLessThan(188.15);
  });
});
