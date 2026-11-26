# Overworld: The Estate (Seamless `484 × 728` World)

The companion to [`GAME.md`](GAME.md), [`TECHNICAL.md`](TECHNICAL.md),
[`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md), and
[`INSPIRATION.md`](INSPIRATION.md):
one seamless **pure-2D orthographic sprite-based estate** (`zone: 'estate'`)
measuring **`22 × 28` screen-equivalents (`484 × 728` tiles**, `16 × 23` cached
`32 × 32` chunks, `~490` land screen-equivalents), containing **The Garden**
tutorial plateau, all **9 outdoor estate zones**, **`8` Lookouts (`▲1–▲8`)**,
**`60` Single-Screen `22 × 26` Nooks** (`6` Bomb Nooks `R1–R6` + `54` Trial
Nooks `T01–T54`, including `~8–10` Hidden Nooks), open-ended **Clockwork /
Toybox Stealth Vignettes**, **`4` Outdoor Headwater Automaton Dams**, and the
cascading **`8` Zone Streams → `4` Great Aqueducts (`South`, `West`, `East`,
`North`)** that spin **Waterwheel Gates** to unlock territories and converge on
the **Four Hydraulic Waterwheel Latches** of **The Clocktower Gate**.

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

### 2.1 Honest 2D Sensory Grammar
- **Two-Tone Ground Sight Bands:** `1–2`-tile solid inner band (spots Sneak even
  in cover) + `3–5`-tile striped outer band (100% hidden inside tall grass,
  canopy shadow, `Rock` shadow pillars, or `5 s` **Fire** dry-grass smoke).
- **Through-Wall Sound vs. Line-of-Sight Light/Smoke:** Acoustic rings (**Decoy
  Bomb** `♪` chirp, **Bomb** `BOOM` startle, **Hanging Brass Bell** chime) pass
  through walls, hedges, and closed gates, whereas **Fire** smoke curtains,
  lit braziers, and **Rock** pillars obey strict line of sight.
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

### 2.4 Cascading Hydrological Progression: `8` Zone Streams → `4` Great Aqueducts → `The Clocktower Gate`

Rather than collecting abstract dungeon keys, **blocking, unblocking, and
redirecting water across The Estate is the primary territory-unlock and finale-
unlock mechanism**:
- **Local vs. Global Routing:** Inside each zone, you frequently **block or
  divert** a stream temporarily (`~ → ;`)—felling a log, rolling a boulder, or
  freezing a waterfall with **Ice** to ground respawning drift-rafts into a
  bridge, expose a submerged Nook entrance, or strand a swimming Warden—and then
  **unblock and align the zone's master sluice** so its water rushes forward!
- **Territory Waterwheel Gates & Confluence Locks:** Each zone's restored stream
  spins the **Waterwheel Gate** into the next territory *and* merges with its
  partner stream at a regional **Confluence Lock** (guarded by one of Squeak's
  **`4` Outdoor Headwater Automaton Dams**), forming one of the **`4` Great
  Aqueducts (`South`, `West`, `East`, `North`)** that trace **live blue water
  lines across Grandma's Map** into the **Four Hydraulic Waterwheel Latches** of
  **The Clocktower Gate**:

| Zone & Tributary Stream | Master Chain Medium | `Upstream → Midstream → Downstream` Hydrological Progression | Great Aqueduct Fed |
|---|---|---|---|
| **0. The Garden** *(Garden Gutter)* | **Rain-Barrel Gutter & Counterweight Gate** *(Water + Pulley)* | `1.` Blast `%` plug on Overlook Rain Barrel → spins Smithy Waterwheel (`+1` Button) → `2.` Fell trellis log at Y-fork to divert water into South Gate Bucket while ringing Garden Bell to lure Gatekeeper Beetle off latch → `3.` Filled bucket drops the **Garden Drawbridge** and spills the starter rill into **The Meadow**. | Feeds **Stream 1 (The Millstream)** |
| **1. The Meadow** *(Stream 1: The Millstream)* | **Millstream Aqueduct & Windmill Drive-Shaft** *(Water + Geyser + Fire)* | `1.` Crack Upper Millpond `%` sluice → washes **Dozing Toad** onto west steam-vent cap, boosting east **`lift` updraft** to **`▲1` The Bellpost** → `2.` Roll pasture boulder into south spill-ditch to divert brook through the **Millrace**, flooding the lower pond (floating a **Shell Tortoise** ferry to `T33`) and spinning the **Old Mill Waterwheel** → `3.` Cranks open the **Briar Waterwheel Gate** south into **The Brambles** (and powers **Quarry Lift** once lit with **Fire**). | Merges with **Stream 2** → **1. South Aqueduct** |
| **2. The Brambles** *(Stream 2: Briar Brook)* | **Canopy Sunbeam Mirror & Briar Culvert Chain** *(Laser + Smoke + Log + Water)* | `1.` Burn entry `B` brambles and aim `1st` **Sun-Mirror** north through hollow hedge → `2.` In **Owl Clearing**, ignite downwind `,` leaves (`5 s` smoke blinds **Perched Owl** & shields crate `W`) to raise an **`L` Mirror Periscope** → `3.` Fell notched log over rain-hollow drip veil (`\|`) to bounce beam into **`▲2` The Old Oak**, **`R1` The Fire Nook**, and the resin-choked **Briar Culvert**—releasing **Briar Brook** into the **Orchard Confluence Lock**! | **1. South Aqueduct** *(unseals Snowfield Sluice & flows north to Clocktower Latch 1)* |
| **3. The Snowfield** *(Stream 3: Glacier Flume)* | **Thawed Glacier Flume & Frost Automaton Dam** *(Fire + Water + Steam + Decoy)* | `1.` Melt cliff-top **Glacier Snowbank Plug** with **Fire** (*Melt-to-Birth-a-Stream*), sending a Waterfall down the dry stone flume → `2.` Float a burning crate (`W`) down the flume to thaw **`▲3` The Weathervane** waterwheel and wake an ice-locked **Shell Tortoise** ferry to **`R2` The Decoy Nook** → `3.` At the sunken **Icehouse Yard (`22 × 26` Frame)**, use **Fire + Decoy + Bomb** to shatter **The Frost Automaton Dam** (`+1` Button), sending **Glacier Flume** north through the **Quarry Waterwheel Gate**! | Merges with **Stream 4** → **2. West Aqueduct** |
| **4. The Quarry** *(Stream 4: Quarry Sluice)* | **Mine-Cart Roundhouse & Excavator Dam** *(Boulder + Cart Track + Wind + Magnet)* | `1.` Bait **Clockwork Quarry Ram** into `%` timber crib on upper mesa to drop a counterweight boulder that levels the broken aqueduct trestle → `2.` Clear sand-buried `3 × 3` **Roundhouse Dial** (`Wind`, `R3`) and rotate `'t'` track `90°` CW to reach **`▲4` The Crane** & **`R4` The Magnet Nook** → `3.` Pull the iron aqueduct spans into place with a **Mobile Magnet Cart** and topple **The Quarry Excavator Dam** (`+1` Button) at the pit rim, releasing **Quarry Sluice** into the **West Confluence Lock**! | **2. West Aqueduct** *(unseals East Stream Weir & flows east to Clocktower Latch 2)* |
| **5. The Stream** *(Stream 5: Weir Cascade)* | **Three-Weir Cascade, Drift-Log & Tortoise Lock** *(Waterfall + Drift-Rafts + Sluice + Ice)* | `1.` Ride respawning **Drift-Logs** down upper rapids and fell a pine across East Fork throat—temporarily damming east fork (`~ → ;`) and diverting waterfall down West Canal to spin **`▲5` The Sluicehouse** waterwheel → `2.` Flooded West Canal floats two grounded **Shell Tortoises** into a relay ferry to **`R5` The Ice Nook** → `3.` Freeze **Upper Waterfall (`\|`)** with **Ice** to ground three drift-rafts across the lower gorge, open the **Estuary Waterwheel Gate** into **The Shore**, and release **Weir Cascade**! | Merges with **Stream 6** → **3. East Aqueduct** |
| **6. The Shore** *(Stream 6: Tidal Canal)* | **Lighthouse Fresnel Laser & Pack-Otter Sea-Lock** *(Tide Dam + Otter Courier + Laser Mirrors)* | `1.` Temporarily dam incoming tide runnel (`~ → ;`) to strand `1st` **Pack-Otter Thief** on a sandbar → `2.` Bait `2nd` **Pack-Otter** with a ticking **Bomb** beside a shiny sphere so it couriers the bomb into **Otter Burrows** (`+1` Button) → `3.` Climb **`▲6` The Lighthouse** and pull its magnetic Fresnel lens (`Magnet`) so the coastal **Laser Beam** bounces across three sea-stack **Mirrors** to open the **Tidal Sea-Lock**—merging with **Weir Cascade** at the **East Confluence Lock** (and floating the **North Shore Ferry** to **The Mountain**)! | **3. East Aqueduct** *(flows north to Clocktower Latch 3)* |
| **7. The Mountain** *(Stream 7: Hot-Spring Flume)* | **Cold-Spring Slag Aqueduct & Boiler Serpent Dam** *(Water-on-Slag + Steam + Ice + Magnet)* | `1.` Crack `%` aqueduct wall above Hot Springs so cold water crust-cools the outer slag trench and raises a **Steam Updraft (`lift`)** to **`▲7` The Chimney** → `2.` Cap two lower steam vents (boulder + washing a **Dozing Salamander-Toad** onto the middle grate) to boost the upper caldera updraft → `3.` Ride an iron-shelled **Furnace Tortoise** (`Magnet`) across the slag moat and defeat **The Boiler Serpent Dam** (`+1` Button) at the **Furnace Yard**, releasing **Hot-Spring Flume** west through the **Cliff Viaduct Gate**! | Merges with **Stream 8** → **4. North Aqueduct** |
| **8. The Cliffs** *(Stream 8: Cistern Runnel)* | **Cross-Gale Wind-Turbine & Weathervane Bird Dam** *(Ice + Wind + Rock Calm-Lee Inversion)* | `1.` Freeze cliff waterfall (`\|`) with **Ice** so a **Wind** whirlwind can catapult a **Fire Bomb** across the gorge to **`▲8` The Watchpost** & **`R6` The Rock Nook** → `2.` Cast three simultaneous **calm lees** (**Rock** block + **Magnet** iron crate + risen `'L'` pillar) to *stop* three always-on **Guard Wind Vanes** and open the **Cliff Cistern** → `3.` Ground **The Weathervane Bird Dam** (`+1` Button) with **Rock** windbreaks, merging **Cistern Runnel** with **Hot-Spring Flume** at the **North Confluence Lock** and dropping the **Gale Steps Drawbridge** onto **The Terrace**! | **4. North Aqueduct** *(flows east across causeway to Clocktower Latch 4)* |
| **9. The Terrace** *(The Clocktower Basin)* | **Four-Aqueduct Hydraulic Gate Synthesis** *(All 4 Great Aqueducts = 8 Streams)* | All **`4` Great Aqueducts (`South`, `West`, `East`, `North`)** pour into the four corners of **The Terrace Courtyard** (and through the outer sluice ring of **The Grand Cistern** below). One final outdoor synthesis routes all four streams simultaneously into the **Four Hydraulic Waterwheel Latches** of **The Clocktower Gate**—winding open the great brass doors of **The Clocktower (`1F–4F`)**! | **Unlocks The Clocktower Finale** |

### 2.5 The `1:1` Underworld Connector Layer: `The Grand Cistern` + `8` Regional Bypass Caves & Siphons (`zone: 'underworld'`)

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
     Sneak's feet, so distance walked underground equals exact distance traveled
     across the surface above!
   - **Glimpsing Unreached Caves as Soft Hints:** Because all underground caves
     and **The Grand Cistern** sit on the same `484 × 728` Underworld layer at
     true `1:1` world coordinates, walking along a tunnel (or stepping to `0.5×`
     Survey zoom) frequently lets the viewport clip into the edge of a
     **neighboring, not-yet-reached cave chamber, a glowing Lantern Root, a
     rushing underground siphon, or a Hidden Nook archway** across a rock wall
     or chasm—giving players a natural visual breadcrumb (*"How do I get into
     that cavern just east of here?"*).
   - **1:1 Skylights & Well Shafts:** Open surface wells, sinkholes, and grated
     courtyard drains cast real `1:1` daylight patches (or dripping water veils
     `|`) onto the exact `(x, y)` Underworld tiles below—letting Sneak spot a
     shaft of daylight in a cave and realize there is a wellhead or crackable
     `%` floor plug at that exact `(x, y)` spot on the surface above!
2. **Distinct Role from the `60` Nooks:**
   - **Nooks (`zone: 'nook'`, `60` total):** Self-contained `1 × 1` (`22 × 26`,
     zero scrolling) single-door puzzle boxes that award `1` Button or a new
     Bomb.
   - **The Underworld (`zone: 'underworld'`):** **Multi-entrance traversal,
     bypass, and hydrological-siphon connectors** (`2–4` surface stairs, wells,
     sinkholes, mine drifts, or upward **Blowholes** each) that tunnel *under*
     cliff walls, rivers, and locked surface courtyards. Each cavern starts dim
     until Sneak ignites its **Lantern Root** with **Fire**, which permanently
     brightens the passage and inks its **dashed `1:1` subterranean overlay onto
     Grandma's Map**. (`3–4` of the `~8–10` **Hidden Nooks** also have their
     secret archway tucked inside an Underworld cavern!)
3. **Surface ↔ Underworld `1:1` Hydrological Coupling:**
   - **Drain on Surface `(x, y)` → Walk Through Below `(x, y)` (`~ → ;`):**
     Damming or freezing a waterfall on the surface drains a deep pond *and*
     stops the cascade pouring down the sinkhole at `(x, y)`—turning a flooded
     underground culvert (or a bomb-dousing underground waterfall veil `|`) into
     a dry walkthrough bypass!
   - **Clear Siphon Below → Fountain on Surface (*Inverted Siphons*):** When a
     surface stream hits an unscalable stone wall at `(x1, y1)`, it drops down a
     sinkhole into an **Underworld Siphon Culvert** running from `(x1, y1)` to
     `(x2, y2)`; clearing the subterranean `%` blockage, rotating a `'t'`
     mine-cart valve, or herding a **Light-Shy Cave Crab** onto the underground
     pressure plate sends the water shooting back up a surface fountain at
     `(x2, y2)` on the far side of the wall!
4. **The `1:1` Underworld Topology (`The Grand Cistern` Hub + `8` Regional Bypasses):**

| Underworld Passage | Size | Surface Entrances Joined (Non-Linear Bypasses) | Hydrological & Traversal Coupling |
|---|:-:|---|---|
| **0. The Grand Cistern (Central Hub)** | `~6–8` screens (`2 × 3` + spokes) | **The Garden** (Old Well) ↔ **The Meadow** (Millpond Sinkhole) ↔ **The Brambles** (Root Cellar) ↔ **The Quarry** (East Drift) ↔ **The Stream** (Weir Drain) ↔ **The Terrace** (Courtyard Grate) | Central subterranean rotunda beneath the heart of The Estate. As each of the **`4` Great Aqueducts** is restored, its water roars through one quadrant of the Grand Cistern—floating **Shell Tortoise / Raft** shortcuts between spokes while feeding the hydraulic risers up to **The Clocktower Gate**! |
| **1. Millpond Culvert & Geyser Tunnel** | `2` screens | **The Meadow** (Upper Millpond Well ↔ Bellpost Bluff Foot) | Flooded until you temporarily dam the Upper Millpond waterfall; once drained, lets you walk *under* the guarded bridge and emerge behind the **Dozing Toad** (or access Hidden Nook `T33`). |
| **2. Hollow-Root Undercroft** | `2` screens | **The Meadow** (Orchard Cellar) ↔ **The Brambles** (Owl Clearing Root-Hole & Old Oak Trunk) | Dark root tunnel Populated by **Light-Shy Cave Crabs**; lighting its **Lantern Root** with **Fire** opens a permanent stealth bypass *underneath* the Perched Owl's clearing. |
| **3. Sub-Glacier Steam Flume** | `3` screens | **The Brambles** (Cinder Trail Sinkhole) ↔ **The Snowfield** (Weathervane Crypt & Icehouse Yard Rear Grate) | Carries geothermal steam and the **Glacier Flume** inverted siphon beneath the snow wall; clearing the frozen underground sluice pops you up inside the locked **Icehouse Yard** from below! |
| **4. Abandoned Mine-Cart Drift** | `3` screens | **The Snowfield** (North Drift) ↔ **The Quarry** (`1F` Quarry Pit Floor ↔ Derrick Crane Base) | Multi-branch `'t'` cart-track tunnel with a dark `3 × 3` roundhouse dial; riding or sending a bomb-loaded **Mine Cart** through the drift connects the Snowfield and Quarry Pit floor directly without climbing the outer mesas. |
| **5. Weir Siphon & Ice-Falls Grotto** | `2` screens | **The Quarry** (East Gorge) ↔ **The Stream** (Behind Upper Falls & Sluicehouse Basement) | Entered by freezing the **Upper Waterfall (`\|`)** on the surface; houses the inverted siphon that carries the **West Aqueduct** under the river gorge (plus Hidden Nook `T47`). |
| **6. Smuggler's Tidal Tube** | `2` screens | **The Stream** (Estuary Drain) ↔ **The Shore** (Tide-Pool Well & Lighthouse Cellar) | Flooded at high tide; damming the surface tide runnel drains the tube (`~ → ;`) so you can bypass the outer cliff gates and emerge inside **`▲6` The Lighthouse** base. |
| **7. Kiln Ash-Flue & Slag Siphon** | `3` screens | **The Stream** (Upper Weir) ↔ **The Mountain** (Hot-Spring Grotto & Furnace Yard Firebox) | Subterranean brick flue beneath the volcano slopes; diverting cold spring water from above quenches its slag floor into a fast east–west underground highway between **The Stream** and **The Mountain**. |
| **8. Sea-Cave Blowhole Cavern** | `3` screens | **The Shore / North Bay** (Sea-Level Cave Mouth) ↔ **The Cliffs** (Upper Parapet & Cliff Cistern) | Houses the great upward **Blowhole (`Δ += 2`)**: drop a bomb (or step into the thermal column once uncapped) at sea level to shoot straight up through the cliff rock onto the high **Cliffs** parapet! |

---

## 3. The Seamless Estate at a Glance (`22 × 28` Screen-Eq = `484 × 728` Tiles)

- `G⌂` **The Garden (`~x = 220..264, y = 380..430`)** — tutorial plateau housing
  **Mouse House & The Cellar** (`11 × 13` Dungeon 0 → **The Bomb Satchel /
  Bomb**)
- `▲1–▲8` **`8` Regional Lookouts** (summit platform → inks zone on **Grandma's
  Map** + unlocks Lookout Spool + Spool line down)
- `R1–R6` **`6` Bomb Nooks** (Button-Lock `3, 8, 15, 24, 34, 45` → **Fire,
  Decoy, Wind, Magnet, Ice, Rock**)
- `★` **`4` Major Multi-Room Dungeons + `The Clocktower`** (**The Icehouse, The
  Quarry Pit, The Furnace, The Sea Caves**, and **The Clocktower**)

```text
         x = 0 ................................................ 484 tiles (22 screens)
  y = 0  +----------------------------------------------------------+
         |  THE CLIFFS (W)      |     THE TERRACE (T)     |   THE   |
         |  ★ The Sea Caves     |     ★ The Clocktower    |MOUNTAIN |
         |  [R6 Rock Nook] ▲8   |    [Clocktower Gate]    |   (F)   |
         |                      |    [Terrace Causeway]   | ★Furnace|
         |----------------------+------------+------------+   ▲7    |
         |                      |            |            |---------|
         |  THE QUARRY (Q)      | THE MEADOW | THE STREAM |         |
         |  ▲4  [R3 Wind Nook]  |   (V) ▲1   |   (R) ▲5   |   THE   |
         |  ★ The Quarry Pit    |    [G⌂]    |  [R5 Ice]  |  SHORE  |
         |      [R4 Magnet Nook]|  Old Mill  |            |  (C) ▲6 |
         |                      |------------+------------|  Otter  |
         |                      |    THE     |  Weir &    |  Heist  |
         |----------------------+  BRAMBLES  |  Ice Falls |         |
         |  THE SNOWFIELD (I)   |  (B) [R1]  |            |         |
         |  ▲3 [R2 Decoy Nook]  |     ▲2     |            |         |
         |     ★ The Icehouse   |            |            |         |
  y=728  +----------------------------------------------------------+
```

| Zone (`BiomeRegionId`) | Approx. LandEq | Lookout (`▲1–▲8`) | Bomb Nook (Button Gate → Bomb) | Major Dungeon (`★`) | Trial Nooks (`54`, incl. `~8–10` Hidden) |
|---|:-:|---|---|---|:-:|
| **0. The Garden** (`'the-garden'`) | `~12` | *(Garden Overlook Spool)* | **The Cellar** (`11 × 13`) → **Bomb** | — | `T01` (`1`, tutorial trial) |
| **1. The Meadow** (`'the-meadow'`) | `~44` | **`▲1` The Bellpost** | — | — | `T02–T04`, `T31–T33` (`6`) |
| **2. The Brambles** (`'the-brambles'`) | `~42` | **`▲2` The Old Oak** | **`R1` The Fire Nook** (`3` Btn) → **Fire** | — | `T05–T07`, `T34–T36` (`6`) |
| **3. The Snowfield** (`'the-snowfield'`) | `~74` | **`▲3` The Weathervane** | **`R2` The Decoy Nook** (`8` Btn) → **Decoy** | **The Icehouse ★** → **Icehouse Key** | `T08–T12`, `T37–T40` (`9`) |
| **4. The Quarry** (`'the-quarry'`) | `~78` | **`▲4` The Crane** | **`R3` The Wind Nook** (`15` Btn) → **Wind**<br>**`R4` The Magnet Nook** (`24` Btn) → **Magnet** | **The Quarry Pit ★** → **Quarry Key** | `T13–T21`, `T41–T44` (`13`) |
| **5. The Stream** (`'the-stream'`) | `~48` | **`▲5` The Sluicehouse** | **`R5` The Ice Nook** (`34` Btn) → **Ice** | — | `T22–T25`, `T45–T47` (`7`) |
| **6. The Shore** (`'the-shore'`) | `~56` | **`▲6` The Lighthouse** | *(Pack-Otter Fuse Heist)* | — | `T26`, `T48–T50` (`4`) |
| **7. The Mountain** (`'the-mountain'`) | `~54` | **`▲7` The Chimney** | — | **The Furnace ★** → **Furnace Key** | `T27–T28`, `T51–T52` (`4`) |
| **8. The Cliffs** (`'the-cliffs'`) | `~44` | **`▲8` The Watchpost** | **`R6` The Rock Nook** (`45` Btn) → **Rock** | **The Sea Caves ★** → **Sea-Cave Key** | `T29`, `T53` (`2`) |
| **9. The Terrace** (`'the-terrace'`) | `~38` | *(Inked by surrounding Lookouts)* | — | **The Clocktower ★** → **Finale (Squeak)** | `T30`, `T54` (`2`) |
| **Total (`484 × 728` tiles)** | **`~490` land** (`616` total) | **`8` Lookouts** | **`6` Bomb Nooks** (+ The Cellar) | **`4` Major Dungeons** (+ Clocktower) | **`54` Trial Nooks** (`60` Nooks total) |

---

## 4. Zone-by-Zone Breakdown: Lookouts, Toybox Vignettes & Nooks

### 4.0 The Garden (`'the-garden'`)
The mouse-scale walled kitchen-garden plateau (`~x = 220..264, y = 380..430`,
ringed by one-way garden-wall cliff edges):
- **Mouse House & The Cellar (`11 × 13`, `5` rooms):** Start of the game; awards
  **The Bomb Satchel (`Bomb`)** (and houses the `60`-Button mousehole behind
  Coal Chute to the **Proving Grounds**).
- **Garden Smithy Yard (Outdoor `22 × 26` Frame):** Cracked `%` forge rubble
  puzzle outside the Mouse House awarding **`1` Grandma's Button**.
- **Garden Overlook & Gatekeeper Vignette:** Teaches stepping up to an overlook
  (`0.25×` Wide zoom), unlocking the first **Spool**, riding a **Spool line**
  down to the south garden gate, and ringing the hanging garden bell with a
  thrown **Bomb** so the **Gatekeeper Beetle** unlatches the south gate from the
  inside (or blasting the counterweight `%` pin to drop the **Garden
  Drawbridge** into **The Meadow**).
- **Nook Entrance:** `T01` (*"A Delayed Flip"*).

### 4.1 The Meadow (`'the-meadow'`)
Rolling clover lowlands and garden brook runnels at the heart of The Estate:
- **Lookout `▲1` — The Bellpost:** Short ramp-and-chute climb to the summit
  overlook; inks **The Meadow**, unlocks `Map` zoom, and runs a Spool line down
  toward Orchard Gate.
- **Signature Toybox Stealth Vignettes:**
  - **Dozing Toad Culvert:** A giant Dozing Toad sleeps across the south stone
    bridge; crack the upstream millpond `%` sluice plug to wash the toad into
    the lower pond—where it settles onto a sunken vent cap and pressurizes a
    permanent **local updraft** up the eastern bluff!
  - **Meadow Pond Tortoise Ferry:** Shove or lure a **Shell Tortoise** off the
    reed bank into the deep millpond (`~`) to **ride its shell as a moving
    platform** to the sunken well entrance (`T33` Hidden Nook).
  - **Old Windmill (`22 × 26` Frame):** Choked by `B` brambles; lighting its
    boiler brazier with **Fire** powers the **Quarry Lift** on the western wall.
- **Nook Entrances (`6`):** `T02` (*"Two Bombs, One Spark"*), `T03` (*"The
  Raised Backstop"*), `T04` (*"Twin Fuse Race"*), plus regional slots `T31–T33`
  (`1` Hidden Nook inside the Mill Pond well).

### 4.2 The Brambles (`'the-brambles'`)
Dense `4 × 4` canopy hedge-woods whose crowns occlude hidden clearings until
Sneak walks beneath them:
- **Lookout `▲2` — The Old Oak:** Hollow trunk climb (`m` mousehole + `,` dry-
  grass fuse gate) emerging above the canopy to ink **The Brambles**.
- **Bomb Nook `R1` — The Fire Nook (`3` Buttons):** Unlocks the **Fire Bomb**
  (*"The Travelling Spark"*).
- **Signature Toybox Stealth Vignettes:**
  - **Owl Clearing & Smoke Curtain:** A Perched Owl watches the central briar
    gate from a high stump; ignite the `,` dry leaf-litter strip with **Fire**
    to raise a `5 s` smoke curtain across its sightline (or bowl it off its
    perch by burning the rope on a suspended pine-cone counterweight).
  - **Fern Glade Mousehole (`m`):** Squeezes east into **The Stream**; **Cinder
    Trail** winds south into **The Snowfield**.
- **Nook Entrances (`6`):** `T05` (*"The Firebreak"*), `T06` (*"Drop the
  Weight"*), `T07` (*"Melt in Order"*), plus slots `T34–T36` (`1` Hidden Nook
  inside a canopy hedge maze with Play zoom locked tight).

### 4.3 The Snowfield (`'the-snowfield'`)
Snowbound southwest estate yard, frost-heaved stone terraces, and the sunken
estate Icehouse:
- **Lookout `▲3` — The Weathervane:** Frost-rimmed gable spire climbed by
  melting `B` ice seals with **Fire** and luring a Brass Beetle onto a pillar
  switch; inks **The Snowfield**.
- **Bomb Nook `R2` — The Decoy Nook (`8` Buttons):** Unlocks the **Decoy Bomb**
  (*"Follow the Chirp"*).
- **Major Dungeon 1 — The Icehouse ★:** Set inside the sunken stone ice-vault
  arch (`10` rooms, `Bomb + Fire + Decoy` → **Icehouse Key** + `1` secret vault
  Button).
- **Signature Toybox Stealth Vignettes:**
  - **Courtyard Lock-Out:** Toss a **Decoy Bomb** over the frost-wall hedge to
    lure the **Frost Gatekeeper Automaton** out through its own locked iron
    gate, then slip through the `m` wall mousehole and trip the crystal bar to
    lock the automaton *outside* its own courtyard permanently.
  - **Sub-Zero Blizzard Pocket:** Crossed early via `5 s` **Fire** hearth
    stepping stones, or freely once Grandma stitches the candidate **Frostwool
    Coat** (`GAME.md` §4.8).
- **Nook Entrances (`9`):** `T08` (*"Beetle Relay"*), `T09` (*"Mirror Steps"*),
  `T10` (*"Bait the Drop"*), `T11` (*"Mousehole Messenger"*), `T12` (*"Chirp and
  Chute"*), plus slots `T37–T40` (`2` Hidden Nooks).

### 4.4 The Quarry (`'the-quarry'`)
Terraced western cobble-yard, red-brick mesas, and iron crane gullies:
- **Lookout `▲4` — The Crane:** Terraced stone-yard derrick climbed via **Wind**
  blast-jumps and sand-buried switches; inks **The Quarry**.
- **Bomb Nook `R3` — The Wind Nook (`15` Buttons):** Unlocks **Wind Bomb**
  (*"Eye of the Gale"*).
- **Bomb Nook `R4` — The Magnet Nook (`24` Buttons):** Unlocks **Magnet Bomb**
  (*"Pull of the Rail"*).
- **Major Dungeon 2 — The Quarry Pit ★:** Open-pit rim (`2F`) & pit floor (`1F`)
  landmark (`15` rooms, `Bomb + Fire + Wind + Magnet` → **Quarry Key** + `1`
  Button).
- **Signature Toybox Stealth Vignettes:**
  - **Quarry Ram & Chocked Boulder:** Bait an immortal **Clockwork Ram** into
    charging a cracked `%` cliff seam (opening a secret cave Nook), or blast the
    `%` wooden chock under a quarry boulder to roll it down a chute and sweep a
    sentry off the **High Bridge** approach.
  - **Iron Hulk Trench Bridge:** Use **Magnet** to pull a heavy **Iron Hulk
    Warden** sideways off its patrol rail so it drops flush into a `1`-tile
    gully as a permanent iron stepping stone.
- **Nook Entrances (`13`):** `T13` (*"Whirlwind Artillery"*), `T14` (*"Buried
  Circuit"*), `T15` (*"Updraft Delivery"*), `T16` (*"Hop the Flip"*), `T17`
  (*"Gale Vane Chain"*), `T18` (*"Bent Trajectory"*), `T19` (*"Rail Tug"*),
  `T20` (*"Magnetic Ferry"*), `T21` (*"Sphere Pinball"*), plus slots `T41–T44`
  (`2` Hidden Nooks).

### 4.5 The Stream (`'the-stream'`)
Cascading eastern millstream gorges, sluice weirs, and lily marshes:
- **Lookout `▲5` — The Sluicehouse:** Sluice-gate spire climbed via floating `W`
  crate bridges and iron latch gates; inks **The Stream**.
- **Bomb Nook `R5` — The Ice Nook (`34` Buttons):** Unlocks **Ice Bomb** (*"Stop
  the Stream"*).
- **Signature Toybox Stealth Vignettes:**
  - **Twin-Tortoise Sluice Relay:** Lure one **Shell Tortoise** into the lower
    lily canal with a **Decoy Bomb** and freeze a shallow side-spillway with
    **Ice** to slide a second Tortoise into the upper weir—creating a two-stage
    **rideable Tortoise ferry** across the rapids!
  - **Perpetual Spray Basin:** Mist below Upper Falls douses exposed `,` grass
    fuses, favoring water, ice, and Tortoise-ferry solutions.
- **Nook Entrances (`7`):** `T22` (*"Attractor Lure"*), `T23` (*"Frozen
  Mid-Drift"*), `T24` (*"Curling Cube"*), `T25` (*"Melt and Sink"*), plus slots
  `T45–T47` (`1` Hidden Nook behind Ice Falls).

### 4.6 The Shore (`'the-shore'`)
Southeastern pond-shore gravel beaches, stone pilings, tide runnels, and reed
bays:
- **Lookout `▲6` — The Lighthouse:** Garden-pond lantern tower climbed via
  magnetic lens rails and piling blast-jumps; inks **The Shore**.
- **Pack-Otter Fuse Heist (4-Frame Toybox Sequence → `1` Grandma's Button +
  North Shore Ferry):** Across **Crescent Cove**, **Tide Pools**, **Driftwood
  Bank**, and **Otter Burrows**, outsmart mischievous **Pack-Otters** (who steal
  shiny spheres and live bombs!) using **Decoy** lures, **Ice** current locks,
  and **Magnet** snatches to recover your stolen fuses, earn **`1` Grandma's
  Button**, and unlock the **North Shore Ferry** raft to **The Mountain**.
- **Nook Entrances (`4`):** `T26` (*"Glaze Bank Shot"*), plus slots `T48–T50`
  (`1` Hidden Nook inside the sunken Toy Boat Wreck).

### 4.7 The Mountain (`'the-mountain'`)
Northeastern brick-kiln cinder slopes, slag channels, and boiling steam vents:
- **Lookout `▲7` — The Chimney:** Tall brick flue climbed via **Fire**-lit
  heat-grate updrafts and **Ice**-crusted slag channels; inks **The Mountain**.
- **Major Dungeon 3 — The Furnace ★:** Great brick-kiln & subterranean firebox
  complex (`20` rooms, `1F + B1F`, `Ice + Fire + Wind + Magnet` → **Furnace
  Key** + `1` Button).
- **Signature Toybox Stealth Vignettes:**
  - **Slag-Channel Iron Tortoise:** Pull an iron-shelled **Furnace Tortoise**
    with **Magnet** into a molten slag moat—Sneak rides its fireproof shell
    across the boiling moat while throwing **Ice** ahead to snuff flame jets!
  - **Ash Sluice Gate:** Counterweight shortcut opening the western return road
    to **The Stream**.
- **Nook Entrances (`4`):** `T27` (*"Quench the Ripple"*), `T28` (*"The Curling
  Backstop"*), plus slots `T51–T52` (`1` Hidden Nook).

### 4.8 The Cliffs (`'the-cliffs'`)
Northwestern stone retaining walls and windswept eaves swept by fierce
cross-gales:
- **Lookout `▲8` — The Watchpost:** Windswept corner turret climbed via **Ice**
  spray ledges, **Wind** vortices, and **Rock** windbreaks; inks **The Cliffs**
  (and reveals the western causeway onto **The Terrace**).
- **Bomb Nook `R6` — The Rock Nook (`45` Buttons):** Unlocks **Rock Bomb**
  (*"The Portable Wall"*).
- **Major Dungeon 4 — The Sea Caves ★:** Cliff-foot drainage caves (`1F`) linked
  by an upward **Blowhole** to the upper eaves watchtowers (`2F`) (`24` rooms,
  `Rock + Magnet + Wind + Ice` → **Sea-Cave Key** + `1` Button).
- **Signature Toybox Stealth Vignettes:**
  - **Weathervane Crow & Gale Steps:** Use a temporary **Rock** pillar as both a
    sightline shadow against a Perched Crow Warden and a windbreak to light a
    latch brazier—dropping the permanent **Gale Steps Drawbridge** onto **The
    Terrace** (and preserving the `1`-active-Rock rule).
- **Nook Entrances (`2`):** `T29` (*"Calm in the Gale"*), plus slot `T53` (`1`
  Hidden Nook on Gull Ledge).

### 4.9 The Terrace (`'the-terrace'`)
Central northern stone courtyard crowned by **The Clocktower**, visible at Map
zoom from across The Estate:
- **Major Dungeon 5 — The Clocktower ★ (`16` rooms, `1F–4F`):** Unsealed at
  **The Clocktower Gate** by slotting all **4 Clocktower Keys** (**Icehouse Key,
  Quarry Key, Furnace Key, Sea-Cave Key**).
- **Nook Entrances (`2`):** `T30` (*"The Sevenfold Chain"*), plus slot `T54`.

---

## 5. Summary of All `60` Grandma's Sewing Buttons

| Source | Count | Details |
|---|:-:|---|
| **Single-Screen Trial Nooks (`T01–T54`)** | **`54`** | `1` Button (+ exterior **Spool**) awarded at the cushion altar of each Trial Nook (`~44–46` indoor `2–3`-stage `22 × 26` puzzle boxes + `~8–10` Hidden Nooks whose outdoor toybox/frame approach is the trial; `NOOKS_AND_DUNGEONS.md` Part I.B). |
| **Outdoor Headwater Automaton Dams (`4`)** | **`4`** | `1` Button awarded upon smashing each of Squeak's `4` regional Automaton Dams (**The Frost Automaton Dam** at Icehouse Yard, **The Quarry Excavator Dam** at Quarry Pit Rim, **The Boiler Serpent Dam** at Furnace Yard, and **The Weathervane Bird Dam** at Cliff Cistern). |
| **Garden Smithy (`The Garden`)** | **`1`** | Behind the cracked `%` forge rubble outside the Mouse House (`Prologue`). |
| **Pack-Otter Fuse Heist (`The Shore`)** | **`1`** | Awarded at **Otter Burrows** upon recovering all stolen fuses and unlocking the Tidal Sea-Lock & North Shore Ferry. |
| **Total** | **`60`** | Unlocks Bomb Nooks `R1` (`3`), `R2` (`8`), `R3` (`15`), `R4` (`24`), `R5` (`34`), `R6` (`45`), plus Grandma's Satchel & Tunic stitching at `12`, `26`, `40`, and `60`. |
