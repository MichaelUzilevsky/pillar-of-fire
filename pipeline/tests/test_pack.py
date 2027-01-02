"""Builds a whole pack from a small made-up landscape: one cone-shaped hill, three trails."""
import gzip
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
import osmium
import pytest
from osmium.osm.mutable import Node, Relation, Way

sys.path.insert(0, str(Path(__file__).parents[1]))
import build  # noqa: E402
import dem  # noqa: E402
import osm_layers  # noqa: E402

TOP = (31.50, 35.50)  # lat, lon of the hill, 500 m high, 3 km radius


def hill(lat, lon):
    d = math.hypot((lat - TOP[0]) * 111.2, (lon - TOP[1]) * 94.8)
    return max(0, 500 * (1 - d / 3))


def write_osm(path):
    w = osmium.SimpleWriter(str(path), overwrite=True)
    nodes, ways, ids = [], [], iter(range(1, 10**6))

    def line(points):
        refs = []
        for lat, lon in points:
            i = next(ids)
            nodes.append(Node(id=i, location=(lon, lat)))
            refs.append(i)
        return refs

    summit = next(ids)
    nodes.append(Node(id=summit, location=(TOP[1], TOP[0]),
                      tags={"natural": "peak", "name": "פסגה 🏔", "name:en": "Summit", "ele": "500"}))
    direct = line([(31.46 + i * 0.004, 35.50) for i in range(10)]) + [summit]
    ways.append(Way(id=1, nodes=direct, tags={"highway": "path", "colour": "red", "sac_scale": "mountain_hiking"}))
    east = [summit] + line([(31.50, 35.504 + i * 0.004) for i in range(10)])
    ways.append(Way(id=2, nodes=east, tags={"highway": "track"}))
    road = [direct[0]] + line([(31.46, 35.504 + i * 0.004) for i in range(10)]) + \
        line([(31.47 + i * 0.01, 35.540) for i in range(3)]) + [east[-1]]
    ways.append(Way(id=3, nodes=road, tags={"highway": "residential", "name": "הדרך"}))
    nodes.append(Node(id=next(ids), location=(35.51, 31.51), tags={"natural": "spring", "name": "עין בדיקה"}))
    nodes.append(Node(id=next(ids), location=(35.53, 31.46), tags={"place": "village", "name": "כפר"}))
    nodes.append(Node(id=next(ids), location=(35.52, 31.49), tags={"natural": "valley", "name": "קניון בדיקה"}))
    nodes.append(Node(id=next(ids), location=(35.52, 31.47), tags={"historic": "archaeological_site", "name": "חורבה"}))
    wadi = line([(31.455, 35.51), (31.455, 35.52)])
    ways.append(Way(id=6, nodes=wadi, tags={"waterway": "wadi", "name": "נחל בדיקה"}))
    zone = line([(31.485, 35.495), (31.485, 35.505), (31.49, 35.505), (31.49, 35.495)])
    ways.append(Way(id=4, nodes=zone + zone[:1], tags={"landuse": "military", "military": "danger_area", "name": "שטח אש 1"}))
    park = line([(31.45, 35.49), (31.45, 35.55), (31.52, 35.55), (31.52, 35.49)])
    ways.append(Way(id=5, nodes=park + park[:1], tags={"leisure": "nature_reserve", "name": "שמורה"}))
    for n in sorted(nodes, key=lambda n: n.id):
        w.add_node(n)
    for way in sorted(ways, key=lambda w: w.id):
        w.add_way(way)
    w.add_relation(Relation(id=1, members=[("w", 2, "")], tags={
        "type": "route", "route": "hiking", "network": "nwn", "name": "שביל ישראל",
        "osmc:symbol": "blue:white:blue_stripe"}))
    w.close()


@pytest.fixture(scope="module")
def pack(tmp_path_factory):
    root = tmp_path_factory.mktemp("pack")
    out, work = root / "out", root / "work"
    for d in (out, work / "layers"):
        d.mkdir(parents=True)
    saved = dem.LATS, dem.LONS
    dem.LATS, dem.LONS = range(31, 32), range(35, 36)
    rows, cols = np.mgrid[0:dem.N + 1, 0:dem.N + 1]
    lat, lon = 32 - rows / dem.N, 35 + cols / dem.N
    d = np.hypot((lat - TOP[0]) * 111.2, (lon - TOP[1]) * 94.8)
    grid = np.maximum(0, 500 * (1 - d / 3)).astype(np.float32)
    write_osm(work / "test.osm.pbf")
    layers = osm_layers.extract(work / "test.osm.pbf", work / "layers")
    dem.write_hgt(grid, out / "elevation")
    contours = dem.write_contours(grid, work / "layers" / "contours.geojsonl", (35.4, 31.4, 35.6, 31.6))
    build.build_map(work / "layers", out / "map.pmtiles")
    (out / "areas.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": layers.hazards}))
    build.write_places(layers, out / "pois.geojson")
    build.write_search(layers, out / "search.json")
    build.build_routing(work / "test.osm.pbf", work, out / "elevation", out / "routing.tar")
    build.write_manifest(out)
    dem.LATS, dem.LONS = saved
    return {"out": out, "layers": layers, "grid": grid, "contours": contours, "work": work}


def features(pack, layer):
    return [json.loads(x) for x in open(pack["work"] / "layers" / f"{layer}.geojsonl")]


def test_trail_colours_from_way_and_from_route(pack):
    trails = {f["properties"]["colour"]: f["properties"] for f in features(pack, "trails")}
    assert set(trails) == {"red", "blue"}
    assert trails["blue"]["national"] == 1 and trails["blue"]["name"] == "שביל ישראל"


def test_labels_only_use_characters_in_the_fonts(pack):
    peak = next(f for f in features(pack, "pois") if f["properties"]["class"] == "peak")
    assert peak["properties"]["name"] == "פסגה"
    assert peak["properties"]["ele"] == 500


def test_warning_areas(pack):
    areas = json.loads((pack["out"] / "areas.geojson").read_text())["features"]
    assert {a["properties"]["kind"] for a in areas} == {"firing_zone", "reserve"}


def test_places_for_the_app(pack):
    found = json.loads((pack["out"] / "pois.geojson").read_text())["features"]
    # The peak is on the map but is not something to plan around.
    assert [(f["properties"]["class"], f["properties"]["name"]) for f in found] == [("spring", "עין בדיקה")]


def test_search_finds_what_hikers_name(pack):
    found = json.loads((pack["out"] / "search.json").read_text())
    assert {(e["name"], e["kind"]) for e in found} == {
        ("פסגה", "peak"), ("כפר", "town"), ("קניון בדיקה", "valley"), ("חורבה", "site"),
        ("נחל בדיקה", "stream"), ("שמורה", "reserve"), ("שביל ישראל", "trail")}
    # Springs and campsites are searched from the places file, so listing them here would show them twice.
    assert all(len(e["point"]) == 2 for e in found)


def test_contours_sit_at_their_height(pack):
    assert pack["contours"] > 10
    for f in features(pack, "contours"):
        lon, lat = f["geometry"]["coordinates"][0]
        assert abs(hill(lat, lon) - f["properties"]["ele"]) < 8


def test_height_tile_is_the_right_way_up(pack):
    data = gzip.open(pack["out"] / "elevation/N31/N31E035.hgt.gz").read()
    tile = np.frombuffer(data, ">i2").reshape(3601, 3601)
    assert tile[1800, 1800] == 500
    assert abs(tile[round((32 - 31.48) * 3600), 1800] - hill(31.48, 35.5)) <= 1


def test_map_has_every_layer(pack):
    decoded = subprocess.run([build.tool("tippecanoe-decode"), str(pack["out"] / "map.pmtiles")],
                             check=True, capture_output=True, text=True).stdout
    meta = json.loads(json.loads(decoded)["properties"]["json"])
    layers = {layer["id"] for layer in meta["vector_layers"]}
    assert layers >= {"trails", "roads", "contours", "military", "reserves", "pois", "places"}


def phone_actor(pack):
    """The phone's own router settings, pointed at this pack the way the app does it."""
    import valhalla
    config = json.loads((Path(__file__).parents[2] / "modules/valhalla/router/default.json").read_text())
    config["mjolnir"]["tile_extract"] = str(pack["out"] / "routing.tar")
    config["additional_data"]["elevation"] = str(pack["out"] / "elevation")
    # The phone runs Valhalla 3.9.2, which reads this section; 3.9.1 here refuses it.
    config["service_limits"].pop("tile", None)
    return valhalla.Actor(config)


def test_routing_and_heights_with_the_phones_settings(pack):
    actor = phone_actor(pack)
    request = {"locations": [{"lat": 31.46, "lon": 35.50}, {"lat": 31.50, "lon": 35.50}],
               "costing": "pedestrian", "costing_options": {"pedestrian": {"shortest": True, "max_hiking_difficulty": 3}}}
    trip = actor.route(request)["trip"]
    assert trip["summary"]["length"] == pytest.approx(4.45, abs=0.05)
    heights = actor.height({"shape": [{"lat": 31.50, "lon": 35.50}, {"lat": 31.48, "lon": 35.50}]})["height"]
    assert heights[0] == pytest.approx(500, abs=3)
    assert heights[1] == pytest.approx(hill(31.48, 35.5), abs=3)


def test_difficulty_limit_avoids_the_harder_trail(pack):
    actor = phone_actor(pack)
    trip = actor.route({
        "locations": [{"lat": 31.46, "lon": 35.50}, {"lat": 31.50, "lon": 35.505}],
        "costing": "pedestrian",
        "costing_options": {"pedestrian": {"shortest": True, "max_hiking_difficulty": 1}}})["trip"]
    assert trip["summary"]["length"] > 8  # round by road and track


def test_manifest_lists_every_file(pack):
    manifest = json.loads((pack["out"] / "manifest.json").read_text())
    assert {f["path"] for f in manifest["files"]} == {
        "map.pmtiles", "routing.tar", "areas.geojson", "pois.geojson", "search.json", "elevation/N31/N31E035.hgt.gz"}
    assert all(len(f["sha256"]) == 64 for f in manifest["files"])


def test_bad_data_is_rejected(pack):
    with pytest.raises(SystemExit, match="Pack rejected"):
        # A full-size, empty grid with this tiny map: far too few trails, no mountains.
        build.check_region(pack["layers"], np.zeros((5 * 3600 + 1, 2 * 3600 + 1), np.int16))
