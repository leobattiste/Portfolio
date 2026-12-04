"""Outline text in Schibsted Grotesk at a given weight, as SVG path data.
Used to draw the favicon so it needs no web font. Run:
  python3 scripts/brand/glyphs.py LB 700
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

text, weight = sys.argv[1], float(sys.argv[2])
font = TTFont("node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2")
font = instantiateVariableFont(font, {"wght": weight})
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
upm = font["head"].unitsPerEm
x, parts = 0, []
for ch in text:
    name = cmap[ord(ch)]
    parts.append((name, x))
    x += glyphs[name].width
# Outline everything into one path, flipped so y goes down like SVG.
pen = SVGPathPen(glyphs)
bounds = BoundsPen(glyphs)
for name, dx in parts:
    glyphs[name].draw(TransformPen(pen, (1, 0, 0, -1, dx, 0)))
    glyphs[name].draw(TransformPen(bounds, (1, 0, 0, -1, dx, 0)))
print(upm, bounds.bounds)
print(pen.getCommands())
