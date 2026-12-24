# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-24 · v13.8.6，手机高频自定义工具条 + 公告弹窗样式 + 更新日志）

- **版本**：13.8.6 / versionCode 130806（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.6`。`notes`：手机端高频上榜支持自定义时间、搜索定位、前N名次数与显示条数；系统公告弹窗样式优化；下载页与 Release 新增更新日志。
- **13.8.6 产物与发布**：
  - GitHub Release `v13.8.6` 为 `latest`，两资产已上传：`FuyaoHotLocal.apk` 1,666,114 B / sha256 `a386e13cb82418dfd5ca611204537eec9bb72949ad7069ec7fa6d7d1b9e25857`；`FuyaoHotSetupCN.exe` 35,319,808 B / sha256 `c21336e83a4c39d3296bdd82b014b0fa08ff3cc75f9cba453c2337e88c2bfb88`（与 `public\version.js` 的 apkSha/exeSha 一致）。Release 正文由 `publish.ps1` 写入 `notes` + `changes`（更新内容）。
  - 固定 `https://fuyao-hot-update.github.io/version.js`、主仓 `docs/download/version.js` 均已更新为 13.8.6（含 `changes`）；本机安装目录 `E:\AppStoreDownload\聚焦` 已同步 13.8.6 并重启，本机 8790 `/api/status` 返回 version=13.8.6。
  - Android 13.8.6 包 assets/www 只保留 24h 一页所需 29 个文件 + `fonts/`（不含 trend/freq/lianban/limit/notes/history 与 `pages/`）；保留 `mobile-freq.js`、`shared-notice.js`、`shared-kline.js`、`manual.html`、`download.html`。
- **13.8.6 本轮改动**：
  - 手机高频页（`#mfPage`，内嵌 dashboard，不另开页面）：新增最近 1/2/3/5/7 天、全部、自定义起止时间（`mfFrom/mfTo` 复用 `shared-nav.js` 双月区间选择器，`mfApply/mfReset`）；搜索定位（`FuyaoStockSearch`，选股自动展开「全部」并滚动高亮）；前 N 名次数（`mfRankN` 1-20，受前20名上榜口径限制，切换「按前N名」排序）；显示前 N 只 + 全部（`mfShowN/mfShowAllBtn`）；来源切换（同花顺/东财）与刷新。`public\mobile-freq.js` 已整文件重写，旧固定近 1/3/7 天、旧排序/显示全部逻辑移除。功能键区在 390/360 单行排完，320 自动把「显示前 N 只 + 全部」整组换到第二行右对齐；明暗主题随 `FuyaoBg` 实时变化，无横向溢出。
  - 系统公告弹窗（`public\shared-notice.js`）：全量重写弹窗样式/配色（遮罩 `rgba(3,7,14,.72)` + blur 5px，卡片 `#1a1f27` 圆角 20，内容卡 `#242a33` 圆角 14，蓝色重点行/链接 `#4ea1ff`，底部按钮高 48 圆角 12，`@media(max-width:480px)` 适配）。
  - 更新日志：`public\version.js` 新增 `changes` 数组；`public\download.html` 新增「更新日志」卡片（动态读 `version.js` 的 `changes`，旧版本链接 GitHub Releases）；`scripts\publish.ps1` 新建/更新 Release 正文为 `notes` + `changes`，并把 `changes` 同步到线上 `docs/download/version.js`；固定组织仓库 `fuyao-hot-update/fuyao-hot-update.github.io` 根 `version.js` 由 `publish.ps1` 步骤 4d 通过 Contents API 自动同步。发布防漏：新增 `scripts\check-release.ps1`（本地版本/更新日志、Release 最新 tag/两资产 SHA256、主仓下载页 version.js + HTML、固定更新清单逐字比对、本机 8790 可选），`publish.ps1` 末尾自动调用并等待 Pages 生效，失败抛错；`-LocalOnly` 只查本地，`-FixedUrl` 可测漏改拦截。另已回填 Release v13.8.5 / v13.8.4 正文更新日志（原仅一行下载说明）。
  - 系统公告（最新）：已推送 `2026-12-24-github-rename`「GitHub 更名事项公告」（2026-12-24），说明近期 GitHub 账号/仓库更名的影响、已切换固定更新地址等准备措施、问题反馈邮箱 2981447643@qq.com 与祝福；固定仓库 commit `868d5c19`，线上 `notice.js` SHA256 `25a38eda…` 与本地一致；无头 Edge 实测 1440×900 / 390×844 弹窗打开、标题/正文/邮箱正确、无横向溢出。原测试公告已从清单移除。
  - 验证：`node --check` 过；无头 Edge 经本机 8790 实测 390×844（`docSw=390`、`mfPageSw=374`、`controls 372/372`）、360×800 单行、320×720 两行右对齐无溢出；自定义区间双月选择器选 12-02~12-04 后 `共63只 · 自定义 · 74档`；重置回 `共34只 · 近1天 · 24档`；前1名排序/前1名次数、显示5只/全部34只、搜索「平潭」自动展开34并高亮定位、浅色/深色（`FuyaoBg.set` 纯色深底）实时切换均通过；`scripts\test-notice.js` 78 项断言全过（含 1440×900 / 390×844 / 360×740 / 320×568 弹窗与 `boxBg rgb(26, 31, 39)`）；`scripts\check-all.ps1` 退出 0。**无 adb/模拟器，未做 Android 真机 WebView 渲染验收。**
- **13.8.5 已完成**（保留供追溯）：安卓 24h 连板/概念修复（`LimitLite` 按记录日期抓东财历史池 + 同花顺原因，盘前/周末回退，炸板用 `zttj.days`，`native.js` 统一过滤/补漏，新增 `/api/records/range`）；手机高频首次上线；操作栏顺序 覆盖→高频→设置；系统公告能力上线并推送首条测试公告 `2026-12-24-v1385-test`（`localStorage.fuyao_notice_ack_v1` 记已读，13.8.4 及以下收不到公告）。
- **回归**：`pwsh -File scripts\check-all.ps1` 退出 0（check-version 13.8.6 / 130806 等）。
- **收尾清理（2026-12-24）**：删除临时 Edge profile 39 个（663.5 MB）、Agent 工作区测试探针/截图/proxy 文件 29 个（2.79 MB）、项目 `_shot_notice`（1.01 MB）、`dist-exe\payload` / `payload.zip` / `payload.zip.bak` / `setup-build.sed` 与旧版 v13.8.3 / v13.8.4 / v13.8.5 EXE，共释放约 923.5 MB；保留当前 v13.8.6 APK / EXE 与 GitHub Release 云端资产。

## 当前版本产物（13.8.6）

- APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,666,114 B（1.6 MB），sha256 `a386e13cb82418dfd5ca611204537eec9bb72949ad7069ec7fa6d7d1b9e25857`。
- EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1386-shell.exe`，35,319,808 B，sha256 `c21336e83a4c39d3296bdd82b014b0fa08ff3cc75f9cba453c2337e88c2bfb88`。
- 本机正式服务：`http://127.0.0.1:8790`（安装版目录 `E:\AppStoreDownload\聚焦`），已同步到 13.8.6。

## 遗留 / 注意

- **GitHub 用户名 `DZM520` 与仓库名 `ths-fupangongju-fuyao-24h` 尚未修改**；新用户名也未确定。
- 固定组织仓库的 `version.js` 目前仍指向当前 `DZM520` 仓库的下载页/Release；未来改名后必须同步把固定清单里的 `apk`/`exe`/`url` 改到新仓库地址，否则 13.8.4+ 客户端会继续读旧地址。
- 固定组织仓库 `version.js` / `notice.js` 用凭据管理器 `git:https://github.com` 的 token 写 Contents API 已实测成功；GitHub Pages 生效有 1~3 分钟延迟，提交后要轮询线上并加 `?t=` 绕缓存。
- 旧 13.8.3 客户端可通过旧 Pages 发现 13.8.4；若在未升级前就改个人用户名，旧 Pages 域名和旧客户端的自动更新会失效，因此仍须保持「先发过渡版 → 老用户升级 → 再改用户名」的顺序。
- 其他旧遗留：本机到 `api.github.com` 偶发连接重置，Contents/Release API 失败重试即可；笔记页本地模式是正常降级路径。
- PATH 无全局 git；可用便携 `_tools\git\cmd\git.exe` 或工作区 `push-whitelist.py`（Git Data API）提交；只提交本轮文件。安卓硬件返回键关闭 `#mfPage` 未实现（当前仍走 WebView canGoBack/退出）。

## 下一步建议

1. 等用户确定新用户名/仓库名后，再按 `.agents\release.md` 做全量替换、推送、重打包并更新固定清单（13.8.4/13.8.5 过渡版已发出，老用户升级后再改名）。
2. 发版直接跑 `pwsh -File scripts\publish.ps1`：步骤 4d 会自动同步固定组织仓库根 `version.js`，末尾会自动跑 `scripts\check-release.ps1 -WaitSeconds 240`，失败即停；平时复查可单跑 `pwsh -File scripts\check-release.ps1`（`-LocalOnly` 离线只查本地）。
3. 后续新增下载页静态内容时，`publish.ps1` 只更新线上 `version.js` / 静态版号，不会推整份 `docs/download/index.html`，需通过 main 提交（`push-whitelist.py`）带到 Pages。