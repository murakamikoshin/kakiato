"""バッジ用に、必要な文字だけをフォントからSVGパスとして書き出す。
フォントは Noto Serif CJK JP（SIL Open Font License）。
使い方: python3 scripts/extract-glyphs.py > src/lib/badge-glyphs.ts
"""
import json
from fontTools.ttLib import TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

CHARS = "カキアト執筆記録手書いた字の0123456789,見つかりませんで"

def load(path):
    for f in TTCollection(path).fonts:
        if "JP" in f["name"].getDebugName(1):
            return f
    raise SystemExit("JP font not found")

def extract(path):
    font = load(path)
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    upm = font["head"].unitsPerEm
    out = {}
    for ch in CHARS:
        name = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        # y軸を反転し、ベースラインを0にする（1em = 1000）
        gs[name].draw(TransformPen(pen, (1000 / upm, 0, 0, -1000 / upm, 0, 0)))
        out[ch] = {"d": pen.getCommands(), "w": round(gs[name].width * 1000 / upm)}
    return out

fonts = {
    "serif": extract("/usr/share/fonts/opentype/noto/NotoSerifCJK-SemiBold.ttc"),
    "serifBold": extract("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"),
}
print("// 自動生成：scripts/extract-glyphs.py（Noto Serif CJK JP, SIL OFL 1.1）")
print("export const GLYPHS: Record<\"serif\" | \"serifBold\", Record<string, { d: string; w: number }>> = " + json.dumps(fonts, ensure_ascii=False) + ";")
