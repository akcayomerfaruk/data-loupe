"""Yeni grafiklerin birim testlerinde karşılaştırılan değerleri pandas ile üretir.

frontend/ içinde çalıştırılır:
    node scripts/export-demo.mjs > demo.csv
    python scripts/reference-charts.py demo.csv > src/engine/fixtures/demo-charts.json
"""

import json
import sys

import numpy as np
import pandas as pd

data = pd.read_csv(sys.argv[1], dtype=str, keep_default_na=False)
price = pd.to_numeric(data["Birim Fiyat"])


def fences(values):
    q1, q3 = values.quantile([0.25, 0.75])
    return q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)


def histogram(values, edges):
    return [int(n) for n in np.histogram(values, bins=edges)[0]]


lower, upper = fences(price)
kept = price[(price >= lower) & (price <= upper)]

groups = []
for label, values in price.groupby(data["Ürün Kategorisi"]):
    if len(values) < 4:
        continue
    low, high = fences(values)
    inside = values[(values >= low) & (values <= high)]
    groups.append(
        {
            "label": label,
            "count": len(values),
            "q1": float(values.quantile(0.25)),
            "median": float(values.median()),
            "q3": float(values.quantile(0.75)),
            "lowerWhisker": float(inside.min()),
            "upperWhisker": float(inside.max()),
            "outlierRows": [int(i) for i in values.index[(values < low) | (values > high)]],
        }
    )
groups.sort(key=lambda group: -group["median"])

result = {
    "logarithmic": histogram(price, np.geomspace(price.min(), price.max(), 17)),
    "trimmed": histogram(kept, np.linspace(price.min(), upper, 17)),
    "hidden": len(price) - len(kept),
    "groups": groups,
    "missing": {
        name: [int(n) for n in (data[name].str.strip() == "").groupby(data.index // 50).sum()]
        for name in ["Müşteri Yorumu", "Müşteri Yaşı", "Teslimat Süresi"]
    },
}
sys.stdout.reconfigure(encoding="utf-8", newline="\n")
print(json.dumps(result, ensure_ascii=False, indent=2))
