# Overworld Toybox Vignettes & Sandbox Interactions Catalog

A conceptual design menu of **`60` candidate outdoor vignettes, perceptual
secrets, kinetic spectacles, creature hijinks, and cross-biome mini-quests** for
***Sneak & Squeak*** ([`GAME.md`](GAME.md), [`OVERWORLD.md`](OVERWORLD.md),
[`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md), [`INSPIRATION.md`](INSPIRATION.md)).

---

## 1. Design Philosophy: Why Overworld Vignettes Feel Different from Indoor Nooks

1. **Pure Logic Boxes Live Indoors (`60` Nooks with Doorway Bomb Crests):**
   - Tight, cerebral, single-screen deductions—especially puzzles that would be
     trivialized if all `7` Bombs were allowed—belong inside the fixed `22 × 26`
     **Trial Nooks (`T01–T54`)**, where **Doorway Bomb Crests (`allowedBombs`)**
     curate your active satchel (`1–4` bombs).
2. **The Overworld Is a Tactile, Surprising Toybox Playground (All `7` Bombs Active):**
   - Outdoors on the continuous-scrolling `484 × 728` Estate, Sneak **always**
     has all `7` Bombs.
   - Therefore, outdoor interactions should **not** all be dense brain-burners,
     nor should they be `1`-tap bare `B`/`%` doors. Instead, a great overworld
     mixes **four distinct flavors of delight** (`10–12` vignettes per biome):
     - **`★☆☆ Spectacle` (`2–3` / biome, `~25%`):** Easy to read at a glance,
       fun to set off and walk alongside—like lighting a `3`-screen marathon
       fuse that snakes behind a long garden wall while you jog beside it.
     - **`★☆☆ Perceptual` (`2` / biome, `~15%`):** Classic Zelda unmarked walls,
       water reflections, shadow alignments, and sound echoes where *noticing
       the environmental clue* is the "aha!".
     - **`★★☆ Tactile` (`4–5` / biome, `~40%`):** `1–2` crisp physical steps
       using props (`@` bells, `T` braziers, `$` taps, `E` berries, `=` fences,
       `'g'` grates) to make an **Immortal Warden** open a route or become
       living infrastructure (*Untitled Goose Game* / *Wario Land* / *Minish
       Cap*).
     - **`★★★ Set-Piece` (`2` / biome, `~20%`):** Memorable `2–3`-stage
       landmarks and wordless creature quests (like reuniting two separated
       **Music-Box Shell Tortoises** across adjacent biomes).
3. **One Voice Law Outdoors (`💭` Pictograms Only):**
   - Because **Grandma** is the only character who speaks words (`GAME.md` §1),
     every outdoor critter, clockwork automaton, or pair of separated "NPC"
     toys communicates strictly via **physical body language, musical chimes,
     and tiny `16 × 16` `💭` thought-bubble icons** (`💭 ❤️`, `💭 ✨`, `💭 🔥`,
     `💭 🐚`, `💭 🪲×5`).
4. **One Clear Chain Is Plenty:**
   - An outdoor vignette only needs **`1` clear, satisfying physical interaction**
     to earn its keep (emergent alternate uses of the 7-Bomb kit are a welcome
     bonus, never a forced quota).
5. **Strict Asset & Physics Reuse (`0` New Creature Rigs, `0` One-Off Physics):**
   - Every vignette in `V01–V60` is built **100% from our existing `4` modular
     sprite rigs / `7` Warden archetypes** (`TECHNICAL.md` §5, `OVERWORLD.md`
     §2.2) and **`✅` `PUZZLE_MECHANICS.md` physics**—using palette/prop hats
     (e.g. a porcelain music-box key on a `shell_tortoise`, or `gatekeeper_beetle`
     tending braziers vs. crates) rather than inventing one-off species or
     bespoke rigid-body systems.

---

## 2. Closed Tag Vocabulary (`Scale · Role · Load · Biomes`)

Every row in `V01–V60` uses a strictly closed `4`-part tag grammar
(machine-validated for downstream slotting into `tools/biome-gen/`):

1. **`Scale` (exact `1` of `4` tokens):**
   - `Micro` — compact `6 × 6` to `10 × 10` tile spot
   - `Gate` — `12 × 12` to `18 × 18` tile pocket throat or courtyard
   - `Corridor` — `1.5` to `4` screens routed along a polyline or sightline
   - `Cross-Biome` — spans two biomes across a ridge divide, culvert, or `UW` cave
2. **`Role` (`[R]` or `[R1+R2]` from `4` tokens):**
   - `Gate` — unlocks an off-road glade, Nook courtyard, Lookout climb, or `★` Dam
   - `Quest` — reveals/opens a Hidden Nook, Twin Nook, or Curio trophy
   - `Shortcut` — permanently knits two separated routes (`Ring Road ↔ Pocket`)
   - `Playground` — optional open-glade plaything, fast transit, or Button micro-pocket
3. **`Load` (exact `1` of `4` tokens):**
   - `★☆☆ Spectacle` — easy-to-read kinetic run, gimme shortcut, or breezy toy
   - `★☆☆ Perceptual` — single-step classic Zelda observational tell
   - `★★☆ Tactile` — `1–2`-step toybox prop, compulsion, or guided escort
   - `★★★ Set-Piece` — `2–3`-stage multi-medium chain or cross-biome story quest
4. **`Biomes` (`/`-separated subset of `9` location tokens):**
   - `Garden` · `Brambles` · `Shore` · `Cliffs` · `Quarry` · `Marsh` · `Mountain` · `Underworld` · `Any`

### 2.1 Asset & Physics Reuse Budget (`4` Rigs, `7` Wardens, `0` New Systems)

| Modular Rig (`TECHNICAL.md` §5) | Canonical Archetypes Reused Across `V01–V60` | Vignette Costume / Role Variants (Zero New AI or Art Rig) |
|---|---|---|
| **1. Tortoise Rig** | `shell_tortoise` (ferry/rail) | Standard Ferry Tortoise (`V39`, `V40`, `V46`), Fireproof Rail Tortoise (`V45`), **Porcelain Music-Box Tortoise Pair** (`V20` — `1` spinning wind-up key overlay!) |
| **2. Clockwork Carapace Rig** | `gatekeeper_beetle`, `charger_boar`, `iron_hulk`, `cave_crab` (+ Nook `brass_beetle` & `mimic_statue`) | Tidy Yard / Crate / Lamp Keeper (`V29`, `V30`, `V36`), Mama Beetle + `5` Nook `brass_beetle`s (`V22`), Cross-Divide Twin Statues (`V21`), Boar/Ram Charger (`V34`, `V35`, `V48`), Iron Hulk (`V33`, `V41`), Shell-Less `cave_crab` + Thimble Curio (`V23`, `V44`) |
| **3. Avian Perch Rig** | `watcher_owl` (palette: Owl / Gull / Crow) | Perched Smoke Owl (`V31`, `V49`), Counterweight Feeder Crow (`V47`) |
| **4. Amphibian / Critter Rig** | `dozing_toad`, `pack_otter` (+ `dormouse` & `8×8` `tell_critter`) | Sleeping/Chilled/Washed `dozing_toad` (`V26`, `V42`, `V55`), Thieving/Nesting `pack_otter` (`V23`, `V25`, `V32`), `dormouse` (`V28`), stationary `8×8` `tell_critter` (`V19`) |

---

## Family I (`V01–V09`): Multi-Screen Kinetic Spectacles, Escorts & Marathon Runs

Simple to read, deeply satisfying in motion on a continuous-scrolling camera—the
fun comes from **scale, travel, and timing** rather than obscure deduction.

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V01** | **The Three-Screen Wall-Runner Fuse** | `Corridor` · `[Gate]` · `★☆☆ Spectacle` · `Brambles / Mountain / Any` | A locked stone gate (`G`) has an unlit brazier (`T`) sealed behind a `65`-tile-long low garden wall (`=` / `#`). Tracing back from `T`, a continuous ribbon of `,` dry grass / gunpowder snakes `3` screens west through culverts, behind hedges, and under arches to an accessible lantern post. Light the tail with **Fire** and casually jog alongside the wall as the bright spark races beside you all the way to `T` and *clacks* `G` open! |
| **V02** | **Save the Spark! (Fuse-Clearing Sprint)** | `Corridor` · `[Gate+Quest]` · `★★☆ Tactile` · `Brambles / Marsh` | Escalation of **V01**: a `3`-screen `,` marathon fuse runs parallel to a footpath, *except* `2` screens ahead a leaky gutter (`\|`) drips across the fuse and a `%` dirt clod blocks a gap. Light the slow-burning coil at Screen 1, sprint ahead on foot, **Bomb** the clod on Screen 2, and **Ice**-freeze the drip on Screen 3 two seconds before the travelling flame arrives! |
| **V03** | **Lantern-Raft Escort Down the Brook** | `Corridor` · `[Gate+Quest]` · `★★☆ Tactile` · `Brambles / Marsh / Shore` | An ancient willow arch over a stream holds a dry briar web (`B`) too high/wet to reach from shore. Upstream (`3` screens away), push a wooden crate (`W`) onto a moored raft, ignite `W` with **Fire** (or place a lit tar-pot on the raft), and walk the bank beside the floating flame—flipping `1` Y-sluice (`S`) and freezing `1` low douse veil (`\|`) ahead of the raft so the floating fire arrives dry beneath the willow! |
| **V04** | **Hillside Boulder Switchback Run** | `Corridor` · `[Gate+Shortcut]` · `★☆☆ Spectacle` · `Quarry / Brambles / Cliffs` | A chocked quarry boulder (`c` + boulder, `PUZZLE_MECHANICS.md` §2.2) sits atop a `3`-screen terraced switchback. Blast `c` with **Bomb** and follow the rumbling boulder downhill as it hops `3` `ledgeS` cliffs (`TECHNICAL.md` §3.2), smashes `%` rubble, bowls a `charger_boar` aside, and plugs a bottom creek throat as a permanent bridge! |
| **V05** | **Downwind Dandelion Spark Cascade** | `Corridor` · `[Gate]` · `★☆☆ Spectacle` · `Cliffs / Brambles` | Four dry-grass islands sit `4` tiles apart down a breezy gorge. Unshutter the headwind vent (`Bomb` on `%` cap), toss `1` **Fire Bomb** onto Island 1, and watch live golden sparks leap island-to-island `60` tiles downwind to burn the far drawbridge rope (`&`)! |
| **V06** | **Ghost-Ridden Magnet Mine-Cart** | `Corridor` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Quarry` | You can't cross a broken gorge trestle on foot, *but* `'t'` cart rails still span it. Drop a **Magnet Bomb** into an empty **Mine Cart** at Station A and walk the parallel lower ledge—watching the humming cart roll overhead across `3` screens, yanking `3` trackside iron draw-bolts open in sequence to drop your footbridge! |
| **V07** | **Terraced Sphere-Drop Relay** | `Corridor` · `[Shortcut+Playground]` · `★☆☆ Spectacle` · `Garden / Brambles / Quarry` | An S-curving stone chute holds `4` iron spheres gated behind alternating `R`/`U` crystal pegs ending at a sunken `Q` drawbridge latch. One **Bomb** on `C` kicks off a `2`-screen gravity cascade as Sphere 1 hits an inline `O` switch, dropping the peg for Sphere 2 → 3 → 4 (`0` custom domino physics—pure chute + `O`/`R` relay)! |
| **V08** | **The `60`-Tile Curling Gutter Shot** | `Corridor` · `[Gate+Playground]` · `★★☆ Tactile` · `Marsh / Mountain` | A straight stone rain-gutter (`;`) runs `60` tiles alongside the road through `3` iron portcullis grates (`g`) onto a distant `Q` plate. Freeze the gutter segments with **Ice**, stage your `1` **Rock** backstop at the far end, walk back (remembering `Rock` stays put across continuous scroll!), and shove `P` for a `5`-second (`12 tiles/s`) frictionless curling bullseye! |
| **V09** | **Chimney-Drop Zipline Run** | `Corridor` · `[Quest]` · `★★☆ Tactile` · `Cliffs / Mountain / Shore` | A roofless stone ruin has solid `#` walls on all four sides and no door—only an overhead `z` **Spool Zip-Line** passing directly over its open courtyard. Pull a **Bomb** on the cliff tower, hop onto `z`, and tap `B = Drop` mid-zip so the bomb parachutes/plummets into the ruin's `C` crystal switch, dropping the wall! |

---

## Family II (`V10–V19`): Classic Zelda Perceptual Tells & Unmarked Secrets

Pure observational joy (*LoZ 1986*, *ALttP*, *Link's Awakening*, *BotW*). Even
when a wall has **no `%` crack**, the world gives a **100% fair, unmistakable
visual or audio tell** so players feel clever for noticing—never forced to bomb
random tiles blindly.

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V10** | **The Footpath Into Smooth Cliff Rock** | `Micro` · `[Quest+Shortcut]` · `★☆☆ Perceptual` · `Any` | A well-worn cobblestone spur or `'t'` rusty cart track branches off a trail and **terminates squarely against an uncracked `#` cliff wall** flanked by two tiny weeds. Why would someone pave a road straight into solid rock? Dropping a **Bomb** on that exact dead-end tile blasts open a plastered-over smuggling arch! *(Note: in `BiomeMap`, marked as `hidden_seam` so the linter distinguishes "honest-tell secret wall" from unmarked bugs.)* |
| **V11** | **The Hollow-Echo Alcove (*Tink* vs. *Thud*)** | `Micro` · `[Quest]` · `★☆☆ Perceptual` · `Quarry / Cliffs / Mountain` | Three identical recessed niches line a cliff face (`0` cracks). Any bomb blast or thrown `Rock` near Niche 1 & 3 rings a high metallic *clink*, whereas Niche 2 resonates with a deep bass *boom-thud* and shakes loose `3` pixels of dust from the mortar—marking the hollow chamber behind it! |
| **V12** | **The Lying Water Reflection (*Mirror Tarn*)** | `Gate` · `[Quest]` · `★★☆ Tactile` · `Brambles / Marsh / Shore` | Using our WebGL water-reflection pass (`TECHNICAL.md` §1.1): calm `;`/`~` pond water at the foot of a cliff **reflects an archway, lit torch, or missing stone** that does *not* appear on the cliff/bank above! Bombing the cliff (or lighting a `Fire` hearth) at the exact `(x, y)` shown in the reflection reveals the hidden doorway. |
| **V13** | **Complete the Broken Ring (Fourth Plinth)** | `Micro` · `[Quest+Playground]` · `★☆☆ Perceptual` · `Any` | Four mossy pedestals frame a glade clearing: NW, NE, and SW hold round stone finials (`P`), while SE is bare. Either spawn your portable **Rock** block directly on SE—or roll a stray mossy boulder from a nearby creek bed onto it—to chime open a sunken cache. |
| **V14** | **Follow the Spire's Shadow Tip** | `Corridor` · `[Quest]` · `★☆☆ Perceptual` · `Garden / Shore / Mountain` | Our height-aware shadow pass casts a long diagonal shadow from an obelisk, chimney, or `▲` Lookout spire across a meadow, pointing its sharp tip directly onto one flat daisy patch (`40` tiles away). Using **Magnet** (to yank up a buried iron hatch) or **Bomb** on that exact shadow-tip tile opens a secret ladder! |
| **V15** | **The Drafty Brick Seam (Whistling Leaves)** | `Micro` · `[Shortcut+Quest]` · `★☆☆ Perceptual` · `Cliffs / Brambles` | A smooth stone retaining wall has no `%` crack, *but* tiny autumn leaves and dust motes stream outward from one brick joint accompanied by a soft flute-like wind whistle. Bombing the drafty brick uncorks a hidden wind-flue shortcut (`V` updraft or `m` passage)! |
| **V16** | **Squeak's Chalk Map on the Shed Wall** | `Corridor` · `[Quest]` · `★★☆ Tactile` · `Brambles / Quarry / Shore` | Scratched in white chalk on a brick wall is Squeak's stick-figure doodle: `3` pine trees in a triangle + a red `X` two steps south of the middle tree. Walk `1–2` screens over to the real `3`-tree triangle and **Bomb** / **Magnet**-pull at `X` to unearth the Curio Squeak stashed there! |
| **V17** | **Wind-Chime Compass Labyrinth** | `Corridor` · `[Quest]` · `★★☆ Tactile` · `Brambles / Marsh` | Inside a `1×`-zoom canopy or fog maze (`T09`) with `4` identical-looking exits per glade, hanging brass wind-chimes ring a warm major chord near the true branch and a dull wooden *clunk* near dead-end branches—letting observant players navigate by ear and sight without trial-and-error! |
| **V18** | **`1:1` Suspiciously Thick Massif ("What's In There?")** | `Gate` · `[Quest]` · `★★☆ Tactile` · `Underworld / Any` | Walking around a grove or crag at `0.5×` Survey zoom reveals a `16 × 16` solid ring with a sunlit skylight glinting in its unreachable center—prompting you to drop into the `1:1` **Underworld** well nearby and surface *up* inside the hollow glade! |
| **V19** | **Roosting Tell-Sparrow Flagstone** | `Micro` · `[Playground]` · `★☆☆ Perceptual` · `Brambles / Garden / Shore` | Reusing our `8 × 8` ambient **"Tell" Sparrow / Frog** (`BIOME_AUTHORING.md` §2): `3` tiny sparrows persistently peck at one specific uncracked flagstone, fluttering up when Sneak passes and settling right back on *that exact tile* to hint at a buried `Magnet` tin (`Z`) below. |

---

## Family III (`V20–V28`): Silent Stories, Separated Pairs & Cross-Biome Reunions

Wordless, heartwarming micro-quests (*Majora's Mask*, *Link's Awakening*, *Minish
Cap*) told entirely through `💭` pictograms, music-box duets, and physical escort.

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V20** | **The Wrong-Lake Lovers (*Music-Box Tortoise Reunion*)** | `Cross-Biome` · `[Quest]` · `★★★ Set-Piece` · `Brambles / Shore / Marsh` | Two porcelain-painted **`shell_tortoise`s** with tiny brass wind-up keys on their shells paddle lonely at **two separate lakes in neighboring biomes** (Tortoise A circles the **Brambles Tarn** projecting `💭 ❤️🎵?` and playing only the *left-hand* notes of a waltz; Tortoise B waits at **The Shore's Millpond** playing only the *right-hand* notes—each went to the wrong pond!). Open the cross-biome culvert sluice (or guide Tortoise A into the flowing Aqueduct canal with **Decoy** + Y-sluice `S`) so it floats across the border into Tortoise B's pond—their melodies lock into the full waltz and raise a sunken **Lovers' Gazebo Hidden Nook**! |
| **V21** | **Star-Crossed Chime Statues (Cross-Divide Twin)** | `Cross-Biome` · `[Quest]` · `★★★ Set-Piece` · `Brambles / Shore` | Across a `7`-tile sunken Cross-Biome Divide (`T08 ↔ T15`), two Nook **`mimic_statue` / `gatekeeper_beetle`** figures stand on `90°` turntables facing away from each other (`💭 💔`), separated by a shutter on Bank A and an unlit lantern on Bank B. Aligning and lighting both sides from the two biomes (`0.5×` Survey zoom frames both!) makes them face each other across the divide and drop both Twin Nook drawbridges! |
| **V22** | **Mama Beetle & Five Stray Brass Beetles (*Carapace Parade*)** | `Corridor` · `[Gate+Quest]` · `★★☆ Tactile` · `Shore / Garden / Marsh` | A giant **`gatekeeper_beetle`** sits planted squarely on a Nook hatch (`💭 🪲×5`), refusing to budge. Five small indoor-scale **`brass_beetle`s** (`PUZZLE_MECHANICS.md` §2.3, which already march straight toward `Decoy`!) click behind crates and reeds across two glades. Relay `2–3` **Decoy Bombs** to lead all five in a single-file conga line back to Mama, who happily steps off the hatch! |
| **V23** | **The Bare-Backed Cave Crab's Stolen Thimble** | `Corridor` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Shore / Underworld` | A shell-less **`cave_crab`** cowers in a narrow rock pass (`💭 🐚`), snapping if approached. One screen over, a **`pack_otter`** hoards Grandma's shiny **Silver Thimble** (`Curio` sprite). Distract the Otter with **Decoy**, frost-slide the Thimble down the chute to the Crab—it pops under its new brass thimble-shell and scuttles contentedly aside! |
| **V24** | **Three-Bell Lily-Pad Choir (`I → II → III`)** | `Gate` · `[Quest]` · `★★☆ Tactile` · `Marsh / Brambles` | Three tuned `@` **Brass Bell** posts sit on floating lily-islands marked with `1`, `2`, and `3` cattail reeds (watched by `8 × 8` ambient Tell-Frogs). Ringing them in `I → II → III` ascending pitch order (via thrown **Bomb**, `Wind`-curved shot, or `,` delayed fuse) raises a sunken stone causeway across the deep marsh! |
| **V25** | **Cliff-Nest Pack-Otter's Shiny Counterweight** | `Gate` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Shore / Cliffs` | Reusing **`pack_otter`**'s shiny-hoarding compulsion (`OVERWORLD.md` §2.2): on a `3`-row cliff lip, a nesting Otter peers down at an empty pulley tray (`💭 ✨`). Slide an iron sphere (or shiny brass weight) onto the lower tray—the greedy Otter hauls it up into its nest, and the counterweighted **`L` elevator** on the other end drops so Sneak can ride up the cliff! |
| **V26** | **Warm the Chilled Dozing Toad's Hearth** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Mountain / Marsh / Brambles` | A cold-blooded **`dozing_toad`** (`OVERWORLD.md` §2.2) sits sluggish and shivering across a drafty stone arch (`💭 🔥`). Build a **Rock** windbreak against the draft and light the stone brazier (`T`) three tiles to the side with **Fire**—drawn to the radiant warmth, the Toad hops `3` tiles sideways to bask beside `T`, clearing the arch! |
| **V27** | **Tin-Can Telephone Across the Ridge** | `Corridor` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Cliffs / Quarry / Shore` | Two oversized **Soup Cans** linked by a taut copper wire span `50` tiles across an impassable ridge wall! Inside the locked far yard, a **Gatekeeper Beetle** guards `G` out of normal throw range. Drop a chirping **Decoy Bomb** right beside **Can A** on your side—the copper wire vibrates and broadcasts `♪` sound rings out of **Can B** `2` screens away, pulling the Beetle straight off its latch! |
| **V28** | **Charm the Golden Dormouse (*Blupee Trail*)** | `Corridor` · `[Quest]` · `★★☆ Tactile` · `Brambles / Any` | Walking openly toward a timid **Golden Dormouse** makes it dive into a root hole; *but* tossing a **Decoy Bomb** from tall grass (`"`) charms its curiosity (`💭 ♪`)—it scampers `40` tiles through secret underbrush arches, pausing to look back until it leads you straight to a veiled Hidden Nook! |

---

## Family IV (`V29–V38`): *Untitled Goose Game* & *Hitman* Compulsion Heists

Outsmarting immortal clockwork & garden guardians by exploiting their **tidy
routines, greed, and line-of-sight blind spots**.

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V29** | **Gatekeeper Lock-Out (*Goose Game Classic*)** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Brambles / Garden / Shore` | A **Tidy Gatekeeper Beetle** patrols inside a `=`-fenced courtyard behind inside-barred `G`. Lob **Ice** over `=` to snuff its prized courtyard brazier (`T`) *or* ring an outer `@` **Brass Bell**—the Beetle unlocks `G` and marches *outside* to inspect/fix the disturbance. Slip past through a side `m` mousehole and hit `C` to slam the crystal bar shut, locking the keeper *out* of its own yard permanently! |
| **V30** | **"Tidy My Path!" Unwitting Crate-Pusher** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Garden / Quarry / Shore` | Reusing **`gatekeeper_beetle`** (`OVERWORLD.md` §2.2): a heavy `Q` switch sits behind a mouse-blocking `'g'` slotted grate with no frost nearby. Push `W` onto the Beetle's swept cobble patrol lane while its back is turned; on its return lap it huffs (`💭 💢`) and **bulldozes `W` straight across `'g'` onto `Q`** to tidy its lane! |
| **V31** | **Indiana-Jones Curio Counterweight Swap** | `Gate` · `[Quest]` · `★★☆ Tactile` · `Brambles / Mountain` | Grandma's Curio rests on a sensitive pressure pedestal (`O`) watched by a **Perched Owl**—snatching the Curio unweights `O` and slams the exit gate! Ignite `,` dry grass (`5 s` smoke blinds the Owl), spawn your `1` **Rock** block onto the twin linked scale pan so `O` stays depressed, and zip the Curio home scot-free! |
| **V32** | **Pack-Otter Ticking-Bomb Special Delivery** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Shore` | A fortified driftwood wall (`%`) sits inside a fenced otter den accessible only via a `1`-tile water pipe. Pull a `3 s` **Bomb**, drop it on the dock in front of a greedy **Pack-Otter** (`💭 ✨`), and step back—the Otter snatches the shiny ticking sphere, dives through the pipe into its den, and *BOOM* blows its own front door open from the inside! |
| **V33** | **Rope-Hung Crate Drop on the Bridge Hulk (*Hitman Chandelier*)** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Brambles / Quarry` | A stationary **`iron_hulk`** blocks a `1`-tile footbridge (`0` interest in bells). Spot the rope-suspended boulder/crate (`&` `hoist_rope`, `PUZZLE_MECHANICS.md` §2.2) hanging from an oak limb overhead: burn `&` with a downwind **Fire** spark (or Laser) to drop the load—bonking the Hulk `1` tile sideways off the bridge (`0` bee-swarm system needed)! |
| **V34** | **Accidental Boar Demolition (*Frame the Charger*)** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Brambles / Quarry` | A heavy iron-banded **Ram Barricade (`I`)** shrugs off mouse bombs. Ring `@` **Brass Bell** (or plant **Decoy**) right against `I` while aligned with a **Clockwork Boar**—the Boar lowers its tusks, charges `6` tiles straight down the lane, and splinters `I` wide open before stumbling dazed! |
| **V35** | **Skid the Charger Into the Ditch** | `Gate` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Marsh / Shore` | A narrow causeway has nowhere to dodge a charging **`charger_boar`**. Freeze a `;` shallow puddle mid-lane into **slick frost** with **Ice**, bait the charge, and watch the unstoppable Charger lose traction on the ice and slide sideways off the bank! |
| **V36** | **Two-Brazier Blackout Lure** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Mountain / Brambles` | Reusing **`gatekeeper_beetle`**'s brazier-relighting compulsion: the Beetle stands guard directly on a narrow doorway between two lit courtyard braziers (`T`). Snuff both outer `T`s over `=` walls with **Ice**; compelled to relight `T1` then `T2` in order, it marches to the far corner with its back turned for `8` full seconds! |
| **V37** | **Freeze-in-Place Heavy Treadle Weight** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Marsh / Quarry` | A walking **`gatekeeper_beetle`** crosses a heavy `Q` iron treadle on its patrol, *but* only depresses it momentarily unless weighted down. Hit the Beetle with **Ice** (`GAME.md` §4.6: encases creatures for `8 s` into a heavy ice block!) right as it steps onto `Q`—holding the gate open long enough to sprint through! |
| **V38** | **3×3 Windmill Roundhouse Ferry** | `Gate` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Garden / Cliffs` | Reusing our `3 × 3` **Roundhouse Floor Dial** (`PUZZLE_MECHANICS.md` §2.3) wired to a `Y` **Wind Vane**: step onto the L-bridge arm of the `3 × 3` dial and pop **Wind** at `Y` to rotate `90°` CW cleanly past a `=` fence into the inner yard! |

---

## Family V (`V39–V48`): *Wario Land* Creature-as-Hardware & Living Infrastructure

Turning immortal creatures into **permanent bridges, ferries, laser shields, and
pressure caps**.

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V39** | **Mudslide Shell Tortoise Ferry** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Shore / Brambles / Marsh` | A wide `~` tarn or `4`-tile dry `!` thorn-marsh blocks the trail. Glaze the `;` bank with **Ice** + chirp **Decoy** (or pull the Tortoise's iron-rimmed shell along `M` **Mag-Rails** with **Magnet**) so the **Shell Tortoise** enters the hazard channel—tucking in to paddle steady bank-to-bank ferry laps forever! |
| **V40** | **Drain-to-Strand Tortoise Stepping-Stone** | `Gate` · `[Gate+Shortcut]` · `★★★ Set-Piece` · `Marsh / Shore` | Two high ledges sit `3` tiles apart over a deep canal (`~`) where a **Shell Tortoise** swims too fast to hop across with a bomb. Wait (or stall it with **Magnet**) at the exact center tile, then freeze/dam the upstream `\|` waterfall (`~ → ;`)—draining the canal and **stranding the Tortoise dry in mid-channel** as a fixed `2 × 2` bridge! |
| **V41** | **Iron Hulk Pothole Bridge** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Quarry` | A `1`-tile chasm (`^`) splits an elevated viaduct where carry-items must cross. Glide a **Magnet Bomb** along an `M` rail (or inside a `'t'` cart) to drag an **Iron Hulk Warden** sideways into the trench—wedging its flat armored shoulders flush with the road as permanent paving! |
| **V42** | **Wash the Toad Onto the Steam Cap (`Δ += 2`)** | `Corridor` · `[Gate]` · `★★★ Set-Piece` · `Mountain / Shore / Cliffs` | A weak steam vent (`V`) puffs harmlessly below a `2`-row cliff, while its twin vent hiss-leaks beside a creek. Crack an upstream culvert (`%`) so the surge washes a **Dozing Toad** downstream squarely onto the leaking vent—pressurizing the cliff vent into a roaring `lift` geyser up to `▲` Lookout! |
| **V43** | **Frozen Beetle Curling Bomb-Shot** | `Gate` · `[Gate+Quest]` · `★★☆ Tactile` · `Marsh` | Lure a **Brass Beetle** onto `;` shallow water with **Decoy**, freeze both Beetle + water with `1` **Ice Bomb** (`8 s` sliding Beetle-cube on slick frost!), and `Bomb`-shove the ice cube straight through a `'g'` grate over `!` spikes onto an unreachable `O` latch! |
| **V44** | **Sunbeam-Broom Cave Crab Herding** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Underworld / Brambles / Cliffs` | Two light-shy **Cave Crabs** skitter away from any bright light. Rotate a surface skylight / `90°` **Sun-Mirror** (and drop `5 s` **Fire** patches as temporary fences) to sweep both Crabs neatly into dark recessed corner `O` sockets! |
| **V45** | **Walking Shadow Behind the Rail Tortoise** | `Corridor` · `[Gate]` · `★★☆ Tactile` · `Mountain / Quarry` | A continuous kiln **Laser** rakes side-to-side across a narrow viaduct. Match pace alongside a fireproof **Rail Tortoise** marching on parallel tracks—using its shell as a moving shadow umbrella, and stalling it briefly with **Magnet** while you slip through the mid-span gate! |
| **V46** | **Deck-Gun Tortoise Bomb Ferry** | `Gate` · `[Quest]` · `★★☆ Tactile` · `Shore / Marsh` | A `%` rubble wall sits on a mid-pond islet ringed by `=` low fences (`too far to throw from shore`). Hop onto a paddling **Shell Tortoise**, ride halfway out, and lob your **Bomb** from its moving shell over `=` onto `%` (or leave a ticking `Fire Bomb` riding solo on the shell under a low stone arch!). |
| **V47** | **Crow-Weighted Bird-Feeder Portcullis** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Brambles / Cliffs` | A counterweighted iron portcullis hangs half-shut next to an empty hanging bird-cage. Shake an `E` **Berry Bush** (or toss **Decoy**) onto the cage tray—a heavy **Clockwork Crow** swoops down from its perch to feast, and its weight hauls the portcullis up! |
| **V48** | **Boar-Rammed River Log Dam** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Brambles / Quarry` | A felled tree trunk rests half-in, half-out of a raging current (`2`), too heavy for Sneak to push. Bait a **Charger Boar** perpendicular into the trunk's butt end—driving the log cleanly across the river throat to dam the downstream rapids (`~ → ;`)! |

---

## Family VI (`V49–V55`): *Ghost Trick* Two-Medium Rube Goldberg Contraptions

Compact `2`-stage outdoor machines where **Element A protects or enables Element
B** across continuous terrain.

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V49** | **Smoke-Shielded Crate Across the Laser** | `Gate` · `[Gate]` · `★★★ Set-Piece` · `Brambles` | You must push wooden crate `W` onto `Q` to raise `L` **Mirror Periscope** (`★1` Dam chain), *but* `W`'s path crosses both a **Perched Owl's** sightcone and a live **Sunbeam Laser** (which would burn `W` to ash!). Ignite upwind `,` leaf litter with **Fire**: its `5 s` opaque smoke cloud **blinds the Owl AND shutters the Laser** simultaneously while you push `W` safely across onto `Q`! |
| **V50** | **Dry-Trench Crate Float (*Tower of the Gods* Canal)** | `Gate` · `[Gate+Shortcut]` · `★★☆ Tactile` · `Marsh / Brambles / Shore` | A sunken dry aqueduct trench (`'a'`) is `2` rows deep—you can hop in, not climb out. Push two `W` crates into the dry trench in a line, climb out via `m` mousehole, and turn `$` **Sluice Tap** (`'a' → '~'`)—flooding the trench floats both crates flush with the top rim as a permanent wooden bridge! |
| **V51** | **Freeze the Waterfall to Ground the Rafts** | `Corridor` · `[Gate]` · `★★★ Set-Piece` · `Marsh` | Staggered drift-logs ride a fast `3`-tile river current (`3`) out of sync. Watch their rhythm from the bank and throw `1` **Ice Bomb** onto the upstream `\|` **Waterfall** at the exact beat two logs align side-by-side—stopping the river (`~ → ;`) and grounding both rafts in place as a solid crossing! |
| **V52** | **Rime-Coated Crate Through the Fire Beam** | `Gate` · `[Gate]` · `★★★ Set-Piece` · `Marsh / Mountain` | Coat a `W` crate in `1`-hit thermal armor with **Ice** on `;` shallow water, stage a **Rock** backstop at the far side of a live **Laser**, and shove `W`—it skims across `'g'` grates *through* the Laser, sacrificing its ice coat to arrive unburned against your `Rock` block on `Q`! |
| **V53** | **Calm-Lee Torch Behind the Portable Wall** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Cliffs / Mountain` | Howling cliff wind extinguishes `,` grass fuses mid-burn before they can reach `&` hoist rope. Spawn your `1` **Rock** block (or raise `L`) directly upwind of the midpoint to cast a `3`-tile calm lee shadow, letting the `,` spark survive the gale! |
| **V54** | **Whirlwind Spark Over the Douse Veil** | `Gate` · `[Gate]` · `★★☆ Tactile` · `Cliffs / Brambles` | A cascading `\|` waterfall veil douses any carried or thrown bomb trying to reach an inner `&` rope. Pop a `5 s` **Wind Bomb** whirlwind `1` tile in front of a lit brazier (`T`)—its high arc lobs live embers *over* the low weir lip onto `&`! |
| **V55** | **Linked Boiler-Pipe Three-Vent Boost** | `Corridor` · `[Gate]` · `★★★ Set-Piece` · `Mountain` | Visible brass steam pipes connect `3` vents across `45` tiles (`★6` chain): push stone `P` onto Vent 1, lure a **`dozing_toad`** onto Vent 2, and stand on Vent 3—concentrating `100%` boiler pressure to rocket Sneak (`Δ += 2`) up onto the caldera rim! |

---

## Family VII (`V56–V60`): Cozy Toybox Playthings & World-Knitting Shortcuts

Low-friction, tactile world toys that make exploring between Nooks joyful even
when nothing is "locked".

| ID | Vignette Name | Tags | How the Interaction Plays Out |
|---|---|---|---|
| **V56** | **Kick-Pin Thread Spool Zip-Line** | `Micro` · `[Shortcut]` · `★☆☆ Spectacle` · `Any` | At the exit terrace of every deep glade or cliff Nook sits an oversized wooden **Thread Spool** pinned by a brass needle. One bump/bomb kicks the needle free, zipping a taut red thread-line (`z`) down across trees/cliffs to the **Ring Road**! |
| **V57** | **Hillside Sphere-Deflector Chute** | `Corridor` · `[Playground]` · `★☆☆ Spectacle` · `Quarry / Garden` | Reusing `90°` boulder/sphere deflection (`PUZZLE_MECHANICS.md` §2.2): release an iron sphere down a `s`-ramp slope, flip `C` (`R ↔ U` crystal bumpers), and plant `1` **Rock** backstop mid-hill so the sphere banks *clack-clack* into `1` of `3` prize pockets at the bottom (`0` custom plinko physics)! |
| **V58** | **Tuned Four-Bell Brook** | `Micro` · `[Playground]` · `★☆☆ Spectacle` · `Shore / Garden` | Four `@` **Brass Bells** of ascending size line a shallow brook (`I–IV`), echoing a `4`-note chime played by a nearby wind-up music post when tapped. Hitting the `4` bells in matching pitch order pops a **Button** onto the plinth! |
| **V59** | **Wind-Driven Sail-Raft Lagoon Taxi** | `Corridor` · `[Shortcut+Playground]` · `★☆☆ Spectacle` · `Shore` | Reusing our standard **Sail Raft** (`PUZZLE_MECHANICS.md` §2.4) moored at a cove dock (`q`): step aboard and pop **Wind** behind its sail to skim briskly across a `3`-screen bay (`~`) to **T18 (*The Sunken Hold*)** (`Rock` block in mid-lagoon acts as an optional custom mooring stop)! |
| **V60** | **Counterweight Drop-Lift (`&` → `L` Vault)** | `Micro` · `[Shortcut+Playground]` · `★★☆ Tactile` · `Quarry / Brambles` | Stand on a flush **`L` floor pillar** beside a `1`-row cliff and lob **Fire** at an adjacent `&` **Hoist Rope**—dropping the counterweighted stone load pulls `L` briskly upward (`TECHNICAL.md` §3.2), lifting Sneak (or a `W` crate) cleanly onto the upper terrace (`0` rigid-body seesaw physics)! |

---

## 3. Cross-Reference, Overlap Pruning & World-Pipeline Composition

### 3.1 Already Implemented in `tools/biome-gen/` vs. New (`8` Mapped, `52` Net-New)

Eight entries in `V01–V60` capture mechanics already prototyped in
[`tools/biome-gen/generator.py`](tools/biome-gen/generator.py) and
[`data/biomes/the-brambles.spec.json`](data/biomes/the-brambles.spec.json), while
the remaining **`52` entries are net-new**:

| Catalog ID | Current Generator / Spec Kind | Status in `the-brambles` |
|---|---|---|
| **V17** (*Wind-Chime Compass Labyrinth*) | `vignettes: canopy_labyrinth` (`VIG-T09-CANOPY-LABYRINTH`) | **Partial** — `1×` maze corridors & floral breadcrumbs stamped; wind-chime audio/sprite tell is new |
| **V21** (*Star-Crossed Chime Statues*) | `contraptions: cross_border_twin` (`T08 ↔ T15`) | **Partial** — laser + acoustic horn twin courtyards implemented; turntable statue variant is optional |
| **V28** (*Charm the Golden Dormouse*) | `dormice` markers (`DOR-1`, `DOR-2`) | **Marker placed** — runtime `Decoy` scamper trail in engine |
| **V29** (*Gatekeeper Lock-Out*) | `toybox_entries: tidy_gatekeeper_yard` (`TB-EAST-TIDY-GATEKEEPER`) | **Implemented** — `=` fence + `T` brazier + `@` bell + `W-GATE1` verified on tiles |
| **V34** (*Accidental Boar Demolition*) | `toybox_entries: charger_ram_barricade` (`TB-NW-CHARGER-RAM`) | **Implemented** — `I` barricade + aligned `W-RAM1` cardinal lane verified on tiles |
| **V39** (*Mudslide Shell Tortoise Ferry*) | `toybox_entries: tortoise_ferry_crossing` (`TB-TARN-TORTOISE-SLIP`, `TB-SE-TORTOISE-SPIKE-FERRY`) | **Implemented** — both `;` tarn slip (`W-TORT1`) and `4`-tile dry `!` spike bed (`W-TORT2`) verified |
| **V49** (*Smoke-Shielded Crate Across Laser*) | `contraptions: laser_relay` + `vignettes: smoke_perch_choke` (`sunbeam_owl_dam_relay`) | **Implemented** — `,` smoke lane + `W → Q` wire + `L` periscope + `W-OWL1` verified |
| **V56** (*Kick-Pin Thread Spool Zip-Line*) | `shortcuts: zipline` & `contraptions: zipline_shortcut` | **Implemented** — `5` outbound `z` zip-lines + bluff shortcut verified |

*(Note: `generator.py` also includes four baseline gate stamps—`rope_drawbridge`,
`felled_log_ravine`, `creek_sluice_ford`, and `wind_vane_lift_bridge`—which can
either stay as compact throat locks or be upgraded into richer corridor/set-piece
vignettes like **V01**, **V04**, and **V54** during pruning.)*

### 3.2 Cousin / Overlap Groups to Prune Across Biomes

Several menu entries intentionally explore different twists on a shared verb;
during selection we should either **pick the single strongest cousin** or
**assign each cousin to a different biome** so no biome repeats a gag:

- **Wind-Blown Sparks:** **V05** (*Downwind Dandelion Spark Cascade* — `3`-screen
  spectacle for `Cliffs`) vs. **V54** (*Whirlwind Spark Over Douse Veil* — tight
  `\|` filter gate) vs. existing `wind_vane_lift_bridge`.
- **Charger Boar Impacts:** **V34** (*Frame the Boar* into `I` barricade —
  `Brambles`) vs. **V48** (*Boar-Rammed River Log Dam* — `Quarry` stream throat)
  vs. **V35** (*Skid the Charger Into the Ditch* — `Marsh` frost causeway).
- **Tortoise Hardware Roles:** **V39** (*Mudslide Ferry* — `Shore/Brambles`) vs.
  **V40** (*Drain-to-Strand Fixed Bridge* — `Marsh` waterfall tie-in) vs.
  **V46** (*Deck-Gun Bomb Ferry* — `Shore` cove islet) vs. **V45** (*Walking
  Shadow Behind Rail Tortoise* — `Mountain` kiln laser).
- **Luring a Keeper Off Post:** **V29** (*Gatekeeper Lock-Out* — `Brambles`) vs.
  **V27** (*Tin-Can Telephone* — `2`-screen ridge wire in `Quarry/Cliffs`) vs.
  **V36** (*Two-Brazier Blackout Lure* — `Mountain`).
- **Unmarked Wall Tells:** **V10** (*Footpath Into Smooth Rock*), **V11**
  (*Hollow-Echo Alcove*), and **V15** (*Drafty Whistling Brick*) — limit to `1`
  unmarked-wall tell per biome so each secret feels handcrafted.

### 3.3 Pacing Budget & Slotting Into the Deterministic Python Generator

1. **Balanced Pacing Mix (`10–12` Vignettes per Biome):**
   - `2–3` **`★☆☆ Spectacle`** runs/playthings (`V01`, `V04`, `V07`, `V57–V59`)
   - `2` **`★☆☆ Perceptual`** tells (`V10`, `V11`, `V13–V15`, `V19`)
   - `4–5` **`★★☆ Tactile`** compulsion & creature locks (`V22–V39`, `V41–V48`)
   - `2` **`★★★ Set-Piece`** multi-medium / cross-biome quests (`V20–V21`, `V40`,
     `V42`, `V49`, `V51–V52`, `V55`)
   - **Total:** `2–3 + 2 + 4–5 + 2 = 10–12` vignettes per biome.
2. **Decoupled Python `VignetteDesigner` (`tools/biome-gen/vignettes.py`):**
   - Each selected `V-ID` gets a deterministic Python builder returning a
     `StampedVignette` (`local_grid + feather_mask + EdgePorts + markers +
     verify_on_tiles(bmap)`).
   - `Corridor` vignettes (`V01–V09`, `V14`, `V16–V17`, `V22–V23`, `V27–V28`,
     `V42`, `V45`, `V51`, `V55`, `V57`, `V59`) route along a declarative
     polyline in `<biome>.spec.json`, while `Gate` / `Micro` vignettes stamp into
     pocket throats with feathered canopy/crag collars.
