# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-26 · v13.8.9，GitHub 更名完成 huuohuo/fuyao-hot）

- **版本**：13.8.9 / versionCode 130809（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.9`。`notes`：GitHub 更名完成，仓库、下载页与更新地址已切换到 `huuohuo/fuyao-hot`。
- **改名已完成**：GitHub 个人用户名 `DZM520 → huuohuo`（浏览器在 `/settings/admin` 修改），仓库 `ths-fupangongju-fuyao-24h → fuyao-hot`（PATCH `/repos/huuohuo/ths-fupangongju-fuyao-24h` 成功）。新地址：
  - 仓库：`https://github.com/huuohuo/fuyao-hot`
  - 项目主页：`https://huuohuo.github.io/fuyao-hot/`
  - 下载页：`https://huuohuo.github.io/fuyao-hot/download/`
  - 旧用户名主页与旧 Pages 站点**不会做重定向**（GitHub 弹窗明确提示）；旧仓库 web/git 有重定向，但客户端内链接已统一改为新地址。
- **13.8.9 产物与发布**：
  - GitHub Release `v13.8.9` 为 `latest`，两资产已上传：`FuyaoHotLocal.apk` 1,670,210 B / sha256 `65ff916cd91418aa11b6132186ad0ca3429a9970256f4a5633e4e37b54fc124d`；`FuyaoHotSetupCN.exe` 35,319,808 B / sha256 `6cb5677e45afec282456034e395f0624d5990b9577d12663114f93a1840ef9bd`（与 `public\version.js` 一致）。
  - 固定 `https://fuyao-hot-update.github.io/version.js` 已更新为 13.8.9；本机安装目录 `E:\AppStoreDownload\聚焦` 已同步 13.8.9 并重启，8790 `/version.js` 返回 13.8.9。
  - 全项目文本引用已从 `DZM520` / `ths-fupangongju-fuyao-24h` 批量替换为 `huuohuo` / `fuyao-hot`：`public\*`、`docs\*`、`server.js`、`android\CloudSync.java`、`scripts\*`、`share-site\ios\*`、`README.md`、`.agents\release.md`、`dist-exe\install.cmd`。历史归档公告 `docs\notice.js` 旧公告与 `.agents\50-changelog.md` 历史条目保留旧名。
  - 顺手修复：`scripts\publish.ps1` 步骤 4a 原来只改 apk/exe，不改 `url` 字段，导致新仓库下载页 `version.js` 的 `url` 校验失败；已补 `url` 替换。`dist-exe\install.cmd` 批量替换时曾丢失 GBK 编码，已按 GBK 重写并通过 check-repo 编码检查（EXE 已重打包）。
  - 逐字符复核补漏：`ios\web-native.js` 的 5 条云端源仍是旧 `DZM520/ths-fupangongju-fuyao-24h` 地址（此前批量替换范围遗漏根目录 `ios\`），已改为 `huuohuo/fuyao-hot` 并重新生成 `share-site\ios\*` 与 `docs\*`；`ios\web-native.js` 已加入推送白名单。
  - README 已优化更新：精简结构与说明，修正手机端为「24h + 高频」、各端说明补充网页静态版、构建步骤补 `ios\build-ios.py` 与 `scripts\build-pages.py`、安全说明修正服务默认监听 `127.0.0.1`；补充「内存与功耗」实测（Windows 进程树约 850 MB 工作集 / 1.0 GB 私有内存，空闲 CPU 约 1.3%，无 GPU 占用；未接外置功率计不标瓦数）。
- **公告（最新）**：`2026-12-26-github-rename-done`「GitHub 更名完成公告」（2026-12-26）为唯一 active；`2026-12-25-github-rename-huuohuo` 与 `2026-12-24-github-rename` 均为 `active:false` 归档保留。已通过 `scripts\publish-notice.ps1` 推送固定组织仓库 commit `d85e0e7b1337a7c39af792107de5e11a2149aeaf`，线上 `notice.js` 48 秒生效，SHA256 `99aac2343e1de40fa47e588b080c5644b57ac719e551bfe7cd6dac3c54006773` 与本地一致。
- **13.8.8 已有改动（保留）**：桌面托盘恢复空白修复（`desktop\FuyaoHotDesktop.cs` 去重、不设 `_web.Visible=false`、恢复 `Refresh()` + `VerifyShownContent()` 空白检测 reload）；手机开屏优化（`Store.recordsMetaJson` 流式摘要 + `MainActivity.Bridge.recordsMeta` + `native.js listRecords` 优先摘要 + `onCreate` 延迟 800ms + `dashboard` 首帧后 rAF 加载）；字号 7 档（10/12/14/16/18/20/22px）；设置→关于与更新→历史公告。

## 当前版本产物（13.8.9）

- APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,670,210 B（1.6 MB），sha256 `65ff916cd91418aa11b6132186ad0ca3429a9970256f4a5633e4e37b54fc124d`。
- EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1389-shell.exe`，35,319,808 B，sha256 `6cb5677e45afec282456034e395f0624d5990b9577d12663114f93a1840ef9bd`。
- 本机正式服务：`http://127.0.0.1:8790`（安装版目录 `E:\AppStoreDownload\聚焦`），已同步到 13.8.9。
- Android 13.8.9 包 assets/www 33 个文件（只保留 24h 一页所需，不含 trend/freq/lianban/limit/notes/history 与 `pages/`）；`CloudSync.java` 的云端 raw/jsDelivr 源已全部指向 `huuohuo/fuyao-hot`，dex 内无 `DZM520`。

## 遗留 / 注意

- 固定组织仓库 `fuyao-hot-update/fuyao-hot-update.github.io` 的 `version.js` 与 `notice.js` 均不依赖个人用户名/仓库名，保持不变；`publish.ps1` 步骤 4d 会自动同步固定 `version.js`。
- GitHub Pages 对旧 `dzm520.github.io/...` 不跳转，旧书签/旧帖里的旧下载页会失效；新地址已写入完成公告、README、应用内关于页、下载页与版本清单。
- `build-setup.ps1` 的已知特性：EXE 内 payload 的 `version.js` 是打包前的 exeSha（自引用无法写入本次包内）；安装/同步后安装目录与线上清单为正确 hash。
- PATH 无全局 git；可用便携 `_tools\git\cmd\git.exe` 或工作区 `push-whitelist.py`（Git Data API，REPO 已改为 `huuohuo/fuyao-hot`）提交；只提交白名单文件。
- 腾讯云函数 SCF `fuyao-trigger`（ap-guangzhou，Nodejs 18.15，`index.main_handler`）的 `path` 原写死旧仓库 `DZM520/ths-fupangongju-fuyao-24h`，已改为 `/repos/huuohuo/fuyao-hot/actions/workflows/capture.yml/dispatches` 并部署；测试返回 204，触发 Actions 运行 `51894150473` 成功。环境变量 `GH_TOKEN` 未动；以后再改仓库名需同步改这里。
- 无 adb/真机，未做 Android 真机开屏耗时对比与真机安装 13.8.9 验收。

## 下一步建议

1. `main` 已推送 180efdad（47 文件），`check-release -WaitSeconds 240` 全 PASS；仓库 About 的 Website 已改 `https://huuohuo.github.io/fuyao-hot/download/`。
2. 发版直接跑 `pwsh -File scripts\publish.ps1`：步骤 4d 自动同步固定 `version.js`，末尾自动 `check-release.ps1 -WaitSeconds 240`（脚本 Owner/Repo 已改为 `huuohuo/fuyao-hot`）。
3. 后续新增下载页静态内容时，`publish.ps1` 只更新线上 `version.js` / 静态版号，不会推整份 `docs/download/index.html`，需通过 main 提交（`push-whitelist.py`）带到 Pages。