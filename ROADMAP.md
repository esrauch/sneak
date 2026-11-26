# Sneak & Squeak: Clean-Slate Roadmap

Implementation burn-down for ***Sneak & Squeak*** across [`GAME.md`](GAME.md),
[`TECHNICAL.md`](TECHNICAL.md), [`OVERWORLD.md`](OVERWORLD.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md), and
[`INSPIRATION.md`](INSPIRATION.md).

---

## Phase 1: Project Scaffold, Headless `60 Hz` Core & Sprite-Zelda Elevation

- [ ] **1.1 TypeScript + Vite + PixiJS WebGL + Vitest scaffold:**
  - Strict TypeScript, ESLint (no unbounded loops, no non-null assertions),
    Prettier, and portrait phone frame (`#topbar`, `#stage`, `#dialogue-strip`,
    `#controls` two-thumb joystick + `B`/`A` + Quick-Swap Bomb Pill + Zoom/Map
    Pill).
- [ ] **1.2 Deterministic `60 Hz` movement, elevation & starter Bomb physics
      (`src/game/`):**
  - **Sneak** movement (`3.15 tiles/s`, corner sliding, input buffer),
    `B = Roll` (`2` tiles in `0.25 s`, `1`-tile gap/spike leap), `A = Pull →
    B = Drop / A = Throw` over `'='` fences, and `0`-damage `1`-tile self-
    knockback hop.
  - Pure-2D *Link's Awakening* / *Oracle* cliff-ribbon pseudo-elevation (no
    stored `0 / 1 / 2` tile levels and **no closed-contour requirement**:
    directional `ledgeS/E/W/N` cliff ribbons, **rounded lip end-caps
    `ledgeCapW/E/N/S`**, wall/tree T-junctions, **stackable `1–3`-row
    `ledgeFace` walls**, cardinal `0.45 s` `S/E/W` ledge hops spanning `1–3`
    face rows into ground or `1:1` well/sinkhole entrances, **local
    line-of-flight `Δ` tracking** on thrown bombs & Lasers, ramps `n/s/e/w`,
    raisable `'L'` floor pillars, local `lower`/`upper` bridge sub-layers, `m`
    cliff mouseholes, Spool lines, and fixed local updrafts).
- [ ] **1.3 Active 7-Bomb kit & `4` wearable Tunics (equip `1` at a time):**
  - **Bomb, Fire Bomb, Decoy Bomb, Wind Bomb, Magnet Bomb, Ice Bomb, Rock Bomb**
    (`1` active Rock max) + `4` equip-one-at-a-time Tunics with physical
    tradeoffs (*Bramble-Stitch Cloak*, *Lead-Button Waistcoat*, *Frostwool
    Coat*, *Cinderweave Apron*).

---

## Phase 2: Pure-2D PixiJS Sprite Renderer, `32 × 32` Chunk Cache & Grandma's Map

- [ ] **2.1 `16 × 16` GBC/`OoA`-style `RGB555` tile & sprite renderer:**
  - Zone palettes, `8 × 8` quarter-tile blob autotiling, `2×` landmark terrain
    features (`4 × 4` canopy trees, `2 × 2` braziers/stairs/Wardens), and custom
    PixiJS WebGL G-buffer lighting (normal-mapped point lights, directional &
    height-aware contact shadows, water reflections, emissive-only bloom).
- [ ] **2.2 `32 × 32`-tile chunk cache (`16 × 23` chunks across `484 × 728`
      tiles) & height-capped camera (`camera.ts`, `chunkedGbc.ts`):**
  - Lazy `512 × 512 px` albedo + G-buffer chunk baking with `1–2`-tile halo,
    dirty-chunk invalidation on tile state diffs, and viewport actor culling
    (`< 2 ms/frame`).
  - Discrete integer zoom steps (`1×` Play `22 × 26`, `0.5×` Survey `44 × 52`,
    `0.25×` Wide `88 × 104` on Overlook ridges, and `'map'` crossfade at
    Lookout tops), pure continuous scrolling across the `484 × 728` Estate &
    `1:1` Underworld (zero flip-screens or boundary-reset boxes), active-horizon
    `60 Hz` simulation (`~5 × 5` chunks + live wavefronts/carts/lasers), and
    Edge-of-Screen Beacons.
- [ ] **2.3 Grandma's Map (`parchmentMap.ts`):**
  - Hand-inked parchment layer, *BotW*-style Lookout terrain/road/stream inking
    (`▲0–▲6`, **zero** unfound-Nook icon vomit), blank parchment fog, **`8`
    Fast-Travel Spool hubs** (Mouse House + `▲0–▲6`), expandable **Sewing Pins**
    (upgraded via **Lost Beads**), and **The Red Thread** route trail.

---

## Phase 3: Clockwork / Toybox Stealth Overworld & The `484 × 728` Estate

- [ ] **3.1 Toybox stealth sensory engine, Overworld Lure Props & Immortal
      Wardens (`0` bomb damage):**
  - Two-tone ground sight bands (solid near-band + striped cover-occluded far-
    band), through-wall acoustic lures (**Decoy Bomb** `♪` + **Overworld Lure
    Props**: **Hanging Brass Bells**, **Berry / Acorn Bushes**, **Water Taps**;
    plain **Bomb** strictly breaks/shoves and never lures), line-of-sight
    **Fire** dry-grass smoke curtains (`5 s`) & **Rock** shadows, `1.5 s` `?`
    curiosity beat, and `0.35 s` non-punitive shoo-back.
  - All 6 Immortal Warden archetypes built on the **4 modular pixel-art rigs**
    with procedural 2D animation juice (`hopZ` arcs, squash-and-stretch, `40 ms`
    hit-stop).
- [ ] **3.2 Layout of `The Central Island` (*Great Plateau* Hub), The `6` Outer
      Biomes (`484 × 728` tiles), The `1:1` Underworld (`~25–30` screens) & The
      `6` Biome Streams (`N = 6`) → `The Clocktower Gate` (`OVERWORLD.md`
      §2.4–2.5):**
  - **Act 0 (`The Cellar`, `4` rooms, `11 × 13`) → Act 1 (`The Central Island`
    housing all `6` Bomb Nooks `R1–R6` + Central Overlook):** solving `R1–R6`
    unlocks the full **7-Bomb Kit**, reveals the surrounding world, and drops
    the bridges/sluices into **Act 2 (`The 6 Outer Biomes`)**.
  - **The Unblocked Estate Ring Road & `6` Sealed-Border Outer Biomes** (**1.
    The Brambles** [`Fire`], **2. The Shore** [`Decoy`], **3. The Cliffs**
    [`Wind`], **4. The Quarry** [`Magnet`], **5. The Marsh** [`Ice`], and **6.
    The Mountain** [`Rock`]): **all inter-biome surface boundaries are 100%
    untraversable natural terrain** (chasms, deep rivers, ridges, canopy walls,
    and the Central Island moat) **except for the slightly winding, completely
    unblocked cobblestone Ring Road (+ `5` Central Island Feeder Bridges)**,
    with **every biome's Lookout (`▲1–▲6`) sitting directly on the Ring Road**,
    while `54` Trial Nook entrances (`T01–T54`, **`9` per biome**), Immortal
    Wardens, declarative `HydrologyGraph` wavefronts (`12 tiles/s`), Y-junction
    aqueduct bypasses, `6.5 tiles/s` downstream raft transit, and **`6` Outdoor
    Headwater Automaton Dams (`★1–★6`)** sit off-road inside the self-contained
    biome interiors (with secret cross-biome bypasses restricted strictly to the
    `1:1` Underworld caves below).
  - **The `1:1` Underworld (`zone: 'underworld'`, `484 × 728` coordinate grid
    with `~25–30` carved screen-equivalents):** **The Grand Cistern** central
    subterranean hub + **`6` Regional Bypass Caves & Inverted-Siphon Culverts**
    (`1–4` screens each, sparse `32 × 32` chunks capped at `1×`/`0.5×` zoom),
    with **in-place `(x, y)` layer transitions**, **cross-cavern & `1:1`
    skylight soft-hint windowing**, `1:1` surface ↔ underground water coupling,
    **Lantern Roots** (`Fire`), and a dashed `1:1` under-layer on **Grandma's
    Map**.

---

## Phase 4: Puzzle Lab & The `60` Single-Screen `22 × 26` Nooks

- [ ] **4.1 Puzzle Lab staged solver, intent critic & human review queue
      (`tools/puzzle-lab/`):**
  - Certify `2–3`-stage single-screen `22 × 26` (`14 × 18` interior, zero
    scrolling, zero guard patrols) Nook rooms against the `[P]` / `[S]` / `[O]`
    matrix (`PUZZLE_MECHANICS.md`), replaying intended stages, rejecting
    tempting wrong plans, and verifying walk-out safety and rune-trace
    legibility.
- [ ] **4.2 Author, review & export all `60` Nooks:**
  - **`6` Bomb Nooks (`R1–R6` on The Central Island):** **The Fire Nook, The
    Decoy Nook, The Wind Nook, The Magnet Nook, The Ice Nook, The Rock Nook**.
  - **`54` Trial Nooks (`T01–T54`, `9` per Outer Biome across all `6` Biomes):**
    awarding `1` Grandma's Button each (`9` Nook Buttons + `1` Headwater Dam
    Button = **`10` Buttons per Biome × `6` Biomes = `60` Buttons**) for Satchel
    & **Passive Tunic** stitching.

---

## Phase 5: The `4`-Room Cellar, The `6` Outdoor Automaton Dams & The `4`-Floor Clocktower

- [ ] **5.1 `0. The Cellar` (`4` rooms, `11 × 13`)** under the Mouse House on
      **The Central Island** → **The Bomb Satchel (`Bomb`)**.
- [ ] **5.2 The `6` Outdoor Headwater Automaton Dams (`★1–★6` Courtyards on the
      Continuous Estate):**
  - **`★1` The Briar Owl Dam** (*The Brambles*), **`★2` The Pack-Otter
    Sea-Lock** (*The Shore*), **`★3` The Weathervane Bird Dam** (*The Cliffs*),
    **`★4` The Quarry Excavator Dam** (*The Quarry*), **`★5` The Frost Automaton
    Dam** (*The Marsh*), and **`★6` The Boiler Serpent Dam** (*The Mountain*)—
    each awarding `1` Master Button and releasing its Biome Stream (`Stream
    1–6`) toward **The Clocktower Gate**.
- [ ] **5.3 `The Clocktower` Finale (`4` Single-Screen `22 × 26` Floors,
      `1F–4F`, Zero Scrolling):**
  - Unsealed when all **`6` Biome Streams (`N = 6`)** spin the **Six Hydraulic
    Waterwheel Latches** of **The Clocktower Gate**:
    `1F` **The Waterwheel Intake** → `2F` **The Pendulum Gearworks** → `3F`
    **The Mainspring Vault (`The Tin Guard`)** → `4F` **The Clocktower Belfry
    (`Squeak`)**.
- [ ] **5.4 Automated full-campaign no-softlock & phone-portrait `60 fps`
      sign-off.**
