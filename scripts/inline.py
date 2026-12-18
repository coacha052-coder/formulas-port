#!/usr/bin/env python3
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
FONTS = ROOT / "fonts"
css = (ROOT / "src" / "styles.css").read_text(encoding="utf-8")

MIME = {".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf"}
def find_font():
    places = [FONTS, ROOT / "font", ROOT / "src", ROOT]
    found = []
    for place in places:
        if not place.exists():
            continue
        pattern = "**/*" if place in (FONTS, ROOT / "font") else "*"
        found += [f for f in place.glob(pattern) if f.suffix.lower() in MIME and "node_modules" not in f.parts]
    if not found:
        return None
    def rank(f):
        n = f.stem.lower()
        return (
            "mox" not in n,
            not any(w in n for w in ("regular", "medium", "variable")),
            any(w in n for w in ("italic", "thin", "light", "black")),
            list(MIME).index(f.suffix.lower()),
            n,
        )
    return sorted(found, key=rank)[0]

font = find_font()
if font:
    data = base64.b64encode(font.read_bytes()).decode()
    face = (
        '@font-face {\n  font-family: "GC Mox";\n'
        f'  src: url("data:{MIME[font.suffix.lower()]};base64,{data}");\n'
        "  font-weight: 100 900;\n  font-display: swap;\n}\n\n"
    )
    css = face + css
    print(f"font: {font.name}")
else:
    print("font: NONE FOUND. Put the .ttf or .otf file in the fonts folder next to src, then build again.")

for page, bundle in [("index.html", "main.js"), ("admin.html", "admin.js")]:
    html = (ROOT / page).read_text(encoding="utf-8")
    js = (DIST / bundle).read_text(encoding="utf-8")
    js = js.replace("</script", "<\\/script")
    html = html.replace('<link rel="stylesheet" href="./styles.css">', f"<style>\n{css}</style>")
    html = html.replace(f'<script type="module" src="./{bundle}"></script>', f'<script type="module">\n{js}</script>')
    out = DIST / page
    out.write_text(html, encoding="utf-8")
    (ROOT / "public").mkdir(exist_ok=True)
    (ROOT / "public" / page).write_text(html, encoding="utf-8")
    (DIST / bundle).unlink()
    print(f"built {out.relative_to(ROOT)} and public/{page} ({out.stat().st_size / 1024:.1f} KB)")
