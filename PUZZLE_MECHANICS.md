# Puzzle Mechanics: The Primitives and How They Compose

The building blocks for every Single-Screen `22 × 26` Nook, Continuous Overworld
Toybox Contraption, Lookout climb, and Clocktower floor in ***Sneak & Squeak*** ([`GAME.md`](GAME.md), [`TECHNICAL.md`](TECHNICAL.md),
[`OVERWORLD.md`](OVERWORLD.md), [`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md)).
A puzzle is a few **primitives** joined by **signals** and **physical chains**:
*"a fuse line burns to a brazier, while a Magnet Bomb pulls an iron bridge into
place for a rolling Bomb"*.

---

## 1. Core Design Principles

1. **One active actuator family: the 7 Bombs (+ candidate passive Tunics).**
   Every active switch, door, creature, and mover answers to bombs (**Bomb,
   Fire, Decoy, Wind, Magnet, Ice, Rock**). Specific secondary/off-label bomb
   details outside the starter set remain open to adjustment during prototyping,
   and passive **Tunics** (`GAME.md` §4.8) may gate or modify environmental
   states (cold, heat, wind/underwater weight, stealth cover).
2. **Zero hearts, fearless experimentation.** Your own bomb blasts **never hurt
   you** (`1`-tile knockback hop). Pits (`^`), lava, deep water (`~`), spikes
   (`!`), flame jets, lasers, and startled overworld Wardens pop/shoo **Sneak**
   back to the last safe tile or bush (`0.35 s`). Boss hits reset the current
   1-of-3 puzzle phase.
3. **Zero trash-mob combat; pure puzzle Nooks vs. toybox-stealth Overworld.**
   Bombs deal **`0` HP damage** to creatures, with no erratic bats, chasing
   mobs, or "kill all enemies" locks:
   - **Inside the `60` Nooks (`zone: 'nook'`):** pure Rube Goldberg deduction
     with **zero stealth patrols or vision cones**. Creatures in puzzle rooms
     (**Brass Beetle, Mimic Statue, Rail Tortoise**) move on strict, readable
     rules (lured by a **Decoy Bomb**, mirroring Sneak's steps, or marching a
     fixed rail) to weight plates, shutter beams, or bridge gaps.
   - **Outdoors on The Estate (`OVERWORLD.md` §2):** larger **Immortal Wardens**
     act as clockwork/toybox stealth locks with tidy compulsions, solved by
     sneaking (tall grass, `m` mouseholes, `Fire` dry-grass smoke), displacing
     them **out of the way** (chocked rolling logs, dam sluices, brass bells),
     or pushing/guiding them **into a functional role**—including **pushing or
     luring a Shell Tortoise into water/lava/spikes and riding its flat shell as
     a moving ferry platform**, wedging an Iron Hulk into a gap as a bridge, or
     baiting a Charger into `%` seams.
4. **Fixed `22 × 26` Nooks & Clocktower Floors Indoors vs. Pure Continuous
   Scrolling Outdoors.** **Every Nook (`60` total = `R1–R6` + `T01–T54`) and
   floor of `The Clocktower` (`1F–4F`) is strictly `1` fixed `22 × 26` screen
   (`14 × 18` interior, `2–3` crisp causal stages for Nooks, `3–4` for
   Clocktower floors, zero camera scrolling indoors anywhere in the game)**.
   Camera scrolling lives **100% on the continuous-scrolling `484 × 728` Estate
   overworld** (zero flip-screens), where compact & large-scale (`40–100+` tile)
   outdoor contraptions and the **`6` Biome Streams → `The Clocktower Gate`**
   act as the macro-dungeon progression (`OVERWORLD.md` §2.4, §3.4).
5. **Creative "aha!" solutions, Doorway Bomb Crests indoors & Toybox Contraptions outdoors.**
   - **Indoors (`60` Nooks):** Every Trial Nook declares an **Allowed Bomb Crest
     (`allowedBombs`)** at its threshold (restricting Sneak's active satchel to
     `1–4` bombs or withholding an obvious bomb, e.g. *"without Fire, how do you
     steal flame from the room's Laser?"*), keeping pure `A → A' → A''` logic
     chains completely immune to 7-bomb cheese.
   - **Outdoors (`The Estate`):** Sneak carries all `7` Bombs at all times, so
     off-road areas never lock behind bare `1`-tile `B`/`%` doors; instead, each
     pocket opens via **`1` clear physical/creature Toybox Contraption** (hoist
     ropes `&` + drawbridges `N`, grated log chocks `c`, Tidy Gatekeeper yards,
     Shell Tortoise ferries, Charger ram barricades `I`, creek weirs `$`).
6. **Every state and wire is visible.** Lit or unlit, raised or lowered, flooded
   or drained, beam live or blocked, magnetic `N` or `S`, two-tone sight bands,
   acoustic ripple rings, and point-to-point carved floor rune traces for local
   signals.
7. **No soft-locks, by construction (`TECHNICAL.md` §6).** Every consumable
   puzzle piece respawns on room/frame exit under the 3-tier persistence
   contract.

---

## 2. Composable Environmental Interaction Systems (`✅` / `🤔` / `🌀`)

Every environmental primitive in ***Sneak & Squeak*** is designed as a node in a
causal graph (`Upstream Source → Flow / Medium → Downstream Consumers &
Creatures`). Changing one upstream condition propagates automatically across
everything downstream:

- ✅ **Definitely In:** Core campaign & Nook mechanics.
- 🤔 **Maybe In:** Strong candidates for Proving Grounds prototyping before
  campaign-wide adoption.
- 🌀 **Wild Ideas:** Experimental sandbox extensions (likely deferred or kept to
  a single landmark).

### 2.1 Water Hydrology & Source-to-Downstream Chains

| Mechanic | Status | How It Works & Composes |
|---|:-:|---|
| **Full `Source → Stream → Basin` Chain** | ✅ | Every flowing river segment (`1–4`) and deep basin (`~`) links to an upstream **Source** (Waterfall `\|`, Sluice Gate, or Spring). **Damming the source** (felling a log, dropping a boulder, or plugging a narrow throat with **Rock**) or **freezing the Waterfall with `Ice`** stops the current **and drains downstream deep water (`~`) into walkable shallow water (`;`)**: drifting rafts ground in place, submerged switches/paths/mouseholes (`m`) emerge, and downstream **Waterwheels** stop turning (releasing or locking their wired gates/bridges) until the dam is cleared or thawed! |
| **Respawning Drift-Rafts & Mid-Drift Grounding** | ✅ | While a waterfall flows, drift-logs/rafts spawn at the head of the channel on a steady cycle, carrying Sneak, `W` crates, or ticking bombs downstream past fences/grates and disappearing into a downstream sink grate. Stopping or freezing the upstream source **grounds every live drift-raft on its exact current tile** as a stationary stepping-stone bridge! |
| **Y-Junction Stream Diversion** | ✅ | Blocking one branch of a forked creek (with a **Rock** plug, boulder, or felled log) diverts the waterfall's flow into a dry alternate bed—flooding a dry trench to float a wooden crate (`W`) or grounded **Shell Tortoise** into service, dousing a fire barrier, or spinning a second **Waterwheel**. |
| **Melt-to-Birth-a-Stream (Glacier / Snowbank Plug)** | ✅ | The inverse of freezing a waterfall: throwing **Fire** (or aiming a **Laser**) at an upstream snowbank or ice plug melts it into a live **Waterfall**, flooding a dry creek bed below and waking its waterwheel or stranded Tortoise. |
| **Floating Water-Borne Spark / Oil-Barrel Relay** | 🤔 | A lit lantern-crate or burning tar pot placed on a drift-raft rides the current under low stone arches to ignite a far-bank `,` fuse line without getting doused by the water beneath it. |

### 2.2 Timber, Boulders & Gravity Contraptions

| Mechanic | Status | How It Works & Composes |
|---|:-:|---|
| **Multi-Role Felled Logs** | ✅ | Bombing a notched tree trunk (`%`) or log chock drops/rolls a heavy log whose effect depends on where it lands: across a `2`-tile dry ravine it becomes a **walkable log bridge**; into a narrow creek throat it **dams the stream** (`~ → ;`); into wide flowing water it becomes a **drifting log-raft**; down a hillside slope it **bowls an Immortal Warden** off its post. |
| **Rolling Boulders with Mid-Run Deflection & Plugging** | ✅ | Releasing a chocked boulder (with **Bomb** or burning its rope crib with **Fire**) sends it rolling down slopes/chutes to smash `%` rubble, bowl Wardens aside, or drop into a pit (`^`) or narrow stream mouth as a permanent plug/dam. Its path can be bent `90°` mid-run by a **Rock** backstop, raised crystal peg (`R`/`U`), or `90°` turntable elbow! |
| **Rope-Suspended Loads & Counterweight Pulleys** | ✅ | Burning a hoist rope with **Fire** (or a **Laser**) drops a hanging crate, boulder, or iron cage onto a switch, raft, or stream (or traps a lured Beetle/Warden on a button). Twin-basket overhead pulleys lift a bridge or platform when weighted by a block or heavy Warden. |
| **Seesaw / Catapult Planks** | 🤔 | Dropping a heavy boulder or suspended weight onto one end of a balanced plank launches the bomb, crate, or mouse on the opposite end across a fence/gap or up across a one-way cliff edge (`Δ += 1`). |

### 2.3 Fire, Smoke, Steam & Ice Ecology

| Mechanic | Status | How It Works & Composes |
|---|:-:|---|
| **Downwind Grass Fire + Dual-Role Smoke Cloud** | ✅ | Dry grass (`,`) burns faster downwind in a gust lane and stops cleanly at `;` water, stone, or **Ice**-frosted firebreaks. While burning, it raises a **`5 s` opaque smoke cloud** that **blinds Perched Watchers' sightcones outdoors AND temporarily shutters Laser beams** indoors/outdoors! |
| **Geyser / Steam-Vent Pressure Redistribution** | ✅ | Linked steam vents share pressure: capping `1` vent (with a **Rock** block, pushed stone `P`, boulder, or lured **Dozing Toad Warden**) forces all steam out of its sister vent, boosting a weak puff into a full cliff-climbing **`lift` updraft column** (`Δ += 1..2`)! |
| **Thawing Frozen Machinery & Dormant Tortoises** | ✅ | In cold zones (**The Snowfield / The Icehouse**), waterwheels, turntable dials, and **Shell Tortoises** can start frozen solid as static obstacles/platforms until thawed by **Fire**, a burning `,` grass trail, a drifting burning crate (`W`), or a redirected **Laser**—suddenly springing into motion! |
| **Water-on-Hot-Slag Steam Burst** | 🤔 | Diverting a stream of water onto a hot kiln floor or molten slag seam creates both a cooled stone crossing and a continuous billowing **steam updraft column** at the contact point. |

### 2.4 Wind, Turbines, Rafts & Airflow Routing

| Mechanic | Status | How It Works & Composes |
|---|:-:|---|
| **Wind-Vane Turbines & Calm-Lee Inversion** | ✅ | Spinning a **Wind Vane / Mini-Windmill** (with a `5 s` **Wind Bomb** vortex or a natural/Fan **Gust Lane**) powers wired gates, sluices, or raft winches. **Inversion:** if a natural gust lane spins a vane that holds a gate *shut*, placing a **Rock** block, crate, or risen `'L'` pillar upwind casts a **calm lee** that *stops* the vane and opens the gate! |
| **Downwind Ember / Spark Carry** | ✅ | Lighting fire (a **Fire Bomb**, burning crate `W`, or brazier) at the head of a **Gust Lane** blows live sparks `3–4` tiles downwind across chasms or fences to ignite distant `,` grass or `B` brambles (unless intercepted by a windbreak or doused by a waterfall veil `\|`). |
| **Current-vs-Wind Raft Sailing & Rock Mooring** | ✅ | Floating rafts drift along river currents (`1–4`) by default, but a perpendicular **Gust Lane** or **Wind Bomb** drives their sail sideways across the stream into a side dock—or pins them against a **Rock** block spawned in mid-channel as a custom mooring stop. |
| **Swinging Pendulum Lanterns / Suspended Cages** | 🤔 | A **Wind** gust or **Bomb** blast sets a rope-hung brazier, bell, or cage swinging in an arc across a gap—kissing an unlit torch at its apex, or dropping onto the far ledge if you burn its rope at the peak of the swing. |

### 2.5 Creature Ecology, Light Herding & Warden Chain Reactions

| Mechanic | Status | How It Works & Composes |
|---|:-:|---|
| **Flood-to-Ferry vs. Drain-to-Anchor Tortoises** | ✅ | Diverting water *into* a dry channel floats a sluggish **Shell Tortoise** into a fast **rideable moving ferry**; damming or freezing the upstream waterfall *drains* the channel (`~ → ;`) and **strands the Tortoise on its exact tile** as a fixed stepping-stone bridge, laser shield, or switch weight! |
| **Tidy Gatekeepers & Unwitting Crate-Pushers** | ✅ | **Gatekeeper Beetles / Gardener Automatons** unlatch their own locked gates from the inside when you snuff a courtyard brazier (`Ice`) or ring an outer **Brass Bell**—and if you leave a wooden crate (`W`) on their patrol track, they compulsively shove it straight across mouse-blocked `'g'` grates to "tidy their lane"! |
| **Thieving Pack-Otters / Magpies as Bomb Couriers** | ✅ | Compulsively snatch shiny **iron spheres, keys, or live ticking Bombs** and carry them back through mouse-inaccessible gaps to their burrow/nest—letting you mail a live Bomb into a sealed `%` enclosure or snatch a stolen iron key back across a fence with **Magnet**! |
| **Light-Herded Cave Creatures & Dark-Room Lantern Roots** | ✅ | In dark caves, wells, and **The Icehouse**, lighting a **Lantern Root** with **Fire** permanently illuminates the basin, while `5 s` **Fire** hearth patches, lit braziers, and **Lasers** act as physical fences that **herd light-shy Cave Crabs / Shadow Sentries** onto floor buttons (`O`) or out of narrow tunnels! |
| **Knock-Down Beehives / Wasp Nests** | 🤔 | Bombing a hanging beehive out of a `4 × 4` tree releases a buzzing swarm that chases the nearest **Immortal Warden** off its post into water or a shed (unless smoked first with **Fire** dry-grass smoke). |

### 2.6 Wild Sandbox Ideas (`🌀`)

| Mechanic | Status | Concept & Why It's in the Wild Bucket |
|---|:-:|---|
| **Conductive Metal + Shallow Water (`;`) Electricity Chains** | 🌀 | Arcing dynamo / storm-ridge lightning through aligned Metal blocks, `'t'` cart rails, and shallow `;` puddles (while `W` crates and `Rock` blocks insulate). Powerful (*BotW* Hawa Koth style), but overlaps with our Unified Laser + Rune-Trace signal grammar unless kept to 1 late zone. |
| **Clocktower Chime / Estate Bell Schedule** | 🌀 | Ringing a giant zone bell shifts all Automaton Wardens in that zone between two routines ("Patrol" vs. "Winding / Maintenance Break", *Goose Game* / *Hitman* style). Charming, but adds a global state dimension to outdoor vignettes. |
| **Tar / Oil Slicks** | 🌀 | Black tar pools that mire Wardens in place, freeze solid under **Ice**, or ignite into a `10 s` firewall under **Fire**. |
| **Subterranean Mole-Tunnel Pipe Networks** | 🌀 | Bombing cracked burrow caps to pop between linked underground pipes beneath a guarded courtyard (largely covered already by our `m` cliff/wall mouseholes and `1–2`-screen wells). |

---

## 3. Primitives Reference Tables

### 2.1 Breakables & Multi-Property Props

| Primitive | Physical Properties & Changed By | Role & Twist |
|---|---|---|
| **Cracked wall / chock / floor plug (`%`)** | **Bomb** blast breaks (or outdoor **Lane Charger** bonks); permanent on The Estate, room-local in trials | Always visibly seamed: we hide *how* to deliver the bomb, never *whether* it breaks. Outdoors, `%` wooden chocks release **rolling logs and quarry boulders**. |
| **Pushable wooden crate (`W`)** | **Walk-pushed** `1` tile by Sneak; shoved by blasts; **floats** in deep water (`~`/`1–4`) as a bridge & rises `+1` level with floodwater; blocks lasers & wind; **Bomb** breaks; **Fire / `,` fuse / Laser** ignites (`1.8 s` burn + spreads fire, unless doused by water or coated in **Ice**!) | Pushable weight, floating bridge, temporary laser shield, and delayed burn-away fuse relay. |
| **Brambles (`B`, outdoor)** | **Fire** or **Laser** burns & spreads tile to tile | Permanent overworld route opener across **The Brambles** and **The Meadow**. |
| **Ice block (`B`, indoor)** | **Fire** or **Laser** melts into a `1`-tile puddle of **shallow water (`;`)** | Melting leaves real meltwater (`;`)—creating a firebreak, dousing an adjacent burning crate, or priming a tile to be re-frozen into slick frost! |
| **Sand pile** | **Wind** or **Fan** clears it; a **Bomb** only scatters it back | Hides switches, magnetic rails, spring pads, and sluice drains. |
| **Suspended prop / hanging cage / overworld lure prop** | **Fire** or **Laser** burns rope; thrown **Bomb** rings hanging **Brass Bell** or knocks **Berry / Acorn** into water | Drops a crate, stone block, iron sphere, or permanent bridge cage; actuating an outdoor **Brass Bell / Berry Bush / Water Tap** emits an environmental lure that pulls Wardens *(plain **Bomb** blasts never lure creatures on their own!)*. |

### 2.2 Terrain, Asymmetric Filters, Elevation & Liquids

| Primitive | States & Changed By | Role & Twist |
|---|---|---|
| **Low fence / balustrade (`=`)** | — | **Airborne Item-Only:** blocks Sneak, crates, and grounded rolling items; **Thrown** items (`A → A`) cross over it onto same-level or lower tiles, as do gusts, lasers, magnetic pull, fire, and acoustic rings. |
| **Slotted grate (`g`)** | — | **Grounded Item & Frost-Slide Filter:** bars walking Sneak, walk-pushed crates/blocks, and high throws; **rolling/sliding items**, **frost-sliding frosted crates (`W`) & blocks**, gusts, magnetic pull, and lasers pass straight through. |
| **Mousehole (`m`)** | — | **Mouse-Only (size filter):** tiny Sneak squeezes through empty-handed (`heldBomb === null`), including up through 2D cliff faces (`+1` tier); blocks carried/thrown/rolling items and all crates/blocks. |
| **Cart track (`t`)** | Fixed or `3 × 3` turntable-mounted | **Cart-Only Rail:** guides **Mine Carts (`'cart'`)** around `90°` corners, through open gates (`G`), lowered barriers (`R`/`U`), and drained waterfall veils (`\|`). Blocks Sneak and walk-pushed props from stepping onto the rails. |
| **Waterfall douse veil (`\|`)** | Cascading ↔ frozen wall (`Ice`) ↔ drained (`High` sluice) | **Mouse-Only (douse filter):** Sneak walks/rolls through unharmed, **dousing any carried, thrown, or cart-borne item** on contact—unless frozen into a solid ice wall with **Ice** or diverted via the Sluice! |
| **Pit (`^`) & Spikes (`!` / `X`)** | **Rock** (`1`-tile plug); `B = Roll` leaps `1` tile; `Q` sinks `X`; **Ice-Sneak** slides over `!` | Pop un-iced Sneak back to `safeX, safeY` (`0.35 s`); pits swallow grounded items. |
| **Deep water (`~`) & Currents (`1–4`)** | Deep ↔ walkable ice (`Ice` `3 × 3`); drains to `;` | Blocks walking; floats items, **floats wooden crates (`W`) into flush bridges**, carries **Floating Rafts**, and serves as a ferry channel for **Rideable Shell Tortoises**. Heavy stone/iron blocks **sink** onto underwater switches (`Melt-and-Sink`). |
| **Shallow water (`;`)** | Shallow ↔ **slick frost** (`Ice`); floods to `~` | Walkable firebreak that douses ground fire and burning crates. Freezing `;` creates **slick curling frost (`12 tiles/s` slide speed)** where items, frosted crates, blocks, frozen creatures, and **Ice-Sneak** slide until hitting a backstop (skimming across `'g'` grates)! |
| **Water level sluice (`Low ↔ High`)** | Basin depth `Low ↔ High` | Flooding turns dry trench tiles → `;` and `; → ~`, **floating wooden crates and rafts flush with the bank cliff edge** (bridging sunken trenches, shuttering low lasers, *or* floating a buoyant crate *off* a submerged `Q` plate!). Outdoors, cracking a dam sluice washes Dozing Wardens downstream. |
| **Slag / Lava & Glazed crust** | Molten ↔ slick glaze (`Ice`) | **The Furnace**'s moat and channels; glazed crust slides thrown/dropped items, blocks, and spheres (`12 tiles/s`) until arrested by a backstop. |
| **Dry grass / powder trail (`,`)** | Dry → burning (`4.0 tiles/s`) → bare (`Fire / Laser / burning W`) | Visible burning delay wire indoors (`4.0 tiles/s`, outrunnable at `3.15 tiles/s` walk + roll); outdoors, burning dry grass also raises a **`5 s` line-of-sight smoke screen** that blinds Perched Watchers. |
| **One-Way Cliff Ledges (`ledgeS/E/W/N`) & Ramps (`n/s/e/w`)** | Directional cliff-edge tiles (no stored `0/1/2` gameplay levels; `TECHNICAL.md` §3) | Cardinal push hops Sneak one-way down `S/E/W` ledges; **thrown/launched bombs track their relative traversed cliff delta (`Δ`)** (`+1` crossing high → low, `-1` crossing low → high, rebounding if `Δ < 0`), while **Environmental Updrafts (`V`)**, **Spring Pads (`J`)**, **Raisable Pillars (`L`)**, **Cliff Mouseholes (`m`)**, and **Ramps (`n/s/e/w`)** carry Sneak up across a cliff edge (`Wind Bomb` blast-jumps across `1–2` flat `^` pit tiles in all `4` cardinal directions, never up cliffs). |

### 2.3 Movers, Rotators, Beams & Creatures

| Primitive | Behaviour & Actuation | Role & Twist |
|---|---|---|
| **Raisable floor pillar (`L`, `pillarSpecs`)** | Flush lower floor ↔ raised column flush with adjacent cliff top on `'red' \| 'blue' \| 'switches'` | Bridges a one-way cliff edge when risen, lifts a **Mirror** into an upper-terrace Laser lane, or blocks a lower-floor beam. Enforces plain `'.'` directly north at `(x, y - 1)`. |
| **Spring pad (`J`)** | Launches Sneak, grounded items, or pushed crates `2` tiles forward (`Δ += 1` upward cliff clearance) | Vaults Sneak, a crate, or a ticking item over a fence/laser/gap or up across a cliff edge without needing a Wind item. |
| **Mine cart (`'cart'`) on Cart track (`'t'`)** | Rolls along `'t'` rails when loaded with any non-`decoy` item (`cart-load`); rotated `90°` CW on `3 × 3` turntables | Fireproof iron courier & rolling laser shutter; carries `Bomb`, `Ice`, `Magnet` (mobile puller!), `Fire`, `Wind`, or `Rock` through track-only tunnels and weights track-end `'Q'` / `'O'` plates. |
| **Fan / gust vent & Local Updraft (`lift` / `hover`)** | Continuous directional wind lane (`N/S/E/W`) or vertical air column (`Δ += 1..2` cliff clearance) | Pushes items, rafts, and frosted cubes; any solid block casts a **calm lee**. Rising `lift` updrafts carry Sneak or dropped bombs up across a cliff edge (`Fire` on a **heat grate** creates a `5 s` hover updraft). |
| **Unified Laser (Fire + Signal Beam)** | One continuous ray (`N/S/E/W`) that **both** powers **Beam Sensors** *and* burns/melts everything flammable/frozen in its path (tracking cliff-edge delta `Δ` just like thrown projectiles!) | Blocked by fireproof solids (`P`, Metal, Mine Cart, Rock, Mirror back-face, risen `L`, or an upward cliff face where `Δ < 0`); bent `90°` by **Mirrors**. |
| **`90°` Turntables (`1 × 1` Mount & `3 × 3` Floor Dial)** | Rotates `90°` CW per pulse (`C`, polarity, or Beam Sensor) | `1 × 1` mounts rotate a Fan, Laser, `90°` Mirror, or Elbow Chute; `3 × 3` floor dials rotate `'t'` cart tracks, L-bridges, and any Sneak/crate/block/Mine Cart standing on the dial. |
| **Self-Cryo (`Ice-Sneak`) & Frosted Crates** | **Ice** encases **Sneak (`3 s`)**, a **Wooden Crate (`8 s`)**, or a **Creature (`8 s`)** in ice (*never* live bombs) | Encased in an ice cube (`3 s`), **Ice-Sneak** slides frictionlessly (`12 tiles/s`) across frost/chutes/fan-lanes over up to **`6` `!` spike tiles** (launched only from `;` slick frost or a `V` updraft) and **absorbs one Laser/Fire hit** to thaw unharmed on the far side! Frost-coated `W` crates (`8 s`) skim over `'g'` grates with `1`-hit fire armor. |
| **Brass Beetle & Mimic Statue** | Beetle marches toward **Decoy Bomb** (`5 s` lure + `5 s` daze on pop); Mimic copies Sneak's steps (`N/S/E/W`) or marches to **Decoy** | Lured across grates onto buttons, desynchronized via walls/turntables/ledges, or frozen (`8 s`) into sliding ice cubes. |
| **Rail / Shell Tortoise** | Indoors: marches a fixed rail (**Magnet** stalls/pulls its iron shell; **Rock** reverses it). Outdoors: nudged, **Decoy**-lured, **Magnet**-pulled, or frost-slid into deep water (`~`), lava, or spikes (`!`) | Indoors: moving fireproof laser shutter and rhythmic backstop. Outdoors: **rideable `2 × 2` moving ferry platform** (`OVERWORLD.md` §2.2) carrying Sneak, crates, or ticking bombs across hazards! |

---

## 3. Kit Tiers (`[P]` Primary, `[S]` Secondary, `[O]` Off-Label) & Interaction Matrix

Every use of an item or prop belongs to one of three tiers:
- **Primary (`[P]`):** the one job the item exists for, taught in its Bomb Nook.
- **Secondary (`[S]`):** a natural follow-on taught by the first placed Nook
  that uses it.
- **Off-label (`[O]`):** a creative repurposing a room's aha is built around.

*(As noted in `GAME.md` §4, while the bomb-only active kit is firm, secondary
and off-label interactions outside the initial starter set remain open to
refinement as Nooks and overworld toybox vignettes are playtested.)*

| Target | 0. Bomb | 1. Fire | 2. Decoy (`5 s` lure) | 3. Wind (`1.6 s` + vortex) | 4. Magnet (`3 s` pull) | 5. Ice (`3 × 3`) | 6. Rock (`2 s`) |
|---|---|---|---|---|---|---|---|
| **Cracked `%` wall/chock/plug** | `[P]` Breaks | — | — | — *(catapults item)* | — *(pulls item in)* | — | — |
| **Pushable Wooden Crate `W`** | `[S]` Breaks *(or shoves if 1 tile off)* | `[S]` Ignites (`1.8 s` burn + spreads) | — | — | — | `[S]` Frost-coats (`1`-hit fire armor + slides across `;` & `'g'`) | `[S]` Fireproof backstop / shield |
| **Brambles / Ice block `B`** | — | `[S]` Burns / Melts `B` → `;` | — | — | — | — | — |
| **Deep water `~` / Currents `1–4`** | Floats & triggers (recoils raft) | Fizzles patch | Floats & chirps | `[O]` Propels raft | — | `[P]` Freezes walkable (`3 × 3`) | — |
| **Shallow water `;`** | Sits & triggers | Doused (`;` firebreak) | Sits & chirps | — | — | `[S]` Freezes into slick frost! | — |
| **Pit `^` / Spikes `!`** | — | — | — | `[S]` Jumps across | — | `[O]` Ice-Sneak slides over `!` | `[S]` Plugs `1` tile (`rock-fill`) |
| **Waterfall douse veil `\|`** | Doused on contact | Doused on contact | Doused | — | — | `[S]` Freezes into solid ice wall | — |
| **Mine Cart `'cart'` on `'t'`** | `[S]` Loads & rolls (`cart-load`) | `[S]` Loads & rolls | — | `[S]` Loads & rolls | `[O]` Loads & rolls (mobile puller!) | `[O]` Loads & rolls (remote cryo!) | `[S]` Loads & rolls |
| **Unified Laser (Fire + Signal)** | — | — | — | — | `[S]` Pulls metal shutter in/out | `[S]` Frost-coat absorbs beam briefly | `[S]` Blocks beam (fireproof shutter!) |
| **Fan / Gust lane** | Blown downwind | Sparks blown downwind | Blown downwind | `[S]` Cross-vortex redirect | — | `[O]` Ice-Sneak / cubes blown on frost | `[S]` Blocks gust (calm lee!) |
| **Sneak (the mouse!)** | `1`-tile knockback hop | — | — | `[S]` Blast-jumps `2` tiles horizontally | — | `[O]` Self-Cryo (`Ice-Sneak` cube!) | — |
| **Live ticking Item** | `[O]` 1st shoves / 2nd chains | — | — | `[P]` Catapults `3–4` tiles | `[O]` Curves / pulls iron item | Stops drift if water freezes *(countdown continues)* | `[S]` Backstop |
| **Crystal `C` / Sluice / Turntable** | `[P]` Flips / Rotates `90°` | `[O]` Flips / Rotates `90°` | — | — *(delivers item)* | `[S]` Flips Polarity `N ↔ S` | — | — |
| **Brazier `T` / Fuse `,`** | — | `[P]` Lights / Ignites (+ outdoor smoke) | — | `[S]` Spins wind vanes | — | `[S]` Snuffs `T` / Cuts `,` | `[S]` Windbreak / Laser & Sight shield |
| **Stone `P` / Mirror / Metal** | `[S]` Shoves `1` tile | — | — | — | `[P]` Pulls Metal `1–2` tiles | `[S]` Slides on frost/glaze | `[P]` Makes solid block (weight / stopper) |
| **Clockwork Creature / Warden** | `[S]` Shoves | `[S]` Thaws frozen cube / Smoke screen | `[P]` Lures & `[O]` dazes (`5 s`) | `[O]` Slides frozen cube | `[S]` Stalls / Pulls Shell Tortoise & Iron Hulk | `[S]` Freezes `8 s` into ice cube | `[S]` Reverses / Sightline shadow |

---

## 4. Signature Rube Goldberg & Toybox Compositions

| Pattern | Causal Chain | Why It Clicks |
|---|---|---|
| **Rideable Shell Tortoise Ferry** *(Overworld Toybox)* | `Freeze shallow bank ';' with Ice → toss Decoy Bomb across deep stream '~' → Shell Tortoise slides down frosted bank into stream channel and begins paddling laps → hop onto its flat shell with a lit Fire Bomb to ride across and light the far Nook brazier!` | Turns an immortal creature into a moving platform via 2-step environmental manipulation. |
| **Gatekeeper Lock-Out** *(Overworld Toybox)* | `Snuff courtyard brazier with Ice over '=' fence (or ring outer Brass Bell with Bomb) → Gatekeeper Automaton unlatches its own iron gate from inside to investigate → slip through 'm' wall mousehole and flip crystal bar to lock the Gatekeeper out of its own yard!` | Borrows *Untitled Goose Game*'s territory-flipping comedy with zero combat. |
| **Laser Without Burning the Box** *(Indoor Nook)* | `Laser must reach Beam Sensor, but crosses the wooden crate W needed on O → flood Sluice High (floating W above the level-0 beam) or shield W behind a Mirror's back-face, then restore the beam to the sensor` | The unified Fire+Signal Laser is simultaneously the key and a hazard to your props. |
| **No-Fire-Bomb Flame Heist** *(Indoor Nook)* | `Kit withholds Fire Bomb, yet brazier T must be lit → rotate 90° Mirror to bounce the room's Laser onto a wooden crate W → push or float the burning crate to T before it turns to ash!` | Withholding the obvious bomb turns an environmental hazard into your lighter. |
| **Self-Cryo (`Freeze the Mouse!`)** *(Indoor Nook)* | `Stand on frozen ';' frost upwind of spikes '!' and a Laser → drop Ice Bomb at your feet → Fan blows Ice-Sneak across spikes straight into the Laser, which thaws Sneak unharmed past the barrier!` | Repurposes your own body as a spike-immune, laser-armored curling puck. |
| **Buoyancy State-Inversion** *(Indoor Nook)* | `Push crate onto submerged Q switch while Low → cross gate G → delayed bomb on sluice floods basin High → crate floats off Q (closing G behind you) while floating raft lifts Sneak flush with the upper bank to O` | What holds Door 1 open prevents reaching Door 2 unless flipped asynchronously (*Sheh Rata* homage). |
