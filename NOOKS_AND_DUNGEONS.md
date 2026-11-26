# Nooks, Automaton Dams & The Clocktower

The layouts, Rube Goldberg puzzle chains, Outdoor Headwater Automaton Dams, and
Clocktower finale of ***Sneak & Squeak***:
1. **0. The Cellar (Dungeon 0 — `5` rooms):** cozy `11 × 13` rooms under the
   Mouse House inside **The Garden**; unlocks **The Bomb Satchel (`Bomb`)**.
2. **The `60` Single-Screen `22 × 26` Nooks (`6` Bomb Nooks `R1–R6` + `54` Trial
   Nooks `T01–T54`, including `~8–10` Hidden Nooks):** compact, self-contained
   single-screen puzzle boxes (**strictly `1` fixed `22 × 26` screen each,
   `14 × 18` interior, `2–3` stages, zero scrolling inside Nooks, zero stealth
   guard patrols**), each with a **Trial Name that is its hint** and an exterior
   **Spool** fast-travel point upon completion.
3. **The `4` Outdoor Headwater Automaton Dams & `The Clocktower` (`4` Single-
   Screen `22 × 26` Floors, `1F–4F`):** because **the seamless `484 × 728`
   Estate overworld *is* the macro-dungeon** (`8` Zone Streams → `4` Great
   Aqueducts → **The Clocktower Gate**; `OVERWORLD.md` §2.4), there are **no
   separate 15–24-room legacy indoor dungeons and zero scrolling interiors
   anywhere in the game**. Each regional hydrological chain culminates in an
   outdoor `22 × 26` **Headwater Automaton Dam** duel (`+1` Button + releases
   that Great Aqueduct), and when all **4 Great Aqueducts** spin the **Four
   Hydraulic Waterwheel Latches** of **The Clocktower Gate**, **The Clocktower**
   opens for a `4`-floor (`1F–4F`, `1` fixed `22 × 26` screen per floor) ascent
   to **Squeak**.

[`GAME.md`](GAME.md), [`TECHNICAL.md`](TECHNICAL.md),
[`OVERWORLD.md`](OVERWORLD.md), and
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md) hold the core rules this builds on.

---

## Architecture & Scope (Zero Indoor Scrolling Anywhere)

| Category | Count | Rooms / Frames | Size per Room | What You Win |
|---|:-:|:-:|:---:|---|
| **0. The Cellar** (Mouse House + `B1F` Cellar) | 1 | **5** | `1 × 1` (`11 × 13`, tutorial cellar) | **The Bomb Satchel (`Bomb`)** |
| **Bomb Nooks (`R1–R6`)** (Button-gated at `3, 8, 15, 24, 34, 45`) | 6 | **6** | **Strictly `1 × 1` (`22 × 26` fixed, zero scrolling)** | **Fire, Decoy, Wind, Magnet, Ice, Rock** + `6` Spools |
| **Trial Nooks (`T01–T54`)** (incl. `~8–10` Hidden Nooks) | 54 | **54** | **Strictly `1 × 1` (`22 × 26` fixed, `2–3` stages, zero scrolling)** | **`54` Grandma's Sewing Buttons** (`1` per Nook) + `54` Spools |
| **Outdoor Headwater Automaton Dams** (Icehouse Yard, Quarry Pit Rim, Furnace Yard, Cliff Cistern) | 4 | **4** *(Outdoor `22 × 26` Frames)* | **Strictly `1 × 1` (`22 × 26` soft-locked frame)** | **Releases the `4` Great Aqueducts** into **The Clocktower Gate** + **`4` Buttons** |
| **The Clocktower Finale** (`1F` Intake → `2F` Gearworks → `3F` Mainspring → `4F` Belfry) | 1 | **4** (`1F–4F`) | **Strictly `1 × 1` (`22 × 26` fixed per floor, zero scrolling)** | **Finale (Squeak)** |
| **The Underworld Connector Layer** (`The Grand Cistern` Hub + `8` Regional Bypass Caves & Siphons; `OVERWORLD.md` §2.5) | 9 passages | **`~25–30` screen-eq** *(Seamless scrolling chunks, NOT Nooks)* | `1–3` screens per cave + `~6–8`-screen Grand Cistern (`1×`/`0.5×` zoom) | **Non-linear cross-zone shortcuts, inverted water siphons & Lantern-Root map routes** |
| **Total Fixed Single-Screen Puzzle Rooms** | | **69** *(+ Seamless Surface & Underworld)* | | Across the `484 × 728` Surface + `~25–30`-screen Underworld (`OVERWORLD.md`) |

---

## 0. The Cellar (Dungeon 0 — gives The Bomb Satchel): 5 rooms

**Theme:** the cozy interior of the Mouse House (`1F`, inside **The Garden**)
and its cobwebbed stone root cellar (`B1F`).
**Story & purpose:** You play **Sneak**, starting **inside the Mouse House**
with no bombs (`B = Roll` only). **Grandma** tells you your brother **Squeak**
locked himself in **The Clocktower** overnight and scattered her `60` sewing
buttons, and sends you down to **The Cellar** for **The Bomb Satchel (`Bomb`)**.

```text
Mouse House Interior (1F)        The Cellar (B1F)
       [ 0 ]                      [ 4 ] == [ 3 ]
     v       v                      ||      L|
(cellar) (out to The Garden)      [ 2 ] == [ 1 ]^
```

| # | Room | `(x,y)` | Puzzle and contents | Exits |
|:-:|---|---|---|
| 0 | Mouse House Interior | `House (1,3)` | **Start of the game.** Grandma stands by her sewing basket; the front door south into The Garden is sealed by fallen cellar rubble (`%`) until you return with the Bomb. *teach* talk & objective | stair down to 1, front door out to The Garden (blocked by `%`) |
| 1 | Cellar Stairs | `B1F (1,1)` | Where the house stair lands. The return stair up is latched behind a raised red crystal barrier (`R`), and a locked door (**L1**) bars the north workroom. *teach* locked door & crystal latch | stair up to 0 (behind `R`), W 2, N 3 (**L1**) |
| 2 | Root Pantry | `B1F (0,1)` | A `1`-tile spike strip (`!`) guards an alcove floor switch (`O`). Press **B = Roll** to dash across the spikes unharmed onto `O`, dropping **Small Key 1** onto the centre seal ring. *teach* Roll & floor switch | E 1, N 4 (behind `R`) |
| 3 | Grandpa's Workroom | `B1F (1,0)` | Unlocked with **Small Key 1**. Claim **The Bomb Satchel (`Bomb`)** on the pedestal, then **A = Pull → B = Drop** a Bomb against the cracked west wall (`%`) to open the passage into 4. *teach* Pull & Drop on `%` | S 1 (**L1**), W 4 (via `%`) |
| 4 | Coal Chute | `B1F (0,0)` | A wooden fence (`=`) separates you from a crystal switch (`C`). **A = Pull → A = Throw** a Bomb north over the fence into `C`, flipping `red → blue` to lower the red barriers in 2 and 1. Return upstairs and bomb the front door rubble out to The Garden. *teach* Throw over `=` & crystal switch | E 3, S 2 |

---

## Part I: The 60 Single-Screen Nooks (`6` Bomb Nooks + `54` Trial Nooks)

Every Nook (`zone: 'nook'`) is **strictly `1` fixed `22 × 26` screen (`14 × 18`
interior, `2–3` stages, zero scrolling, zero stealth guard patrols)** with no
Small Keys, a **Trial Name that hints at its Rube Goldberg chain**, and an
exterior **Spool** fast-travel point unlocked on solve.

### A. The 6 Bomb Nooks (Button-Gated Bomb Unlocks)

Each Bomb Nook sits at a zone threshold on The Estate (`OVERWORLD.md`).
Presenting **`3, 8, 15, 24, 34, 45` Grandma's Sewing Buttons** unseals the door;
inside, you claim the new Bomb on the pedestal and solve a tight `2–3`-stage
single-screen (`1 × 1`, `22 × 26`) teaching chamber.

| ID | Bomb Nook & Zone | Button Gate | Bomb Unlocked | Size | Trial Name & `2–3`-Stage Single-Screen Solve |
|:-:|---|:-:|---|:-:|---|
| **R1** | **The Fire Nook** *(The Brambles)* | **`3` Buttons** | **Fire Bomb** | `1 × 1` | *"The Travelling Spark"* — Stage 1: throw Fire over a fence to light a `,` grass fuse line around a corner to a brazier. Stage 2: burn a hanging cage's rope so an iron weight drops onto a floor switch while a tandem fuse lights a timed brazier. |
| **R2** | **The Decoy Nook** *(The Snowfield)* | **`8` Buttons** | **Decoy Bomb** | `1 × 1` | *"Follow the Chirp"* — Stage 1: throw a Decoy Bomb over a balustrade to lure a Brass Beetle onto a floor button, holding it with the `5 s` daze puff. Stage 2: relay two Decoy Bombs to guide a Mimic Statue onto a permanent latch plate. |
| **R3** | **The Wind Nook** *(The Quarry)* | **`15` Buttons** | **Wind Bomb** | `1 × 1` | *"Eye of the Gale"* — Stage 1: blast-jump up a `1`-tier ledge and blow a sand pile off a button. Stage 2: pop a Wind Bomb on a chasm lip to leave a **`5 s` whirlwind vortex**, then throw a plain Bomb into the vortex to catapult it `4` tiles across the pit into crystal `C`. |
| **R4** | **The Magnet Nook** *(The Quarry)* | **`24` Buttons** | **Magnet Bomb** | `1 × 1` | *"Pull of the Rail"* — Stage 1: roll a Bomb down a stone chute and place a Magnet Bomb behind a fence to curve the rolling bomb sideways into a `%` wall. Stage 2: glide a Magnet Bomb along a floor rail so its moving field drags an iron block onto a socket. |
| **R5** | **The Ice Nook** *(The Stream)* | **`34` Buttons** | **Ice Bomb** | `1 × 1` | *"Stop the Stream"* — Stage 1: float a Bomb down a current and throw an Ice Bomb to freeze the current mid-drift beside a shore crystal. Stage 2: freeze shallow frost, encase a Brass Beetle into an ice cube, and slide it onto a switch. |
| **R6** | **The Rock Nook** *(The Cliffs)* | **`45` Buttons** | **Rock Bomb** | `1 × 1` | *"The Portable Wall"* — Stage 1: drop a Rock block as a curling backstop on frost so a shoved block stops dead on a center button. Stage 2: place a Rock windbreak inside a howling gust lane so a Fire Bomb lights a brazier in its calm lee. |

### B. The 54 Trial Nooks (`1` Grandma's Button + Spool Each)

Every Trial Nook (`T01–T54`) occupies **strictly `1` fixed `22 × 26` screen**
(`1 × 1`, zero scrolling). `T01–T30` below define the first `30` single-screen
`2–3`-stage trial concepts; `T31–T54` (`24` slots, including `~8–10` **Hidden
Nooks** whose outdoor `22 × 26` toybox/frame approach *is* the trial) are
regional slots authored and certified through the Puzzle Lab.

| ID | Zone | Trial Name | Bombs | `2–3`-Stage Rube Goldberg Chain |
|:-:|---|---|:-:|---|
| **T01** | The Garden | *"A Delayed Flip"* | Bomb | Drop a Bomb down an `e → s` stone chute and run across the lowered blue barrier while the bomb rolls into `C` at the bottom. |
| **T02** | The Meadow | *"Two Bombs, One Spark"* | Bomb | Place Bomb A near a fence, then detonate Bomb B behind it to **blast-shove** Bomb A across a gap into a crystal pocket. |
| **T03** | The Meadow | *"The Raised Backstop"* | Bomb | Flip crystal `C` to raise Red peg `R` → blast-shove stone block `P` against `R` → flip `C` again so `R` drops and seat `P` on `O`. |
| **T04** | The Meadow | *"Twin Fuse Race"* | Bomb + Fire | Ignite a `,` fuse line with Fire; blast a midpoint `%` wall with a Bomb before the spark arrives so the flame jumps the gap to a caged brazier. |
| **T05** | The Brambles | *"The Firebreak"* | Bomb + Fire | Blast a stone block into a `,` grass lane as a firebreak before lighting three braziers so the wooden crate on `O` is spared. |
| **T06** | The Brambles | *"Drop the Weight"* | Bomb + Fire | Burn a rope with Fire to drop a suspended stone block onto a chute; time a Bomb blast at the bottom to shove it onto a latch button. |
| **T07** | The Brambles | *"Melt in Order"* | Bomb + Fire | Three ordered braziers (`I → II → III`) sit behind different lengths of ice blocks and `,` fuse lines; ignite so flames arrive in `I → II → III` order. |
| **T08** | The Snowfield | *"Beetle Relay"* | Bomb + Decoy | Lure a Brass Beetle across a narrow bridge behind a fence with a Decoy Bomb onto `O1` (lowering `R`), then throw a Bomb through the gap into `C`. |
| **T09** | The Snowfield | *"Mirror Steps"* | Fire + Decoy | Walk a Mimic Statue onto a center dial, then throw a Decoy Bomb into a side alcove to pull the statue off-axis onto a fire-lit latch plate. |
| **T10** | The Snowfield | *"Bait the Drop"* | Bomb + Fire + Decoy | Lure a Brass Beetle under a suspended iron cage with a Decoy Bomb, then burn the rope with Fire so the cage traps the beetle on `O`. |
| **T11** | The Snowfield | *"Mousehole Messenger"* | Bomb + Decoy | Lure a Pack-Otter to a mousehole mouth with a Decoy Bomb, then drop a live Bomb so the otter carries it through the mousehole into a `%` wall. |
| **T12** | The Snowfield | *"Chirp and Chute"* | Bomb + Fire + Decoy | Lure a Rail Tortoise with a Decoy Bomb so its iron shell bridges a chute gap, then roll a Bomb down the completed chute into `C`. |
| **T13** | The Quarry | *"Whirlwind Artillery"* | Bomb + Wind | Pop a Wind Bomb on a terrace to create a `5 s` whirlwind vortex, then throw two Bombs into it to blast distant `%` pillars across a `4`-tile chasm. |
| **T14** | The Quarry | *"Buried Circuit"* | Fire + Wind | Blow sand piles clear with Wind to expose a buried `,` powder fuse trail linking three timed braziers, then ignite the center with one Fire Bomb. |
| **T15** | The Quarry | *"Updraft Delivery"* | Decoy + Wind | Catapult a Decoy Bomb across a `4`-tile pit via a Wind whirlwind so it lands inside a distant pen and lures a Brass Beetle onto the bridge switch. |
| **T16** | The Quarry | *"Hop the Flip"* | Bomb + Wind | Drop a Bomb on a slow chute toward `C`, blast-jump up a terrace tier with Wind while the bomb rolls, and cross the upper `U` barrier as `C` flips. |
| **T17** | The Quarry | *"Gale Vane Chain"* | Bomb + Fire + Wind | Spin a wind vane with a Wind Bomb to slide a platform across a gap; a burning Fire Bomb riding the platform lights the far brazier. |
| **T18** | The Quarry | *"Bent Trajectory"* | Bomb + Magnet | Roll a Bomb east down a chute; a Magnet Bomb ticking north of a fence curves the rolling bomb `90°` north off the chute into a recessed crystal. |
| **T19** | The Quarry | *"Rail Tug"* | Fire + Magnet | Glide a Magnet Bomb along a magnetic floor rail so its moving field drags an iron brazier cart through a stationary Fire hearth patch onto its socket. |
| **T20** | The Quarry | *"Magnetic Ferry"* | Wind + Magnet | Blow sand off a magnetic rail with Wind, catapult a Magnet Bomb across a chasm via a Wind whirlwind onto the rail, and pull an iron bridge into place. |
| **T21** | The Quarry | *"Sphere Pinball"* | Bomb + Magnet | Pull an iron sphere off a pedestal with a Magnet Bomb onto a chute, then blast-shove the rolling sphere sideways at the bottom into a polarity switch. |
| **T22** | The Stream | *"Attractor Lure"* | Decoy + Magnet | Lure a Pack-Otter carrying an iron key-sphere with a Decoy Bomb, then snatch the sphere across a fence grating with a Magnet Bomb onto a socket. |
| **T23** | The Stream | *"Frozen Mid-Drift"* | Bomb + Ice | Float a Bomb down a fast stream current (`2`), then throw an Ice Bomb from the bank to freeze the current the instant the bomb passes a `%` wall. |
| **T24** | The Stream | *"Curling Cube"* | Decoy + Ice + Wind | Lure a Brass Beetle with Decoy, freeze it into an ice cube with Ice, and slide the cube across a frozen pond with a Wind Bomb onto a switch. |
| **T25** | The Stream | *"Melt and Sink"* | Bomb + Fire + Ice | Freeze a water pool with Ice, blast-shove a stone block to its center tile, then throw Fire to melt that tile so the block sinks onto an underwater plate. |
| **T26** | The Shore | *"Glaze Bank Shot"* | Ice + Magnet | Crust a slag lane into slick glaze with Ice, slide an iron sphere down the glaze, and use a Magnet Bomb behind a corner fence to curve it onto `O`. |
| **T27** | The Mountain | *"Quench the Ripple"* | Fire + Ice + Wind | Snuff two of four ripple-timed flame jets with Ice so a Wind whirlwind catapults a Fire Bomb safely through the beat gap into a furnace brazier. |
| **T28** | The Mountain | *"The Curling Backstop"* | Bomb + Ice + Rock | Crust a slag hall into slick glaze with Ice, drop a Rock block as a backstop, and blast-shove a stone block so it slides across the glaze onto `O`. |
| **T29** | The Cliffs | *"Calm in the Gale"* | Fire + Wind + Rock | Place a Rock windbreak to block one of two cross-gust vents so only the north wind vane spins, while a `,` fuse burns in the Rock block's calm lee. |
| **T30** | The Terrace | *"The Sevenfold Chain"* | All 7 Bombs | Single-screen `14 × 18` synthesis: Wind clears a mag-rail → Ice + Rock stage a glazed backstop → Fire drops an iron sphere → Magnet pulls it onto the stop → Decoy lures a Beetle onto the latch → Bomb opens the altar. |
| **`T31–T54`** | Across all zones | *24 Regional Trial & Hidden Nook Slots* | Zone kit | `~14–16` indoor `2–3`-stage Trial Nooks + `~8–10` **Hidden Nooks** (Mill Pond Well, Canopy Hedge Maze, Glacier Foot, Iceberg Bay, Thunder Ridge, Canyon Cart, Behind Ice Falls, Toy Boat Wreck, Kiln Vent Field, Gull Ledge). |

---

## Part II: The 4 Outdoor Headwater Automaton Dams & The Clocktower Finale

Because the seamless `484 × 728` Estate overworld *is* the macro-dungeon
(`OVERWORLD.md` §2.4), regional progression lives outdoors along the **`8` Zone
Streams → `4` Great Aqueducts**, culminating in **`4` Outdoor `22 × 26`
Headwater Automaton Dam** set-pieces, followed by the **`4`-Floor Single-Screen
`22 × 26` Clocktower** finale:

### A. The 4 Outdoor Headwater Automaton Dams (`22 × 26` Soft-Locked Frames)

Each Automaton Dam is a `3`-phase Rube Goldberg puzzle duel built by **Squeak**
to block a regional headwater or Confluence Lock. Solving it smashes the dam,
sends that stream surging down the aqueduct (inking a bright blue river line
across **Grandma's Map**), and awards **`1` Grandma's Sewing Button**:

1. **The Frost Automaton Dam (`The Icehouse Yard` in `The Snowfield` — `Bomb +
   Fire + Decoy`):**
   - **Setting:** The sunken stone ice-vault courtyard where **Stream 3
     (Glacier Flume)** is plugged by a massive ice-armored clockwork sluice-
     guardian.
   - **3-Phase Puzzle Duel:** Lure the automaton's clockwork core over the
     courtyard furnace grates with a **Decoy Bomb** (`5 s` daze), ignite the
     grates with **Fire** (or bounce the yard's sunbeam mirror) to melt its
     glacier plates off, and crack its exposed spring-box with a **Bomb** (`3`
     cycles across frost-storm snuffs).
   - **Hydrological Payoff:** Releases **Glacier Flume** north through the
     **Quarry Waterwheel Gate** toward the **West Confluence Lock** (`+1`
     Button).
2. **The Quarry Excavator Dam (`The Quarry Pit Rim` in `The Quarry` — `Bomb +
   Fire + Wind + Magnet`):**
   - **Setting:** A 4-tier terraced stone-yard derrick damming **Stream 4
     (Quarry Sluice)** above the **West Confluence Lock**.
   - **3-Phase Puzzle Duel:** Blast-jump up the terraces with **Wind** between
     rolling boulder waves; yank the Excavator's iron shield-cart off its rail
     with **Magnet**, blow its four sand-fouled relief valves clean with
     **Wind**, and topple its iron-ballast torso off the rim so a **Bomb**
     shatters its main sluice gearbox.
   - **Hydrological Payoff:** Merges **Quarry Sluice** with **Glacier Flume**
     into the **2. West Aqueduct**, which pours onto **The Terrace** to spin
     **Clocktower Hydraulic Latch 2** (and opens the eastern weir gate into
     **The Stream**; `+1` Button).
3. **The Boiler Serpent Dam (`The Furnace Yard` on `The Mountain` — `Ice + Fire
   + Wind + Magnet`):**
   - **Setting:** The outdoor brick-kiln slag basin where a coiled brass boiler-
     serpent blocks **Stream 7 (Hot-Spring Flume)**.
   - **3-Phase Puzzle Duel:** Crust bridges of **glazed slag** across the moat
     with **Ice Bombs** (or ride the iron-shelled **Furnace Tortoise** pulled by
     **Magnet**); when the Boiler Serpent opens its intake jaws to vent steam,
     throw an **Ice Bomb** into its jaws to freeze them open, then slide a
     **Bomb** across the glazed crust straight into its firebox (`3` cycles).
   - **Hydrological Payoff:** Releases **Hot-Spring Flume** west through the
     **Cliff Viaduct Waterwheel Gate** into **The Cliffs** (`+1` Button).
4. **The Weathervane Bird Dam (`The Cliff Cistern` at `The Cliffs` — `Rock +
   Magnet + Wind + Ice`):**
   - **Setting:** The high stone cistern parapet where a giant brass
     weathervane-automaton beats fierce gales that hold the **North Confluence
     Lock** shut.
   - **3-Phase Puzzle Duel:**
     - **Phase 1:** Place a **Rock** windbreak in front of its perch so a
       **Bomb** dropped in the block's calm lee stays put and detonates under
       its brass tail-latch.
     - **Phases 2–3:** As it bowls cyclone orbs down the cistern lanes, place a
       **Rock** block (or pull an iron bumper with **Magnet**) to deflect a
       cyclone orb laterally into its low-sweeping wing, grounding it on the
       cistern valve for a **Bomb**.
   - **Hydrological Payoff:** Merges **Cistern Runnel** with **Hot-Spring
     Flume** into the **4. North Aqueduct**, pouring across the causeway into
     **Clocktower Hydraulic Latch 4** (`+1` Button).

*(The **1. South Aqueduct** is completed at the **Orchard Confluence Lock** by
joining **The Meadow's Millstream** and **The Brambles' Briar Brook**; the **3.
East Aqueduct** is completed at the **East Confluence Lock** by joining **The
Stream's Weir Cascade** and **The Shore's Tidal Canal** via the **Pack-Otter
Fuse Heist & Lighthouse Fresnel Sea-Lock**.)*

---

### B. The Clocktower Finale (`4` Fixed Single-Screen `22 × 26` Floors, `1F–4F`)

Once all **`4` Great Aqueducts (`South`, `West`, `East`, `North`)** pour into
the **Four Hydraulic Waterwheel Latches** of **The Clocktower Gate** on **The
Terrace**, the brass doors open. Inside, **every floor (`1F–4F`) is strictly `1`
fixed `22 × 26` screen (`14 × 18` interior, zero scrolling)** connected by the
central hydraulic water-lift:

| Floor | Room Name | Size | Bombs Combined & Single-Screen `22 × 26` Rube Goldberg Solve |
|:-:|---|:-:|---|
| **`1F`** | **The Waterwheel Intake** | `1 × 1` (`22 × 26`) | All `4` aqueduct streams pour through the floor channels: freeze the west flume mid-drift with **Ice**, divert the east flume with a **Rock** dam to float a `W` crate bridge across the central laser, and glide a **Magnet Bomb** along the intake rail to engage the hydraulic lift to `2F`. |
| **`2F`** | **The Pendulum Gearworks** | `1 × 1` (`22 × 26`) | A `3 × 3` central **Roundhouse Gear Dial** and twin cross-gust vents: use a **Wind** whirlwind to catapult a **Decoy Bomb** into the north gear-cage (luring a **Brass Beetle** onto the clutch plate), then bounce the room's **Laser** off a pillar-lifted **`90°` Mirror (`L`)** to light the trois ordered chimes (`I → II → III`) and unlock `3F`. |
| **`3F`** | **The Mainspring Vault (`The Tin Guard`)** | `1 × 1` (`22 × 26`) | **Miniboss Living Gate: The Tin Guard** — Squeak's heavy clockwork bodyguard patrols the mainspring ring. Strip its magnetic breastplates across the center grate with **Magnet**, raise a **Rock** block in its charge lane so it bonks headfirst and drops dazed onto the turntable dial, and blast its open visor with a **Bomb** to lower the belfry ladder to `4F`. |
| **`4F`** | **The Clocktower Belfry (`Squeak`)** | `1 × 1` (`22 × 26`) | **Final Boss: Squeak (Your Brother)** — pilots his 6-phase alchemical clockwork turret in the center of the belfry, cycling six bomb shields (`Ice`, `Fire`, `Gale`, `Iron`, `Chirp-Decoy`, `Stone`). Counter each shield with its opposing bomb using the belfry's chutes, magnetic rails, and water troughs to pop his turret open and bring your brother home to Grandma! |
