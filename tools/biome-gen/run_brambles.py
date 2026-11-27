#!/usr/bin/env python3
"""Generate, lint, and render Candidate Biome 1 ('1. The Brambles')."""

import json
import sys
from generator import BramblesBiomeGenerator
from linter import run_biome_linter
from renderer import save_overview_and_closeups


def main() -> int:
    gen = BramblesBiomeGenerator(seed=20261126, forest_density=0.54)
    bmap = gen.build()
    report = run_biome_linter(bmap)

    print(json.dumps(report, indent=2))

    art_dir = "/home/esr/.gemini/antigravity/brain/c214120e-5960-41d7-ae9a-1759bf55d741"
    overview_png = f"{art_dir}/brambles_candidate_overview.png"
    closeups_png = f"{art_dir}/brambles_candidate_closeups.png"
    save_overview_and_closeups(bmap, report, overview_png, closeups_png)
    print("Saved overview:", overview_png)
    print("Saved closeups:", closeups_png)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
