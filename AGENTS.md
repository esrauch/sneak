# Agent Guidelines (`sneak`)

- Cap one-off CLI commands with `timeout` (e.g. `timeout --kill-after=3s 15s ...`) and memory limits where appropriate so a runaway process can never swap-thrash or freeze the host machine.
- In Python CLI generators/linters (`tools/biome-gen/`), install built-in OS safety guards (`resource.setrlimit(RLIMIT_AS, 512 MB)` + `signal.alarm(15)`) so direct user invocations in a terminal are equally protected.
- No unbounded `while` loops (ESLint enforces it in TS; enforce `0` `while` loops in `tools/biome-gen/*.py` too): bound every search, BFS, simulation loop, or generator to exact grid vertex counts (`<= w * h + 1`) and raise an error loudly if hit.
- Avoid multi-group lazy regexes (`re.sub`) over large serialized files and avoid `O(N_entities * W * H)` nested full-grid scans inside tuning loops; use `O(N)` formatters and local bounding-box queries instead.
- Keep deterministic game simulation in `src/game/` completely free of Three.js and the DOM so the open world, Nooks, and Puzzle Lab stay 100% testable headlessly.
- `npm run check` must pass before committing.
