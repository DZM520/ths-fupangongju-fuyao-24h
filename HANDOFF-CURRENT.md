# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-23 · 笔记页调字号错位修复，不升版本）

- **版本**：13.8.3 / versionCode 130803（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.3`；本轮**不改版本号、不重打 APK/EXE、不重传 Release**。
- **本轮：笔记页字号缩放错位 + 本地标签压按钮**（根因见 `.agents\pitfalls.md` #122）。
  - 根因①：全站字号缩放用 `document.body.style.zoom = fs`，笔记页的 `100vh`、`1320px` 网格、媒体查询随 body 一起放大/缩小；1440×900 在 16/18px 档 `.layout` 变成约 1396×956、文档高 1080，12px 档缩成 1188 居中。
  - 根因②：本地/离线模式显示「本地」小标签时，`.panel-head` 不换行且 `.ph-title` 可压缩，标签溢出压住「＋ 新建」。
  - 修法：只在笔记页生效，`public\unified.css` 对 `html[data-fn-page="notes"] body` 中和 `zoom:1 !important`；`--font-scale` 改驱动 `.list-panel > *` 与 `.doc-panel > .content` 单独缩放，外框/导航/网格不动。`public\notes.html` 的 `.panel-head` 加 `flex-wrap:wrap;row-gap:8px`、`.ph-title` 不压缩、`.ph-actions` 右对齐并整行换行。其他页原有 body zoom 行为不变。
  - 验证（本机 8790 安装版 + 无头 Edge CDP）：
    - 1440×900，伪造「本地」标签 + `fontSize` 0.88/1/1.12/1.25：`.layout` 始终 `x55.5 y90.3 w1320 h795.8 bottom886`，文档 1440×900，无横向溢出；标签与新建按钮重叠面积全部为 0；头部按字号 45.7→83.3→93.2→104.1 自动增高。
    - 真实点击设置面板「18px」：`--font-scale=1.25`、`bodyComputedZoom=1`、`.layout` 保持 `[55.5,90.3,1320,795.8]`、文档高 900。
    - 390×844 / 360×740 四档：无横向溢出，头部重叠面积 0；编辑态 1.25 下 `.editor` 在面板底内、无溢出。
    - SPA 实测：`dashboard.html` 设 1.25 后点导航「笔记」，父页 `data-fn-page=notes`、body zoom 归 1，iframe 内缩放生效，布局对齐无裁切。
  - 已同步：`public\pages\*.js` 由 `node _build-pages.js` 重生成；`docs\unified.css` 与 `public\unified.css` 同哈希；本机安装版 `E:\AppStoreDownload\聚焦\public` 已复制 `unified.css`、`notes.html`、`pages\*.js`。
  - `scripts\check-repo.ps1` 新增第 26 节静态校验；`scripts\check-all.ps1` 通过（check-version 13.8.3/130803、check-repo 29/29、check-docs 6/6，退出 0）。

## 上一轮：详细《使用说明》（v13.8.3，不升版本）

- 单一内容源：`public\manual.html`（约 65 KB，自包含 CSS/JS），10 章：安装前准备 / Windows & 安卓安装 / 首次启动 / 页面地图 / PC 版与手机端区别 / K 线与复盘长图 / 设置面板 / 数据备份与同步 / 常见问题 / 速查与声明。
- `#platforms`「PC 版和手机端有什么不同」：可用页面（PC 完整七页 / 安卓导航只有 24h 首页）、数据与抓取独立、后台运行、操作方式、电脑端专属工具；补充手机浏览器连电脑服务说明。
- 三阶段入口：安装前 `docs\manual\index.html`（下载页 / README 链接）+ 安装中 `dist-exe\install.cmd` 打印地址 + 安装后 `dashboard.html` / `shared-settings.js`「关于与更新 → 使用说明」与 `server.js` `/manual/` 路由；离线读安装目录内副本。
- 笔记页说明按普通用户全新安装真实行为写：自动落到本地模式，列表 0 条 +「本地」标签 +「暂无笔记」，右侧「选一条笔记查看正文」；可新建纯文本/HTML，保存到 `data\notes-local.json`，支持查看/编辑/复制全文/删除，**没有图片上传按钮**。
- 线上 Pages `/manual/` 已更新；`docs\manual\index.html` 与 `public\manual.html` 同哈希；按用户要求 13.8.3 安装包内嵌的离线说明仍是旧版 9 章，下次出包自动带入。

## 当前版本产物（13.8.3）

- APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,904,576 B，sha256 `5acce2c7d189be454da169708ba7d703e3f28203d2f3477e5745574e5bf55670`。
- EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1383-shell.exe`，35,295,232 B（33.5 MB），sha256 `872462b279716afcfcc470f546eced88b6d3a8b9c78d7e11883bad8becad8042`。
- GitHub Release `v13.8.3` 已上传 `FuyaoHotLocal.apk` / `FuyaoHotSetupCN.exe`，为 `latest`；`docs\download\version.js` 已同步版本/日期/大小与 SHA。本轮未重打包，产物不变。
- 本机正式服务：`http://127.0.0.1:8790`（安装版目录 `E:\AppStoreDownload\聚焦`，改 repo `public` 后须复制到安装版 `public` 才对线上生效）。

## 遗留 / 注意

- 13.8.2 遗留项仍有效：桌面右侧黑线已修（#118）、`setup.sed`/`install.cmd` GBK 与打包校验（#120）、云端保留 APK/EXE（#119）。
- 本机网络到 `api.github.com` 偶发连接重置，Contents/Release API 失败时重试即可。
- 笔记页本地模式是正常的降级路径：作者机器因运行原子笔记/存在 NoteSync.db 会直接看到自己的笔记；普通用户全新安装看到的是本地空列表，不需要安装原子笔记。
- 13.8.3 安装包内嵌离线说明仍是 9 章旧版，在线 Pages 与安装目录内 `manual.html` 已是最新 10 章；下次出包自动带入。

## 下一步建议

1. 发版按 `.agents\release.md`：改 `public\version.js` → `node _build-pages.js` → `python scripts\build-pages.py` → `_sync-assets.ps1` → `android\build-local.ps1` → 更新 `apkSha/apkSize` → `dist-exe\build-setup.ps1` → `scripts\sync-app.ps1 -Restart` → `publish.ps1 -SkipBuild -SkipSync` → 推送 docs/源码 → `check-all.ps1`。
2. 使用说明内容改动只改 `public\manual.html`，随后跑 `build-pages.py` 并同步 `docs\manual\` 与安装版；不要另写一份正文。
3. 笔记页若要给普通用户更好的首次体验，可考虑下轮弱化「诊断」并新增一条示例笔记（当前未改）。