"""Draws the water and camp symbols into assets/map/. Run after changing a shape: python3 scripts/make-map-icons.py"""
import math
import struct
import zlib
from pathlib import Path

POINTS, SCALE, SAMPLES = 28, 3, 4
SIZE = POINTS * SCALE
COBALT, WHITE, OLIVE, DARK = (25, 113, 194), (250, 249, 244), (79, 104, 20), (33, 37, 18)


def circle(cx, cy, r):
    return lambda x, y: math.hypot(x - cx, y - cy) <= r


def droplet(cx, cy, r, tip):
    """A circle with straight sides running up to a point."""
    top = cy - tip
    angle = math.asin(r / tip)
    side_y = cy - r * math.sin(angle)

    def inside(x, y):
        if math.hypot(x - cx, y - cy) <= r:
            return True
        return top <= y <= side_y and abs(x - cx) <= (y - top) * math.tan(angle)

    return inside


def segment(ax, ay, bx, by, width):
    def inside(x, y):
        t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
        return math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= width / 2

    return inside


def dashed_ring(cx, cy, r, width, dashes):
    def inside(x, y):
        turn = (math.atan2(y - cy, x - cx) / math.tau) % 1
        return abs(math.hypot(x - cx, y - cy) - r) <= width / 2 and (turn * dashes) % 1 < 0.6

    return inside


def triangle(a, b, c):
    def side(p, q, x, y):
        return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])

    def inside(x, y):
        signs = [side(a, b, x, y), side(b, c, x, y), side(c, a, x, y)]
        return all(v >= 0 for v in signs) or all(v <= 0 for v in signs)

    return inside


def question(colour):
    return [
        (segment(11.6, 13.2, 12.6, 11.8, 2), colour), (segment(12.6, 11.8, 15.2, 11.7, 2), colour),
        (segment(15.2, 11.7, 16.4, 13.4, 2), colour), (segment(16.4, 13.4, 14, 16.2, 2), colour),
        (segment(14, 16.2, 14, 17.4, 2), colour), (circle(14, 20.4, 1.3), colour),
    ]


# Layers are painted in order, in a 28 x 28 point square.
ICONS = {
    "water-sure": [(droplet(14, 16.5, 10, 15.5), WHITE), (droplet(14, 16.5, 8.2, 13), COBALT)],
    "water-unverified": [
        (circle(14, 14, 13), WHITE), (dashed_ring(14, 14, 12.4, 1.4, 12), COBALT),
        (droplet(14, 16, 8.6, 12.6), COBALT), (droplet(14, 16, 6.9, 10.4), WHITE), *question(COBALT),
    ],
    "water-checked": [
        (droplet(13, 16.5, 10, 15.5), WHITE), (droplet(13, 16.5, 8.2, 13), COBALT),
        (segment(9.2, 17, 12, 19.8, 2.2), WHITE), (segment(12, 19.8, 17, 13.8, 2.2), WHITE),
        (circle(22, 7, 5), WHITE), (circle(22, 7, 3.6), OLIVE),
    ],
    "camp": [
        (circle(14, 14, 13), WHITE), (circle(14, 14, 11.5), OLIVE),
        (triangle((14, 6.5), (5.8, 20), (22.2, 20)), WHITE), (triangle((14, 13), (11, 20), (17, 20)), DARK),
    ],
}


def render(layers):
    rows = []
    for py in range(SIZE):
        row = bytearray([0])
        for px in range(SIZE):
            total, covered = [0, 0, 0], 0
            for sy in range(SAMPLES):
                for sx in range(SAMPLES):
                    x = (px + (sx + 0.5) / SAMPLES) / SCALE
                    y = (py + (sy + 0.5) / SAMPLES) / SCALE
                    colour = next((c for shape, c in reversed(layers) if shape(x, y)), None)
                    if colour:
                        covered += 1
                        total = [t + c for t, c in zip(total, colour)]
            row += bytes([round(t / covered) if covered else 0 for t in total])
            row.append(round(255 * covered / SAMPLES ** 2))
        rows.append(bytes(row))
    return b"".join(rows)


def png(data):
    def chunk(tag, body):
        return struct.pack(">I", len(body)) + tag + body + struct.pack(">I", zlib.crc32(tag + body))

    head = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(data, 9)) + chunk(b"IEND", b"")


out = Path(__file__).resolve().parent.parent / "assets" / "map"
out.mkdir(parents=True, exist_ok=True)
for name, layers in ICONS.items():
    (out / f"{name}@{SCALE}x.png").write_bytes(png(render(layers)))
