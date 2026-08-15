"""Generate the home-screen icons.

Pure standard library - no Pillow, no build tooling, in keeping with the rest
of the project. Writes RGB PNGs by hand: signature, IHDR, zlib-compressed
scanlines, IEND.

Run from the project root:

    python tools/make_icons.py

Outputs icons/icon-192.png, icons/icon-512.png and icons/apple-touch-icon.png.
Only needs re-running if the mark changes.
"""
import os
import struct
import zlib

BG = (4, 16, 28)          # --bg, the app's near-black navy
ACCENT = (63, 157, 245)   # --accent
BRIGHT = (142, 203, 255)  # --accent-bright

# Pointy-top hexagon, the same silhouette as the rank badge on the Status screen.
HEX = [(0.5, 0.0), (1.0, 0.25), (1.0, 0.75), (0.5, 1.0), (0.0, 0.75), (0.0, 0.25)]


def scaled_hex(cx, cy, half_w, half_h, factor):
    return [
        (cx + (px - 0.5) * 2 * half_w * factor,
         cy + (py - 0.5) * 2 * half_h * factor)
        for px, py in HEX
    ]


def inside(poly, x, y):
    """Even-odd ray cast."""
    hit = False
    n = len(poly)
    for i in range(n):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % n]
        if (y0 > y) != (y1 > y):
            t = (y - y0) / (y1 - y0)
            if x < x0 + t * (x1 - x0):
                hit = not hit
    return hit


def render(size):
    # The mark sits inside a safe area so a maskable icon can be cropped to a
    # circle without clipping it.
    cx = cy = size / 2.0
    half = size * 0.30
    outer = scaled_hex(cx, cy, half, half * 1.12, 1.0)
    inner = scaled_hex(cx, cy, half, half * 1.12, 0.80)
    core = scaled_hex(cx, cy, half, half * 1.12, 0.40)

    rows = bytearray()
    for y in range(size):
        rows.append(0)  # filter type: none
        py = y + 0.5
        for x in range(size):
            px = x + 0.5
            if inside(core, px, py):
                colour = BRIGHT
            elif inside(inner, px, py):
                colour = BG
            elif inside(outer, px, py):
                colour = ACCENT
            else:
                colour = BG
            rows.extend(colour)
    return bytes(rows)


def chunk(tag, data):
    body = tag + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)


def write_png(path, size):
    raw = render(size)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as handle:
        handle.write(png)
    return len(png)


if __name__ == "__main__":
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(here, "icons")
    os.makedirs(out, exist_ok=True)
    for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
        written = write_png(os.path.join(out, name), size)
        print("%-22s %4dpx  %6d bytes" % (name, size, written))
