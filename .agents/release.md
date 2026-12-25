# 发版流程（APK / EXE / 版本记录 / 版本清单）

> 只在出新版本时读。按顺序做，跳步会漏版本或漏文件。命令一律用 `pwsh`（PowerShell 7），不要用 5.1。
>
> **硬规则**：云端 GitHub Release **保留并上传 APK/EXE 安装包**（资产名 `FuyaoHotLocal.apk` / `FuyaoHotSetupCN.exe`），下载页直链 `releases/latest/download`；不提供局域网 IP 下载，不走第三方网盘。

## 0. 一键收尾（优先）

```powershell
pwsh -File E:\AI\FuyaoHot\fuyao247\scripts\publish.ps1 -SkipBuild
```

作用：用现成 EXE 回写 `public\version.js` → 同步本机安装目录并重启 → 用凭据管理器里的 GitHub token 更新线上 `docs/download/version.js` 与版本信息 → 把 APK/EXE 上传到 `v<版本>` 的 GitHub Release 并校验大小。**会执行 Release 资产上传**；`-SkipRelease` 可跳过上传。

前置：版本号已改好；APK/EXE 已本地生成；Windows 凭据管理器有 `git:https://github.com`（DZM520，40 位）。
参数：`-SkipBuild` / `-SkipSync` / `-SkipPage` / `-SkipRelease`（跳过 GitHub Release 上传）。

## 1. 前置检查 → 升版本号

- 改动已在本机 `http://127.0.0.1:8790` 实测通过；改过的 js 跑过 `node --check`
- 改过 `public\*.html` → 已跑 `node _build-pages.js`
- 先核对 `AGENTS.md`「安装包走 GitHub Release 云端直链」约束：下载入口只用 GitHub Release，不用局域网 IP / 第三方网盘
- `git status` 里没有别的会话的未提交改动

**唯一真源是 `public\version.js`**，其余跟随：`public\sw.js` 的 `CACHE = 'fuyao-hot-v<版本>'`、`android\AndroidManifest.xml` 的 `versionCode`（`主*10000+次*100+修订`）/ `versionName`、页面版本串（重建页面刷新）、线上 `docs\download\version.js`。

```powershell
pwsh -File E:\AI\FuyaoHot\fuyao247\scripts\check-version.ps1   # 退出码 0 才算齐
```

> `server.js` 不许硬编码 `VERSION`，服务读 `version.js`；改完文件要重启才生效（`POST /api/restart`）。

## 2. 出 APK

```powershell
& 'E:\AI\FuyaoHot\fuyao247\_sync-assets.ps1'       # 同步 manifest/src/res/assets 四项
& 'E:\AI\FuyaoHot\fuyao247\android\build-local.ps1'
```

- **安卓包只保留 24h 一页**：同步后必须在同一段脚本里立刻删掉 `trend.html / freq.html / lianban.html / limit.html / notes.html / history.html / trend.js / freq.js / limit-web.js` 和整个 `pages\`，再编译；`robocopy /MIR` 每次会把它们复制回来（见 `pitfalls.md` #58）。手机高频页内嵌在 `dashboard.html`，必须保留 `mobile-freq.js`、`shared-notice.js`、`manual.html`，不要误删。
- 产物：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`
- 验证：`aapt.exe dump badging <apk> | Select-String "package|application-label"` → `versionCode/versionName` 必须是新版；解包确认 `assets\www` 里有本轮改过的文件、没有 `*.apk`。
- 实际编译认 `E:\AI\FuyaoHot\fuyao-build\app\AndroidManifest.xml`，不是仓库副本（`pitfalls.md` #44 / #61）。
- 体积异常先看 `assets\www_backup_*` / `_old_apk` 残留。

## 3. 出 EXE（IExpress）

改了桌面壳先 `pwsh -File desktop\build.ps1`，把 `desktop\build\FuyaoHot.exe` + 3 个 WebView2 dll + exe.config 拷进 `dist-exe\payload\`。

```powershell
# a) 同步前端与后端到载荷（不带安装包）
robocopy E:\AI\FuyaoHot\fuyao247\public E:\AI\FuyaoHot\fuyao247\dist-exe\payload\public /MIR /XF *.apk *.exe *.zip
Copy-Item E:\AI\FuyaoHot\fuyao247\server.js E:\AI\FuyaoHot\fuyao247\dist-exe\payload\server.js -Force
# b) 重压载荷
python E:\AI\FuyaoHot\fuyao247\scripts\_zip_payload.py         # files=60 zip≈35MB
# c) setup.sed → setup-vXXXX.sed：GBK 读写，只改 [Strings] 段 TargetName，不动 [Options] 的占位符
# d) iexpress.exe /N /Q setup-vXXXX.sed（异步：轮询目标 exe 出现且大小稳定）
# e) python _set_exe_icon.py <exe> <ico>   # IExpress 不支持图标，写 PE 资源
```

- `dist-exe\build-setup.ps1` 可全自动出包；异常时按上面四步手工兜底。`dist-exe\payload\` 是构建中间目录（可由 `build-setup.ps1` 自动创建并重建，收尾可清理）；手工兜底前先确保该目录存在（`New-Item -ItemType Directory dist-exe\payload -Force`）。
- 编码：`setup.sed` / `install.cmd` 必须 GBK；`install.ps1` 必须 UTF-8 BOM；`install.ps1` 装到 `%LOCALAPPDATA%\聚焦`。
- 校验：图标 `ExtractAssociatedIcon` 与源 ico 逐像素比 `maxdiff=0`（第一次 null 等 1 秒重试）；载荷找 `MSCF` → 切 CAB → `expand.exe -F:*` → `payload.zip` SHA256 与本地一致。

## 4. GitHub Release（云端安装包，下载页直链）

- 资产固定名：安卓 `FuyaoHotLocal.apk`、Windows `FuyaoHotSetupCN.exe`，保证 `releases/latest/download/<资产名>` 直链可用。
- `publish.ps1` 自动复用/创建 tag `v<版本>` 的 Release（`draft=false`、`make_latest=true`），先删同名旧资产，再用 `uploads.github.com` 上传并校验云端 `size` 与本地一致；Release 正文由 `public\version.js` 的 `notes` + `changes` 生成（已有 Release 也 PATCH 更新），不再只写一行下载说明。
- 只重传 APK：`pwsh -File scripts\upload-apk.ps1`（默认当前版本 tag，也可 `-Tag vX.Y.Z`）；会打印大小 / SHA256 / 直链。
- 验收：`GET /repos/DZM520/ths-fupangongju-fuyao-24h/releases/tags/v<版本>` 两个资产 `state=uploaded`，`size` 与 `digest`（`sha256:...`）与本地文件一致，`/releases/latest` 指向当前版本。

## 5. 线上下载页 / 版本清单

线上文件在仓库 `docs/download/version.js`（GitHub Pages 源）：

1. 取当前 blob SHA → `create_or_update_file` 提交新版全文（保留 `url` 字段）→ message `chore(download): 版本清单更新到 <版本>`
2. 等 1~3 分钟 Pages 构建后验证（加 `?t=随机数` 绕 CDN）：

```powershell
$p='https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/version.js?t=' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
(curl.exe -sL --max-time 60 $p | Select-String -Pattern "version:|apkSha|exeSha").Line
```

- 文案 `notes` 与 `changes` 必须同步：`publish.ps1` 会带上；若线上仍旧，跑 `pwsh -File scripts\sync-download-version.ps1`（Contents API 全文覆盖）。`publish.ps1` 4b 只局部替换线上 `docs/download/index.html` 的版号/大小，不推新增的下载页 HTML；改动下载页结构后需把 `docs/download/index.html` 随 main 一起提交（`push-whitelist.py`）。
- **固定更新清单** `https://fuyao-hot-update.github.io/version.js`（组织仓库 `fuyao-hot-update/fuyao-hot-update.github.io` 根 `version.js`）由 `publish.ps1` 步骤 4d 自动同步（Contents API 提交 `public\version.js` 全文）；发版末尾自动调用 `scripts\check-release.ps1 -WaitSeconds 240` 校验本地、Release 资产 SHA256、主仓下载页、固定清单，失败会抛错。平时也可独立运行 `pwsh -File scripts\check-release.ps1` 复查，`-LocalOnly` 只查本地；若固定清单仍是旧版，直接看 FAIL 项提示。
- 下载页 `docs\download\index.html` 与 `public\download.html` 提供 GitHub Release 安装包直链（`releases/latest/download/FuyaoHotLocal.apk` / `FuyaoHotSetupCN.exe`），版本/SHA/本地校验保留；`public\download.html` 是唯一源，用 `scripts\build-pages.py` 的 `build_download()` 生成 `docs\download\` 副本。
- `version.js` 的 `apk` / `exe` 字段指向对应 latest/download 直链；下载页 JS 用相对路径 `./version.js`，本机（`/download.html`）与 Pages（`/download/`）都能加载。
- 判据：线上 `version.js` 的 `notes` 与本机逐字一致。

## 6. 发布完成判据（全中才算完）

1. 本地 APK/EXE 存在，SHA256 与 `public\version.js` 的 `apkSha` / `exeSha` 逐字一致。
2. 云端 GitHub Release `v<版本>` 的 `assets` 含 `FuyaoHotLocal.apk` / `FuyaoHotSetupCN.exe` 两项，`state=uploaded`，大小与 digest 和本地一致，且为 latest Release。
3. 线上 `download/version.js` 返回新版本号（加 `?t=` 绕缓存），`apk`/`exe` 指向 `releases/latest/download/`。
4. 本地 `http://127.0.0.1:8790/version.js` 返回新版本；重启后 `/api/status` 也是新版。
5. `pwsh -File scripts\check-all.ps1` 退出 0。

## 7. 回滚

- 代码：`git reset --hard <上一版 commit>`（先确认工作区没有别人的改动）
- 服务：`POST /api/restart`；本地保留当前版本安装包
- 线上：Pages 改回上一版 `version.js`；GitHub Release 重新上传上一版安装包

## 8. 发版后收尾

- 核对 `public\version.js` 的 `date` / `notes` / `apkSha` / `exeSha` 都是本版（新包真实 SHA256）
- `50-changelog.md` 追加：改了什么、怎么验证、本地两个包大小与 sha；**不写 Release 资产 id**
- 刷新 `HANDOFF-CURRENT.md` 的「现状」
- 服务还是旧版就 `POST /api/restart`，等 `/api/status` 返回新版本
- `scripts\clean-old-releases.ps1` 可清旧 Release 记录（保留最近 3 个），只删 release/tag，不涉及本地包

## 9. 系统公告推送（13.8.5 起）

- 客户端 `public\shared-notice.js`（七个业务页外链 + `_build-pages.js` 快照）：每 60 秒 / 切回前台拉 `https://fuyao-hot-update.github.io/notice.js`（纯 `<script>` JSONP，安卓 file:// 可用）；按公告 `id` 记已读在 `localStorage.fuyao_notice_ack_v1`，未读才弹「系统公告」窗；PC 常驻 SPA 只在顶层页实例化（iframe 子页跳过）。
- 清单源是 `docs\notice.js`（当前线上是「GitHub 更名事项公告」`2026-12-24-github-rename`，13.8.5 时的测试公告 `2026-12-24-v1385-test` 已从清单移除）：改完跑 `pwsh -File scripts\publish-notice.ps1`（校验结构 → 推固定组织仓库 `notice.js` → 轮询 Pages 逐字比对 SHA256，约 1~3 分钟）；`-DryRun` 只校验，`-VerifyOnly` 只查线上。发新公告换新 `id`（已读用户才会再弹）；下架旧公告把该项 `active: false`。
- 固定组织仓库 `notice.js` 的 Contents API 写入用凭据管理器 `git:https://github.com` 已实测成功；若再遇 403 则用已登录 GitHub 的浏览器网页提交。
- 老版本（≤13.8.4）没有弹窗组件，收不到公告；必须先把带 `shared-notice.js` 的版本发出去并等用户升级（13.8.5 已于 2026-12-24 发布）。回归：`node scripts\test-notice.js`（需系统 Node 22.23+，项目 runtime\node.exe 的 WebSocket 对 Edge 159 不回包）78 项断言，运行时自动重建 `_shot_notice\*.png` 截图（测试目录属临时产物，收尾可清）；线上实测见 `.agents\50-changelog.md` 当日记录（1440×900 与 390×844 弹窗、点「我知道了」写入 `fuyao_notice_ack_v1` 后刷新不再弹）。