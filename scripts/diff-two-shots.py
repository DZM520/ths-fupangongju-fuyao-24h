from PIL import Image, ImageChops
import sys

a = Image.open(r"C:\Users\m\AppData\Local\Doubao\User Data\ClipboardTemp\dbb55679-7379-4034-9998-a70ec5876be0.png").convert("RGB")
b = Image.open(r"E:\AppStoreDownload\PixelPerch\data\clipboard\images\3.png").convert("RGB")
print("A", a.size, "B", b.size)

# 统一到 A 的尺寸，避免 1px 差异导致整张错位
b2 = b.resize(a.size, Image.LANCZOS)
diff = ImageChops.difference(a, b2)
bbox = diff.getbbox()
print("diff bbox:", bbox)

# 按 100px 网格统计差异强度，找差异集中在哪
import numpy as np
arr = np.asarray(diff).astype(int).sum(axis=2)
print("max diff:", arr.max(), "mean:", round(arr.mean(), 3))
rows = np.where(arr.max(axis=1) > 60)[0]
cols = np.where(arr.max(axis=0) > 60)[0]
if len(rows):
    print("差异行范围:", rows.min(), "-", rows.max())
if len(cols):
    print("差异列范围:", cols.min(), "-", cols.max())

# 输出差异最集中的几个区块
h, w = arr.shape
cell = 40
hot = []
for y in range(0, h, cell):
    for x in range(0, w, cell):
        block = arr[y:y+cell, x:x+cell]
        if block.size and block.max() > 80:
            hot.append((int(block.sum()), x, y, int(block.max())))
hot.sort(reverse=True)
print("热点区块数:", len(hot))
for s, x, y, m in hot[:12]:
    print(f"  x={x} y={y} sum={s} max={m}")