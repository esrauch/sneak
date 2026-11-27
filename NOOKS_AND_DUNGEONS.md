# Nooks, Automaton Dams & The Clocktower

The layouts, Rube Goldberg puzzle chains, Outdoor Headwater Automaton Dams, and
Clocktower finale of ***Sneak & Squeak***:
1. **0. The Cellar (Starter Dungeon — `4` rooms):** cozy `11 × 13` rooms under
   the Mouse House on **The Central Island**; unlocks **The Bomb Satchel
   (`Bomb`)**.
2. **The `60` Single-Screen `22 × 26` Nooks (`6` Bomb Nooks `R1–R6` on The
   Central Island + `54` Trial Nooks `T01–T54` across The Estate, including
   `~8–10` Hidden Nooks):** compact, self-contained single-screen puzzle boxes
   (**strictly `1` fixed `22 × 26` screen each, `14 × 18` interior, `2–3`
   stages, zero scrolling inside Nooks, zero stealth guard patrols**), each with
   a **Trial Name that is its hint** and an exterior **Spool** fast-travel point
   upon completion. Solving all **`6` Bomb Nooks (`R1–R6`)** on **The Central
   Island** in Act 1 grants the full **7-Bomb Kit** and reveals/unlocks the
   entire surrounding Estate!
3. **The `4` Outdoor Headwater Automaton Dams & `The Clocktower` (`4` Single-
   Screen `22 × 26` Floors, `1F–4F`):** because **the seamless `484 × 728`
   Estate overworld *is* the macro-dungeon** (`8` Zone Streams → `4` Great
   Aqueducts → **The Clocktower Gate**; `OVERWORLD.md` §2.4), there are **no
   separate 15–24-room legacy indoor dungeons and zero scrolling interiors
   anywhere in the game**.

[`GAME.md`](GAME.md), [`TECHNICAL.md`](TECHNICAL.md),
[`OVERWORLD.md`](OVERWORLD.md), and
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md) hold the core rules this builds on.

---

## Architecture & Scope (Zero Indoor Scrolling Anywhere)

| Category | Count | Rooms / Frames | Size per Room | What You Win |
|---|:-:|:-:|:---:|---|
| **0. The Cellar** (`B1F` under Mouse House) | 1 | **4** | `1 × 1` (`11 × 13`, starter dungeon) | **The Bomb Satchel (`Bomb`)** |
| **Bomb Nooks (`R1–R6`)** *(All `6` on **The Central Island**)* | 6 | **6** | **Strictly `1 × 1` (`22 × 26` fixed, zero scrolling)** | **Fire, Decoy, Wind, Magnet, Ice, Rock** + unlocks **The Open Estate** |
| **Trial Nooks (`T01–T54`)** *(`9` per Outer Biome across all `6` Biomes, incl. `1–2` Hidden Nooks/Biome)* | 54 | **54** | **Strictly `1 × 1` (`22 × 26` fixed, `2–3` stages, zero scrolling)** | **`54` Grandma's Sewing Buttons** (`1` per Nook) + `54` Spools |
| **Outdoor Headwater Automaton Dams (`★1–★6`)** (`1` per Outer Biome: Brambles, Shore, Cliffs, Quarry, Marsh, Mountain) | 6 | **6** *(Outdoor `22 × 26` Frames)* | **Strictly `1 × 1` (`22 × 26` soft-locked frame)** | **Releases the `6` Biome Streams** into **The Clocktower Gate** + **`6` Buttons** (`10` Buttons/Biome total) |
| **The Clocktower Finale** (`1F` Intake → `2F` Gearworks → `3F` Mainspring → `4F` Belfry) | 1 | **4** (`1F–4F`) | **Strictly `1 × 1` (`22 × 26` fixed per floor, zero scrolling)** | **Finale (Squeak)** |
| **The `1:1` Underworld Connector Layer** (`The Grand Cistern` Hub + `6` Regional Bypass Caves & Siphons; `OVERWORLD.md` §2.5) | 7 passages | **`~25–30` screen-eq** *(Seamless scrolling chunks, NOT Nooks)* | `1–4` screens per cave + `~6–8`-screen Grand Cistern (`1×`/`0.5×` zoom) | **Non-linear cross-biome shortcuts, inverted water siphons & Lantern-Root map routes** |
| **Total Fixed Single-Screen Puzzle Rooms** | | **68** *(+ Seamless Surface & Underworld)* | | Across the `484 × 728` Surface + `1:1` Underworld (`OVERWORLD.md`) |

---

## 0. The Cellar (Initial `4`-Room Starter Dungeon — gives The Bomb Satchel): 4 rooms

**Theme:** the cobwebbed stone root cellar (`B1F`) directly beneath Grandma's
Mouse House on **The Central Island**.
**Story & purpose:** You start with no bombs (`B = Roll` only). **Grandma**
sends you down the cellar stairs for **The Bomb Satchel (`Bomb`)**; solving the
4-room loop blasts open the cellar bulkhead doors straight out onto **The
Central Island**.

```text
The Cellar (B1F — 4-Room Loop)
   [ 4: Coal Chute ] ==== [ 3: Grandpa's Workroom (Bomb) ]
          ||                            L|
   [ 2: Root Pantry ] === [ 1: Cellar Stairs (Start/Exit) ]
```

| # | Room | `(x,y)` | Puzzle and contents | Exits |
|:-:|---|---|---|
| 1 | Cellar Stairs | `B1F (1,1)` | **Start of the cellar.** The bulkhead exit door out to **The Central Island** is barred by a raised red crystal barrier (`R`) and cracked `%` rubble, and a locked door (**L1**) bars the north workroom. *teach* locked door & crystal latch | W 2, N 3 (**L1**), Bulkhead out to Central Island (behind `R` + `%`) |
| 2 | Root Pantry | `B1F (0,1)` | A `1`-tile spike strip (`!`) guards an alcove floor switch (`O`). Press **B = Roll** to dash across the spikes unharmed onto `O`, dropping **Small Key 1** onto the centre seal ring. *teach* Roll & floor switch | E 1, N 4 (behind `R`) |
| 3 | Grandpa's Workroom | `B1F (1,0)` | Unlocked with **Small Key 1**. Claim **The Bomb Satchel (`Bomb`)** on the pedestal, then **A = Pull → B = Drop** a Bomb against the cracked west wall (`%`) to open the passage into 4. *teach* Pull & Drop on `%` | S 1 (**L1**), W 4 (via `%`) |
| 4 | Coal Chute | `B1F (0,0)` | A wooden fence (`=`) separates you from a crystal switch (`C`). **A = Pull → A = Throw** a Bomb north over the fence into `C`, flipping `red → blue` to lower the red barriers in 2 and 1. Return to Room 1 and bomb the `%` bulkhead rubble out onto **The Central Island**! *teach* Throw over `=` & crystal switch | E 3, S 2 |

---

## Part I: The 60 Single-Screen Nooks (`6` Bomb Nooks + `54` Trial Nooks)

Every Nook (`zone: 'nook'`) is **strictly `1` fixed `22 × 26` screen (`14 × 18`
interior, `2–3` stages, zero scrolling, zero stealth guard patrols)** with no
Small Keys, a **Trial Name that hints at its Rube Goldberg chain**, and a carved
**Doorway Bomb Crest (`allowedBombs`)** that restricts your satchel inside that
room to the Nook's intended bomb subset (temporarily sealing any off-theme bombs
that would trivialize the pure deduction, and restoring all `7` Bombs the
moment you step back outside!).

### A. The 6 Bomb Nooks (`R1–R6` — All Located on The Central Island Surface!)

Following *Breath of the Wild*'s **Great Plateau** structure, all **`6` Bomb
Nooks (`R1–R6`)** sit in a clockwise `~40`-tile loop on **The Central Island
(`The Garden`, `x = 176..308, y = 364..494`)**. Each Bomb Nook teaches one new
bomb in a tight `2–3`-stage single-screen (`1 × 1`, `22 × 26`) chamber, and that
new bomb immediately opens the outdoor garden micro-obstacle leading to the next
Bomb Nook on the island. Completing all `6` unlocks your entire **7-Bomb Kit**,
activates the **Central Overlook `(242, 396)`**, and lowers all `5` bridges into
the `6` Outer Biomes:

| ID | Bomb Nook *(Central Island Surface)* | Exact Tile `(x, y)` | Reached On Central Island Via | Bomb Unlocked | Trial Name & `2–3`-Stage Single-Screen Solve |
|:-:|---|:-:|---|---|---|
| **R1** | **The Fire Nook** | `surface:(242, 474)` | Starter **Bomb** blasts `%` south garden brick wall | **Fire Bomb** | *"The Travelling Spark"* — Stage 1: throw Fire over a fence to light a `,` grass fuse line around a corner to a brazier. Stage 2: burn a hanging cage's rope so an iron weight drops onto a floor switch while a tandem fuse lights a timed brazier. |
| **R2** | **The Decoy Nook** | `surface:(284, 456)` | **Fire Bomb** burns southeast `B` briar thicket | **Decoy Bomb** | *"Follow the Chirp"* — Stage 1: throw a Decoy Bomb over a balustrade to lure a Brass Beetle onto a floor button, holding it with the `5 s` daze puff. Stage 2: relay two Decoy Bombs to guide a Mimic Statue onto a permanent latch plate. |
| **R3** | **The Wind Nook** | `surface:(196, 456)` | **Decoy Bomb** lures sleeping Gatekeeper Beetle off southwest greenhouse latch | **Wind Bomb** | *"Eye of the Gale"* — Stage 1: blast-jump horizontally across a `2`-tile `^` pit and blow a sand pile off a button. Stage 2: pop a Wind Bomb on a chasm lip to leave a **`5 s` whirlwind vortex**, then throw a plain Bomb into the vortex to catapult it `4` tiles across the pit into crystal `C`. |
| **R4** | **The Magnet Nook** | `surface:(196, 404)` | **Wind Bomb** blast-jumps across `2`-tile west trellis gap | **Magnet Bomb** | *"Pull of the Rail"* — Stage 1: roll a Bomb down a stone chute and place a Magnet Bomb behind a fence to curve the rolling bomb sideways into a `%` wall. Stage 2: glide a Magnet Bomb along a floor rail so its moving field drags an iron block onto a socket. |
| **R5** | **The Ice Nook** | `surface:(284, 398)` | **Magnet Bomb** pulls northeast iron cistern draw-beam | **Ice Bomb** | *"Stop the Stream"* — Stage 1: float a Bomb down a current and throw an Ice Bomb to freeze the current mid-drift beside a shore crystal. Stage 2: freeze shallow frost, encase a Brass Beetle into an ice cube, and slide it onto a switch. |
| **R6** | **The Rock Nook** | `surface:(242, 380)` | **Ice Bomb** freezes north waterfall veil (`\|`) | **Rock Bomb** | *"The Portable Wall"* — Stage 1: drop a Rock block as a curling backstop on frost so a shoved block stops dead on a center button. Stage 2: place a Rock windbreak inside a howling gust lane so a Fire Bomb lights a brazier in its calm lee. |

### B. The 54 Trial Nooks (`9` per Outer Biome; `53` Surface + `1` Cave Nook = `T45`)

Every Trial Nook (`T01–T54`) occupies **strictly `1` fixed `22 × 26` screen**
(`1 × 1`, zero scrolling), distributed evenly at **`9` Trial Nooks per Outer
Biome** (exact `(x, y)` coordinates in [`OVERWORLD.md` §3.3](OVERWORLD.md)).
**`53` of the `54` Trial Nooks sit on the Surface (`zone: 'estate'`), and
exactly `1` Nook in the entire game sits in the `1:1` Underworld caves: `T45`
(*"Behind the Curtain"*, at `underworld:(304, 384)`)**—glimpsed early across the
east chasm of **0. The Grand Cistern `(278, 384)`** and reached by freezing/
diverting the surface **Upper Marsh Waterfall at `surface:(336, 368)`**:

| Biome & Slot Range (`9` / Biome) | Dominant Bomb | Representative Single-Screen `22 × 26` Trial Nooks (`2–3` Causal Stages Each) |
|---|:-:|---|
| **1. The Brambles (`T01–T09`)** | **`1. Fire Bomb`** | **T01** *"Twin Fuse Race"* (`Bomb + Fire`: blast a midpoint `%` wall so a burning `,` fuse jumps the gap to a caged brazier) · **T02** *"The Firebreak"* (`Bomb + Fire`: blast a stone block into a `,` grass lane to spare the wooden crate on `O`) · **T03** *"Drop the Weight"* (`Bomb + Fire`: burn a hoist rope to drop a stone block onto a chute and blast-shove it onto `O`) · **T04** *"Melt in Order"* (`Bomb + Fire`: unequal `,` fuse lengths + ice blocks ignite `I → II → III` in order) · **T05** *"No Match, Borrow the Ray"* (`Fire` withheld: bounce the Laser off a `90°` Mirror to ignite a crate and ferry stolen flame to `T`) · **`T06–T09`** (`Fire + Kit` trials + **T08** Cross-Divide Twin w/ `T15` + **T09 *Canopy Hedge Maze*** Hidden Nook). |
| **2. The Shore (`T10–T18`)** | **`2. Decoy Bomb`** | **T10** *"Beetle Relay"* (`Bomb + Decoy`: lure a Brass Beetle across a fenced bridge onto `O1`, then throw a Bomb through the lowered `R` gap into `C`) · **T11** *"Mirror Steps"* (`Fire + Decoy`: desynchronize a Mimic Statue onto a center dial and pull it off-axis with Decoy onto a latch plate) · **T12** *"Bait the Drop"* (`Bomb + Fire + Decoy`: lure a Beetle under a suspended cage with Decoy and burn the rope with Fire to trap it on `O`) · **T13** *"Mousehole Messenger"* (`Bomb + Decoy`: lure a Pack-Otter to a mousehole so it couriers a live Bomb into a sealed `%` chamber) · **T14** *"Chirp and Chute"* (`Bomb + Fire + Decoy`: lure a Rail Tortoise so its iron shell bridges a chute gap) · **`T15–T18`** (**T15** Cross-Divide Twin w/ `T08` + `Decoy + Kit` trials + **T18 *Toy Boat Wreck*** Hidden Nook). |
| **3. The Cliffs (`T19–T27`)** | **`3. Wind Bomb`** | **T19** *"Whirlwind Artillery"* *(Cross-Divide Twin w/ `T36`)* (`Bomb + Wind`: pop a `5 s` Wind vortex on a terrace and catapult two Bombs `4` tiles across a chasm into `%` pillars) · **T20** *"Buried Circuit"* (`Fire + Wind`: blow sand piles off a buried `,` fuse circuit linking three timed braziers) · **T21** *"Updraft Delivery"* (`Decoy + Wind`: catapult a Decoy Bomb across a `4`-tile pit into a beetle pen) · **T22** *"Hop the Flip"* (`Bomb + Wind`: roll a Bomb down a slow chute toward `C` while blast-jumping across a `2`-tile pit onto an environmental updraft `V` to cross `U`) · **T23** *"Gale Vane Chain"* (`Bomb + Fire + Wind`: spin a wind vane to slide a platform carrying a burning Fire Bomb across a gap) · **`T24–T27`** (`Wind + Kit` trials + **T27 *Gull Ledge*** Hidden Nook). |
| **4. The Quarry (`T28–T36`)** | **`4. Magnet Bomb`** | **T28** *"Bent Trajectory"* (`Bomb + Magnet`: curve a chute-rolling Bomb `90°` off-axis with a Magnet Bomb behind a fence) · **T29** *"Rail Tug"* (`Fire + Magnet`: glide a Magnet Bomb along a floor rail `M` to drag an iron brazier cart through a Fire hearth patch) · **T30** *"Magnetic Ferry"* (`Wind + Magnet`: blow sand off a mag-rail, catapult a Magnet Bomb onto it, and pull an iron bridge into place) · **T31** *"Sphere Pinball"* (`Bomb + Magnet`: pull an iron sphere onto a chute and blast-shove it into a polarity switch `N ↔ S`) · **T32** *"Attractor Lure"* (`Decoy + Magnet`: lure an otter carrying an iron key-sphere and snatch the sphere across a `'g'` grate with Magnet) · **`T33–T36`** (Mobile Magnet Mine-Cart roundhouse trials + **T35 *Thunder Ridge*** lightning-mound Hidden Nook + **T36** Cross-Divide Twin w/ `T19`). |
| **5. The Marsh (`T37–T45`)** | **`5. Ice Bomb`** | **T37** *"Frozen Mid-Drift"* (`Bomb + Ice`: float a Bomb down a fast stream current `2` and freeze the stream mid-drift beside a `%` wall) · **T38** *"Curling Cube"* (`Decoy + Ice + Wind`: lure a Beetle, freeze it into an `8 s` ice cube, and blow it across frost onto `O`) · **T39** *"Melt and Sink"* (`Bomb + Fire + Ice`: freeze deep water, shove Stone `P` to center, and melt that tile with Fire so `P` sinks onto an underwater switch) · **T40** *"Coat of Rime"* (`Ice + Rock`: frost-coat wooden crate `W` with `1`-hit thermal armor and curl it across `;` frost & a slotted `'g'` grate through a Laser into a Rock backstop) · **T41** *"Too Wide to Roll"* (`Ice`: trigger `Self-Cryo` `Ice-Sneak` in front of a Fan to slide over a `4`-tile spike hall into a thawing Laser) · **`T42–T45`** (**T43** Cross-Divide Twin w/ `T46` + **`T45` *Behind the Curtain***, the game's single Cave Nook). |
| **6. The Mountain (`T46–T54`)** | **`6. Rock Bomb`** | **T46** *"Glaze Bank Shot"* *(Cross-Divide Twin w/ `T43`)* (`Ice + Magnet + Rock`: crust a slag lane into slick glaze with Ice and curve an iron sphere into a Rock backstop on `O`) · **T47** *"Quench the Ripple"* (`Fire + Ice + Wind + Rock`: snuff ripple flame jets with Ice and shield a catapulted Fire Bomb behind a Rock pillar) · **T48** *"The Curling Backstop"* (`Bomb + Ice + Rock`: stage a portable Rock backstop on glazed slag so a blast-shoved stone block stops dead on `O`) · **T49** *"Calm in the Gale"* (`Fire + Wind + Rock`: drop a Rock windbreak in a cross-gust lane to invert an always-on wind vane while a `,` fuse burns in its calm lee) · **T54** *"The Sevenfold Chain"* (`All 7 Bombs` master synthesis) · **`T50–T53`** (Geyser pressure redistribution, Laser-shutter trials + **T53 *Kiln Vent Field*** Hidden Nook). |

#### The `3` Cross-Border Asymmetric Twin Nook Pairs (`1` Twin Nook per Biome, Zero Note-Taking)

Inspired by *Breath of the Wild*'s *Twin Memories*—reimagined for continuous 2D
zoom with **zero note-taking and 100% visit-order independence**—each neighboring
biome pair shares one **Cross-Border Twin Courtyard** where their raised border
ridge steps down into a **`7`-tile sunken dry stone divide walled `2+` rows UP on
both banks** (`26` tiles center-to-center, so **`0.5×` Survey zoom frames both
halves simultaneously** while Sneak must travel the long way around on **The
Estate Ring Road**):

| Sealed Border & Twin Pair | Side A Courtyard → Unseals Side B Across Divide | Side B Courtyard → Unseals Side A Across Divide |
|---|---|---|
| **South Divide (`x = 242`)**<br>**Brambles `T08 (229, 672)` ↔ Shore `T15 (255, 672)`** | **`1. Fire / Sunbeam Laser` (East →):** Burn `B` briars on the Brambles bank and aim a `90°` **Mirror** so a golden **Sunbeam Laser** shoots across the sunken divide, burning the counterweight rope to permanently drop **`T15`'s drawbridge**! | **`2. Decoy / Acoustic Horn` (← West):** Pop a **Decoy Bomb** inside a brass **Ear-Trumpet Horn** on the Shore rim—projecting `♪` lure rings `8` tiles West across the sunken divide to pull a **Gatekeeper Beetle** off **`T08`'s interior latch**! |
| **West Divide (`y = 234`)**<br>**Cliffs `T19 (172, 221)` ↔ Quarry `T36 (172, 247)`** | **`3. Wind / Whirlwind Artillery` (South ↓):** Plant a `5 s` **Wind Bomb** vortex on the Cliffs lip and toss a **Bomb** into it—catapulting it `7` tiles South over the sunken divide to shatter **`T36`'s `%` boulder crib**! | **`4. Magnet / Crane-Cart Boom` (↑ North):** Load a **Magnet Bomb** into a `'t'` **Mine Cart** rolling onto a broken Quarry cantilever halfway over the sunken divide—bringing its `2`-tile magnetic pull close enough to yank **`T19`'s iron gate bar** open! |
| **East Divide (`y = 234`)**<br>**Mountain `T46 (312, 221)` ↔ Marsh `T43 (312, 247)`** | **`6. Rock / Boiler Steam Pipe` (South ↓):** Cap two leaking Mountain vents (`Boulder + Rock Bomb`) on an ancient cross-divide brass pipe—blasting superheated steam South to **melt the glacier encasing `T43`**! | **`5. Ice / Grated Curling Flume` (↑ North):** Freeze shallow `;` water on the Marsh bank and curl a **Frost Cube** straight through a narrow `'g'`-grated aqueduct trough across the sunken divide onto **`T46`'s hot slag switch**! |

---

## Part II: The 6 Outdoor Headwater Automaton Dams (`★1–★6`) & The Clocktower Finale

Because the continuous-scrolling `484 × 728` Estate overworld *is* the
macro-dungeon (`OVERWORLD.md` §2.4), regional progression lives outdoors across
the **`6` Outer Biomes**, culminating in **`6` Outdoor Headwater Automaton Dam**
courtyards (`★1–★6`, ~`22 × 26` viewport scale on the continuous map), followed
by the **`4`-Floor Single-Screen `22 × 26` Clocktower** finale:

### A. The 6 Outdoor Headwater Automaton Dams (`★1–★6` Courtyards)

Each Automaton Dam (`★1–★6`) sits at the headwaters or sea-lock of one of the
**`6` Outer Biomes**. Solving its `3`-phase Rube Goldberg puzzle duel smashes
the dam, sends that biome's **Stream (`Stream 1–6`)** surging down its aqueduct
toward **The Clocktower Gate** (inking a bright blue stream line across
**Grandma's Map**), and awards **`1` Grandma's Sewing Button** (completing that
biome's `10` Buttons = `9` Trial Nooks + `1` Dam):

1. **`★1` The Briar Owl Dam (`1. The Brambles` — Dominant Bomb: `Fire Bomb`):**
   - **Setting:** The canopy sunbeam sluice-gate where a giant clockwork owl-
     automaton roosts atop the resin-sealed headwater gate of **Stream 1 (Briar
     Brook)**.
   - **3-Phase Puzzle Duel:** Ignite downwind `,` leaf-litter lanes with **Fire**
     so their **`5 s` smoke clouds** blind the Briar Owl's sightcone and shield
     a pushed wooden crate (`W`) across the clearing's sunbeam laser; raise the
     **`L` Mirror Periscope** to bounce the sunbeam into the owl's resin perch
     and burn its counterweight ropes (`3` cycles), dropping the dam and
     releasing **Stream 1 (Briar Brook)** into **Clocktower Hydraulic Latch 1**
     (`+1` Button).
2. **`★2` The Pack-Otter Sea-Lock (`2. The Shore` — Dominant Bomb: `Decoy
   Bomb`):**
   - **Setting:** The tidal sea-lock basin below **`▲2` The Lighthouse**, where
     Squeak's ** brass Gatekeeper Crab-Automaton** and a pair of thieving **Pack-
     Otters** guard the floodgates of **Stream 2 (The Tidal Canal)**.
   - **3-Phase Puzzle Duel:** Relay **Decoy Bombs** and ring hanging **Brass
     Bells** to pull the Gatekeeper Automaton onto the central turntable grate
     (holding it still with Decoy's `5 s` daze puff), then bait a **Pack-Otter**
     into carrying a live **Bomb** through a narrow driftwood pipe to crack the
     inner sluice pins (`3` cycles), opening the sea-lock and releasing **Stream
     2 (The Tidal Canal)** into **Clocktower Hydraulic Latch 2** (`+1` Button).
3. **`★3` The Weathervane Bird Dam (`3. The Cliffs` — Dominant Bomb: `Wind
   Bomb`):**
   - **Setting:** The high stone cistern parapet where a giant brass
     weathervane-automaton beats fierce gales holding **Stream 3 (The Cliff
     Runnel)** shut.
   - **3-Phase Puzzle Duel:** Ride environmental cistern updrafts (`V`),
     blast-jump horizontally across terrace gaps with **Wind**, and pop `5 s`
     **Wind** whirlwinds on the parapet lips to catapult Bombs and
     downwind embers across the gale lanes into its three wind-vane clutches
     (while using a **Rock** windbreak to deflect its cyclone orbs into its
     brass wings), opening the cistern valve and releasing **Stream 3 (The Cliff
     Runnel)** into **Clocktower Hydraulic Latch 3** (`+1` Button).
4. **`★4` The Quarry Excavator Dam (`4. The Quarry` — Dominant Bomb: `Magnet
   Bomb`):**
   - **Setting:** A terraced stone-yard derrick damming **Stream 4 (The Quarry
     Sluice)** above the pit rim.
   - **3-Phase Puzzle Duel:** Load a **Magnet Bomb** into a `'t'` **Mine Cart**
     on the `3 × 3` roundhouse dial to yank the Excavator's iron shield-cart off
     balance, pull iron spheres along grooved magnetic floor rails (`M`) into
     its `N ↔ S` polarity locks, and topple its iron-ballast torso off the rim
     so a **Bomb** shatters its main sluice gearbox—releasing **Stream 4 (The
     Quarry Sluice)** into **Clocktower Hydraulic Latch 4** (`+1` Button).
5. **`★5` The Frost Automaton Dam (`5. The Marsh` — Dominant Bomb: `Ice
   Bomb`):**
   - **Setting:** The sunken stone Icehouse Yard at the head of the marsh weirs,
     where an ice-armored clockwork sluice-guardian blocks **Stream 5 (The Marsh
     Cascade)**.
   - **3-Phase Puzzle Duel:** Freeze the cascading weir waterfalls (`|`) and
     shallow `;` flats into **slick curling frost** with **Ice**, curl frost-
     armored crates and frozen Beetle cubes across `'g'` grates onto the furnace
     latches, and slide a Bomb (or **`Ice-Sneak`**!) across the frost to shatter
     the automaton's core—releasing **Stream 5 (The Marsh Cascade)** into
     **Clocktower Hydraulic Latch 5** (`+1` Button).
6. **`★6` The Boiler Serpent Dam (`6. The Mountain` — Dominant Bomb: `Rock
   Bomb`):**
   - **Setting:** The outdoor brick-kiln slag basin where a coiled brass boiler-
     serpent and twin cross-lasers block **Stream 6 (The Hot-Spring Flume)**.
   - **3-Phase Puzzle Duel:** Cap linked **Steam Geysers** with a **Rock** block
     to boost the caldera updraft, drop **Rock** laser shutters and curling
     backstops on **Ice**-glazed slag lanes, and bank a **Bomb** off your
     portable **Rock** backstop straight into the Serpent's frozen intake jaws
     (`3` cycles)—releasing **Stream 6 (The Hot-Spring Flume)** into
     **Clocktower Hydraulic Latch 6** (`+1` Button).

---

### B. The Clocktower Finale (`4` Fixed Single-Screen `22 × 26` Floors, `1F–4F`)

Once all **`6` Biome Streams (`Stream 1–6`)** pour into the **Six Hydraulic
Waterwheel Latches** of **The Clocktower Gate**, the brass doors open. Inside,
**every floor (`1F–4F`) is strictly `1` fixed `22 × 26` screen (`14 × 18`
interior, zero scrolling)** connected by the central hydraulic water-lift:

| Floor | Room Name | Size | Bombs Combined & Single-Screen `22 × 26` Rube Goldberg Solve |
|:-:|---|:-:|---|
| **`1F`** | **The Waterwheel Intake** | `1 × 1` (`22 × 26`) | All `6` aqueduct streams pour through the intake channels: freeze the west flume mid-drift with **Ice**, divert the east flume with a **Rock** dam to float a `W` crate bridge across the central laser, and glide a **Magnet Bomb** along the intake rail to engage the hydraulic lift to `2F`. |
| **`2F`** | **The Pendulum Gearworks** | `1 × 1` (`22 × 26`) | A `3 × 3` central **Roundhouse Gear Dial** and twin cross-gust vents: use a **Wind** whirlwind to catapult a **Decoy Bomb** into the north gear-cage (luring a **Brass Beetle** onto the clutch plate), then bounce the room's **Laser** off a pillar-lifted **`90°` Mirror (`L`)** to light the three ordered chimes (`I → II → III`) and unlock `3F`. |
| **`3F`** | **The Mainspring Vault (`The Tin Guard`)** | `1 × 1` (`22 × 26`) | **Miniboss Living Gate: The Tin Guard** — Squeak's heavy clockwork bodyguard patrols the mainspring ring. Strip its magnetic breastplates across the center grate with **Magnet**, raise a **Rock** block in its charge lane so it bonks headfirst and drops dazed onto the turntable dial, and blast its open visor with a **Bomb** to lower the belfry ladder to `4F`. |
| **`4F`** | **The Clocktower Belfry (`Squeak`)** | `1 × 1` (`22 × 26`) | **Final Boss: Squeak (Your Brother)** — pilots his 6-phase alchemical clockwork turret in the center of the belfry, cycling six bomb shields (`Fire`, `Decoy`, `Wind`, `Magnet`, `Ice`, `Rock`). Counter each shield with its opposing bomb using the belfry's chutes, magnetic rails, and water troughs to pop his turret open and bring your brother home to Grandma! |
