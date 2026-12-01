#!/usr/bin/env python3
"""Named roads from a Geofabrik Berlin extract, for when Overpass refuses.

Writes ``data/streets/osm/part_pbf.json`` in the shape the Overpass query returns
(``elements`` of ways with ``tags`` and ``geometry``), with the same filter as
scripts/fetch_streets_osm.mjs and scripts/build_streets.py: named trunk to pedestrian roads,
no tunnels, inside the 9.5 km box round the tower.

    curl -L -o /tmp/berlin.osm.pbf https://download.geofabrik.de/europe/germany/berlin/berlin-latest.osm.pbf
    pip install osmium
    python scripts/streets_from_pbf.py /tmp/berlin.osm.pbf
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import osmium

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "streets" / "osm" / "part_pbf.json"
CENTRE_LAT, CENTRE_LON, HALF_SPAN_M = 52.520815, 13.409419, 9500.0
KINDS = {"trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "pedestrian"}
D_LAT = HALF_SPAN_M / 111_320.0
D_LON = D_LAT / math.cos(math.radians(CENTRE_LAT))


class Roads(osmium.SimpleHandler):
    def __init__(self) -> None:
        super().__init__()
        self.ways: list[dict] = []

    def way(self, w) -> None:
        tags = w.tags
        if tags.get("highway") not in KINDS or "name" not in tags or tags.get("tunnel") == "yes":
            return
        try:
            geometry = [{"lat": n.location.lat, "lon": n.location.lon} for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        if not any(abs(p["lat"] - CENTRE_LAT) <= D_LAT and abs(p["lon"] - CENTRE_LON) <= D_LON for p in geometry):
            return
        self.ways.append({"type": "way", "id": w.id, "tags": {"name": tags["name"], "highway": tags["highway"]}, "geometry": geometry})


def main() -> None:
    handler = Roads()
    handler.apply_file(sys.argv[1], locations=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"source": Path(sys.argv[1]).name, "elements": handler.ways}))
    print(f"wrote {len(handler.ways)} ways to {OUT}")


if __name__ == "__main__":
    main()
