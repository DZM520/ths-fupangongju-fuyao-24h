# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-23 · 全站调字号错位 + 区块拖拽修复，不升版本）

- **版本**：13.8.3 / versionCode 130803（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.3`；本轮**不改版本号、不重打 APK/EXE、不重传 Release**。
- **本轮：全站字号缩放错位 + 区块拖拽只能放大/自己跑**（根因与细节见 `.agents\pitfalls.md` #122）。
  - 字号根因：非笔记页仍用 `document.body.style.zoom=fs`，1440×900 在 1.25 档文档被撑成 1440×1125、bar/shell 宽 1394；笔记页虽只局部缩放但全站方案不统一。
  - 字号修法：`shared-theme-ui.js` 新增 `applyFontScale(fs)`，按 CSSOM/inline `font-size` 基准重写（含 `var(--fn-fs*)`、动态样式监听、`window.FuyaoApplyFontScale`）；切换瞬间 `html.fn-font-scaling *{transition:none!important}` 防止导航字体过渡拖慢布局；`shared-settings.js` 与 4 个页面内联 `apply()` 不再写 zoom；`unified.css` 删除 notes 专属 zoom 中和/局部 zoom。
  - 拖拽根因：`block-drag.js` 原行最小 90px 大于操作区自然 62px（向下拖大后再拖回被 clamp 弹大），列最小逻辑 ≥ 重扫阈值导致缩到 240 以下丢分组；字号变化后未释放行高度锁，保存极小比例后重载 `.main` 798 > `.shell` 793.7。
  - 拖拽修法：行最小 40px、列最小 160px、`MIN_COL_PANE_W=100`、行 pane 加 `data-fn-split-pane` 豁免 58px 阈值、grid 列 `min-width:0!important`、按下配对最小尺寸防反向弹大；字号变化 `lastFontSize` 释放行锁，行高度锁保留两位小数；24h 侧栏窄宽度下日期/头部自动换行不裁切管理按钮。
  - 验证（本机 8790 安装版 + 无头 Edge CDP，1440×900）：
    - 7 页 × 字号 0.88/1.12/1.25：全部 `doc=1440×900`、bar/wrap `1320@x55.5`、无横向溢出、无 body zoom。
    - 保存 6% 行比例 + 字号 1.25 重载：`.main=793.6875` 与 `.shell=793.6875` 完全一致、底 882；设置面板实点 18px 后 150ms `.main=793.6875`、handles=2、doc 1440×900。
    - 拖拽：操作区 -30px 从 62→39.1（可缩小到最小 40），+60→122.2，浮签平滑 8%→6%→5%，doc 1440×900；侧栏 -120px 缩到 160px 后 cols 分组与 2 个 handle 仍保留；保存比例 `0.0517/0.9483` 正常写入。
    - 手机 390×844：dashboard/notes 在 1 与 1.25 档 doc=390 无横向溢出。
    - 静态页 `docs/index.html` 经本地静态服务 1.25 档：doc 1440×900、bar/shell 1320 居中、handles=2。
  - 已同步：`public\pages\*.js` 由 `node _build-pages.js` 重生成；本机安装版 `public` 已复制更新文件；`docs\{unified.css,shared-theme-ui.js,block-drag.js}` 与 `share-site\ios\*.html`/`docs\*.html` 旧 zoom 行已改。
  - `scripts\check-repo.ps1` 第 26 节已改写为全站 font-size 方案 + 拖拽下限/行锁释放断言；`scripts\check-all.ps1` 通过（check-version 13.8.3/130803、check-repo 29/29、check-docs 6/6，退出 0）。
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