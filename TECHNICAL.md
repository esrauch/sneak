# Sneak & Squeak: Technical Architecture

This document specifies the **pure-2D orthographic sprite-based PixiJS WebGL
renderer**, **`32 × 32`-tile chunked G-buffer cache**, **sprite-Zelda fake
elevation engine**, **height-capped orthographic camera & Grandma's Map**, and
**deterministic `60 Hz` / Puzzle Lab simulation stack** for ***Sneak & Squeak***
([`GAME.md`](GAME.md), [`OVERWORLD.md`](OVERWORLD.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md)).

---

## 1. Core Technical Decisions

1. **Pure 2D Orthographic Sprite-Based Rendering on PixiJS WebGL:**
   - **Zero 3D meshes, zero 2.5D billboard sprites, zero camera tilt, and zero
     Three.js.**
   - Every terrain tile (`16 × 16 px`), multi-tile landmark (`2 × 2` braziers/
     stairs, `4 × 4` canopy trees), character sprite (**Sneak**, **Grandma**,
     **Squeak**), bomb, contraption, and Immortal Warden is rendered in a
     strictly orthographic 2D pixel grid on **PixiJS WebGL**.
   - A custom WebGL post-processing / lighting pass combines crisp `15`-bit
     `RGB555` Game Boy Color pixel art (`1px` ink outlines, `4` colours per
     `8 × 8` BG quarter-tile, `5–6` colours + transparent per OBJ sprite) with a
     per-pixel auxiliary **G-buffer** (normal vectors, material reflectivity/
     water masks, emissive masks, and derived elevation height) for normal-
     mapped point lights, directional & height-aware contact shadows, water
     mirror reflections, and emissive-only bloom.
2. **Headless Deterministic `60 Hz` Simulation (`src/game/`):**
   - All game state, tile queries, movement, bomb physics, Warden sensory state
     machines, water sluices, lasers, and persistence diffs run in pure
     TypeScript with **zero dependency on PixiJS or the DOM**, allowing instant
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
    containing carved caverns (**The Grand Cistern** + **`8` Regional Bypass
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

### 2.2 `32 × 32`-Tile Chunked PixiJS Cache (`chunkedGbc.ts` + `hdView.ts`)
- The `484 × 728`-tile Estate partitions into **`16 × 23` chunks of `32 × 32`
  tiles** (`512 × 512 px` per chunk).
- Each chunk bakes its static terrain **albedo** and auxiliary **G-buffer**
  lazily with a **`1–2`-tile border halo** so `8 × 8` blob autotiling and
  derived sprite-Zelda cliff edges join seamlessly across chunk boundaries.
- Cached chunk textures are **dirty-invalidated only when a tile inside that
  chunk changes state** (`brokenTiles`, `burnedTiles`, `openedDoors`,
  `frozenTiles`, `crystalColor`, or latched world drawbridges).
- Dynamic actors (Sneak, live bombs, rolling logs, Immortal Wardens, sight
  bands, acoustic rings, canopy crowns, point lights, and shadow casters) are
  culled to the camera's visible tile rectangle (`+2`-tile margin), keeping
  Play, Survey, and Wide zoom rendering under `< 2 ms/frame` at `60 fps` on
  mobile GPUs.
- On the simulation side, `WeakMap`-cached spatial indices (`RoomTileIndex`)
  pre-index switches, braziers, gates, water basins, and active chunk actors so
  each `60 Hz` `tick()` across the `484 × 728` Estate runs in `< 0.5 ms`.

---

## 3. Sprite-Based Pseudo-Elevation: One-Way Ledges & Traversed Deltas

Matched directly to the Game Boy Color *Oracle of Ages / Seasons* disassembly
(`checkLinkJumpingOffCliff`, `cliffTiles.s`, `itemPassableTiles.s`) and *Link's
Awakening DX*:

### 3.1 No `0 / 1 / 2` Height Layer — Elevation Is Purely Directional Ledge Tiles
- **There is no stored `z` coordinate and no `0 / 1 / 2` per-tile elevation
  grid.** Every walkable floor tile is just a flat 2D orthographic tile.
- **One-way cliff rings:** A raised terrace is simply enclosed by a ring of
  **directional cliff-edge tiles** (`ledgeS`, `ledgeE`, `ledgeW`, solid north
  rim `ledgeN`, outer/inner corners, and `2`-tile tall front faces
  `ledgeFaceLower`). Each cliff tile is solid from its low side and tagged with
  the **one cardinal direction** it can be hopped off (`S`, `E`, or `W`).
- **Overhead bridges (`lower` / `upper` collision sub-layers):** Where an upper
  walkway or Spool line crosses over a lower path, stepping across the bridge
  threshold toggles Sneak's active collision sub-layer (`lower` vs. `upper`, as
  in *A Link to the Past*) to decide which walls block him and whether he draws
  above or below the span.

### 3.2 One-Way Traversal & Traversed Delta (`Δ`) Tracking for Thrown Bombs

| Mechanism | Rule for Sneak | Rule for Bombs & Props (`elevationDelta`) |
|---|---|---|
| **Cardinal Ledge Hop (`S / E / W`)** | Pushing strictly cardinally (`N` is never hoppable) into a `ledgeS`, `ledgeE`, or `ledgeW` tile in its tagged drop direction triggers an immediate one-way `0.45 s` hop (`hopZ` peaking at `12 px` in screen-space `Y` over a grounded shadow) across the solid cliff strip onto the first open tile. Pushing against a cliff tile from its low side is blocked like a wall. | A rolling bomb that reaches a `S / E / W` cliff edge in its drop direction tips over and falls onto the open tile below with a short bounce (`b.z`); from the low side it rebounds off the cliff wall. |
| **Thrown / Launched Bomb Delta (`Δ`)** | — | A thrown or catapulted bomb initializes **`delta = 0`**. Each cliff-edge tile it crosses **in the drop direction** (high → low) adds **`delta += 1`**; each cliff-edge tile it crosses **against the drop direction** (low → high) subtracts **`delta -= 1`**. If **`delta < 0`**, the bomb hits the cliff face and rebounds! As long as `delta >= 0`, a bomb thrown from a ledge sails over lower ground and can even land across a narrow gap onto an opposite ledge of equal height (`+1` off near ledge, `-1` onto far ledge → `delta = 0`). |
| **Ramp / Stairs (`n / s / e / w` cut into a cliff ring)** | Replaces a solid cliff-edge tile with a two-way walkable slope (`rampN/S/E/W`). | Rolls grounded bombs and spheres downhill; a fast thrown bomb can climb `1` ramp tile before rolling back. |
| **Raisable Floor Pillar (`L`)** | While down, `'L'` is a flush floor tile bounded by cliff edges on its high sides; while risen (`1.2 s` travel), `'L'` becomes flush with the adjacent cliff top (bridging the cliff edge seamlessly) and acts as a solid wall to the lower floor. **Layout invariant:** `(x, y - 1)` directly north of `'L'` must be plain walkable `'.'`. | Lifts any riding bomb, crate, block, or `90°` Mirror onto the upper terrace (or intercepts an upper-terrace Laser ray when risen). |
| **Cliff-Face Mousehole (`m`)** | Empty-handed Sneak (`heldBomb === null`) enters the bottom of a cliff-face mousehole and emerges on the terrace above (`1`-way or `2`-way tunnel through the cliff tiles). | Blocks carried, thrown, or rolling bombs and all crates/blocks. |
| **Fixed Local Updrafts (`lift` & `hover`), Spring Pads (`J`) & Wind Jumps** | Vault Sneak across an upward cliff-edge tile (`low → high`) onto the terrace above (`hopZ` arc over ground shadow). Straight **Spool lines** zip Sneak one-way down from Lookouts and high ridges. | Add **`delta += 1`** to a launched/lifted bomb or crate so it clears `1` upward cliff-edge tile onto the terrace above! A `5 s` **Fire** patch on a **heat grate** creates a temporary hover updraft; **Ice** snuffs warm vents; **Rock** caps them. |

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
     cartographic parchment layer (`parchmentMap.ts`) showing contour cliff
     rings, streams, landmark sketches, blank parchment fog for un-inked zones,
     glowing **Spools** (`60` Nooks + `8` Lookouts), player-placed **Sewing
     Pins** (`red`, `blue`, `gold`, `green`), and Sneak's stitched **Red
     Thread** route history. Unlocked per zone by climbing that zone's **Lookout
     (`▲1–▲8`)** and viewable any time for already-inked zones.
2. **Outdoor `22 × 26` Soft-Locked Puzzle Frames:**
   - Stepping into an `OutdoorPuzzleFrameSpec` (`22 × 26` rect) eases `(camX,
     camY)` and zoom (`~0.25 s`) to frame that `22 × 26` box at `1×` Play zoom
     so the whole contraption reads on one screen. Stepping out restores free
     zoom and resets frame-local props cleanly.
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
  - Rather than per-tile fluid cellular automata, the Estate's **`8` Streams →
    `4` Great Aqueducts** are modeled as a DAG of `~25–30` ordered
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
     latches** (preserving the strict **1-active-Rock** rule), **restored
     Stream & Aqueduct segments** (`restoredStreams`: spinning Waterwheel Gates,
     filling downstream canals, and drawing live blue water lines onto
     **Grandma's Map** toward **The Clocktower Gate**), **cleared Headwater
     Automaton Dams**, **permanently tamed/socketed overworld Wardens** (e.g., a
     Shell Tortoise settled into a ferry canal or an Iron Hulk wedged into a
     bridge gap), inked Lookout zones, unlocked **Spools**, and collected
     Buttons (`60`) / Tunics.
2. **Zone-Visit (resets on leaving a Nook or Major Dungeon):**
   - `crystalColor` (`red ↔ blue`), `magnetPolarity` (`north ↔ south`), and
     dungeon-wide water sluices.
3. **Room-Local & Frame-Local (resets on exiting a Nook/Dungeon room OR stepping
   out of an Outdoor `22 × 26` Puzzle Frame):**
   - Wooden crates (`W`), `,` dry grass fuse lines, indoor `B` ice blocks,
     `Push blocks`, `Metal blocks`, `Iron spheres`, `Mirror blocks`, `Rock
     blocks` (`1` active max), room-local water levels, turntable angles, frozen
     water/frost/lava crusts, frosted crates, indoor Clockwork Creature
     positions, and unlatched timed/ordered braziers.
4. **Puzzle Lab & No-Softlock Certification (`tools/puzzle-lab/`, `tests/`):**
   - Every `22 × 26` Nook (`2–3` stages), Outdoor Puzzle Frame, Lookout climb,
     and Major Dungeon room (`3–5` stages) is certified by the staged macro
     solver (`< 5 s` per room), intent critic (replaying intended stages,
     verifying tempting wrong plans fail, enforcing walk-out safety and floor
     rune legibility, and measuring the naive-solver insight gap against the
     `[P]` / `[S]` / `[O]` matrix in `PUZZLE_MECHANICS.md`), and exhaustive BFS
     no-key-softlock verifier.
