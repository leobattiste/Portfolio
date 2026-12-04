"""Draws the favicon: Leo's initials on an ink tile, with a marigold dot in
the corner like an unread badge (the site is styled as a social app).
Writes src/assets/favicon.svg. Run from the repo root:
  python3 scripts/brand/favicon.py
"""
import subprocess, re
out = subprocess.run(["python3", "scripts/brand/glyphs.py", "LB", "760"], capture_output=True, text=True).stdout.splitlines()
x0, y0, x1, y1 = [float(v) for v in re.findall(r"-?[\d.]+", out[0])[1:]]
path = out[1]
size = 64
scale = 35 / (x1 - x0)          # letters 35 of 64 wide
w, h = (x1 - x0) * scale, (y1 - y0) * scale
tx = (size - w) / 2 - x0 * scale
ty = (size + h) / 2 + 1          # baseline, nudged 1 down to sit optically centred
# Round the outline numbers to keep the file small.
path = re.sub(r"-?\d+\.\d+", lambda m: f"{float(m.group()):.0f}", path)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">
<style>.tile{{fill:#17181c}}.ink{{fill:#fafafb}}@media (prefers-color-scheme:dark){{.tile{{fill:#ecedef}}.ink{{fill:#17181c}}}}</style>
<rect class="tile" width="{size}" height="{size}" rx="16"/>
<path class="ink" transform="translate({tx:.2f} {ty:.2f}) scale({scale:.5f})" d="{path}"/>
<circle cx="51.5" cy="12.5" r="7" fill="#ffc233"/>
</svg>
'''
open("src/assets/favicon.svg", "w").write(svg)
print(len(svg), "bytes")

# The same icon as PNGs: square edges for iOS (it rounds them itself), and an
# .ico for browsers and crawlers that don't take SVG.
from playwright.sync_api import sync_playwright
from PIL import Image
import io
flat = svg.replace(' rx="16"', "")
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 180, "height": 180}, color_scheme="light")
    touch = flat.replace("<svg ", '<svg width="180" height="180" ')
    pg.set_content('<body style="margin:0">' + touch + "</body>")
    pg.screenshot(path="src/assets/apple-touch-icon.png", omit_background=False)
    pg2 = b.new_page(viewport={"width": 256, "height": 256}, color_scheme="light")
    tab = svg.replace("<svg ", '<svg width="256" height="256" ')
    pg2.set_content('<body style="margin:0;background:transparent">' + tab + "</body>")
    big = Image.open(io.BytesIO(pg2.screenshot(omit_background=True)))
    b.close()
big.save("src/assets/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("wrote apple-touch-icon.png and favicon.ico")
