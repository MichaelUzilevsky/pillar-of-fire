#!/usr/bin/env python3
"""Build the offline Israel pack: map, terrain, routing, elevation and warning areas.

    python pipeline/build.py --out dist/pack
"""
import argparse
import base64
import datetime
import hashlib
import json
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import dem  # noqa: E402
import osm_layers  # noqa: E402

BBOX = (34.15, 29.40, 35.95, 33.45)  # west, south, east, north
OSM_URL = "https://download.geofabrik.de/asia/israel-and-palestine-latest.osm.pbf"
TERRAIN_URL = "https://download.mapterhorn.com/planet.pmtiles"
FONT_COMMIT = "028c18f713baecad011301ff7a69acc39bcc2ae7"
FONT_URL = ("https://raw.githubusercontent.com/protomaps/basemaps-assets/"
            f"{FONT_COMMIT}/fonts/{{font}}/{{range}}.pbf")
FONTS = ["Noto Sans Regular", "Noto Sans Medium"]


def run(*cmd):
    print("+", " ".join(map(str, cmd)), flush=True)
    subprocess.run([str(c) for c in cmd], check=True)


def tool(name):
    beside_python = Path(sys.executable).parent / name
    found = str(beside_python) if beside_python.exists() else shutil.which(name)
    if not found:
        raise SystemExit(f"Missing tool: {name}")
    return found


def fetch(url, target):
    if not target.exists():
        print("downloading", url, flush=True)
        part = target.with_name(target.name + ".part")
        urllib.request.urlretrieve(url, part)
        part.rename(target)
    return target


def build_map(layer_dir, out):
    args = [tool("tippecanoe"), "-o", out, "--force", "-q", "-Z5", "-z14", "-r1",
            "--no-feature-limit", "--no-tile-size-limit", "--simplification=4",
            "--name=Pillar of Fire Israel map", "--attribution=© OpenStreetMap contributors"]
    for name in [*osm_layers.LAYERS, "contours"]:
        path = layer_dir / f"{name}.geojsonl"
        if path.exists() and path.stat().st_size:
            args += ["-L", f"{name}:{path}"]
    run(*args)


def build_routing(pbf, work, elevation_dir, out_tar):
    """Routing tiles with trail steepness baked in from the elevation tiles."""
    tiles = work / "valhalla_tiles"
    shutil.rmtree(tiles, ignore_errors=True)
    tiles.mkdir(parents=True)
    config = json.loads(subprocess.run(
        [tool("valhalla_build_config"), "--mjolnir-tile-dir", tiles,
         "--mjolnir-tile-extract", out_tar, "--additional-data-elevation", elevation_dir],
        check=True, capture_output=True, text=True).stdout)
    for key in ("admin", "timezone", "landmarks", "traffic_extract"):
        config["mjolnir"].pop(key, None)
    config_path = work / "valhalla.json"
    config_path.write_text(json.dumps(config))
    run(tool("valhalla_build_tiles"), "-c", config_path, pbf)
    out_tar.unlink(missing_ok=True)
    run(tool("valhalla_build_extract"), "-c", config_path, "--overwrite")


def build_fonts(work, out, local=None):
    """All label glyphs in one file; the app unpacks it on the phone."""
    fonts = {}
    for font in FONTS:
        fonts[font] = {}
        for low, high in osm_layers.GLYPH_RANGES:
            for start in range(low // 256 * 256, high + 1, 256):
                name = f"{start}-{start + 255}"
                if local:
                    data = (Path(local) / font / f"{name}.pbf").read_bytes()
                else:
                    cache = work / f"{font}-{name}.pbf".replace(" ", "_")
                    url = FONT_URL.format(font=font.replace(" ", "%20"), range=name)
                    data = fetch(url, cache).read_bytes()
                fonts[font][name] = base64.b64encode(data).decode()
    out.write_text(json.dumps(fonts))


def write_places(layers, out):
    """Water, campsites and shops for the app to list along a route."""
    out.write_text(json.dumps({"type": "FeatureCollection", "features": layers.trip_places},
                              ensure_ascii=False, separators=(",", ":")))


def write_search(layers, out):
    """Places, streams, reserves and trails by name, for the app's search."""
    entries = [{k: v for k, v in e.items() if v is not None} for e in layers.search.values()]
    out.write_text(json.dumps(entries, ensure_ascii=False, separators=(",", ":")))


def check_region(layers, grid):
    """Stop a bad pack from ever reaching a phone."""
    c = layers.counts
    problems = []

    def need(label, value, minimum):
        print(f"  {label}: {value:.0f} (needs at least {minimum})")
        if value < minimum:
            problems.append(f"{label}: {value:.0f}, expected at least {minimum}")

    need("km of colour-marked trail", layers.trail_km, 3000)
    need("springs", c["pois:spring"], 200)
    need("nature reserves", c["reserves"], 100)
    need("firing zones and military areas", c["military"], 20)
    need("towns and villages", c["places"], 500)
    if c["military:broken"]:
        print(f"  WARNING: {c['military:broken']} military areas have broken outlines and are missing")
    for label, lat, lon, km, pick, low, high in [
            ("Mount Meron summit", 32.998, 35.414, 2, np.max, 1170, 1230),
            ("Mount Tabor summit", 32.687, 35.390, 1, np.max, 550, 610),
            ("Dead Sea surface", 31.50, 35.48, 1, np.min, -450, -415)]:
        h = dem.height_near(grid, lat, lon, km, pick)
        print(f"  {label}: {h:.0f} m (expected {low} to {high})")
        if not low <= h <= high:
            problems.append(f"{label}: {h:.0f} m, expected {low} to {high}")
    if problems:
        raise SystemExit("Pack rejected:\n  " + "\n  ".join(problems))


def check_routing(tar, elevation_dir):
    """Masada from the eastern car park: a short, steep, well-mapped trail."""
    import valhalla
    actor = valhalla.Actor(valhalla.get_config(tile_extract=str(tar), tile_dir=""))
    trip = actor.route({
        "locations": [{"lat": 31.3125, "lon": 35.3635}, {"lat": 31.3157, "lon": 35.3540}],
        "costing": "pedestrian",
        "costing_options": {"pedestrian": {"shortest": True, "max_hiking_difficulty": 4}}})["trip"]
    km = trip["summary"]["length"]
    print(f"  Masada test route: {km:.1f} km")
    if not 1 <= km <= 8:
        raise SystemExit(f"Pack rejected: Masada test route is {km:.1f} km")


def write_manifest(out):
    files = []
    for path in sorted(p for p in out.rglob("*") if p.is_file() and p.name != "manifest.json"):
        digest = hashlib.sha256()
        with open(path, "rb") as f:
            while chunk := f.read(1 << 20):
                digest.update(chunk)
        files.append({"path": str(path.relative_to(out)), "asset": path.name,
                      "size": path.stat().st_size, "sha256": digest.hexdigest()})
    manifest = {"format": 1, "region": "israel", "bbox": BBOX,
                "built": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                "attribution": ["© OpenStreetMap contributors",
                                "Terrain: Mapterhorn; produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 "
                                "and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS "
                                "by the European Union and ESA; all rights reserved"],
                "files": files}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    total = sum(f["size"] for f in files)
    for f in files:
        print(f"  {f['size'] / 1e6:8.1f} MB  {f['path']}")
    print(f"  {total / 1e6:8.1f} MB  total")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, default=Path("dist/pack"))
    p.add_argument("--work", type=Path, default=Path("dist/work"))
    a = p.parse_args()
    shutil.rmtree(a.out, ignore_errors=True)
    for d in (a.out, a.work, a.work / "dem", a.work / "layers"):
        d.mkdir(parents=True, exist_ok=True)

    pbf = fetch(OSM_URL, a.work / "israel.osm.pbf")
    dem.download(a.work / "dem")
    grid = dem.mosaic(a.work / "dem")
    layers = osm_layers.extract(pbf, a.work / "layers")
    print("Checking the data")
    check_region(layers, grid)

    dem.write_hgt(grid, a.out / "elevation")
    dem.write_contours(grid, a.work / "layers" / "contours.geojsonl", BBOX)
    build_map(a.work / "layers", a.out / "map.pmtiles")
    (a.out / "areas.geojson").write_text(json.dumps(
        {"type": "FeatureCollection", "features": layers.hazards}, ensure_ascii=False))
    write_places(layers, a.out / "pois.geojson")
    write_search(layers, a.out / "search.json")
    build_routing(pbf, a.work, (a.out / "elevation").resolve(), (a.out / "routing.tar").resolve())
    check_routing(a.out / "routing.tar", a.out / "elevation")
    build_fonts(a.work, a.out / "fonts.json")
    run(tool("pmtiles"), "extract", TERRAIN_URL, a.out / "terrain.pmtiles",
        "--bbox=" + ",".join(map(str, BBOX)), "--maxzoom=12")
    print("Pack contents")
    write_manifest(a.out)


if __name__ == "__main__":
    main()
