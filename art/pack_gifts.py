"""รวมเฟรมจาก render_gifts.py เป็นไฟล์ WebP ที่เว็บใช้

    python art/pack_gifts.py <โฟลเดอร์เฟรม> public/gifts
"""
import sys
from pathlib import Path

from PIL import Image

STILL = 192
# ชิ้นเล็กลอยพร้อมกันหลายชิ้น จึงใช้ภาพเล็กเพื่อไม่ให้มือถือกระตุก
LOOP = {
    **dict.fromkeys(["cake", "bear", "ring", "trophy"], 400),
    **dict.fromkeys(["mic", "crown", "rocket", "elephant", "chest", "ufo"], 440),
    "tuktuk": 480,
    **dict.fromkeys(["car", "helicopter", "yacht", "island", "castle", "jet", "throne"], 520),
    # ดาวและวงโคจรเยอะ ไฟล์จึงใหญ่กว่าชิ้นอื่น
    "universe": 450,
}
SMALL_LOOP = 176
FRAME_MS = 66

source, out = map(Path, sys.argv[1:3])
out.mkdir(parents=True, exist_ok=True)
for folder in sorted(p for p in source.iterdir() if p.is_dir()):
    frames = [Image.open(f).convert("RGBA") for f in sorted(folder.glob("*.png"))]
    fit = lambda size: [f.resize((size, size), Image.LANCZOS) for f in frames]
    fit(STILL)[0].save(out / f"{folder.name}.webp", quality=86, method=6)
    loop = fit(LOOP.get(folder.name, SMALL_LOOP))
    loop[0].save(out / f"{folder.name}-loop.webp", save_all=True, append_images=loop[1:], duration=FRAME_MS, loop=0, quality=72, method=6)
