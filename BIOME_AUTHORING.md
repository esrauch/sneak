# Biome Authoring Plan: Continuous World Composition & Multi-Viewport Contraptions

This document specifies how individual biomes on the **continuous-scrolling
`484 × 728` Surface Estate** (`zone: 'estate'`) and **`1:1` Underworld**
(`zone: 'underworld'`) are authored, stitched together seamlessly, and wired
with **large-scale (`40–100+` tile / `2–8` viewport) puzzle contraptions**
using the primitives in [`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md),
[`OVERWORLD.md`](OVERWORLD.md), and [`TECHNICAL.md`](TECHNICAL.md).

---

## 1. Core Premise: Continuous Scrolling Outdoors vs. Fixed `22 × 26` Indoors

- **Indoors (`60` Nooks + `4` Clocktower Floors):** strictly `1` fixed
  `22 × 26`-tile room (`14 × 18` interior) with zero camera scrolling and clean
  room-reset on doorway exit.
- **Outdoors (`484 × 728` Surface + `1:1` Underworld):** **100% continuous
  camera scrolling** rendered via `32 × 32` chunks (`16 × 23` grid) with **zero
  flip-screens, zero camera-snap boxes, and zero invisible room-boundary reset
  tripwires**.
- **`22 × 26` Is an Authoring Ruler, Not a Room Wall:** On the overworld map,
  each `22 × 26` grid square represents **one `1×` Play viewport** (`44 × 52` =
  `2 × 2` viewports at **`0.5×` Survey zoom**; `88 × 104` = `4 × 4` viewports at
  **`0.25×` Wide zoom**). Each Outer Biome spans `~75–90` viewport-equivalents
  (`~8 × 10` ruler squares).

---

## 2. Three-Scale Authoring Hierarchy (`L3 → L2 → L1`)

Painting a raw `176 × 234`-tile biome bitmap all at once blurs sightlines and
breaks causal routing; authoring isolated `22 × 26` boxes prevents mechanisms
from spanning across space. Instead, every biome is authored top-down across
three composable scales in shared world `(x, y)` coordinates:

### Scale L3 — Biome Skeleton, Raised Ridge Borders & Arterial Corridors (`~176 × 234` Tiles)
Authored first in continuous world `(x, y)` across the entire biome (loaded from
declarative JSON specs in `data/world/estate_skeleton.json` and
`data/biomes/<biome>.spec.json`):
1. **Hard-Split Elevation Ridge Perimeters (`Up From Both Sides`):**
   - **Hard rule:** On the Surface (`zone: 'estate'`), **the ONLY walkable
     traversal between biomes is The Estate Ring Road (plus The Central Island's
     `5` Feeder Ramps/Bridges onto the Ring Road)**.
   - Rather than relying on `Ice`-freezable `~` deep water or bottomless black
     voids, every inter-biome boundary is a **raised `2+`-row elevation ridge
     spine standing UP from both sides** (un-climbable `2–3`-row cliff faces
     facing outward into both adjacent biomes with a solid ridge crest between
     them, impenetrable even with all `7` Bombs and `4` Tunics!).
   - **Authoring payoff:** Adjacent biomes are completely decoupled along their
     perimeters except at: (a) the narrow `3–4`-tile **Ring Road pass**, (b)
     non-walkable stone aqueduct culverts, and (c) the **`3` Zero-Note-Taking
     Cross-Border Twin Nook Courtyards (`T08 ↔ T15`, `T19 ↔ T36`, `T46 ↔ T43`)**,
     where a `2+`-row sunken dry divide blocks climbing out on either side while
     each bank fires *its own biome's dominant mechanic* across the divide!
2. **The Unblocked Estate Ring Road (`3–4` tiles wide) & Roadside Lookout Plaza
   (`▲1–▲6`):** Locks the zero-puzzle cobblestone loop, border passes, culvert
   bridges, and tower sightlines so players can freely traverse the whole island
   first.
3. **Hydrological Backbone (`★1–★6 → Y-Sluices → Aqueduct Trunk → Clocktower
   Latch`):** Places the biome's **Headwater Automaton Dam (`★`)**, forked
   local-vs-trunk Y-junction sluices, and `6.5 tiles/s` downstream raft canals.
4. **Intra-Biome Anchored Barriers, Nooks & `1:1` Portals:** Places internal
   barriers that gate off-road progression inside the biome, plus exact `(x, y)`
   coordinates for the **`9` Trial Nooks (`Txx`)** and **`1:1` Underworld
   portals/skylights (`UW-*`)**.

### Scale L2 — Large-Scale Multi-Viewport Contraptions (`40–100+` Tiles / `2–8` Viewports)
Stamped second across `2–8` ruler squares of continuous terrain:
- Each biome gets **`2–3` signature multi-viewport contraptions** (`40–100+`
  tiles long) leading into its **`★` Headwater Automaton Dam**, where the
  **source, transmission line, and payoff span multiple `1×` viewports**.
- Every L2 contraption is laid out against the zoom rulers so:
  - `2 × 2`-viewport (`44 × 52`-tile) sub-chains read **whole on one screen at
    `0.5×` Survey zoom** anywhere on foot.
  - `3 × 4`-viewport (`88 × 104`-tile) regional machines read **whole on one
    screen at `0.25×` Wide zoom** from the biome's roadside **Lookout (`▲`)** or
    an adjacent ridge **Overlook**.

### Scale L1 — Viewport-Ruler Detailing, *Link's Awakening* Escher Cliffs & Living-World Density
Authored last at `1×` (`22 × 26`) resolution across individual patches:
1. ***Link's Awakening* Open Escher Cliff Ribbons (Zero Closed-Contour Law):**
   - Because tiles store **no `0 / 1 / 2` height integer** and projectiles/rays
     integrate `Δ` **only along their local line of flight** (`TECHNICAL.md`
     §3.1), **cliffs do NOT need to form closed contour loops**.
   - **Open Escher Ribbons (`ledgeCapW / E / N / S`):** A `1–3`-row cliff face
     (`ledgeFace` stack) can rise locally inside `1–2` viewports and terminate
     cleanly onto flat ground via rounded lip end-caps—giving Sneak walk-around
     access to the top with zero stairs, dramatic `1–3`-row one-way drops
     (including straight into `1:1` Underworld wells/sinkholes like Mabe
     Village's well), and bomb-throw vantage lips without wasting horizontal
     tile budget on return cliff rings!
   - **Anchored Barrier Cliffs:** Ends T-junction into deep water (`~`), outer
     sea walls, `4 × 4` canopy trees, or rock walls **only** when a puzzle
     intentionally forbids walking around on foot (forcing an environmental
     updraft `V`, `J` spring pad, `L` pillar, `m` cliff mousehole, or
     `Blowhole`—since `Wind Bomb` never climbs cliffs).
2. **Per-Biome Pacing, Curiosity & Shortcut Budget (Zero-Trash-Mob Density):**
   - **Subtle Toybox Blend:** Classic Zelda stone/wood/water terrain punctuated
     by iconic oversized props (*Buttons, Spools, Brass Bells, Toy Boat Wreck,
     Curios*).
   - **Punctuated Warden Pockets (`~25–30%` of Off-Road Area):** `70%+` of
     off-road woods/trails remain peaceful *BotW*-style exploration; **Immortal
     Wardens** guard specific courtyards, bridges, ruins, and `★` Dam approaches.
   - **30-Second Curiosity Layer per Biome:**
     - **`~16` `5-Second` Button Micro-Puzzles** (`1` every `~4–5` viewports:
       pebble rings, weathervanes, unlit lamps, buried tin caps, lily rings;
       single currency: **Buttons only**).
     - **`2–3` Instant-Haul Mouse-House Curio Trophies** tucked behind quirky
       off-road vignettes.
     - **`1–2` Shy "Blupee" Golden Dormice** (`Decoy Bomb` charms them into
       scampering toward an unfound Hidden Nook), **blast-shakable `4 × 4`
       trees/bushes** dropping Acorn/Berry lures, ambient `8 × 8` **"Tell"
       sparrows/frogs** on `%` seams and solid lily pads, **"Squeak Was Here"**
       visual gags, and **spatial audio / horizon plumes** (`2–3` viewports
       range).
   - **Hard Tunic Pocket (`4` Biomes Only, Never `★` Dams):** In **Brambles,
     Cliffs, Marsh, and Mountain**, exactly `1` extreme sub-pocket / Hidden Nook
     is hard-gated by that biome's stitchable Tunic (`GAME.md` §4.8); **Shore**
     and **Quarry** have `0` Tunic gates, and **`★1–★6` Dams are never
     Tunic-gated**.
   - **World-Knitting Shortcuts (`Only 8 Fast-Travel Spools` Globally):** Since
     Map Fast-Travel exists strictly at **Mouse House + `▲0–▲6` Lookouts**,
     every Nook exit and `2–4`-viewport off-road excursion kicks open a
     permanent physical shortcut (one-way **Spool Zip-Line `z`**, inside-barred
     **One-Way Latch Gatehouse `i`**, or `m` mousehole) back to the **Ring
     Road** or **`6.5 tiles/s` Aqueduct** (`q` Raft Dock).
   - **Toybox Area-Entry Contraptions (Zero Bare `B`/`%` Pocket Doors; `1` Clear
     Solve Is Enough):** Because Sneak enters Act 2 with all `7` Bombs, major
     off-road pockets are **never** gated by bare `1`-step `B` bramble or `%`
     cracked doors on the road. Each pocket entrance stamps **`1` clear multi-prop
     Toybox Entry Contraption** (`rope_drawbridge` with `&`/`N`/`,`/`=`,
     `felled_log_ravine` with `c`/`l`/`g`/`^`, `tidy_gatekeeper_yard` with
     `G`/`=`/`T`/`@`, `tortoise_ferry_crossing` with `shell_tortoise`/`M`/`E`,
     `charger_ram_barricade` with `I`/`charger_boar`/`@`, `creek_sluice_ford`
     with `$`/`c`/`W`, or `wind_vane_lift_bridge` with `Y`/`&`), supplemented by
     glade-wide **Toybox Prop Clusters** (`E` berry bushes, `@` bells, `?` reset
     posts, `$` water taps, `c` chocked logs, `W` crates, `M` mag-rails).
   - **Reusable Approach Vignettes:** Off-road Nook yards and canyon
     throats compose data-driven templates (`courtyard_ring_lock`,
     `smoke_perch_choke`, `ravine_log_bowl`, and `1×`-zoom `canopy_labyrinth`
     hedge mazes), while each Nook doorway declares its `allowed_bombs` crest in
     `estate_skeleton.json`.
   - **Payoff-First Dry Aqueducts:** Downstream of each biome's `'S'` Y-sluice,
     the main aqueduct trunk starts as dry stonework (`'a'` `dry_channel` + dry
     `'q'` `raft_dock`) while initial headwater flow pools into a local obstacle
     sink until the `★` Headwater Dam is solved.
3. **Patch Seam Contracts (`EdgePort` Continuity):**
   - Wherever modular terrain patches meet during authoring, declared seam ports
     (`road`, `stream`, `cliff`, `rail`, `pipe`, `laser`, `fuse`) must align to
     the exact world `(x, y)` tile and `ledgeFace` stack height.

---

## 3. Scaling Our Designed Primitives Beyond One Viewport (`7` Transmission Media)

All multi-viewport puzzles are built strictly from our existing **7-Bomb Kit**
and environmental primitives—never from invisible off-screen teleporter wires:

| Cross-Territory Medium | Span (`Tiles` / `Viewports`) | How Existing Primitives Compose Across Continuous Space | Primary Biome Showcase |
|---|:-:|---|---|
| **1. Hydrology & Drift-Raft Wavefronts** (`\|` Waterfall, `%` Plug, Y-Sluice, `1–4` Current, Drift-Rafts, `W` Crates, `Shell Tortoise`) | `60–160` tiles (`3–8` viewports) | Diverting/freezing an upstream source sends a **`12 tiles/s` foam wavefront** downstream—simultaneously grounding drifting rafts into a permanent bridge `40` tiles away, draining a submerged `1:1` cave siphon (`T45*`), and spinning a downstream Waterwheel Gate while feeding the Aqueduct Trunk. | **All `6` Biomes** *(Flagship: **5. The Marsh**)* |
| **2. Unified Laser + Mirror & Periscope Relays** (`Laser`, `1 × 1` Turntable Mirrors, `L` Pillars, `,` `5 s` Smoke Screens) | `45–90` tiles (`2–4` viewports) | A sunbeam/kiln **Laser** travels continuously across `3–4` viewports (tracking local cliff `Δ`). Scout the full beam path at `0.25×` Wide from **`▲1` Old Oak**, raise an `L` mirror periscope mid-forest, and ignite downwind `,` leaf litter so its `5 s` smoke cloud blinds a Perched Owl *and* shutters the beam while pushing a `W` crate across! | **1. The Brambles** & **6. The Mountain** |
| **3. `'t'` Mine-Cart Viaducts & `3 × 3` Roundhouses** (`'t'` Track, `3 × 3` Floor Dial, `'cart'`, `Magnet / Bomb / Fire` payload, `M` Mag-Rails, `Iron Hulks`) | `50–110` tiles (`2–5` viewports + `UW-4`) | Rotating a `3 × 3` Roundhouse and loading a **Magnet Bomb** into a **Mine Cart** sends a **mobile magnetic puller** rolling across a `3`-viewport viaduct (and through `UW-4` underground)—dragging **Iron Hulk Wardens** into `1`-tile bridge trenches and pulling iron aqueduct spans into their sockets! | **4. The Quarry** *(+ `UW-4`)* |
| **4. Warden Territory & Courier Relays** (`Decoy Bomb`, `Brass Bells`, `Pack-Otters`, `Tidy Gatekeepers`, `Dozing Toads`) | `40–70` tiles (`2–3` viewports) | Cracking a pond culvert washes a **Dozing Toad** `45` tiles downstream onto a steam cap; **Pack-Otters** snatch a live bomb or iron key across a `=` fence and sprint down a `2`-viewport creek trail to their den; **Brass Bell** relays march a **Gatekeeper Beetle** along a boardwalk, shoving `W` crates over `'g'` grates. | **2. The Shore** |
| **5. Canyon Gust Lanes, Sail Rafts & `1:1` Blowholes** (`Gust Lanes`, `Wind Vanes`, Downwind Embers, Sail Rafts, `Rock` Mooring, `UW-3` Blowhole) | `45–90` tiles (`2–4` viewports + `UW-3`) | Continuous gorge gales sail rafts across wide coves until pinned against a custom **Rock** mooring block `50` tiles downstream; downwind embers jump chasms; uncapping **`UW-3` `(112, 148)`** fires a `Δ += 2` **Blowhole** column straight up onto the high Cliffs parapet! | **3. The Cliffs** *(+ `UW-3`)* |
| **6. Linked Boiler-Pipe Geysers & Curling Chutes** (`Steam Geysers` + visible surface/flue pipes, `Rock` Caps, `;` Frost / Glazed Slag curling) | `40–75` tiles (`2–3` viewports + `UW-6`) | Visible brass steam pipes link `3` vents across `60` tiles: capping Vent 1 with a boulder/Dozing Salamander and Vent 2 with your `1` active **Rock** block concentrates boiler pressure into Vent 3's cliff-climbing `lift` column! Freezing long `;` channels lets frosted `W` crates or **`Ice-Sneak`** curl across `'g'` grates and viewports. | **6. The Mountain** & **5. The Marsh** |
| **7. `1:1` Surface ↔ Underworld Vertical Coupling** (`Skylights`, `Wells`, `Waterfalls`, `Lantern Roots`, `Light-Shy Cave Crabs`) | `2` layers × `40–70` tiles | Opening a surface grate or freezing a surface waterfall at `(x, y)` drops daylight or drains water at the **identical `(x, y)` tile** in `zone: 'underworld'`, herding **Cave Crabs** onto buttons or exposing cross-chasm paths first glimpsed via `1:1` soft-hint windowing. | **`UW-0..UW-6`** |

---

## 4. Simulation & UX Rules for Continuous Multi-Viewport Contraptions

To make `40–100+`-tile contraptions feel effortless and unbreakable on a phone
screen without flip-screen hacks, four engine & UX rules govern the overworld:

1. **Continuous Persistence + Permanent Stage Latches (`1`-Active-Rock Safe):**
   - Because the Estate scrolls continuously, loose props (`W` crates, Mirror
     blocks, turntable angles, displaced Wardens, and your `1` active `Rock`
     block) **never reset as you walk `50–100` tiles across a contraption**.
   - Multi-stage outdoor chains convert intermediate milestones into **Permanent
     World Diffs** (dropped counterweight drawbridges, socketed Iron Hulks,
     floated Tortoise ferries, opened Y-sluices) so you **never** need two
     active `Rock` blocks at once.
   - **Zero-Softlock Recovery Without Invisible Tripwires:** Burned `,` dry
     grass and berries regrow after an off-camera cooldown, and destroyed/stuck
     `W` crates or chocked boulders respawn at their home pads only when far
     off-screen (or immediately if Sneak rings a local **Reset Post** or enters
     an indoor Nook).
2. **Latched Transit Payloads (Solving the `2–3 s` Fuse vs. `80`-Tile Run):**
   - A `60–90`-tile **Mine-Cart** or **Pack-Otter** run at `~6.5 tiles/s` takes
     `9–14 s`—longer than a standalone bomb's indoor fuse.
   - **Simulation rule:** While a bomb sits cradled inside a moving **Mine Cart
     (`'cart'`)** or carried by a **Pack-Otter**, its active field (e.g.
     continuous **Magnet** pull or **Fire** brazier glow) stays **latched on in
     transit**, and its terminal detonation countdown only resumes upon hitting
     a track bumper, obstruction, or burrow!
3. **Decoupled Render Culling vs. Active Simulation Horizon:**
   - Three.js WebGL rendering (`src/render3d/`) culls terrain chunks, sector
     meshes, and `16 × 16` instanced billboard buckets to `cameraViewport + 5
     tiles` (`60 fps` on mobile GPUs).
   - Headless `60 Hz` simulation ticks an **active `~5 × 5`-chunk (`160 × 160`
     tile) horizon around Sneak** *plus* all live `HydrologyGraph` wavefronts,
     long-raycast **Unified Lasers**, and moving **Mine Carts / Boulders /
     Pack-Otters**—so off-camera chain reactions always finish deterministically
     whether you chase them or wait at the payoff.
4. **Four-Part Phone Readability Grammar (Zero Cutscene Hijacks):**
   - **Survey (`0.5×`) & Lookout Wide (`0.25×`) Framing:** Every multi-viewport
     contraption can be inspected whole via `0.5×` Survey zoom or from the
     biome's roadside **Lookout (`▲1–▲6`)** / **Overlook** at `0.25×` Wide zoom.
   - **Tangible, Walkable Transmission Lines Only:** Floor runes are strictly
     for short `1`-viewport links (`<= 14` tiles). Any mechanism spanning beyond
     one viewport **must** connect via continuous physical infrastructure you
     can walk beside (aqueduct stone channels, `'t'` cart rails, brass steam
     pipes, overhead pulley cables, gust streaks, or live Laser beams).
   - **Payoff-First Encounter Order from the Ring Road:** Because the
     **Unblocked Ring Road** passes downstream culverts, viaduct gates, and
     roadside Lookouts first, players naturally see *what is locked or dry*
     before following the physical pipe/rail/stream upstream to its cause.
   - **Directional Audio-Visual Propagation:** `12 tiles/s` foam wavefronts,
     hissing steam-pipe pulses, clattering cart rails, and off-screen thuds let
     Sneak feel—or literally ride on a `6.5 tiles/s` Drift-Raft—the chain
     reaction travelling across the biome.

---

## 5. Biome-by-Biome Authoring & Verification Pipeline

Each biome (**0. The Central Island** → **1. The Brambles** through **6. The
Mountain**) will be authored and certified in five repeatable steps:

1. **L3 Biome Skeleton Spec:** Lock the Ring Road polyline, `▲` Lookout plaza,
   `★` Headwater Dam + `HydrologyGraph` segments, `9` Nook coordinates (`Txx`),
   `1:1` Underworld portals/skylights (`UW-*`), and macro Anchored Barriers on
   the biome's `22 × 26` ruler map.
2. **L2 Multi-Viewport Contraption Design:** Author the biome's `2–3`
   `40–100+`-tile contraptions and `★` Dam 3-phase duel in world `(x, y)`,
   checking `0.5×` Survey and `0.25×` Lookout Wide sightlines.
3. **L1 Terrain, Escher Cliff Ribbons & Nook Approaches:** Fill in local terrain
   patches, open Escher cliff ribbons (`ledgeCap` + `1–3`-row `ledgeFace`
   stacks), Immortal Warden patrol loops, Overworld Lure Props, and off-road
   Nook approach yards.
4. **Automated 10-Check Continuous-World Linter (`tools/biome-gen/linter.py`):**
   - **Check 1–2 (Vocabulary & `1:1` Doc Parity):** asserts `78`-tile bijective
     schema parity and bidirectional `OVERWORLD.md ↔ estate_skeleton.json ↔
     BiomeMap` parity across all `60` Nooks, `6` Lookouts, `6` Dams, and `21`
     §2.5 `UW-*` Underworld surface entrances, requiring every `cave` mouth on
     the map to be modeled in `underworld_tunnels`.
   - **Check 3–4 (Ring Road Continuity & Raised Ridge Border Isolation):**
     verifies **The Estate Ring Road** (+ `5` Central Island Feeder Bridges)
     forms a `100%` unblocked `0`-Bomb loop and that blocking road passes yields
     `0` cross-biome surface leaks even with all `7` Bombs + `4` Tunics.
   - **Check 5–6 (Zero Bare Doors, Tile-Simulated Toybox Entry Chains & Escher
     Cliffs):** bans bare `B`/`%` perimeter pocket doors, verifies `0`-item
     pocket enclosure across surface + `UW-*` tunnels, physically simulates each
     `toybox_entry` causal chain directly on `bmap.grid` + `bmap.markers`
     (ignoring metadata `unlock_kits` so a severed `,` fuse, misplaced `&` rope
     or `c` chock, missing `=`/`'g'` filter, blocked Boar lane, or missing
     Tortoise/Gatekeeper fails immediately), and checks `0` orphan cliff-lip
     fragments.
   - **Check 7–8 (Initial-vs-Solved Contraption Raytracer & Payoff-First
     Hydrology):** raytraces Laser + `90°` Mirror relays (requiring initial
     unsolved mirror/periscope state and locked Twin Courtyard `G` gates) and
     verifies the `'S'` Y-sluice DAG starts with a dry `'a'` trunk + `'q'` Raft
     Dock before `★` Dam clearance.
   - **Check 9–10 (Button Micro-Puzzles, Toybox Prop Density, Creature Roles & Shortcuts):**
     proves via local tile ablation that all `16` overworld Button micro-puzzles sit behind single-
     bomb micro-puzzles (`>= 4` bomb types), enforces `>= 85` interactive toybox
     prop tiles (`>= 10` prop types) + `>= 3` creature-hardware Wardens
     (`shell_tortoise`, `gatekeeper_beetle`, `charger_boar`), and certifies
     `>= 8` zero-leak outbound shortcuts (`'i'`/`'z'`) back to the Ring Road.
5. **Headless `60 Hz` Contraption & No-Softlock Certification (`tools/puzzle-lab/`):**
   - Replays each multi-viewport contraption and `★` Dam duel on the headless
     `60 Hz` world simulator, asserting solvability, `1`-active-Rock compliance,
     latched-in-transit cart/otter behaviour, and clean recovery after off-screen
     prop respawn.
