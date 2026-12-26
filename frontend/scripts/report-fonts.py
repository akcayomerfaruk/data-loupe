"""Rapor PDF'inin yazı tiplerini Manrope'un web dosyalarından üretir.

PDF kütüphanesi yalnızca tek dosyalı, sabit kalınlıkta TTF okur. Web dosyaları ise alfabelere
bölünmüştür ve kalınlığı değişkendir.

Kurulum: pip install fonttools brotli
Çalıştırma (frontend/ içinde): python scripts/report-fonts.py
"""

import tempfile
from pathlib import Path

from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

source = Path("node_modules/@fontsource-variable/manrope/files")
target = Path("src/features/report/fonts")
alphabets = ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "vietnamese"]

for name, weight in {"regular": 400, "bold": 700}.items():
    with tempfile.TemporaryDirectory() as folder:
        parts = []
        for alphabet in alphabets:
            font = TTFont(source / f"manrope-{alphabet}-wght-normal.woff2")
            font = instantiateVariableFont(font, {"wght": weight})
            font.flavor = None
            for table in ("GSUB", "GPOS", "GDEF", "STAT"):
                if table in font:
                    del font[table]
            parts.append(str(Path(folder) / f"{alphabet}.ttf"))
            font.save(parts[-1])
        merged = Merger().merge(parts)
        merged.save(target / f"manrope-{name}.ttf")
        print(name, (target / f"manrope-{name}.ttf").stat().st_size, len(merged.getBestCmap()))
