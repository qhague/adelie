#!/usr/bin/env python3
"""Generate Petal Planner PWA icons (a cute pink flower)."""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "icons")
os.makedirs(OUT, exist_ok=True)

HOT_PINK = (255, 95, 162)
LIGHT_PINK = (255, 139, 192)
PETAL = (255, 255, 255)
CENTER = (255, 209, 102)
CENTER_EDGE = (255, 184, 77)


def gradient_bg(size):
    img = Image.new("RGB", (size, size))
    top, bot = LIGHT_PINK, HOT_PINK
    for y in range(size):
        t = y / max(1, size - 1)
        r = int(top[0] + (bot[0] - top[0]) * t)
        g = int(top[1] + (bot[1] - top[1]) * t)
        b = int(top[2] + (bot[2] - top[2]) * t)
        for x in range(size):
            pass
        ImageDraw.Draw(img).line([(0, y), (size, y)], fill=(r, g, b))
    return img.convert("RGBA")


def draw_flower(size, scale=0.60):
    """Draw a white 6-petal flower centered on a transparent layer."""
    base = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cx = cy = size / 2
    # Petal dimensions relative to canvas.
    petal_w = size * scale * 0.42
    petal_h = size * scale * 0.80
    n = 6
    for i in range(n):
        layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        # A petal pointing up from the center.
        bbox = [cx - petal_w / 2, cy - petal_h, cx + petal_w / 2, cy + petal_h * 0.08]
        d.ellipse(bbox, fill=PETAL)
        layer = layer.rotate(i * (360 / n), center=(cx, cy), resample=Image.BICUBIC)
        base = Image.alpha_composite(base, layer)
    # Flower center.
    d = ImageDraw.Draw(base)
    r = size * scale * 0.22
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CENTER, outline=CENTER_EDGE,
              width=max(1, int(size * 0.01)))
    return base


def make(size, maskable=False, apple=False):
    bg = gradient_bg(size)
    # Maskable icons need content inside a safe zone (~80%); shrink the flower.
    scale = 0.52 if maskable else 0.62
    flower = draw_flower(size, scale=scale)
    img = Image.alpha_composite(bg, flower)
    if apple:
        img = img.convert("RGB")  # iOS prefers opaque
    return img


def save(img, name):
    path = os.path.join(OUT, name)
    img.save(path)
    print("wrote", os.path.relpath(path))


# Render large then downscale for crispness.
big = make(1024)
save(big.resize((512, 512), Image.LANCZOS), "icon-512.png")
save(big.resize((192, 192), Image.LANCZOS), "icon-192.png")
save(make(1024, maskable=True).resize((512, 512), Image.LANCZOS), "icon-512-maskable.png")
save(make(1024, apple=True).resize((180, 180), Image.LANCZOS), "apple-touch-icon.png")
save(big.resize((32, 32), Image.LANCZOS), "favicon-32.png")
