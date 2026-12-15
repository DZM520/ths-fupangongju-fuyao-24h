# -*- coding: utf-8 -*-
"""复算高频页两种排序口径的 TOP20，核对界面差异是否正常。"""
import json, glob, os, re
from collections import defaultdict

REC = r"E:\AI\DeepSeek\fuyao247\data\records"
START, END = "2026-11-02_00-00", "2026-11-09_23-00"
TOP = 20          # 页面顶部「前 20 名」
N = 1             # 「前 N 名次数」里填的 N

def key(fn):
    m = re.search(r"(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})", fn)
    return m.group(1) + "_" + m.group(2) + "-" + m.group(3)

files = []
for p in glob.glob(os.path.join(REC, "2026-11-0[2-9]_*.json")):
    k = key(os.path.basename(p))
    if START <= k <= END:
        files.append((k, p))
files.sort()
print("区间档数:", len(files), "首档:", files[0][0], "末档:", files[-1][0])

stats = defaultdict(lambda: {"cnt": 0, "enterN": 0, "best": 999, "name": "", "ranks": []})
for k, p in files:
    with open(p, encoding="utf-8") as f:
        d = json.load(f)
    seen = set()
    for r in d.get("rows") or []:
        rk = r.get("rank")
        if rk is None or rk > TOP:
            continue
        t = r.get("ticker")
        if not t or t in seen:
            continue
        seen.add(t)
        s = stats[t]
        s["name"] = r.get("name") or t
        s["cnt"] += 1
        s["ranks"].append(rk)
        if rk <= N:
            s["enterN"] += 1
        if rk < s["best"]:
            s["best"] = rk

rows = [dict(ticker=t, **v) for t, v in stats.items()]
print("区间内上榜过的股票数:", len(rows))
print("区间整点数(应有小时数):", len(files))

by_cnt = sorted(rows, key=lambda x: (-x["cnt"], x["best"], -x["enterN"]))[:20]
by_n = sorted(rows, key=lambda x: (-x["enterN"], x["best"], -x["cnt"]))[:20]

def dump(title, lst):
    print("\n== " + title + " ==")
    print(f"{'#':>2} {'名称':<8} {'上榜':>4} {'前1名':>5} {'最好':>4}")
    for i, x in enumerate(lst, 1):
        print(f"{i:>2} {x['name']:<8} {x['cnt']:>4} {x['enterN']:>5} {x['best']:>4}")

dump("按上榜档数", by_cnt)
dump("按前1名档数", by_n)

s1 = {x["name"] for x in by_cnt}
s2 = {x["name"] for x in by_n}
print("\n只出现在「按上榜」:", "、".join(sorted(s1 - s2)) or "无")
print("只出现在「按前1名」:", "、".join(sorted(s2 - s1)) or "无")
print("两个榜单交集数:", len(s1 & s2))

for nm in ["东方海洋", "七彩狼", "日出东方", "红太阳", "兆易创新", "亨通光电", "百洋股份"]:
    for x in rows:
        if x["name"] == nm:
            print(f"  {nm}: 上榜={x['cnt']} 前1名={x['enterN']} 最好=#{x['best']}")