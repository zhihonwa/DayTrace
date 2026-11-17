"""DayTrace — 无依赖生成 PWA PNG 图标（与 favicon.svg 同一视觉规范）。

用法：python scripts/gen_icons.py
输出：public/icon-192.png、public/icon-512.png（2x 超采样抗锯齿）
"""
import math
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public'
C0 = (0x12, 0xA5, 0x94)  # 松石
C1 = (0x8F, 0xD1, 0x4F)  # 青柠
C2 = (0xF2, 0xA0, 0x3D)  # 琥珀
INK = (0x0B, 0x2B, 0x25)  # 曲线墨色


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def grad(t):
    t = min(1.0, max(0.0, t))
    return lerp(C0, C1, t / 0.55) if t < 0.55 else lerp(C1, C2, (t - 0.55) / 0.45)


def bezier(p0, p1, p2, p3, n=300):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0]
        y = u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


# "M10 32 c4.5 0 5.5-16 10-16 s5.5 12 10 12 s4-6 8-6"
CURVE = (
    bezier((10, 32), (14.5, 32), (15.5, 16), (20, 16))
    + bezier((20, 16), (24.5, 16), (25.5, 28), (30, 28))
    + bezier((30, 28), (34.5, 28), (34, 22), (38, 22))
)


def in_rounded_rect(x, y):
    if x < 2 or x > 46 or y < 2 or y > 46:
        return False
    cx = min(max(x, 16), 32)
    cy = min(max(y, 16), 32)
    return (x - cx) ** 2 + (y - cy) ** 2 <= 14**2


def render(size):
    ss = 2  # 超采样倍数
    W = size * ss
    scale = W / 48

    mask = bytearray(W * W)

    def stamp(cx, cy, r):
        px, py, pr = cx * scale, cy * scale, r * scale
        x0, x1 = max(0, int(px - pr - 1)), min(W - 1, int(px + pr + 1))
        y0, y1 = max(0, int(py - pr - 1)), min(W - 1, int(py + pr + 1))
        for yy in range(y0, y1 + 1):
            dy = yy + 0.5 - py
            row = yy * W
            for xx in range(x0, x1 + 1):
                if (xx + 0.5 - px) ** 2 + dy * dy <= pr * pr:
                    mask[row + xx] = 1

    for x, y in CURVE:
        stamp(x, y, 1.6)  # stroke-width 3.2 / 2，linecap round
    stamp(34, 28, 3.4)  # 终点圆点

    rows = []
    for yy in range(W):
        row = bytearray(b'\x00' + bytes(W * 4))
        gy = (yy + 0.5) / scale
        for xx in range(W):
            gx = (xx + 0.5) / scale
            if not in_rounded_rect(gx, gy):
                continue
            r, g, b = grad((gx - gy + 48) / 96)
            if mask[yy * W + xx]:
                r = round(r * 0.08 + INK[0] * 0.92)
                g = round(g * 0.08 + INK[1] * 0.92)
                b = round(b * 0.08 + INK[2] * 0.92)
            o = 1 + xx * 4
            row[o], row[o + 1], row[o + 2], row[o + 3] = r, g, b, 255
        rows.append(bytes(row))

    # 超采样 box downsample
    out = bytearray()
    for y in range(size):
        r0, r1 = rows[y * ss], rows[y * ss + 1]
        out.append(0)
        for x in range(size):
            for ch in range(4):
                a = r0[1 + x * ss * 4 + ch] + r0[1 + (x * ss + 1) * 4 + ch]
                b_ = r1[1 + x * ss * 4 + ch] + r1[1 + (x * ss + 1) * 4 + ch]
                out.append((a + b_) // 4)
    return encode_png(size, size, bytes(out))


def encode_png(w, h, raw):
    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body))

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', ihdr)
        + chunk(b'IDAT', zlib.compress(raw, 9))
        + chunk(b'IEND', b'')
    )


for px in (192, 512):
    (OUT / f'icon-{px}.png').write_bytes(render(px))
    print(f'icon-{px}.png OK')