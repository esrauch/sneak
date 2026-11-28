# Sneak & Squeak: Roadmap

Implementation burn-down for ***Sneak & Squeak*** across [`GAME.md`](GAME.md),
[`TECHNICAL.md`](TECHNICAL.md), [`OVERWORLD.md`](OVERWORLD.md),
[`BIOME_AUTHORING.md`](BIOME_AUTHORING.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md),
[`TOYBOX_VIGNETTES.md`](TOYBOX_VIGNETTES.md), and
[`INSPIRATION.md`](INSPIRATION.md).

**Current goal: lock in the core mechanics.** The world generator and the
Brambles renderer are far ahead of the game itself. Nothing playable exists
yet beyond walking, rolling, and ledge hops. Every phase below is ordered so
mechanics are decided, written down once, simulated headlessly, and
play-tested in small gym maps *before* more content is authored on top of
them.

---

## Status Snapshot (`2026-11-28`)

### Built
- [x] **Scaffold:** TypeScript (strict) + Vite + Vitest + ESLint + Prettier;
      `npm run check` green (`9` test files, `53` tests).
- [x] **Biome pipeline (`tools/biome-gen/`):** declarative spec →
      deterministic generator → `10`-check linter → `data/generated/*.map.json`
      + PNG previews, for **1. The Brambles** only. Includes toybox entry
      contraptions, shortcuts, `UW-*` tunnels, beads, curios, and Warden
      markers.
- [x] **Brambles render demo (`src/render3d/`, Three.js):** `60°` fixed-pitch
      orthographic camera with follow/free-cam, greedy-meshed terrain chunks,
      blocky buildings, instanced billboards with culling, cel shading, `24 h`
      day/night, rain/snow/lightning, water and waterfall shaders, laser and
      zipline overlays.
- [x] **Movement prototype (`src/render3d/player3d.ts`):** fixed `60 Hz` step,
      walk `3.15 tiles/s`, `B = Roll` (`0.25 s` + `0.35 s` recovery), input
      buffer, corner sliding, `S/E/W` ledge hops, `J`/`V` vaults, `m`
      mouseholes, hazard shoo-back; plus touch thumbstick and inspector HUD.

### Not built
- [ ] **No game simulation layer:** `src/game/` (required by
      [`AGENTS.md`](AGENTS.md)) does not exist.
- [ ] **No game systems:** no bombs, tile state changes (break, burn, freeze),
      creatures or Wardens, inventory, Buttons, saves, or zone transitions.
- [ ] **No indoor content:** no Nooks, Cellar, Clocktower, or Puzzle Lab
      (`tools/puzzle-lab/`).
- [ ] **No other biomes:** no Central Island, Underworld, or other Outer
      Biome specs or maps.

---

## Phase 0: Reconcile the Canon (Done)

- [x] **0.1 Ratify the rendering direction.**
  - Ratified the shipped **Three.js `60°` fixed-pitch orthographic cel-shaded 3D
    + `2.5D` billboard** architecture (`src/render3d/`). Removed all PixiJS /
    "zero 3D" bans across [`GAME.md`](GAME.md), [`OVERWORLD.md`](OVERWORLD.md),
    [`TECHNICAL.md`](TECHNICAL.md), [`BIOME_AUTHORING.md`](BIOME_AUTHORING.md),
    [`README.md`](README.md), and [`AGENTS.md`](AGENTS.md), and updated
    [`TECHNICAL.md`](TECHNICAL.md) §1 & §2.2 to describe `src/render3d/`.
- [x] **0.2 Resolve conflicting or missing mechanic numbers.** Locked canon
      values (ready for `data/schemas/mechanics.json` in Phase 1):

  | Mechanic | Locked Canon Value | Updated Sources |
  |---|---|---|
  | Ice encase duration | **`3 s`** on Sneak (`Ice-Sneak`), **`8 s`** on creatures & crates | `GAME.md` §4.6, `PUZZLE_MECHANICS.md` §2.3 |
  | Self-Cryo spike slide | Up to **`6` `!` tiles**, launched only from `;` slick frost or `V` updraft | `GAME.md` §4.6, `PUZZLE_MECHANICS.md` §2.3, `linter.py` |
  | Rock over spikes | **`1`-tile** stepping stone (`1` `!` tile) | `GAME.md` §4.7, `PUZZLE_MECHANICS.md` §3, `linter.py` |
  | Wind blast-jump | Clears **`1–2` `^` pit tiles** (landing `2–3` away) in **all `4` cardinal directions** on flat ground (never up cliffs) | `GAME.md` §4.4, `PUZZLE_MECHANICS.md` §2.2, `linter.py` |
  | `,` fuse-line burn speed | **`4.0 tiles/s`** (outrunnable with `3.15 tiles/s` walk + roll) | `GAME.md` §4.2, `PUZZLE_MECHANICS.md` §2.2 |
  | Frost / glaze slide speed | **`12 tiles/s`** | `GAME.md` §4.6, `PUZZLE_MECHANICS.md` §2.2, `TOYBOX_VIGNETTES.md` V08 |
  | Warden archetypes | All **`7`** `OVERWORLD.md` §2.2 archetypes (`shell_tortoise`, `gatekeeper_beetle`, `dozing_toad`, `watcher_owl`, `charger_boar` / `iron_hulk`, `pack_otter`, `cave_crab`) | `OVERWORLD.md` §2.2, `linter.py` |
  | Warden counters | Spatial lure / smoke / displacement in gameplay; linter kit-check stays temporary until Phase 2.7 | `GAME.md` §1.3, `TECHNICAL.md` §5, `linter.py` |

- [x] **0.3 Fix doc-to-doc drift:**
  - **Nook spacing:** updated `GAME.md` and `OVERWORLD.md` from `~110–140` tiles
    to **`~45–65` tiles (median `~51` tiles, `~15–20 s`)**.
  - **Dams and streams:** updated `NOOKS_AND_DUNGEONS.md` L17–20 to **`6`
    Outdoor Headwater Automaton Dams** and **`6` Biome Streams (`Stream 1–6`)**.
  - **Collectible naming:** standardized on **Buttons only** across `GAME.md`,
    `OVERWORLD.md`, `TECHNICAL.md`, `BIOME_AUTHORING.md`, and
    `TOYBOX_VIGNETTES.md` (removed "Lost Thimbles" and "Lost Beads").
  - **Toybox catalog:** prune `TOYBOX_VIGNETTES.md` to a per-biome shortlist
    once Phase 3 gyms exist; it is a menu, not a commitment.

---

## Phase 1: One Mechanics Spec, Shared by Game and Tools

The movement rules already exist twice and are not checked against each
other: once in the Python linter's reachability search, and once in
TypeScript `player3d.ts`. Every new mechanic would widen that gap.

- [ ] **1.1 `data/schemas/mechanics.json`:** one versioned file holding every
      number from Phase 0.2:
  - movement: walk/roll/hop/vault timings, roll gap, step heights;
  - each bomb's fuse, shape, and radius;
  - ice/fire/smoke/decoy durations, frost and fuse-line speeds;
  - Rock rules, Wind jump span, Self-Cryo slide length and launch tiles;
  - Warden sight bands, lure radii, shoo-back time.
- [ ] **1.2 Load it on both sides:**
  - TypeScript reads it at build time with a typed loader.
  - `tools/biome-gen/tiles.py` reads it so the linter's search uses the same
    numbers.
  - No mechanic constant stays hard-coded in either codebase.
- [ ] **1.3 Movement parity test:** run the TypeScript sim and the Python
      reachability search over the same fixture maps (ledge lips, spikes,
      pits, `J`/`V`, `m`). Assert both agree on which tiles are reachable.
      Run it in CI via `npm run check`.

---

## Phase 2: Headless Deterministic Core (`src/game/`)

Pure TypeScript, no Three.js and no DOM, fixed `60 Hz` step, seeded RNG.
Every system ships with unit tests and at least one scripted replay test
(input log in, state hash out).

- [ ] **2.1 Move the movement sim into `src/game/`:**
  - `player3d.ts` already imports only types, so this is mostly a move.
  - Leave rendering-only pose and squash data in `render3d/`.
  - Update [`AGENTS.md`](AGENTS.md) to match.
- [ ] **2.2 World state and tile diffs:**
  - A mutable tile layer over the generated map: break `%`, burn `B`/`,`,
    freeze `~`/`;`/`|`, place/remove Rock.
  - Change events consumed by both the renderer (chunk re-mesh) and the sim.
- [ ] **2.3 Bomb handling:**
  - `A = Pull` (fuse paused, half walk speed), `B = Drop`, `A = Throw`.
  - Throws snap to the nearest orthogonal and hop `=` fences; thrown bombs
    roll with friction, rebound, and follow chutes, frost, rails, and
    currents.
  - Chain shove vs chain detonate, with the `0.35 s` fuse clamp.
  - Quick-swap.
- [ ] **2.4 The `7` bombs, one at a time, each with tests** (order follows
      unlock order):
  - **Bomb:** `+` blast; breaks `%`; shoves `P`/`W`/tortoise.
  - **Fire:** hearth patch, `,` fuse propagation, `5 s` smoke, melt.
  - **Decoy:** `5 s` lure ring, `1.5`-tile daze.
  - **Wind:** `5 s` vortex catapult, Sneak blast-jump.
  - **Magnet:** cardinal pull lines, rails, polarity.
  - **Ice:** `3 × 3` nova, freeze/frost/glaze, encase, Self-Cryo.
  - **Rock:** `1` active block, shatter, stepping stone, windbreak.
- [ ] **2.5 Creatures and Wardens:**
  - One deterministic state machine per archetype from the locked Phase 0.2
    list.
  - Two-band sight with cover occlusion; lure rings from Decoy and lure
    props (plain Bomb never lures); `1.5 s` curiosity beat; `0.35 s`
    shoo-back.
  - Displace and socket behaviours: ferry, wedge, ram.
- [ ] **2.6 Contraption primitives:** switches (`O`/`Q`/`C`), crystal
      barriers, `G` gates, drawbridge/hoist rope, `L` pillars, lasers and
      mirrors, Y-sluice and water flow, each driven by the Phase 2.2–2.5
      events.
- [ ] **2.7 Replace kit checks with real simulation in the linter.**
  - Toybox entries, ferries, and `G` gates are currently crossed by
    `solved_gate_unlocks` ("does the kit contain X").
  - Instead, give each entry kind a scripted solve that runs through
    `src/game/` and must open the barrier.
  - This turns "zero bare doors" from a layout check into a working-mechanism
    check.

---

## Phase 3: Mechanic Gyms and Lock-In

Small hand-authored maps, one per mechanic, loaded into the existing
`render3d/` view with real input. This is where numbers get tuned and then
frozen.

- [ ] **3.1 Gym loader:** `data/gyms/*.map.json` (same format as generated
      maps) plus a `?gym=` URL switch in `src/main.ts`. Each gym fits on one or
      two `1×` screens.
- [ ] **3.2 One gym per mechanic:**
  - **Traversal:** movement and roll; ledges and vaults; spikes, pits, and
    gaps.
  - **Each bomb:** throw arcs; chain reactions; Fire spread and smoke; Decoy
    lure and daze; Wind vortex and jump; Magnet rails; Ice freeze and
    Self-Cryo; Rock placement.
  - **Wardens:** sight and cover; one gym per archetype.
  - **Systems:** contraption primitives; water flow.
- [ ] **3.3 A mechanic counts as locked only when all five hold:**
  - its numbers live in `mechanics.json`;
  - the `src/game/` implementation has unit and replay tests;
  - its gym exists and has been play-tested on a phone in portrait;
  - the movement parity test covers it (if it affects reachability);
  - [`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md) describes it in the final
    form.

  | Mechanic | Spec | Sim + Tests | Gym | Phone Playtest | Parity | Locked |
  |---|:-:|:-:|:-:|:-:|:-:|:-:|
  | Walk / Roll / Corner slide | | ◐ prototype | | | | |
  | Ledge hop / Vault / Mousehole | | ◐ prototype | | | | |
  | Pull / Drop / Throw | | | | | | |
  | Bomb | | | | | | |
  | Fire Bomb + `,` fuse + smoke | | | | | | |
  | Decoy Bomb + lure props | | | | | | |
  | Wind Bomb | | | | | | |
  | Magnet Bomb + rails | | | | | | |
  | Ice Bomb + frost + Self-Cryo | | | | | | |
  | Rock Bomb | | | | | | |
  | Warden sensing & shoo-back | | | | | | |
  | Warden displace / socket roles | | | | | | |
  | Contraption primitives | | | | | | |
  | Water flow & Y-sluice | | | | | | |

- [ ] **3.4 Tunics (`4`, equip `1`):** lock only after the bombs. Each Tunic
      changes a locked number (sight radius, wind push, cold, heat), so gate
      them on the Phase 3.3 table.

---

## Phase 4: First Vertical Slice (Proves the Locked Mechanics)

One path from new game to the first Outer Biome Nook, all on locked
mechanics.

- [ ] **4.1 Zone transitions and save state:** Cellar ↔ surface ↔ Nook
      interiors; per-chunk world diffs; Buttons; satchel.
- [ ] **4.2 Puzzle Lab v0 (`tools/puzzle-lab/`):**
  - Staged solver over `src/game/` for single-screen `22 × 26` rooms.
  - Certifies the intended solve; rejects listed wrong plans; checks no
    softlock.
- [ ] **4.3 The Cellar (`4` rooms → Bomb)**, certified by Puzzle Lab.
- [ ] **4.4 One Bomb Nook (`R1` The Fire Nook)**, certified by Puzzle Lab.
- [ ] **4.5 Brambles on real mechanics:**
  - Load the generated map into `src/game/`.
  - Make `2` toybox entries and `T01`/`T02` playable end to end.
  - Have the Phase 2.7 linter verify them.

---

## Phase 5+: Content Build-Out (After Mechanics Are Locked)

Carried forward from the previous roadmap; not to start until Phase 3.3 is
fully checked.

- [ ] **5.1 The Central Island**, all `6` Bomb Nooks (`R1–R6`), and the
      Central Overlook.
- [ ] **5.2 Remaining `5` Outer Biome specs** through `tools/biome-gen/`
      (Shore, Cliffs, Quarry, Marsh, Mountain) and the Ring Road joining all
      `6`.
- [ ] **5.3 The `1:1` Underworld** (Grand Cistern + `UW-0..UW-6`).
- [ ] **5.4 All `54` Trial Nooks** (`T01–T54`) through Puzzle Lab.
- [ ] **5.5 The `6` Headwater Automaton Dams** (`★1–★6`) and the HydrologyGraph
      wavefront simulation.
- [ ] **5.6 Grandma's Map**, Lookout inking, `8` Fast-Travel Spools, Sewing
      Pins, the Red Thread.
- [ ] **5.7 The `4`-floor Clocktower finale.**
- [ ] **5.8 Full-campaign no-softlock run and phone-portrait `60 fps`
      sign-off.**

---

## Open Rendering Work (Parallel, Non-Blocking)

Rendering may continue alongside Phases 1–3 as long as it never changes
gameplay rules.

- [ ] **Shadow-caster culling:** pad by tallest sprite ÷ tan(lowest sun
      elevation) (`~13` tiles). The `16`-tile billboard buckets can drop
      edge shadows at low sun.
- [x] **Coarser shadow snapping in follow mode:** `16`-texel light-space grid
      snap + extent padding (`bramblesRenderer.ts`), plus screen-aligned follow
      deadzone box (`camera60.ts`).
- [x] **Static-group matrix freezing:** `matrixAutoUpdate = false` on `scene`,
      static container groups, and static meshes (`bramblesRenderer.ts`,
      `terrainMesh.ts`, `buildings3d.ts`, `billboards.ts`, `overlays.ts`,
      `weather.ts`).
- [ ] **Laser joints at dusk and night:** merged laser cores with opacity
      `< 1` changed draw order where joints overlap.
