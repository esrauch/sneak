# Inspiration: Toybox Stealth Overworld & Rube Goldberg Puzzle Nooks

A synthesis of the design reference corpus in [`inspiration/`](inspiration/SOURCES.txt)
(`~600` walkthrough and mechanic pages across 29 games, git-ignored). It feeds
both halves of ***Sneak & Squeak***:
- **Part I: The Clockwork / Toybox Stealth Overworld** (*Untitled Goose Game*,
  *Hitman: Blood Money & HITMAN 2016 + Hitman GO*, *Ghost Trick: Phantom
  Detective*, *Shadow Tactics & Desperados III*, *Metal Gear: Ghost Babel & Mark
  of the Ninja*, *Wario Land II/3 & Super Mario Bros. 2*'s immortal-enemy
  traversal principle, and *The Minish Cap / Link's Awakening / Echoes of
  Wisdom*).
- **Part II: The `60` Pure Puzzle Nooks & `4` Major Dungeons** (*The Legend of
  Zelda* 1986 through *Breath of the Wild*, *Tears of the Kingdom*, and *Echoes
  of Wisdom*).

---

## Part I: Toybox / Clockwork Stealth Overworld Inspirations

On a phone touchscreen with `2.6–3 s` bomb fuses and zero sword/shield, real-
time combat against erratic trash mobs feels like fighting the controls. The
walkthroughs in `inspiration/` show how to make a **zero-damage (`0` HP),
deterministic toybox stealth overworld** feel mischievous, tactile, and deeply
replayable:

### 1.1 *Untitled Goose Game* (`2019-untitled-goose-game/`)
- **Tidy Compulsions Instead of Dumb Guard Loops (`to-do-list.wiki`,
  `garden.wiki`):** The Groundskeeper, Shopkeeper, and Tidy Neighbour don't walk
  mindless patrols—they have **deterministic world-fixing compulsions** (uproot
  the tulip and the Groundskeeper *must* bend down to replant it; turn on the
  tap or radio and he *must* unlock his gate to inspect it).
  - **How it lands in *Sneak & Squeak*:** Our **Gatekeeper Beetles / Gardener
    Automatons** unlatch their own gates from the inside whenever a courtyard
    brazier is snuffed (`Ice`), a `W` crate sits out of place, or an outer
    **Brass Bell** rings (`OVERWORLD.md` §2.2).
- **Tactile Toybox Unlocks Over Bare Doors (`to-do-list.wiki` lines 123–128):**
  *"Get into the garden"* works because the gate is barred from the inside—you
  open the space by manipulating props and the Groundskeeper's compulsions
  (hose tap, radio, hedge gap) rather than tapping a generic key on a door.
  - **How it lands here:** While indoor **Nooks** enforce a tight pure-logic
    causal chain (using **Doorway Bomb Crests** to restrict your satchel to the
    room's intended bomb subset so the 7-Bomb kit never trivializes a deduction),
    outdoor **Estate Toybox Locks** open areas via physical props and creatures
    (rope drawbridges, felled logs, Tidy Gatekeeper yards, Shell Tortoise
    ferries, Charger ram lanes). **One crisp toybox solve is plenty**—alternate
    approaches are welcome when they emerge naturally, never forced as a quota.
- **Flipping Territory Ownership ("Locking Out / Locking In", `to-do-list.wiki`
  lines 80–93):** Locking the Groundskeeper *out* of his own garden or trapping
  the Shopkeeper in the garage turns a tense stealth space into your own
  playground.
  - **How it lands here:** Because Immortal Wardens cannot be killed, **penning
    a Warden behind its own gate** or **settling a Shell Tortoise into a ferry
    canal** permanently tames that chunk in your save state.

### 1.2 *Hitman: Blood Money*, *HITMAN (2016)* & *Hitman GO* (`2006-hitman-blood-money/`, `2016-hitman/`, `2014-hitman-go/`)
- **Two-Stage "Accidental Contraption" Traps (`curtains-down.wiki`,
  `world-of-tomorrow-walkthrough.wiki`):** The core pleasure of *Hitman* is
  staging an inert environmental hazard while completely safe (rigging the
  chandelier winch, poisoning the pasta and ringing the dinner bell, dropping a
  propane flask down a chimney) and then triggering one lure so the clockwork
  snaps shut on its own.
  - **How it lands here:** Bombs clank harmlessly (`0` damage) off an Immortal
    Warden's armor, *but* blasting the `%` chock off a hillside log, burning a
    hoist rope with **Fire**, or cracking a dam sluice while a **Decoy Bomb**
    holds the Warden on the mark sweeps them aside cleanly.
- **Discrete Board-State Clarity (`2014-hitman-go/2-3-three-way-passage.md`):**
  *Hitman GO* proves that stealth stripped of analog twitch timing becomes a
  crisp spatial puzzle of turn parity, tunnels (`m` mouseholes), and fixed-
  radius sound lures (tossed rocks/bones = our **Decoy Bomb** and **Brass
  Bells**).

### 1.3 *Ghost Trick: Phantom Detective* (`2010-ghost-trick-phantom-detective/`)
- **Pure Indirect Object Manipulation (`chapter-2-7-31-pm.wiki`):** Sissel can
  never touch or fight a living character directly; every save is a 3- to 5-step
  Rube Goldberg chain of small household props (open umbrella → drop headphones
  in fish tank → roll cart → rock donut bowl → launch rat under sofa → lure dog
  and girl out of the hitman's line of sight).
  - **How it lands here:** Inspires our multi-prop outdoor vignettes where Stage
    1 modifies the terrain (e.g., **Fire** burns a rope to drop a plank ramp, or
    **Ice** glazes a shallow bank `;`) so that Stage 2's **Decoy Bomb** guides
    an oblivious **Shell Tortoise** down the ramp and into the stream where
    Sneak needs a ferry.

### 1.4 *Shadow Tactics: Blades of the Shogun* & *Desperados III* (`2016-shadow-tactics-blades-of-the-shogun/`, `2020-desperados-iii/`)
- **Two-Tone Ground Sight Cones (`mission-1-osaka-castle.wiki`, `guard.wiki`,
  `samurai.wiki`):** Mimimi's top-down stealth grammar eliminates visual
  guesswork by splitting every viewcone into a **solid inner band** (spotted
  even when crouched/in bushes) and a **striped outer band** (100% hidden by
  bushes, height ledges, and line-of-sight blockers).
- **Accidents Don't Trigger Global Alarms (`mission-1-osaka-castle.wiki` line
  17):** Dropping stacked planks or boulders on guards is treated by other
  guards as a natural workplace accident rather than an alert.

### 1.5 *Mark of the Ninja* & *Metal Gear: Ghost Babel* (`2012-mark-of-the-ninja/`, `2000-metal-gear-ghost-babel/`)
- **Orthogonal Sensory Physics (`distraction-items.wiki`):** *Mark of the Ninja*
  cleanly separates **Acoustic Distractions** (Noise Makers: shorter radius,
  **sound passes through walls and closed doors** to lure guards out of rooms)
  from **Visual Modifiers** (Smoke Bombs & Distraction Flares: **strictly
  line-of-sight**, blocking vision cones and lasers).
  - **How it lands here:** Our **Decoy Bomb (`♪`)**, **Bomb (`BOOM`)**, and
    **Brass Bells** pass through walls/hedges, whereas **Fire** dry-grass smoke
    curtains (`5 s`), lit braziers, and **Rock** shadow pillars obey strict line
    of sight.
- **Handheld `16 × 16` GBC Grid Stealth (`2000-metal-gear-ghost-babel/level2.md`,
  `enemy-status.wiki`):** *Ghost Babel* demonstrates how top-down `16 × 16` GBC
  pixel art handles camera sightlines, wall-tapping sound lures, and `m`-style
  crawl ducts with binary, lag-free readability.

### 1.6 Immortal Enemies as Traversal Hardware (*Wario Land II & 3*, *Super Mario Bros. 2*, *The Minish Cap*, *Link's Awakening*, *Echoes of Wisdom*)
- **Pushing Enemies *Into* a Role (Not Just Out of the Way):** In *Wario Land II
  & 3* and *Super Mario Bros. 2*, enemies are immortal puzzle hardware you ride
  across spikes/water or trick into breaking walls. In *The Minish Cap*
  (`2004-the-minish-cap/`), shrinking to mouse size turns ordinary cats, birds,
  and beetles into giant unkillable environmental hazards. In *Link's Awakening*
  (`1993-links-awakening/`), sleeping roadblocks (the Walrus, Kanalet Castle's
  gate monkey) and BowWow open routes indirectly, while *Echoes of Wisdom*
  (`2024-echoes-of-wisdom/echoes.wiki`, `automatons.wiki`) uses decoys, wind,
  and water blocks to reposition creatures.
- **How it lands here:** Every Immortal Warden has both a **displacement solve**
  (out of the way) and a **functional socket solve** (into a spot)—headlined by
  shoving, luring, or frost-sliding a **Shell Tortoise** into deep water, mud,
  lava, or spikes to **ride its shell as a moving ferry platform**.

---

## Part II: Pure Puzzle Nooks & Dungeon Inspirations (The Zelda Corpus)

Across the `~400` Zelda dungeon and shrine pages in `inspiration/` (*The Legend
of Zelda* 1986 to *Echoes of Wisdom* 2024, including all **138** *Breath of the
Wild* shrines and **153** *Tears of the Kingdom* shrines), our **`60` Single-
Screen `22 × 26` Nooks** and **`4` Major Dungeons + `The Clocktower`** draw on
proven spatial puzzle primitives and compositions:

### 2.1 Environmental Substances & Mechanisms

| Primitive | Precedent in `inspiration/` | Our Twist in `PUZZLE_MECHANICS.md` |
|---|---|---|
| **Still water, shallow vs. deep & rising sluices** | *Ocarina* Water Temple (`1998-ocarina-of-time/water-temple.wiki`); *Wind Waker* Tower of the Gods (`2002-the-wind-waker/tower-of-the-gods.wiki`: crates pushed into a dry trench float into a bridge when water rises); *BotW* Sheh Rata (`2017-breath-of-the-wild/shrines/sheh-rata-shrine.wiki`: rising water floats a barrel *off* a submerged switch). | `Low ↔ High` sluices both float wooden crates (`W`) and rafts up `+1` tier into bridges/laser-shutters *and* lift buoyant crates off submerged `Q` plates (buoyancy state-inversion). |
| **Ice, melting & backstop curling** | *Minish Cap* Temple of Droplets (`2004-the-minish-cap/temple-of-droplets.wiki`); *Seasons* Sword & Shield Dungeon (`2001-oracle-of-seasons/temple-remains-and-sword-shield-dungeon.wiki`); *TotK* Tadarok "Fire and Water" (`2023-tears-of-the-kingdom/shrines/tadarok-shrine.wiki`). | **Ice Bomb** freezes deep water (`~`) into bridges, shallow water (`;`) into slick curling frost (skimming across `'g'` grates!), slag into glazed crust, frost-coats `W` crates with `1`-hit fire armor, and encases Sneak in **Self-Cryo (`Ice-Sneak`)**; **Rock Bomb** lets you spawn your own curling backstop anywhere. |
| **Unified light / laser beams & cliff-delta clearance** | *TotK* Sahirow "Aid from Above" (`2023-tears-of-the-kingdom/shrines/sahirow-shrine.wiki`); *BotW* Sheh Rata rotating laser (`sheh-rata-shrine.wiki`). | One continuous ray that **both** powers **Beam Sensors** *and* ignites/melts flammables and ice in its path (tracking cliff-edge delta `Δ` across terraces)—so routing the beam without burning your needed crate is an automatic puzzle. |
| **Asymmetric Mouse-only vs. Item/Cart-only gates** | *Minish Cap* Deepwood Shrine mouseholes (`2004-the-minish-cap/deepwood-shrine.wiki`); barred bomb/laser transoms in *BotW* (`ja-baij-shrine.wiki`) & *TotK* (`sahirow-shrine.wiki`); mine carts in *Seasons* Unicorn's Cave (`eyeglass-lake-and-unicorn-s-cave.wiki`). | Mouseholes (`m`) and waterfall douse veils (`\|`) pass empty-handed Sneak while blocking/dousing bombs; low fences (`=`), slotted grates (`g`), and `'t'` cart rails pass thrown/sliding items or Mine Carts while blocking Sneak. |
| **Sprite-Zelda one-way ledges, traversed delta (`Δ`), pillars & `90°` turntables** | *Oracles* cliff hops, delta-tracked projectiles (`itemPassableTiles.s`), raisable floors, and Moonlit Grotto 4-spoke wheel (`2001-oracle-of-ages/crescent-island-and-moonlit-grotto.wiki`); *BotW* Vah Naboris rings (`divine-beast-vah-naboris.wiki`). | Directional one-way 2D cliff-edge tiles (zero stored `0/1/2` height grid; thrown bombs track only relative traversed delta `Δ`), independently triggered `'L'` pillars, `1 × 1` turret mounts, and `3 × 3` roundhouse floor dials. |
| **Environmental Tunics & physical state modifiers** | *BotW* Snowquill / Flamebreaker armor sets; *Ocarina* Iron Boots & Goron/Zora Tunics (`1998-ocarina-of-time/water-temple.wiki`). | Candidate **passive Tunics** stitched by Grandma (`GAME.md` §4.8: *Frostwool Coat*, *Cinderweave Apron*, *Lead-Button Waistcoat*, *Bramble-Stitch Cloak*) that unlock extreme cold/heat zones and gale/underwater weight physics without adding active buttons. |

### 2.2 Showing, Not Telling (How Nooks Teach & Twist)
1. **A Bomb Nook (`R1–R6`) where only the new bomb works** (*BotW* Rune Trial
   pattern).
2. **The Trial Name is the hint** (*"A Delayed Flip"*, *"Spare the Messenger"*,
   *"Sink Stone, Float Pine"*).
3. **`1 → 2 → 3` Escalation Triads & Kit Restrictions** (*TotK* Proving Grounds
   pattern): Nook 1 gives the obvious bomb; Nook 2 strips that bomb so you must
   repurpose a Laser, Mirror, or Sluice; Nook 3 blocks the second trick too.
4. **Macro-Dungeon Architecture (`NOOKS_AND_DUNGEONS.md` Part II):** Two-Axis
   Hubs (*Moonlit Grotto*), Windowing (*Key Cavern* / *Temple of Droplets*),
   Cross-Floor Action at a Distance (**The Quarry Pit** `2F → 1F` drop shaft and
   **The Sea Caves** `1F → 2F` upward **Blowhole**), and Cold Locks along the
   main trunk.

### 2.3 Anti-Patterns We Leave Behind

| Classic Pattern in `inspiration/` | Why It Aged Poorly | Our Rule in *Sneak & Squeak* |
|---|---|---|
| **Touchscreen trash-mob combat & twitch vision-cone reloads** (*Phantom Hourglass* Temple of the Ocean King) | Virtual thumbsticks + `3 s` bomb fuses + no sword/shield make chasing mobs frustrating | **Zero bomb damage (`0` HP), pure guard-free Puzzle Nooks, and non-punitive (`0.35 s` shoo-back) Toybox Stealth Overworld** |
| **Unmarked bombable walls** (*Zelda 1*) | Trial-and-error bombing every wall tile | **Always-seamed `%` walls & chocks**: hide *how* to deliver the bomb, never *whether* it breaks |
| **Off-screen riddle orders** (*Link's Awakening* Bottle Grotto) | Forces backtracking to read plaques | **Every state and wire is visible on screen**: `I / II / III` brazier marks, floor rune traces, sight bands, and sound rings |
| **Constant pause-menu item swapping** (*Oracles* two-button juggling; *Ocarina* Iron Boots menu) | Breaks flow every 10 seconds | **One active actuator family (Bombs)** + in-play Quick-Swap Pill (`Tap` / `Q`) + passive Tunics |
