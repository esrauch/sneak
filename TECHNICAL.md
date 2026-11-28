# Sneak & Squeak: Technical Architecture

This document specifies the **`60°` fixed-pitch orthographic Three.js WebGL
cel-shaded renderer (`src/render3d/`)**, **greedy-meshed `32 × 32` terrain
chunks & `16 × 16` compacted billboard buckets**, **tile-grid cliff & delta
elevation rules**, **orthographic zoom camera & Grandma's Map**, and
**deterministic `60 Hz` / Puzzle Lab simulation stack** for ***Sneak & Squeak***
([`GAME.md`](GAME.md), [`OVERWORLD.md`](OVERWORLD.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md)).

---

## 1. Core Technical Decisions

1. **`60°` Fixed-Pitch Orthographic Three.js WebGL Renderer (`src/render3d/`):**
   - Renders the tile grid with a locked **`60°` pitch `OrthographicCamera`**
     (`camera60.ts`) combining **greedy-meshed 3D blocky terrain & architectural
     landmarks** (`terrainMesh.ts`, `buildings3d.ts`), **baked-normal `2.5D`
     instanced billboards** (`billboards.ts`, `48 × 48` upressed character
     sprites & gouache props), and a unified **binary 2-tone *Wind Waker* cel
     shader** (`celMaterial.ts`) with `24 h` day/night lighting (`dayNight.ts`),
     rain/snow/lightning weather (`weather.ts`), and 3-part animated water &
     waterfall shaders.
   - Gameplay remains strictly anchored to the discrete tile grid (no stored
     `0 / 1 / 2` gameplay height levels; visual terrain heights are derived
     deterministically from cliff-ribbon & ramp tiles in `terrainHeight.ts`).
2. **Headless Deterministic `60 Hz` Simulation (`src/game/`):**
   - All game state, tile queries, movement, bomb physics, Warden sensory state
     machines, water sluices, lasers, and persistence diffs run in pure
     TypeScript with **zero dependency on Three.js or the DOM**, allowing instant
     headless Vitest verification and direct parity with the discrete **Puzzle
     Lab** (`tools/puzzle-lab/`).

---

## 2. Screen Sizes, `32 × 32` Chunk Cache & Viewport Culling

### 2.1 Room & World Dimensions (Fixed Single-Screen Nooks vs. Seamless Surface & Underworld)
- **Mouse House & The Cellar (`zone: 'cellar'`):** `11 × 13` tiles
  (`176 × 208 px`, odd on both axes so doorways center at `(5, 6)`, with a
  `2`-tile perimeter leaving a `7 × 9` playable interior).
- **All `60` Nooks (`zone: 'nook'`), `The Clocktower` (`zone: 'clocktower'`,
  `1F–4F`), & Developer Proving Grounds (`zone: 'proving-grounds'`):**
  **strictly `1` fixed `22 × 26`-tile (`352 × 416 px`) screen** (`14 × 18`
  playable interior), shown whole at `1×` Play zoom with **zero camera
  scrolling**.
- **The Two `1:1` Coordinate-Registered Seamless Exploration Layers (`zone:
  'estate'` & `zone: 'underworld'`):**
  - **Surface Estate (`zone: 'estate'`):** **`22 × 28` screen-equivalents =
    `484 × 728` tiles** (`16 × 23` chunks of `32 × 32` tiles, `~490` land
    screen-equivalents).
  - **`1:1` Underworld Layer (`zone: 'underworld'`, `484 × 728` tile grid):**
    shares the **exact `(x, y)` coordinate space (`0..483, 0..727`)** and
    `16 × 23` chunk grid as the surface. Only the `~25–30` screen-equivalents
    containing carved caverns (**The Grand Cistern** + **`6` Regional Bypass
    Caves & Siphons**) allocate `512 × 512 px` chunk `RenderTexture`s; solid-
    earth chunks are skipped in `O(1)` via a sparse chunk bitmask (`0` memory
    overhead).
  - **In-Place `(x, y)` Layer Traversal & Soft-Hint Windowing:** Stepping into a
    cave mouth, wellhead, sinkhole, or blowhole at `(x, y)` transitions `zone:
    'estate' ↔ 'underworld'` at the **identical `(x, y)` world tile** (keeping
    `(camX, camY)` locked smoothly with zero disorienting coordinate jump).
    Because neighboring cave branches sit at their true `1:1` world positions on
    the shared `484 × 728` Underworld grid, a player exploring one tunnel (or
    zooming to `0.5×` Survey) can glimpse an unreached cavern, glowing **Lantern
    Root**, or rushing siphon across a narrow rock seam or chasm—and surface
    wells/grates cast `1:1` daylight shafts onto the exact `(x, y)` tiles below
    as organic soft hints!

### 2.2 Chunked Three.js Scene Architecture (`src/render3d/`)
- **Terrain (`terrainMesh.ts`):** partitions the map into frustum-culled
  **`32 × 32`-tile greedy-meshed chunks** with `1px` cel crease lines (hidden at
  Overview zoom) and **`64 × 64`-tile water sectors** (running a 3-part *Wind
  Waker* shader with near-shore surf, open-water Voronoi lace skipped within
  `3.5` tiles of shore, and 3D waterfalls). Chunks re-mesh only when a tile
  inside that chunk changes state (`brokenTiles`, `burnedTiles`, `openedDoors`,
  `frozenTiles`, `crystalColor`, or latched world drawbridges).
- **Buildings & Overlays (`buildings3d.ts`, `overlays.ts`):** static 3D blocky
  structures, zipline posts/ropes, and laser beams are merged into frustum-culled
  **`64 × 64` sector meshes** with `matrixAutoUpdate = false`.
- **Billboards & Contact Shadows (`billboards.ts`):** upright sprites, ground
  flora, and 2-tri procedural oval contact shadows are stored in **`16 × 16`-tile
  spatial buckets** compacted on demand into `InstancedMesh` buffers with zoom
  LOD (culling flora & contact shadows at Overview zoom) and coalesced UV range
  uploads for `3 Hz` ambient animations.
- **Shadows & Camera (`bramblesRenderer.ts`, `camera60.ts`):** on-demand
  orthographic shadow map (`2048 × 2048` desktop, `1024 × 1024` mobile) snapped
  to a coarse `16`-texel light-space grid to avoid per-frame redraws while
  walking, paired with a screen-aligned **follow deadzone box** (`±11%` of
  visible ground span) so small player reversals leave the camera completely
  stationary.
- On the simulation side, `WeakMap`-cached spatial indices (`RoomTileIndex`)
  pre-index switches, braziers, gates, water basins, and active chunk actors so
  each `60 Hz` `tick()` across the `484 × 728` Estate runs in `< 0.5 ms`.

---

## 3. Sprite-Based Pseudo-Elevation: *Link's Awakening* Escher Cliff Ribbons & Traversed Deltas

Matched directly to the Game Boy Color *Link's Awakening DX* (e.g. the Mabe
Village well cliff) and *Oracle of Ages / Seasons* disassembly
(`checkLinkJumpingOffCliff`, `cliffTiles.s`, `itemPassableTiles.s`):

### 3.1 No `0 / 1 / 2` Height Layer & No Closed-Contour Requirement — Cliffs Are Local Escher Ribbons
- **There is no stored `z` coordinate, no `0 / 1 / 2` per-tile elevation grid,
  and NO topological requirement that cliffs form closed contour loops.** Every
  walkable floor tile is simply a flat 2D orthographic tile.
- **Open Escher cliff ribbons vs. anchored barrier cliffs:** Because neither
  Sneak nor tiles store a global height integer `h(x, y)`, a cliff is simply a
  **local 1D directional ledge ribbon** (`ledgeS`, `ledgeE`, `ledgeW`, solid
  north rim `ledgeN`, outer/inner corners, **rounded lip end-caps
  `ledgeCapW / E / N / S`**, T-junction wall/tree anchors, and **stackable
  `1–3`-row vertical front faces `ledgeFace`**):
  1. **Open Escher Ribbons (Capped Ends):** A `1–3`-row cliff can terminate
     cleanly onto flat ground via a rounded `ledgeCap` tile—letting Sneak walk
     around the capped end on flat ground onto the top of a `3`-tile cliff face
     with zero stairs or ramps, then hop straight down its stacked front face
     (e.g. into a `1:1` well or sinkhole below, just like Mabe Village) or use
     the lip as a bomb-throwing vantage perch!
  2. **Anchored Barrier Cliffs (Route Gates):** When a puzzle or territory
     *intentionally* forbids walking around the cliff on foot, its ends simply
     anchor/T-junction into impassable features (deep water `~`, outer sea
     walls, `4 × 4` canopy trees, canyon rock, or a closed terrace loop),
     forcing an environmental updraft (`V`), `J` spring pad, `L` pillar, `m`
     mousehole, or `Blowhole`.
  - *(Edge-case invariant:* Open Escher `ledgeCap` ends are kept outside closed
    `4`-mirror **Laser** feedback loops so a continuous ray cannot circle an
    open end-cap to accumulate unbounded `Δ`.)*
- **Overhead bridges (`lower` / `upper` collision sub-layers):** Where an upper
  walkway or Spool line crosses over a lower path, stepping across the bridge
  threshold toggles Sneak's active collision sub-layer (`lower` vs. `upper`, as
  in *A Link to the Past*) to decide which walls block him and whether he draws
  above or below the span.

### 3.2 One-Way Traversal, Stacked Faces (`1–3` Rows) & Traversed Delta (`Δ`) Tracking

| Mechanism | Rule for Sneak | Rule for Bombs & Props (`elevationDelta`) |
|---|---|---|
| **Cardinal Ledge Hop (`S / E / W`) & Stacked Front Faces (`1–3` Rows)** | Pushing strictly cardinally (`N` is never hoppable) into a `ledgeS`, `ledgeE`, or `ledgeW` lip (or a `1`-tile lip gap) in its tagged drop direction triggers an immediate one-way `0.45 s` hop (`hopZ` arc over a grounded shadow) spanning the **full contiguous `1–3`-tile `ledgeFace` stack** onto the landing tile directly below (including directly into a `1:1` well/sinkhole entrance!). Pushing against any `ledgeFace` or cliff tile from its low side is blocked like a wall. | A rolling bomb that reaches a `S / E / W` cliff edge in its drop direction tips over and falls across the `1–3`-row face onto the open tile below with a short bounce (`b.z`); from the low side it rebounds off the cliff wall. |
| **Thrown / Launched Bomb & Laser Delta (`Δ`)** | — | A thrown/catapulted bomb or **Unified Laser** ray initializes **`delta = 0`** and integrates **only along its local line of flight** (never around a global loop): each cliff ribbon crossed **in the drop direction** (high → low) adds **`delta += 1`**; each cliff ribbon crossed **against the drop direction** (low → high) subtracts **`delta -= 1`**. If **`delta < 0`**, the bomb or ray hits the cliff face and rebounds/terminates! As long as `delta >= 0`, a projectile thrown from a lip sails over lower ground and lands cleanly across a gap onto an opposite ledge (`+1` off near lip, `-1` onto far lip → `delta = 0`). |
| **Ramp / Stairs (`n / s / e / w` cut into a cliff ribbon)** | Replaces a solid cliff strip with a two-way walkable slope (`rampN/S/E/W`). | Rolls grounded bombs and spheres downhill; a fast thrown bomb can climb `1` ramp tile before rolling back. |
| **Raisable Floor Pillar (`L`)** | While down, `'L'` is a flush floor tile bounded by cliff edges on its high sides; while risen (`1.2 s` travel), `'L'` becomes flush with the adjacent cliff top (bridging the cliff edge seamlessly) and acts as a solid wall to the lower floor. **Layout invariant:** `(x, y - 1)` directly north of `'L'` must be plain walkable `'.'`. | Lifts any riding bomb, crate, block, or `90°` Mirror onto the upper terrace (or intercepts an upper-terrace Laser ray when risen). |
| **Cliff-Face Mousehole (`m`)** | Empty-handed Sneak (`heldBomb === null`) enters the bottom of a cliff-face mousehole and emerges on the terrace above (`1`-way or `2`-way tunnel through a `1–3`-row cliff stack). | Blocks carried, thrown, or rolling bombs and all crates/blocks. |
| **Fixed Environmental Updrafts (`V`: `lift` & `hover`) & Spring Pads (`J`)** | Vault Sneak across an upward cliff ribbon (`low → high`) onto the terrace above (`hopZ` arc over ground shadow). **Note:** **Wind Bomb** blast-jumps Sneak horizontally across `1–2`-tile `^` gaps only and **never** climbs up a cliff! Straight **Spool lines** zip Sneak one-way down from Lookouts and high ridges. | Add **`delta += 1`** (or `delta += 2` for boosted geysers / Underworld **Blowholes**) to a launched/lifted bomb or crate so it clears an upward cliff ribbon! A `5 s` **Fire** patch on a **heat grate** creates a temporary hover updraft; **Ice** snuffs warm vents; **Rock** caps them. |

---

## 4. Orthographic Zoom Camera, Vista Triggers & Grandma's Map (`camera.ts`, `parchmentMap.ts`)

Instead of reading a stored per-tile height array, orthographic zoom range is
governed by **where Sneak stands** (standard ground vs. **Overlook** tiles vs.
**Lookout** summits):

1. **Discrete Integer Zoom Steps:**
   - **`1×` Play Zoom (`22 × 26` tiles = `352 × 416 px`):** crisp integer-scaled
     pixel art where all Nook and vignette solving happens; always available.
   - **`0.5×` Survey Zoom (`44 × 52` tiles = `2 × 2` screens):** walkable travel
     view; allowed anywhere on The Estate outside locked `22 × 26` frames.
   - **`0.25×` Wide Zoom (`88 × 104` tiles = `4 × 4` screens):** allowed when
     Sneak stands on an **Overlook / Ridge Vista** region or Lookout platform.
   - **`Map` Zoom (`'map'`, Grandma's Map):** crossfades into a warm hand-inked
     cartographic parchment layer (`parchmentMap.ts`) showing cliff-ribbon
     sketches, streams, the Ring Road, blank parchment fog for un-inked zones,
     glowing **Fast-Travel Spools (`8` nodes total: Mouse House + `▲0–▲6`
     Lookouts)**, already-discovered Nook icons, player-placed **Sewing Pins**
     (`red`, `blue`, `gold`, `green`), and Sneak's stitched **Red Thread** route
     history. **BotW Tower Rule:** climbing a biome's **Lookout (`▲0–▲6`)** inks
     only terrain, streams, and the Ring Road (never unfound Nooks, Buttons, or
     Curios), inviting players to pan at `0.25×` Wide zoom from the tower and
     place their own **Sewing Pins**.
2. **Pure Continuous Scrolling Outdoors vs. Fixed Single-Screen Indoors:**
   - **Indoors (`Nooks`, `Clocktower`, `Proving Grounds`):** fixed `22 × 26`
     viewport with zero scrolling.
   - **Outdoors (`zone: 'estate'` & `zone: 'underworld'`):** **100% continuous
     camera scrolling** across the `484 × 728` world—there are **no flip-screen
     boxes, no `22 × 26` camera locks, and no invisible boundary-reset rects**.
   - **Active Simulation Horizon & Transit Payloads:** While Three.js rendering
     culls terrain chunks, sector meshes, and `16 × 16` billboard buckets to
     `cameraViewport + 5 tiles`, headless `60 Hz`
     simulation ticks an active horizon around Sneak (`~5 × 5` `32 × 32` chunks)
     plus all live `HydrologyGraph` wavefronts, long-raycast Lasers, and moving
     **Mine Carts / Pack-Otters / Boulders**. Bombs cradled inside a moving
     **Mine Cart (`'cart'`)** or carried by a **Pack-Otter** hold their active
     field/countdown in transit until reaching a track bumper, obstruction, or
     burrow.
3. **Edge-of-Screen Beacons:**
   - Unvisited Nooks, Lookouts, and player Sewing Pins project directional
     markers onto the viewport border at Play, Survey, and Wide zoom.

---

## 5. Toybox Stealth Sensory & Warden State Machine (`world.ts`)

To make outdoor stealth feel deterministic and "clicky" on a touchscreen rather
than twitchy (`INSPIRATION.md` Part I):

- **Two-Tone Ground Sight Bands (*Shadow Tactics* grammar):**
  - **Inner Solid Band (`1–2` tiles):** immediate detection even in tall grass.
  - **Outer Striped Band (`3–5` tiles):** completely occluded by tall grass,
    canopy shadow, `Rock` blocks, `W` crates, cliff edges, or a `5 s` **Fire**
    dry-grass smoke cloud.
- **Orthogonal Acoustic Rings (*Mark of the Ninja* grammar — Plain Bombs Never Lure):**
  - **Plain `Bomb` blasts strictly break (`%`) and shove (`1` tile); they do NOT
    emit a lure ring.**
  - Visible concentric lure rings are emitted strictly by **Decoy Bomb** (`♪`,
    `5 s` continuous chatter) and **Overworld Lure Props** (**Hanging Brass
    Bell** rung by an impact, **Berry / Acorn** splashed into water, or a
    **Water Tap / Sluice**). **Sound passes through walls, hedges, and closed
    gates**, allowing Sneak to pull a Gatekeeper Warden out through its own
    locked door from the outside.
- **Generous `1.5 s` `?` Curiosity Beat & Non-Lethal `0.35 s` Shoo-Back:**
  - Entering a sight band raises a `1.5 s` `?` fill bar before `!` triggers.
  - If caught on `!`, the Warden never deals HP damage or reloads the scene—it
    simply startles/shoos Sneak back (`0.35 s` hop) to the nearest bush,
    mousehole (`m`), or vignette threshold.
- **Warden Socket & Ferry States:**
  - Every Immortal Warden has explicit displacement and socket transitions:
    e.g., when a **Shell Tortoise** is blast-nudged, **Decoy**-lured,
    **Magnet**-pulled, or frost-slid into deep water (`~`), lava, or spike
    marshes (`!`), it transitions to `state: 'ferry'`, paddling a deterministic
    back-and-forth lane as a **rideable `2 × 2` moving platform** that carries
    Sneak, crates, or ticking bombs safely across.
- **Declarative `HydrologyGraph` Wavefront (`12 tiles/s`) & Modular 4-Family
  Sprite Budget:**
  - Rather than per-tile fluid cellular automata, the Estate's **`6` Biome
    Streams → `The Clocktower Gate`** are modeled as a DAG of `~25–30` ordered
    `StreamSegment` polylines with Y-junction bypass sluices (diverting water
    *out* of a local flooded obstacle and *into* the stone Aqueduct Trunk). When
    an upstream dam opens or snow plug melts, a visual foam wavefront advances
    along the polyline at **`12 tiles/s`**, dirtying `32 × 32` chunks as tiles
    flip `; → ~`, floating Tortoises/Crates, and enabling **`~6.5 tiles/s` (`2×`
    walk speed) downstream drift-raft transit**.
  - All creatures and Automaton Bosses share **`4` modular pixel-art rigs**
    (*Tortoise Rig*, *Clockwork Carapace Rig*, *Avian Perch Rig*, *Amphibian /
    Critter Rig*) amplified by procedural 2D animation (`hopZ` arcs,
    `1.15 × 0.85` squash-and-stretch, `40 ms` hit-stop, `2`-frame white flash,
    and particle bursts).

---

## 6. Three-Tier Persistence Contract & Automated Verification

1. **Permanent (save-wide / per-chunk diffs & hydrological graph):**
   - Broken `%` walls/chocks/plugs, burned outdoor `B` brambles, unlocked `D`/`K`
     doors, latched `solvedRooms`, counterweighted **world drawbridges & iron
     latches** (preserving the strict **1-active-Rock** rule across multi-screen
     stage checkpoints), **restored Stream & Aqueduct segments**
     (`restoredStreams`: spinning Waterwheel Gates, filling downstream canals,
     and drawing live blue water lines onto **Grandma's Map** toward **The
     Clocktower Gate**), **cleared Headwater Automaton Dams**, **permanently
     tamed/socketed overworld Wardens** (e.g., a Shell Tortoise settled into a
     ferry canal or an Iron Hulk wedged into a bridge gap), inked Lookout zones,
     unlocked **Spools**, and collected Buttons (`60`) / Tunics.
2. **Zone-Visit (resets on leaving a Nook or The Clocktower):**
   - `crystalColor` (`red ↔ blue`), `magnetPolarity` (`north ↔ south`), and
     zone-wide water sluices.
3. **Room-Local Indoors & Natural Off-Screen Respawn Outdoors:**
   - **Indoors (resets on exiting a Nook or Clocktower floor):** wooden crates
     (`W`), `,` dry grass fuse lines, indoor `B` ice blocks, `Push/Metal/Mirror
     blocks`, `Iron spheres`, `Rock blocks` (`1` active max), room water levels,
     turntable angles, frost/glaze crusts, indoor Clockwork Creatures, and
     unlatched timed/ordered braziers.
   - **Outdoors on the Continuous Estate:** loose props, turntables, and active
     contraptions **persist naturally as Sneak scrolls continuously across the
     world** (never snapping back at invisible screen lines). To guarantee zero
     outdoor soft-locks, burned `,` dry grass and berries regrow after an
     off-camera cooldown, destroyed `W` crates / chocked boulders respawn at
     their home pads when far off-screen (or when ringing a local **Reset Post**
     / entering an indoor Nook), and spawning a new `Rock` block anywhere
     replaces the previous one (`1` active max).
4. **World Topology, Cliff-Ribbon & Puzzle Lab Certification (`tools/puzzle-lab/`, `tests/`):**
   - **10-Check Continuous World, Toybox Entry & Contraption Linter (`tools/biome-gen/linter.py`):**
     reads the shared `data/schemas/tiles.json` (`84` bijective tiles, including
     toybox & hydrology props `'&'` `hoist_rope`, `'N'` `drawbridge_up`, `'E'`
     `berry_bush`, `'$'` `water_tap`, `'?'` `reset_post`, `'I'` `ram_barricade`,
     `'@'` `brass_bell`, `'c'` `log_chock`, `'a'` `dry_channel`, `'S'`
     `sluice_valve`, `'q'` `raft_dock`, `'i'` `oneway_latch`, `'z'`
     `zipline_anchor`) and `data/world/estate_skeleton.json` specs (asserting
     `1:1` coordinate/name parity with `OVERWORLD.md` across `60` Nooks +
     per-Nook `allowed_bombs` crests, `6` Lookouts, `6` Dams, and `21` §2.5
     `UW-*` entrances), verifies **The Estate Ring Road** forms a `100%`
     unblocked `0`-Bomb loop and is the **only** surface crossing across the
     **raised `2+`-row inter-biome elevation ridge walls**, **bans bare `B`/`%`
     pocket doors** while physically verifying each `toybox_entry` contraption's
     causal chain directly on the tile grid (`evaluate_toybox_entry_on_tiles` —
     zero metadata `unlock_kits` shortcut), raytraces
     **initial-unsolved → solved Laser + Mirror relays** and locked Twin
     Courtyard `G` gates, validates the **Payoff-First `HydrologyGraph` DAG**,
     proves all `16` micro-puzzle Button caches via bounded `7×7` local tile ablation, and
     enforces **Check 10** (`>= 85` toybox prop tiles across `>= 10` types,
     creature-hardware Wardens including `shell_tortoise` ferries, and `>= 8`
     zero-leak outbound `'i'`/`'z'` return shortcuts).
   - **Staged Macro Solver & No-Softlock Verifier:** certifies every `22 × 26`
     Nook (`2–3` stages), outdoor toybox set-piece, Lookout climb, and
     Clocktower floor (`3–4` stages) in `< 5 s`.
