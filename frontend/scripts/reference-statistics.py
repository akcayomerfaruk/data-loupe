"""Birim testlerinin karşılaştırdığı istatistikleri pandas ile üretir.

frontend/ içinde çalıştırılır:
    node scripts/export-demo.mjs > demo.csv
    python scripts/reference-statistics.py demo.csv > src/engine/fixtures/demo-statistics.json
"""

import json
import sys

import pandas as pd

data = pd.read_csv(sys.argv[1], dtype=str, keep_default_na=False)
columns = {}
for name in ["Müşteri Yaşı", "Ürün Adedi", "Birim Fiyat", "İndirim Oranı (%)", "Toplam Tutar", "Teslimat Süresi"]:
    values = pd.to_numeric(data[name][data[name] != ""])
    q1, median, q3 = values.quantile([0.25, 0.5, 0.75])
    iqr = q3 - q1
    outliers = (values < q1 - 1.5 * iqr) | (values > q3 + 1.5 * iqr)
    columns[name] = {
        "present": int(values.count()),
        "missing": int((data[name] == "").sum()),
        "unique": int(values.nunique()),
        "min": float(values.min()),
        "max": float(values.max()),
        "mean": float(values.mean()),
        "standardDeviation": float(values.std()),
        "skewness": float(values.skew()),
        "q1": float(q1),
        "median": float(median),
        "q3": float(q3),
        "outliers": int(outliers.sum()) if iqr > 0 else 0,
    }

result = {
    "rows": len(data),
    "duplicateRows": int(data.duplicated().sum()),
    "missingCells": int((data == "").sum().sum()),
    "columns": columns,
}
sys.stdout.reconfigure(encoding="utf-8", newline="\n")
print(json.dumps(result, ensure_ascii=False, indent=2))
