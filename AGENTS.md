# Agent Guidelines (`sneak`)

- Cap one-off CLI commands with `timeout` (e.g. `timeout --kill-after=5s 30s npx tsx ...`).
- No unbounded `while (true)` loops (ESLint enforces it): bound every search,
  simulation loop, or room generator and fail loudly when the bound is hit.
- Keep deterministic game simulation in `src/game/` completely free of PixiJS
  and the DOM so the open world, Nooks, and Puzzle Lab stay 100% testable headlessly.
- `npm run check` must pass before committing.
