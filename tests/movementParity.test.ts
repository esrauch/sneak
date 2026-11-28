import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MECHANICS } from '../src/game/mechanics';
import { Player3DController, type Player3DInput } from '../src/render3d/player3d';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import type { BramblesMapData, TileSchema } from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');

interface ParityFixture {
  name: string;
  rows: string[];
  start: [number, number];
  mustReach: Array<[number, number]>;
  mustNotReach: Array<[number, number]>;
}

const CARDINAL_DIRS: ReadonlyArray<{ dx: -1 | 0 | 1; dz: -1 | 0 | 1 }> = [
  { dx: 1, dz: 0 },
  { dx: -1, dz: 0 },
  { dx: 0, dz: 1 },
  { dx: 0, dz: -1 },
];

const PARITY_FIXTURES: readonly ParityFixture[] = [
  {
    name: 'ledge_hops_and_n_rim',
    // Top terrace (y=1..2) has S 1-row ledge hop (_ + F -> y=5), E ledge hop (] -> x=6),
    // and an unreachable N-only cliff island separated by '-' (cannot hop N).
    rows: [
      '#########',
      '#....]..#',
      '#....]..#',
      '#____]..#',
      '#FFFF]..#',
      '#.......#',
      '#-------#',
      '#.......#',
      '#########',
    ],
    start: [2, 2],
    mustReach: [
      [2, 5],
      [6, 2],
      [6, 5],
    ],
    mustNotReach: [[4, 7]],
  },
  {
    name: 'spikes_1_vs_2',
    // 1-tile '!' spike gap (x=3) is roll-crossable; 2-tile '!!' spike gap (x=6..7) is not.
    rows: ['###########', '#..!..!!..#', '#..!..!!..#', '###########'],
    start: [1, 1],
    mustReach: [[4, 1]],
    mustNotReach: [[8, 1]],
  },
  {
    name: 'pit_1_tile',
    // 1-tile '^' pit gap cannot be rolled across with 0-item kit (requires Wind Bomb).
    rows: ['#########', '#..^....#', '#..^....#', '#########'],
    start: [1, 1],
    mustReach: [[2, 1]],
    mustNotReach: [[4, 1]],
  },
  {
    name: 'upward_vault_j_and_v',
    // 'J' sits directly below a 1-row cliff (F + _) and 'V' sits directly below a 2-row cliff (F + F + _).
    rows: [
      '#########',
      '#.......#',
      '#___#___#',
      '#FFF#FFF#',
      '#J..#FFF#',
      '#...#V..#',
      '#.......#',
      '#########',
    ],
    start: [2, 5],
    mustReach: [
      [1, 1],
      [5, 1],
    ],
    mustNotReach: [],
  },
  {
    name: 'mousehole_tunnel',
    // 'm' mousehole tunnels through a 2-tile '#' wall into the east chamber (0 items).
    rows: ['#########', '#..###..#', '#..m##..#', '#..###..#', '#########'],
    start: [1, 2],
    mustReach: [[6, 2]],
    mustNotReach: [],
  },
];

function buildFixtureMap(fixture: ParityFixture): BramblesMapData {
  const h = fixture.rows.length;
  const w = fixture.rows[0]?.length ?? 0;
  return {
    format: 'sneak-biome-map-v1',
    tile_schema_version: 1,
    biome_id: fixture.name,
    title: fixture.name,
    dominant_bomb: 'fire',
    window: { wx0: 0, wy0: 0, w, h },
    default_owner: 'brambles',
    rows: [...fixture.rows],
    owner_rle: fixture.rows.map(() => [['brambles', w]]),
    trees: [],
    markers: [],
    rays: [],
    cliffs: [],
  };
}

function idleInput(): Player3DInput {
  return { right: 0, forward: 0, rollPressed: false, cameraYawRad: 0 };
}

function dirInput(dx: -1 | 0 | 1, dz: -1 | 0 | 1, rollPressed: boolean): Player3DInput {
  return { right: dx, forward: -dz, rollPressed, cameraYawRad: 0 };
}

/**
 * Computes the exact set of walkable tiles reachable by the TypeScript `Player3DController`
 * starting from `fixture.start`, by exploring cardinal walks, rolls, ledge hops, vaults,
 * and mouseholes from each reached tile center.
 */
function computeTsReachableTiles(schema: TileSchema, fixture: ParityFixture): string[] {
  const walkableChars = new Set<string>();
  for (let i = 0; i < schema.tiles.length; i++) {
    const td = schema.tiles[i];
    if (td && td.walkable) {
      walkableChars.add(td.char);
    }
  }

  const map = buildFixtureMap(fixture);
  const hf = solveBramblesHeightfield(map, schema);
  const player = new Player3DController(map, schema, hf, fixture.start[0], fixture.start[1]);

  const startKey = `${fixture.start[0]},${fixture.start[1]}`;
  const visited = new Set<string>([startKey]);
  const queue: Array<[number, number]> = [fixture.start];
  const maxPop = map.window.w * map.window.h + 4;

  for (let popped = 0; popped < maxPop && popped < queue.length; popped++) {
    const cur = queue[popped];
    if (!cur) break;
    const [cx, cz] = cur;

    for (let d = 0; d < CARDINAL_DIRS.length; d++) {
      const dir = CARDINAL_DIRS[d];
      if (!dir) continue;

      // Test both continuous walk (covers step, ledge hop, J/V vault, m mousehole) and B=Roll (covers 1-tile '!' spike)
      for (let mode = 0; mode < 2; mode++) {
        const useRoll = mode === 1;
        player.teleportToWorld(cx, cz);

        if (useRoll) {
          // Face the target direction first, then trigger roll
          player.step(1 / 60, dirInput(dir.dx, dir.dz, false));
          player.step(1 / 60, dirInput(dir.dx, dir.dz, true));
          for (let f = 0; f < 45; f++) {
            player.step(1 / 60, idleInput());
          }
        } else {
          // Hold cardinal input for ~0.55s (enough to cross >= 1 tile or trigger hop/vault/mousehole), then settle
          for (let f = 0; f < 34; f++) {
            player.step(1 / 60, dirInput(dir.dx, dir.dz, false));
            const pose = player.getPose();
            const tx = Math.floor(pose.lx);
            const tz = Math.floor(pose.lz);
            if ((tx !== cx || tz !== cz) && pose.airY < 0.01 && pose.anim !== 'hop') {
              const ch = hf.cellAt(tx, tz).char;
              if (walkableChars.has(ch)) {
                const key = `${tx},${tz}`;
                if (!visited.has(key)) {
                  visited.add(key);
                  queue.push([tx, tz]);
                }
              }
            }
          }
          for (let f = 0; f < 45; f++) {
            player.step(1 / 60, idleInput());
          }
        }

        const endPose = player.getPose();
        const ex = Math.floor(endPose.lx);
        const ez = Math.floor(endPose.lz);
        if (ex >= 0 && ex < map.window.w && ez >= 0 && ez < map.window.h) {
          const ch = hf.cellAt(ex, ez).char;
          if (walkableChars.has(ch)) {
            const key = `${ex},${ez}`;
            if (!visited.has(key)) {
              visited.add(key);
              queue.push([ex, ez]);
            }
          }
        }
      }
    }
  }

  return Array.from(visited).sort();
}

interface PythonParityOutput {
  mechanics: {
    version: number;
    walkSpeed: number;
    rollMaxGapTiles: number;
    ledgeHopMaxFaceRows: number;
    vaultMaxFaceRows: number;
    mouseholeMaxTunnelSteps: number;
    windMinPits: number;
    windMaxPits: number;
    iceSelfCryoMaxSpikeTiles: number;
    rockSpikePlugTiles: number;
    wardenInnerSightRadius: number;
    wardenDefaultOuterSightRadius: number;
  };
  results: Record<string, string[]>;
}

function runPythonReachabilityBatch(fixtures: readonly ParityFixture[]): PythonParityOutput {
  const pyScript = `
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path("tools/biome-gen").resolve()))
from tiles import MECHANICS, BiomeMap, TileVocab
from linter import bfs_reachable_for_kit

payload = json.loads(sys.stdin.read())
vocab = TileVocab(Path("data/schemas/tiles.json"))
walkable_chars = {td.char for td in vocab.tiles if td.walkable}
results = {}

for fx in payload:
    rows = fx["rows"]
    h = len(rows)
    w = len(rows[0])
    bmap = BiomeMap(
        biome_id=fx["name"],
        title=fx["name"],
        dominant_bomb="fire",
        wx0=0,
        wy0=0,
        w=w,
        h=h,
        default_owner=fx["name"],
        grid=[list(row) for row in rows],
        biome_owner=[[fx["name"]] * w for _ in range(h)],
        protected=[[False] * w for _ in range(h)],
    )
    start = (int(fx["start"][0]), int(fx["start"][1]))
    reached = bfs_reachable_for_kit(bmap, vocab, start, kit=set())
    filtered = sorted(f"{x},{y}" for (x, y) in reached if bmap.grid[y][x] in walkable_chars)
    results[fx["name"]] = filtered

print(json.dumps({
    "mechanics": {
        "version": MECHANICS.version,
        "walkSpeed": MECHANICS.walk_speed,
        "rollMaxGapTiles": MECHANICS.roll_max_gap_tiles,
        "ledgeHopMaxFaceRows": MECHANICS.ledge_hop_max_face_rows,
        "vaultMaxFaceRows": MECHANICS.vault_max_face_rows,
        "mouseholeMaxTunnelSteps": MECHANICS.mousehole_max_tunnel_steps,
        "windMinPits": MECHANICS.wind_blast_jump_min_pits,
        "windMaxPits": MECHANICS.wind_blast_jump_max_pits,
        "iceSelfCryoMaxSpikeTiles": MECHANICS.ice_self_cryo_max_spike_tiles,
        "rockSpikePlugTiles": MECHANICS.rock_spike_plug_tiles,
        "wardenInnerSightRadius": MECHANICS.warden_inner_sight_radius,
        "wardenDefaultOuterSightRadius": MECHANICS.warden_default_outer_sight_radius,
    },
    "results": results,
}))
`;

  const raw = execFileSync('python3', ['-c', pyScript], {
    cwd: ROOT_DIR,
    input: JSON.stringify(fixtures),
    encoding: 'utf8',
    timeout: 15_000,
  });
  return JSON.parse(raw) as PythonParityOutput;
}

describe('Phase 1 Shared Mechanics Spec & TS <-> Python Movement Parity', () => {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const pyOut = runPythonReachabilityBatch(PARITY_FIXTURES);

  it('loads identical mechanic constants from data/schemas/mechanics.json in TS and Python', () => {
    expect(pyOut.mechanics.version).toBe(MECHANICS.version);
    expect(pyOut.mechanics.walkSpeed).toBe(MECHANICS.movement.walkSpeedTilesPerSec);
    expect(pyOut.mechanics.rollMaxGapTiles).toBe(MECHANICS.movement.rollMaxGapTiles);
    expect(pyOut.mechanics.ledgeHopMaxFaceRows).toBe(MECHANICS.movement.ledgeHopMaxFaceRows);
    expect(pyOut.mechanics.vaultMaxFaceRows).toBe(MECHANICS.movement.vaultMaxFaceRows);
    expect(pyOut.mechanics.mouseholeMaxTunnelSteps).toBe(
      MECHANICS.movement.mouseholeMaxTunnelSteps,
    );
    expect(pyOut.mechanics.windMinPits).toBe(MECHANICS.bombs.kit.wind.blastJumpMinPits);
    expect(pyOut.mechanics.windMaxPits).toBe(MECHANICS.bombs.kit.wind.blastJumpMaxPits);
    expect(pyOut.mechanics.iceSelfCryoMaxSpikeTiles).toBe(
      MECHANICS.bombs.kit.ice.selfCryoMaxSpikeTiles,
    );
    expect(pyOut.mechanics.rockSpikePlugTiles).toBe(MECHANICS.bombs.kit.rock.spikePlugTiles);
    expect(pyOut.mechanics.wardenInnerSightRadius).toBe(MECHANICS.wardens.innerSightRadiusTiles);
    expect(pyOut.mechanics.wardenDefaultOuterSightRadius).toBe(
      MECHANICS.wardens.defaultOuterSightRadiusTiles,
    );
  });

  for (let i = 0; i < PARITY_FIXTURES.length; i++) {
    const fixture = PARITY_FIXTURES[i];
    if (!fixture) continue;

    it(`agrees 100% on reachable tiles for fixture '${fixture.name}'`, () => {
      const tsReached = computeTsReachableTiles(schema, fixture);
      const pyReached = pyOut.results[fixture.name] ?? [];

      expect(tsReached).toEqual(pyReached);

      const reachedSet = new Set(tsReached);
      for (let m = 0; m < fixture.mustReach.length; m++) {
        const pt = fixture.mustReach[m];
        if (!pt) continue;
        expect(reachedSet.has(`${pt[0]},${pt[1]}`)).toBe(true);
      }
      for (let m = 0; m < fixture.mustNotReach.length; m++) {
        const pt = fixture.mustNotReach[m];
        if (!pt) continue;
        expect(reachedSet.has(`${pt[0]},${pt[1]}`)).toBe(false);
      }
    });
  }
});
