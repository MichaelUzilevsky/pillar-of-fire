"""Terrain: Copernicus 30 m heights -> router elevation tiles and contour lines."""
import gzip
import json
import urllib.error
import urllib.request
from pathlib import Path

import contourpy
import numpy as np
import tifffile

LATS, LONS = range(29, 34), range(34, 36)
N = 3600  # samples per degree
SEA_ONLY = {(33, 34)}
URL = ("https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM/"
       "Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM.tif")


def download(folder):
    for lat in LATS:
        for lon in LONS:
            target = Path(folder) / f"N{lat}E{lon:03d}.tif"
            if target.exists() or (lat, lon) in SEA_ONLY:
                continue
            part = target.with_suffix(".part")
            urllib.request.urlretrieve(URL.format(lat=lat, lon=lon), part)
            part.rename(target)


def mosaic(folder):
    """One height grid for the region. Row 0 = north edge, sample [0, 0] = north-west corner."""
    rows, cols = len(LATS) * N, len(LONS) * N
    grid = np.zeros((rows + 1, cols + 1), dtype=np.float32)
    for lat in LATS:
        for lon in LONS:
            path = Path(folder) / f"N{lat}E{lon:03d}.tif"
            if not path.exists():
                if (lat, lon) in SEA_ONLY:
                    continue
                raise SystemExit(f"Missing terrain tile {path.name}")
            tile = tifffile.imread(path)
            if tile.shape != (N, N):
                raise SystemExit(f"{path.name}: expected {N}x{N}, got {tile.shape}")
            r = (max(LATS) - lat) * N
            c = (lon - min(LONS)) * N
            grid[r:r + N, c:c + N] = tile
    # The last row and column belong to tiles outside the region: repeat the edge.
    grid[-1, :] = grid[-2, :]
    grid[:, -1] = grid[:, -2]
    return grid


def height_near(grid, lat, lon, radius_km, pick):
    """Highest or lowest height within radius_km, used to sanity-check the grid."""
    r = round((max(LATS) + 1 - lat) * N)
    c = round((lon - min(LONS)) * N)
    d = max(1, round(radius_km / 111 * N))
    window = grid[max(0, r - d):r + d + 1, max(0, c - d):c + d + 1]
    return float(pick(window))


def write_hgt(grid, folder):
    """Valhalla's layout: N31/N31E035.hgt.gz, big-endian 16-bit, 3601 x 3601."""
    written = []
    for lat in LATS:
        for lon in LONS:
            r, c = (max(LATS) - lat) * N, (lon - min(LONS)) * N
            tile = np.rint(grid[r:r + N + 1, c:c + N + 1]).astype(">i2")
            path = Path(folder) / f"N{lat}" / f"N{lat}E{lon:03d}.hgt.gz"
            path.parent.mkdir(parents=True, exist_ok=True)
            with open(path, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as f:
                f.write(tile.tobytes())
            written.append(path)
    return written


def smooth(tile):
    """3 x 3 average: takes the 30 m noise out of contour lines."""
    p = np.pad(tile, 1, mode="edge")
    return sum(p[1 + dy:p.shape[0] - 1 + dy, 1 + dx:p.shape[1] - 1 + dx]
               for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9


def write_contours(grid, path, bbox, interval=20, index=100, block=900):
    west, south, east, north = bbox
    count = 0
    with open(path, "w") as out:
        for r in range(0, grid.shape[0] - 1, block):
            for c in range(0, grid.shape[1] - 1, block):
                top, left = max(LATS) + 1 - r / N, min(LONS) + c / N
                if (top < south or top - block / N > north
                        or left > east or left + block / N < west):
                    continue
                tile = smooth(grid[r:r + block + 1, c:c + block + 1])
                low, high = float(tile.min()), float(tile.max())
                generator = contourpy.contour_generator(z=tile)
                first = int(np.ceil(low / interval)) * interval
                for level in range(first, int(high) + 1, interval):
                    # Tiny offset: flat areas sitting exactly on a level (the sea) draw nothing.
                    for line in generator.lines(level + 0.01):
                        if len(line) < 8:
                            continue
                        coords = [[round(left + x / N, 5), round(top - y / N, 5)] for x, y in line]
                        out.write(json.dumps({
                            "type": "Feature",
                            "geometry": {"type": "LineString", "coordinates": coords},
                            "properties": {"ele": level, "index": 1 if level % index == 0 else 0},
                            "tippecanoe": {"minzoom": 11 if level % index == 0 else 13}}) + "\n")
                        count += 1
    return count
