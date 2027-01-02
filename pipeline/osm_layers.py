"""Turn an OpenStreetMap extract into the map's layers (one GeoJSON-per-line file each)."""
import json
from collections import defaultdict
from pathlib import Path

import osmium
from shapely import wkb
from shapely.geometry import mapping

LAYERS = ["land", "water", "waterway", "reserves", "military", "roads", "trails",
          "buildings", "places", "pois"]

# The pack ships only these glyph ranges. A label using any other character would make
# the map wait for a font file that isn't on the phone, so such characters are dropped.
GLYPH_RANGES = [(0, 511), (1280, 1791), (8192, 8447), (64256, 64511)]

TRAIL_COLOURS = {"red", "blue", "green", "black", "orange", "purple", "yellow", "brown"}
LONG_NETWORKS = {"iwn", "nwn", "rwn"}

LAND = {
    ("landuse", "forest"): "forest", ("natural", "wood"): "forest",
    ("natural", "scrub"): "scrub", ("natural", "heath"): "scrub",
    ("landuse", "orchard"): "orchard", ("landuse", "vineyard"): "orchard",
    ("landuse", "farmland"): "farmland", ("landuse", "meadow"): "farmland",
    ("landuse", "residential"): "built", ("landuse", "industrial"): "built",
    ("landuse", "commercial"): "built", ("landuse", "retail"): "built",
    ("natural", "sand"): "sand", ("natural", "beach"): "sand",
    ("natural", "bare_rock"): "rock", ("natural", "scree"): "rock",
}
# class -> first zoom it appears at
ROADS = {
    "motorway": 5, "trunk": 6, "primary": 7, "secondary": 9, "tertiary": 10,
    "unclassified": 11, "residential": 12, "living_street": 13, "service": 13, "road": 13,
    "track": 11, "path": 12, "footway": 13, "pedestrian": 13, "steps": 13, "cycleway": 13,
    "bridleway": 12,
}
POIS = {
    ("natural", "spring"): ("spring", 11), ("amenity", "drinking_water"): ("drinking_water", 12),
    ("man_made", "water_tap"): ("water_tap", 13), ("man_made", "water_well"): ("well", 12),
    ("man_made", "cistern"): ("cistern", 13),
    ("tourism", "camp_site"): ("camp_site", 11), ("tourism", "viewpoint"): ("viewpoint", 12),
    ("amenity", "shelter"): ("shelter", 13), ("tourism", "picnic_site"): ("picnic_site", 13),
    ("natural", "peak"): ("peak", 10), ("natural", "cave_entrance"): ("cave", 13),
    ("waterway", "waterfall"): ("waterfall", 12),
    ("shop", "supermarket"): ("shop", 13), ("shop", "convenience"): ("shop", 13),
    ("amenity", "parking"): ("parking", 14), ("highway", "bus_stop"): ("bus_stop", 14),
    ("amenity", "hospital"): ("hospital", 12), ("amenity", "clinic"): ("clinic", 13),
}
# What the app lists beside a route. It reads these from their own file, not from the map tiles.
TRIP_CLASSES = {"spring", "drinking_water", "water_tap", "well", "cistern",
                "camp_site", "shelter", "viewpoint", "shop", "picnic_site"}
TRIP_PROPS = ("class", "name", "name_en", "drinkable", "intermittent", "seasonal")
PLACES = {"city": 5, "town": 8, "village": 10, "suburb": 12, "hamlet": 11, "locality": 13}


# Named things a hiker searches for that no other file lists. Springs and campsites are in TRIP_CLASSES.
SEARCH_POIS = {"peak", "cave", "waterfall"}
HISTORIC = {"archaeological_site", "ruins", "castle", "fort", "monument"}


def search_kind(tags):
    """The search kind of a valley or historic site, or None."""
    if tags.get("natural") == "valley":
        return "valley"
    if tags.get("historic") in HISTORIC:
        return "site"
    return None


def clean(text):
    if not text:
        return None
    kept = "".join(c for c in text if any(a <= ord(c) <= b for a, b in GLYPH_RANGES))
    return " ".join(kept.split()) or None


def names(tags):
    out = {}
    local = clean(tags.get("name:he") or tags.get("name"))
    english = clean(tags.get("name:en"))
    if local or english:
        out["name"] = local or english
        out["name_en"] = english or local
    return out


def trail_colour(tags):
    """The painted trail colour, from `colour` or from osmc:symbol (waycolour:background:...)."""
    colour = (tags.get("colour") or "").strip().lower()
    if colour in TRAIL_COLOURS:
        return colour
    symbol = (tags.get("osmc:symbol") or "").strip().lower()
    if symbol:
        for part in symbol.replace("_", ":").split(":"):
            if part in TRAIL_COLOURS:
                return part
    return None


def second_stripe(tags, colour):
    """The other painted colour of a two-colour marking, such as the Israel Trail's blue."""
    parts = (tags.get("osmc:symbol") or "").strip().lower().split(":")
    for part in parts[2:]:
        stripe = part.removesuffix("_stripe")
        if part.endswith("_stripe") and stripe in TRAIL_COLOURS and stripe != colour:
            return stripe
    return None


def trail_props(painted, routes):
    """One path's markings and names. A long-distance two-colour marking leads; the local one is kept."""
    long = next((r for r in routes if r["network"] in LONG_NETWORKS), None)
    marked = long if long and long["colour2"] else None
    local = painted or next((r["colour"] for r in routes if r is not marked and r["colour"]), None)
    colour = marked["colour"] if marked else local
    ordered = sorted((r for r in routes if r.get("name")), key=lambda r: r["network"] not in LONG_NETWORKS)
    named = list({r["name"]: r for r in ordered}.values())[:2]
    return {
        "colour": colour or "other",
        "colour2": marked["colour2"] if marked else None,
        "also": local if marked and local != colour else None,
        "national": 1 if long else None,
        "name": " · ".join(r["name"] for r in named) or None,
        "name_en": " · ".join(r["name_en"] for r in named) or None,
    }


def military_kind(tags):
    """Areas a hiker must check before entering. None when the area isn't one."""
    if tags.get("military") in ("danger_area", "range", "training_area"):
        return "firing_zone"
    if tags.get("landuse") == "military" or tags.get("military") in ("base", "barracks"):
        return "military"
    if tags.get("hazard") == "minefield" or tags.get("military") == "minefield":
        return "minefield"
    return None


def is_reserve(tags):
    return (tags.get("leisure") == "nature_reserve"
            or tags.get("boundary") in ("national_park", "protected_area"))


class RouteRelations(osmium.SimpleHandler):
    """First pass: which ways belong to a marked hiking route."""

    def __init__(self):
        super().__init__()
        self.by_way = defaultdict(list)

    def relation(self, r):
        if r.tags.get("type") == "route" and r.tags.get("route") in ("hiking", "foot"):
            colour = trail_colour(r.tags)
            info = {"colour": colour, "colour2": second_stripe(r.tags, colour),
                    "network": r.tags.get("network"), **names(r.tags)}
            for m in r.members:
                if m.type == "w":
                    self.by_way[m.ref].append(info)


class Layers(osmium.SimpleHandler):
    def __init__(self, routes, out_dir):
        super().__init__()
        self.routes = routes
        self.geo = osmium.geom.WKBFactory()
        self.files = {n: open(Path(out_dir) / f"{n}.geojsonl", "w") for n in LAYERS}
        self.hazards = []
        self.trip_places = []
        self.search = {}
        self.counts = defaultdict(int)
        self.trail_km = 0.0
        self.skipped_areas = 0

    def close(self):
        for f in self.files.values():
            f.close()

    def emit(self, layer, geometry, props, minzoom):
        props = {k: v for k, v in props.items() if v is not None}
        self.files[layer].write(json.dumps({
            "type": "Feature", "geometry": geometry, "properties": props,
            "tippecanoe": {"minzoom": minzoom}}, ensure_ascii=False) + "\n")
        self.counts[layer] += 1
        if "class" in props:
            self.counts[f"{layer}:{props['class']}"] += 1

    def index(self, kind, props, lon, lat):
        """Remembers a named thing for the app's search."""
        name = props.get("name")
        if not name:
            return
        # A trail or stream is many ways under one name: list it once. Points may share a name far apart.
        where = None if kind in ("trail", "stream") else (round(lon, 1), round(lat, 1))
        self.search.setdefault((name, kind, where), {
            "name": name, "name_en": props.get("name_en"), "kind": kind, "point": [round(lon, 5), round(lat, 5)]})

    def point(self, tags, lon, lat):
        geometry = {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]}
        for (key, value), (cls, zoom) in POIS.items():
            if tags.get(key) == value:
                ele = tags.get("ele", "")
                try:
                    ele = round(float(ele))
                except ValueError:
                    ele = None
                props = {
                    "class": cls, "ele": ele, "seasonal": tags.get("seasonal"),
                    "intermittent": tags.get("intermittent"),
                    "drinkable": tags.get("drinking_water"), **names(tags)}
                self.emit("pois", geometry, props, zoom)
                if cls in SEARCH_POIS:
                    self.index(cls, props, lon, lat)
                if cls in TRIP_CLASSES:
                    kept = {k: props[k] for k in TRIP_PROPS if props.get(k) is not None}
                    self.trip_places.append({"type": "Feature", "geometry": geometry, "properties": kept})
                break

    def node(self, n):
        if not len(n.tags) or not n.location.valid():
            return
        self.point(n.tags, n.location.lon, n.location.lat)
        if kind := search_kind(n.tags):
            self.index(kind, names(n.tags), n.location.lon, n.location.lat)
        place = n.tags.get("place")
        if place in PLACES and n.tags.get("name"):
            self.index("town", names(n.tags), n.location.lon, n.location.lat)
            self.emit("places", {"type": "Point", "coordinates":
                                 [round(n.location.lon, 6), round(n.location.lat, 6)]},
                      {"class": place, **names(n.tags)}, PLACES[place])

    def way(self, w):
        highway, waterway = w.tags.get("highway"), w.tags.get("waterway")
        kind = search_kind(w.tags)
        if highway not in ROADS and waterway not in ("river", "stream", "wadi", "canal") and not kind:
            return
        try:
            line = wkb.loads(self.geo.create_linestring(w), hex=True)
        except (RuntimeError, osmium.InvalidLocationError):
            return
        geometry = mapping(line)
        # A closed way with a historic tag is an area, and is indexed there.
        if kind and not w.is_closed():
            self.index(kind, names(w.tags), *line.coords[len(line.coords) // 2])
        if waterway in ("river", "stream", "wadi"):
            self.index("stream", names(w.tags), *line.coords[len(line.coords) // 2])
        if waterway:
            dry = waterway == "wadi" or w.tags.get("intermittent") == "yes"
            self.emit("waterway", geometry, {
                "class": "dry" if dry else "flowing", **names(w.tags)},
                9 if waterway == "river" else 12)
        if highway in ROADS:
            self.emit("roads", geometry, {
                "class": highway, "sac": w.tags.get("sac_scale"), **names(w.tags)}, ROADS[highway])
            routes = self.routes.get(w.id, [])
            painted = trail_colour(w.tags)
            if painted or routes:
                props = trail_props(painted, routes)
                self.emit("trails", geometry, props, 8 if props["national"] else 10)
                self.index("trail", props, *line.coords[0])
                if props["colour"] != "other":
                    self.trail_km += osmium.geom.haversine_distance(w.nodes) / 1000

    def area(self, a):
        tags = a.tags
        land = next((c for (k, v), c in LAND.items() if tags.get(k) == v), None)
        water = tags.get("natural") == "water" or tags.get("landuse") == "reservoir"
        mil, reserve = military_kind(tags), is_reserve(tags)
        building = "building" in tags
        poi = any(tags.get(k) == v for k, v in POIS)
        kind = search_kind(tags) or ("reserve" if reserve else None)
        if not (land or water or mil or reserve or building or poi or kind):
            return
        try:
            shape = wkb.loads(self.geo.create_multipolygon(a), hex=True)
        except RuntimeError:
            self.skipped_areas += 1
            if mil:  # never lose a firing zone silently
                self.counts["military:broken"] += 1
            return
        if poi:
            p = shape.representative_point()
            self.point(tags, p.x, p.y)
        if kind and tags.get("name"):
            centre = shape.representative_point()
            self.index(kind, names(tags), centre.x, centre.y)
        geometry = mapping(shape)
        if mil or reserve:
            small = shape.simplify(0.0001)  # about 10 m
            kind = mil or "reserve"
            self.hazards.append({"type": "Feature", "geometry": mapping(small),
                                 "properties": {"kind": kind, **names(tags)}})
        if mil:
            self.emit("military", geometry, {"class": mil, **names(tags)}, 8)
        if reserve:
            self.emit("reserves", geometry, {"class": "reserve", **names(tags)}, 8)
        if water:
            self.emit("water", geometry, {"class": "water", **names(tags)}, 6)
        elif land:
            self.emit("land", geometry, {"class": land}, 8 if land != "orchard" else 11)
        if building:
            self.emit("buildings", geometry, {}, 14)


def extract(pbf, out_dir):
    routes = RouteRelations()
    routes.apply_file(str(pbf))
    layers = Layers(routes.by_way, out_dir)
    layers.apply_file(str(pbf), locations=True)
    layers.close()
    return layers
