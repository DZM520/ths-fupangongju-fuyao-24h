# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-24 · v13.8.5，含系统公告弹窗；首条测试公告已推送并线上验证）

- **版本**：13.8.5 / versionCode 130805（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.5`。`notes`：手机端 24h 修复连板数与概念列，新增高频上榜页并把操作栏排成 覆盖→高频→设置 一列；补齐系统公告弹窗能力。
- **13.8.5 产物与发布**：
  - GitHub Release `v13.8.5` 为 `latest`，两资产已上传：`FuyaoHotLocal.apk` 1,662,018 B / sha256 `76c26c78dcd0ec0a89c2c9143282176fadcf8f487b07fb037dcb4092bb5228e7`；`FuyaoHotSetupCN.exe` 35,315,712 B / sha256 `78f73d6f146204aff108aae3d2d01d730c32f375d85d00b2c927a7334c036f68`（与 `public\version.js` 的 apkSha/exeSha 一致）。
  - 固定 `https://fuyao-hot-update.github.io/version.js` 与旧 Pages `download/version.js` 均为 13.8.5；本机安装目录 `E:\AppStoreDownload\聚焦` 已同步 13.8.5 并重启，本机 8790 `/api/status` 返回 version=13.8.5、recordCount=1366。
  - Android 13.8.5 包 assets/www 仍只保留 dashboard/download/manual（不含 trend/freq/lianban/limit/notes/history 与 `pages/`，按约定）；保留 `mobile-freq.js`、`shared-notice.js`、`shared-kline.js`。
- **本轮安卓连板/高频改动（13.8.5）**：
  - 连板/概念：`LimitLite` 按记录日期抓东财 ZT/ZB/DT 历史池 + 同花顺原因（盘前/周末回退上一交易日，内存 6 日，当天盘中 2 分钟 TTL / 收盘冻结）；炸板池用 `zttj.days` 作连板高度；`MainActivity.limitDayAsync` 后台线程回传，`native.js` 新 `buildLimitDay` 统一盘中过滤/炸板回补/收盘补漏，并新增 `/api/records/range`（600 档分批）。
  - 关键坑：东财 `qdate` 对历史日期查询也返回最新交易日，不能当 `tradeDate`；`snapshotForDate` 以请求日 `cursor` 为 `tradeDate`，今天 09:30 前强制回退上一交易日（见 `pitfalls.md` #123）。
  - 手机高频：`dashboard.html` 内嵌 `#mfPage` + `public\mobile-freq.js`，复用 24h body 主题/背景与 `/api/records/range`（上榜=前20，前10次数另计，同花顺/东财、近1/3/7天、排序、K 线）；不增加独立 freq.html。操作栏删旧 50ms 轮询，改 matchMedia + 一次摆放：覆盖 → 高频 → 设置。
  - 验证：真实 2026-12-24 数据 23 档×100 行对比 PC `/api/limit/day` 仅剩 PC 空原因/炸板仅行业名差异；无头 Edge 390×844 经代理实测首行「2板 海洋养殖+水产加工+大健康」、高频页 20 只、无横向溢出、明暗主题同步、按钮顺序正确。**环境无 adb/模拟器，未做 Android 真机渲染验收。**
- **系统公告远程推送（已上线）**：
  - 能力：`public\shared-notice.js`（七个业务页外链，`public\pages\*.js` 快照已含）→ 页面可见时每 60 秒 / 切回前台立即拉 `https://fuyao-hot-update.github.io/notice.js`（纯 `<script>` JSONP，安卓 file:// 可用）；未读公告弹深色「系统公告」弹窗（标题 / 发布时间 / 蓝色重点行 / 链接 / 灰色小字 + 「更多公告」列表 + 「我知道了」+ 右上角 ×）；已读按公告 `id` 记 `localStorage.fuyao_notice_ack_v1`（同 id 只弹一次，换 id 才会重新弹）；PC 常驻 SPA 只在顶层页实例化（iframe 子页跳过）；未读多条时点「我知道了」自动接着弹下一条。
  - 首条测试公告已推：清单源 `docs\notice.js`（`id: 2026-12-24-v1385-test`，标题「系统公告功能上线啦（测试）」，date 2026-12-24），`pwsh -File scripts\publish-notice.ps1` 提交固定组织仓库 `notice.js`（commit `5435394c4ff0cfc565e03d52efc95250ae5023a4`），44 秒 Pages 生效，线上全文 SHA256 `295c010561a34fae198476fe71d6b6ac35e2ce723d6a1747a246e3675f121d1b` 与本地一致。旧占位空清单 sha `1940aa2a` 已被覆盖，占位已不存在（上线的是真实公告）。
  - **线上实测**（全新 Edge profile 打开真实 `http://127.0.0.1:8790/`，系统 Node 22.23.4 + CDP，12/12 断言通过）：页面加载约 1.8 秒首屏自动弹出，弹窗 480×395（1440×900），390×844 下宽 362 不溢出；实测发出 `https://fuyao-hot-update.github.io/notice.js?t=...` 请求；点「我知道了」关闭并写入 `fuyao_notice_ack_v1` = `{"2026-12-24-v1385-test":<ts>}`，刷新不再弹。截图 `_shot_notice\live_online_1440x900.png`、`live_online_closed.png`、`live_online_390x844.png`。
  - 回归：`scripts\test-notice.js` 在隔离实例（18792 + 本地模拟清单 18793 + 无头 Edge）78 项断言全过（弹窗内容/样式/链接、更多公告、已读队列、轮询推送、× 关闭、SPA 单弹窗、HTML 注入不执行、清单 404 静默、1440×900 / 390×844 / 360×740 / 320×568 无溢出；截图 `_shot_notice\desktop_1440x900_detail.png` 等 6 张）。用系统 Node 跑：`C:\Users\m\.workbuddy\binaries\node\versions\22.23.4-6\node.exe scripts\test-notice.js`（项目 `runtime\node.exe` 的 WebSocket 对 Edge 159 不回包）。`check-all.ps1` 退出 0。
  - **老 13.8.4 及以下没有弹窗组件**，收不到公告（最多看到原有更新条）；需用户升级到 13.8.5 后才在 60 秒内收到。移动端 13.8.5 APK 已包含 `shared-notice.js`（仅 dashboard 等内置页外链）。
- **回归**：`pwsh -File scripts\check-all.ps1` 退出 0（check-version 13.8.5 / 130805 等）。

## 当前版本产物（13.8.5）

- APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,662,018 B（1.6 MB），sha256 `76c26c78dcd0ec0a89c2c9143282176fadcf8f487b07fb037dcb4092bb5228e7`。
- EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1385-shell.exe`，35,315,712 B，sha256 `78f73d6f146204aff108aae3d2d01d730c32f375d85d00b2c927a7334c036f68`。
- 本机正式服务：`http://127.0.0.1:8790`（安装版目录 `E:\AppStoreDownload\聚焦`），已同步到 13.8.5。

## 遗留 / 注意

- **GitHub 用户名 `DZM520` 与仓库名 `ths-fupangongju-fuyao-24h` 尚未修改**；新用户名也未确定。
- 固定组织仓库的 `version.js` 目前仍指向当前 `DZM520` 仓库的下载页/Release；未来改名后必须同步把固定清单里的 `apk`/`exe`/`url` 改到新仓库地址，否则 13.8.4+ 客户端会继续读旧地址。
- 早前记录新组织曾对 OAuth token 写 Contents API 返回 403；2026-12-24 实测用凭据管理器 `git:https://github.com` 的 token 写固定组织仓库 `notice.js` / `version.js` 成功（`publish-notice.ps1` 等脚本可直接用）。若后续再遇 403，改用已登录 GitHub 的内置浏览器网页提交（不要为此放开组织第三方权限，也不要写入令牌）。
- 旧 13.8.3 客户端可通过旧 Pages 发现 13.8.4；若在未升级前就改个人用户名，旧 Pages 域名和旧客户端的自动更新会失效，因此仍须保持「先发过渡版 → 老用户升级 → 再改用户名」的顺序。
- 其他旧遗留：本机到 `api.github.com` 偶发连接重置，Contents/Release API 失败重试即可；笔记页本地模式是正常降级路径。
- 本机没有 git 可执行文件（`.git` 存在）；本轮发版通过 `publish.ps1` + GitHub API 完成，源码/页面/文档已按白名单用 Git Data API 提交到 main（commit `b8fb2da84b620e4257ba8b90a016d5d32fc43ce0`）。安卓硬件返回键关闭 `#mfPage` 未实现（当前仍走 WebView canGoBack/退出）。

## 下一步建议

1. 等用户确定新用户名/仓库名后，再按 `.agents\release.md` 做全量替换、推送、重打包并更新固定清单（13.8.4/13.8.5 过渡版已发出，老用户升级后再改名）。
2. 发版时始终把最新 `public\version.js` 同步到组织仓库根 `version.js`（网页编辑提交后复核 `https://fuyao-hot-update.github.io/version.js` 返回新版本）。
3. 每次改动更新源相关逻辑，必须实测本机页面请求固定地址、页面显示当前版本且不覆盖本地版本。