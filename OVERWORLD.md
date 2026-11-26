# Overworld: The Estate (Seamless `484 × 728` World)

The companion to [`GAME.md`](GAME.md), [`TECHNICAL.md`](TECHNICAL.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md), and
[`INSPIRATION.md`](INSPIRATION.md):
one seamless **pure-2D orthographic sprite-based estate** (`zone: 'estate'`)
measuring **`22 × 28` screen-equivalents (`484 × 728` tiles**, `16 × 23` cached
`32 × 32` chunks, `~490` land screen-equivalents), containing **The Central
Island (`The Garden`)** *Great Plateau* starter hub (`4`-room Cellar + all `6`
Bomb Nooks `R1–R6`), the **`6` Outer Biomes** (**The Brambles, The Shore, The
Cliffs, The Quarry, The Marsh, The Mountain**—each the dominant showcase for one
of the `6` Special Bombs), **`6` Lookouts (`▲1–▲6`)**, **`54` Trial Nooks
(`T01–T54`, `9` per biome)**, open-ended **Clockwork / Toybox Stealth
Vignettes**, **`6` Outdoor Headwater Automaton Dams (`★1–★6`)**, and the **`6`
Biome Streams (`N = 6`)** that spin **Waterwheel Gates** to unlock territories
and all converge on the **Six Hydraulic Waterwheel Latches** of **The Clocktower
Gate**.

---

## 1. Core Overworld Rules

1. **Pure 2D Orthographic Sprite Art & Delta-Tracked Pseudo-Elevation ONLY:**
   - Rendered on **PixiJS WebGL** using cached `32 × 32`-tile albedo and
     G-buffer `RenderTexture` chunks (`TECHNICAL.md` §2). **Zero 3D meshes,
     zero 2.5D billboards, zero camera tilt, zero Three.js, and no stored
     `0 / 1 / 2` tile-height grid.**
   - Elevation uses flat `16 × 16` tiles where cliffs are simply **directional
     one-way ledge tiles** (`ledgeS`, `ledgeE`, `ledgeW`, and un-hoppable
     `ledgeN` rims): Sneak hops one-way down `S/E/W` ledges (`0.45 s` `hopZ` arc
     over a grounded shadow), while **thrown/launched bombs track their relative
     traversed cliff delta (`Δ`)** (`+1` crossing a ledge high → low, `-1`
     crossing low → high, blocked if `Δ < 0`; `TECHNICAL.md` §3). Overhead spans
     use local `lower` / `upper` bridge collision sub-layers.
2. **Pacing & Scale (`484 × 728` Tiles — `2×` Nook Density, `0.5×` Count & Size):**
   - At Sneak's `3.15 tiles/s` walking speed, crossing edge to edge takes
     **`~2.6 min` E–W × `~3.9 min` N–S** (`~2:3` portrait aspect ratio).
   - Nearest Nooks sit **`~8.2` land screens (`~110–140` tiles, `~40 s`)**
     apart, with toybox stealth vignettes, world shortcuts, Lookouts, caves,
     wells, and Lost Thimbles giving Sneak a reason to stop every `20–30 s`
     without mounts or gliders (supplemented by puzzle-unlocked mine-cart lines,
     rafts, and rideable Shell Tortoise ferries).
3. **Orthographic Zoom Camera, Beacons & Grandma's Map:**
   - **`1×` Play zoom (`22 × 26` tiles = `352 × 416 px`):** crisp integer-scaled
     pixel art for solving; always available.
   - **`0.5×` Survey zoom (`44 × 52` tiles = `2 × 2` screens):** walkable travel
     view outside locked `22 × 26` frames.
   - **`0.25×` Wide zoom (`88 × 104` tiles = `4 × 4` screens):** allowed when
     Sneak stands on designated **Overlook** ridges or Lookout platforms.
   - **`Map` zoom (`'map'`, Grandma's Map):** hand-inked cartographic parchment
     showing contour cliff rings, streams, landmark sketches, blank parchment
     fog for un-inked zones, glowing **Spools** (every solved Nook and climbed
     Lookout), player-placed **Sewing Pins** (`red`, `blue`, `gold`, `green`),
     and Sneak's stitched **Red Thread**. Unlocked per zone by climbing that
     zone's **Lookout (`▲1–▲8`)** and viewable any time for inked zones.
   - **Edge-of-Screen Beacons:** nearby unvisited Nooks, Lookouts, and Sewing
     Pins project directional markers onto the viewport border.
4. **The Surface + Underworld *Are* the Macro-Dungeon (Fixed Single-Screen Nooks & Clocktower):**
   - There are **no separate 15–24-room legacy indoor dungeons**. Instead, the
     seamless **Surface Estate (`zone: 'estate'`, `484 × 728` tiles)** and its
     compact **Underworld connector layer (`zone: 'underworld'`, `~25–30`
     screen-equivalents: `The Grand Cistern` hub + `8` Regional Bypass Caves &
     Inverted-Siphon Culverts)** form one interconnected 2-layer hydrological
     puzzle garden (§2.4, §2.5).
   - Stepping into any Nook archway (`R1–R6` or `T01–T54`) or **The Clocktower**
     (`1F–4F`) enters a **strictly fixed `1 × 1` (`22 × 26` screen, `14 × 18`
     interior) pure puzzle box with zero camera scrolling and zero stealth guard
     patrols**. Camera scrolling lives strictly on the seamless **Surface** and
     **Underworld** exploration layers.
5. **Outdoor `22 × 26` Soft-Locked Puzzle Frames & the 1-Active-Rock Rule:**
   - Walking into an `OutdoorPuzzleFrameSpec` (`22 × 26` rect) eases the camera
     (`~0.25 s`) to frame that `22 × 26` box at `1×` Play zoom; walking out
     restores free zoom and **resets frame-local props** cleanly.
   - Because `Rock Bomb` maintains at most **`1` active Rock block** at once,
     permanent open-world shortcuts never rely on leaving a Rock block behind.
     Instead, outdoor puzzles permanently break `%` walls, burn `B` brambles,
     tame/socket an Immortal Warden, or release counterweighted **world
     drawbridges and iron latches** saved as per-chunk diffs.
6. **Spatial-Only Weather, Candidate Tunic Gates & Underground Caves/Wells:**
   - Weather is **spatial-only** (fixed by geography, never a random clock):
     rain basins douse Fire and fill channels, cliff and shore wind lanes bias
     Wind items and embers, frost pockets ice over shallows, and storm ridges
     strike metal blocks positioned with **Magnet**.
   - Extreme environmental sub-zones (deep blizzard pockets in **The
     Snowfield**, white-hot kiln aprons on **The Mountain**, underwater steps in
     **The Stream / The Sea Caves**, and gale ledges at **The Cliffs**) can be
     crossed either via clever active-bomb chains *or* relaxed permanently once
     Grandma stitches the matching **passive Tunic** (`GAME.md` §4.8).

---

## 2. Clockwork / Toybox Stealth: Immortal Wardens & Contraptions

Inspired by *Untitled Goose Game*, *Hitman*, *Ghost Trick*, *Shadow Tactics*,
*Mark of the Ninja*, and *Wario Land II/3*'s "immortal enemies as traversal
hardware" (`INSPIRATION.md` Part I), outdoor encounters never ask you to fight
trash mobs on a touchscreen:

### 2.1 Honest 2D Sensory Grammar & Overworld Lure Props
- **Two-Tone Ground Sight Bands:** `1–2`-tile solid inner band (spots Sneak even
  in cover) + `3–5`-tile striped outer band (100% hidden inside tall grass,
  canopy shadow, `Rock` shadow pillars, or `5 s` **Fire** dry-grass smoke).
- **Through-Wall Sound vs. Line-of-Sight Light/Smoke (Plain Bombs Never Lure):**
  **Plain `Bomb` blasts strictly break (`%`) and shove (`1` tile)—they do NOT
  lure creatures.** Instead, acoustic lures come strictly from **Decoy Bomb**
  (`♪`, `5 s` continuous chatter) and **Overworld Lure Props** (ringing a
  **Hanging Brass Bell** by hitting it with a thrown bomb, shaking a **Berry /
  Acorn Bush** into water, turning a **Water Tap**, or snuffing a courtyard
  brazier with **Ice** to trigger a Gatekeeper's tidy compulsion). Acoustic
  lures pass through walls, hedges, and closed gates, whereas **Fire** smoke
  curtains, lit braziers, and **Rock** pillars obey strict line of sight.
- **`1.5 s` `?` Curiosity Telegraph & `0.35 s` Non-Punitive Shoo-Back:** No
  instant failure or health loss; getting spotted simply startles/shoos Sneak
  back `0.35 s` to the nearest bush, `m` mousehole, or threshold.

### 2.2 Immortal Warden Archetypes: Compulsions, *Out* of the Way & *Into* a Role

| Warden Archetype | Tidy Compulsion (*Goose Game* / *Hitman* Rule) | Displace *Out* of the Way | Push / Lure *Into* a Spot to Unlock |
|---|---|---|---|
| **Shell Tortoise** *(Stream, Meadow Pond, Furnace Moat)* | Waddles straight toward **Decoy Bomb** chirps or floating berries; iron-rimmed shell answers to **Magnet** pull and `1`-tile **Bomb** shoves. | Lure off a narrow stepping-stone ford or reverse its rail march with a **Rock** block. | **Rideable Moving Ferry Platform:** Shove, lure, **Magnet**-pull, or frost-slide the Tortoise *into* deep water (`~`), mud, lava, or spike marshes (`!`)—it tucks in and paddles steady bank-to-bank laps so **Sneak (or a ticking bomb) can ride its flat shell across!** |
| **Gatekeeper Beetle / Gardener Automaton** *(Garden, Brambles, Quarry)* | **Must keep its courtyard tidy:** if a brazier is snuffed (`Ice`), a `W` crate blocks its lane, or a Brass Bell rings outside its gate, it **unlatches its own gate from the inside** to go fix it. | Lock it *out* of its own yard (*Goose Game* style!) by luring it through the gate with a **Decoy Bomb** and dropping the latch behind it, or bowl it aside with a chocked rolling log. | Trick it into **pushing a heavy crate across a mouse-blocked `'g'` grate** while "tidying" its lane, or pen it onto a giant `O` counterweight plate. |
| **Dozing Toad / Badger Roadblock** *(Meadow Culvert, Stream Weir, Mountain)* | Sleeps dead across narrow passes; impervious to pokes, waking only for sudden water surges, hot steam, or ringing bells. | Crack an upstream **dam / culvert `%` sluice** to wash it downstream into a pond, or smoke it out by igniting dry grass (`,`) upwind. | Roll or wash it **onto a geyser / steam cap**, pressurizing an adjacent **local updraft (`lift`)** column so Sneak and dropped bombs float `+2` cliff tiers up! |
| **Perched Watcher** *(Snow Owl, Clockwork Crow, Gull)* | Scans a clearing from a high perch above a cliff ring; swoops to shoo Sneak back if seen in the open. | Ignite a `,` dry-grass patch with **Fire** to raise a **`5 s` opaque smoke curtain**, or place a **Rock** shadow pillar to eclipse its sight cone. | Lure it down with a **Decoy Bomb** onto a **suspended cage perch or counterweight beam**, where its weight pulls open a Nook shutter or drops a rope bridge. |
| **Iron Hulk & Lane Charger** *(Clockwork Boar, Quarry Ram)* | **Charger** sprints strictly in a cardinal line when baited; **Iron Hulk** inches toward magnetic fields or slides when frozen on slick frost. | Bait a Charger across **Ice**-frosted shallows (`;`) so it skids helplessly past you into a mud ditch. | **Living Bridge & Battering Ram:** Bait a Charger into **smashing a `%` cliff seam or driving a log wedge home**, or pull/slide an Iron Hulk *into* a `1`-tile trench so its flat iron back becomes a permanent stepping-stone bridge! |
| **Magpie / Pack-Otter Thief** *(The Shore, The Stream)* | Compulsively snatches shiny loose **iron spheres, keys, or ticking bombs** and carries them back to its burrow/nest. | Distract with a **Decoy Bomb** in the opposite direction while Sneak slips past its nest. | **Remote Bomb / Metal Courier:** Drop a live **Bomb** or iron sphere where the thief will snatch it and carry it through a mouse-inaccessible gap right into a barred `%` blockade! |
| **Light-Shy Cave Crab / Shadow Sentry** *(Underground Wells, Sea Caves, Icehouse)* | Retreats away from any active light source (`5 s` **Fire** hearth patch, lit brazier `T`, or **Laser** beam). | Herd out of a narrow dark tunnel by lighting a brazier or tossing a **Fire Bomb** behind it. | **Light-Herded Weight:** Use a trail of **Fire** patches or a rotated **Laser** as a moving fence to herd the creature onto a dark recessed floor switch (`O`)! |

### 2.3 Landscape-Scale Upstream → Downstream Causal Chains (`PUZZLE_MECHANICS.md` §2)

Outdoor vignettes and Nook approaches are built from five interlocking
environmental systems (`PUZZLE_MECHANICS.md` §2.1–2.5):
1. **Water Hydrology (`Source → Stream → Basin`):** Damming an upstream creek
   throat (with a felled log, rolled boulder, or **Rock** plug) or freezing a
   **Waterfall (`|`)** with **Ice** stops the downstream current (`1–4`) **and
   drains deep water (`~`) into walkable shallow water (`;`)**—grounding
   respawning drift-rafts and swimming **Shell Tortoises** in place as fixed
   stepping-stone bridges, exposing submerged paths/switches/mouseholes (`m`),
   and halting downstream **Waterwheels** (or diverting the water into a dry
   Y-junction fork!). Conversely, melting an upstream snow/ice plug with **Fire**
   births a new waterfall and floods a dry creek bed.
2. **Timber, Boulders & Pulleys:** Bombing notched trees (`%`) or boulder chocks
   drops **Multi-Role Logs** (ravine bridges, creek dams, floating drift-rafts,
   or Warden-bowling rams) and **Rolling Boulders** (steerable mid-run via
   **Rock** backstops, crystal pegs, or `90°` turntables into pits or creek
   throats), paired with **Rope-Suspended Loads & Counterweight Pulleys**.
3. **Fire, Smoke, Steam & Ice Ecology:** Downwind `,` grass fires raise **`5 s`
   smoke clouds** that both blind Perched Watchers and temporarily shutter
   **Laser** beams; capping one steam/geyser vent redistributes pressure to boost
   its sister vent into a cliff-climbing **`lift` updraft** (`Δ += 1..2`); and
   **Fire / Lasers** thaw frozen waterwheels, turntables, and dormant Tortoises.
4. **Wind-Vane Turbines & Calm-Lee Inversion:** Natural gust lanes and **Wind
   Bombs** spin **Wind Vanes** to power gates/winches (and carry live embers
   `3–4` tiles downwind), while placing a **Rock** block, crate, or risen `'L'`
   pillar upwind casts a **calm lee** that stops an always-on wind vane to
   invert its gate.
5. **Creature Ecology:** **Flood-to-Ferry vs. Drain-to-Anchor Tortoises**,
   **Tidy Gatekeepers** that unlatch their own gates and unwittingly shove `W`
   crates across mouse-blocked `'g'` grates, **Thieving Pack-Otters / Magpies**
   that courier live bombs into sealed burrows, and **Light-Herded Cave Crabs**.

### 2.4 Hydrological Progression: `6` Biome Streams (`N = 6`) → `The Clocktower Gate`

Rather than collecting abstract dungeon keys, **blocking, unblocking, and
redirecting water across The Estate is the primary territory-unlock and finale-
unlock mechanism**:
- **Y-Junction Bypass Sluices (Zero Local-vs-Global Conflict):** Every local
  puzzle that dams or freezes water switches flow between **Channel A (the local
  flooded hazard / swamp pond)** and **Channel B (the stone Aqueduct Trunk)**.
  Diverting water *out* of the local obstacle (`~ → ;`, grounding drift-rafts
  into bridges or exposing a submerged Nook/culvert) is literally what sends the
  water *into* the stone Aqueduct Trunk toward **The Clocktower Gate**—so you
  never have to undo a local shortcut to feed the Clocktower!
- **Restored Aqueducts as High-Speed Transit (`~6.5 tiles/s`):** Once an
  aqueduct channel is flowing, hopping onto a **Drift-Log / Raft** (or sliding
  along a frozen flume / Mine-Cart line / Spool-line cable) lets Sneak travel
  downstream at **`2×` walking speed (`~6.5 tiles/s`)**, turning the water
  network you restore into the Estate's fast-transit highway.
- **Six Biomes, Six Dominant Bombs, Six Streams (`N = 6`):** After solving the
  **`6` Bomb Nooks (`R1–R6`)** on **The Central Island** in Act 1, the **`6`
  Outer Biomes** (**The Brambles, The Shore, The Cliffs, The Quarry, The Marsh,
  The Mountain**) can be tackled in any order. Each biome is the dominant
  playground for one of the `6` Special Bombs (while mixing the rest of the
  kit), and its master hydrological chain culminates at that biome's **Headwater
  Automaton Dam (`★1–★6`)**, releasing one of the **`6` Biome Streams (`Stream
  1–6`)** that trace **live blue water lines across Grandma's Map** into the
  **Six Hydraulic Waterwheel Latches** of **The Clocktower Gate**:

| Biome & Stream (`N = 6`) | Dominant Bomb (`+ Mixes`) | `Upstream → Midstream → Downstream` Hydrological Master Chain | Automaton Dam (`★1–★6`) & Clocktower Latch |
|---|---|---|---|
| **0. The Central Island (`The Garden`)** | **Teaches All `7` Bombs** *(`4`-Room Cellar + `R1–R6`)* | `1.` Clear the **`4`-room Cellar** under the Mouse House for **The Bomb Satchel (`Bomb`)** → `2.` Solve all **`6` Bomb Nooks (`R1–R6`: Fire, Decoy, Wind, Magnet, Ice, Rock)** arranged around the moat-ringed **Central Island** → `3.` Climb the **Central Garden Overlook** to reveal the surrounding Estate and open the **Central Sluice & Six Biome Bridges**, unlocking the entire outer territory! | Unlocks **All `7` Bombs** & opens the **`6` Outer Biomes** |
| **1. The Brambles** *(Stream 1: Briar Brook)* | **`1. Fire Bomb`** *(Fuse Lines, Smoke Clouds & Rope Burns)* | `1.` Burn entry `B` brambles and aim the `1st` **Sun-Mirror** north through the hollow hedge → `2.` In **Owl Clearing**, ignite downwind `,` leaf litter (`5 s` **Fire** smoke cloud blinds the **Perched Owl** & shields crate `W`) to raise an **`L` Mirror Periscope** → `3.` Burn the counterweight ropes over the rain-hollow drip veil (`\|`) and defeat **`★1` The Briar Owl Dam** (`+1` Button) to release **Briar Brook**! | **`★1` The Briar Owl Dam** → **Clocktower Latch 1** |
| **2. The Shore** *(Stream 2: The Tidal Canal)* | **`2. Decoy Bomb`** *(Creature Lures, `5 s` Daze & Tidy Gatekeepers)* | `1.` Crack the Millpond culvert to wash the **Dozing Toad** onto a steam cap (`▲2` approach) and lure a **Gatekeeper Beetle** out of its locked tide-yard with **Decoy** → `2.` Outsmart the **Pack-Otter Thieves** across Crescent Cove and Driftwood Bank using **Decoy** relays and `5 s` daze-puffs → `3.` Clear **`★2` The Pack-Otter Sea-Lock** below **`▲2` The Lighthouse** (`+1` Button), releasing **The Tidal Canal**! | **`★2` The Pack-Otter Sea-Lock** → **Clocktower Latch 2** |
| **3. The Cliffs** *(Stream 3: The Cliff Runnel)* | **`3. Wind Bomb`** *(`5 s` Whirlwind Catapults, Blast-Jumps & Wind Vanes)* | `1.` Blast-jump the retaining-wall terraces and blow sand-buried circuits clean with **Wind** to reach **`▲3` The Watchpost** → `2.` Catapult bombs and downwind embers across chasm gorges via `5 s` **Wind** whirlwinds to spin the **Cliff Wind-Vane Turbines** → `3.` Ground **`★3` The Weathervane Bird Dam** (`+1` Button) at the **Cliff Cistern**, releasing **The Cliff Runnel**! | **`★3` The Weathervane Bird Dam** → **Clocktower Latch 3** |
| **4. The Quarry** *(Stream 4: The Quarry Sluice)* | **`4. Magnet Bomb`** *(Mag-Rails `M`, Mobile Magnet Mine-Carts & Iron Hulks)* | `1.` Bait the **Clockwork Quarry Ram** into a `%` crib to level the broken trestle, then rotate the `3 × 3` **Mine-Cart Roundhouse** to reach **`▲4` The Crane** → `2.` Send a **Magnet Bomb** riding a `'t'` **Mine Cart** along the gorge viaduct so its moving field drags two **Iron Hulk Wardens** and the iron aqueduct spans into their sockets → `3.` Topple **`★4` The Quarry Excavator Dam** (`+1` Button) at the pit rim, releasing **The Quarry Sluice**! | **`★4` The Quarry Excavator Dam** → **Clocktower Latch 4** |
| **5. The Marsh** *(Stream 5: The Marsh Cascade)* | **`5. Ice Bomb`** *(Frozen Waterfalls, Drift-Raft Grounding, Curling Frost & `Ice-Sneak`)* | `1.` Ride respawning **Drift-Logs** down the marsh rapids and divert the Y-weir to spin **`▲5` The Sluicehouse** waterwheel (floating two **Shell Tortoises** into a relay ferry) → `2.` Freeze shallow `;` reed flats into **slick curling frost** (skimming frost-coated `W` crates and **`Ice-Sneak`** across `'g'` grates) and freeze the **Upper Waterfall (`\|`)** mid-cycle to ground three drift-rafts as a bridge → `3.` Shatter **`★5` The Frost Automaton Dam** (`+1` Button) at the sunken **Icehouse Yard**, releasing **The Marsh Cascade**! | **`★5` The Frost Automaton Dam** → **Clocktower Latch 5** |
| **6. The Mountain** *(Stream 6: The Hot-Spring Flume)* | **`6. Rock Bomb`** *(Geyser Pressure Caps, Calm-Lee Windbreaks, Laser Shutters & Glaze Backstops)* | `1.` Cap two lower steam vents with a **Rock** block and a boulder to boost the sister geyser into a cliff-climbing **`lift` updraft** up to **`▲6` The Chimney** → `2.` Place **Rock** laser shutters, cross-gale windbreaks, and glazed-slag curling backstops across the kiln terraces → `3.` Defeat **`★6` The Boiler Serpent Dam** (`+1` Button) at **The Furnace Yard**, releasing **The Hot-Spring Flume**! | **`★6` The Boiler Serpent Dam** → **Clocktower Latch 6** |
| **Apex: The Clocktower Basin** | **All `7` Bombs + All `6` Streams** | All **`6` Biome Streams (`Stream 1–6`)** pour through the outer sluice ring of **The Grand Cistern** and converge on **The Clocktower Gate**. With all **Six Hydraulic Waterwheel Latches** spinning together, the great brass doors open into **The Clocktower (`1F–4F`)**! | **Unlocks The Clocktower Finale** |

### 2.5 The `1:1` Underworld Connector Layer: `The Grand Cistern` + `6` Regional Bypass Caves & Siphons (`zone: 'underworld'`)

On a pure 2D surface map where cliffs, garden walls, and deep rivers block
movement, relying on surface gates alone would make world traversal too linear.
To give **The Estate** non-planar connectivity and organic spatial foreshadowing,
**`zone: 'underworld'`** is a **second `484 × 728`-tile layer registered `1:1`
with the Surface Estate** (sparsely carved across `~25–30` screen-equivalents,
rendered with the same `32 × 32` chunked engine, capped at `1×` Play / `0.5×`
Survey zoom):

1. **True `1:1` Coordinate Registration & Soft-Hint Windowing:**
   - **In-Place `(x, y)` Layer Traversal:** Every cave entrance, wellhead,
     sinkhole, cellar stair, and upward **Blowhole** at `(x, y)` on the surface
     lands at the **exact same `(x, y)` coordinate** in `zone: 'underworld'`
     (and vice versa). The camera `(camX, camY)` never teleports on a cave
     transition—the surface simply crossfades to the cavern directly beneath
     Sneak's feet!
   - **Glimpsing Unreached Caves as Soft Hints:** Because all underground caves
     and **The Grand Cistern** sit on the same `484 × 728` Underworld layer at
     true `1:1` world coordinates, walking along a tunnel (or stepping to `0.5×`
     Survey zoom) frequently lets the viewport clip into the edge of a
     **neighboring, not-yet-reached cave chamber, a glowing Lantern Root, a
     rushing underground siphon, or a Hidden Nook archway** across a rock wall
     or chasm.
   - **1:1 Skylights & Well Shafts:** Open surface wells, sinkholes, and grated
     courtyard drains cast real `1:1` daylight patches (or dripping water veils
     `|`) onto the exact `(x, y)` Underworld tiles below.
2. **The `1:1` Underworld Topology (`The Grand Cistern` Hub + `6` Inter-Biome Bypass Caves):**

| Underworld Passage | Size | Biomes & Surface Entrances Joined (`1:1` Coordinates) | Hydrological & Traversal Coupling |
|---|:-:|---|---|
| **0. The Grand Cistern (Central Hub)** | `~6–8` screens | **The Central Island** (Old Garden Well) ↔ spokes to **all `6` Outer Biomes** & **The Clocktower Basin** | Central subterranean rotunda beneath **The Central Island**. As each of the **`6` Biome Streams** is restored, its water roars through one of the Cistern's `6` sluice arches—floating **Shell Tortoise / Raft** shortcuts across the Undercroft while feeding the hydraulic risers up to **The Clocktower Gate**! |
| **1. Hollow-Root & Briar Undercroft** | `3` screens | **The Central Island** (South Root Cellar) ↔ **1. The Brambles** (Owl Clearing Root-Hole & Old Oak Trunk) ↔ **2. The Shore** (Tide Well) | Dark root tunnel populated by **Light-Shy Cave Crabs**; lighting its **Lantern Root** with **Fire** opens a stealth bypass underneath the Perched Owl's clearing. |
| **2. Smuggler's Tidal Tube & Sinkhole** | `3` screens | **2. The Shore** (Tide-Pool Sinkhole & Lighthouse Base) ↔ **5. The Marsh** (Estuary Weir Drain) | Flooded until you divert the surface tide runnel (`~ → ;`); once drained, lets you walk beneath the coastal wall and emerge inside **`▲2` The Lighthouse** base. |
| **3. Sea-Cave Blowhole Cavern** | `3` screens | **1. The Brambles / West Cove** ↔ **3. The Cliffs** (Upper Parapet & Cliff Cistern) | Houses the great upward **Blowhole (`Δ += 2`)**: drop a bomb (or step into the thermal column once uncapped) at low ground to shoot straight up through the rock onto the high **Cliffs** parapet! |
| **4. Abandoned Mine-Cart Drift** | `4` screens | **3. The Cliffs** (South Gorge) ↔ **4. The Quarry** (`1F` Quarry Pit Floor & Derrick Crane Base) ↔ **1. The Brambles** | Multi-branch `'t'` cart-track tunnel with a dark `3 × 3` roundhouse dial; riding or sending a **Magnet**-loaded **Mine Cart** through the drift connects the Quarry Pit floor directly without climbing the outer mesas. |
| **5. Sub-Marsh Siphon & Ice-Falls Grotto** | `3` screens | **5. The Marsh** (Behind Upper Falls, Sluicehouse Cellar & Icehouse Yard Rear Grate) | Entered by freezing the **Upper Waterfall (`\|`)** on the surface with **Ice**; carries the **Marsh Cascade** inverted siphon beneath the frost wall and pops up inside the locked **Icehouse Yard**! |
| **6. Kiln Ash-Flue & Slag Siphon** | `3` screens | **5. The Marsh** (North Weir) ↔ **6. The Mountain** (Hot-Spring Grotto & Furnace Yard Firebox) | Subterranean brick flue beneath the volcano slopes; capping its lower steam vent with a **Rock** block boosts the geyser column up into **The Furnace Yard**. |

---

## 3. The Seamless Estate at a Glance: Central Island + 6 Outer Biomes (`484 × 728` Tiles)

- `G⌂` **The Central Island (`The Garden`, `~x = 200..284, y = 330..430`)** —
  moat-ringed *Great Plateau* starter island housing the **Mouse House**,
  **`4`-Room Cellar** (`Dungeon 0` → **Bomb**), **all `6` Bomb Nooks (`R1–R6` →
  Fire, Decoy, Wind, Magnet, Ice, Rock)**, and the **Central Garden Overlook**
  (which reveals the map and lowers the bridges into the `6` Outer Biomes once
  `R1–R6` are cleared!)
- `▲1–▲6` **`6` Regional Lookouts** (`1` per Outer Biome → inks biome on
  **Grandma's Map** + unlocks Lookout Spool + Spool line down)
- `★1–★6` **`6` Outdoor Headwater Automaton Dams** (`1` per Outer Biome → awards
  `1` Master Button + releases that biome's **Stream** into **The Clocktower
  Gate**)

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

| Biome (`BiomeRegionId`) | Dominant Bomb | Approx. LandEq | Lookout (`▲1–▲6`) | Headwater Automaton Dam (`★1–★6`) | Trial Nooks (`54` = `9` per Biome) | Buttons (`60`) |
|---|---|:-:|---|---|---|:-:|
| **0. The Central Island (`The Garden`)** (`'the-garden'`) | **Starter `Bomb` + Teaches `1–6` (`R1–R6`)** | `~30` | **Central Overlook** *(reveals & unlocks outer world)* | *(Central Sluice & Six Biome Bridges)* | **`R1–R6` (`6` Bomb Nooks)** + **`4`-Room Cellar** | — *(Unlocks all `7` Bombs)* |
| **1. The Brambles** (`'the-brambles'`) | **`1. Fire Bomb`** | `~74` | **`▲1` The Old Oak** | **`★1` The Briar Owl Dam** → *Stream 1* | **`T01–T09` (`9`)** *(incl. `1–2` Hidden)* | **`10`** (`9` + `1` Dam) |
| **2. The Shore** (`'the-shore'`) | **`2. Decoy Bomb`** | `~76` | **`▲2` The Lighthouse** | **`★2` The Pack-Otter Sea-Lock** → *Stream 2* | **`T10–T18` (`9`)** *(incl. `1–2` Hidden)* | **`10`** (`9` + `1` Dam) |
| **3. The Cliffs** (`'the-cliffs'`) | **`3. Wind Bomb`** | `~72` | **`▲3` The Watchpost** | **`★3` The Weathervane Bird Dam** → *Stream 3* | **`T19–T27` (`9`)** *(incl. `1–2` Hidden)* | **`10`** (`9` + `1` Dam) |
| **4. The Quarry** (`'the-quarry'`) | **`4. Magnet Bomb`** | `~80` | **`▲4` The Crane** | **`★4` The Quarry Excavator Dam** → *Stream 4* | **`T28–T36` (`9`)** *(incl. `1–2` Hidden)* | **`10`** (`9` + `1` Dam) |
| **5. The Marsh** (`'the-marsh'`) | **`5. Ice Bomb`** | `~82` | **`▲5` The Sluicehouse** | **`★5` The Frost Automaton Dam** → *Stream 5* | **`T37–T45` (`9`)** *(incl. `1–2` Hidden)* | **`10`** (`9` + `1` Dam) |
| **6. The Mountain** (`'the-mountain'`) | **`6. Rock Bomb`** | `~76` | **`▲6` The Chimney** | **`★6` The Boiler Serpent Dam** → *Stream 6* | **`T46–T54` (`9`)** *(incl. `1–2` Hidden)* | **`10`** (`9` + `1` Dam) |
| **Apex: The Clocktower** (`'the-clocktower'`) | **All `7` Bombs** *(Unsealed by all `6` Streams)* | *(North Terrace)* | *(Inked by Lookouts)* | **`1F–4F` (`4` Fixed `22 × 26` Floors)** → **Squeak** | — | — |
| **Total (`484 × 728` tiles)** | **All `7` Bombs** | **`~490` land** | **`6` Lookouts** (+ Central) | **`6` Automaton Dams** (+ Clocktower) | **`60` Nooks** (`6` Bomb + `54` Trial) | **`60` Buttons** |

---

## 4. Biome-by-Biome Breakdown: Lookouts, Toybox Vignettes & Trial Nooks

### 4.0 The Central Island (`The Garden`, `'the-garden'`) — The *Great Plateau* Hub
The moat-ringed central island plateau (`~x = 200..284, y = 330..430`, ringed by
one-way garden-wall cliff edges and a deep moat canal):
- **Mouse House & The `4`-Room Cellar (`11 × 13`, `4` rooms):** Start of the
  game; awards **The Bomb Satchel (`Bomb`)** (and houses the `60`-Button
  mousehole behind Coal Chute to the **Proving Grounds**).
- **All `6` Bomb Nooks (`R1–R6` — `22 × 26` Single-Screen Teaching Nooks):**
  Arranged in a self-contained clockwork garden loop around the Central Island,
  each new Bomb opens the garden micro-obstacle to the next Bomb Nook (`R1 Fire
  → R2 Decoy → R3 Wind → R4 Magnet → R5 Ice → R6 Rock`).
- **Central Garden Overlook & Six Biome Bridges:** Once all `6` Bomb Nooks are
  solved, Sneak climbs the **Central Garden Overlook** (`0.25×` Wide / `Map`
  reveal), opens the **Central Rain-Barrel Sluice**, and drops the bridges into
  the **`6` Outer Biomes** with all `7` Bombs in hand!

### 4.1 Biome 1: The Brambles (`'the-brambles'` — Dominant Bomb: `1. Fire Bomb`)
Dense southwestern `4 × 4` canopy hedge-woods, dry leaf-litter trails (`,`),
hollow logs, and sunbeam mirror clearings:
- **Lookout `▲1` — The Old Oak:** Hollow trunk climb (`m` mousehole + `,` dry-
  grass fuse gate) emerging above the canopy to ink **The Brambles**.
- **Master Hydrological Chain & Headwater Dam (`★1` The Briar Owl Dam):**
  Route the canopy **Sunbeam Mirror Relay** through three clearings, using
  downwind `,` leaf fires to raise **`5 s` smoke clouds** that blind **Perched
  Owl Wardens** and shield wooden crates (`W`) across laser lanes, burn rope-
  suspended counterweight logs, and defeat **`★1` The Briar Owl Dam** (`+1`
  Button) to release **Stream 1 (Briar Brook)** into **Clocktower Latch 1**.
- **Trial Nooks (`9` = `T01–T09`):** `7–8` indoor `Fire`-dominant Rube Goldberg
  Nooks (combining `Fire` with `Bomb`, `Wind`, `Ice`, `Rock`) + `1–2` Hidden
  Nooks (including the **Canopy Hedge Maze** with Play zoom locked tight).

### 4.2 Biome 2: The Shore (`'the-shore'` — Dominant Bomb: `2. Decoy Bomb`)
Southeastern clover meadows descending into pond-shore gravel beaches, walled
tide-yards, stone pilings, and otter burrows:
- **Lookout `▲2` — The Lighthouse:** Pond-shore lantern tower climbed via
  bell-lured Gatekeeper switches and piling hops; inks **The Shore**.
- **Master Hydrological Chain & Headwater Dam (`★2` The Pack-Otter Sea-Lock):**
  A creature-dense toybox playground where **Decoy Bomb** lures, `5 s` daze-
  puffs, **Hanging Brass Bells**, and tidy Gatekeeper compulsions shine: lure
  the **Gatekeeper Beetle** out of the tide-yard to lock it outside its own
  gate, wash the **Dozing Toad** off the culvert bridge onto a geyser cap, out-
  smart the **Thieving Pack-Otters** across Crescent Cove and Driftwood Bank,
  and clear **`★2` The Pack-Otter Sea-Lock** (`+1` Button) to release **Stream 2
  (The Tidal Canal)** into **Clocktower Latch 2**.
- **Trial Nooks (`9` = `T10–T18`):** `7–8` indoor `Decoy`-dominant Nooks
  (Brass Beetles, Mimic Statues, Rail Tortoises, and Pack-Otter couriers
  combined with `Fire`, `Ice`, `Magnet`, `Wind`) + `1–2` Hidden Nooks (including
  the sunken **Toy Boat Wreck**).

### 4.3 Biome 3: The Cliffs (`'the-cliffs'` — Dominant Bomb: `3. Wind Bomb`)
Northwestern stone retaining walls, high windswept eaves, sand-buried circuits,
and chasm gorges:
- **Lookout `▲3` — The Watchpost:** Windswept corner turret climbed via **Wind**
  blast-jumps, `5 s` whirlwind bomb catapults, and upward **Blowholes**; inks
  **The Cliffs**.
- **Master Hydrological Chain & Headwater Dam (`★3` The Weathervane Bird Dam):**
  Use **Wind** blast-jumps to scale cliff rings, blow sand piles off buried
  `, ` fuse circuits and magnetic rails, sail **Floating Rafts** across cross-
  current coves, carry downwind embers (`Fire + Gust Lane`) `4` tiles across
  chasms, spin the **Cliff Wind-Vane Turbines**, and defeat **`★3` The
  Weathervane Bird Dam** (`+1` Button) at the **Cliff Cistern** to release
  **Stream 3 (The Cliff Runnel)** into **Clocktower Latch 3**.
- **Trial Nooks (`9` = `T19–T27`):** `7–8` indoor `Wind`-dominant Nooks
  (whirlwind artillery, sand circuits, wind-vane platforms, and cross-gust
  deflections) + `1–2` Hidden Nooks (including **Gull Ledge**).

### 4.4 Biome 4: The Quarry (`'the-quarry'` — Dominant Bomb: `4. Magnet Bomb`)
Western terraced red-brick cobble pits, grooved magnetic floor rails (`M`),
`3 × 3` mine-cart roundhouses (`'t'`), and iron crane gullies:
- **Lookout `▲4` — The Crane:** Terraced stone-yard derrick climbed via magnetic
  counterweights and crane rails; inks **The Quarry**.
- **Master Hydrological Chain & Headwater Dam (`★4` The Quarry Excavator Dam):**
  Bait the **Clockwork Quarry Ram** into smashing a `%` timber crib to drop a
  trestle-leveling boulder, rotate the `3 × 3` **Central Mine-Cart Roundhouse**
  to send a **Mobile Magnet Mine-Cart** along the viaduct (dragging **Iron Hulk
  Wardens** into `1`-tile bridge trenches and pulling iron aqueduct spans into
  their sockets), and topple **`★4` The Quarry Excavator Dam** (`+1` Button) at
  the pit rim to release **Stream 4 (The Quarry Sluice)** into **Clocktower
  Latch 4**.
- **Trial Nooks (`9` = `T28–T36`):** `7–8` indoor `Magnet`-dominant Nooks
  (mid-chute magnetic bomb curves, rail tugs, mobile Magnet Mine-Carts, iron
  sphere pinball, and `N ↔ S` polarity turntables) + `1–2` Hidden Nooks
  (including **Thunder Ridge**).

### 4.5 Biome 5: The Marsh (`'the-marsh'` — Dominant Bomb: `5. Ice Bomb`)
Eastern cascading waterfall weirs (`|`), wide shallow `;` lily flats, fast reed
currents (`1–4`) with respawning **Drift-Rafts**, and a sunken stone Icehouse:
- **Lookout `▲5` — The Sluicehouse:** Sluice-gate spire climbed via floating `W`
  crate bridges and frozen waterfall ledges; inks **The Marsh**.
- **Master Hydrological Chain & Headwater Dam (`★5` The Frost Automaton Dam):**
  The ultimate playground for **Ice Bomb**: freeze shallow `;` marsh flats into
  **slick curling frost** (sliding frost-armored `W` crates, frozen Beetle
  cubes, and **`Ice-Sneak`** across slotted `'g'` grates), flood dry canals to
  float **Shell Tortoises** into **rideable moving ferries** (or freeze the
  **Upper Waterfall `|`** mid-cycle to drain the river `~ → ;` and ground three
  respawning **Drift-Rafts** + a swimming Tortoise in place as a permanent
  highway!), and shatter **`★5` The Frost Automaton Dam** (`+1` Button) at the
  sunken **Icehouse Yard** to release **Stream 5 (The Marsh Cascade)** into
  **Clocktower Latch 5**.
- **Trial Nooks (`9` = `T37–T45`):** `7–8` indoor `Ice`-dominant Nooks
  (frozen mid-drift currents, curling cubes, melt-and-sink vs. melt-and-float,
  frosted crate grate-skimming, and `Self-Cryo` spike/laser slides) + `1–2`
  Hidden Nooks (including **Behind Ice Falls**).

### 4.6 Biome 6: The Mountain (`'the-mountain'` — Dominant Bomb: `6. Rock Bomb`)
Northeastern brick-kiln cinder slopes, molten slag flumes, linked high-pressure
steam geysers, and unified fire-laser galleries:
- **Lookout `▲6` — The Chimney:** Tall brick flue climbed by capping lower steam
  vents with **Rock** blocks to boost its sister geyser into a towering **`lift`
  updraft**; inks **The Mountain**.
- **Master Hydrological Chain & Headwater Dam (`★6` The Boiler Serpent Dam):**
  Showcases every portable-architecture role of **Rock Bomb** paired with heat,
  steam, and slag: cap linked **Steam Geysers** with **Rock** blocks (and a
  washed-in **Dozing Salamander-Toad**) to redistribute boiler pressure up the
  caldera tiers, spawn **Rock** curling backstops on **Ice**-glazed slag lanes,
  cast **Rock** calm-lee windbreaks and **Unified Laser** shutters across the
  kiln approaches, ride an iron-shelled **Furnace Tortoise** across the slag
  moat, and defeat **`★6` The Boiler Serpent Dam** (`+1` Button) at **The
  Furnace Yard** to release **Stream 6 (The Hot-Spring Flume)** into
  **Clocktower Latch 6**.
- **Trial Nooks (`9` = `T46–T54`):** `7–8` indoor `Rock`-dominant synthesis
  Nooks (portable glaze backstops, calm-lee wind vane inversions, laser
  shutters, raft mooring posts, and the 7-Bomb master synthesis) + `1–2` Hidden
  Nooks.

---

## 5. Summary of All `60` Grandma's Sewing Buttons (`10` per Outer Biome)

| Source | Count | Details |
|---|:-:|---|
| **Single-Screen Trial Nooks (`T01–T54`, `9` per Biome)** | **`54`** | `1` Button (+ exterior **Spool**) awarded at the cushion altar of each Trial Nook across the **`6` Outer Biomes** (`9 × 6 = 54`, including `1–2` Hidden Nooks per biome whose outdoor toybox/frame approach is the trial; `NOOKS_AND_DUNGEONS.md` Part I.B). |
| **Outdoor Headwater Automaton Dams (`★1–★6`, `1` per Biome)** | **`6`** | `1` Master Button awarded upon smashing each biome's Headwater Automaton Dam (**`★1` Briar Owl Dam**, **`★2` Pack-Otter Sea-Lock**, **`★3` Weathervane Bird Dam**, **`★4` Quarry Excavator Dam**, **`★5` Frost Automaton Dam**, and **`★6` Boiler Serpent Dam**) and releasing its stream into **The Clocktower Gate**. |
| **Total (`10` Buttons × `6` Biomes)** | **`60`** | Spent with **Grandma** to stitch **Bomb Satchel upgrades** (`12` → `3` live bombs, `26` → reach `2`, `40` → `4` live bombs) and **Passive Environmental Tunics** (`6` *Bramble-Stitch Cloak*, `18` *Frostwool Coat*, `34` *Cinderweave Apron*, `48` *Lead-Button Waistcoat*, `60` *Golden Thread Cape & Proving Grounds*). |
