# Sneak & Squeak

A `60°` orthographic, cel-shaded 3D + `2.5D` billboard action-puzzle adventure
for phones—an homage to classic handheld Zeldas, *The Wind Waker*, *Breath of
the Wild* / *Tears of the Kingdom*'s seamless discovery and shrines, and
*Untitled Goose Game*'s toybox stealth mischief—built with **Three.js WebGL**,
TypeScript, and Vite.

You play **Sneak**, a small mouse whose **only active tools are bombs (`0`
combat damage)**:
1. **Act 0 (`The Cellar` — `4`-Room Starter Dungeon):** Earn **The Bomb Satchel
   (`Bomb`)** under Grandma's Mouse House.
2. **Act 1 (`The Central Island` — Our *Great Plateau*):** Step outside onto a
   moat-ringed central island housing the **`6` Bomb Nooks (`R1–R6`)** to unlock
   the rest of the **7-Bomb Kit** (**Fire, Decoy, Wind, Magnet, Ice, Rock**).
   Completing them reveals the surrounding world from the **Central Overlook**
   and lowers the bridges into the wide Estate!
3. **Act 2 (`The 6 Outer Biomes` + `1:1` Underworld → `The Clocktower`):** With
   your full 7-Bomb kit in hand, explore the **`6` Outer Biomes** (**The
   Brambles, The Shore, The Cliffs, The Quarry, The Marsh, The Mountain**—each
   the dominant showcase for one of the `6` Special Bombs, arranged around **The
   Central Island** across `484 × 728` surface tiles + a **`1:1` coordinate-
   registered `484 × 728` Underworld layer** of **The Grand Cistern** and **`6`
   Regional Bypass Caves & Siphons**). Blocking, unblocking, and redirecting the
   **`6` Biome Streams (`N = 6`)** spins **Waterwheel Gates** to unlock
   territories, floats or grounds **Shell Tortoises** and **Drift-Rafts**,
   sweeps past **Immortal Wardens**, and feeds all **`6` Streams** into the
   **Six Hydraulic Waterwheel Latches** of **The Clocktower Gate**, while **`54`
   Single-Screen `22 × 26` Trial Nooks** (`9` per biome + `6` Headwater
   Automaton Dam Buttons = **`60` Grandma's Sewing Buttons**) unlock Satchel &
   **Passive Tunic** upgrades.

## Documentation Suite

- [`GAME.md`](GAME.md) — Core pillars, controls, the `4`-room Cellar → Central
  Island (`R1–R6` Bomb Nooks) → `6` Outer Biomes structure, the 7-Bomb active
  kit, Grandma's 60-Button Satchel & Tunic stitching, and the `6`-Stream →
  `Clocktower Gate` hydraulic progression.
- [`TECHNICAL.md`](TECHNICAL.md) — Three.js `60°` fixed-pitch orthographic
  cel-shaded renderer (`src/render3d/`: greedy-meshed `32 × 32` terrain chunks,
  `64 × 64` water/building/overlay sectors, `16 × 16` compacted instanced
  billboard buckets, day/night & weather), tile-grid cliff rules (no stored
  `0/1/2` tile levels: directional one-way cliff tiles + relative traversal
  `delta` tracking on thrown bombs), declarative `HydrologyGraph` wavefront
  (`12 tiles/s`), zoom camera & Grandma's Map, and deterministic `60 Hz` /
  Puzzle Lab simulation.
- [`OVERWORLD.md`](OVERWORLD.md) — **The Central Island** (*Great Plateau* hub
  with `R1–R6` Bomb Nooks) + **The Unblocked Estate Ring Road** + the **`6`
  Outer Biomes** (**The Brambles, The Shore, The Cliffs, The Quarry, The Marsh,
  The Mountain**), **The `1:1` Underworld (`The Grand Cistern` + `6` Regional
  Bypass Caves & Siphons)**, the **`6` Biome Streams → `The Clocktower Gate`**
  hydrological machine, `6` outdoor **Headwater Automaton Dams (`★1–★6`)**,
  toybox stealth & Immortal Warden mechanics, and `6` Roadside Lookouts
  (`▲1–▲6`).
- [`BIOME_AUTHORING.md`](BIOME_AUTHORING.md) — Three-Scale Authoring Hierarchy
  (`L3 → L2 → L1`), *Link's Awakening* open Escher cliff ribbons (`ledgeCap` +
  `1–3`-row `ledgeFace` stacks), scaling primitives across `40–100+`-tile
  continuous contraptions (`7` transmission media), continuous-scrolling
  simulation & UX rules, and automated world verification.
- [`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md) — **0. The Cellar** (`4`
  `11 × 13` starter rooms), all **`60` Single-Screen `22 × 26` Nooks** (`R1–R6`
  Bomb Nooks on The Central Island + `T01–T54` Trial & Hidden Nooks across the
  `6` Biomes, `9` per biome), the **`6` Outdoor Headwater Automaton Dams**, and
  **The Clocktower** finale (`4` single-screen `22 × 26` floors, `1F–4F`).
- [`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md) — Composable Rube Goldberg
  primitives, movers, scale/material filters, Clockwork Creatures, kit tiers
  (`[P]` / `[S]` / `[O]`), and interaction matrix.
- [`TOYBOX_VIGNETTES.md`](TOYBOX_VIGNETTES.md) — Catalog of `60` candidate
  overworld toybox vignettes, `3`-screen kinetic spectacles, classic Zelda
  perceptual tells, compulsion heists, creature-hardware setups, and wordless
  cross-biome mini-quests (`V01–V60`), with closed generator tags and pruning
  groups.
- [`INSPIRATION.md`](INSPIRATION.md) — Concrete design lessons distilled from
  `inspiration/` across both toybox stealth (*Untitled Goose Game*, *Hitman*,
  *Ghost Trick*, *Shadow Tactics*, *Mark of the Ninja*, *Ghost Babel*) and pure
  puzzle shrines/dungeons (*Zelda 1* through *Tears of the Kingdom* & *Echoes of
  Wisdom*).
- [`ROADMAP.md`](ROADMAP.md) — Clean-slate implementation milestones.
