# Sneak & Squeak: Game Design

A micro demake of, and homage to, the classic sprite-based handheld Zeldas,
*The Wind Waker*, *Breath of the Wild* / *Tears of the Kingdom*'s seamless
open-world discovery and physics shrines, and *Untitled Goose Game*'s
mischievous clockwork stealth: a portrait action-puzzle adventure rendered as
**`60°` fixed-pitch orthographic cel-shaded 3D terrain & blocky landmarks with
`2.5D` baked-normal billboard sprites on Three.js WebGL**, where **your only
active tool is bombs (`0` combat damage)**, **the seamless overworld is a toybox
stealth & contraption playground**, and **every Nook is a pure, single-screen
Rube Goldberg puzzle box**.

---

## 1. Core Pillars

| Pillar | Decision |
|---|---|
| **Clockwork stealth overworld + pure puzzle Nooks** | Bombs deal **`0` HP damage** to creatures, and there are **no erratic chasing trash mobs** anywhere. Across **The Estate**, **the seamless overworld *is* the macro-dungeon**: you sneak past or manipulate **Immortal Wardens** (pushing them **out of the way** or **into a functional spot**, like **riding a Shell Tortoise as a moving platform**; §1.3) while blocking, unblocking, and redirecting **`6` Biome Streams (`N = 6`)** that spin **Waterwheel Gates** to unlock territories and all feed into the **Six Hydraulic Waterwheel Latches** of **The Clocktower Gate**. Inside the **`60` Nooks** and **`4`-floor Clocktower**, stealth patrols vanish completely in favor of **pure single-screen Rube Goldberg logic puzzles**. |
| **Zero hearts anywhere** | **No health bar, no Heart Pieces, no Heart Containers.** Your own bomb blasts **never hurt you** (just a crisp `1`-tile knockback hop). Hazards (pits `^`, lava, deep water `~`, spikes `!`, flame jets, lasers) and startled overworld Wardens pop/shoo **Sneak** back to the last safe ledge, bush, or threshold (`0.35 s`). Boss hits reset the current 1-of-3 puzzle phase rather than killing you. |
| **Seamless `484 × 728` Surface + `1:1` Coordinate-Registered Underworld, Fixed `22 × 26` Nooks & Clocktower** | The **Mouse House & The Cellar** (`zone: 'cellar'`, `4` rooms) keep cozy `11 × 13`-tile (`176 × 208 px`) screens inside **The Central Island** tutorial plateau. Outside, **The Estate** (`zone: 'estate'`) is **one seamless `22 × 28`-screen surface (`484 × 728` tiles**, `16 × 23` cached `32 × 32` chunks, `~490` land screen-equivalents) paired with a **`1:1` coordinate-registered `484 × 728` Underworld layer (`zone: 'underworld'`, sparsely populated across `~25–30` carved screen-equivalents: `The Grand Cistern` + `6` Regional Bypass Caves & Siphons)**. Cave mouths, wells, sinkholes, and blowholes traverse `surface ↔ underworld` at the **exact same `(x, y)` coordinate**, so walking near a cavern wall or zooming to `0.5×` Survey lets you glimpse neighboring unreached cave chambers and surface skylight shafts as soft spatial hints (`OVERWORLD.md` §2.5). **Every Nook (`60` total) and every floor of `The Clocktower` (`1F–4F`) remains strictly `1` fixed `22 × 26` screen (`14 × 18` interior, zero scrolling).** |
| **`60°` orthographic Three.js cel-shaded 3D + `2.5D` billboards over a discrete tile grid** | **No stored `0 / 1 / 2` gameplay tile-height grid.** Visual terrain heights are derived deterministically from cliff-ribbon & ramp tiles (`src/render3d/terrainHeight.ts`), while gameplay elevation keeps the authentic Game Boy Color Zelda tile rules (`TECHNICAL.md` §3): cliffs are **directional one-way ledge tiles** (`S / E / W` hop-down edges and solid `N` rims), overhead bridges use local `lower` / `upper` collision sub-layers, and **thrown/launched bombs track only their relative traversed cliff delta (`Δ`)** as they cross ledge tiles (§1.2). |
| **4-Room Cellar → Central Island (`R1–R6` Bomb Nooks) → Unblocked Ring Road & 6 Sealed-Border Outer Biomes** | **Act 0:** Complete the **`4`-room Cellar** under the Mouse House to get the starter **Bomb**. **Act 1 (*Great Plateau* structure):** Emerge onto the moat-ringed **Central Island (`The Garden`)**, which holds all **`6` Bomb Nooks (`R1–R6`: Fire, Decoy, Wind, Magnet, Ice, Rock)**. Completing all `6` Bomb Nooks gives Sneak the **entire 7-Bomb Kit upfront**, activates the **Central Overlook**, and drops the `5` feeder bridges onto **The Estate Ring Road**—a slightly winding, **completely unblocked cobblestone loop** that is **the ONLY surface path between the `6` Outer Biomes** (all other surface biome borders are hard-split by **raised `2+`-tier elevation ridge walls standing UP from both sides**—relying on neither bottomless chasms nor `Ice`-freezable water, and crossed secretly underground only via the `1:1` Underworld caves!), with **every biome's Lookout (`▲1–▲6`) sitting directly on the Ring Road** (`OVERWORLD.md` §3)! |
| **Bomb-only active kit (`7` bombs, sharp non-overlapping jobs) + Passive Tunics** | **Firm rule:** every active switch, mechanism, route, creature, and boss is actuated with bombs (**Bomb, Fire Bomb, Decoy Bomb, Wind Bomb, Magnet Bomb, Ice Bomb, Rock Bomb**). **Plain `Bomb` strictly breaks (`%`) and shoves (`1` tile)—it never lures creatures** (luring belongs strictly to **Decoy Bomb** and **overworld lure props** like Hanging Brass Bells, berries/acorns, water taps, and snuffed torches). Details of secondary/off-label bomb interactions outside the starter set remain open to tuning during prototyping, and Grandma stitches **passive Tunics / Outfits** that unlock environmental/physical gating (like *BotW*'s fire/ice armor or *Ocarina*'s Iron Boots; §4.8). |
| **6 Biome Streams (`N = 6`) → The Clocktower Gate** | **No separate 15–24-room legacy indoor dungeons or abstract key items.** Instead, Squeak dammed each of the **`6` Outer Biomes' Streams (`Stream 1–6`)** with a regional **Headwater Automaton Dam (`★1–★6`)**. Blocking, unblocking, and redirecting each stream (via Y-junction bypass sluices that divert water *out* of local hazards and *into* the stone aqueduct trunks) opens territories and sends all **`6` Streams** pouring into the **Six Hydraulic Waterwheel Latches** of **The Clocktower Gate** (`OVERWORLD.md` §2.4). |
| **60 Nooks (`6` Bomb + `54` Trial) + 6 Lookouts + 6 Automaton Dams + The Clocktower** | **The Cellar** (`4` rooms → **Bomb**), **`6` Bomb Nooks `R1–R6`** on **The Central Island** (unlocking **Fire, Decoy, Wind, Magnet, Ice, Rock**), **`54` Trial Nooks `T01–T54`** across the `6` Outer Biomes (**exactly `9` Trial Nooks per biome**, including `1–2` **Hidden Nooks** per biome whose outdoor approach *is* the puzzle), **`6` regional Lookouts (`▲1–▲6`, `1` per biome)** + the **Central Overlook**, **`6` Outdoor Headwater Automaton Dams (`★1–★6`, `1` per biome)**, and **The Clocktower** finale (`4` single-screen `22 × 26` floors, `NOOKS_AND_DUNGEONS.md`). |
| **One currency: Grandma's Buttons (`60` = `10` per Biome)** | **Grandma's Sewing Buttons (`60`)** divide cleanly into **`10` Buttons per Outer Biome** (`9` from that biome's `9` Trial Nooks + `1` Master Button from smashing that biome's Headwater Automaton Dam `★1–★6`). Because all `7` Bombs are earned on **The Central Island** in Act 1, Buttons are spent exclusively with **Grandma** to stitch **Bomb Satchel upgrades** and **Passive Tunics** (§6). |
| **Spools, Sewing Pins & The Red Thread** | Solving any Nook or climbing any Lookout unlocks a **Spool** fast-travel point along Grandma's stitched thread. On **Grandma's Map**, players drop colored **Sewing Pins** (`red`, `blue`, `gold`, `green`) and trace Sneak's **Red Thread** route history. |
| **One voice & two mouse brothers** | You play **Sneak**, waking **inside the Mouse House** with **Grandma**, the only character who speaks in the game. She tells you that your loud troublemaker brother **Squeak** raided Grandpa's workshop notes, built giant clockwork automatons, locked himself atop **The Clocktower**, and scattered her `60` Buttons across the estate's Nooks. She sends you down to **The Cellar** for **The Bomb Satchel**. |
| **Bottomless Bomb Satchel** | Limited only by how many bombs can be live at once (`2`, upgraded by Grandma to `3`, then `4`). Never grind bushes for ammo; never soft-lock. |
| **Saving** | **Autosave on Nook/Clocktower transitions, pickups, Lookout inking, pins, and per-chunk world diffs** (`brokenTiles`, `burnedTiles`, permanently latched world drawbridges/shortcuts, and permanently tamed/socketed overworld Wardens), while indoor Nooks reset room-local props cleanly on doorway exit. |
| **Phone first** | Portrait (`~2:3` estate aspect ratio), touch, a thumb on each side above a dedicated control band plus topbar Zoom/Map pill and pinch-zoom on `#stage`. Designed for five-minute sessions. |
| **Look** | *Wind Waker* binary 2-tone cel-shaded 3D terrain & blocky architecture paired with crisp `48 × 48` upressed / `32 × 32` gouache `2.5D` baked-normal billboard sprites (`1px` ink outlines, `RGB555` Zelda palettes) rendered on **Three.js WebGL** (`src/render3d/`) with a locked `60°` orthographic camera, `24 h` day/night cycle, rain/snow/lightning weather, and 3-part animated water & waterfall shaders (`TECHNICAL.md`). |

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
    N–S**; nearest Nooks sit **`~45–65` tiles (median `~51` tiles, `~15–20 s`)**
    apart, with outdoor toybox vignettes, shortcuts, Button micro-pockets, and
    Lookout climbs spaced so Sneak hits a point of interest every `15–25 s`.
- **Orthographic zoom & Lookout vistas (`TECHNICAL.md` §4):**
  Standing on an overlook or Lookout top lets Sneak see farther via discrete 2D
  orthographic zoom steps:
  - **`1×` Play zoom (`22 × 26` tiles = `352 × 416 px`):** crisp integer pixel
    art where all puzzle solving happens; always available.
  - **`0.5×` Survey zoom (`44 × 52` tiles = `2 × 2` viewports):** walkable
    continuous-scrolling travel view; available anywhere on The Estate.
  - **`0.25×` Wide zoom (`88 × 104` tiles = `4 × 4` viewports):** available when
    standing on designated **Overlook** tiles or **Lookout** summits.
  - **`Map` zoom (`'map'`, Grandma's Map):** hand-inked cartographic parchment
    crossfade showing inked terrain, cliff ribbons, streams, and the Ring Road,
    blank parchment fog for un-inked biomes, glowing **Fast-Travel Spools (`8`
    total: Mouse House + `▲0–▲6` Lookouts)**, discovered Nook icons, colored
    **Sewing Pins**, and Sneak's **Red Thread**. **BotW Cartography Rule:**
    climbing a Lookout (`▲0–▲6`) inks that biome's terrain, streams, and Ring
    Road **without auto-marking unfound Nooks, Buttons, or Curios**—instead, you
    pan at `0.25×` Wide zoom from the tower to spot smoke plumes, ruins, and
    glints yourself and tap to drop **Sewing Pins**!
  - **Pure Continuous Scrolling Outdoors (Zero Flip-Screens):** the `484 × 728`
    Surface Estate and `1:1` Underworld scroll smoothly and continuously with
    zero screen-edge camera snaps or artificial room-boundary resets; fixed
    single-screen framing lives strictly inside indoor **Nooks (`60`)** and
    **The Clocktower (`1F–4F`)**.
  - **Edge-of-Screen Beacons:** nearby unvisited Nooks, Lookouts, and player
    Sewing Pins project crisp directional markers onto the screen border at any
    zoom.

---

### 1.2 Sprite-Based Pseudo-Elevation: *Link's Awakening* Escher Cliff Ribbons & Traversed Delta (`TECHNICAL.md` §3)

- **No stored `0 / 1 / 2` height layer & no closed-contour requirement:** Just
  like *Link's Awakening DX* (e.g. the Mabe Village well cliff) and *Oracle of
  Ages / Seasons*, tiles do **not** store an elevation integer, and **cliffs do
  not have to form closed contour loops**. Instead, cliffs are **local 1D
  directional ledge ribbons** (`ledgeS`, `ledgeE`, `ledgeW`, un-hoppable
  `ledgeN` rims, **rounded lip end-caps `ledgeCapW/E/N/S`**, wall/tree
  T-junctions, and **stackable `1–3`-row vertical front faces `ledgeFace`**):
  - **Open Escher Ribbons (Capped Ends):** A `1–3`-row cliff can terminate on
    flat ground via a rounded `ledgeCap`—letting Sneak walk around the end-cap
    onto the top of a `3`-row cliff face with zero stairs, then hop straight
    down its stacked face (including into a `1:1` well/sinkhole) or throw bombs
    from the lip!
  - **Anchored Barrier Cliffs (Route Gates):** When a puzzle or territory must
    forbid walking around the side, the cliff's ends anchor into deep water
    (`~`), outer sea walls, `4 × 4` canopy trees, canyon rock, or a closed loop.
- **One-way traversal for Sneak:**
  - Pushing cardinally into a `ledgeS`, `ledgeE`, or `ledgeW` lip from its high
    side triggers a **one-way hop** (`0.45 s` screen-space `Y` arc `hopZ` over a
    grounded shadow) spanning the **full `1–3`-row `ledgeFace` stack** onto the
    first landing tile below.
  - Pushing into any `ledgeFace` or cliff tile from its low side is blocked like
    a wall.
- **Thrown bombs & Lasers track only local traversed deltas (`Δ`):**
  - When a bomb is thrown/launched (or a **Unified Laser** ray travels), it
    starts at `delta = 0` and integrates **only along its local line of flight**.
  - Crossing a directional cliff ribbon **in its drop direction** (high → low)
    increments `delta += 1`; crossing **against its drop direction** (low → high)
    decrements `delta -= 1`.
  - If `delta < 0`, the bomb or ray impacts the cliff face and rebounds/stops. As
    long as `delta >= 0`, a projectile thrown from a lip sails across lower
    terrain and can land across a gorge onto an opposite ledge (`+1` down, `-1`
    up → `delta = 0`)!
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
  - **Fixed local environmental updrafts (`V`) & Spring Pads (`J`):** rising
    environmental air/steam columns (`lift` columns carrying Sneak or a dropped
    bomb up across a cliff edge; `hover` vents floating Sneak across a short
    gap) and mechanical **Spring Pads (`J`)**. **Hard rule:** **Wind Bomb**
    blast-jumps Sneak **`2` tiles horizontally across flat gaps (`^`) only—it
    NEVER climbs up a cliff** (upward cliff ascent requires fixed environmental
    updrafts `V`, Spring Pads `J`, Raisable Pillars `L`, Cliff Mouseholes `m`,
    or Ramps `n/s/e/w`). A `5 s` **Fire** patch over a **heat grate** creates a
    temporary hover updraft; **Ice** snuffs warm vents and **Rock** caps them.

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
   - **Toybox Contraptions & Area Unlocks (`1` Clear Chain Is Enough; Emergent Alternates Welcome):**
     Because Sneak already carries all `7` Bombs after **The Central Island**,
     off-road glades and landmarks are **never** locked behind bare `1`-tile
     `B`/`%` doors on the road. Instead, areas open through physical **Toybox
     Entry Contraptions** (`1` clear physical/creature chain per lock is plenty;
     multiple ways are welcome when natural, never required):
     - **Sneaking & Compulsion Unlocks:** Slip through tall grass, beneath
       overhead bridges, or into mouse-only `m` holes; raise a `5 s` **Fire**
       dry-grass smoke curtain or **Rock** sightline shadow; toss a **Decoy
       Bomb** or actuate **overworld lure props** (ringing a **Hanging Brass
       Bell `@`**, shaking a **Berry Bush `E`** into water, turning a **Water
       Tap `$`**, or snuffing a courtyard torch `T` over a `=` fence with
       **Ice**) so a **Tidy Gatekeeper** unlatches its own `G` gate from the
       inside. *(Plain **Bomb** blasts never lure creatures—they strictly break
       `%` and shove!)*
     - **Mechanical & Hydrological Area Openers:** Burn a corner `,` fuse or
       downwind ember to sever a **Hoist Rope `&`** and drop a **Drawbridge `N`**
       across a `3`-tile ravine; slide a **Bomb** through a `'g'` grate into a
       **Log Chock `c`** to fell a timber bridge or dam an upstream creek
       (`~ → ;`, grounding drift-rafts into a ford); or spin a **Wind-Vane
       Winch `Y`**.
     - **Creature-Hardware Unlocks (*Wario Land* / *Goose Game*):** Repurpose
       immortal Wardens as living world hardware—**lure, shove, `Magnet`-pull,
       or frost-slide a Shell Tortoise into a tarn or `4`-tile `!` spike bed and
       ride its flat shell across as a moving ferry**; bait a **Lane Charger
       Boar** headfirst into a heavy **Ram Barricade `I`**; or wash a **Dozing
       Toad** onto a steam cap. Once triggered or socketed, world drawbridges
       and tamed Wardens stay settled in per-chunk save state.
2. **The `60` Nooks (`zone: 'nook'`) = Pure Rube Goldberg Puzzle Boxes with Doorway Bomb Crests:**
   - Stepping inside any `22 × 26` Nook leaves stealth vision cones and guard
     patrols at the door. Every Nook is a quiet, self-contained mechanical/
     elemental deduction box (`2–3` crisp stages, `PUZZLE_MECHANICS.md`) where
     any creature present (Brass Beetle, Mimic Statue, Rail Tortoise) is
     strictly a deterministic switch/beam puzzle piece.
   - **Per-Nook Doorway Bomb Crests (`allowedBombs`):** Because Sneak earns all
     `7` Bombs upfront in Act 1, each Trial Nook archway (`T01–T54`) displays a
     carved **Bomb Crest** declaring the exact subset of bombs (`1–4` bombs, or
     banning specific bombs like `Fire` in `T05`) active inside that room—
     temporarily sealing unused satchel slots on entry (restoring all `7` on
     exit) so pure tight logic puzzles can never be cheesed by off-theme bombs!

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
notes, dammed and diverted the Estate's **`6` Biome Streams** so the hydraulic
**Clocktower Gate** would lock shut, stationed `6` giant clockwork **Automaton
Dams (`★1–★6`)** at the regional headwaters, locked himself at the top of **The
Clocktower** on the northern **Basin**, and scattered Grandma's **`60` Sewing
Buttons** inside mechanical puzzle **Nooks** all across **The Estate**.

You play **Sneak**—the quiet brother—waking up **inside the Mouse House** on
**The Central Island (`The Garden`)**:
1. **Act 0 — `The Cellar` (`4`-Room Starter Dungeon):** **Grandma** (the only
   character who speaks) sends you down into the **`4`-room Cellar** to fetch
   **The Bomb Satchel (`Bomb`)**.
2. **Act 1 — `The Central Island` (*Great Plateau* Hub, `6` Bomb Nooks `R1–R6`):**
   Stepping outside onto the moat-ringed **Central Island**, you discover the
   **`6` Bomb Nooks (`R1–R6`: The Fire Nook, The Decoy Nook, The Wind Nook, The
   Magnet Nook, The Ice Nook, The Rock Nook)**. Solving all `6` Bomb Nooks awards
   the complete **7-Bomb Kit**, unseals the **Central Garden Overlook** (which
   pans out to reveal the entire surrounding Estate), and drops the **Four
   Cardinal Drawbridges & Starter Aqueduct Sluice** off the Central Island!
3. **Act 2 — `The 6 Outer Biomes` (`54` Trial Nooks = `9` per Biome + `6`
   Biome Streams → `The Clocktower Gate`):** With all `7` Bombs already in your
   satchel, the **`6` Outer Biomes** (**The Brambles, The Shore, The Cliffs, The
   Quarry, The Marsh, The Mountain**—each the dominant showcase for one of the
   `6` Special Bombs) open up for non-linear exploration in any order: restoring
   all **`6` Biome Streams (`N = 6`)** into **The Clocktower Gate** and
   collecting Grandma's **`60` Sewing Buttons (`10` per Biome)** for Satchel
   upgrades and **Passive Tunics**.

### The Seamless Estate: Central Island + 6 Outer Biomes (`22 × 28` Screen-Eq = `484 × 728` Tiles)

One continuous human-scale country estate seen from mouse height—where **The
Central Island (`G⌂`, housing the Mouse House, `4`-room Cellar, and `R1–R6` Bomb
Nooks)** sits in the middle of a moat ring surrounded by **`6` Outer Biomes**
(each dominant for one of the `6` Special Bombs, contributing `1` **Aqueduct
Stream**, `1` **Lookout `▲1–▲6`**, `1` **Headwater Automaton Dam `★1–★6`**, and
`9` **Trial Nooks** = `10` Buttons per biome) all converging on **The Clocktower
Gate** in the north (`OVERWORLD.md`):

```text
          x = 0 ................................................ 484 tiles
   y = 0  +----------------------------------------------------------+
          |  3. THE CLIFFS (Wind)  |   THE CLOCKTOWER  | 6. THE      |
          |  ▲3 The Watchpost      |   [6-Stream Gate] | MOUNTAIN    |
          |  ★3 Weathervane Bird   |   ===6 Latches=== | (Rock)      |
          |         ||             |   ^  ^  ^  ^  ^   | ▲6 Chimney  |
          |---------+--------------+---+--+--+--+--+---+ ★6 Boiler   |
          | 4. THE QUARRY (Magnet) |   THE CENTRAL     | 5. THE      |
          | ▲4 The Crane           |   ISLAND [G⌂]     | MARSH (Ice) |
          | ★4 Quarry Excavator    | (4-Room Cellar +  | ▲5 Sluice   |
          |         ||             |  R1-R6 Bomb Nooks)| ★5 Frost Dam|
          |---------+--------------+-------------------+-------------|
          | 1. THE BRAMBLES (Fire) |      2. THE SHORE (Decoy)       |
          | ▲1 The Old Oak         |      ▲2 The Lighthouse          |
          | ★1 Briar Owl Dam       |      ★2 Pack-Otter Sea-Lock     |
   y=728  +----------------------------------------------------------+
```

---

## 4. The Bomb-Only Active Kit (`7` Bombs, Earned on The Central Island) & Passive Tunics

> **Design Note on Kit Flexibility:** The decision that **bombs are Sneak's only
> active tools** is firm. All `7` Bombs (**Bomb** in the `4`-room Cellar +
> **Fire, Decoy, Wind, Magnet, Ice, Rock** in the `6` Bomb Nooks `R1–R6` on **The
> Central Island**) are earned before the outer Estate unlocks, so outer Trial
> Nooks (`T01–T54`) and hydrological chains can freely compose the whole kit!
> Specific secondary/off-label details outside the initial starter set remain
> open to adjustment during prototyping, and Grandma's `60` Buttons stitch
> **Satchel upgrades and Passive Tunics** (§4.8) that unlock extreme
> environmental gating without adding active buttons.

### 4.1 `0.` Bomb (Starter — The `4`-Room Cellar): Breaks & Shoves (Never Lures)
- **Fuse and shape:** `3 s`, a `+` cross reaching `1` tile (upgraded to `2` at
  `26` Buttons).
- **Primary:** breaks cracked `%` walls/chocks/plugs; flips crystal switches
  (`C`, `red ↔ blue`). **Plain Bombs do NOT lure creatures**—hitting an
  overworld lure prop (like a **Hanging Brass Bell** or a berry branch) with a
  thrown Bomb actuates that prop to emit a lure, keeping creature-luring cleanly
  separated from raw demolition.
- **Chain & physics rules:** shoves stone `Push blocks` (`P`), `W` crates, and
  Shell Tortoises `1` tile; `1st` blast hitting another live bomb **shoves** it
  across the floor (`≥ 0.35 s` fuse clamp), `2nd` blast **chain-detonates** it.

### 4.2 `1.` Fire Bomb (`R1` The Fire Nook — Central Island): Ignites, Melts & Smokes
- **Fuse and shape:** `2.6 s`, a `1`-tile burst leaving a **`5 s` burning hearth
  patch** on its centre tile.
- **Primary:** lights torches and braziers (`T`: permanent, timed, or ordered
  `I → II → III`), burns brambles (`B`), and ignites dry-grass / powder fuse
  lines (`,`, burning at **`4.0 tiles/s`** so Sneak can race ahead with `3.15
  tiles/s` walk + roll).
- **Overworld & puzzle interactions:** burning outdoor dry grass raises a **`5 s`
  line-of-sight smoke screen** that blinds Perched Watchers and temporarily
  shutters Lasers; burns wooden crates (`W`) and hanging-cage ropes; melts
  ice/snow plugs (`B → ;`); creates a **`5 s` temporary hover updraft** over a
  **heat grate**.

### 4.3 `2.` Decoy Bomb (`R2` The Decoy Nook — Central Island): Lures & Dazes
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

### 4.4 `3.` Wind Bomb (`R3` The Wind Nook — Central Island): Catapults & Launches
- **Fuse and shape:** `1.6 s` (or pop early by pressing `A` again); emits a
  `3 × 3` gust that breaks nothing and leaves a **`5 s` spinning whirlwind
  vortex** on its centre tile.
- **Primary: whirlwind catapult.** Any live item thrown or dropped into the
  **`5 s` lingering whirlwind vortex** is catapulted `3–4` tiles downwind across
  wide chasms or walls.
- **Secondary & off-label:** standing on or beside a Wind Bomb when it pops
  **blast-jumps Sneak across `1–2` pit (`^`) tiles** (landing `2–3` tiles away)
  in **all `4` cardinal directions** on flat ground (**never upward across a
  cliff**—only environmental updrafts `V`, Spring Pads `J`, `L` pillars, `m`
  mouseholes, and ramps climb cliffs); blows sand piles clear, spins wind-vane
  switches, and propels rafts and frozen ice cubes (never open flight).

### 4.5 `4.` Magnet Bomb (`R4` The Magnet Nook — Central Island): Pulls Metal & Rails
- **Fuse and shape:** `3 s` magnetic hum, ending in a non-destructive
  **magnetic polarity pulse** (`2`-tile radius).
- **Primary: continuous magnetic pull.** Projects cardinal magnetic lines up to
  `3` tiles that **pull aligned metal blocks, rolling iron spheres, iron-shelled
  Tortoises / Hulks, and live cast-iron Bombs** `1–2` tiles toward itself.
- **Interactions:** snaps onto and glides along **magnetic floor rails** (or
  rides inside a **Mine Cart** as a mobile puller); its final pulse toggles
  **iron polarity switches (`N ↔ S`)** and unlatches magnetic gates from
  outside.

### 4.6 `5.` Ice Bomb (`R5` The Ice Nook — Central Island): Freezes, Glazes & Snuffs
- **Fuse and shape:** `2.6 s`, a `3 × 3` ice nova.
- **Primary: phase-change liquids & stop currents.** Freezes deep water (`~`),
  waterfalls (`|`), and moving currents (`1–4`) into walkable ice, freezes
  shallow water (`;`) into **slick curling frost (`12 tiles/s` slide speed)**,
  and crusts molten slag/lava into **glazed crust**.
- **Interactions:** snuffs flame jets, braziers (`T`), and warm updraft vents;
  frost-coats wooden crates (`W`) with `1`-hit thermal armor so they skim across
  `'g'` grates; encases **creatures and crates for `8 s`** into kickable
  **sliding ice cubes**; and encases **Sneak for `3 s`** in **Self-Cryo
  (`Ice-Sneak`)** to slide across up to **`6` `!` spike tiles** (launched only
  from `;` slick frost or a `V` updraft) and absorb one fire/laser hit.

### 4.7 `6.` Rock Bomb (`R6` The Rock Nook — Central Island): Creates One Solid Block
- **Fuse and shape:** `2 s`; turns its centre tile into **one solid stone Rock
  block** (`1` active Rock block at a time: spawning a new one crumbles the old
  one; a plain **Bomb** shatters it).
- **Primary: portable architecture.** Weight & stopper on `O`, curling backstop
  on frost/glaze, `1`-tile stepping stone in `;`/`^`/`!` or narrow creek dam,
  windbreak casting a calm lee, laser shutter, and instant **line-of-sight
  shadow pillar** against Perched Watchers outdoors.
- **Open-world shortcut rule:** because only `1` Rock block can exist at once,
  permanent overworld shortcuts never depend on leaving a Rock block behind;
  solving an outdoor vignette drops a permanent **world drawbridge or iron
  latch** instead.

### 4.8 Grandma's `4` Stitchable Tunics (Equip `1` at a Time — Hard Gates on `4` Extreme Pockets)

To complement the active 7-Bomb kit without adding extra action buttons on a
phone screen, Grandma stitches **`4` Wearable Tunics** from **Sewing Buttons**
in **any order you choose** (§6). **Sneak wears `1` Tunic at a time** (swapped
in The Bomb Satchel), allowing fun physical tradeoffs, and each Tunic acts as a
**crisp hard gear gate on `1` extreme sub-pocket / Hidden Nook** in its matching
biome (**never** gating any `★1–★6` Headwater Automaton Dam or main biome flow):

| Tunic (`4` Total, Equip `1` at a Time) | Matching Biome & Hard-Gated Pocket | Active Physical Effect & Playful Tradeoff |
|---|---|---|
| **1. Bramble-Stitch Cloak** | **1. The Brambles** *(gates deep thorn underbrush / **`T09` Canopy Maze**)* | Lets Sneak slip unharmed through needle-thorn underbrush that normally shoos him back, and shrinks outdoor Wardens' striped sight band by `1` tile in foliage *(at the cost of catching sparks `2×` faster near open flame!)*. |
| **2. Lead-Button Waistcoat** | **3. The Cliffs** *(gates howling gale ridge to **`T27` Gull Ledge**)* | Anchors Sneak fast against howling cliff gales without being blown back, weights heavy iron treadles that normal mouse weight cannot depress, and walks underwater steps *(tradeoff: disables `1`-tile `B = Roll` gap leaps and sinks through cracked ice!)*. |
| **3. Frostwool Coat** | **5. The Marsh** *(gates sub-zero deep-freeze Icehouse pocket)* | Grants immunity to sub-zero blizzard/icehouse chill that otherwise freezes Sneak back to the threshold, and prevents foot-slip on slick frost *(tradeoff: bulky wool prevents squeezing into tight `'m'` mouseholes while worn!)*. |
| **4. Cinderweave Apron** | **6. The Mountain** *(gates white-hot **`T53` Kiln Vent Field** apron)* | Grants immunity to superheated kiln floors and cinder aprons on **The Mountain** *(tradeoff: stiff fireproof weave slows swimming/raft-paddling if worn in water)*. |

*(Biomes **2. The Shore** and **4. The Quarry** intentionally have zero Tunic
hard gates—every inch of those two biomes is `100%` solvable with the 7-Bomb
kit on Visit 1.)*

---

## 5. Nooks, Lookouts, Outdoor Automaton Dams & The Clocktower

Full catalog and room-by-room plans: [`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md)
and [`OVERWORLD.md`](OVERWORLD.md).

| # | Biome / Act | Dominant Bomb (`+ Cross-Kit Mixes`) | Trial Nooks & Lookout | Headwater Automaton Dam (`★1–★6`) | Stream Fed to Clocktower Gate & Buttons |
|:-:|---|---|:---:|---|---|:---:|
| **0** | **The Cellar** *(Act 0)* | **Roll → `0. Bomb`** | `4` `11 × 13` Cellar rooms | — | **The Bomb Satchel (`Bomb`)** & exit onto **The Central Island** |
| **0b** | **The Central Island (`The Garden`)** *(Act 1)* | **Teaches `1–6` (`Fire, Decoy, Wind, Magnet, Ice, Rock`)** | **`6` Bomb Nooks (`R1–R6`)** + Central Overlook | **Garden Gatekeeper Beetle & Central Sluice** | **All `7` Bombs**, **Central Map Reveal**, & drops bridges into the **`6` Outer Biomes** |
| **1** | **The Brambles** | **`1. Fire Bomb`** | `T01–T09` (`9`) + **`▲1` The Old Oak** | **`★1` The Briar Owl Dam** *(Canopy Sunbeam & Smoke Sluice)* | **Stream 1: Briar Brook** + **`10` Buttons** (`9` Nooks + `1` Dam) |
| **2** | **The Shore** | **`2. Decoy Bomb`** | `T10–T18` (`9`) + **`▲2` The Lighthouse** | **`★2` The Pack-Otter Sea-Lock** *(Tidal Cove & Fresnel Gate)* | **Stream 2: The Tidal Canal** + **`10` Buttons** (`9` Nooks + `1` Dam) |
| **3** | **The Cliffs** | **`3. Wind Bomb`** | `T19–T27` (`9`) + **`▲3` The Watchpost** | **`★3` The Weathervane Bird Dam** *(Cliff Cistern)* | **Stream 3: The Cliff Runnel** + **`10` Buttons** (`9` Nooks + `1` Dam) |
| **4** | **The Quarry** | **`4. Magnet Bomb`** | `T28–T36` (`9`) + **`▲4` The Crane** | **`★4` The Quarry Excavator Dam** *(Quarry Pit Rim)* | **Stream 4: The Quarry Sluice** + **`10` Buttons** (`9` Nooks + `1` Dam) |
| **5** | **The Marsh** | **`5. Ice Bomb`** | `T37–T45` (`9`) + **`▲5` The Sluicehouse** | **`★5` The Frost Automaton Dam** *(Weir & Icehouse Yard)* | **Stream 5: The Marsh Cascade** + **`10` Buttons** (`9` Nooks + `1` Dam) |
| **6** | **The Mountain** | **`6. Rock Bomb`** *(+ Thermal/Laser)* | `T46–T54` (`9`) + **`▲6` The Chimney** | **`★6` The Boiler Serpent Dam** *(Furnace Yard)* | **Stream 6: The Hot-Spring Flume** + **`10` Buttons** (`9` Nooks + `1` Dam) |
| **Finale** | **The Clocktower** *(North Apex)* | **All 7 Bombs** *(Unsealed by all `6` Streams)* | **`4` Single-Screen `22 × 26` Floors (`1F–4F`)** | `3F` **The Tin Guard** → `4F` **Squeak (Your Brother)** | **Finale** |

---

## 6. Collectibles, Fast-Travel & Player-Choice Economy

1. **Grandma's Sewing Buttons (`60` Total = `10` per Outer Biome, Player-Choice Menu):**
   - **`54`** from the `54` Single-Screen **Trial Nooks (`T01–T54`, `9` per
     Biome)** + **`6`** from the **`6` Outdoor Headwater Automaton Dams
     (`★1–★6`, `1` per Biome)**.
   - **Spend in ANY Order:** Because **The Estate Ring Road** lets you explore
     all `6` Outer Biomes in any order, Grandma's **Pattern Book** lets you
     spend Buttons **in whatever order fits the biome you're exploring** (`60`
     Buttons total buys the entire shop):
     - **`4` Wearable Tunics (`8` Buttons each = `32` Buttons):**
       *Bramble-Stitch Cloak*, *Lead-Button Waistcoat*, *Frostwool Coat*, and
       *Cinderweave Apron* (equip `1` at a time; §4.8).
     - **`3` Bomb Satchel Upgrades (`8` + `10` + `10` = `28` Buttons):**
       Live Bombs **`2 → 3`** (`8`), Bomb Blast Reach **`1 → 2` tiles** (`10`),
       and Live Bombs **`3 → 4`** (`10`).
     - **All `60` Buttons Collected Bonus:** Unlocks the **Golden Thread Cape**
       & opens the secret Cellar mousehole to the **Developer Proving Grounds**.
2. **Lean "Korok-Scale" Overworld Button Micro-Puzzles (`Buttons Only` — No Separate Bead/Thimble Currency):**
   - `5–10 second` wordless perceptual anomalies tucked every `2–3` viewports
     across the Estate (missing pebble in a ring → `Rock`, jammed weathervane →
     `Wind`, unlit lantern → `Fire`, buried tin cap → `Magnet`, unfrozen lily
     gap → `Ice`, shy critter → `Decoy`) award **Buttons** directly—keeping
     **Grandma's Sewing Buttons** as the single unified currency everywhere.
3. **Mouse-House Curio Trophies (`12–18` Total = `2–3` per Outer Biome):**
   - Iconic oversized toybox/household relics (*Grandma's Pocketwatch, Silver
     Thimble, Spectacles, Brass Compass, Music-Box Key, Porcelain Teacup*) at
     the end of quirky off-road vignettes. **Instant Tag & Haul:** tap `A` to
     clip a red thread-tag onto the Curio, zipping it home to display on
     Grandma's shelves!
4. **`8` Map Fast-Travel Spools + Physical World-Knitting Shortcuts:**
   - **Map Fast-Travel is restricted strictly to `8` nodes:** **Grandma's Mouse
     House** + **Central Overlook (`▲0`)** + the **`6` Roadside Lookouts
     (`▲1–▲6`)** (never at individual Nooks!).
   - Instead, Nooks and off-road excursions kick open **permanent physical
     shortcuts** (unrolling one-way **Spool Zip-Lines** down `3`-row cliffs,
     unbarring gates, uncorking `m` mouseholes, lighting `1:1` Underworld
     **Lantern Roots**), keeping **The Ring Road**, **`6.5 tiles/s` Aqueduct
     Rafts**, **Mine-Cart lines**, and **Underworld caves** vital all game long!
