# Sneak & Squeak: Game Design

A micro demake of, and homage to, the classic sprite-based handheld Zeldas,
*Breath of the Wild* / *Tears of the Kingdom*'s seamless open-world discovery
and physics shrines, and *Untitled Goose Game*'s mischievous clockwork stealth:
a portrait action-puzzle adventure rendered as **pure 2D orthographic sprite
pixel art on PixiJS**, where **your only active tool is bombs (`0` combat
damage)**, **the seamless overworld is a toybox stealth & contraption
playground**, and **every Nook is a pure, single-screen Rube Goldberg puzzle
box**.

---

## 1. Core Pillars

| Pillar | Decision |
|---|---|
| **Clockwork stealth overworld + pure puzzle Nooks** | Bombs deal **`0` HP damage** to creatures, and there are **no erratic chasing trash mobs** anywhere. Across **The Estate**, **the seamless overworld *is* the macro-dungeon**: you sneak past or manipulate **Immortal Wardens** (pushing them **out of the way** or **into a functional spot**, like **riding a Shell Tortoise as a moving platform**; §1.3) while blocking, unblocking, and redirecting **`8` Zone Streams** into **`4` Great Aqueducts** that spin **Waterwheel Gates** to unlock territories and converge on **The Clocktower Gate**. Inside the **`60` Nooks** and **`4`-floor Clocktower**, stealth patrols vanish completely in favor of **pure single-screen Rube Goldberg logic puzzles**. |
| **Zero hearts anywhere** | **No health bar, no Heart Pieces, no Heart Containers.** Your own bomb blasts **never hurt you** (just a crisp `1`-tile knockback hop). Hazards (pits `^`, lava, deep water `~`, spikes `!`, flame jets, lasers) and startled overworld Wardens pop/shoo **Sneak** back to the last safe ledge, bush, or threshold (`0.35 s`). Boss hits reset the current 1-of-3 puzzle phase rather than killing you. |
| **Seamless `484 × 728` Surface + `1:1` Coordinate-Registered Underworld, Fixed `22 × 26` Nooks & Clocktower** | The **Mouse House & The Cellar** (`zone: 'cellar'`) keep cozy `11 × 13`-tile (`176 × 208 px`) screens inside **The Garden** tutorial plateau. Outside, **The Estate** (`zone: 'estate'`) is **one seamless `22 × 28`-screen surface (`484 × 728` tiles**, `16 × 23` cached `32 × 32` chunks, `~490` land screen-equivalents) paired with a **`1:1` coordinate-registered `484 × 728` Underworld layer (`zone: 'underworld'`, sparsely populated across `~25–30` carved screen-equivalents: `The Grand Cistern` + `8` Regional Bypass Caves & Siphons)**. Cave mouths, wells, sinkholes, and blowholes traverse `surface ↔ underworld` at the **exact same `(x, y)` coordinate**, so walking near a cavern wall or zooming to `0.5×` Survey lets you glimpse neighboring unreached cave chambers and surface skylight shafts as soft spatial hints (`OVERWORLD.md` §2.5). **Every Nook (`60` total) and every floor of `The Clocktower` (`1F–4F`) remains strictly `1` fixed `22 × 26` screen (`14 × 18` interior, zero scrolling).** |
| **Pure 2D orthographic sprite art & delta-tracked pseudo-elevation ONLY** | **Zero 3D meshes, zero 2.5D billboards, zero camera tilt, zero Three.js, and no stored `0 / 1 / 2` tile-height grid.** Elevation uses the authentic Game Boy Color Zelda tile illusion (`TECHNICAL.md` §3): flat `16 × 16` tiles where cliffs are simply **directional one-way ledge tiles** (`S / E / W` hop-down edges and solid `N` rims), overhead bridges use local `lower` / `upper` collision sub-layers, and **thrown/launched bombs track only their relative traversed cliff delta (`Δ`)** as they cross ledge tiles (§1.2). |
| **Bomb-only active kit (`7` bombs) + candidate passive Tunics** | **Firm rule:** every active switch, mechanism, route, creature, and boss is actuated with bombs (**Bomb, Fire Bomb, Decoy Bomb, Wind Bomb, Magnet Bomb, Ice Bomb, Rock Bomb**). No weapons, no building, no free climbing, no stamina wheel, no paraglider. Details of secondary/off-label bomb interactions outside the starter set remain open to tuning during prototyping, and progression may extend to **passive Tunics / Outfits** stitched by Grandma that unlock environmental/physical gating (like *BotW*'s fire/ice armor or *Ocarina*'s Iron Boots; §4.8). |
| **8 Zone Streams → 4 Great Aqueducts → The Clocktower Gate** | **No separate 15–24-room legacy indoor dungeons or abstract key items.** Instead, Squeak dammed the Estate's **`8` Zone Streams**. Blocking, unblocking, and redirecting each stream spins **Waterwheel Gates** to unlock the next territory, merges pairs of streams at `4` regional **Confluence Locks** (guarded by Squeak's `4` outdoor **Headwater Automaton Dams**), and sends **`4` Great Aqueducts** pouring into the **Four Hydraulic Waterwheel Latches** of **The Clocktower Gate** (`OVERWORLD.md` §2.4). |
| **60 Nooks + 8 Lookouts + 4 Outdoor Automaton Dams + The Clocktower** | **The Cellar** (`5` rooms, Dungeon 0), **`60` Single-Screen `22 × 26` Nooks** (`6` Button-gated **Bomb Nooks `R1–R6`** that unlock the bombs + `54` **Trial Nooks `T01–T54`**, including `~8–10` **Hidden Nooks** whose outdoor approach *is* the puzzle), **`8` regional Lookouts** (`▲1–▲8`, climbing one unlocks Map zoom and inks that zone), **`4` Outdoor Headwater Automaton Dams** (**The Icehouse Yard, The Quarry Pit Rim, The Furnace Yard, The Cliff Cistern**), and **The Clocktower** finale (`4` single-screen `22 × 26` floors, `NOOKS_AND_DUNGEONS.md`). |
| **One currency: Grandma's Buttons (`60`)** | **Grandma's Sewing Buttons (`60`)** are the single progression currency. Every Trial Nook awards `1` Button (`54`) plus `6` from overworld master milestones (`The Garden Smithy`, `The Shore Pack-Otter Heist`, and `4` from smashing the `4` Headwater Automaton Dams). **Bomb Nooks (`R1–R6`)** are gated at **`3, 8, 15, 24, 34, 45` Buttons**; Grandma also stitches **Bomb Satchel upgrades** (and candidate **Tunics**) at **`12, 26, 40, 60` Buttons**. |
| **Spools, Sewing Pins & The Red Thread** | Solving any Nook or climbing any Lookout unlocks a **Spool** fast-travel point along Grandma's stitched thread. On **Grandma's Map**, players drop colored **Sewing Pins** (`red`, `blue`, `gold`, `green`) and trace Sneak's **Red Thread** route history. |
| **One voice & two mouse brothers** | You play **Sneak**, waking **inside the Mouse House** with **Grandma**, the only character who speaks in the game. She tells you that your loud troublemaker brother **Squeak** raided Grandpa's workshop notes, built giant clockwork automatons, locked himself atop **The Clocktower**, and scattered her `60` Buttons across the estate's Nooks. She sends you down to **The Cellar** for **The Bomb Satchel**. |
| **Bottomless Bomb Satchel** | Limited only by how many bombs can be live at once (`2`, upgraded by Grandma to `3`, then `4`). Never grind bushes for ammo; never soft-lock. |
| **Saving** | **Autosave on room/Nook transitions, pickups, Lookout inking, pins, and per-chunk world diffs** (`brokenTiles`, `burnedTiles`, permanently latched world drawbridges/shortcuts, and permanently tamed/socketed overworld Wardens), while Nooks and Outdoor `22 × 26` Puzzle Frames reset room-local props cleanly on exit. |
| **Phone first** | Portrait (`~2:3` estate aspect ratio), touch, a thumb on each side above a dedicated control band plus topbar Zoom/Map pill and pinch-zoom on `#stage`. Designed for five-minute sessions. |
| **Look** | Pure-2D Game Boy Color sprite & tile pixel art in the *Oracle of Ages* / *Link's Awakening DX* / *The Minish Cap* tradition (`16 × 16` tiles, `1px` ink outlines, `RGB555` palettes) lit on **PixiJS WebGL** via cached `32 × 32`-tile albedo & G-buffer `RenderTexture` chunks, normal-mapped point lights, directional shadows, water reflections, and emissive-only bloom (`TECHNICAL.md`). |

---

### 1.1 Screen Sizes, The Seamless Estate & Height-Capped Orthographic Zoom

- **Mouse House & The Cellar (`zone: 'cellar'`):** keep cozy `11 × 13`-tile
  (`176 × 208 px`) screens inside **The Garden**.
- **All `60` Nooks (`zone: 'nook'`), `The Clocktower` (`zone: 'clocktower'`,
  `1F–4F`), & Developer Proving Grounds (`zone: 'proving-grounds'`):** each
  puzzle box is **strictly `1` fixed `22 × 26`-tile (`352 × 416 px`) screen**
  with a `14 × 18` playable interior, shown whole at `1×` Play zoom with **zero
  camera scrolling**.
- **Two `1:1` Coordinate-Registered Seamless Exploration Layers (`zone: 'estate'`
  Surface + `zone: 'underworld'` Caves & Grand Cistern):**
  - **The Surface Estate (`zone: 'estate'`):** `22 × 28` screen-equivalents =
    `484 × 728` tiles (`~490` land screens).
  - **The `1:1` Underworld (`zone: 'underworld'`, `484 × 728` coordinate grid
    with `~25–30` carved screen-equivalents):** shares the **exact same
    `(x, y)` tile coordinates (`0..483, 0..727`)** as the Surface Estate. Cave
    entrances, wells, sinkholes, root holes, and upward blowholes simply flip
    Sneak's active layer (`surface ↔ underworld`) in place at `(x, y)`. Because
    all caves sit in their true `1:1` world positions on one continuous
    Underworld grid, the camera at `1×` Play or `0.5×` Survey zoom naturally
    reveals the edge of adjacent, not-yet-reached cave chambers across rock
    partitions or chasms (and surface skylight shafts / sinkhole grates project
    daylight patches directly onto the matching `(x, y)` floor below) as **soft
    visual hints**!
- **Space doubles; objects don't:** on `22 × 26` rooms and the seamless estate,
  each terrain feature (`2`-tile beveled walls → `4`, trees `4 × 4`, braziers
  and stairs `2 × 2`, arches, and `2 × 2` Wardens/bosses) keeps its landmark
  readability while Sneak, bombs, blocks, switches, crystals, and `1`-tile
  openings stay `1` tile at half on-screen size. Walking speed (`3.15 tiles/s`),
  throw length, blast reach, and timings stay in tiles.
- **The Seamless Estate (`zone: 'estate'`, `484 × 728` tiles):**
  - Derived from **half as many shrines as *BotW* (`60` Nooks = `6` Bomb + `54`
    Trial), half-size Nooks (`1` fixed `22 × 26` screen each), and `2×` Nook
    encounter density by walking time**: **`22 × 28` screen-equivalents =
    `484 × 728` tiles** (`16 × 23` chunks of `32 × 32` tiles; `616`
    screen-equivalents total, `~490` of land).
  - Walking edge to edge at `3.15 tiles/s` takes **`~2.6 min` E–W × `~3.9 min`
    N–S**; nearest Nooks sit **`~40 s` (`~110–140` tiles)** apart, with outdoor
    toybox vignettes, shortcuts, Lost Thimbles, and Lookout climbs spaced so
    Sneak hits a point of interest every `20–30 s`.
- **Orthographic zoom & Lookout vistas (`TECHNICAL.md` §4):**
  Standing on an overlook or Lookout top lets Sneak see farther via discrete 2D
  orthographic zoom steps:
  - **`1×` Play zoom (`22 × 26` tiles = `352 × 416 px`):** crisp integer pixel
    art where all puzzle solving happens; always available.
  - **`0.5×` Survey zoom (`44 × 52` tiles = `2 × 2` screens):** walkable travel
    view; available anywhere on The Estate outside locked `22 × 26` puzzle
    frames.
  - **`0.25×` Wide zoom (`88 × 104` tiles = `4 × 4` screens):** available when
    standing on designated **Overlook** tiles or ridge viewpoints.
  - **`Map` zoom (`'map'`, Grandma's Map):** hand-inked cartographic parchment
    crossfade showing inked estate zones, contour cliff lines, landmark
    sketches, blank parchment fog for un-inked zones, glowing **Spools**,
    colored **Sewing Pins**, and Sneak's **Red Thread**. Unlocked at **Lookout
    tops (`▲1–▲8`)** (inking that zone) and viewable any time for inked zones.
  - **Outdoor `22 × 26` Soft-Locked Puzzle Frames:** walking into an outdoor
    puzzle frame eases the camera (`~0.25 s`) to frame that `22 × 26` box at
    `1×` Play zoom; walking out restores free zoom and resets room-local props
    inside the frame.
  - **Edge-of-Screen Beacons:** nearby unvisited Nooks, Lookouts, and player
    Sewing Pins project crisp directional markers onto the screen border at any
    zoom.

---

### 1.2 Sprite-Based Pseudo-Elevation: One-Way Ledges & Traversed Delta (`TECHNICAL.md` §3)

- **No stored `0 / 1 / 2` height layer:** Just like the Game Boy Color *Oracle
  of Ages / Seasons* and *Link's Awakening* engines, tiles do **not** store an
  elevation integer. "High ground" is purely an orthographic sprite illusion
  created by drawing a **ring of directional one-way cliff-edge tiles**
  (`ledgeS`, `ledgeE`, `ledgeW`, and un-hoppable `ledgeN` wall rims).
- **One-way traversal for Sneak:**
  - Pushing cardinally into a `ledgeS`, `ledgeE`, or `ledgeW` tile from its
    high side triggers a **one-way hop** (`0.45 s` screen-space `Y` arc `hopZ`
    over a grounded shadow) across the solid cliff face onto the first open
    tile beyond it.
  - Pushing into a cliff tile from its low side is blocked like a wall.
- **Thrown & flying bombs track only relative traversed deltas (`Δ`):**
  - When a bomb is thrown (or launched), it starts at `delta = 0`.
  - Crossing a directional cliff edge **in its drop direction** (high → low)
    increments `delta += 1`; crossing a cliff edge **against its drop
    direction** (low → high) decrements `delta -= 1`.
  - If `delta < 0`, the bomb impacts the cliff face and rebounds (a hand-thrown
    bomb cannot fly up a cliff from below). As long as `delta >= 0`, a bomb
    thrown from above sails across lower terrain—and can even land across a
    gorge onto an opposite ledge of equal height (`+1` down, `-1` up → `delta =
    0`)!
- **Overhead bridges (`lower` / `upper` collision sub-layers):** Where an upper
  walkway or Spool line crosses a lower path, a bridge threshold tile toggles
  Sneak's active collision sub-layer (`lower` vs. `upper`) to determine which
  walls block him and whether he draws above or below the span.
- **Designed ways up and down (no free climbing, no glider):**
  - **Cardinal ledge hops** down `S / E / W` cliff faces (`0.45 s` one-way hop).
  - **Mouse routes up cliffs:** ramps/stairs (`n / s / e / w`) cut through a
    cliff ring, ivy/roots/drainpipes, raisable floor pillars (`L`), and
    **cliff-face mouseholes (`m`)** where tiny empty-handed Sneak squeezes up
    *through* the rock or brick wall (carried items cannot fit).
  - **Spool lines:** fixed straight thread-cable runs from Lookout tops and high
    walls down to lower ground.
  - **Fixed local updrafts & Wind jumps:** rising air columns (`lift` columns
    carrying Sneak or a dropped bomb up across a cliff edge; `hover` vents
    floating Sneak across a short gap) and **Wind Bomb** blast-jumps (`+1`
    upward cliff crossing). A `5 s` **Fire** patch over a **heat grate** creates
    a temporary hover updraft; **Ice** snuffs warm vents and **Rock** caps them.

---

### 1.3 Clockwork / Toybox Stealth Overworld vs. Pure Puzzle Nooks

On a phone touchscreen with `2.6–3 s` bomb fuses and zero sword/shield,
fighting erratic mobs feels like fighting the controls. Instead, ***Sneak &
Squeak*** splits cleanly into two complementary halves (`INSPIRATION.md`):

1. **The Seamless Estate = Clockwork / Toybox Stealth & Contraptions:**
   - **Immortal Wardens (`0` bomb damage):** Outdoor creatures (oversized garden
     wildlife and Squeak's runaway clockwork sentries) have no HP bars and
     cannot be damaged by bombs. They run crisp, deterministic state loops with
     tidy compulsions (*Untitled Goose Game* / *Hitman* style) and honest 2D
     telegraphs: two-tone ground sight bands, visible `♪` sound rings that pass
     through walls, line-of-sight smoke/light occlusion, and a `1.5 s` `?`
     curiosity beat before reacting. Getting spotted never kills Sneak—the
     Warden simply startles/shoos Sneak back (`0.35 s` hop) to the nearest bush,
     mousehole, or threshold.
   - **Open Toybox Vignettes (`2–3` Ways Through):** Every outdoor Warden
     encounter can be solved by:
     - **Sneaking & Misdirecting:** Slip through tall grass, beneath overhead
       bridges, or into mouse-only `m` holes; raise a `5 s` **Fire** dry-grass
       smoke curtain or **Rock** sightline shadow; toss a **Decoy Bomb** or ring
       a hanging brass bell across a hedge so a Gatekeeper Warden unlatches its
       own gate from the inside.
     - **Displacing *Out* of the Way:** Blast the `%` chock off a **rolling log
       or quarry boulder** to bowl a Warden off a bridge, crack a **dam /
       culvert sluice** to wash a Dozing Toad downstream, or drop a
       counterweight gate between you and its patrol.
     - **Pushing / Guiding *Into* a Socket or Rideable Route:** Repurpose
       immortal Wardens as living infrastructure—**shove, lure, or frost-slide a
       Shell Tortoise into a stream, lava runnel, or spike marsh and ride its
       flat shell across as a moving ferry platform**; wedge a heavy Iron Hulk
       into a trench as a permanent stepping-stone bridge; pen a Sound Stalker
       onto a giant `O`/`Q` counterweight plate; or bait a Lane Charger into
       smashing a `%` seam or log wedge for you. Once tamed or socketed, world-
       route Wardens stay settled in per-chunk save state.
2. **The `60` Nooks (`zone: 'nook'`) = Pure Rube Goldberg Puzzle Boxes:**
   - Stepping inside any `22 × 26` Nook leaves stealth vision cones and guard
     patrols at the door. Every Nook is a quiet, self-contained mechanical/
     elemental deduction box (`2–3` crisp stages, `PUZZLE_MECHANICS.md`) where
     any creature present (Brass Beetle, Mimic Statue, Rail Tortoise) is
     strictly a deterministic switch/beam puzzle piece.

---

## 2. Controls (Portrait, Two Thumbs + Zoom / Map)

All action controls live in a **band below `#stage`**, paired with zoom/map
controls on `#topbar` and `#stage`:

- **Left thumb:** virtual analogue joystick (`360°` movement and roll
  direction).
- **Right thumb:** two context-sensitive buttons, **B** on the left and **A** on
  the right, plus a fast **Quick-Swap Bomb Pill** above them:
  - **When empty-handed (`B = Roll`, `A = Pull`):**
    - **B = Roll:** dashes about `2` tiles in `0.25 s` along the stick (or
      current facing when idle), crossing `1`-tile spike strips (`!`) and
      beat-timed flame gaps during its middle `0.15 s` window (`0.35 s`
      recovery). It lays no bomb.
    - **A = Pull:** pulls the equipped bomb from your Bomb Satchel and holds it
      **over Sneak's head**. While held overhead, the fuse timer is paused and
      Sneak's walking speed is halved.
  - **While holding a bomb overhead (`B = Drop`, `A = Throw`):**
    - **B = Drop:** sets the bomb on the ground just ahead of Sneak and starts
      its fuse.
    - **A = Throw:** lobs the bomb in the nearest **orthogonal direction**. A
      thrown bomb hops over low `'='` fences on same-or-lower elevation, then
      rolls along the ground with friction, rebounds off walls, rolls down
      chutes, slides on slick frost/glaze, rides magnetic rails, and drifts on
      currents.
- **Quick-Swap Pill (`Tap` / `Q` / `Tab`):** cycles directly through your
  unlocked bombs in play without pausing (even while holding a bomb overhead).
- **Zoom & Grandma's Map (`#topbar` Pill / Pinch / Keys):**
  - Tap the `#topbar` **Zoom / Map Pill** (`🔍 1×` / `0.5×` / `0.25×` /
    `🗺 MAP`), two-finger pinch on `#stage`, or use mouse wheel / `[` `]` / `M`
    on desktop to step zoom within Sneak's current cliff-tier ceiling.
  - In **`Map` view**, tap/click any unlocked **Spool** (solved Nook or climbed
    Lookout) to fast-travel Sneak along the thread, or tap/click parchment to
    place, cycle (`red` / `blue` / `gold` / `green`), or remove a **Sewing
    Pin**.
- **START:** pauses the game and opens **The Bomb Satchel** subscreen to inspect
  your bombs, passive Tunics, Button count (`×N/60`), and Clocktower Keys.

---

## 3. Story and Setting: *Sneak & Squeak*

Overnight, your loud troublemaker brother **Squeak** raided Grandpa's workshop
notes, dammed and diverted the Estate's **`8` Streams** so the hydraulic
**Clocktower Gate** would lock shut, stationed `4` giant clockwork **Automaton
Dams** at the regional headwaters, locked himself at the top of **The
Clocktower** on the northern **Terrace**, and scattered Grandma's **`60` Sewing
Buttons** inside mechanical puzzle **Nooks** all across **The Estate**.

You play **Sneak**—the quiet brother—waking up **inside the Mouse House** within
**The Garden** above **The Meadow**. **Grandma** (the only character who speaks)
sends you down into **The Cellar** (**Dungeon 0**) to fetch **The Bomb
Satchel**, unblock the garden rain-gutter sluice, gather her `60` Buttons,
restore the **`8` Streams → `4` Great Aqueducts** feeding **The Clocktower
Gate**, and bring Squeak down from The Clocktower.

### The Seamless Estate & 4 Great Aqueducts (`22 × 28` Screen-Eq = `484 × 728` Tiles)

One continuous human-scale country estate seen from mouse height—where garden
walls are cliffs, stone aqueducts and drains are rivers, the icehouse yard is a
glacier, the brick kiln is a volcano, and **The Clocktower** looms in the
north—comprising **The Garden (`G⌂`)** and **9 contiguous outdoor zones** whose
**`8` Zone Streams** merge pair-by-pair into **`4` Great Aqueducts** (`South`,
`West`, `East`, `North`) pouring into **The Clocktower Gate** (`OVERWORLD.md`):

```text
       x = 0 ........................................ 484 tiles (22 screens)
  y=0  +--------------------------------------------------+
       |  THE CLIFFS (W)   |  THE TERRACE (T)  | THE      |  W: R6 (Rock), Cliff Cistern Dam ★, ▲8
       |  ★ [R6] ▲8  ======> [Clocktower Gate] <=== ★ ▲7  |  T: 4 Hydraulic Latches & Clocktower ★
       |-------------------+   ^     ^     ^   + MOUNTAIN |  F: Furnace Yard Dam ★, ▲7 (North Aq.)
       |                   |   |     |     |   | (F)      |
       |  THE QUARRY (Q)   |  THE    | THE     |----------+  V: The Meadow, ▲1 (The Bellpost)
       |  [R3] ▲4          | MEADOW  | STREAM  |          |  G⌂: The Garden (Mouse House & Cellar)
       |  ★ [R4] ==========> (V) ▲1  | (R) ▲5  | THE      |  Q: R3 (Wind), R4 (Magnet),
       |       ^           |   [G⌂]  |   [R5]  | SHORE    |     Quarry Pit Dam ★, ▲4 (West Aq.)
       |       |           |----^----+----^----| (C) ▲6   |  B: R1 (Fire), ▲2 (South Aqueduct)
       |       |           |  THE    |    |    |  |       |  I: R2 (Decoy), Icehouse Dam ★, ▲3
       |-------+-----------+BRAMBLES |    +=======+       |  R: R5 (Ice), ▲5 (East Aqueduct)
       | THE SNOWFIELD (I) | (B) [R1]|         |          |  C: Otter Heist, ▲6 (The Lighthouse)
       |  ▲3 [R2] ★        |   ▲2    |         |          |
  728  +--------------------------------------------------+
```

---

## 4. The Bomb-Only Active Kit (`7` Bombs) & Candidate Passive Tunics

> **Design Note on Kit Flexibility:** The decision that **bombs are Sneak's only
> active tools** is firm. The 7-Bomb lineup below establishes our primary verbs
> (`[P]`), secondary follow-ons (`[S]`), and off-label Rube Goldberg uses
> (`[O]`), while **specific fuse, shape, and secondary/off-label details outside
> the initial starter set remain open to adjustment** as we prototype Nooks and
> overworld toybox vignettes. In addition, we may extend Grandma's stitching
> milestones to include **passive Tunics / Outfits** (§4.8) that unlock
> environmental and physical gating without adding active buttons.

### 4.1 `0.` Bomb (Starter — The Cellar): Breaks & Shoves
- **Fuse and shape:** `3 s`, a `+` cross reaching `1` tile (upgraded to `2` at
  `26` Buttons).
- **Primary:** breaks cracked `%` walls/chocks/plugs; flips crystal switches
  (`C`, `red ↔ blue`); emits a wide `1`-beat acoustic boom ring outdoors that
  startles nearby Wardens or rings hanging brass bells.
- **Chain & physics rules:** shoves stone `Push blocks` (`P`), `W` crates, and
  Shell Tortoises `1` tile; `1st` blast hitting another live bomb **shoves** it
  across the floor (`≥ 0.35 s` fuse clamp), `2nd` blast **chain-detonates** it.

### 4.2 `1.` Fire Bomb (`R1` The Fire Nook — `3` Buttons): Ignites, Melts & Smokes
- **Fuse and shape:** `2.6 s`, a `1`-tile burst leaving a **`5 s` burning hearth
  patch** on its centre tile.
- **Primary:** lights torches and braziers (`T`: permanent, timed, or ordered
  `I → II → III`), burns brambles (`B`), and ignites dry-grass / powder fuse
  lines (`,`).
- **Overworld & puzzle interactions:** burning outdoor dry grass raises a **`5 s`
  line-of-sight smoke screen** that blinds Perched Watchers and outdoor beams;
  burns wooden crates (`W`) and hanging-cage ropes; melts indoor ice blocks
  (`B → ;`); creates a **`5 s` temporary hover updraft** over a **heat grate**.

### 4.3 `2.` Decoy Bomb (`R2` The Decoy Nook — `8` Buttons): Lures & Dazes
- **Fuse and shape:** `5 s` wind-up clockwork mouse chirp (built by Squeak in
  his own noisy image!), ending in a **harmless confetti & acoustic stun puff**
  (`1.5`-tile radius; breaks nothing).
- **Primary: clockwork lure.** While ticking (`5 s`), its mechanical chatter
  passes through walls/hedges/fences to pull **Clockwork Creatures** (Brass
  Beetles, waking Mimic Statues, Pack-Otters, Shell Tortoises) and **Overworld
  Wardens** toward its tile—guiding them onto buttons (`O`), into ferry canals,
  out through their own locked gates, or under suspended loads.
- **Interactions:** when it pops at `5 s`, any creature within `1.5` tiles is
  **dazed in place for `5 s`**.

### 4.4 `3.` Wind Bomb (`R3` The Wind Nook — `15` Buttons): Catapults & Launches
- **Fuse and shape:** `1.6 s` (or pop early by pressing `A` again); emits a
  `3 × 3` gust that breaks nothing and leaves a **`5 s` spinning whirlwind
  vortex** on its centre tile.
- **Primary: whirlwind catapult.** Any live item thrown or dropped into the
  **`5 s` lingering whirlwind vortex** is catapulted `3–4` tiles downwind across
  wide chasms or walls.
- **Secondary & off-label:** standing on or beside a Wind Bomb when it pops
  **blast-jumps Sneak `2` tiles** across gaps or **up `1` cliff ring**; blows
  sand piles clear, spins wind-vane switches, and propels rafts and frozen ice
  cubes (never open flight).

### 4.5 `4.` Magnet Bomb (`R4` The Magnet Nook — `24` Buttons): Pulls Metal & Rails
- **Fuse and shape:** `3 s` magnetic hum, ending in a non-destructive
  **magnetic polarity pulse** (`2`-tile radius).
- **Primary: continuous magnetic pull.** Projects cardinal magnetic lines up to
  `3` tiles that **pull aligned metal blocks, rolling iron spheres, iron-shelled
  Tortoises / Hulks, and live cast-iron Bombs** `1–2` tiles toward itself.
- **Interactions:** snaps onto and glides along **magnetic floor rails** (or
  rides inside a **Mine Cart** as a mobile puller); its final pulse toggles
  **iron polarity switches (`N ↔ S`)** and unlatches magnetic gates from
  outside.

### 4.6 `5.` Ice Bomb (`R5` The Ice Nook — `34` Buttons): Freezes, Glazes & Snuffs
- **Fuse and shape:** `2.6 s`, a `3 × 3` ice nova.
- **Primary: phase-change liquids & stop currents.** Freezes deep water (`~`)
  and moving currents (`1–4`) into walkable ice, freezes shallow water (`;`)
  into **slick curling frost**, and crusts molten slag/lava into **glazed
  crust**.
- **Interactions:** snuffs flame jets, braziers (`T`), and warm updraft vents;
  frost-coats wooden crates (`W`) with `1`-hit thermal armor so they skim across
  `'g'` grates; freezes creatures for `8 s` into kickable **sliding ice cubes**;
  and encases Sneak in **Self-Cryo (`Ice-Sneak`)** to slide over spikes (`!`)
  and absorb one fire/laser hit.

### 4.7 `6.` Rock Bomb (`R6` The Rock Nook — `45` Buttons): Creates One Solid Block
- **Fuse and shape:** `2 s`; turns its centre tile into **one solid stone Rock
  block** (`1` active Rock block at a time: spawning a new one crumbles the old
  one; a plain **Bomb** shatters it).
- **Primary: portable architecture.** Weight & stopper on `O`, curling backstop
  on frost/glaze, `1`-tile stepping stone in `;`/`^`/`!`, windbreak casting a
  calm lee, laser shutter, and instant **line-of-sight shadow pillar** against
  Perched Watchers outdoors.
- **Open-world shortcut rule:** because only `1` Rock block can exist at once,
  permanent overworld shortcuts never depend on leaving a Rock block behind;
  solving an outdoor vignette drops a permanent **world drawbridge or iron
  latch** instead.

### 4.8 Candidate Extension: Grandma's Passive Tunics (Environmental & Physical Gating)

To complement the active 7-Bomb kit without adding extra action buttons on a
phone screen, Grandma can stitch **passive Tunics / Outfits** (worn
automatically or toggled in The Bomb Satchel, inspired by *BotW*'s regional
armor sets and *Ocarina of Time*'s Iron Boots / Tunics):

| Candidate Tunic | Inspiration | Passive Environmental & Puzzle Effect |
|---|---|---|
| **Frostwool Coat** *(Snowfield / Icehouse)* | *BotW* Snowquill Set | Lets Sneak enter deep sub-zero blizzard basins in **The Snowfield** without needing a continuous trail of `5 s` Fire Bomb hearth patches to stay warm. |
| **Cinderweave Apron** *(Mountain / Furnace)* | *BotW* Flamebreaker Set / *OoT* Goron Tunic | Lets Sneak cross superheated kiln floors and cinder ridges on **The Mountain** without getting singed back to the threshold. |
| **Lead-Button Waistcoat (or Iron Thimble Boots)** | *OoT* Iron Boots / *Minish Cap* | **Physical state modifier:** when worn, Sneak stands fast against howling cliff gales at **The Cliffs** without being pushed, weights heavy iron treadles that normal mouse weight cannot depress, and can drop down underwater steps in **The Stream / The Sea Caves** (at the cost of disabled Roll-jumps and sinking through cracked ice!). |
| **Bramble-Stitch Cloak** | *Goose Game* / *MGS* Camo | Shrinks outdoor Immortal Wardens' outer striped detection band by `1` tile when Sneak stands still against hedges or tall grass. |

---

## 5. Nooks, Lookouts, Outdoor Automaton Dams & The Clocktower

Full catalog and room-by-room plans: [`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md)
and [`OVERWORLD.md`](OVERWORLD.md).

| # | Set-Piece / Finale | Zone & Format | Rooms / Frames | Bombs Combined | Automaton Boss / Duel | What It Unlocks |
|:-:|---|---|:---:|---|---|:---:|
| 0 | **The Cellar** | **The Garden** *(Indoor `11 × 13`)* | **5** (`1F` + `B1F`) | Roll → **Bomb** | — | **The Bomb Satchel (`Bomb`)** |
| 1 | **South Aqueduct Confluence** | **The Meadow + The Brambles** *(Outdoor Hydrological Chain)* | Outdoor Master Chain | **Bomb + Fire** | **Perched Owl & Briar Sluice Lock** | **1st Great Aqueduct (`South`)** into **The Clocktower Gate** + opens Snowfield & Quarry Lift |
| 2 | **The Icehouse Yard & Quarry Pit Dams** | **The Snowfield + The Quarry** *(Outdoor Headwater Dams)* | Outdoor Master Chain + `22 × 26` Boss Yards | **Fire + Decoy + Wind + Magnet** | **The Frost Automaton Dam** *(Snowfield)* & **The Quarry Excavator Dam** *(Quarry)* | **2nd Great Aqueduct (`West`)** into **The Clocktower Gate** + `+2` Buttons |
| 3 | **East Aqueduct Confluence** | **The Stream + The Shore** *(Outdoor Weir & Tidal Chain)* | Outdoor Master Chain + 4-Cove Heist | **Decoy + Magnet + Ice** | **Pack-Otter Fuse Heist & Lighthouse Sea-Lock** | **3rd Great Aqueduct (`East`)** into **The Clocktower Gate** + `+1` Button & Mountain Ferry |
| 4 | **The Furnace Yard & Cliff Cistern Dams** | **The Mountain + The Cliffs** *(Outdoor Headwater Dams)* | Outdoor Master Chain + `22 × 26` Boss Yards | **Ice + Fire + Wind + Magnet + Rock** | **The Boiler Serpent Dam** *(Mountain)* & **The Weathervane Bird Dam** *(Cliffs)* | **4th Great Aqueduct (`North`)** into **The Clocktower Gate** + `+2` Buttons |
| 5 | **The Clocktower** | **The Terrace** *(Indoor Fixed `22 × 26` Floors, Zero Scrolling)* | **4 Floors** (`1F–4F`, `1` screen each) | **All 7 Bombs** | `3F` **The Tin Guard** → `4F` **Squeak (Your Brother)** | **Finale** |

---

## 6. Collectibles, Map Tools & The 60-Button Economy

- **Grandma's Sewing Buttons (`60` total — the single progression currency):**
  - **`54`** from the `54` Single-Screen **Trial Nooks (`T01–T54`)** (`1` Button
    each, including `~8–10` **Hidden Nooks** whose outdoor toybox/puzzle-frame
    approach *is* the trial).
  - **`6`** from Overworld Master Milestones:
    - `1` from **The Garden Smithy** (`Prologue`),
    - `1` from **The Shore Pack-Otter Fuse Heist**, and
    - `4` from smashing the **`4` Outdoor Headwater Automaton Dams** (**The
      Frost Automaton Dam**, **The Quarry Excavator Dam**, **The Boiler Serpent
      Dam**, and **The Weathervane Bird Dam**).
  - **What Buttons unlock:**
    1. **The `6` Bomb Nooks (`R1–R6`):** **The Fire Nook (`3`), The Decoy Nook
       (`8`), The Wind Nook (`15`), The Magnet Nook (`24`), The Ice Nook (`34`),
       The Rock Nook (`45`)**.
    2. **Grandma's Satchel & Tunic Stitching (`12, 26, 40, 60` Buttons):** Live
       Bombs `2 → 3` (`12`), Blast Reach `1 → 2` (`26`), Live Bombs `3 → 4`
       (`40`), and the **Golden Thread Cape & Proving Grounds Cellar Mousehole**
       (`60`), plus candidate regional Tunic stitching.
- **The `8` Zone Streams → `4` Great Aqueducts (`South`, `West`, `East`,
  `North`):**
  - Restoring and routing the streams across the overworld spins **Waterwheel
    Gates** to unlock new territories, inks **live blue water lines across
    Grandma's Map**, and pours all `4` Great Aqueducts into the **Four Hydraulic
    Waterwheel Latches** of **The Clocktower Gate** on **The Terrace**.
- **Spools (`68` = `60` Nooks + `8` Lookouts), Sewing Pins (`red`, `blue`,
  `gold`, `green`), The Red Thread, Lost Thimbles & Grandma's Sketches.**
