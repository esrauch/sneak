#!/usr/bin/env python3
"""Generic CLI entry point for generating, linting, saving & previewing a Sneak & Squeak biome.

Includes built-in OS memory & wall-clock self-guards (`RLIMIT_AS = 512 MB`, `SIGALRM = 15s`)
so direct CLI invocations can never hang or swap-thrash the host machine.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import resource
import shutil
import signal
import sys

from generator import BiomeGenerator
from linter import lint_biome
from renderer import save_overview_and_closeups
from tiles import TileVocab, dumps_compact_map_json


def _install_process_safety_guards(max_mem_mb: int = 512, max_wall_sec: int = 15) -> None:
    """Hard OS memory & wall-clock caps so a bug can never freeze the host machine."""
    mem_bytes = max_mem_mb * 1024 * 1024
    try:
        _soft, hard = resource.getrlimit(resource.RLIMIT_AS)
        cap = mem_bytes if hard == resource.RLIM_INFINITY else min(mem_bytes, hard)
        resource.setrlimit(resource.RLIMIT_AS, (cap, cap))
    except (ValueError, OSError):
        pass

    def _on_timeout(_signum: int, _frame: object) -> None:
        raise TimeoutError(f"generate_biome.py exceeded {max_wall_sec}s hard wall-clock safety timeout!")

    signal.signal(signal.SIGALRM, _on_timeout)
    signal.alarm(max_wall_sec)


def main() -> int:
    _install_process_safety_guards(max_mem_mb=512, max_wall_sec=15)

    repo_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Generate, lint, save, and render a Sneak & Squeak biome.")
    parser.add_argument("spec", type=Path, help="Path to declarative biome spec JSON (e.g. data/biomes/the-brambles.spec.json)")
    parser.add_argument("--tiles-schema", type=Path, default=repo_root / "data/schemas/tiles.json")
    parser.add_argument("--skeleton", type=Path, default=repo_root / "data/world/estate_skeleton.json")
    parser.add_argument("--overworld-md", type=Path, default=repo_root / "OVERWORLD.md")
    parser.add_argument("--out-dir", type=Path, default=repo_root / "data/generated")
    parser.add_argument("--copy-previews", type=Path, default=None, help="Optional directory to copy rendered preview PNGs into")
    args = parser.parse_args()

    vocab = TileVocab(args.tiles_schema)
    skeleton = json.loads(args.skeleton.read_text(encoding="utf-8"))
    spec = json.loads(args.spec.read_text(encoding="utf-8"))

    gen = BiomeGenerator(vocab=vocab, estate_skeleton=skeleton, biome_spec=spec)
    bmap = gen.generate()
    report = lint_biome(
        bmap=bmap,
        vocab=vocab,
        estate_skeleton=skeleton,
        biome_spec=spec,
        overworld_md_path=args.overworld_md,
    )

    biome_id = bmap.biome_id
    out_dir: Path = args.out_dir
    previews_dir = out_dir / "previews"
    out_dir.mkdir(parents=True, exist_ok=True)
    previews_dir.mkdir(parents=True, exist_ok=True)

    map_json_path = out_dir / f"{biome_id}.map.json"
    overview_png_path = previews_dir / f"{biome_id}.png"
    closeups_png_path = previews_dir / f"{biome_id}.closeups.png"

    map_dict = bmap.to_json_dict(tile_schema_version=vocab.version, linter_report=report)
    map_json_path.write_text(dumps_compact_map_json(map_dict), encoding="utf-8")
    save_overview_and_closeups(bmap, vocab, report, str(overview_png_path), str(closeups_png_path))

    if args.copy_previews:
        args.copy_previews.mkdir(parents=True, exist_ok=True)
        shutil.copy2(overview_png_path, args.copy_previews / f"{biome_id}.png")
        shutil.copy2(closeups_png_path, args.copy_previews / f"{biome_id}.closeups.png")

    signal.alarm(0)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"\nSaved structured map data -> {map_json_path}")
    print(f"Saved preview overview   -> {overview_png_path}")
    print(f"Saved preview closeups   -> {closeups_png_path}")

    if not report["ok"]:
        sys.stderr.write(f"\nFAILED: {len(report['errors'])} linter check(s) failed!\n")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
