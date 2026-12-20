#!/usr/bin/env python3
"""Where the open water is, so no shot asks anyone to stand in the Spree.

The viewshed (build_viewshed.py) knows buildings and ground. Open water has the best view of the
tower there is, so it called the rivers and lakes "visible" and the planner listed shots from the
middle of them. This writes the cells of the tower viewshed's grid that are water, in the same
packed form (1 water, 0 not); src/lib/viewshed.ts applyWater takes them out when it loads.

A 5 m cell is water when any part of it is, so a spot in a dry cell is dry to the metre. The
exception is a bridge one may walk on: a cell is dry when a walkable deck covers all its water.
A footbridge narrower than a cell is therefore not offered.

Water: OpenStreetMap natural=water, waterway=riverbank and waterway=dock areas (not covered or in
a tunnel). Bridges: highway ways with a bridge tag that are open on foot, as wide as their width
tag says or WIDTH_M, filled out to their man_made=bridge outline. ODbL 1.0.

    python scripts/build_water.py            # reads public/viewshed/fernsehturm.json for the grid

The downloads are kept in data/water; delete them to fetch anew. Needs numpy and shapely.
"""
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "viewshed"
CACHE = ROOT / "data" / "water"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
QUERIES = {
    "water": 'way["natural"="water"];relation["natural"="water"];'
    'way["waterway"~"^(riverbank|dock)$"];relation["waterway"~"^(riverbank|dock)$"];',
    "bridges": 'way["highway"]["bridge"]["bridge"!="no"];way["man_made"="bridge"];relation["man_made"="bridge"];',
}
CELL_M = 5.0
# Deck widths where OSM gives none, metres: on the narrow side, so that no spot hangs over the rail.
WIDTH_M = {
    "primary": 10, "secondary": 9, "tertiary": 7, "residential": 6, "unclassified": 6, "living_street": 6,
    "pedestrian": 5, "service": 3.5, "track": 3, "footway": 2.5, "path": 2, "cycleway": 2.5, "steps": 2,
}  # fmt: skip
# How far past a way its bridge's outline is taken to be walkable: the pavement beside the road.
PAVEMENT_M = 4.0
ON_FOOT = {"yes", "designated", "permissive"}


def fetch(name, box):
    path = CACHE / f"{name}.json"
    if path.exists():
        return json.loads(path.read_text())["elements"]
    query = f"[out:json][timeout:170][bbox:{box}];({QUERIES[name]});out geom;"
    for attempt in range(8):
        url = OVERPASS[attempt % len(OVERPASS)]
        try:
            body = urllib.parse.urlencode({"data": query}).encode()
            request = urllib.request.Request(url, data=body, headers={"User-Agent": "urban-eclipse-build"})
            data = json.loads(urllib.request.urlopen(request, timeout=200).read())
            # A query that ran out of time or memory still answers 200, with a remark and a part.
            if data.get("remark") or not data["elements"]:
                raise ValueError(data.get("remark", "no elements"))
            CACHE.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data))
            return data["elements"]
        except Exception as err:  # any failure means try the next server
            print(url, "failed:", err, flush=True)
            time.sleep(8)
    raise SystemExit(f"could not download {name}")


def walkable(tags):
    foot, kind = tags.get("foot"), tags["highway"].removesuffix("_link")
    if kind not in WIDTH_M or tags.get("motorroad") == "yes":
        return False
    if foot in ON_FOOT:
        return True
    return foot is None and kind != "cycleway" and tags.get("access") not in {"no", "private"}


def metres(text):
    try:
        return float(str(text).replace("m", "").replace(",", ".").strip())
    except ValueError:
        return None


def main():
    header = json.loads((OUT / "fernsehturm.json").read_text())
    width, height = header["width"], header["height"]

    # Everything below is in cells of the grid: x east, y north, one cell 5 m both ways.
    def xy(points):
        return [((p["lon"] - header["lonMin"]) / header["dLon"], (p["lat"] - header["latMin"]) / header["dLat"]) for p in points]

    def area(element):
        if element["type"] == "way":
            ring = xy(element["geometry"])
            return Polygon(ring).buffer(0) if len(ring) > 3 and ring[0] == ring[-1] else Polygon()
        # A relation's rings may be in pieces, and a river's run on past the box: "out geom" gives
        # the members whole, so every ring closes.
        rings = {"outer": [], "inner": []}
        for m in element["members"]:
            if m["type"] == "way" and len(m.get("geometry", [])) > 1:
                rings["inner" if m["role"] == "inner" else "outer"].append(LineString(xy(m["geometry"])))
        faces = {role: unary_union(list(polygonize(unary_union(lines)))) if lines else Polygon() for role, lines in rings.items()}
        if rings["outer"] and faces["outer"].is_empty:
            print("ring does not close, left out:", element["id"], element["tags"].get("name"))
        return faces["outer"].difference(faces["inner"])

    margin = 200 / 111_320
    lat0, lon0 = header["latMin"], header["lonMin"]
    box = f"{lat0 - margin:.4f},{lon0 - 2 * margin:.4f},{lat0 + height * header['dLat'] + margin:.4f},{lon0 + width * header['dLon'] + 2 * margin:.4f}"

    def underground(tags):
        return tags.get("tunnel", "no") != "no" or tags.get("covered") == "yes"

    water = unary_union([area(e) for e in fetch("water", box) if not underground(e["tags"])])
    roads, pavements, outlines = [], [], []
    for e in fetch("bridges", box):
        tags = e["tags"]
        if tags.get("man_made") == "bridge":
            outlines.append(area(e))
        if "highway" in tags and e["type"] == "way" and walkable(tags):
            half = (metres(tags.get("width")) or WIDTH_M[tags["highway"].removesuffix("_link")]) / 2
            way = LineString(xy(e["geometry"]))
            roads.append(way.buffer(half / CELL_M, cap_style="flat"))
            pavements.append(way.buffer((half + PAVEMENT_M) / CELL_M, cap_style="flat"))
    decks = unary_union(roads).union(unary_union(pavements).intersection(unary_union(outlines)))
    wet = water.difference(decks)

    cells = np.zeros((height, width), dtype=np.uint8)
    for part in shapely.get_parts(wet):
        x0, y0, x1, y1 = part.bounds
        cols = np.arange(max(0, math.floor(x0)), min(width, math.floor(x1) + 1))
        if not len(cols):
            continue
        shapely.prepare(part)
        for row in range(max(0, math.floor(y0)), min(height, math.floor(y1) + 1)):
            cells[row, cols] |= shapely.intersects(part, shapely.box(cols, row, cols + 1, row + 1))

    packed = bytearray()
    flat = cells.ravel()
    edges = np.concatenate([[0], np.nonzero(np.diff(flat))[0] + 1, [flat.size]])
    for a, b in zip(edges[:-1], edges[1:]):
        length = int(b - a)
        while length > 0:
            run = min(length, 64)
            packed.append(int(flat[a]) << 6 | (run - 1))
            length -= run
    (OUT / "water.bin").write_bytes(packed)
    print(f"{len(packed)} bytes; water {cells.mean():.2%} of the grid, {len(roads)} walkable bridge ways")


if __name__ == "__main__":
    main()
