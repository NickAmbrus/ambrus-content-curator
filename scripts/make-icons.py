#!/usr/bin/env python3
"""Draws the app icons with no image library: a short list that ends with a dot."""
import os, struct, zlib

GREEN = (0x2F, 0x5D, 0x50)
CREAM = (0xF7, 0xF6, 0xF3)

def png(path, size, pixel):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            row += bytes(pixel(x, y))
        rows.append(bytes(row))
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(data)

def rounded(u, v, x0, y0, x1, y1, r):
    """Is point (u, v) inside a rounded rectangle? All values are fractions of the icon."""
    if not (x0 <= u <= x1 and y0 <= v <= y1):
        return False
    cx = min(max(u, x0 + r), x1 - r)
    cy = min(max(v, y0 + r), y1 - r)
    return (u - cx) ** 2 + (v - cy) ** 2 <= r * r

def glyph(u, v, scale=1.0):
    """Three bars of decreasing length and a final dot, centred, sized by `scale`."""
    u = (u - 0.5) / scale + 0.5
    v = (v - 0.5) / scale + 0.5
    bars = [(0.25, 0.26, 0.75), (0.25, 0.42, 0.65), (0.25, 0.58, 0.52)]
    for x0, y0, x1 in bars:
        if rounded(u, v, x0, y0, x1, y0 + 0.085, 0.042):
            return True
    return (u - 0.292) ** 2 + (v - 0.782) ** 2 <= 0.046 ** 2

def make(path, size, corner, scale, fg=CREAM, bg=GREEN, transparent_bg=False):
    ss = 3  # supersampling for smooth edges
    def pixel(x, y):
        inside = on = 0
        for sy in range(ss):
            for sx in range(ss):
                u = (x + (sx + 0.5) / ss) / size
                v = (y + (sy + 0.5) / ss) / size
                if corner == 0 or rounded(u, v, 0, 0, 1, 1, corner):
                    inside += 1
                    if glyph(u, v, scale):
                        on += 1
        n = ss * ss
        if transparent_bg:
            return (fg[0], fg[1], fg[2], round(255 * on / n))
        if inside == 0:
            return (0, 0, 0, 0)
        mix = on / inside
        rgb = [round(bg[i] * (1 - mix) + fg[i] * mix) for i in range(3)]
        return (rgb[0], rgb[1], rgb[2], round(255 * inside / n))
    png(path, size, pixel)

root = os.path.join(os.path.dirname(__file__), "..")
make(os.path.join(root, "public/icons/icon-192.png"), 192, 0.22, 1.0)
make(os.path.join(root, "public/icons/icon-512.png"), 512, 0.22, 1.0)
make(os.path.join(root, "public/icons/icon-maskable-512.png"), 512, 0, 0.72)
make(os.path.join(root, "public/icons/badge-96.png"), 96, 0, 1.15, fg=(255, 255, 255), transparent_bg=True)
make(os.path.join(root, "src/app/apple-icon.png"), 180, 0, 0.9)
make(os.path.join(root, "src/app/icon.png"), 64, 0.22, 1.0)
print("icons written")
