# Overworld: The Estate (Seamless `484 × 728` World)

The companion to [`GAME.md`](GAME.md), [`TECHNICAL.md`](TECHNICAL.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md), and
[`INSPIRATION.md`](INSPIRATION.md):
one seamless **`60°` orthographic cel-shaded 3D + `2.5D` billboard estate**
(`zone: 'estate'`) measuring **`22 × 28` screen-equivalents (`484 × 728`
tiles**, `16 × 23` `32 × 32` terrain chunks, `~490` land screen-equivalents), containing **The Central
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

1. **`60°` Orthographic Three.js Cel-Shaded 3D + `2.5D` Billboards & Tile-Grid Elevation:**
   - Rendered on **Three.js WebGL** (`src/render3d/`) using frustum-culled
     greedy-meshed `32 × 32` terrain chunks, `64 × 64` water/building/overlay
     sectors, and `16 × 16` compacted instanced billboard buckets
     (`TECHNICAL.md` §2). **No stored `0 / 1 / 2` gameplay tile-height grid**
     (visual terrain heights derive deterministically from cliff-ribbon & ramp
     tiles).
   - Gameplay elevation uses directional one-way ledge tiles (`ledgeS`,
     `ledgeE`, `ledgeW`, and un-hoppable `ledgeN` rims): Sneak hops one-way down
     `S/E/W` ledges (`0.45 s` `hopZ` arc over a grounded shadow), while
     **thrown/launched bombs track their relative traversed cliff delta (`Δ`)**
     (`+1` crossing a ledge high → low, `-1` crossing low → high, blocked if
     `Δ < 0`; `TECHNICAL.md` §3). Overhead spans use local `lower` / `upper`
     bridge collision sub-layers.
2. **Pacing & Scale (`484 × 728` Tiles — `2×` Nook Density, `0.5×` Count & Size):**
   - At Sneak's `3.15 tiles/s` walking speed, crossing edge to edge takes
     **`~2.6 min` E–W × `~3.9 min` N–S** (`~2:3` portrait aspect ratio).
   - Nearest Nooks sit **`~45–65` tiles (median `~51` tiles, `~15–20 s`)**
     apart, with toybox stealth vignettes, world shortcuts, Lookouts, caves,
     wells, and overworld Button micro-pockets giving Sneak a reason to stop
     every `15–25 s` without mounts or gliders (supplemented by puzzle-unlocked
     mine-cart lines, rafts, and rideable Shell Tortoise ferries).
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
5. **Pure Continuous Scrolling Outdoors & the 1-Active-Rock Rule:**
   - **Zero flip-screens or invisible reset boxes outdoors:** the `484 × 728`
     Surface Estate and `1:1` Underworld scroll smoothly and continuously at all
     times (`22 × 26` is strictly the `1×` viewport size, never a room boundary).
     Outdoor props stay right where you put them while exploring, while burned
     `,` grass and smashed `W` crates regrow/respawn naturally when far
     off-camera (or via a local **Reset Post** / Nook transition).
   - Because `Rock Bomb` maintains at most **`1` active Rock block** at once—and
     because Sneak already carries **all `7` Bombs** in Act 2—off-road pockets
     are **never** gated by bare `1`-tile `B`/`%` doors on the Ring Road, nor do
     permanent shortcuts rely on leaving a Rock block behind. Instead, each
     pocket opens through **`1` clear Toybox Entry Contraption** (severing a
     corner/downwind **Hoist Rope `&`** to drop a **Drawbridge `N`**, rolling a
     `Bomb` through a `'g'` grate into a **Log Chock `c`**, compelling a **Tidy
     Gatekeeper** to unlatch its own `G` gate, guiding a **Shell Tortoise** into
     a ferry channel, baiting a **Lane Charger** into a **Ram Barricade `I`**,
     or damming a creek ford via `$`/`c`), saved as permanent per-chunk diffs.
6. **Spatial-Only Weather, Subtle Toybox Scale & `4` Hard-Gate Tunics:**
   - **Subtle Toybox Blend:** Classic handheld-Zelda stone, wood, hedge, and
     water architecture punctuated by iconic oversized sewing/household props
     (*Grandma's Sewing Buttons, Thread Spools, Hanging Brass Bells, Toy Boat
     Wreck `T18`, Curio relics*).
   - **Spatial-Only Weather:** Fixed by geography, never a random clock (rain
     basins, cliff/shore gust lanes, frost pockets, storm ridges).
   - **`4` Equip-One-at-a-Time Hard-Gate Tunics (`GAME.md` §4.8):** Grandma
     stitches `4` wearable Tunics (*Bramble-Stitch Cloak*, *Lead-Button
     Waistcoat*, *Frostwool Coat*, *Cinderweave Apron*) in **any order** from
     Buttons. Each Tunic acts as a **hard gear gate on `1` extreme sub-pocket /
     Hidden Nook** in its matching biome (**never** gating `★1–★6` Dams or main
     biome progression, and leaving **The Shore** and **The Quarry** `100%`
     Tunic-free).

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
- **Punctuated Toybox Pockets (`~25–30%` of Off-Road Space):** Open trails,
  woods, and meadows feel peaceful and exploratory (*BotW* style); **Immortal
  Wardens** guard specific courtyards, bridges, ruins, and `★1–★6` Dam
  approaches rather than turning the whole island into a nonstop stealth
  gauntlet.

### 2.1b Living-World Curiosity Loop (Filling the `30-Second` Gap Without Trash Mobs)

To keep the `~75–90` viewports of each biome magnetic between Nooks with **zero
trash-mob combat**, four lightweight world-interaction layers populate the
countryside:
1. **Lean "Korok-Scale" `5-Second` Button Micro-Puzzles (`Buttons Only` — `~16` per Biome):**
   Wordless perceptual anomalies solved in a single bomb toss as you walk past
   (missing pebble in a ring → `Rock`, jammed weathervane → `Wind`, unlit lamp →
   `Fire`, buried tin cap → `Magnet`, unfrozen lily gap → `Ice`), awarding
   **Buttons** directly (single currency everywhere).
2. **Oversized Mouse-House Curios (`12–18` Total = `2–3` per Biome, Instant Tag & Haul):**
   Quirky off-road vignettes hiding Grandma's lost household relics (*Pocketwatch,
   Silver Thimble, Spectacles, Brass Compass, Music-Box Key, Porcelain Teacup*);
   tapping `A` hooks a red thread-line that zips the Curio home to Grandma's
   shelves!
3. **Blast-Shaking Trees/Bushes, Shy "Blupee" Golden Dormice & "Tell" Critters:**
   - Bombing `4 × 4` tree trunks squash-shakes the canopy, dropping **Acorns /
     Berries** that splash water to lure Toads or ring Brass Bells; tiny `8 × 8`
     ambient sparrows/frogs subtly perch on `%` cracks and solid lily pads.
   - **Shy Golden Dormice** bolt down burrows if rushed on foot, *unless*
     charmed with a **`Decoy Bomb`**, causing them to chirp and scamper straight
     toward a nearby unfound **Hidden Nook**!
4. **Spatial Audio, Horizon Plumes & "Squeak Was Here" Visual Gags:**
   - Panning music-box melodies, wind-chimes, waterfall roar, and Squeak's
     clockwork *tick-tock* + rising chimney smoke / spinning windmill vanes
     visible `2–3` viewports off-road at `0.5×` Survey zoom.
   - Wordless **"Squeak Was Here"** gags (charred bomb-test dummies, chalk
     hint-doodles on walls, jammed forks in gears) tell Squeak's trail of
     mischief with zero dialogue boxes.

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
| **3. The Cliffs** *(Stream 3: The Cliff Runnel)* | **`3. Wind Bomb`** *(`5 s` Whirlwind Catapults, Horizontal Gap-Jumps & Wind Vanes)* | `1.` Ride environmental cliff updrafts (`V`), blast-jump horizontally across chasm gaps, and blow sand-buried circuits clean with **Wind** to reach **`▲3` The Watchpost** → `2.` Catapult bombs and downwind embers across chasm gorges via `5 s` **Wind** whirlwinds to spin the **Cliff Wind-Vane Turbines** → `3.` Ground **`★3` The Weathervane Bird Dam** (`+1` Button) at the **Cliff Cistern**, releasing **The Cliff Runnel**! | **`★3` The Weathervane Bird Dam** → **Clocktower Latch 3** |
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
2. **Distinct Role from the `60` Nooks (Exactly `1` Nook in the Caves!):**
   - **59 of the `60` Nooks sit on the Surface (`zone: 'estate'`)** (`R1–R6` on
     The Central Island + `53` of the `54` Trial Nooks across the `6` Outer
     Biomes).
   - **Exactly `1` Nook in the entire game sits in the `1:1` Underworld caves:
     `T45` (*"Behind the Curtain"*, at `underworld:(304, 384)`)**. Early in the
     game, when Sneak drops down the Central Garden Well into **0. The Grand
     Cistern**, walking to the cistern's eastern chasm railing at `(278, 384)`
     lets the camera viewport peek across the dark subterranean gorge onto the
     glowing Nook doorway of **`T45` at `(304, 384)`** (`1:1` soft-hint
     windowing!). You can only reach that underground plinth later from **5. The
     Marsh** by freezing/diverting the surface **Upper Marsh Waterfall** at
     `surface:(336, 368)`, which drains the **Sub-Marsh Siphon** below and
     exposes the submerged stone rib to **`T45`**!
   - All other Underworld spaces are pure **multi-entrance traversal, bypass,
     and hydrological-siphon connectors** (`2–4` surface stairs, wells,
     sinkholes, mine drifts, or upward **Blowholes** each), starting dim until
     Sneak ignites their **Lantern Root** with **Fire** (inking their dashed
     `1:1` route onto **Grandma's Map**).
3. **The `1:1` Underworld Topology (`The Grand Cistern` Hub + `6` Inter-Biome Bypass Caves):**

| Underworld Passage | Size | `1:1` Coordinate Span & Surface Entrances Joined | Hydrological & Traversal Coupling |
|---|:-:|---|---|
| **0. The Grand Cistern (Central Hub)** | `~7` screens | `x = 196..288, y = 348..452`<br>**Central Island Well `(242, 416)`** ↔ **North Causeway Grate `(242, 260)`** ↔ **West Quarry Drift `(168, 384)`** ↔ **East Marsh Drain `(278, 384)`** *(peeks across chasm at Cave Nook **`T45` `(304, 384)`**!)* | Central subterranean rotunda beneath **The Central Island**. As each of the **`6` Biome Streams** is restored, its water roars through one of the Cistern's `6` sluice arches—floating **Shell Tortoise / Raft** shortcuts across the Undercroft while feeding the hydraulic risers up to **The Clocktower Gate**! |
| **1. Hollow-Root & Briar Undercroft** | `3` screens | `x = 110..250, y = 490..560`<br>**Central Island South Cellar `(206, 486)`** ↔ **1. The Brambles Owl Clearing `(124, 548)`** ↔ **2. The Shore Meadow Well `(258, 536)`** | Dark root tunnel populated by **Light-Shy Cave Crabs**; lighting its **Lantern Root** with **Fire** opens a stealth bypass underneath the Perched Owl's clearing and links **The Brambles ↔ The Shore**. |
| **2. Smuggler's Tidal Tube & Sinkhole** | `3` screens | `x = 340..430, y = 430..540`<br>**2. The Shore Tide-Pool Sinkhole `(364, 528)` & Lighthouse Base `(424, 504)`** ↔ **5. The Marsh South Weir `(356, 434)`** | Flooded until you divert the surface tide runnel (`~ → ;`); once drained, lets you walk beneath the coastal cliff wall into **`▲2` The Lighthouse** base and cross directly into **The Marsh**. |
| **3. Sea-Cave Blowhole Cavern** | `3` screens | `x = 44..140, y = 140..250`<br>**4. The Quarry North Gorge `(88, 244)`** ↔ **3. The Cliffs Lower Grotto `(64, 188)` & Upper Parapet Blowhole `(112, 148)`** | Houses the great upward **Blowhole (`Δ += 2`)**: drop a bomb (or step into the thermal column once uncapped) at `(112, 148)` to shoot straight up through the cliff rock onto the high **Cliffs** parapet! |
| **4. Abandoned Mine-Cart Drift** | `4` screens | `x = 70..180, y = 310..470`<br>**1. The Brambles North Seam `(118, 464)`** ↔ **4. The Quarry Pit Floor `(118, 356)` & Crane Base `(78, 320)`** | Multi-branch `'t'` cart-track tunnel with a dark `3 × 3` roundhouse dial; riding or sending a **Magnet**-loaded **Mine Cart** through the drift connects **The Brambles** and **The Quarry Pit** floor directly. |
| **5. Sub-Marsh Siphon & Cave Nook Grotto (`T45`)** | `3` screens | `x = 296..388, y = 340..410`<br>**5. The Marsh Upper Falls Sinkhole `(336, 368)` & Icehouse Rear Grate `(382, 352)`** → **Cave Nook `T45` `(304, 384)`** | Entered by freezing/diverting the **Upper Marsh Waterfall (`\|`)** on the surface at `(336, 368)`; drains the subterranean gorge so you can walk west to **`T45` (*"Behind the Curtain"*, the game's only Cave Nook)**, whose glowing door you first glimpsed from **The Grand Cistern** at `(278, 384)`! |
| **6. Kiln Ash-Flue & Slag Siphon** | `3` screens | `x = 340..420, y = 160..260`<br>**5. The Marsh North Weir `(354, 248)`** ↔ **6. The Mountain Hot-Spring Grotto `(354, 196)` & Furnace Firebox `(412, 168)`** | Subterranean brick flue beneath the volcano border; capping its lower steam vent with a **Rock** block boosts the geyser column up into **The Furnace Yard**. |

---

## 3. Complete Island Layout, Connectivity Graph & All 60 Nook Positions (`484 × 728` Tiles)

### 3.1 Master Layout Diagram (`22 × 28` Screens = `484 × 728` Tiles, Layout A + Sealed Borders & Ring Road)

- **Hard-Split Raised Elevation Borders (Surface Traversal = Ring Road & Feeder Passes ONLY):**
  Adjacent biomes do **not** rely on bottomless chasms or `Ice`-freezable `~`
  water to stay separated. Instead, every surface boundary (`#####`) between
  Outer Biomes—and around **The Central Island** plateau, **North Causeway**, and
  **Clocktower Basin**—is a **raised `2+`-tier elevation ridge wall standing UP
  from both sides** (`2–3`-row un-climbable cliff faces facing inward toward
  each biome with a solid ridge crest between them, impenetrable to all `7`
  Bombs since `Wind` only jumps flat gaps and never climbs cliffs, and there is
  no `Ice`-freezable border water). **On the surface (`zone: 'estate'`), the
  ONLY walkable paths between biomes are The Estate Ring Road passes and The
  Central Island's `5` Feeder Ramps/Bridges** (plus non-walkable stone aqueduct
  culverts carrying water).
- **Secret `1:1` Underworld Cross-Biome Tunnels (`zone: 'underworld'`):**
  While surface borders are completely sealed outside the Ring Road, the **`1:1`
  Underworld caves (`UW-0..UW-6`)** tunnel *underneath* those impassable surface
  chasms, sea cliffs, and ridges to create rewarding subterranean shortcuts
  between adjacent biomes (§2.5).
- **The Unblocked Estate Ring Road (`· · ·` meandering cobblestone loop):**
  Once `R1–R6` are completed on **The Central Island**, its `5` moat bridges
  connect directly onto **The Estate Ring Road**—a slightly winding, scenic
  cobblestone highway (crossing each sealed biome border through a narrow stone
  pass/bridge `[===]`) that loops all the way around the island through every
  one of the **`6` Outer Biomes** and across the front plaza of **The Clocktower
  Gate `(242, 168)`** with **zero blockages or mandatory puzzles on the road
  itself**.
- **Roadside Lookouts (`▲1–▲6`):** **Every biome's Lookout sits directly on the
  Ring Road**, so a player strolling around the island can freely enter any
  biome via the Ring Road, climb its roadside Lookout to ink that region on
  **Grandma's Map** (and unlock its roadside **Spool**), and then venture
  *off-road* into that biome's self-contained interior whenever they choose!
- **The Clocktower & Hydraulic Basin (`x = 176..308, y = 0..156`):** Crowns the
  northern apex; all **`6` Biome Streams (`===1..6===>`)** pierce the sealed
  basin rim via non-walkable stone sluice arches to converge on the **Six
  Hydraulic Waterwheel Latches** at **`(242, 148)`** just north of the Ring
  Road's Clocktower Plaza.
- **The Central Island (`The Garden`, `x = 176..308, y = 364..494`):** Sits in
  the lower-middle heart of the map, ringed by an untraversable moat and joined
  to the Ring Road solely by its `5` feeder bridges (`N / W / E / SW / SE`).

```text
      x=0                x=176          x=242          x=308               x=484
  y=0 +####################+##############+##############+####################+
      # 3. THE CLIFFS      #       THE CLOCKTOWER        # 6. THE MOUNTAIN    #
      #   T26   ★3(154,62)==#==3==> ★ [1F-4F]  <===6=====#==★6(332,62)   T53  #
      #    · · ▲3(84,96)· · #        (242, 64)           # · ·▲6(400,96)· ·   #
      #  ·  T24       T23 · #---> [6-LATCH GATE] <-------# · T50        T51 · #
      # · T21  T22         [=]· · · ·(242, 168)· · · · ·[=]   T48      T49  · #
      #  ·     T20     T19  #       ^  ^  ·  ^  ^        #  T46         T47·  #
y=234 +##[=]################+#######+##+##[=]##+##+######+##############[=]###+
      # 4.·THE QUARRY       #          |  ·  |           # 5. THE MARSH   ·   #
      # T35·       T34  T36 #          |  ·  |           #  T43          ·T44 #
      #   ▲4(82,296)        #         4|  ·  |5          #        ▲5(402,296) #
      #  T33· ★4(142,332)===#==4-------+  ·  +----5======#==★5(346,332) · T42 #
      #      ·         T32  #      y=364 [N]             #   T41       ·      #
      # T30   · T31         +#############=##############+ (T45*: Cave·Nook!) #
      #        ·   T28 · · ·[W](176,428) [G⌂] (308,428)[E]· · · T39  ·   T40  #
      #   T29  ·            #   THE CENTRAL ISLAND       #     T37    ·  T38  #
      #       ·             #  4-Room Cellar + R1..R6    #             ·      #
y=494 +######[=]############+##[SW](186,498)[SE](298,498)+#############[=]####+
      # 1. THE BRAMBLES     ·     ·   #   |   #  ·       ·  2. THE SHORE ·    #
      #   T03     ·   T02    · · ·   1|   #   |2  · · · ·     T10   T11   ·T12#
      #          ▲1(90,562)   T01     |   #   |        T13         ▲2(398,566)#
      #   T04     ·  ★1(154,594)======+=> #   | <======★2(338,594) ·     T14  #
      #            · · ·  T05    · · · · [=] · · · ·      T15 · ·             #
      # T06         T07          T08      #        T16              T17       #
      #        T09 (Hedge Maze)           #               T18 (Boat Wreck)    #
y=728 +###################################+###################################+
       ( ### = Untraversable Surface Terrain; [=] = Ring Road & Feeder Passes )
```

### 3.2 Zone, Ring Road & Biome Coordinate Table (`484 × 728` Grid)

| Zone / Biome (`BiomeRegionId`) | Tile Bounding Box `(x0..x1, y0..y1)` | Dominant Bomb | Roadside Lookout `(x, y)` | Off-Road Headwater Dam `(x, y)` | Ring Road, Stream & Cave Connections |
|---|---|---|:-:|:-:|---|
| **0. The Central Island (`The Garden`)** (`'the-garden'`) | `x = 176..308, y = 364..494` *(Moat ring `168..316, 356..502`)* | **Starter `Bomb` + `R1–R6` (`All 7`)** | **Central Overlook** `(242, 396)` | *(Central Sluice `(242, 372)`)* | **5 Feeder Lanes onto the Ring Road:** `N (242, 360 → 242, 168)`, `W (172, 428 → 102, 428)`, `E (312, 428 → 382, 428)`, `SW (186, 498 → 186, 632)`, `SE (298, 498 → 298, 632)`. **Underworld:** `Central Well (242, 416) → Grand Cistern`. |
| **1. The Brambles** (`'the-brambles'`) | `x = 0..242, y = 494..728` *(+ SW flank `0..176, 450..494`)* | **`1. Fire Bomb`** | **`▲1` The Old Oak** `(90, 562)` *(on Ring Road)* | **`★1` The Briar Owl Dam** `(154, 594)` *(off-road)* | **Ring Road Arc:** meanders from `(102, 428 → 74, 514)` past **`▲1 (90, 562)`** and curves east `(102, 614 → 186, 632 → 242, 638)` into **The Shore**. **Stream 1:** flows from `★1 (154, 594)` north to **Clocktower Latch 1**. |
| **2. The Shore** (`'the-shore'`) | `x = 242..484, y = 494..728` *(+ SE flank `308..484, 450..494`)* | **`2. Decoy Bomb`** | **`▲2` The Lighthouse** `(398, 566)` *(on Ring Road)* | **`★2` The Pack-Otter Sea-Lock** `(338, 594)` *(off-road)* | **Ring Road Arc:** winds east `(242, 638 → 298, 632 → 382, 616)` and curves north along the coast past **`▲2 (398, 566)`** into **The Marsh `(398, 474)`**. **Stream 2:** flows from `★2 (338, 594)` north to **Clocktower Latch 2**. |
| **3. The Cliffs** (`'the-cliffs'`) | `x = 0..176, y = 0..234` *(+ E spur `176..220, 156..234`)* | **`3. Wind Bomb`** | **`▲3` The Watchpost** `(84, 96)` *(on Ring Road)* | **`★3` The Weathervane Bird Dam** `(154, 62)` *(off-road)* | **Ring Road Arc:** climbs gently north `(96, 246 → 72, 148)` past **`▲3 (84, 96)`** and winds SE `(136, 118 → 206, 162)` onto **Clocktower Gate Plaza `(242, 168)`**. **Stream 3:** flows from `★3 (154, 62)` to **Latch 3**. |
| **4. The Quarry** (`'the-quarry'`) | `x = 0..176, y = 234..450` *(+ E spur `176..220, 234..364`)* | **`4. Magnet Bomb`** | **`▲4` The Crane** `(82, 296)` *(on Ring Road)* | **`★4` The Quarry Excavator Dam** `(142, 332)` *(off-road)* | **Ring Road Arc:** runs north along the outer rim `(102, 428 → 106, 384 → 92, 338)` past **`▲4 (82, 296)`** into **The Cliffs `(96, 246)`**, skirting the sunken Quarry Pit to the east. **Stream 4:** flows from `★4 (142, 332)` to **Latch 4**. |
| **5. The Marsh** (`'the-marsh'`) | `x = 308..484, y = 234..450` *(+ W spur `264..308, 234..364`)* | **`5. Ice Bomb`** | **`▲5` The Sluicehouse** `(402, 296)` *(on Ring Road)* | **`★5` The Frost Automaton Dam** `(346, 332)` *(off-road)* | **Ring Road Arc:** winds north across low causeways `(398, 474 → 382, 428 → 378, 384 → 392, 338)` past **`▲5 (402, 296)`** into **The Mountain `(388, 252)`**; **Cave Nook `T45`** sits off-road underground at `underworld:(304, 384)`. **Stream 5:** flows from `★5 (346, 332)` to **Latch 5**. |
| **6. The Mountain** (`'the-mountain'`) | `x = 308..484, y = 0..234` *(+ W spur `264..308, 156..234`)* | **`6. Rock Bomb`** | **`▲6` The Chimney** `(400, 96)` *(on Ring Road)* | **`★6` The Boiler Serpent Dam** `(332, 62)` *(off-road)* | **Ring Road Arc:** winds from **Clocktower Gate Plaza `(242, 168 → 316, 142 → 354, 118)`** past **`▲6 (400, 96)`** and curves south `(422, 124 → 412, 168 → 394, 212)` into **The Marsh**. **Stream 6:** flows from `★6 (332, 62)` to **Latch 6**. |
| **Apex: The Clocktower Basin** (`'the-clocktower'`) | `x = 176..308, y = 0..156` *(North Causeway `220..264, 156..364`)* | **All `7` Bombs + All `6` Streams** | *(Roadside Plaza `(242, 168)`)* | **6-Latch Hydraulic Gate `(242, 148)` → The Clocktower `(242, 64)`** | The Ring Road sweeps right across the plaza in front of **The Clocktower Gate `(242, 168)`**, so Sneak can walk up and inspect all `6` Hydraulic Waterwheel Latches at any time! |

---

### 3.3 Exact Coordinates `(x, y)` of All `60` Nooks (`59` Surface + `1` Cave Nook)

#### A. The `6` Bomb Nooks on The Central Island (`R1–R6` — All on `surface`)

Arranged in a clockwise `~40`-tile loop around the **Mouse House `(242, 428)`**
on **The Central Island (`x = 176..308, y = 364..494`)**:

| ID | Bomb Nook | Layer & Tile `(x, y)` | Screen `(sx, sy)` | Bomb Awarded | How Reached on The Central Island |
|:-:|---|:-:|:-:|---|---|
| **R1** | **The Fire Nook** | `surface:(242, 476)` | `(11, 18)` | **1. Fire Bomb** | Blast the cracked `%` south garden terrace wall with starter **Bomb** from the Cellar exit. |
| **R2** | **The Decoy Nook** | `surface:(286, 460)` | `(13, 17)` | **2. Decoy Bomb** | Burn the southeast `B` briar hedge with **Fire Bomb**. |
| **R3** | **The Wind Nook** | `surface:(196, 460)` | `(8, 17)` | **3. Wind Bomb** | Lure the sleeping **Garden Gatekeeper Beetle** off the southwest greenhouse latch with **Decoy Bomb**. |
| **R4** | **The Magnet Nook** | `surface:(196, 408)` | `(8, 15)` | **4. Magnet Bomb** | **Wind** blast-jump across the `2`-tile west trellis gap. |
| **R5** | **The Ice Nook** | `surface:(286, 408)` | `(13, 15)` | **5. Ice Bomb** | Pull the iron cistern draw-beam across the northeast garden pool with **Magnet Bomb**. |
| **R6** | **The Rock Nook** | `surface:(198, 388)` | `(9, 14)` | **6. Rock Bomb** | Freeze the north garden waterfall veil (`\|`) with **Ice Bomb** to enter the overlook vault (unlocking **Central Overlook `(242, 396)`** & all `5` feeder bridges onto **The Estate Ring Road**!). |

#### B. The `54` Trial Nooks Across the `6` Outer Biomes (`T01–T54` = `9` per Biome; `53` Surface + `1` Cave)

Within each biome, all `9` Trial Nooks sit **off-road** (`~90–140` tiles apart
across three bands: inner approaches, mid-biome stream/terrace spurs off the
**Ring Road**, and outer rim / **Headwater Dam**), with **`T45` in Biome 5
serving as the game's single Underworld Cave Nook**:

| Biome | Nook ID & Trial Name | Layer & Tile `(x, y)` | Screen `(sx, sy)` | Placement & Off-Road Approach Notes |
|---|---|---|---|---|
| **1. The Brambles** *(`Fire` Dominant — SW)* | **T01** *"Twin Fuse Race"* | `surface:(166, 540)` | `(7, 20)` | Off the SW Feeder Lane south of the Central Island SW Drawbridge `(186, 498)` |
| | **T02** *"The Firebreak"* | `surface:(122, 542)` | `(5, 20)` | Briar clearing northeast of roadside **`▲1` The Old Oak `(90, 562)`** |
| | **T03** *"Drop the Weight"* | `surface:(36, 526)` | `(1, 20)` | Western hollow-log ravine west of the Ring Road |
| | **T04** *"Melt in Order"* | `surface:(42, 596)` | `(1, 22)` | Mossy rain-hollow southwest of **`▲1` The Old Oak `(90, 562)`** |
| | **T05** *"No Match, Borrow the Ray"* | `surface:(212, 562)` | `(9, 21)` | Sunbeam mirror glade east of the SW Feeder Lane |
| | **T06** *"Smoke the Perch"* | `surface:(38, 668)` | `(1, 25)` | Southwest fern bluff outside the Ring Road loop |
| | **T07** *"The Burning Bridge"* | `surface:(118, 672)` | `(5, 25)` | South of the Ring Road & **`★1` The Briar Owl Dam `(154, 594)`** |
| | **T08** *"Ember Downwind"* *(Cross-Border Twin w/ `T15`)* | `surface:(229, 672)` | `(10, 25)` | West bank of the `x = 242` sunken dry South Divide (`26` tiles from `T15`); fires **Sunbeam Laser** East to drop `T15`'s bridge, unsealed West via `T15`'s **Decoy Horn**! |
| | **T09** *"The Canopy Maze"* *(Hidden Nook)* | `surface:(154, 706)` | `(7, 27)` | Deep southern `4 × 4` **Canopy Hedge Maze** (Play zoom locked tight) |
| **2. The Shore** *(`Decoy` Dominant — SE)* | **T10** *"Beetle Relay"* | `surface:(318, 544)` | `(14, 20)` | Off the SE Feeder Lane south of the Central Island SE Drawbridge `(298, 498)` |
| | **T11** *"Mirror Steps"* | `surface:(368, 558)` | `(16, 21)` | Clover terrace west of roadside **`▲2` The Lighthouse `(398, 566)`** |
| | **T12** *"Bait the Drop"* | `surface:(450, 526)` | `(20, 20)` | Northeast shingle bluff east of the Ring Road |
| | **T13** *"Mousehole Messenger"* | `surface:(274, 562)` | `(12, 21)` | Walled tide-yard northwest of **`★2` The Pack-Otter Sea-Lock `(338, 594)`** |
| | **T14** *"Chirp and Chute"* | `surface:(448, 596)` | `(20, 22)` | Seaward headland southeast of **`▲2` The Lighthouse `(398, 566)`** |
| | **T15** *"Lock Out the Keeper"* *(Cross-Border Twin w/ `T08`)* | `surface:(255, 672)` | `(11, 25)` | East bank of the `x = 242` sunken dry South Divide (`26` tiles from `T08`); projects **Decoy Horn `♪`** West to unlatch `T08`, unsealed East via `T08`'s **Sunbeam Laser**! |
| | **T16** *"Tidal Bell Relay"* | `surface:(358, 672)` | `(16, 25)` | Driftwood Bank south of the Ring Road & Sea-Lock |
| | **T17** *"The Dazed Ferry"* | `surface:(446, 664)` | `(20, 25)` | Outer basalt sea stacks |
| | **T18** *"The Sunken Hold"* *(Hidden Nook)* | `surface:(402, 706)` | `(18, 27)` | Inside the stranded **Toy Boat Wreck** at the southern tip |
| **3. The Cliffs** *(`Wind` Dominant — NW)* | **T19** *"Whirlwind Artillery"* *(Cross-Divide Twin w/ `T36`)* | `surface:(172, 221)` | `(7, 8)` | North rim of the `y = 234` sunken dry West Divide (`26` tiles from `T36`); **Wind** vortex catapults **Bomb** South to crack `T36`, unsealed North by `T36`'s **Magnet Crane-Cart**! |
| | **T20** *"Buried Circuit"* | `surface:(124, 198)` | `(5, 7)` | Sand-swept step east of the Ring Road `(88, 198)` |
| | **T21** *"Updraft Delivery"* | `surface:(34, 178)` | `(1, 6)` | Western sea-cliff overlook west of the Ring Road |
| | **T22** *"Hop the Flip"* | `surface:(114, 152)` | `(5, 5)` | Directly beside the upward **Blowhole exit `(112, 148)`** |
| | **T23** *"Gale Vane Chain"* | `surface:(158, 102)` | `(7, 3)` | East cliff viaduct between the Ring Road & Stream 3 |
| | **T24** *"Cross-Gust Catapult"* | `surface:(36, 112)` | `(1, 4)` | Outer sea crag west of the Ring Road |
| | **T25** *"Sailed on the Squall"* | `surface:(104, 48)` | `(4, 1)` | High cistern ledge north of roadside **`▲3` The Watchpost `(84, 96)`** |
| | **T26** *"Eye of the Parapet"* | `surface:(36, 46)` | `(1, 1)` | Northwesternmost sea crag northwest of **`▲3` The Watchpost `(84, 96)`** |
| | **T27** *"Gull Ledge"* *(Hidden Nook)* | `surface:(156, 30)` | `(7, 1)` | High northern wind-ledge north of **`★3` The Weathervane Bird Dam `(154, 62)`** |
| **4. The Quarry** *(`Magnet` Dominant — W)* | **T28** *"Bent Trajectory"* | `surface:(146, 404)` | `(6, 15)` | North of the West Feeder Lane `(172, 428 → 102, 428)` |
| | **T29** *"Rail Tug"* | `surface:(64, 426)` | `(2, 16)` | Lower cobble terrace west of the Ring Road `(102, 428)` |
| | **T30** *"Magnetic Ferry"* | `surface:(36, 374)` | `(1, 14)` | Western red-brick gorge west of the Ring Road |
| | **T31** *"Sphere Pinball"* | `surface:(134, 372)` | `(6, 14)` | Sunken Quarry Pit east of the Ring Road, near the Drift mouth `(118, 356)` |
| | **T32** *"Attractor Lure"* | `surface:(186, 346)` | `(8, 13)` | East aqueduct trestle below **`★4` The Quarry Excavator Dam `(142, 332)`** |
| | **T33** *"Roundhouse Pull"* | `surface:(36, 314)` | `(1, 12)` | Outer terrace southwest of roadside **`▲4` The Crane `(82, 296)`** |
| | **T34** *"Polarity Reversal"* | `surface:(144, 292)` | `(6, 11)` | Upper crane gantry east of **`▲4` `(82, 296)`** and north of `★4` |
| | **T35** *"Thunder Ridge"* *(Hidden Nook)* | `surface:(34, 272)` | `(1, 10)` | Storm-lashed northwest iron mesa (drag metal onto rod with **Magnet** to call down lightning) |
| | **T36** *"The Iron Bridge"* *(Cross-Divide Twin w/ `T19`)* | `surface:(172, 247)` | `(7, 9)` | South rim of the `y = 234` sunken dry West Divide (`26` tiles from `T19`); **Magnet** Mine-Cart cantilever boom yanks `T19`'s bar open North, unsealed South by `T19`'s **Wind** catapult! |
| **5. The Marsh** *(`Ice` Dominant — E)* | **T37** *"Frozen Mid-Drift"* | `surface:(346, 434)` | `(15, 16)` | Just south of the East Feeder Lane `(312, 428 → 382, 428)` |
| | **T38** *"Curling Cube"* | `surface:(434, 426)` | `(19, 16)` | Wide shallow `;` lily flat east of the Ring Road `(382, 428)` |
| | **T39** *"Melt and Sink"* | `surface:(346, 380)` | `(15, 14)` | Surface bank beside the **Upper Marsh Waterfall `(336, 368)`**, west of the Ring Road |
| | **T40** *"Coat of Rime"* | `surface:(448, 376)` | `(20, 14)` | Eastern reed-grate channel outside the Ring Road |
| | **T41** *"Too Wide to Roll"* | `surface:(296, 304)` | `(13, 11)` | Weir terrace northwest of **`★5` The Frost Automaton Dam `(346, 332)`** |
| | **T42** *"Drift-Log Bridge"* | `surface:(448, 322)` | `(20, 12)` | Southeast of roadside **`▲5` The Sluicehouse `(402, 296)`** |
| | **T43** *"The Floating Switch"* *(Cross-Divide Twin w/ `T46`)* | `surface:(312, 247)` | `(14, 9)` | South rim of the `y = 234` sunken dry East Divide (`26` tiles from `T46`); curls a **Frost Cube** North through a `'g'`-grated trough onto `T46`'s slag switch, thawed South by `T46`'s **Boiler Steam Pipe**! |
| | **T44** *"Sink Stone, Float Pine"* | `surface:(454, 268)` | `(20, 10)` | Northeast cascade headwaters east of the Ring Road |
| | **`T45` *"Behind the Curtain"* (THE 1 CAVE NOOK!)** | **`underworld:(304, 384)`** | **`(13, 14)`** | **The game's ONLY subterranean Nook!** First glimpsed across the underground chasm from **0. The Grand Cistern `(278, 384)`**; reached by freezing/diverting the surface **Upper Marsh Waterfall at `surface:(336, 368)`** to drain the **Sub-Marsh Siphon** and walk west to `underworld:(304, 384)`! |
| **6. The Mountain** *(`Rock` Dominant — NE)* | **T46** *"Glaze Bank Shot"* *(Cross-Divide Twin w/ `T43`)* | `surface:(312, 221)` | `(14, 8)` | North rim of the `y = 234` sunken dry East Divide (`26` tiles from `T43`); caps two vents (`Boulder + Rock Bomb`) to blast steam South across the divide pipe & melt `T43`'s glacier, unsealed North by `T43`'s **Ice** curling flume! |
| | **T47** *"Quench the Ripple"* | `surface:(448, 204)` | `(20, 7)` | Outer cinder terrace east of the Ring Road |
| | **T48** *"The Curling Backstop"* | `surface:(310, 172)` | `(14, 6)` | Slag-channel bank south of the Ring Road `(316, 142)` |
| | **T49** *"Calm in the Gale"* | `surface:(452, 156)` | `(20, 6)` | Eastern steam-vent field east of the Ring Road |
| | **T50** *"Rock the Beam"* | `surface:(284, 194)` | `(12, 7)` | West Mountain spur overlooking the **North Causeway** |
| | **T51** *"Shut the Shaft"* | `surface:(454, 108)` | `(20, 4)` | Caldera rim east of roadside **`▲6` The Chimney `(400, 96)`** |
| | **T52** *"Geyser Cap"* | `surface:(318, 36)` | `(14, 1)` | High caldera ridge northwest of **`★6` The Boiler Serpent Dam `(332, 62)`** |
| | **T53** *"Kiln Vent Field"* *(Hidden Nook)* | `surface:(454, 44)` | `(20, 1)` | Northeasternmost superheated kiln apron |
| | **T54** *"The Sevenfold Chain"* | `surface:(376, 48)` | `(17, 1)` | Final upper overlook north of **`▲6` The Chimney `(400, 96)`** |

---

### 3.4 Continuous Biome Composition, Large-Scale Contraptions & *Link's Awakening* Escher Cliff Ribbons

*(See [`BIOME_AUTHORING.md`](BIOME_AUTHORING.md) for the complete Three-Scale
Authoring Hierarchy, 7 cross-territory transmission media, simulation & UX
rules, and verification pipeline.)*

Each Outer Biome spans `~75–90` viewport-equivalents (`22 × 26` tiles = `1×`
Play view) on the **continuous-scrolling `484 × 728` canvas** (rendered via
`32 × 32` chunks with **zero flip-screens or room walls**):

1. ***Link's Awakening* Escher Cliff Ribbons (Zero Closed-Contour Requirement):**
   - Because tiles store **no `0 / 1 / 2` height integer** and projectiles/rays
     track `Δ` **only along their local line of flight** (`TECHNICAL.md` §3.1),
     **cliffs do NOT have to form closed contour loops across a biome**.
   - **Open Escher Ribbons (`ledgeCapW / E / N / S`):** A `1–3`-row cliff face
     (`ledgeFace` stack) can rise and terminate locally via rounded lip end-caps
     on flat ground—letting Sneak walk around the capped end onto the top of a
     `3`-row cliff with zero stairs, then hop straight down the stacked face
     (including directly into a `1:1` Underworld well or sinkhole, just like Mabe
     Village's well!) or throw bombs from the lip.
   - **Anchored Barrier Cliffs (Route Gates):** Ends tuck/T-junction into
     impassable water (`~`), outer sea walls, `4 × 4` canopy trees, canyon rock,
     or closed loops **only** when a puzzle or territory intentionally blocks
     walking around on foot.
2. **Authoring in Continuous `(x, y)` Patches + Large-Scale Contraptions (`40–100+` Tiles):**
   - Rather than slicing the overworld into rigid `22 × 26` flip-screen cells,
     `22 × 26` is simply a **viewport-scale ruler** (`1×` Play = `22 × 26`,
     `0.5×` Survey = `44 × 52`, `0.25×` Wide = `88 × 104`). Biomes are authored
     as **composable `(x, y)` terrain & contraption patches** stamped onto the
     shared `484 × 728` canvas.
   - Each biome features **`2–3` large multi-viewport contraptions (`40–100+`
     tiles across)** built from our `7` cross-territory transmission media
     (**Hydrology & Drift-Rafts**, **Unified Laser + Mirror/Periscope Relays**,
     **`'t'` Mine-Cart Viaducts & `3 × 3` Roundhouses**, **Warden Territory &
     Pack-Otter Relays**, **Canyon Gust Lanes & `1:1` Blowholes**, **Linked
     Boiler-Pipe Steam Geysers & Glazed Chutes**, and **`1:1` Surface ↔
     Underworld Skylight/Siphon Coupling**).
3. **Readability, Continuous Persistence & Latched Transit Payloads:**
   - **No invisible wires over long distances:** short local switches use floor
     runes, while large-scale contraptions always use **walkable physical lines**
     (stone aqueducts, `'t'` rails, brass steam pipes, overhead cables, gust
     streaks, or live Lasers), framed whole at **`0.5×` Survey** or **`0.25×`
     Wide** from the biome's roadside **Lookout (`▲1–▲6`)**.
   - **Continuous simulation & transit hold:** because the overworld scrolls
     continuously, props stay live as you travel across a contraption (with
     permanent world latches between major stages), and bombs riding a moving
     **Mine Cart (`'cart'`)** or carried by a **Pack-Otter** hold their active
     field/countdown in transit until reaching a bumper, obstruction, or burrow
     (`TECHNICAL.md` §4, §6).
4. **Three Zero-Note-Taking Cross-Border Twin Nook Pairs (`1` Twin Nook per Biome):**
   - Across three of the raised inter-biome border ridges—stepping down locally
     between stone abutments into a **`7`-tile sunken dry stone divide walled
     `2+` rows UP on both banks** (un-climbable from either side while optically
     and acoustically open)—two Nook courtyards sit `26` tiles apart: **both
     halves visible simultaneously on one `0.5×` Survey screen** (zero
     note-taking!), while Sneak cannot cross the divide directly and must hike
     the long way around via **The Estate Ring Road**.
   - **100% order-independent:** whichever biome you visit first, its courtyard
     uses **that biome's dominant mechanic** to permanently unseal the **opposite
     biome's Nook** right across the sunken divide (`NOOKS_AND_DUNGEONS.md` Part I.B):
     - **South Divide (`x = 242`, `T08 ↔ T15`):** Brambles **`Fire / Sunbeam
       Laser`** burns `T15`'s bridge rope East ↔ Shore **`Decoy / Ear-Trumpet
       Horn`** lures `T08`'s Gatekeeper Beetle West.
     - **West Divide (`y = 234`, `T19 ↔ T36`):** Cliffs **`Wind` Whirlwind
       Artillery** catapults a Bomb South into `T36`'s `%` crib ↔ Quarry
       **`Magnet` Cantilever Mine-Cart Boom** yanks `T19`'s iron bar North.
     - **East Divide (`y = 234`, `T46 ↔ T43`):** Mountain **`Rock` Boiler-Pipe
       Steam Cap** blasts steam South to thaw `T43`'s glacier ↔ Marsh **`Ice`
       Grated Curling Trough** slides a frost cube North onto `T46`'s slag switch.

---

## 4. Biome-by-Biome Breakdown: Lookouts, Toybox Vignettes & Trial Nooks

### 4.0 The Central Island (`The Garden`, `'the-garden'`) — The *Great Plateau* Hub
The moat-ringed central island plateau (`x = 176..308, y = 364..494`, ringed by
one-way garden-wall cliff edges and a deep moat canal):
- **Mouse House & The `4`-Room Cellar (`11 × 13`, `4` rooms):** Start of the
  game; awards **The Bomb Satchel (`Bomb`)** (and houses the `60`-Button
  mousehole behind Coal Chute to the **Proving Grounds**).
- **All `6` Bomb Nooks (`R1–R6` — `22 × 26` Single-Screen Teaching Nooks):**
  Arranged in a self-contained clockwork garden loop around the Central Island,
  each new Bomb opens the garden micro-obstacle to the next Bomb Nook (`R1 Fire
  → R2 Decoy → R3 Wind → R4 Magnet → R5 Ice → R6 Rock`).
- **Central Garden Overlook & Five Feeder Bridges onto The Estate Ring Road:**
  Once all `6` Bomb Nooks are solved, Sneak climbs the **Central Garden
  Overlook** (`0.25×` Wide / `Map` reveal), opens the **Central Rain-Barrel
  Sluice**, and drops the `5` feeder bridges onto the **Unblocked Estate Ring
  Road**, opening free roadside access to all **`6` Outer Biomes** and their
  roadside **Lookouts (`▲1–▲6`)** with all `7` Bombs in hand!

### 4.1 Biome 1: The Brambles (`'the-brambles'` — Dominant Bomb: `1. Fire Bomb`)
Dense southwestern `4 × 4` canopy hedge-woods, dry leaf-litter trails (`,`),
hollow logs, and sunbeam mirror clearings:
- **Roadside Lookout `▲1` — The Old Oak `(90, 562)`:** Sits directly on **The
  Estate Ring Road**; hollow-trunk climb emerging above the canopy to ink **The
  Brambles** and unlock its roadside **Spool**.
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
- **Roadside Lookout `▲2` — The Lighthouse `(398, 566)`:** Sits directly on
  **The Estate Ring Road** overlooking the eastern coast; lantern-tower climb
  that inks **The Shore** and unlocks its roadside **Spool**.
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
- **Roadside Lookout `▲3` — The Watchpost `(84, 96)`:** Sits directly on **The
  Estate Ring Road** along the northwest ridge; turret climb that inks **The
  Cliffs** and unlocks its roadside **Spool**.
- **Master Hydrological Chain & Headwater Dam (`★3` The Weathervane Bird Dam):**
  Ride environmental cliff updrafts (`V`) and `UW-3` **Blowholes** to scale cliff
  rings while using horizontal **Wind** blast-jumps across chasm gaps, blow sand
  piles off buried `,` fuse circuits and magnetic rails, sail **Floating Rafts**
  across cross-current coves, carry downwind embers (`Fire + Gust Lane`) `4`
  tiles across chasms, spin the **Cliff Wind-Vane Turbines**, and defeat **`★3`
  The Weathervane Bird Dam** (`+1` Button) at the **Cliff Cistern** to release
  **Stream 3 (The Cliff Runnel)** into **Clocktower Latch 3**.
- **Trial Nooks (`9` = `T19–T27`):** `7–8` indoor `Wind`-dominant Nooks
  (whirlwind artillery, sand circuits, wind-vane platforms, and cross-gust
  deflections) + `1–2` Hidden Nooks (including **Gull Ledge**).

### 4.4 Biome 4: The Quarry (`'the-quarry'` — Dominant Bomb: `4. Magnet Bomb`)
Western terraced red-brick cobble pits, grooved magnetic floor rails (`M`),
`3 × 3` mine-cart roundhouses (`'t'`), and iron crane gullies:
- **Roadside Lookout `▲4` — The Crane `(82, 296)`:** Sits directly on **The
  Estate Ring Road** along the upper quarry rim; derrick climb that inks **The
  Quarry** and unlocks its roadside **Spool**.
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
- **Roadside Lookout `▲5` — The Sluicehouse `(402, 296)`:** Sits directly on
  **The Estate Ring Road** where the causeway spans the marsh; sluice-spire
  climb that inks **The Marsh** and unlocks its roadside **Spool**.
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
- **Trial Nooks (`9` = `T37–T45`, including the Game's Only Cave Nook `T45`):**
  `7–8` indoor `Ice`-dominant Nooks (frozen mid-drift currents, curling cubes,
  melt-and-sink vs. melt-and-float, frosted crate grate-skimming, and
  `Self-Cryo` spike/laser slides) + **`T45` (*"Behind the Curtain"*)** in the
  `1:1` Underworld at `underworld:(304, 384)`.

### 4.6 Biome 6: The Mountain (`'the-mountain'` — Dominant Bomb: `6. Rock Bomb`)
Northeastern brick-kiln cinder slopes, molten slag flumes, linked high-pressure
steam geysers, and unified fire-laser galleries:
- **Roadside Lookout `▲6` — The Chimney `(400, 96)`:** Sits directly on **The
  Estate Ring Road** along the caldera approach; brick-flue climb that inks
  **The Mountain** and unlocks its roadside **Spool**.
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
| **Single-Screen Trial Nooks (`T01–T54`, `9` per Biome)** | **`54`** | `1` Button (+ physical kick-down shortcut / zip-line) awarded at the cushion altar of each Trial Nook across the **`6` Outer Biomes** (`9 × 6 = 54`, including `1` Cross-Border Twin Nook and `1` Hidden Nook per biome; `NOOKS_AND_DUNGEONS.md` Part I.B). |
| **Outdoor Headwater Automaton Dams (`★1–★6`, `1` per Biome)** | **`6`** | `1` Master Button awarded upon smashing each biome's Headwater Automaton Dam (**`★1` Briar Owl Dam**, **`★2` Pack-Otter Sea-Lock**, **`★3` Weathervane Bird Dam**, **`★4` Quarry Excavator Dam**, **`★5` Frost Automaton Dam**, and **`★6` Boiler Serpent Dam**) and releasing its stream into **The Clocktower Gate**. |
| **Total (`10` Buttons × `6` Biomes)** | **`60`** | Spent with **Grandma in ANY order** (`GAME.md` §6) on **`4` Wearable Tunics** (`8` each = `32`: *Bramble-Stitch Cloak*, *Lead-Button Waistcoat*, *Frostwool Coat*, *Cinderweave Apron*, equip `1` at a time) and **`3` Bomb Satchel Upgrades** (`8 + 10 + 10 = 28`: `3` live bombs, `Reach 2`, `4` live bombs), plus the `60`-Button **Golden Thread Cape & Proving Grounds**! *(Map Fast-Travel Spools sit strictly at the `8` hubs: **Mouse House** + **`▲0–▲6` Lookouts**.)* |
