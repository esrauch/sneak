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
  - Pure-2D sprite-Zelda pseudo-elevation (no stored `0 / 1 / 2` tile levels:
    directional one-way `ledgeS/E/W/N` cliff-edge tiles, cardinal `0.45 s`
    `S/E/W` ledge hops with `hopZ` arc over ground shadow, **relative traversed
    cliff-delta `Δ` tracking on thrown/launched bombs**, ramps `n/s/e/w`,
    raisable `'L'` floor pillars, local `lower`/`upper` bridge sub-layers, `m`
    cliff mouseholes, Spool lines, and fixed local updrafts).
- [ ] **1.3 Active 7-Bomb kit & candidate passive Tunic hooks:**
  - **Bomb, Fire Bomb, Decoy Bomb, Wind Bomb, Magnet Bomb, Ice Bomb, Rock Bomb**
    (`1` active Rock max) + passive Tunic state flags (*Frostwool Coat*,
    *Cinderweave Apron*, *Lead-Button Waistcoat*, *Bramble-Stitch Cloak*).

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
    Lookout tops), `~0.25 s` soft camera lock on Outdoor `22 × 26` Puzzle
    Frames, and Edge-of-Screen Beacons.
- [ ] **2.3 Grandma's Map (`parchmentMap.ts`):**
  - Hand-inked parchment layer, regional Lookout inking (`▲1–▲8`), blank
    parchment fog, glowing **Spool** fast-travel (`68` nodes), 4-colour **Sewing
    Pins**, and **The Red Thread** route trail.

---

## Phase 3: Clockwork / Toybox Stealth Overworld & The `484 × 728` Estate

- [ ] **3.1 Toybox stealth sensory engine & Immortal Wardens (`0` bomb
      damage):**
  - Two-tone ground sight bands (solid near-band + striped cover-occluded far-
    band), through-wall acoustic rings (`Decoy` `♪`, `Bomb` boom, **Brass
    Bells**), line-of-sight **Fire** dry-grass smoke curtains (`5 s`) & **Rock**
    shadows, `1.5 s` `?` curiosity beat, and `0.35 s` non-punitive shoo-back.
  - All 6 Immortal Warden archetypes (**Shell Tortoise** rideable moving ferry
    platform, **Gatekeeper Beetle / Gardener Automaton** with tidy gate-
    unlatching compulsion, **Dozing Toad / Badger** sluice/geyser roadblock,
    **Perched Watcher**, **Iron Hulk & Lane Charger**, and **Magpie /
    Pack-Otter Thief**) + clicky outdoor contraptions (chocked rolling logs/
    boulders, dam/culvert sluices, hanging brass bells, counterweight
    drawbridges), persisted per chunk once tamed or socketed.
- [ ] **3.2 Layout of The Seamless Estate (`484 × 728` tiles), The Underworld
      Connector Layer (`~25–30` screens) & The `8` Streams → `4` Great Aqueducts
      Hydrological Machine (`OVERWORLD.md` §2.4–2.5):**
  - **The Garden** (housing **Mouse House & The Cellar**), **The Meadow**, **The
    Brambles**, **The Snowfield**, **The Quarry**, **The Stream**, **The
    Shore**, **The Mountain**, **The Cliffs**, and **The Terrace**, wired with
    `8` Lookouts (`▲1–▲8`), `60` Nook entrances (`R1–R6` + `T01–T54`), **Waterwheel
    Territory Gates**, **`4` Confluence Locks**, **`4` Outdoor `22 × 26`
    Headwater Automaton Dams**, and the **Four Hydraulic Waterwheel Latches** of
    **The Clocktower Gate**.
  - **The `1:1` Underworld (`zone: 'underworld'`, `484 × 728` coordinate grid
    with `~25–30` carved screen-equivalents):** **The Grand Cistern** central
    subterranean hub + **`8` Regional Bypass Caves & Inverted-Siphon Culverts**
    (`1–3` screens each, sparse `32 × 32` chunks capped at `1×`/`0.5×` zoom),
    with **in-place `(x, y)` layer transitions** (`surface ↔ underworld` at the
    identical `(x, y)` tile), **cross-cavern & `1:1` skylight soft-hint
    windowing** (glimpsing adjacent unreached cave structures and surface well
    shafts), `1:1` surface ↔ underground water coupling, **Lantern Roots**
    (`Fire`), and a dashed `1:1` under-layer on **Grandma's Map**.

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
  - `6` Bomb Nooks (`R1–R6` at `3, 8, 15, 24, 34, 45` Buttons: **The Fire Nook,
    The Decoy Nook, The Wind Nook, The Magnet Nook, The Ice Nook, The Rock
    Nook**).
  - `54` Trial Nooks (`T01–T54`, awarding `1` Grandma's Button each, including
    `~8–10` **Hidden Nooks** whose outdoor toybox/frame approach is the trial).

---

## Phase 5: The Cellar, The `4` Outdoor Automaton Dams & The `4`-Floor Clocktower

- [ ] **5.1 `0. The Cellar` (`5` rooms, `11 × 13`)** under the Mouse House →
      **The Bomb Satchel (`Bomb`)**.
- [ ] **5.2 The `4` Outdoor Headwater Automaton Dams (`22 × 26` Soft-Locked
      Frames):**
  - **The Frost Automaton Dam** (*The Icehouse Yard*), **The Quarry Excavator
    Dam** (*The Quarry Pit Rim*), **The Boiler Serpent Dam** (*The Furnace
    Yard*), and **The Weathervane Bird Dam** (*The Cliff Cistern*)—each a
    3-phase puzzle duel that awards `1` Button and releases its Great Aqueduct
    toward **The Clocktower Gate**.
- [ ] **5.3 `The Clocktower` Finale (`4` Single-Screen `22 × 26` Floors,
      `1F–4F`, Zero Scrolling):**
  - Unsealed when all **`4` Great Aqueducts (`8` Zone Streams)** spin the **Four
    Hydraulic Waterwheel Latches** of **The Clocktower Gate** on **The Terrace**:
    `1F` **The Waterwheel Intake** → `2F` **The Pendulum Gearworks** → `3F`
    **The Mainspring Vault (`The Tin Guard`)** → `4F` **The Clocktower Belfry
    (`Squeak`)**.
- [ ] **5.4 Automated full-campaign no-softlock & phone-portrait `60 fps`
      sign-off.**
