# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-25 · v13.8.7，云端同步/抓取后记录列表立即刷新）

- **版本**：13.8.7 / versionCode 130807（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.7`。`notes`：修复云端同步、立即抓取、删除记录后左侧记录列表命中 60 秒缓存、新记录迟迟不显示的问题。
- **13.8.7 产物与发布**：
  - GitHub Release `v13.8.7` 为 `latest`，两资产已上传：`FuyaoHotLocal.apk` 1,666,114 B / sha256 `510fa41952dcc5dcb2540f43ced3e8bd37b77d05879846445efceb0e179dde3d`；`FuyaoHotSetupCN.exe` 35,319,808 B / sha256 `9c18c9ac285f6e296205ee17be261c3af508ed6ad2a340ddb984766506564a7a`（与 `public\version.js` 的 apkSha/exeSha 一致）。
  - 固定 `https://fuyao-hot-update.github.io/version.js`、主仓 `docs/download/version.js` 均已更新为 13.8.7（含 `changes`）；本机安装目录 `E:\AppStoreDownload\聚焦` 已同步 13.8.7 并重启，本机 8790 `/api/status` 返回 version=13.8.7。
  - Android 13.8.7 包 assets/www 33 个文件（只保留 24h 一页所需，不含 trend/freq/lianban/limit/notes/history 与 `pages/`）；`dashboard.html` 已含 `loadRecords(force)` / `loadRecords(true)`。
- **13.8.7 本轮改动**：
  - 根因：`public\dashboard.html` 的 `loadRecords()` 有 60 秒前端缓存（`window.__fnRecsMeta`）；`runCloudSync()` 完成后调用不带参数的 `loadRecords()`，命中缓存直接返回旧 `items` 并重绘，同步后的新记录迟迟不显示。立即抓取、删除、诊断测试、保存 Key 后、手动刷新同样受影响。
  - 修法：`loadRecords(force)` 增加强制刷新参数；云端同步、立即抓取、删除记录、诊断测试、保存 Key 后、手动刷新等写操作/显式刷新统一调用 `loadRecords(true)`；`recToggle` 等只读场景仍走 60 秒缓存。另把 `public\*.html` 内残留的 13.8.6 静态版本号/图标戳统一到 13.8.7，重建 `public\pages\*.js` 与 `docs\`。
  - 验证：修复前无头 Edge 模拟 60 秒内缓存后点刷新 `afterDays=0 / 全部 0 条 / 暂无记录`；修复后同场景 `60 天 / 全部 1377 条`；真实 `runCloudSync()` 2.1s 完成并立即显示 60 天/1377 条；390×844、360×740 均 `cached=0 / forced=60`、无横向溢出；`check-all.ps1` 退出 0；`publish.ps1 -SkipBuild` 的 `check-release.ps1` 全部 PASS。**无 adb/模拟器，未做 Android 真机 WebView 渲染验收。**
- **13.8.6 已完成**（保留供追溯）：手机高频自定义工具条（时间/搜索/前 N 名/显示条数）、系统公告弹窗样式优化、`version.js` 新增 `changes` 与下载页更新日志卡片、`check-release.ps1` 发布防漏检查。
- **系统公告（最新）**：`2026-12-24-github-rename`「GitHub 更名事项公告」（2026-12-24），固定仓库 commit `868d5c19`，线上 `notice.js` SHA256 `25a38eda…` 与本地一致。
- **回归**：`pwsh -File scripts\check-all.ps1` 退出 0（check-version 13.8.7 / 130807 等）。

## 当前版本产物（13.8.7）

- APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,666,114 B（1.6 MB），sha256 `510fa41952dcc5dcb2540f43ced3e8bd37b77d05879846445efceb0e179dde3d`。
- EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1387-shell.exe`，35,319,808 B，sha256 `9c18c9ac285f6e296205ee17be261c3af508ed6ad2a340ddb984766506564a7a`。
- 本机正式服务：`http://127.0.0.1:8790`（安装版目录 `E:\AppStoreDownload\聚焦`），已同步到 13.8.7。

## 遗留 / 注意

- **GitHub 用户名 `DZM520` 与仓库名 `ths-fupangongju-fuyao-24h` 尚未修改**；新用户名也未确定。
- 固定组织仓库的 `version.js` 目前仍指向当前 `DZM520` 仓库的下载页/Release；未来改名后必须同步把固定清单里的 `apk`/`exe`/`url` 改到新仓库地址，否则 13.8.4+ 客户端会继续读旧地址。
- 固定组织仓库 `version.js` / `notice.js` 用凭据管理器 `git:https://github.com` 的 token 写 Contents API 已实测成功；GitHub Pages 生效有 1~3 分钟延迟，提交后要轮询线上并加 `?t=` 绕缓存。
- 旧 13.8.3 客户端可通过旧 Pages 发现 13.8.4；若在未升级前就改个人用户名，旧 Pages 域名和旧客户端的自动更新会失效，因此仍须保持「先发过渡版 → 老用户升级 → 再改用户名」的顺序。
- 其他旧遗留：本机到 `api.github.com` 偶发连接重置，Contents/Release API 失败重试即可；笔记页本地模式是正常降级路径。
- PATH 无全局 git；可用便携 `_tools\git\cmd\git.exe` 或工作区 `push-whitelist.py`（Git Data API）提交；只提交本轮文件。安卓硬件返回键关闭 `#mfPage` 未实现（当前仍走 WebView canGoBack/退出）。

## 下一步建议

1. 等用户确定新用户名/仓库名后，再按 `.agents\release.md` 做全量替换、推送、重打包并更新固定清单。
2. 发版直接跑 `pwsh -File scripts\publish.ps1`：步骤 4d 会自动同步固定组织仓库根 `version.js`，末尾会自动跑 `scripts\check-release.ps1 -WaitSeconds 240`，失败即停；平时复查可单跑 `pwsh -File scripts\check-release.ps1`（`-LocalOnly` 离线只查本地）。
3. 后续新增下载页静态内容时，`publish.ps1` 只更新线上 `version.js` / 静态版号，不会推整份 `docs/download/index.html`，需通过 main 提交（`push-whitelist.py`）带到 Pages。