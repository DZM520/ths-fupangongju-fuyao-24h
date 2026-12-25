# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-25 · v13.8.8，托盘恢复 / 开屏 / 字号 / 历史公告）

- **版本**：13.8.8 / versionCode 130808（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.8`。`notes`：修复桌面托盘恢复偶发空白与手机开屏卡顿；字号扩充到 7 档；新增历史公告回看。
- **13.8.8 产物与发布**：
  - GitHub Release `v13.8.8` 为 `latest`，两资产已上传：`FuyaoHotLocal.apk` 1,670,210 B / sha256 `1016b14ce1921c12a657fea3650c879e11154518f6889e37be952cd655ea9a1a`；`FuyaoHotSetupCN.exe` 35,323,904 B / sha256 `d34fc7713a5815d3e3c1f28a35f939cb192befacabe605983ebcad26f1ef8831`（与 `public\version.js` 一致）。
  - 固定 `https://fuyao-hot-update.github.io/version.js`、主仓 `docs/download/version.js` 均已更新为 13.8.8（含 `changes`）；本机安装目录 `E:\AppStoreDownload\聚焦` 已同步 13.8.8 并重启，壳为 `E:\AppStoreDownload\聚焦\FuyaoHot.exe`，8790 `/version.js` 返回 13.8.8。
- **13.8.8 本轮改动**：
  - 桌面托盘（`desktop\FuyaoHotDesktop.cs`）：`HideToTray` 不再把 `_web.Visible=false`；托盘左键用 450ms 去重防止双击触发两次；`ShowFromTray` 已可见时只提前台，恢复后 `Refresh()` 并用 `VerifyShownContent()`（900ms 后 `CapturePreviewAsync` 采样 20×12，单色占比 >0.97 视为合成面空白）自动 `Reload()` 兜底。dev 壳普通窗口 4 轮、最大化 3 轮托盘隐藏/恢复均恢复页面（`content check: ratio=0.288 colors=28` / `ratio=0.363 colors=15`），无空白卡顿；最终 EXE 已重建并发布。
  - 手机开屏：`Store.java` 新增流式 `recordsMetaJson(int limit)`（JsonReader 读到 rows 前即停）；`MainActivity.Bridge` 新增 `recordsMeta(int limit)`；`public\native.js` 的 `listRecords` 优先一次桥调用取摘要、旧 App 失败回退逐条读；`MainActivity.onCreate` 把 CaptureJob/Alarm/catchUp 延后 800ms；`dashboard.html` 首帧 `initThemeUI()` 后经 rAF + setTimeout(0) 再加载状态/最新/记录。JS 分支用 mock Native 在无头 Edge 验证：新路径 `recordsMeta[0]` 1 次、`record()` 0 次；旧 Native 回退 `record()` 2 次、结果正确。APK 已签名（v1/v2 签名者 CN=Fuyao Hot Reco），dex 含 `recordsMeta`/`recordsMetaJson`；**无 adb/真机，未做 Android 真机开屏耗时对比**。
  - 字号：`shared-theme-ui.js` 的 `SIZES` 与 `shared-settings.js` fallback 扩为 7 档：10/12/14/16/18/20/22px（0.75/0.88/1/1.12/1.25/1.4/1.55）。无头 Edge 实测 dashboard 1440×900 与 390×844 点 22px 后 `fontSize=1.55`、无横向溢出；freq/trend/lianban/notes/history 390 宽同样 7 档。22px 下桌面工具栏按钮文字换行但不重叠；旧保存值 0.9/1.1/1.2 未迁移。
  - 历史公告：`shared-notice.js` 保留 `active:false` 历史条目，只自动弹 `active!==false` 未读；新增 `openList()` 与 `historyMode`（从设置进入按钮文案「关闭」、不写已读、列表显示「已归档」）；`dashboard.html` 与 `shared-settings.js` 的「设置 → 关于与更新」新增「历史公告」入口。无头 Edge 端到端实测 dashboard 与 freq 390×844 列表 2 条、旧公告 `active:false` 不再自动弹、可回看旧正文。
  - 更名公告：`docs\notice.js` 新增 active `2026-12-25-github-rename-huuohuo`「GitHub 更名与地址变更公告」，旧 `2026-12-24-github-rename` 置 `active:false` 归档保留；已通过 `scripts\publish-notice.ps1` 推送固定组织仓库 commit `3e624dd453adbf86257171e6e632d9612c1f3474`，线上 `https://fuyao-hot-update.github.io/notice.js` 53 秒生效，SHA256 `574c90fa2973b71f565ae015d356cd8e1ebd351c8af49d6e0dff0433f244f1ca` 与本地一致。本机 8790 无头 Edge 首开实测自动弹出「GitHub 更名与地址变更公告」，ack 为空（未写已读）。
- **回归**：`pwsh -File scripts\check-all.ps1` 退出 0；`publish.ps1 -SkipBuild` 的 `check-release.ps1` 全部 PASS（v13.8.8）。

## 当前版本产物（13.8.8）

- APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,670,210 B（1.6 MB），sha256 `1016b14ce1921c12a657fea3650c879e11154518f6889e37be952cd655ea9a1a`。
- EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1388-shell.exe`，35,323,904 B，sha256 `d34fc7713a5815d3e3c1f28a35f939cb192befacabe605983ebcad26f1ef8831`。
- 本机正式服务：`http://127.0.0.1:8790`（安装版目录 `E:\AppStoreDownload\聚焦`），已同步到 13.8.8。
- Android 13.8.8 包 assets/www 33 个文件（只保留 24h 一页所需，不含 trend/freq/lianban/limit/notes/history 与 `pages/`）；`freq.html`/`limit.html` 不随 APK 打包（手机高频页内嵌在 dashboard）。

## 遗留 / 注意

- **GitHub 用户名 `DZM520` 与仓库名 `ths-fupangongju-fuyao-24h` 尚未实际修改**；公告已预告将改为 `huuohuo` / `fuyao-hot`（含新地址 `https://github.com/huuohuo`、`https://github.com/huuohuo/fuyao-hot`、`https://huuohuo.github.io/fuyao-hot/`、`https://huuohuo.github.io/fuyao-hot/download/`），但当前 `version.js` 的 `apk/exe/url` 仍指向旧地址，实际改名后再统一替换。
- 固定组织仓库 `fuyao-hot-update/fuyao-hot-update.github.io` 的 `version.js` 目前仍指向当前 `DZM520` 仓库的下载页/Release；未来改名后必须同步把固定清单里的 `apk`/`exe`/`url` 改到新仓库地址。
- 固定组织仓库 `version.js` / `notice.js` 用凭据管理器 `git:https://github.com` 的 token 写 Contents API 已实测成功；GitHub Pages 生效有 1~3 分钟延迟，提交后要轮询线上并加 `?t=` 绕缓存。
- 桌面托盘最终 EXE 已用 `desktop\build\FuyaoHot.exe` 打包，但安装版壳的连续托盘隐藏/恢复多轮实测是在 dev 壳上做的；安装版 13.8.8 壳启动后已实测页面正常加载、8790 `/version.js` 为 13.8.8。
- `build-setup.ps1` 的已知特性：EXE 内 payload 的 `version.js` 是打包前的 exeSha（自引用无法写入本次包内）；安装/同步后安装目录的 `version.js` 为正确 hash。
- PATH 无全局 git；可用便携 `_tools\git\cmd\git.exe` 或工作区 `push-whitelist.py`（Git Data API）提交；只提交本轮文件。安卓硬件返回键关闭 `#mfPage` 未实现（当前仍走 WebView canGoBack/退出）。

## 下一步建议

1. 用户确定实际改名时机后，按 `.agents\release.md` 做全量替换（含固定 `version.js` 的 `apk/exe/url`）、推送、重打包并按需再发公告。
2. 发版直接跑 `pwsh -File scripts\publish.ps1`：步骤 4d 会自动同步固定组织仓库根 `version.js`，末尾会自动跑 `scripts\check-release.ps1 -WaitSeconds 240`，失败即停；平时复查可单跑 `pwsh -File scripts\check-release.ps1`（`-LocalOnly` 离线只查本地）。
3. 后续新增下载页静态内容时，`publish.ps1` 只更新线上 `version.js` / 静态版号，不会推整份 `docs/download/index.html`，需通过 main 提交（`push-whitelist.py`）带到 Pages。
4. 若后续拿到安卓真机/adb，可补测 13.8.8 开屏时间与 `recordsMeta` 在真实 WebView 中的结果。