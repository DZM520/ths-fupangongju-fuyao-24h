# -*- coding: utf-8 -*-
"""对照：把「上榜」按 (A) 只数前20 vs (B) 数整张100名榜，看哪个跟界面一致"""
import json, glob, os, re
from collections import defaultdict

REC = r"E:\AI\DeepSeek\fuyao247\data\records"
START, END = "2026-11-02_00-00", "2026-11-09_23-00"
TOP, N = 20, 1

def key(fn):
    m = re.search(r"(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})", fn)
    return f"{m.group(1)}_{m.group(2)}-{m.group(3)}"

files = sorted((key(os.path.basename(p)), p) for p in glob.glob(os.path.join(REC, "2026-11-0[2-9]_*.json")))
files = [(k, p) for k, p in files if START <= k <= END]

A = defaultdict(lambda: {"c20": 0, "call": 0, "n1": 0, "best": 999, "name": ""})
for k, p in files:
    d = json.load(open(p, encoding="utf-8"))
    seen = set()
    for r in d.get("rows") or []:
        t, rk = r.get("ticker"), r.get("rank")
        if not t or t in seen or rk is None:
            continue
        seen.add(t)
        s = A[t]; s["name"] = r.get("name") or t
        s["call"] += 1
        if rk <= TOP:
            s["c20"] += 1
        if rk <= N:
            s["n1"] += 1
        if rk < s["best"]:
            s["best"] = rk

rows = [dict(ticker=t, **v) for t, v in A.items()]
by_all = sorted(rows, key=lambda x: (-x["call"], x["best"], -x["n1"]))[:20]
by_20 = sorted(rows, key=lambda x: (-x["c20"], x["best"], -x["n1"]))[:20]

def show(title, lst, keyname):
    print("\n== " + title + " ==")
    for i, x in enumerate(lst, 1):
        print(f"{i:>2} {x['name']:<8} {keyname}={x[keyname]:>4} 前1名={x['n1']:>3} 最好=#{x['best']}")

show("按整张100名榜的出现档数（= 现在界面「按上榜」）", by_all, "call")
show("只数进前20的档数（= 界面顶部写的「前20名」该有的口径）", by_20, "c20")

print("\n界面实际顺序：东方海洋 澳洋健康 中际旭创 长鑫科技 阳光照明 襄阳轴承 冰山冷热 海洋王 九阳股份 新华传媒 皇台酒业 东山精密 宇树科技 大业股份 青岛食品 新易盛 金安国纪 百洋股份 兆易创新 亨通光电")
print("A(前100) 顺序：", " ".join(x["name"] for x in by_all))
print("B(前20)  顺序：", " ".join(x["name"] for x in by_20))
print("\n区间档数:", len(files), " 上榜过的股票总数:", len(rows))