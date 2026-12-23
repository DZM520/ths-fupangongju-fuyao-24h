# HANDOFF CURRENT · 现在是什么状态

> 只写「现状 + 下一步」。历史全在 `.agents\50-changelog.md`。接手先读本页。

## 现状（2026-12-23 · v13.8.3 使用说明补充 PC / 手机端差异，不升版本）

- **版本**：13.8.3 / versionCode 130803（`public\version.js` 唯一真源）；`public\sw.js` 缓存 `fuyao-hot-v13.8.3`；`android\AndroidManifest.xml` 与构建目录 manifest 已同步；`scripts\check-version.ps1` 通过。
- **本轮：详细《使用说明》（单源三入口）**（设计/坑见 `pitfalls.md` #121、`.agents\frontend.md`）。
  - 单一内容源：`public\manual.html`（约 65 KB，自包含 CSS/JS，不依赖网络资源），10 个章节：安装前准备 / Windows & 安卓安装 / 首次启动 / 页面地图 / PC 版与手机端区别 / K 线与复盘长图 / 设置面板 / 数据备份与同步 / 常见问题 / 速查与声明。
  - 本轮新增 `#platforms`「PC 版和手机端有什么不同」：对比表覆盖可用页面（PC 完整七页 / 安卓导航只有 24h 首页）、数据与抓取（独立两份数据）、后台运行、操作方式、电脑端专属工具；并说明手机浏览器连电脑服务（七页但依赖电脑开机）与两端相同的核心功能。桌面目录和手机目录同步加入入口，后续章节序号顺延到 10。
  - 页面交互：顶部三阶段卡片（安装前 / 安装中 / 安装后）；右侧「新手进度清单」6 项勾选写 `localStorage`（key `fuyao_manual_checklist_v1`）；左侧目录搜索过滤章节；移动端 `<details>` 目录；打印 / 另存 PDF 样式（自动隐藏顶栏/目录并展开 FAQ）；版本号读 `version.js`。
  - 安装前：`docs\manual\index.html`（由 `scripts\build-pages.py` 新增的 `build_manual()` 从 `public\manual.html` 原样生成并复制 `version.js`/图标）+ 下载页顶部导读条 / 安装说明 / 页脚三处 `../manual/` 入口 + README 徽章与下载说明链接 `https://dzm520.github.io/ths-fupangongju-fuyao-24h/manual/`。
  - 安装中：`dist-exe\install.cmd`（GBK）控制台打印使用说明在线地址与安装后离线入口；`dist-exe\setup.sed` IExpress 确认框保持 GBK 正确文案（见 #120）。
  - 安装后：`public\dashboard.html` 与 `public\shared-settings.js` 的「关于与更新」新增「使用说明」行，按钮 `location.href='manual.html'`，离线读安装目录内副本；`server.js` 新增 `/manual`、`/manual/` → `manual.html` 路由；`public\pages\*.js` 已用 `node _build-pages.js` 重生成。
  - 校正笔记页（普通用户全新安装的真实行为）：笔记页先尝试原子笔记（9200–9700）/电脑笔记库，普通用户没有这些环境时自动落到**本地模式**——列表 0 条 +「本地」标签 +「暂无笔记」，右侧「选一条笔记查看正文」；点「新建」是标题 + 多行 textarea（支持纯文本或 HTML），保存到 `data\notes-local.json`，支持查看/编辑/复制全文/删除，**没有图片上传按钮**；「诊断」显示原子笔记未连接属正常。`manual.html`/`README.md` 已按此描述，不再写「可插入图片」。
  - 本轮补充：`docs\manual\index.html` 与源同哈希（`build-pages.py` 重新生成）；`scripts\check-repo.ps1` 第 25 节加入 `platforms` 章节和 PC/手机端差异内容校验；本机安装版 `E:\\AppStoreDownload\\聚焦\\public\\manual.html` 已由 `scripts\\sync-app.ps1 -Restart` 同步；线上 Pages `/manual/` 已更新（commit `cbd84633`，返回 200 且含 `#platforms`）；**按用户要求本次不升版本号、不重打 APK/EXE、不重传 Release**（当前 13.8.3 安装包内嵌的离线说明仍是 9 章旧版，下次出包自动带入本页）。
  - 实测（本机 8790 安装版 + headless Edge CDP）：
    - 1440×900：`scrollWidth=1440` 无横向溢出；10 章节 id 齐全（含 `#platforms`）；版本 `v13.8.3`；左侧 TOC 显示、移动目录隐藏；桌面/手机目录均有 `#platforms` 入口；返回链接 `../`。
    - 390×844 / 360×740：`scrollWidth == innerWidth`（390 / 360）无文档级横向溢出；`#platforms` 对比表 3 列在 `.table-wrap` 内横向滑动（506 / 332、302）；手机目录显示，章节内容完整。
    - 清单：勾 2 项 → `2 / 6` / 进度条 `33%` / `localStorage {"1":1,"2":1}`；清空 → `0 / 6` / `{}`。
    - 搜索「笔记」：仅显示 `pages/data/faq/appendix`，其余 TOC 项隐藏，清空后恢复 9 节。
    - 打印媒体：`.topbar`/`.toc`/`.check-card` display none，`.doc-section` block。
    - 390×844 / 360×740：`scrollWidth == innerWidth`（390/360），TOC 隐藏、移动目录显示、顶栏高 60；移动目录点击 `#faq` 后自动收起并跳转。截图：`C:\Users\m\Doubao\chats\2026-12-22\new-chat-5\使用说明-桌面.png`、`使用说明-手机.png`。
- **v13.8.3 发版**：
  - APK：`E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`，1,904,576 B，sha256 `5acce2c7d189be454da169708ba7d703e3f28203d2f3477e5745574e5bf55670`；已确认包内含 `assets/www/manual.html` 与 version 13.8.3。
  - EXE：`E:\AI\FuyaoHot\fuyao247\dist-exe\FuyaoHotSetup-v1383-shell.exe`，35,295,232 B（33.5 MB），sha256 `872462b279716afcfcc470f546eced88b6d3a8b9c78d7e11883bad8becad8042`；IExpress 打包前通过 GBK 文案校验。
  - GitHub Release `v13.8.3` 已创建并上传 `FuyaoHotLocal.apk`（digest `sha256:5acce2c7…`）、`FuyaoHotSetupCN.exe`（digest `sha256:872462b2…`），`latest`；`docs\download\version.js` 已同步版本/日期/APK/EXE 大小与 SHA、notes。
  - `scripts\check-repo.ps1` 新增第 25 节：校验 `public\manual.html` 9 章节 + version.js 引用 + `notes-local.json`、下载页 `../manual/`、dashboard/shared-settings 使用说明入口、README `/manual/`、server `/manual/` 路由、`docs\manual\index.html` 与源同哈希、`docs\download\index.html` 含入口；第 5 节关键前端文件增加 `manual.html`（18 个）。
  - `scripts\check-all.ps1` 通过：版本一致 13.8.3/130803；check-repo **28/28**；check-docs 6/6；退出 0。

## 遗留 / 注意

- 13.8.2 遗留项仍有效：桌面右侧黑线已修（#118）、`setup.sed`/`install.cmd` GBK 与打包校验（#120）、云端保留 APK/EXE（#119）；本机安装目录已由 `scripts\sync-app.ps1 -Restart` 同步到 13.8.3（记录继续增长）。
- 本机网络到 `api.github.com` 偶发连接重置，Contents/Release API 失败时重试即可；`github.com` 页面有时超时，但 API 可用。
- EXE/APK 内嵌的 `version.js` 的 exeSha/apkSha 仍是打包前快照（打包完成才回写哈希）；在线/本机 `version.js` 为准确值，更新检查不受影响。
- 笔记页本地模式是正常的降级路径：作者机器因运行原子笔记/存在 NoteSync.db 会直接看到自己的笔记；普通用户全新安装看到的是本地空列表，不需要安装原子笔记。
- 本次没有升版本；线上 GitHub Pages `manual/` 可立即看到新增的 PC / 手机端差异，已发布的 13.8.3 APK/EXE 内嵌离线副本要等下次出包才包含。

## 下一步建议

1. 发版按 `.agents\release.md`：改 `public\version.js` → `node _build-pages.js` → `python scripts\build-pages.py` → `_sync-assets.ps1` → `android\build-local.ps1` → 更新 `apkSha/apkSize` → `dist-exe\build-setup.ps1` → `scripts\sync-app.ps1 -Restart` → `publish.ps1 -SkipBuild -SkipSync` → 推送 docs/源码 → `check-all.ps1`。
2. 使用说明内容改动只改 `public\manual.html`，随后重跑 `build-pages.py` 并同步 `docs\manual\` 与安装版；不要另写一份正文。
3. 笔记页若要给普通用户更好的首次体验，可考虑在下轮把「诊断」弱化并新增一条示例笔记（当前未改）。