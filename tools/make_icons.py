#!/usr/bin/env python3
"""Draw the colon-glyph home-screen icons. No image library required."""

import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "icons"
ACCENT = (0x7C, 0x2F, 0x2A, 255)
CREAM = (0xFB, 0xF6, 0xEE, 255)


def blend(base, color, cover):
    if cover <= 0:
        return base
    if cover >= 1:
        return color
    return tuple(round(base[i] + (color[i] - base[i]) * cover) for i in range(4))


def cover_circle(px, py, cx, cy, radius):
    hit = 0
    for sy in (0.125, 0.375, 0.625, 0.875):
        for sx in (0.125, 0.375, 0.625, 0.875):
            dx = px + sx - cx
            dy = py + sy - cy
            if dx * dx + dy * dy <= radius * radius:
                hit += 1
    return hit / 16


def draw(size):
    dot = size * 0.105
    cx = size / 2
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            upper = cover_circle(x, y, cx, size * 0.36, dot)
            lower = cover_circle(x, y, cx, size * 0.64, dot)
            row.extend(blend(ACCENT, CREAM, max(upper, lower)))
        rows.append(bytes(row))
    return rows


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def png(size, rows):
    raw = b"".join(b"\x00" + row for row in rows)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
        path = OUT / name
        path.write_bytes(png(size, draw(size)))
        print(path.name, path.stat().st_size)


if __name__ == "__main__":
    main()
