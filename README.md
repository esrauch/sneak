# Sneak & Squeak

A pure-2D orthographic, sprite-based action-puzzle adventure for phones—an homage
to classic handheld sprite Zeldas, *Breath of the Wild* / *Tears of the
Kingdom*'s seamless discovery and shrines, and *Untitled Goose Game*'s toybox
stealth mischief—built with **PixiJS WebGL**, TypeScript, and Vite.

You play **Sneak**, a small mouse whose **only active tools are bombs (`0`
combat damage)**. Across **The Estate** (`484 × 728` surface tiles + a **`1:1`
coordinate-registered `484 × 728` Underworld layer** of **The Grand Cistern**
and **`8` Regional Bypass Caves & Inverted-Siphon Culverts**), **the overworld
and its `1:1` under-layer *are* the macro-dungeon**: cave entrances, wells,
sinkholes, and blowholes traverse directly between Surface and Underworld at the
exact same `(x, y)` tile coordinate (letting players glimpse adjacent unreached
caverns and skylight shafts as soft spatial hints). Blocking, unblocking, and
redirecting **`8` Zone Streams** (across surface canals and underground siphons)
into **`4` Great Aqueducts** spins **Waterwheel Gates** to unlock new
territories, drains surface ponds to expose underground shortcuts, floats or
grounds **Shell Tortoises** and **Drift-Rafts**, sweeps past **Immortal
Wardens**, and feeds all four hydraulic streams into **The Clocktower Gate**.
Stepping inside any of the **`60` Nooks** (`6` Bomb Nooks + `54` Trial Nooks) or
the **`4`-floor Clocktower finale** leaves camera scrolling and stealth patrols
at the door for **pure, single-screen `22 × 26` Rube Goldberg puzzle boxes (`0`
scrolling inside Nooks or The Clocktower)**.

## Documentation Suite

- [`GAME.md`](GAME.md) — Core pillars, controls, story, the 7-Bomb active kit &
  candidate passive Tunics, the `8`-Stream → `4`-Aqueduct hydraulic progression,
  the Underworld connector layer, and the 60-Button economy.
- [`TECHNICAL.md`](TECHNICAL.md) — Pure-2D orthographic PixiJS sprite & chunked
  `32 × 32` G-buffer architecture, sprite-Zelda pseudo-elevation (no stored
  `0/1/2` tile levels: directional one-way cliff tiles + relative traversal
  `delta` tracking on thrown bombs), zoom camera & Grandma's Map (with live blue
  aqueduct ink and dashed Underworld tunnels lit by Lantern Roots), and
  deterministic `60 Hz` / Puzzle Lab simulation rules.
- [`OVERWORLD.md`](OVERWORLD.md) — The seamless `484 × 728`-tile Estate +
  **The Underworld (`The Grand Cistern` + `8` Regional Bypass Caves & Siphons)**,
  the cascading **`8` Zone Streams → `4` Great Aqueducts → `The Clocktower
  Gate`** hydrological machine, `4` outdoor **Headwater Automaton Dams**, toybox
  stealth & Immortal Warden mechanics, all 10 zones, and `8` Lookouts (`▲1–▲8`).
- [`NOOKS_AND_DUNGEONS.md`](NOOKS_AND_DUNGEONS.md) — **0. The Cellar** (`5`
  `11 × 13` tutorial rooms), all **`60` Single-Screen `22 × 26` Nooks** (`R1–R6`
  Bomb Nooks + `T01–T54` Trial & Hidden Nooks), the **`4` Outdoor Headwater
  Automaton Dams**, and **The Clocktower** finale (`4` single-screen `22 × 26`
  floors, `1F–4F`).
- [`PUZZLE_MECHANICS.md`](PUZZLE_MECHANICS.md) — Composable Rube Goldberg
  primitives, movers, scale/material filters, Clockwork Creatures, kit tiers
  (`[P]` / `[S]` / `[O]`), and interaction matrix.
- [`INSPIRATION.md`](INSPIRATION.md) — Concrete design lessons distilled from
  `inspiration/` across both toybox stealth (*Untitled Goose Game*, *Hitman*,
  *Ghost Trick*, *Shadow Tactics*, *Mark of the Ninja*, *Ghost Babel*) and pure
  puzzle shrines/dungeons (*Zelda 1* through *Tears of the Kingdom* & *Echoes of
  Wisdom*).
- [`ROADMAP.md`](ROADMAP.md) — Clean-slate implementation milestones.
