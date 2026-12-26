# 50 · 变更日志（最新在上）

> 每轮收尾由 `scripts\agent-log.ps1` 自动追加，也可手写，**格式必须一致**。
> 只记「改了什么 + 怎么验证的 + 留下什么」，不写心路历程。
> 找某一轮：先看下面索引定位主题，再 `Grep "## 2026-"` 拿章节。

**最近版本索引**

| 日期 | 版本 / 主题 | 一句话 |
| --- | --- | --- |
| 12-15 | **v13.7.21 发版** | 高频页「上榜」只数前N名 + 行内数字跟随排序口径；APK/EXE/Pages/下载页/安装目录全部同步 |
| 12-15 | **高频页「上榜」口径修正** | 「按上榜」原来数的是整张100名榜（几乎人人满档170，排序退化成按最好名次）；改成只数进前N名，超出前N名的名次灰显不计 |
| 12-14 | **Pages 手机端=电脑版** | 六页 viewport 写死 1280，手机按屏宽缩放；导航条/侧栏/长表头全部按桌面渲染，手机点五个页签实测可跳 |
| 12-14 | **清理旧 Release** | Release 24→3（留 13.7.18/19/20）+ 清 12 个孤立 tag；apk-source 死链与 version.js 的 ios 字段一并修掉 |
| 12-14 | **13.7.20 发布** | 安卓包只保留 24h：5 页从安装包移除、导航按 file:// 裁到 1 项；包体 2.04 MB → 1.61 MB |
| 12-14 | **13.7.19 发布** | 高频页「前N名次数」下限 5→1、区间改「近1/2/3/5/7天/全部」；下载页摘掉 iOS 入口并下线 docs/ios |
| 12-14 | **13.7.18 发布** | 排序口径可切换（按上榜 / 按前N名）；桌面端安装目录从 13.7.14 追平，不再显示「清一色上榜72档」 |
| 12-14 | **13.7.17 发布** | 高频页序列改「左=最新」；「前N名」列改真算进前N名档数（原为进前20名档数）；手机端列宽重排不再溢出 |
| 12-14 | **13.7.16 发布** | 安卓删除加墓碑（整点补抓/云同步/局域网同步三处全拦）；云端历史档 10 列补齐连板+概念，回填 771 档 |
| 12-14 | **13.7.15 发布** | 手机端东财榜补到 100 名（两榜并集 + 腾讯行情补现价涨幅），iOS 发布入口迁到 GitHub Pages |
| 12-14 | 云端字段缺陷修复 | capture.mjs 三处：high_days 当连板、逗号被编码致 0 只、emExtra/board 落盘丢失 |
| 12-14 | **13.7.14 发布** | 手机端原生层补 /api/limit/day，历史档连板/概念真正有值，Release 480910241 |
| 12-14 | **13.7.13 发布** | 手机端历史档的连板/概念补上、表头与列宽对齐最近一档，Release 480597738 |
| 12-13 | **清理 245 MB** | 旧安装包/载荷备份/开发壳缓存/版本号备份全清，项目 652→407 MB |
| 12-13 | **托盘不重载** | 从托盘唤起不再 Reload：Visible 挂起 + 尺寸 nudge，20ms 回画面 |
| 12-13 | **13.7.11 发布** | 托盘交还系统 + 空壳修复 + 重启自愈，Release 480501695 |
| 12-13 | **空壳窗口修复** | 点 × 残留空白窗口：Win32 隐藏 + 唤起重载 + 托盘单击打开 |
| 12-13 | **托盘位置交还系统** | 撤掉强制 IsPromoted，图标回到溢出面板，点击仍正常唤起 |
| 12-13 | **13.7.10 发布** | 首个带空壳修复与托盘改动的正式安装包，Release 480495821 |
| 12-13 | **发布链路重做** | 安装器正式化 + 下载页跟随版本 + publish.ps1 一键发版 |
| 12-13 | 点 × 收托盘 | 标题栏关闭行为从「最小化到任务栏」改回「收进托盘」 |
| 12-13 | 托盘图标可见 | 根因是 Win11 新图标默认进隐藏区，IsPromoted=1 才常驻 |
| 12-13 | 正式安装 | E:\AppStoreDownload\聚焦 + 图标重建 + 注册表 + 数据复制 |
| 12-13 | 工作区清理 | 回收磁盘，records / limit / minute / lhb / concepts 全保留 |
| 12-13 | 文档体系 v2 | 全量记录收敛为 AGENTS + .agents 分册 |
| 12-13 | 桌面壳 · 托盘 | 点 × 不退出进程，托盘常驻 |
| 12-13 | 桌面壳落地 | 开机自启 + 装进安装包 + 一键重建 |
| 12-13 | **13.7.9** | 长按不弹菜单 + K 线图例归位 + 榜单按内容排布 |
| 12-13 | 运维加固 | public 减重、守护启用、版本单一来源 |
| 12-13 | 13.7.8 | 手机开屏不闪 + 榜单明细恢复八列表 |
| 12-13 | 13.7.4 | 手机端只留 24h + 榜单卡片化 |
| 12-13 | 工程底座 | 回收 4.75GB + 本地 Git + 版本校验 |
| 12-13 | 桌面端 POC | WebView2 独立窗口壳 + 稳定性加固（两条） |
| 12-13 | 13.7.6 | 修「整页正在加载」+ 手机设置并到覆盖行 |
| 12-13 | 13.7.5 | 手机去导航条 + K 线重做 + 修 5 秒网络拖慢 |
| 12-13 | 13.7.3 | 手机端版面 + 脚本 404 修复 |
| 12-12 | 13.7.2 | 修复安卓端导航全失效 |
| 12-12 | 13.7.1 | 换应用图标（暗色） |
| 12-12 | 文档体系建立 | 首次建立 AGENTS + .agents，版本不变 |
| — | 更早轮次 | 见 `PROMPT-全面优化.md` 按轮次留的任务单 |

---

## 2026-12-26 · README 补充内存与功耗实测

- 改动：`README.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：Windows 聚焦进程树实测：工作集 850.9 MB / 私有 1036.2 MB；20 秒采样整机 CPU 1.3%；GPU 采样 0

---

## 2026-12-26 · v13.8.9 · 优化更新 README：精简结构并对齐 13.8.9 现状

- 改动：`README.md`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\50-changelog.md`
- 验证：README 链接全部使用 huuohuo/fuyao-hot；check-all 退出 0（version + repo + docs）。
- 备注：修正安卓为 24h+高频、补充网页静态版与 ios/docs 构建步骤、修正服务默认监听 127.0.0.1

---

## 2026-12-26 · v13.8.9 · 腾讯云函数 fuyao-trigger 同步更名后的 GitHub 仓库地址并部署验证

- 改动：`HANDOFF-CURRENT.md`
- 改动：`腾讯云 SCF fuyao-trigger (控制台在线编辑)`
- 改动：`.agents\50-changelog.md`
- 验证：SCF 代码 /repos/huuohuo/fuyao-hot/actions/workflows/capture.yml/dispatches；部署成功；控制台测试返回 statusCode=204；Actions 运行 51894150473 workflow_dispatch completed success。
- 备注：环境变量 GH_TOKEN 未改；本地代码无对应源文件，改的是腾讯云控制台在线代码

---

## 2026-12-26 · v13.8.9 · 更名后逐字符复核：修复 ios/web-native.js 5 处旧源地址并重建 iOS/Pages

- 改动：`ios\web-native.js`
- 改动：`share-site\ios\index.html`
- 改动：`share-site\ios\trend.html`
- 改动：`share-site\ios\freq.html`
- 改动：`share-site\ios\limit.html`
- 改动：`share-site\ios\history.html`
- 改动：`docs\index.html`
- 改动：`docs\trend.html`
- 改动：`docs\freq.html`
- 改动：`docs\limit.html`
- 验证：全项目文本逐文件扫描旧名仅剩 HANDOFF/历史 changelog/归档公告/version.js 更名说明（均为有意保留）；ios/web-native.js 5 条云端源改 huuohuo/fuyao-hot；APK dex 无 DZM520 且含 huuohuo/fuyao-hot 与 huuohuo.github.io/fuyao-hot；APK 仅 assets/www/version.js 更名说明含旧名；重建 share-site/ios 与 docs 后 check-all 退出 0。
- 备注：此前批量替换遗漏根目录 ios/web-native.js（iOS 网页版本地服务端源）；现已同步加入推送白名单

---

## 2026-12-26 · v13.8.9 · GitHub 更名完成 huuohuo/fuyao-hot，全链路切换新地址

- 改动：`public\version.js`
- 改动：`public\*.html`
- 改动：`public\pages\*.js`
- 改动：`docs\*`
- 改动：`README.md`
- 改动：`server.js`
- 改动：`android\src\com\fuyao\hotreco\CloudSync.java`
- 改动：`scripts\publish.ps1`
- 改动：`scripts\check-release.ps1`
- 改动：`share-site\ios\*`
- 改动：`docs\notice.js`
- 验证：GitHub 用户名经设置页改为 huuohuo、仓库 PATCH 改为 fuyao-hot；全项目旧引用扫描仅剩 HANDOFF 旧说明/归档公告/历史 changelog；APK 13.8.9 签名且 dex 无 DZM520、CloudSync 指向 huuohuo/fuyao-hot；Release v13.8.9 两资产 SHA256 与 version.js 一致；固定 version.js 13.8.9、完成公告线上 SHA 99aac234…；8790 返回 13.8.9；check-all 退出 0。
- 备注：旧 dzm520.github.io 不跳转；publish.ps1 补 url 字段替换；install.cmd 以 GBK 重写并重打包 EXE

---

## 2026-12-25 · v13.8.8 · 托盘恢复空白/开屏卡顿/字号7档/历史公告 + 更名公告

- 改动：`desktop\FuyaoHotDesktop.cs`
- 改动：`android\src\com\fuyao\hotreco\Store.java`
- 改动：`android\src\com\fuyao\hotreco\MainActivity.java`
- 改动：`public\native.js`
- 改动：`public\dashboard.html`
- 改动：`public\shared-theme-ui.js`
- 改动：`public\shared-settings.js`
- 改动：`public\shared-notice.js`
- 改动：`docs\notice.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 验证：dev 壳托盘普通 4 轮+最大化 3 轮恢复页面（content check ratio=0.288/0.363）；native.js mock 新路径 recordsMeta[0] 1 次 record 0 次、旧 Native 回退 record 2 次；字号 7 档 1440/390 无横向溢出；历史公告 dashboard+freq 390 实测 2 条、旧公告不再弹；线上 notice.js 53s 生效 SHA 574c90fa…；APK 签名+dex 含 recordsMeta/recordsMetaJson；EXE/APK 已发 v13.8.8，check-all 与 check-release 全 PASS。无 adb，未做真机开屏耗时对比。
- 备注：本机 8790 实开自动弹出新更名公告；GitHub 实际改名（DZM520→huuohuo、仓库→fuyao-hot）未执行，version.js 链接仍为旧地址

---

## 2026-12-25 · v13.8.7 · 修复云端同步后记录列表命中 60 秒缓存迟迟不刷新

- 改动：`public\dashboard.html`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`public\download.html`
- 改动：`public\pages\*.js`
- 改动：`docs\download\version.js`
- 改动：`docs\download\index.html`
- 验证：基线复现：60s 内缓存时刷新列表 afterDays=0（全部 0 条）；修复后无头 Edge 1440×900 刷新 60 天/1377 条；真实 runCloudSync() 2.1s 完成后立即 60 天/1377 条；390×844、360×740 cached=0/forced=60 无横向溢出；APK 13.8.7（130807，1,666,114 B，sha256 510fa419…de3d）assets 含 loadRecords(force) 且无 freq/pages；EXE 35,319,808 B sha256 9c18c9ac…4a7a；publish.ps1 -SkipBuild 全链路 PASS（Release v13.8.7 两资产 sha 一致、主仓/固定清单/8790 均 13.8.7）；check-all.ps1 exit 0。
- 备注：本轮同时把 public/*.html 内残留 13.8.6 静态版本号/图标戳统一到 13.8.7 并重建 pages/docs；未改公告与数据。

---

## 2026-12-24 · v13.8.6 · 收尾清理旧安装包、构建中间产物与无头 Edge 缓存

- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\release.md`
- 验证：删除 dist-exe\FuyaoHotSetup-v1383/1384/1385-shell.exe、payload.zip(.bak)、setup-build.sed，安卓 out 除 FuyaoHotLocal.apk 外的中间产物、_shot_notice、工作区 live-verify.cjs、%TEMP% 无头 Edge 缓存 143 个目录（141.5 MB）与 6 张测试截图；保留 v1386 EXE（35,319,808 B sha256 c21336e8…）与 APK（1,666,114 B sha256 a386e13c…）校验未变；check-all 退出 0

---

## 2026-12-24 · v13.8.6 · 收尾清理临时文件

- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\50-changelog.md`
- 验证：删除临时 Edge profile 39 个 663.5 MB、Agent 工作区探针/截图/proxy 29 个 2.79 MB、_shot_notice 1.01 MB、dist-exe payload/payload.zip/payload.zip.bak/setup-build.sed 与旧版 v13.8.3/84/85 EXE 共约 123.5 MB；合计释放约 923.5 MB；保留 FuyaoHotSetup-v1386-shell.exe 与 FuyaoHotLocal.apk；check-all 退出 0，check-release.ps1 -LocalOnly 退出 0
- 备注：仅清理临时/旧构建产物，未动 data、runtime、_tools、GitHub Release 资产与当前 13.8.6 安装包。

---

## 2026-12-24 · v13.8.6 · 新增发布防漏检查脚本 check-release.ps1 并接入 publish.ps1

- 改动：`scripts\check-release.ps1`
- 改动：`scripts\publish.ps1`
- 改动：`.agents\release.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\50-changelog.md`
- 验证：check-release.ps1 对 v13.8.6 实跑全 PASS 退出 0（本地五处版本同源、apk/exe SHA256、changes、docs 下载页、Release latest 与两项资产 digest、主仓下载页 version.js+HTML、固定更新清单逐字一致、本机 8790）；将 -FixedUrl 指向错误清单时退出 1 并准确报「固定更新清单 version.js 与本地不一致（漏改）」，证明能拦住漏改；-LocalOnly 退出 0；publish.ps1 / check-release.ps1 经 PowerShell Parser 语法检查通过；check-all 退出 0
- 备注：publish.ps1 步骤 4d 自动同步组织仓库 version.js，末尾自动调用 check-release.ps1 -WaitSeconds 240；未改版本号。

---

## 2026-12-24 · v13.8.6 · 推送 GitHub 更名事项系统公告

- 改动：`docs\notice.js`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\50-changelog.md`
- 验证：publish-notice.ps1 校验通过并推送固定仓库 commit 868d5c19，线上 notice.js 49 秒生效且 SHA256 25a38edaf8140bf0d0f9b064f7fcf07fbb9515ae2ed26aca5a4fb99af7ba0712 与本地一致；无头 Edge 经本机 8790 实测 1440×900 与 390×844 弹窗自动打开、标题「GitHub 更名事项公告」/日期/正文/邮箱 2981447643@qq.com 正确，390 宽 box=362、docSw=390 无横向溢出；check-all 退出 0
- 备注：原测试公告已从清单移除；13.8.5+ 客户端将在 60 秒内或切回前台时收到新公告。

---

## 2026-12-24 · v13.8.6 · 回填 Release v13.8.5 / v13.8.4 更新日志

- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\50-changelog.md`
- 验证：GitHub Release API PATCH v13.8.5(id 496231430)/v13.8.4(id 496152567) 成功；匿名打开两个 Release 页面确认已显示「聚焦 v13.8.5 更新内容」「聚焦 v13.8.4 更新内容」及安装包/下载页；check-all 退出 0
- 备注：未改代码与版本号；仅更新 GitHub Release 正文和文档记录。

---

## 2026-12-24 · v13.8.6 · 手机高频自定义工具条 + 系统公告弹窗样式 + 更新日志

- 改动：`public\dashboard.html`
- 改动：`public\mobile-freq.js`
- 改动：`public\shared-notice.js`
- 改动：`scripts\test-notice.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\download.html`
- 改动：`scripts\publish.ps1`
- 改动：`android\AndroidManifest.xml`
- 改动：`docs\download\index.html`
- 改动：`docs\download\version.js`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\release.md`
- 改动：`.agents\pitfalls.md`
- 验证：node --check 通过；无头 Edge 经本机 8790 实测 390×844/360×800/320×720 高频页无横向溢出（docSw=视口宽、mfPageSw=374/344/304），自定义区间 12-02~12-04 返回 63 只/74 档、重置回 34 只/24 档，前1名排序/次数、显示 5 只/全部 34、搜索「平潭」展开 34 并高亮定位、浅色/深色 FuyaoBg 实时切换均通过；scripts\\test-notice.js 78 项断言全过（1440×900 / 390×844 / 360×740 / 320×568，boxBg rgb(26,31,39)）；APK 13.8.6 aapt versionCode=130806，assets 含 mobile-freq.js/shared-notice.js 且无旧页（sha256 a386e13c…）；EXE FuyaoHotSetup-v1386-shell.exe 35,319,808 B（sha256 c21336e8…）；Release v13.8.6 两资产 uploaded 且正文含 notes+changes；主仓 Pages version.js 与固定组织 version.js 均返回 13.8.6；check-all.ps1 退出 0
- 备注：无 adb/模拟器，未做 Android 真机 WebView 渲染验收；更新日志入口=下载页「更新日志」卡片 + GitHub Release 正文（version.js changes 单一来源），旧版本记录见 GitHub Releases。

---

## 2026-12-24 · v13.8.5 · 安卓 24h 连板/概念修复 + 手机高频页 + 功能键区整理

- 改动：`android\src\com\fuyao\hotreco\LimitLite.java`
- 改动：`android\src\com\fuyao\hotreco\MainActivity.java`
- 改动：`public\native.js`
- 改动：`public\dashboard.html`
- 改动：`public\mobile-freq.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`.agents\frontend.md`
- 改动：`.agents\arch.md`
- 改动：`.agents\release.md`
- 改动：`.agents\pitfalls.md`
- 验证：LimitLite/snapshotForDate 按记录日期抓东财 ZT/ZB/DT + 同花顺原因，盘前/周末回退，炸板用 zttj.days；Node VM 23 档×100 行与 PC /api/limit/day 对比，剩余差异仅 PC 空原因/炸板仅行业名；390×844 代理真实 8790 实测首行「2板 海洋养殖+水产加工+大健康」、#mfPage 20 只/无横向溢出/明暗主题同步、按钮顺序 覆盖→高频→设置；APK 13.8.5 aapt versionCode=130805、assets 含 mobile-freq.js/shared-notice.js 且无旧页；check-all 退出 0；GitHub Release v13.8.5 两资产 uploaded，固定版 version.js 返回 13.8.5
- 备注：APK 1,662,018 B sha256 76c26c78dcd0ec0a89c2c9143282176fadcf8f487b07fb037dcb4092bb5228e7；EXE 35,315,712 B sha256 78f73d6f146204aff108aae3d2d01d730c32f375d85d00b2c927a7334c036f68。手机高频内嵌 dashboard 不增加独立页面；环境无 adb/模拟器，未做真机渲染验收。

---

## 2026-12-24 · v13.8.5 · 系统公告 13.8.5 发布并推送首条测试公告

- 改动：`docs\notice.js`
- 验证：publish-notice.ps1 推送成功（commit 5435394c，Pages 44 秒生效）；全新 Edge 实测本机 8790 真实服务 12/12 通过：首屏约 1.8 秒弹窗、点「我知道了」写 fuyao_notice_ack_v1 后刷新不再弹，390×844 不溢出；截图 _shot_notice\live_online_*.png
- 备注：另一会话并发完成 13.8.5 APK/EXE 构建与 publish；线上 notice.js 已由空占位替换为测试公告 2026-12-24-v1385-test（SHA256 295c0105…）；老 13.8.4 收不到弹窗，需升级 13.8.5。

---

## 2026-12-24 · 系统公告远程推送组件就绪（未发版，等文案）

- 改动：`public\shared-notice.js`
- 改动：`public\dashboard.html`
- 改动：`public\trend.html`
- 改动：`public\freq.html`
- 改动：`public\limit.html`
- 改动：`public\history.html`
- 改动：`public\lianban.html`
- 改动：`public\notes.html`
- 改动：`public\pages\*.js`
- 改动：`docs\notice.js`
- 改动：`scripts\publish-notice.ps1`
- 改动：`scripts\test-notice.js`
- 改动：`.agents\arch.md`
- 改动：`.agents\release.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：隔离实例 18792 + 模拟清单 18793 + 无头 Edge：scripts\test-notice.js 78 项断言全过（1440x900 / 390x844 / 360x740 / 320x568；截图 _shot_notice\*.png）；publish-notice.ps1 -DryRun 通过；固定仓库 notice.js 空清单占位 GET 200；check-all 退出 0
- 备注：尚未升 13.8.5、未发版、未推送任何公告内容

---

## 2026-12-24 · v13.8.4 · 更新检查切到独立固定地址（GitHub Pages 过渡版）

- 改动：`public\update-check.js`
- 改动：`public\shared-settings.js`
- 改动：`public\dashboard.html`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`share-site\ios\*`
- 改动：`docs\*`
- 验证：固定地址 https://fuyao-hot-update.github.io/version.js 返回 13.8.4；旧 Pages 清单同步 13.8.4；Release v13.8.4 两资产 state=uploaded 且 size/sha 与本地一致；本机 8790 浏览器实测请求固定地址并显示当前 v13.8.4 · 已是最新；check-all 退出 0；APK versionCode=130804/versionName=13.8.4，assets/www 仅 dashboard/download/manual
- 备注：个人用户名与仓库名未改；固定清单仍指向当前 DZM520 仓库，改名后须同步更新固定清单里的 apk/exe/url；组织仓库通过内置浏览器提交（OAuth API 403）

---

## 2026-12-23 · 全站调字号错位 + 区块拖拽可缩小/不跳变修复（不改版本号）

- 改动：`public\shared-theme-ui.js`
- 改动：`public\shared-settings.js`
- 改动：`public\unified.css`
- 改动：`public\block-drag.js`
- 改动：`public\dashboard.html`
- 改动：`public\freq.html`
- 改动：`public\limit.html`
- 改动：`public\trend.html`
- 改动：`public\pages\*.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`docs\unified.css`
- 改动：`docs\shared-theme-ui.js`
- 改动：`docs\block-drag.js`
- 改动：`docs\index.html`
- 改动：`docs\freq.html`
- 改动：`docs\limit.html`
- 改动：`docs\trend.html`
- 改动：`share-site\ios\index.html`
- 改动：`share-site\ios\freq.html`
- 改动：`share-site\ios\limit.html`
- 改动：`share-site\ios\trend.html`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：7 页×0.88/1.12/1.25 doc 1440×900 无溢出；保存 6% 行比例+1.25 重载 main=shell=793.6875；实点 18px 150ms 对齐；行 -30→39.1/+60→122.2、列→160 分组保留；390×844 无横向溢出；docs 静态页 1.25 正常；check-all 退出 0（29/29、6/6）
- 备注：全站删除 body/CSS zoom，改 applyFontScale 逐条 font-size × 倍率；切换瞬间禁过渡；block-drag 行下限 40、列下限 160、字号变化释放行锁、行高锁两位小数；未升版本未重打包。

---

## 2026-12-23 · 笔记页字号缩放错位与本地标签重叠修复（不改版本号）

- 改动：`public\unified.css`
- 改动：`public\notes.html`
- 改动：`public\pages\*.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`docs\unified.css`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：本机 8790 安装版 CDP：1440×900 四档字号 .layout 恒为 [55.5,90.3,1320,795.8]、doc 1440×900、无横向溢出；本地标签与新建按钮重叠面积 0；390×844/360×740 四档无横向溢出且重叠 0；真实点击 18px 与 SPA 切笔记页布局稳定；check-all.ps1 退出 0（check-repo 29/29、check-docs 6/6）。
- 备注：按用户要求本轮不改版本号，不重打 APK/EXE；docs/unified.css 与安装版 public 已同步；写进 pitfalls #122。

---

## 2026-12-23 · 使用说明补充 PC 版与手机端差异（不升版本）

- 改动：`public\manual.html`
- 改动：`docs\manual\index.html`
- 改动：`scripts\check-repo.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 验证：CDP 1440/390/360 实测 10 章节、无文档横向溢出、对比表 5 行；check-repo 25 节含 #platforms 校验；本机 8790 与安装目录 manual.html 同哈希；线上 Pages 已更新并复查（commit cbd84633，/manual/ 返回 200 且含 #platforms）

---

## 2026-12-23 · v13.8.3 · 详细使用说明（单源三入口）与笔记页说明校正

- 改动：`public\manual.html`
- 改动：`public\download.html`
- 改动：`public\dashboard.html`
- 改动：`public\shared-settings.js`
- 改动：`public\pages\*.js`
- 改动：`server.js`
- 改动：`README.md`
- 改动：`scripts\build-pages.py`
- 改动：`scripts\check-repo.ps1`
- 改动：`dist-exe\install.cmd`
- 验证：手动+CDP 实测：桌面 1440×900 / 手机 390×844、360×740 无横向溢出；9 章节、清单 localStorage、搜索过滤、打印展开、移动目录点击收起通过；下载页 / README / 设置 / 安装器入口齐全；APK 1,904,576 B / EXE 35,295,232 B 重打并发布 Release v13.8.3，Pages 下载页与 /manual/ 更新；check-all 28+6 退出 0
- 备注：设计：一份内容源 public\manual.html，按「安装前 / 安装中 / 安装后」三阶段组织；下载页（装前）、安装器控制台地址（装中）、应用内设置与离线副本（装后）。纠正笔记页描述：全新安装默认本地模式 0 条、无图片上传；更新 README 同处。

---

## 2026-12-23 · v13.8.2 · Windows 安装包确认弹窗中文乱码修复

- 改动：`dist-exe\setup.sed`
- 改动：`dist-exe\build-setup.ps1`
- 改动：`scripts\check-repo.ps1`
- 改动：`public\version.js`
- 改动：`docs\download\version.js`
- 验证：重打 EXE（35,274,752 B / sha256 4c1ccc8f…e1cf）并替换 Release v13.8.2 同名资产，API digest 与本地一致；EXE 内 GBK 文案“即将安装「聚焦」到本机，是否继续？”/“聚焦”可检出，无“锟斤拷”；线上/本机 version.js 同步；check-all 通过
- 备注：根因：dist-exe\setup.sed 被存成 UTF-8 替换字符(EF BF BD)，build-setup.ps1 按 GBK 读取后 IExpress InstallPrompt/FriendlyName 变成“锟斤拷”；同时 setup.sed 的 SourceFiles0 还指向旧路径 E:\AI\DeepSeek。修法：从 git 恢复 GBK 文案、补齐 SourceFiles0，并在 build-setup.ps1 加编码/乱码校验、动态写 SourceFiles0，check-repo 新增第 24 节钉死 setup.sed/install.cmd/install.ps1 编码。

---

## 2026-12-23 · v13.8.2 · 修复桌面浅色渐变右侧黑线 + 恢复 GitHub Release 云端下载/下载页/README

- 改动：`public\unified.css`
- 改动：`public\theme-bg.js`
- 改动：`public\download.html`
- 改动：`public\version.js`
- 改动：`docs\download\index.html`
- 改动：`docs\download\version.js`
- 改动：`docs\download\preview.jpg`
- 改动：`README.md`
- 改动：`scripts\publish.ps1`
- 改动：`scripts\upload-apk.ps1`
- 改动：`scripts\check-repo.ps1`
- 改动：`scripts\make-release.ps1`
- 改动：`AGENTS.md`
- 改动：`.agents\release.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：1706×1066/1440×900 七页多主题右缘像素差≤2 无 #0b1220、导航对齐/滚动锁正常；390×844/360×740 无横向溢出；GitHub Release v13.8.2 两资产 size/digest 与本地一致；Pages 线上下载页与 version.js 实测新版直链；check-all 通过 26+6 项退出 0
- 备注：同版本 13.8.2 重新打包：APK 1,884,028B ede13c5f…39b5a；EXE 35,278,848B 96796ad2…ddb54；README/仓库简介已更新并推送 main

---

## 2026-12-23 · 复盘长图字体与清晰度精修

- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 验证：dpr2 浅色1440：预览画布1572x1154、弹窗820x711、保存下载PNG 1920x1410/2,524,234B；深色1440同尺寸；浅色390预览622x457、弹窗345x364；refreshOk=true
- 备注：未发版，安装版 public 已同步；FONT 改为 Segoe UI+雅黑同栈，预览按 clientWidth*DPR 原生绘制，导出离屏1.5x；连板/变化强制每行2只对齐成列

---

## 2026-12-23 · 复盘长图文字排版精修

- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 验证：浅色 1440 弹窗 820x711、canvas 786x577、card 818/818、PNG 2,543,135B；浅色 390 弹窗 345x364、canvas 311x228、card 343/343；深色 1440 同尺寸；refreshOk=true
- 备注：未发版，安装版 public 已同步；字号整体放大一档（标题36/区块25/正文20/名称25/情绪值32），修正下划线与数字单位空格，保持约4:3横向版式不超长

---

## 2026-12-23 · 复盘长图改横向紧凑版 + 浅色弹窗去黑框

- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 验证：浅色 1440 弹窗 820x643、canvas 786x510、card 818/818、cardBg #fff8f1；深色 1440 同尺寸 cardBg #141d2f；浅色 390 弹窗 345x337、canvas 311x202、card 343/343；导出 1920x1245 PNG 2,309,861B；refreshOk=true
- 备注：未发版，安装版 public 已同步；改为 1280 逻辑宽横向 3:2 布局（6 情绪卡一行+左连板/右 Top10+底部变化/题材并排），导出 1.5x；浅色弹窗卡片/遮罩/关闭按钮随主题

---

## 2026-12-23 · 复盘长图尺寸收回 + 配色跟随主题

- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 验证：浅色 1440 弹窗 860x864、canvas 817x1753、card 849/849；深色 1440 无溢出；浅色 390 弹窗 345x803、canvas 311x667、card 343/343；1920x4120 PNG 约 1.9MB；refreshOk=true
- 备注：未发版，安装版 public 已同步；reviewPalette() 按 body.on-light 取浅/深色，字号收回中档并保留 token 换行/表头分列

---

## 2026-12-23 · v13.8.2 · 复盘长图可读性优化：2x高清导出、放大字号、防拆股名

- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：无头 Edge 实测：导出 1920×4608 / 2,277,591 B；1440 弹窗 960×864、canvas 917×2201、card scrollW/clientW 949/949；390 弹窗 345×808、canvas 302×725、card 334/334；重新生成 refreshOk=true；安装版 dashboard.html 与仓库 SHA256 一致；check-all.ps1 退出 0
- 备注：未发版；仅改复盘长图画布与弹窗宽度，其他页面不动

---

## 2026-12-22 · v13.8.2 · 收尾清理临时文件与构建中间产物

- 改动：`HANDOFF-CURRENT.md`
- 改动：`已删除 dist-exe\payload.zip`
- 改动：`dist-exe\setup-build.sed`
- 改动：`fuyao-build\app\out 中间产物`
- 改动：`data\.tmp`
- 改动：`data\_src-diff.json`
- 改动：`data 旧日志`
- 改动：`%TEMP%\apk_{patch`
- 改动：`ren`
- 改动：`up}.json`
- 验证：释放 39.69 MB；APK SHA256=b1be5df93ccb2876a5a0a45dd7c492acf84d776d2885e3b9f987f318156ed87f、EXE SHA256=25a99d02107e6c7250d8ccdb0c00efee86be08fef5063de9b272b9e9296fd6a3，均与 public\version.js 一致；/api/status=13.8.2；check-all 通过 26+6 项退出 0
- 备注：仅保留最终 APK/EXE、构建暂存与备份；中间文件可由 build-local.ps1 / build-setup.ps1 自动再生

---

## 2026-12-22 · v13.8.2 · 纠正云端留包：清空 Release 安装包，改为本地出包+网盘分发

- 改动：`AGENTS.md`
- 改动：`README.md`
- 改动：`.agents\release.md`
- 改动：`.agents\pitfalls.md`
- 改动：`scripts\publish.ps1`
- 改动：`scripts\upload-apk.ps1`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\check-repo.ps1`
- 改动：`public\version.js`
- 改动：`public\download.html`
- 改动：`public\update-check.js`
- 改动：`docs\download\version.js`
- 改动：`docs\download\index.html`
- 改动：`HANDOFF-CURRENT.md`
- 验证：GitHub API 查 6 个 Release 的 assets 均为 0；本地 APK/EXE SHA 与 public\version.js 一致；线上 raw main 与本机 8790 的 version.js 返回 13.8.2 且 apk/exe 为空；下载页不含 releases/latest/download 且显示网盘分发；check-all 通过 26+6 项退出 0
- 备注：云端 GitHub Release 不再保留 APK/EXE；本地两个 13.8.2 包保留供用户上传网盘；publish.ps1/upload-apk.ps1 已去上传并加 check-repo 第23节拦截

---

## 2026-12-22 · v13.8.2 · 手机版设置面板适配 + 13.8.2 发版

- 改动：`public\shared-theme-ui.js`
- 改动：`public\shared-settings.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`public\freq.html`
- 改动：`public\limit.html`
- 改动：`public\notes.html`
- 改动：`public\trend.html`
- 改动：`public\pages\*.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`docs\download\version.js`
- 改动：`docs\download\index.html`
- 改动：`scripts\publish.ps1`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\upload-apk.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 验证：390×844/360×740 设置浮窗全宽无横向溢出（docScrollW=390/360），1440×900 桌面双栏 1040×720 不变；APK 内含新 CSS；Release v13.8.2 双资产 sha 校验一致；线上/本机 /api/status 均 13.8.2；check-version 通过
- 备注：窄屏改为顶部横向分类导航 + 全宽单列内容，取消左右挤压；EXE 上传增加重试

---

## 2026-12-22 · v13.8.1 · 修复桌面 FuyaoHot 快捷方式仍显示旧白猫图标（清 Explorer 图标缓存）

- 改动：`桌面 D:\m\OneDrive\Desktop\FuyaoHot.lnk`
- 改动：`%LOCALAPPDATA%\Microsoft\Windows\Explorer\iconcache_*.db`
- 验证：快捷方式 target=E:\AppStoreDownload\聚焦\FuyaoHot.exe（311296 B，内嵌新图标）；删除 16 个旧 iconcache 文件并重启 explorer 后，SHGetFileInfo 读取快捷方式图标=红龙新图标（与 exe 图标一致）；explorer 运行正常（2 进程），图标缓存已重建 15 个文件
- 备注：根因：桌面快捷方式其实已指向新 exe，但 OneDrive 桌面（D:\m\OneDrive\Desktop）不在之前检查范围，且 Windows Explorer 图标缓存仍是旧白猫图；清缓存后系统实际取到新图标。

---

## 2026-12-22 · v13.8.1 · 修复下载页图标仍为旧版（补传图标资源 + 版本戳防缓存）

- 改动：`scripts/publish.ps1`
- 改动：`docs/download/index.html`
- 改动：`docs/download/favicon.ico`
- 改动：`docs/download/icon-192.png`
- 改动：`docs/download/icon-512.png`
- 改动：`docs/favicon.ico`
- 改动：`docs/icon-192.png`
- 改动：`docs/icon-512.png`
- 改动：`docs/apple-touch-icon.png`
- 改动：`public/dashboard.html`
- 改动：`public/freq.html`
- 改动：`public/limit.html`
- 改动：`public/trend.html`
- 改动：`public/notes.html`
- 改动：`public/download.html`
- 改动：`public/pages/*`
- 验证：raw main/docs 与 GitHub Pages 的 docs/download favicon.ico(8a433ed0…)/icon-192.png(dedb5c50…)/icon-512.png(3b72e1a9…) 与本地逐字节一致；下载页 headless Edge 截图已显示红龙新图标；download/index.html 的 icon link 带 ?v=13.8.1；本机安装版 HTML 已同步；check-all 通过退出 0
- 备注：根因：publish.ps1 只更新 version.js/index.html，从未上传图标资产，线上 docs/download 仍是旧头像图标；另把 6 个页面 favicon 查询串从 ?v=2 升到 ?v=13.8.1，Start Menu 快捷方式图标改为指向 FuyaoHot.exe 内嵌图标并刷新图标缓存。

---

## 2026-12-22 · v13.8.1 · 体验重构：设置双栏浮窗/全站大区块拖拽/自定义保留天数/笔记整页重写/历史当时信息/新图标

- 改动：`public/shared-settings.js`
- 改动：`public/shared-theme-ui.js`
- 改动：`public/shared-nav.js`
- 改动：`public/shared-sync.js`
- 改动：`public/block-drag.js`
- 改动：`public/notes.html`
- 改动：`public/history.html`
- 改动：`public/trend.html`
- 改动：`public/freq.html`
- 改动：`public/limit.html`
- 改动：`public/lianban.html`
- 改动：`public/dashboard.html`
- 改动：`public/version.js`
- 改动：`public/sw.js`
- 改动：`server.js`
- 改动：`scripts/sync-app.ps1`
- 改动：`scripts/publish.ps1`
- 验证：headless Edge 1440x900 七页实测：每页均可拖拽大区块（/ shell+main、trend 3行、freq 2行、limit shell 7行+cols、lianban 3行+图卡、notes 列表↔正文、history 两列），无可见分割线/阴影；设置入口五分类齐全（notes/trend/data 面板截图与 /api/storage、/api/retention 实测 500/60 天）；check-all 通过（version 13.8.1/versionCode 130801）；APK 1,629,107 B sha256 3b9446b8…；EXE 35,274,752 B sha256 cdd3a20e…；Release v13.8.1 两资产 digest 与线上 version.js 一致
- 备注：设计调整：区块拖拽只对大区块生效（列2~4且每列宽≥240/高≥180；行2~8且每行高≥58），去掉卡片网格/列表行等小区块；handle 全透明无分割线无阴影；设置面板逻辑收口到 shared-settings.js（与 24h #setModal 同款）；sync-app -Restart 现在会先停旧 node 服务，避免 /api/status 版本停在旧值。

---

## 2026-12-22 · v13.8.0 · 运营增强版：存储看板/分时归档/一键恢复/体检缓存/每日巡检/CSV导入/复盘长图/新图标/发版

- 改动：`server.js`
- 改动：`lib/minute-archive.js`
- 改动：`lib/minute-import.js`
- 改动：`public/dashboard.html`
- 改动：`public/version.js`
- 改动：`public/sw.js`
- 改动：`scripts/make-icons.ps1`
- 改动：`scripts/ico-extract.js`
- 改动：`scripts/check-version.ps1`
- 改动：`scripts/make-release.ps1`
- 改动：`scripts/upload-apk.ps1`
- 改动：`scripts/publish.ps1`
- 改动：`scripts/daily-check.ps1`
- 改动：`scripts/install-daily-check.ps1`
- 改动：`scripts/test-minute-tools.js`
- 改动：`scripts/test-ops-api.js`
- 改动：`dist-exe/build-setup.ps1`
- 改动：`.github/workflows/check.yml`
- 验证：check-all.ps1 EXIT 0；daily-check.ps1 OK；test-minute-tools/test-ops-api 全过；生产自动归档 5563/5563 组 38881 文件 0 错；data-health 冷 796ms/缓存 0ms；release v13.8.0 两资产 sha 与本地一致；无头 Edge PC/手机实测设置面板与复盘长图

---

## 2026-12-22 · 修复云端同步提示误报（按去重后小时点判全覆盖并显示同小时跳过）

- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：POST /api/cloud/sync 实测 1318→1259 小时点（1251 同条+8 同小时已覆盖）、时点连板 106=101+5；无头 Edge runCloudSync() 新文案无错；check-all.ps1 退出 0
- 备注：仅提示文案/判据修复，同步数据本身零缺失；安装版 public 已同步，桌面旧 iframe 重开/切页生效

---

## 2026-12-20 · 清理 FuyaoCloudEmSync 计划任务（复查确认已不存在）

- 验证：schtasks /Query /TN FuyaoCloudEmSync 返回系统找不到文件（exit 1）；Get-ScheduledTask 全量 Actions 无 fuyao/FuyaoHot 引用；check-all.ps1 退出 0
- 备注：执行 Unregister-ScheduledTask 时任务已不在列表中，未再需要提权；HANDOFF 已按实际状态修正

---

## 2026-12-20 · 整体迁移到 E:\AI\FuyaoHot（路径更新 + data 联接修复）

- 改动：`fuyao247（37 个脚本/文档路径）、fuyao-build（build-local.sh/build.sh/t.js）、fuyao-actions（配置说明）、E:\AppStoreDownload\聚焦\data（Junction）`
- 验证：迁移前后文件数与字节一致（fuyao247 371009 / 7733250064B；fuyao-build 11854 / 711253343B；fuyao-actions 20 / 316521B）；旧路径活动引用 0；check-all.ps1 退出 0（repo 24 项+docs 6 项）；git HEAD 59043c1 可读；JDK 17.0.2 / aapt2 2.19 / android.jar 新路径可用；服务重启后 /api/status ok 13.7.39 recordCount=1250、dashboard.html 200、/api/records 首条 2026-12-20_12-00
- 备注：安装版 data Junction 已改指 E:\AI\FuyaoHot\fuyao247\data，server.js 已同步并重启；系统计划任务 FuyaoCloudEmSync 因非管理员拒绝访问未改动（其指向的 sync-cloud-em.cmd 迁移前已不存在）；未发版

---

## 2026-12-20 · 收尾清理临时探针与无头 Edge 缓存

- 验证：清理 Temp 下 229 个无头 Edge 临时配置目录与 127 个探针脚本/截图/日志，释放约 6.3GB；临时目录无本项目脚本残留；check-all.ps1 退出 0
- 备注：只清理本轮及此前会话生成的临时测试产物，未改动仓库源码、data、_tools、runtime 与安装目录；安装版 13.7.39 未发版状态不变

---

## 2026-12-20 · v13.7.39（未发版） · K 线侧栏收起/展开重画 + 左右拖动推倒重做 GPU 平移

- 改动：`public\shared-kline.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：kline_drag_v2_probe FAILED=0（拖动中零重建/跨重排日期误差0.06px/均绘制1.6~2.0ms/边界/指标/双击）；触摸横滑与双击捏合探针 FAILED=0；side_toggle_probe FAILED=0；kline_entries_verify 四入口 PASS；check-all.ps1 退出 0（repo 24 项、docs 6 项）
- 备注：侧栏切换后按新宽重画（relayoutChart+ResizeObserver）；旧 drag/pan/touch*/drawIndPanel 删除，改固定底层+可平移层 translate3d、PAN_BUF=40、PAN_YLOOK=12、clip 横向整条 panW、刻度全局对齐；触摸统一 Pointer Events；未发版

---

## 2026-12-20 · 高频/排名页加载优化（死抓取删除+区间单请求+预览缓存）

- 改动：`server.js`
- 改动：`public\freq.js`
- 改动：`public\trend.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：freq 24h ready 915→234ms / 5天 1107→251ms / 全部 4740→573ms；trend 449→322ms 且冷预览不阻塞首图；parity 24h/120h/all PASS；freq_hscroll/touch/drag_jank、kline_entries 四入口 PASS；check-all 退出 0；正式服务已重启并同步安装目录
- 备注：未发版 13.7.39；桌面壳 renderer 重载后生效；Android 旧桥走 buildLocalLegacy 回退

---

## 2026-12-19 · 13.7.39 横向滑动轮·推倒重做 GPU transform

- 改动：`public\freq-seq.js`
- 改动：`public\freq.js`
- 改动：`public\trend.js`
- 改动：`public\freq.html`
- 改动：`public\trend.html`
- 改动：`scripts\check-repo.ps1`
- 改动：`scripts\build-pages.py`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：freq_hscroll_probe freq/trend 1707/1440 全PASS; freq_touch_probe 390/360 全PASS; freq_drag_jank sc=0 seqSc=0 spreadMax=0 backSteps=0 sl0=350 LayoutCount=0 ScriptDuration 0.086/0.088s; check-all 退出0
- 备注：用户反馈仍旧一卡一卡并要求推倒重来、删除旧逻辑规则：删除 freq.js/trend.js 旧 _seqX/scroll 同步/拖动代码与旧 check-repo 断言；新增共享 freq-seq.js（裁剪窗 + .freq-seq-in translate3d GPU 平移、单偏移、不写 scrollLeft、Pointer Events 鼠标/触摸统一、rAF 每帧一轮 transform）；pages 已重建、安装目录已同步、旧规则 pitfalls #106 与 HANDOFF 已改写

---

## 2026-12-19 · 13.7.39 横向滑动轮·拖动平滑化

- 改动：`public\freq.js`
- 改动：`public\trend.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：freq_drag_jank: sc 3500→1568, 可视行 visSpreadMax=0, backSteps=0, 松手50行同步350; freq_hscroll_probe freq/trend 全PASS; check-all 退出0
- 备注：用户反馈「拖动一卡一卡的」：pointermove 只记坐标、rAF 每帧最多一次 applySeqX、_seqX 唯一真源忽略 scroll 回声、拖动中只刷可视行、松手全量补齐；第18节钉死并禁回直写；安装目录已同步，待重载桌面壳 renderer

---

## 2026-12-19 · 名次序列鼠标拖动横向滑动

- 改动：`public\freq.js`
- 改动：`public\trend.js`
- 改动：`public\freq.html`
- 改动：`public\trend.html`
- 改动：`scripts\check-repo.ps1`
- 验证：freq_hscroll_probe.mjs freq/trend 全 PASS（拖 140px、全行同步、不误触发聚焦、竖轮 200、Shift 80、触控板横滑 120、点击开 K 线）；check-all.ps1 退出 0（repo 21、docs 6）
- 备注：pages 快照已重建并同步安装目录；pitfalls #106；版本保持 13.7.39 未发版

---

## 2026-12-19 · K 线侧栏热度破折号与打开卡顿修复

- 改动：`public\shared-kline.js`
- 改动：`scripts\check-repo.ps1`
- 验证：kline_fix_verify.mjs 17 项全 PASS（无破折号/无周末空分时/请求 13 条共 92~324ms/历史日 24.33万/弹窗 1440×777）；trend/limit/dashboard/history 四入口回归通过；check-all.ps1 退出 0（repo 20、docs 6）
- 备注：写入 pitfalls #105 与 HANDOFF；shared-kline.js 已同步 E:\AppStoreDownload\聚焦，SHA256 一致；未发版，版本保持 13.7.39

---

## 2026-12-19 · K 线展开弹窗留边浮动不占满屏 + 常驻父页版本戳重载

- 改动：`public\shared-kline.js`
- 改动：`public\spa-nav.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：1707×996 卡片 1440×777 边距 129/138/110/110（改前 1674×860 仅 12/21 边距）；1440×900 1238×702；1920×1080 1440×800；800×900 688×804；390×844 保持全屏；版本戳变化切回常驻页整页重载 marker 丢失
- 备注：桌面端 width:min(1440px,86vw)、height:min(800px,78vh)、max-height:calc(100vh - 96px)；手机全屏不变；未 bump 版本

---

## 2026-12-19 · 高频页滑动不了根因修复：SPA 常驻 iframe 按静态资源版本戳自动重载

- 改动：`server.js`
- 改动：`public\spa-nav.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：1707×996 与 1350×1030 新建 SPA iframe 30 行滚轮 0→240；改 mtime 后 trace 出现 stamp 变化、当前页不打断，切 trend→freq 触发 reload#freq 且 src 带 fnv、重载后滚轮 0→240；桌面壳 WebView2 自动 Reload 新 renderer 21:09:20 启动
- 备注：根因：桌面壳 17:54 启动的常驻 iframe 停留在 19:24 前的旧 unified.css；非列表样式本身问题。未 bump 版本

---

## 2026-12-19 · 补齐 2026-11-24 15:05 连板快照缺失的天安新材并重算派生字段

- 改动：`data\limit\2026-11-24_15-05.json`
- 改动：`data\backups\manual-2026-11-24_15-05.before-603725.json`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：原 54 行派生复算与快照逐字段一致；补 603725 后 /api/limit/day?id=2026-11-24_15-05 count 54→55 含 603725，/api/limit?date=2026-11-24 series limitUp55/brokenRate55.6/score55；dashboard previewRecord 2026-11-24_15-00 limitStreak[603725] 1天1板/09:33/炸板1；audit-limit-day --since=2026-11-13 退出0

---

## 2026-12-19 · pstack 全量复查 13.7.39：修复排名页无日期 K 线侧栏热度全为—与连板审计脚本两处假阳性

- 改动：`public\shared-kline.js`
- 改动：`scripts\audit-limit-day.mjs`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：trend.html 1600×960 首三行热度 11.75万/8.25万/8.16万；audit-limit-day 11-13 起 897 档与全量 1244 档均退出 0 且 missing/notLimitMapped/countMismatch/apiErrors=0；7 页 console/net error=0；全量 1244 档真实涨停价扫描 MISSING=0；check-all 退出 0（repo 18 项、docs 6 项）

---

## 2026-12-19 · 修复高频滚动、K线左栏与搜索配色、缺失交易日连板回补

- 改动：`server.js`
- 改动：`lib\limit-pool.js`
- 改动：`public\unified.css`
- 改动：`public\freq.js`
- 改动：`public\freq.html`
- 改动：`public\trend.html`
- 改动：`public\dashboard.html`
- 改动：`public\stock-search.js`
- 改动：`public\shared-kline.js`
- 改动：`public\pages\*`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：1920×1200 高频30行内部滚动 maxScroll=120 且 bottom=1156≤1200；普通滚轮 defaultPrevented=false；浅色K线弹窗 1576×860/侧栏352/13SVG/选中橙柔光/价格 #c62828；浅色搜索下拉 fs-pop on 白底 rgba(20,44,74,.055) 输入框；11-23 21:00 好当家 streak=2/8天5板/首封14:34、盛剑科技5、真视通5；11-24 回补算法与本地快照 54/54 一致；check-all 退出 0（17 repo + 6 docs）

---

## 2026-12-19 · K线弹窗新增左侧分时预览列表并修复高频历史区间定位

- 改动：`public/shared-kline.js`
- 改动：`public/freq.js`
- 改动：`public/freq.html`
- 改动：`public/dashboard.html`
- 改动：`public/limit.html`
- 改动：`public/pages/*`
- 改动：`scripts/check-repo.ps1`
- 改动：`.agents/pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：node --check；1440/1600/800/390/360 无头实测；高频11-17~11-19点九阳股份定位11-19并保持侧栏切换；SPA trend iframe 卡片1416×860/侧栏331/13SVG；check-all 退出0

---

## 2026-12-19 · v13.7.39 · 打开 K 线卡顿修复：撤销隐藏父导航/改父 body 类，改 iframe 层级覆盖

- 改动：`public\shared-kline.js`
- 改动：`public\spa-nav.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`scripts\check-repo.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 改动：`.agents\frontend.md`
- 验证：13.7.39：常驻页与 trend iframe 打开弹窗父导航 visibility 保持 visible、父 body class 无变化、iframe 加 fn-kline-top 且 z-index=100001、关闭回 5；卡片 1320×761、SVG 1318×558；APK 130739/EXE sha ccc4ca62…/Pages bdd525f/Release 488965962；check-all 待本轮复跑

---

## 2026-12-19 · v13.7.38 · 目标日影线清晰化、分时 09:30 开盘锚点与 K 线弹窗全站统一放大

- 改动：`public\shared-kline.js`
- 改动：`public\spa-nav.js`
- 改动：`scripts\import-minute.py`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\frontend.md`
- 改动：`public\pages\*.js`
- 改动：`docs\*`
- 改动：`share-site\ios\*`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：CDP 无头 1440/390/360：002119、600410 2026-11-18 目标日定位虚线分 2 段且与目标影线间隔 3px、目标影线 2px 圆头；002343 2026-10-16 分时价格线与均价线首点重合 x=47,y=30.8，光标 09:30=9.65/均价9.65、09:31=9.43/均价9.72；dashboard 常驻页与 trend iframe 打开 K 线父导航 visibility:hidden、卡片 1320×761、SVG 1318×558，关闭恢复、1440×900 截图一致；APK aapt 130738/13.7.38、27 个 assets/www 无被裁页；EXE payload 含三项修复代码；线上 Pages version.js/download/version.js=13.7.38 且 shared-kline 含 withOpenAnchor/fnKlineOpen/pinLine/1320px；Release v13.7.38（id 488951586）APK 905299283 / EXE 905300080 size/digest 一致；本机 8790 /api/status=13.7.38 recordCount=1236 backup.keep=500；check-all 退出 0
- 备注：旧 Release 保留最近三版 38/37/36；APK/EXE 内的 version.js 自身哈希为打包前快照属正常，线上 Pages 与 8790 文本为准

---

## 2026-12-19 · v13.7.37 · 历史日期日 K 定位到最右端

- 改动：`public\shared-kline.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`public\pages\*.js`
- 改动：`docs\*`
- 改动：`share-site\ios\*`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：CDP 无头 1440×900/390×844/360×740 三档 history.html?date=2026-11-18 目标日定位带中心与最右根中心误差 ≤0.2px；下一名保持 2026-11-18 贴右；无日期入口仍显示最新 2026-12-18 且无 pin 带；已安装 8790 复测通过；check-all 退出 0；Release v13.7.37（APK 905217624 / EXE 905218518）size/digest 与线上 version.js 一致；8790 /api/status=13.7.37
- 备注：只改初始化视窗对齐与视窗根数上限，指标/缩放/拖动交互未动；旧 Release 清到最近三版（37/36/35）

---

## 2026-12-19 · v13.7.36 · 历史热榜名次连续编号

- 改动：`server.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`public\pages\*.js`
- 改动：`docs\*`
- 改动：`share-site\ios\*`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：源码临时服务与已安装 8790 的 /api/hot-history?date=2026-02-04 均返回 30 条连续 rank 1..30；CDP 1440×900 验证 history.html DOM 编号 1..30，K 线 10/30→11/30 且定位带保留；check-all 退出 0；Release v13.7.36（APK 904852238 / EXE 904853078）size/digest 与线上 version.js 一致；8790 /api/status=13.7.36
- 备注：仅服务端重排展示序号，不改数据来源；旧 Release 清到最近三版（36/35/34）

---

## 2026-12-19 · v13.7.35 · 排名页 K 线名次切换同步 + 日 K 影线修复

- 改动：`public\shared-kline.js`
- 改动：`public\trend.js`
- 改动：`public\trend.html`
- 改动：`public\freq.js`
- 改动：`public\freq.html`
- 改动：`public\history.html`
- 改动：`public\limit.html`
- 改动：`ios\build-ios.py`
- 改动：`scripts\build-pages.py`
- 改动：`scripts\clean-old-releases.ps1`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 改动：`.agents\release.md`
- 验证：20 项 CDP 名单切换回归 + history 定位 + SPA iframe + docs 静态站 limit 1/37→2/37 全 PASS；check-version/check-all 退出 0；Release v13.7.35（APK 904799816 / EXE 904800657）size/digest 与线上 version.js 一致；本机 8790 /api/status=13.7.35
- 备注：13.7.34 补传 EXE 资产（id 904761537）；Pages commit d68aa815；保留最近 3 个 Release（35/34/33）

---

## 2026-12-19 · v13.7.33 · 13.7.33 历史分时导入新增每日自动导入

- 改动：`lib/minute-import.js`
- 改动：`server.js`
- 改动：`public/dashboard.html`
- 验证：Node 增量实测：首次 66 日、已覆盖 upToDate=1、删一日只补 1 日；服务自动调度真实 vipdoc 5590 只 upToDate、隔离 vipdoc 自动写入 66 日；CDP 1440 开关 off/on、390 无溢出；check-all 退出 0

---

## 2026-12-19 · v13.7.32 · 13.7.32 应用内历史分时导入

- 改动：`lib/minute-import.js`
- 改动：`server.js`
- 改动：`public/dashboard.html`
- 验证：Node 导入接口实测：无效路径 400；600410.SH force 66 日 1.4s；601091.SH 61 日 preNoLimit；CDP 无头设置抽屉点击开始导入完成；check-all 退出 0

---

## 2026-12-19 · 补充导入通达信 10/20–12/18 历史分时（全量范围 66 个交易日，新增 44 日）

- 改动：`data\minute\**（不入库）`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：增量导入 written=245,598 skipped=122,282 errors=[]，另强制覆盖旧东财/新浪缓存 292 个（111 只，校验 0 残留）；总缓存 367,880 文件 / 6.66 GB，覆盖 2026-09-10~2026-12-18 共 66 日；/api/minute 实测 600410.SH 20261218 src=tdx gran=1 pre=21.23 n=240、000001.SH 20261218、300750.SZ 20261103、920992.BJ 20261218 均正常
- 备注：通达信新下载 minline/fzline 各 9544 文件覆盖 66 日；默认只导 1 分钟，5 分钟同日期完全重叠且会覆盖同路径未导；新发现除权 603596.SH 20261110、688809.SH 20261023 标 preEst；check-all 退出 0

---

## 2026-12-19 · v13.7.31 · 历史分时导入（通达信 lc1/lc5 + CSV）与昨收校验兼容

- 改动：`scripts\import-minute.py`
- 改动：`server.js`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 验证：全量导入 5576 只/121,990 文件 2.22GB；/api/minute 601091.SH 20260918 pre=20.8 preNoLimit 240点、001225.SZ 20260923 preEst、600410.SH 20260910 pre=14.22 均 ok；CSV 单测通过；Release v13.7.31 id=488250859 两资产 digest 与本地一致；Pages commit 0f5fa9e；本机 /api/status=13.7.31；check-all 退出 0
- 备注：通达信 vipdoc 只覆盖 2026-09-10~2026-10-19 共 22 日、无 .lc5；默认导 A 股+7 指数，--all 可含 ETF/债券/板块；除权 10 天 preEst，次新前 5 日 4 天 preNoLimit 保留真实 pre；server preLooksBad 信任 src=tdx/csv。APK 1,129,113B sha dee7deee...；EXE 34,684,928B sha ff67bd0a...

---

## 2026-12-19 · v13.7.30 · 日K加载修复+防误触分时

- 改动：`public/shared-kline.js`
- 改动：`server.js`
- 改动：`version 五处`
- 改动：`docs`
- 改动：`HANDOFF`
- 改动：`.agents`
- 验证：CDP加载态/超时重试/单击双击/移动端双击; /api/kline 冷2.0s缓存0.15s; check-all 0; Pages/Release 校验
- 备注：K线弹窗加载中不再空白与残留均线；12s超时+重试；单击不再误进分时改为双击；/api/kline 60s缓存+东财/新浪兜底

---

## 2026-12-19 · v13.7.29 · 历史档点股票日K自动定位当天并高亮

- 改动：`public\shared-kline.js`
- 改动：`public\dashboard.html`
- 改动：`public\trend.html`
- 改动：`public\trend.js`
- 改动：`public\limit.html`
- 改动：`public\pages\*`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\download.html`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\make-release.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：CDP 实测（1440×900/390×844/360×740）：24h ?rec=2026-11-20_15-00 点九阳股份 meta=11-20、橙带+虚线高亮；默认最新档无高亮不变；周末档 11-21 回退到 11-20；真实点击路径 10-28 档点襄阳轴承定位 10-28；趋势页选列后点 kl-name 定位 12-02；history 11-20/11-21（回退周五）正常；limit 历史快照 2026-12-11 点银宝山新由停在最新修复为 12-11 且显示炸板；check-all 通过；Release v13.7.29 两资产 digest 一致；Pages b50ec7d 线上 shared-kline 含 pinDate、download/version.js=13.7.29+两 sha；本机 8790 /api/status version=13.7.29、安装目录已同步并重启壳
- 备注：EXE 34,684,928 B sha d6657931… / APK 1,367,789 B sha b6730907…；Release id 488163803；修 limit.html 读 state.data.tradeDate 不存在导致 pin 静默失效（记坑 #84）

---

## 2026-12-18 · v13.7.28 · 时间段双月区间选择器（先开始后结束立即生效）+ 备份保留 500 天

- 改动：`public\shared-nav.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`public\download.html`
- 改动：`public\pages\*`
- 改动：`server.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：CDP 实测 freq/trend/limit 双月区间：先点开始再点结束立即回填+URL 更新、重开回显、反序自动对调、同日 00:00~23:59、改时分即时生效、点外部关闭；history 单日期弹窗不受影响；SPA iframe 内正常；1440×900 / 390×844 / 360×740 无溢出；明暗主题正常。备份：510 假备份+真备份重打 511→500 裁剪并记日志，API backup.keep=500。check-all 12+6 通过；Release v13.7.28 两资产 digest 一致；Pages 1e6fdb1 线上校验含 __FUYAO_RANGEPICKER__ 与 13.7.28 sha
- 备注：EXE 34,680,832 B sha c04d08c8… / APK 1,367,789 B sha 0903f3b3…；删旧 v13727 安装包与 payload.zip.bak；服务 13.7.28 在线，安装目录已同步并重启壳

---

## 2026-12-18 · v13.7.27 · 收尾清理：删旧自启入口/死页残留/一次性备份/Pages 构建残留

- 改动：`scripts/dev.ps1`
- 改动：`start.ps1`
- 改动：`start.cmd`
- 改动：`supervisor.ps1`
- 改动：`HANDOFF-CURRENT.md`
- 验证：check-all 12+6 通过；dev.ps1 全绿（版本13.7.27/自启 run/8790 监听）；整仓 451.2→430.3 MB
- 备注：删除清单：enable-24h/install-autostart/uninstall-autostart/start-supervisor.vbs/start-hidden.vbs/一键开启cmd/restart-elevated/ios-limit-web/_bak_data_merge/_archive/docs-records/docs-times.json；保留 start 与 restart-fuyao

---

## 2026-12-18 · v13.7.27 · 13.7.27 全部优化：每日备份/下载 SHA 校验/连板快照重试/状态提速/清死数据/自启误报

- 改动：`server.js`
- 改动：`public/download.html`
- 改动：`public/version.js`
- 改动：`public/sw.js`
- 改动：`public/dashboard.html`
- 改动：`android/AndroidManifest.xml`
- 改动：`scripts/build-pages.py`
- 改动：`scripts/publish-pages-mobile-desktop.ps1`
- 改动：`scripts/remove-legacy-autostart.ps1`
- 改动：`.agents/pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：status 中位 6ms（原139ms）；POST /api/backup 生成 3.3MB/1709 条目并解包校验 config.json；APK/EXE 实算 SHA 与 version.js 一致、篡改样本不等；COM 枚举无 Fuyao 计划任务且 /api/autostart tasks=[]；check-all 12+6 通过；线上 /download/ 已 13.7.27 含校验按钮
- 备注：minute 目录被 K 线使用不删；records.bak/lhb 删前归档 _archive/dead-data-20261218.zip；taskExists 不再把拒绝访问当存在

---

## 2026-12-18 · v13.7.26 · 自启开关彻底堵住旧版 SYSTEM 计划任务 + 重打包

- 改动：`supervisor.ps1`
- 改动：`server.js`
- 改动：`dist-exe\build-setup.ps1`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\dashboard.html`
- 改动：`android\AndroidManifest.xml`
- 改动：`docs\*`
- 验证：实测 OFF：Run 删除、autostart.off.flag 写入；旧任务入口 supervisor.ps1 1181ms 退出(exit 0)、旧 FuyaoHot.exe --min 461ms 退出(exit 0)，均不再拉起服务/抓到数据；实测 ON：Run 恢复为 "E:\AppStoreDownload\聚焦\FuyaoHot.exe" --min、flag 清除、enabled=true。taskExists 修复 GBK 解码后 /api/autostart 如实列出 FuyaoHotDesktop、Fuyao247Server（bootLevel=true）。check-all 12+6 项全过；docs 五页重建并发布 commit a3662f5（删除文件 0）；APK 1,359,597B SHA d6474db4…6631，EXE 34,672,640B SHA 309d6468…6b4c；解包核验 payload 含 supervisor.ps1 且与源码一致
- 备注：发现 v13.7.25 的声称有漏洞：旧版 SYSTEM 计划任务 Fuyao247Server 会运行 supervisor.ps1，原仅桌面壳 --min 读 flag，不能阻止该任务在关闭后继续拉起服务；本轮在 supervisor.ps1 首行读取 autostart.off.flag 直接退出，并把 supervisor.ps1 纳入 EXE payload；旧 v13.7.25 EXE 与 payload/中间产物已清理

---

## 2026-12-18 · v13.7.25 · 设置页恢复 + 自选安装目录 + 应用内自启 + 静态站迁移 + 重打包

- 改动：`server.js`
- 改动：`public\dashboard.html`
- 改动：`desktop\FuyaoHotDesktop.cs`
- 改动：`dist-exe\install.ps1`
- 改动：`dist-exe\build-setup.ps1`
- 改动：`scripts\build-pages.py`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`public\version.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`public\sw.js`
- 改动：`ios\build-ios.py`
- 改动：`ios\limit-web.js`
- 验证：设置页恢复原区块顺序并精简说明（1440 实测 scrollWidth=1440）；自启 API/开关/注册表/flag 实测通过；安装器 -InstallDir 中文路径实测：保留 config、版本 13.7.25、data Junction 与 1216 条记录完好、不改 Run、目标 runtime\node.exe 非 Low IL、flag+--min 6 秒内退出；docs 五页本地无 404 且已发布 GitHub Pages（commit 3a90b7d，线上 has_bg=true）；最终 APK 1,359,597B SHA b87d4684…7b82，EXE 34,668,544B SHA e0e6ab2e…15ea；check-all 退出 0（12+6 项全过）
- 备注：旧 v13.7.24 EXE 与 payload/payload.zip(.bak)/setup-build.sed/安卓 out 中间产物已清理；安装器交互式文件夹选择窗口保留，默认目录策略为旧安装路径 → 最大剩余空间非系统盘 → LOCALAPPDATA

---

## 2026-12-18 · v13.7.24 · 数据统一 + 数据体检 + 窄屏溢出修复（使用者向优化）

- 改动：`server.js`
- 改动：`public\dashboard.html`
- 改动：`public\limit.html`
- 改动：`public\shared-nav.js`
- 改动：`public\lianban.html`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\pages\*`
- 改动：`android\AndroidManifest.xml`
- 改动：`dist-exe\install.ps1`
- 改动：`scripts\merge-legacy-data.py`
- 验证：数据合并 apply：json_merged=1960/json_changed=13/fields_added=2740/errors=[]；/api/data-health 实测 ok（1215 条、18 快照、17/17、160/160、bad=0）；浏览器 1440/360 设置体检显示正常且 scrollWidth=360；limit/trend/freq/lianban 360 无横向溢出并截图；APK SHA256 54c99981…4caa（1,125,087B），EXE SHA256 eaa36797…7d4d（34,668,544B）解包核验通过；check-all.ps1 退出 0
- 备注：数据目录统一：旧安装 data 合并入源码 data 并建 Junction；删除 HKCU Run 重复自启，仅留计划任务。清理旧 v13.7.23 EXE、安卓 out 中间产物、payload.zip(.bak)、setup-build.sed 与临时探针目录；旧安装目录同步 43 个 public 文件。静态 docs/GitHub Pages 未重建。

---

## 2026-12-18 · 收尾清理旧安装包与测试临时文件

- 改动：`dist-exe\FuyaoHotSetup-v13715-shell.exe`
- 改动：`dist-exe\FuyaoHotSetup-v13722-shell.exe`
- 改动：`dist-exe\payload.zip`
- 改动：`dist-exe\payload.zip.bak`
- 改动：`dist-exe\setup-build.sed`
- 改动：`_bak_cleanup_20261217`
- 改动：`docs\records.zip`
- 改动：`backtest`
- 改动：`desktop\build`
- 改动：`E:\AI\fuyao-build\app\out`
- 改动：`%TEMP%\edge-cdp-*`
- 改动：`%TEMP%\fuyao-*`
- 验证：删除 375 项约 6.7 GB，0 失败；仅保留 v13.7.23 APK（1,125,087B SHA f700c173…744f）与 EXE（34,664,448B SHA 5ca4ce21…1dde），两者 SHA256 与 public\version.js 一致；check-all 退出 0
- 备注：保留构建必需的 dist-exe\payload\、desktop\build 5 个壳文件、_tools 与 tools 工具目录；未改代码与版本。

---

## 2026-12-18 · v13.7.23 · 外观背景与壁纸按 pstack 推倒重做（theme-bg.js 单源引擎）

- 改动：`public\theme-bg.js`
- 改动：`public\shared-theme-ui.js`
- 改动：`public\spa-nav.js`
- 改动：`public\dashboard.html`
- 改动：`public\freq.html`
- 改动：`public\limit.html`
- 改动：`public\trend.html`
- 改动：`public\notes.html`
- 改动：`public\history.html`
- 改动：`public\lianban.html`
- 改动：`public\pages\*.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`scripts\check-repo.ps1`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：CDP 回归：7 页默认/纯色/渐变/壁纸、遮罩浓度、上传/移除/刷新持久化、跨 iframe 实时同步、SPA 切页与设置面板、1440/390 均通过（v2~v8 截图）；node --check 三个 JS；node _build-pages.js；check-all 退出 0；服务重启后 /api/status=13.7.23；APK v13.7.23/130723 1,125,087B SHA f700c173…744f（28 文件含 theme-bg.js，无多余页面/pages）；EXE v13.7.23 34,664,448B SHA 5ca4ce21…1dde（CAB 解包 payload.zip 哈希一致且含 public\theme-bg.js）
- 备注：用户明确否决旧版补丁：不要照以前的版本，按土豆姐流程重做。旧 themeBoot/bootBodyBg/DASH_THEME_KEY 全部移除并加入 check-repo 程序检查；浅色卡片页 data-fg-light=1；iframe 设置抽屉下移 82px。docs/share-site iOS 静态站暂未迁移（已记入 HANDOFF 遗留）。

---

## 2026-12-17 · v13.7.22 · 修复外观背景切换失效、纯色/渐变自定义串显与壁纸入口；出 13.7.22 APK/EXE

- 改动：`public\unified.css`
- 改动：`public\dashboard.html`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 改动：`docs\unified.css`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\pitfalls.md`
- 验证：1440/390/360 CDP：四背景切换 computed background 变化、pureRow/gradRow 单显、壁纸框可见无溢出；APK badging 130722/13.7.22 且包内含 dashPureRow、无硬编码背景；EXE payload 同步、SHA 回写；check-all 退出 0
- 备注：安装包仅本地生成供上传网盘，未发布 GitHub Release/Pages；APK SHA 1e3ce664…a555，EXE SHA 09bce2b7…40ce

---

## 2026-12-17 · 云端同口径记录回看数据（每小时时点连板快照 + 收盘快照回填 + 本地云端同步）

- 改动：`scripts\capture-limit.mjs`
- 改动：`scripts\lib\limit-pool.cjs`
- 改动：`.github\workflows\capture.yml`
- 改动：`server.js`
- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 改动：`.agents\arch.md`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：GitHub Actions #3946 success：data/limit-hourly/2026-12-17_23-00.json.gz 9727B（48涨停/27炸板/8跌停/最高4板/情绪55/晋级率25%/溢价2.7%/题材8/行业12）+ limit-hourly-index.json total=1；回填 data/limit 23→149 份、limit-index total=149；本地删 23-00 gz 后 POST /api/cloud/limit-sync 返回 hourlyAdded=1 并恢复 exact=true/count=48；POST /api/cloud/sync 返回 limit.hourlyCloudTotal=1/hourlyAlreadyHave=1；沙盒脚本实测时点、幂等、15:10 收盘窗口三路通过；check-all 退出 0
- 备注：线上提交：b5da16cc→e1ac1de2（脚本与 workflow 修复）、d7a3ace1（云端首次落盘时点快照）、1acbb63b（回填126份收盘快照+索引149）

---

## 2026-12-17 · 连板数据改为每小时时点快照落盘 + 全量审计

- 改动：`server.js`
- 改动：`public\dashboard.html`
- 改动：`public\pages\dashboard.js`
- 改动：`scripts\audit-limit-day.mjs`
- 改动：`.agents\arch.md`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：手动抓取 2026-12-17_22-43 生成 data\limit-hourly\2026-12-17_22-43.json.gz（9.7KB，48 只涨停/27 炸板/8 跌停/情绪55），/api/limit/day?id= 返回 exact=true count=48；旧档 12-11 05:00 仍回落 fallback 59 只；audit-limit-day.mjs 全量 852 档（>=11-13）missing=0、notLimitMapped=0、countMismatch=0、apiErrors=0；1440 探针无报错无溢出；check-all 退出 0
- 备注：每次 captureOnce（整点/重试/补抓/手动）写完记录后同刻抓完整连板快照 gzip 存 data\limit-hourly\<记录id>.json.gz，保留 400 天；旧记录回退收盘池过滤/推断。buildLimitDayForRecord 行校验合并 rec.rows + rec.emExtra，堵住东财独有涨停票漏标；/api/status 增加 hourlyLimitCount/hourlyLimitLatest。

---

## 2026-12-17 · 修复 24h 历史档连板数按记录时点取涨停池

- 改动：`server.js`
- 改动：`public\dashboard.html`
- 改动：`public\native.js`
- 改动：`public\pages\*.js`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：API 12-11 05:00 preopen 取 12-10 收盘池 59 只，41 只涨停行 missing=0（华东重机/荣联科技首板、会稽山 4板、二六三 3板、西安饮食 4板）；12-10 15:00 柯力传感推断首板、慧博云通不误标；12-11 10:00 华东重机 2板推断/荣联科技未涨停—；1440/390/360 cdp 探针通过，无溢出无报错；node _build-pages.js 最新；check-all 退出 0
- 备注：根因：前端把记录 id 截日期，服务端返回当天收盘池；盘前/盘中档因此错用未来数据。新增 /api/limit/day?id= 时点口径，旧 ?date= 兼容保留；native.js 仅当天盘中/收盘返回池子，其余 mode=unavailable。

---

## 2026-12-17 · 修正拖拽宽高被页面级 !important 覆盖（高频页可拖宽高）

- 改动：`public\block-drag.js`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：freq 1320×868 → 1100×748，清 inline 后按本地存储 reapply 仍 1100×748，单块复位回 1320×868.25 且 inline/boxes 清空；重跑 1440 各页拖拽与复位、390/980/981 边界探针全部通过；check-all 退出 0
- 备注：统一 CSS 存在 html[data-fn-page=freq] .panel{width:auto!important} 等页面级 !important，拖拽宽高改用 inline !important 写入、复位 removeProperty

---

## 2026-12-17 · 全站区块改为鼠标拖拽改尺寸（取代百分比滑块）

- 改动：`public\block-drag.js`
- 改动：`public\shared-nav.js`
- 改动：`public\dashboard.html`
- 改动：`public\trend.html`
- 改动：`public\freq.html`
- 改动：`public\limit.html`
- 改动：`public\shared-theme-ui.js`
- 改动：`public\pages\*.js`
- 改动：`scripts\check-repo.ps1`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 改动：`scripts\build-pages.py`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：1440×900 探针全通过：24h 侧栏250→325/榜单高716→536；情绪双列523/523→583/463、高392；连板行 751/325→831/477→791/517；历史 1320×56→1160×146；排名 1320→1100；持久化 iframe 重载、单个/整页复位、SPA iframe 换页正常；390/980 无手柄无内联尺寸、981 有手柄；node _build-pages.js 自检通过；check-all 退出 0
- 备注：旧 blockSizes/zoom 仅兼容清理不再应用；手柄层 z-index 26/27/28 低于 sticky 导航 30；无区块设置宿主页面（笔记页）惰性不挂手柄

---

## 2026-12-17 · 24h 记录列表纳入区块大小（60%–160%）并可持久化

- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`public\dashboard.html`
- 改动：`public\shared-theme-ui.js`
- 改动：`public\pages\dashboard.js`
- 验证：1440/981：记录列表滑块 60%/130%/160% 侧栏 150/325/400px、主区无重叠、无横向滚动；刷新/新文档从 localStorage 读回 130% 并应用；重置回 100%；390 手机抽屉 zoom=1 宽度 330 不变；dashboard 手风琴、SPA、lianban/history/trend/freq/limit 回归通过；_build-pages.js 与 check-all 退出 0
- 备注：sidebar 单独 zoom 不改网格列宽会溢出/裁切，改由 --bk-side-w 同步 .shell 左列宽；手机抽屉固定不缩放（pitfalls #72）

---

## 2026-12-17 · 统一全站时间选择器（历史页同款日历弹窗）+ 记录列表单开手风琴

- 改动：`public\shared-nav.js`
- 改动：`public\unified.css`
- 改动：`public\dashboard.html`
- 改动：`public\limit.html`
- 改动：`public\pages\dashboard.js`
- 改动：`public\pages\limit.js`
- 改动：`.agents\frontend.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 验证：1440×900 / 390×844 / 360×740 cdp 探针：history/limit/trend/freq 共用 .fuyao-dp（datetime 带时分+确定，值格式 YYYY-MM-DDTHH:mm，单弹窗互斥）；长页滚动后弹窗 inView；dashboard #recList 与 limit #treeDays 单开手风琴；node _build-pages.js、check-all 退出 0
- 备注：修复 .fuyao-dp position:fixed 叠加 window.scrollY 导致情绪页区间统计弹窗出屏（pitfalls #71）；桌面端时间输入统一为历史页 #dateInput 样式

---

## 2026-12-17 · 清理隐藏页并重做历史热榜

- 改动：`server.js`
- 改动：`public\history.html`
- 改动：`public\shared-nav.js`
- 改动：`public\spa-nav.js`
- 改动：`public\dashboard.html`
- 改动：`public\trend.html`
- 改动：`public\freq.html`
- 改动：`public\limit.html`
- 改动：`public\freq.js`
- 改动：`public\trend.js`
- 改动：`public\update-check.js`
- 改动：`public\pages\`
- 改动：`public\shared-sync.js`
- 改动：`_build-pages.js`
- 改动：`scripts\build-pages.py`
- 改动：`scripts\dev.ps1`
- 改动：`scripts\check-repo.ps1`
- 改动：`ios\build-ios.py`
- 改动：`docs\shared-nav.js`
- 改动：`README.md`
- 改动：`.agents\`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`enable-24h.ps1`
- 改动：`install-autostart.ps1`
- 验证：API 2026-12-17/2025-12-17 各 30 条；2025-12-16 返回「只能查看近 1 年」；cdp-eval 1440/1024/390 无横向溢出；七页 1440 均 7 个导航项且高亮正确；SPA 切到历史 30 行、点行 K 线定位到当日；check-all 退出 0（check-repo 11/11、check-docs 6/6）；服务重启后 /api/status 200
- 备注：备份 _bak_cleanup_20261217\；已删 heat / ai / tool / vendor / bridge / limit-web / docs-pages / 30 个一次性脚本；shared-sync 统一外链单源；版本未动 13.7.21

---

## 2026-12-17 · 只读审计：隐藏页与冗余代码清点（未改代码）

- 验证：10 条路由 HTTP 200 实测；script src 全量扫描；6 页内联同步脚本与 shared-sync.js 比对到偏移 8037
- 备注：待拍板清理清单：public\shared-sync.js（未被加载的更新副本）、public\limit-web.js（仅 iOS 构建引用）、docs-pages\、scripts\ 27 个一次性脚本；隐藏页 heat/ai/tool/download

---

## 2026-12-17 · 文档体系 v3 · 按土豆姐 pstack 模式推倒重写 + 自动检查

- 改动：`AGENTS.md`
- 改动：`.agents\principles.md`
- 改动：`.agents\arch.md`
- 改动：`.agents\frontend.md`
- 改动：`.agents\release.md`
- 改动：`.agents\pitfalls.md`
- 改动：`HANDOFF-CURRENT.md`
- 改动：`HANDOFF.md`
- 改动：`README.md`
- 改动：`scripts\check-all.ps1`
- 改动：`scripts\check-repo.ps1`
- 改动：`scripts\check-docs.ps1`
- 验证：check-all.ps1 退出 0（version 13.7.21 一致 / repo 7 项 PASS / docs 6 项 PASS）；负面用例：public 混入 .md → check-repo exit=1，未登记分册 → check-docs exit=1，均已还原
- 备注：删除旧文档 PROMPT-全面优化.md、.agents\00-rules/10-arch/20-release/30-pitfalls/40-frontend/90-context、55-round-*、archive\；分册行数 principles=78/arch=111/frontend=94/release=111/pitfalls=86；未 git commit（工作区有别的会话未提交改动）

---

## 2026-12-16 · GitHub 仓库对外文案精简

- 改动：`仓库 About 描述/主页链接`
- 改动：`Release v13.7.21 正文`
- 改动：`docs\download\index.html（线上）`
- 验证：GitHub 仓库页 About 显示“杂项归档”且无主页链接；线上 /download/ 已更新（200、title=下载、不再含产品名）；/download/version.js 返回 200
- 备注：About: 原长描述+下载页链接 → “杂项归档”、homepage 清空；Release 正文清空；下载页去掉了产品名/快速上手/API Key/安装说明卡片，仅留两个下载按钮+版本/SHA。未动 Releases 资产、version.js 与 update-check 依赖的 URL

---

## 2026-12-16 · v删报告 · 2026-12-16 热榜首板回调策略回测

- 改动：`HANDOFF-CURRENT.md`
- 改动：`backtest\2026-12-16_热榜首板回调策略`
- 验证：回测目录 0 个文件；在线报告 release 7719887134999825710 仍可访问
- 备注：按用户要求连本地报告 HTML 一并删除；本地已无任何回测产物

---

## 2026-12-16 · v清空脚本 · 2026-12-16 热榜首板回调策略回测

- 改动：`HANDOFF-CURRENT.md`
- 改动：`backtest\2026-12-16_热榜首板回调策略`
- 验证：目录剩 1 个文件 179 KB（仅报告 HTML）；在线报告 release 7719887134999825710 不受影响
- 备注：按用户要求删掉 19 个 .mjs 与 report_template.html；回测已不可复跑，结论存于报告与 .agents 文档

---

## 2026-12-16 · v删回测记录 · 2026-12-16 热榜首板回调策略回测

- 改动：`backtest\2026-12-16_热榜首板回调策略`
- 改动：`HANDOFF-CURRENT.md`
- 验证：目录 41 个/19.4 MB → 20 个/340 KB，仅留报告与脚本；报告未改动
- 备注：按用户要求删掉全部 21 个 JSON（行情缓存+中间结果）；结论数字只留在报告与 .agents 文档里

---

## 2026-12-16 · v收尾清理 · 2026-12-16 热榜首板回调策略回测

- 改动：`HANDOFF-CURRENT.md`
- 改动：`.agents\55-round-2026-12-16-backtest.md`
- 改动：`backtest\2026-12-16_热榜首板回调策略`
- 验证：目录只剩脚本/数据/结果/报告，报告自检通过，release 7719887134999825710 finished
- 备注：删 5 个运行日志；HANDOFF 升到第 13 轮；数据与结果 JSON 全保留

---

## 2026-12-16 · v涨停持有 · 2026-12-16 热榜首板回调策略回测

- 改动：`.agents\55-round-2026-12-16-backtest.md`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step4_backtest.mjs`
- 改动：`step15_limitup2.mjs`
- 改动：`report_template.html`
- 改动：`build_report.mjs`
- 改动：`check_report_runtime.mjs`
- 验证：check_report_runtime.mjs 通过，涨停四口径 8848.53/9235.33/8783.55/9038.42，release 7719887134999825710 finished
- 备注：涨停当天不卖 +386.80 元最优；连板跟到底反而更差；报告新增两表一节

---

## 2026-12-16 · 样本扩张到36个交易日复核推荐方案

- 改动：`backtest\2026-12-16_热榜首板回调策略\step4_backtest.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step12_expand.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step13_validate.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\days2.json`
- 改动：`backtest\2026-12-16_热榜首板回调策略\kline_cache2.json`
- 改动：`backtest\2026-12-16_热榜首板回调策略\result_expand.json`
- 改动：`backtest\2026-12-16_热榜首板回调策略\build_report.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\report_template.html`
- 验证：缺08:00的8天用当日09:00盘前快照补齐，区间10-28~12-16共36日、62信号；原规则5012.75(-33.16%) vs 推荐8848.53(+17.98%)，止盈6%仍是敏感性表峰值；前后两段与8周中7周均优于原规则；自检通过，覆盖发布 release 7719885403871857939 finished
- 备注：step4 支持 DAYS_JSON / KLINE_CACHE 环境变量注入以便换样本重跑；已写明09:00与08:00不等价、前段仍-4.94%的阶段依赖风险

---

## 2026-12-16 · 参数搜索找最优方案：取消买回+止盈6%

- 改动：`backtest\2026-12-16_热榜首板回调策略\step4_backtest.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step8_search.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step9_fine.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step10_edge.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step11_plan.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\build_report.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\report_template.html`
- 改动：`backtest\2026-12-16_热榜首板回调策略\result_best.json`
- 验证：扫 261 组参数（120 结构 + 141 叠加 + 区间），推荐：不买回+止盈6%+线-1% → 9194.35 / +22.59% / 回撤 9.59% / 胜率 62.9%；自检通过（候选6行、热力10行、稳健7行、成交36行），覆盖发布 release 7719882887210110159 finished
- 备注：引擎新增 linePct/takeProfitPct/hardStopPct/maxHoldDays；止盈6%是热力表内部峰，不是边界值；已写入过拟合与滑点提示

---

## 2026-12-16 · 新增「先新信号后买回」口径与超声电子个案区块

- 改动：`backtest\2026-12-16_热榜首板回调策略\step4_backtest.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step5_variants.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\step7_priority.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\result_priority.json`
- 改动：`backtest\2026-12-16_热榜首板回调策略\build_report.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\report_template.html`
- 验证：对照新增一行（6 组变 15 行）：先处理新信号再买回 5488.79 / -26.82%，首次 35 买回 38，费 787.21；超声电子该口径下两笔 +58.98、+24.01；自检通过，覆盖发布 release 7719881691245923585 finished
- 备注：引擎新增 priority 选项（buyback/signal），日内容器改为相位循环；报告新增超声电子个案区块，讲清 11-23 现金 1784.27 差 119.73 元买不进 1 手 1899 元

---

## 2026-12-16 · 回测归因修正：超声电子未买入原因

- 改动：`backtest\2026-12-16_热榜首板回调策略\step4_backtest.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\build_report.mjs`
- 改动：`backtest\2026-12-16_热榜首板回调策略\report_template.html`
- 改动：`backtest\2026-12-16_热榜首板回调策略\热榜首板回调策略回测报告.html`
- 验证：重跑 step4 统计不变（5491.10 / -26.79%），check_report_runtime 通过，42 信号表与漏斗文案按新归因渲染，覆盖发布 release 7719880450580008188 finished
- 备注：原先把'当日现金被买回花光'误标为'每份2500元买不起一手（股价过高）'；超声电子 11-23 一手 1899 元，2500 额度本够，实际是买回后只剩 1784.27 元

---

## 2026-12-16 · 热榜首板回调策略回测（本金 7500）

- 改动：`backtest\2026-12-16_热榜首板回调策略\*`
- 改动：`.agents\55-round-2026-12-16-backtest.md`
- 验证：主口径期末 5491.10 元/-26.79%，不买回 7649.13 元/+1.99%；报告 DOM 桩自检通过（69 笔交易/42 信号/33 日权益）；报告已发布 app_17m3bsuz2hf status=finished；本地 SHA256 B81826FF…3921E7
- 备注：只做回测与文档，不改应用代码、不升版本号；git 工作区脏，未 commit

---

## 2026-12-15 · v13.7.21 发版（高频页口径 + 行内显示排序依据）

- 版本：13.7.20 → **13.7.21**（versionCode 130721）。`scripts\bump-13.7.21.ps1` 改 6 个 html 兜底串 + `sw.js` CACHE=`fuyao-hot-v13.7.21` + `AndroidManifest.xml`；`public\version.js` 换 notes / apkSha / apkSize
- 改动：`public\freq.js` 行模板新增 `leadStat` —— 第一个统计格跟随排序口径（按上榜→「上榜 X」，按前N名→「前N名 Y」），另一口径放 title。原因：用户三次说「不懂区别」，根因是决定顺序的那个数字根本没显示
- 打包坑：真正参与编译的是 `E:\AI\fuyao-build\app\AndroidManifest.xml`，仓库 `android\` 下只是副本；第一次打出 versionName 仍是 13.7.20，改前者重打才正确（`aapt dump badging` → `130721 / 13.7.21`）
- 打包：`scripts\build-apk-13.7.21.ps1` = robocopy public→assets\www /MIR + 立即裁掉 trend/freq/lianban/limit/notes + `pages\`，再 `build-local.ps1`（`$PY` 已指向本机 `py.exe`）。产物 1,686,620 B，sha256 `d8c2e20f…`
- 发布：Release `v13.7.21` id=**483242942**，APK + EXE 双 asset 上传成功
- 发布：Pages 重建（`ios\build-ios.py` + `scripts\build-pages.py`）→ `publish-pages-mobile-desktop.ps1` commit `2c37054`，tree 2462 条目、删除 0；线上 `freq.html` 已含 `leadStat`
- 发布：下载页 commit `11dae1e` —— `docs/download/index.html` 版本 v13.7.21、APK SHA 换 `d8c2e20f…`；线上核验通过
- 坑：`release-13.7.20-pages.ps1` 复制成 13.7.21 版后，替换目标还是 `v13.7.19` 和更早的 SHA `17f3c59a…`，导致第一次 commit 内容等于没改（长度只差 1 字节）。改成 `v13.7.20` / `9d931417…` 才对
- 验证：`scripts\check-version.ps1` 退出 0，10 处一致；今日区间（12/15 00:00–23:59，top=20，前3名）CDP 双口径对照写入 `desktop\build\today-sort.json`
- 证据：`desktop\build\evidence-13.7.21-today-cnt.png`、`-today-enterN.png`
- 同步：`E:\AppStoreDownload\聚焦\public\` 全量 robocopy（9 个 html，freq.js hash 一致）

---

## 2026-12-15 · 高频页「上榜」口径修正（不升版本，热修）

- 起因：用户贴两张高频页截图问「为什么不一样」。实测 `freq.js` 的 `cnt` 从 `s.ranks` 里数所有非空名次，**没有按顶部 `stage`（前20）过滤**，而页面文案写的是「上榜=进前20」
- 后果：区间 170 档时前 20 名全是 `cnt=170`，排序退化成 `best` 名次，`按上榜` 看起来像「按最好名次」
- 改动：`public\freq.js` — `renderFreqBoard` 统计加 `if (r > stage) continue`；`rankSeq` 加 `stage` 参数，超阈值 chip 加 `.over`；说明行补「超出前N名的名次灰显不计」
- 改动：`public\freq.html` — 新增 `.freq-rk.over{opacity:.34;background:transparent}`
- 改动：`public\sw.js` — `CACHE` → `fuyao-hot-v13.7.20-r2`（否则老缓存一直拿旧 freq.js）
- 同步：`E:\AppStoreDownload\聚焦\public\` 的 freq.js / freq.html / sw.js
- 验证：CDP 复算 11/02 00:00–11/09 23:59（170 档）—— 修前「按上榜」顺序与「整张100名榜出现档数」逐行一致（367 只全 170 并列）；修后 `共 94 只`，顺序 东方海洋170 / 襄阳轴承170 / 阳光照明164 / 九阳161 / 中际155 / 冰山152 / 东山141，与只数前20的独立复算完全一致
- 验证：`check-version.ps1` 退出 0，10 处仍 13.7.20
- 证据：`desktop\build\evidence-13.7.21-sort-cnt-按上榜.png`、`-sort-enterN-按前1名.png`、`sort-compare.json`
- 遗留：GitHub Pages 的 `docs/freq.html`（单文件内联版）仍是旧口径，等下次发版一起重建

---

## 2026-12-14 · Pages 手机端改成电脑版

- 改动：`scripts\build-pages.py`
- 改动：`docs\index.html`
- 改动：`docs\trend.html`
- 改动：`docs\freq.html`
- 改动：`docs\limit.html`
- 改动：`docs\lianban.html`
- 改动：`scripts\publish-pages-mobile-desktop.ps1`
- 验证：390/360/844×390 三档 innerWidth=1280、六个媒体查询全 false；六页手机与 1280 电脑坐标同值；手机点五个页签全部跳转成功；线上五页 viewport=width=1280，commit 3ddd4cb，删除文件 0
- 备注：发布第一步 GET tree 超时导致 base_tree=null、2387 文件被删，已 PATCH 回退 0459204 后重发；新脚本带重试与回读校验（坑 #59）

---

## 2026-12-14 · 清理旧 Release（24 → 3）

- 改动：删 21 个旧 Release + 对应 tag：v13.7.17 / v13.7.15 / v13.7.14 / v13.7.13 / v13.7.3 / v13.6.4 / v13.6.2 / v13.6.1 / v13.6.0 / v9.9.13.17 / v9.9.13.6 / v9.9.13.5 / v9.9.13.16 / v9.9.13.15 / v9.9.13.14 / v9.9.13.13 / v9.9.13.12 / v9.9.13.11 / v9.9.13.10 / v9.9.13.1 / v9.9.10.0
- 改动：再清 12 个孤立 tag（无对应 Release 的历史残留）：v13.6.5 / v13.6.6 / v13.7.1 / v13.7.2 / v13.7.4 / v13.7.5 / v13.7.8 / v13.7.9 / v13.7.10 / v13.7.11 / v13.7.12 / v13.7.16
- 改动：`docs/download/apk-source.txt` 由死链 v13.7.1 改为 v13.7.20（sha / exe_source / version 同步），并写明「仅保留最近三版」
- 改动：`public/version.js` 与 `docs/download/version.js` 去掉 `ios:` 字段（iOS 页已 404，留着会让检查更新以为 iOS 版还在）
- 验证：`GET /releases` 24 → 3（v13.7.18 / v13.7.19 / v13.7.20）；`GET /git/refs/tags` 15 → 3；`GET /releases/tags/v13.7.14|v13.7.3|v9.9.10.0` 全 404
- 验证：`/releases/latest` = v13.7.20，assets `FuyaoHotLocal.apk` 1,686,620 B + `FuyaoHotSetupCN.exe` 35,434,496 B 均在、`state=uploaded`
- 验证：`.../download/` 200、`.../download/version.js` 已无 ios 字段；桌面端 `E:\AppStoreDownload\聚焦\public\version.js` 已同步；Pages build `built`
- 备注：commit `5e0b867`（apk-source 修正）、`d0bd426`（version.js 去 ios）

---

## 2026-12-14 · Pages 云端源换序（raw → 同源 → jsDelivr）

- 排查：GitHub Actions `capture.yml` 一直正常，13:00 运行成功并抓到 `2026-12-14_13-00`（100 只、索引 1130）；但站上仍停在 10:00
- 根因：`CLOUD_SOURCES` 首位是 fastly jsDelivr，实测它把 `times.json` 缓存到 3 小时前；raw.githubusercontent 同刻就是 13:00
- 改动：`scripts/build-pages.py` 新增 `STATIC_SOURCES`，静态站源序改为 raw（带 `_t` 破缓存）→ 站点同源（Pages 构建后 1–2 分钟）→ fastly / cdn / gcore jsDelivr 兜底；不再把站点自身放首位造成回路
- 验证：本地与线上重新打开均拉到 13:00，页面显示 240 档、98.1%+，最新价随 13:00 快照刷新
- 发布：GitHub commit `1cd3a6b`（parent `29d9b9f`）

## 2026-12-14 · Pages 改为每次打开都增量同步云端（不再只同步首次）

- 现象：站点第二次打开后数据停在旧时间；云端已有 1127 条，站上只有首访时的 120 条
- 根因：AUTO_SYNC 只在 `Native.stats().total === 0` 时跑一次，并用 sessionStorage 永久挡住；之后没人点「云端同步」就不会再拉
- 改动：`scripts/build-pages.py` AUTO_SYNC 重写为每页 load / visibilitychange / 每 5 分钟检查，10 分钟冷却（`localStorage.fuyao.autoSyncAt`），左下角小提示显示「检查中 / 新增 N 条 / 已是最新 / 失败原因」，有新增自动 reload
- 改动：`scripts/pages-lianban-adapter.js` 天梯改为「构建期 lianban-ladder.json + 云端 data/limit-index.json 增量」，只补本地缺的交易日（单份快照 ~47KB，不整包拉），异常 >200 家仍跳过
- 验证：线上首访后自动补 120 条，覆盖整点 120→240、近 7 天覆盖率 75.9%→98.1%，提示条正常出现；连板页 13:02 实时池 46 家（新增卧龙新能），天梯仍 14 个交易日
- 发布：GitHub commit `29d9b9f`（parent `fe4047c`）
- 说明：云端 `docs/times.json` 最新仍是 `2026-12-14_10-00`，11/12/13 点三档没上传，站上最多只能到 10:00；这是上传端缺口，不是站点不同步

## 2026-12-14 · Pages 修掉站内导航 404（全部页签真正互通）

- 现象：线上点「连板」跳到 `https://dzm520.github.io/lianban.html`（域名根 404）；本地 8902 正常，因本地根目录就是 docs，掩盖了绝对路径问题
- 根因：各页骨架里还有一份页面级 `window.goPage`，覆盖了 `shared-nav` 的映射；它只认 `/trend /limit /freq ...`，其余直接 `location.href = p`，`/lianban.html` 在 Pages 子目录下就成了域名根
- 改动：`scripts/build-pages.py` 新增 `NAV_GO` 兜底脚本，注入每个页面末尾（index/trend/freq/limit/lianban），静态站下把页签统一映射成同目录相对文件名
- 验证：线上 `?navfix=1` 首页 → 连板 200（45 家涨停 / 16 家连板 / 6 板）、天梯近 14 交易日与晋级率正常；连板→情绪（涨停 45、炸板率 45.1%）→排名（折线/上榜排行）→高频（22 档）→24h（120 条）全部互通
- 发布：GitHub commit `2be4e5d`（parent `66d2689`，18 个 blob）；本地改动仍因其它会话占用 `.git/index.lock` 未提交

## 2026-12-14 · Pages 补上「连板」页（东财实时池 + 云端天梯）

- 改动：`scripts/build-pages.py` 新增 `build_lianban()`，把 `public/lianban.html` 打成静态版（去掉 native 探针、图标相对化、隐藏笔记页签、注入数据适配器）
- 新增：`scripts/pages-lianban-adapter.js`，把桌面服务端的 `/api/a-share/special-data/limit-up-pool` 与 `limit-up-ladder` 换成东财 `getTopicZTPool` 实时聚合 + 构建期生成的 `lianban-ladder.json`
- 新增：构建期抓云端 `data/limit/*.json` 收盘快照聚合天梯（同一交易日只留最新一份，单日涨停 >200 家视为抓取串数跳过）
- 修复：`shared-nav.js` 在静态站把 inIos 当成本地，导致连板映射缺失、`/trend` 404；改为 `isLocal()` 增加 STATIC_HOST，`inIos()` 保持只认 `/ios/`
- 修复：去掉静态站的 `spa-nav.js`（iframe 常驻切页按服务端路径拼，隐藏 iframe 还会预载 24h 页触发自动同步）
- 页面：连板页「涨停原因」列改用东财行业字段，卡片改名「行业分布」，天梯按钮改为「连板天梯」
- 验证：线上 `/lianban.html` 涨停 45 / 连板 16 / 最高 6 板，天梯 14 个交易日、晋级率 14.6%/29.7%/28.3% 正常；导航 连板↔排名↔24h 互通
- 发布：GitHub commit `63d9881`（18 个 blob）；本地改动已暂存，因其它会话持续占用 `.git/index.lock` 暂未提交

## 2026-12-14 · Pages 站点改为桌面版同源页面

- 改动：`docs/index.html` `docs/trend.html` `docs/freq.html` `docs/limit.html` 换成 `share-site/ios` 的桌面同源单文件页（24h / 排名 / 高频 / 情绪）
- 改动：`docs/unified.css` `docs/shared-theme-ui.js` `docs/pinyin-map.js` `docs/stock-search.js` `docs/version.js` `docs/update-check.js` `docs/manifest.webmanifest` + 图标，补齐静态页依赖
- 改动：`scripts/build-pages.py`（打包到 Pages 根：静态站判定、图标相对化、隐藏 Key 卡、裁剪无静态实现的页签、首访自动同步）
- 改动：`scripts/release-pages-desktop-ui.ps1`（Git Data API 一次 commit 发布）
- 改动：`ios/build-ios.py` trend/freq 内联 loader 修复（document.write 语句不能替换成 `<script>` 标签，否则页面停在「加载中」）
- 验证：线上 https://dzm520.github.io/ths-fupangongju-fuyao-24h/ 首访自动同步 120 条、覆盖 76.4%；24h/排名/高频/情绪 四页实测有数据、导航互通
- 备注：GitHub commit `e107283`；旧 bump 页仍在 git 历史，可回滚
---

## 2026-12-14 · v13.7.20 · 安卓包只保留 24h（裁掉 5 页）

- 改动：`public\shared-nav.js`（`PAGES` 在 `location.protocol === 'file:'` 时过滤成只剩 `dashboard`；`DEFAULT_ORDER` 改由 `PAGES` 派生）
- 改动：`public\version.js` / `public\sw.js` / `public\{ai,dashboard,freq,heat,limit,trend}.html` / `android\AndroidManifest.xml`（版本 13.7.20 / 130720）
- 改动：`docs\download\index.html`、`docs\download\version.js`（远端 13.7.20 + 新 sha）
- 裁剪（仅 APK assets，源码与网页版保留全量）：删 `trend.html` / `freq.html` / `lianban.html` / `limit.html` / `notes.html`、`trend.js` / `freq.js` / `limit-web.js`、整个 `pages/`（912 KB）
- 验证（file:// 真环境，Edge CDP 打开 `android_asset` 同构路径）：`navCount=1`，labels=`["24h"]`，`data-page=["/"]`；`http://` 同页 `navCount=6` 全量，`1440` 桌面宽也一样
- 验证：APK zip 内 5 个 html 全部不存在、`pages/` 0 文件、包内只剩 `ai / dashboard / download / heat / tool/index`；aapt `13.7.20 / 130720`
- 验证：APK 2,138,283 B → **1,686,620 B**（少 441 KB），sha256 `dd0558f0…`；无 `ghp_`；dex 墓碑仍在
- 验证：桌面端 `E:\AppStoreDownload\聚焦\public` 同步后 9 个 html 全在、`shared-nav.js` 含 file 过滤
- 备注：手机端 `@media(max-width:640px)` 本来就把 `#fnBar` 整条隐藏（`dashboard.html` L13），所以安卓只有一页时界面更干净，不是缺了导航
- 备注：**裁剪不是持久状态** —— `robocopy /MIR` 每次都会把 `public` 全量复制回 `assets\www`，打包前必须重跑裁剪，否则 5 页会重新进包

---

## 2026-12-14 · v13.7.19 · 高频页 N 下限放开 + 区间改天档；iOS 下线

- 改动：`public\freq.js`（区间解析改 1~720 小时任意值；N 下限 clamp 5→1；窄屏默认 24h）
- 改动：`public\freq.html`（按钮组换 近1/2/3/5/7天+全部；`freqRankN` min=1）
- 改动：`public\pages\freq.js`（孤立模板同步，无任何页面引用它）
- 改动：`public\download.html`（摘 iOS 卡片与上手说明，副标题改「电脑 · 安卓 两端」；修 `iosBtn`/`iosCard` 两处空指针）
- 改动：`public\version.js` / `public\sw.js` / `public\{ai,dashboard,heat,limit,trend}.html` / `android\AndroidManifest.xml`
- 改动：`docs\download\index.html`、`docs\download\version.js`（远端）
- 删除：`docs\ios\*` 共 8 个文件（index/freq/heat/limit/trend + tool/bridge.js + vendor 两件）
- 验证：390×844 / 360×740 / 1440×900 三档：按钮均 6 个（近1/2/3/5/7天/全部）、`overflowPx=0`、不换行；`min=1` 生效、填 1 后 localStorage `fuyao_freq_rankn=1`、榜列变「前1名xx」；点「近 7 天」三档都出数（共 340 只）
- 验证：APK zip 内 9 项断言全 True；aapt `versionName=13.7.19 / versionCode=130719`；APK 2,138,283 B / sha256 `17f3c59a…`；包内无 `ghp_`
- 验证：桌面端 `E:\AppStoreDownload\聚焦\public` 已 robocopy 同步，version.js=13.7.19、freq.js 含 `hv <= 720`、download.html 无 iosCard
- 备注：`freq.js` 与排名页共用，白名单放宽为「任意 1~720 小时」，排名页 6/12/24/72 旧按钮不受影响
- 备注：远端一次 Git Data API commit（`05f21a6` 删 iOS + 改下载页；`c4a9030` 推源码），避免多次 push 撞 Pages 构建队列

---

## 2026-12-14 · v13.7.18 · 排序口径可切换 + 桌面端同步 13.7.18

- 改动：`public\freq.js`
- 改动：`public\freq.html`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 验证：3天区间N=5：20行出现16种取值(72/60/54/53/41/19/15/12/9/8/7/4/3/2/1/0)，不再是清一色72；点标题两次顺序互换且刷新后记忆生效(localStorage fuyao_freq_sort=enterN→hint「按前10名」)
- 备注：桌面端一直显示「上榜72档」的根因是安装目录 E:\AppStoreDownload\聚焦\public 停在 13.7.14；本轮已 robocopy 同步 server.js/lib/public 到 13.7.18，App 重启即生效

---

## 2026-12-14 · v13.7.17 · 高频上榜序列方向 + 前N名档数口径

- 改动：`public\freq.js`
- 改动：`public\shared-nav.js`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`android\AndroidManifest.xml`
- 验证：360/390/1440 三档 CDP 实渲染：行溢出 -2px、容器溢出 0；序列 24 格 title 首格 12-14 10:00、末格 12-13 11:00；N=10→前10名24、N=5→前5名24/24/18/18/11，与离线脚本 enterN 一致；1440 下三列(前N名/同花顺/东财)齐显
- 备注：144/146 只股票 enterN<cnt，旧列显示的是进前20名档数；排序仍按上榜档数，desc 已写明「按上榜档数排序」

---

## 2026-12-14 · v13.7.16 · 安卓删除墓碑 + 云端历史档补全

- 改动：`android\src\com\fuyao\hotreco\Store.java`
- 改动：`android\src\com\fuyao\hotreco\MainActivity.java`
- 改动：`scripts\capture.mjs`
- 改动：`scripts\backfill-board.mjs`
- 改动：`scripts\rebuild-feed.mjs`
- 改动：`.github\workflows\capture.yml`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\*.html`
- 改动：`android\AndroidManifest.xml`
- 验证：APK 13.7.16/130716 aapt 核过 + classes.dex 含 fuyao-del.json/listDeleted/clearDeleted + assets/www 无 ghp_；docs/records 线上历史档 2026-12-11_23-00 已 10 列（连板25/概念25/emExtra33）；iOS 线上 594150B VERSION=13.7.16 含墓碑；check-version 退出码 0
- 备注：遗留：emExtra 只有 13.7.15 之后抓的 143 档有，其余档东财独有名单无法回溯（东财榜是实时榜，历史拿不到）；泄漏 PAT 仍待用户吊销

---

## 2026-12-14 · v13.7.15 · 2

- 改动：`'ios/web-native.js'`
- 改动：`'ios/build-ios.py'`
- 改动：`'scripts/publish-ios.ps1'`
- 改动：`'server.js'`
- 改动：`'public/version.js'`
- 改动：`'public/download.html'`
- 改动：`'public/*.html`
- 改动：`public/pages/*.js`
- 改动：`public/shared-sync.js(清PAT)'`
- 验证：Origin:null 200；iOS 页线上 VERSION=13.7.15 且含 tombstone；APK a4d17053 无 ghp_；EXE ba8d0a07；download/version.js 已指向 GitHub Pages
- 备注：三件事一起收：①手机端删除无效（服务端 Origin:null 403 + iOS 无 tombstone 两处根因都修）②iOS 版从 13.7.8 拉到 13.7.15 并改走 GitHub Pages③源码里泄漏的 PAT 清掉并重打 APK/EXE 重发

---

## 2026-12-14 · v13.7.15 · 手机端东财榜补齐 100 个名次

- 改动：`android\src\com\fuyao\hotreco\Capture.java`
- 改动：`android\AndroidManifest.xml`
- 改动：`public\version.js`
- 改动：`public\sw.js`
- 改动：`public\*.html`
- 验证：aapt: 130715/13.7.15；dex 含 qt.gtimg.cn 与 emExtra；线上 APK 实拉 sha a01e1553… 一致；390 宽并集视图 total=125、东财列排到 100
- 备注：applyEmRank 改为返回 emExtra（只在东财榜、没进同花顺热榜的股票），再用腾讯 qt.gtimg.cn 一次批量补名称/现价/涨幅，记录里写 emExtra+emMeta。前端 buildUnionRows 已有两榜并集逻辑，原生桥整条透传，无需改前端。

---

## 2026-12-14 · v13.7.14 · 修 APK 版本号没跟着升（build 目录 manifest 未同步）

- 改动：`android\AndroidManifest.xml`
- 改动：`E:\AI\fuyao-build\app\AndroidManifest.xml`
- 验证：aapt dump badging: versionCode=130714 / versionName=13.7.14；从 releases/latest/download/FuyaoHotLocal.apk 实拉一份，sha=7eb1125b…、badging 一致；线上 version.js 的 apkSha 已更新为 7eb1125b…
- 备注：用户反馈「还是13的包」，根因是 build-local.ps1 读构建目录里的旧 manifest，源码 manifest 改了也没用

---

## 2026-12-14 · v13.7.14 · 手机端历史档连板/概念修复（原生层补接口）

- 改动：`public\native.js`
- 改动：`public\version.js`
- 改动：`scripts\publish.ps1`
- 改动：`scripts\sync-download-version.ps1`
- 验证：native.js 语法通过；buildLimitDay 用真实快照跑出 count=57 / from=2026-12-11 / 600797→2板+DeepSeek拟IPO+智算云服务+华为昇腾；APK 解包核到 assets/www/native.js 含 /api/limit/day；CDP 390×844 历史档 2026-12-12_23-00 表头 8 列（综合/同花/东财/名称/涨幅/连板/热度/概念）+ 连板 2板/5板/首板 + 概念有值；check-version 13.7.14 通过；Release v13.7.14 的 apk/exe sha 与本地一致
- 备注：手机 App 的 /api/* 由播在 APK 里的 native.js 桥接本机数据，原来没有 /api/limit/day，历史档只能整列「—」；这次补上并改用本地涨停池快照

---

## 2026-12-14 · 发版 13.7.13：手机端历史档连板/概念补上 + 表头统一

**用户报的现象**（两张手机截图对照）：历史档的「连板数」「概念」整列显示「—」，最近一档却有「2板 / 首板 / 5板」和「DeepSeek拟IPO+…」。要求：版面全部按最近一档，历史档把这两列补上。

**根因（三条，都在前端）**：
1. 旧 `loadStreakForDay()` 先拉 `/api/limit?series=1`（77 KB / 本机 2063 ms）再拉快照（52 KB / 76 ms），累计约 2.1 秒；`withTimeout(3000)` 在手机上必超时，超时后**不补画**，两列定格「—」。
2. 连板和概念同源（都读 `limitStreak[ticker].reason`），一个缺两列一起空，概念列宽度随之塌缩 —— 看上去像「版面不一样」。
3. `narrow = matchMedia('(max-width:640px)')` 在 **renderTable 那一刻**取值，长短表头被渲染时机锁死 → 同一台手机不同档位会出现「连板」和「连板数」两种表头。

**改了什么**：
- `server.js` 新增 `GET /api/limit/day?date=YYYY-MM-DD`：从后往前找第一个 `id.slice(0,10) <= day` 的快照（周末/节假日自动回退最近交易日），只回 `{code: {streak, reason, name, statLabel, firstSealAt, breakCount}}`。实测 **8.6 KB / 104 ms**，替代原来 129 KB / 2.1 秒。
- `dashboard.html`：`loadStreakForDay()` 改走新接口；`loadLatest()` / `previewRecord()` 超时 3000 → 1200 ms，并加「晚到补画一次」。
- **换档清空**：新增 `curStreakDay`，切到另一天时先清 `limitStreak`，避免 1200 ms 兜底时把上一档的板数画进这一档（实测 11-20 档曾出现 12-12 的 `600797 2板`）。
- **实时池守卫**：`loadLimitStreak()` 写 `limitStreak` 前判断 `curStreakDay` 是否仍是今天。页面加载时 `loadLatest` 的实时池（1~2 秒）晚于 `previewRecord` 返回，会把历史档的 28 条盖成 57 条 —— 这才是「翻旧档看到别的日子板数」的真凶。
- **表头 CSS 化**：`th()` 同时输出 `<span class="th-l">连板数</span><span class="th-s">连板</span>`，由 `@media (max-width:640px)` 切换，不再依赖渲染那一刻的窗口宽度。

**怎么验的**（CDP 真渲染，不是看代码猜）：
- Edge `--remote-debugging-port=9224` + `Emulation.setDeviceMetricsOverride` 到 **390×844 / DSF 2 / mobile**，直接读 `#latestTable` 的 DOM 与列宽。
- 最新档（`/`）：8 列可见，`综合30 / 同花30 / 东财30 / 名称64 / 涨幅57 / 连板39 / 热度57 / 概念210`，`tableW=517`，`streakKeys=57`。
- 历史档 `?rec=2026-11-20_15-00`：表头文案与列宽逐个相同，`streakKeys=28`（当天真实涨停池），`600797` 正确回到「—」。
- 历史档 `?rec=2026-12-12_23-00`：`streakKeys=57`，`2板 / 首板 / 5板` 与概念齐全。
- 截图对照：两档表头、列宽、行高、颜色一致，剩下的差异只有「当天有没有涨停」。

**发了什么**：
- 版本号五处 → **13.7.13 / 130713**，`check-version.ps1` 退出码 0。
- APK 重打：**2,138,283 B / `a37dc6b2…`**；解包核到 `assets/www/dashboard.html` 227,174 B，含 `curStreakDay`、`th-s`、`13.7.13`。
- EXE：`FuyaoHotSetup-v13713-shell.exe`，**33.8 MB / `e355956c…`**。
- Release `v13.7.13`（id **480597738**），资产 `FuyaoHotLocal.apk` + `FuyaoHotSetupCN.exe`，digest 与本地一致。
- 线上 `docs/download/version.js` → 13.7.13，`index.html` 显示 v13.7.13。

**留下的**：
- `desktop\build` 清掉 2.18 MB 临时截图/脚本，只留 5 个壳产物（3.36 → 1.18 MB）。
- 发版脚本归位：`scripts\make-release.ps1`（建 Release）+ `scripts\upload-apk.ps1`（传 APK，自己从凭据管理器读 token，不再往 TEMP 写明文）。

---

## 2026-12-13 · 清理 245 MB：旧包、载荷备份、开发壳缓存、版本号备份

**为什么**：连发几版后 `dist-exe` 堆了 8 个安装包（约 270 MB），`desktop\build\userdata` 一个 WebView2 缓存就 36.7 MB，`payload.zip.bak` 是重复的 34 MB，再加两个 `_bak_*` 目录。

**删了什么**（合计 **244.5 MB**）：
- `dist-exe`：`FuyaoHotSetup-v1378-shell.exe`（34.71 MB）、`-v1379-shell.exe`（33.79）、`-v1379.exe`（33.46）、`-v13710-shell.exe`（33.79）、`-v13711-shell.exe`（33.79）、`payload.zip.bak`（34.07）。
- `desktop\build\userdata`（36.68 MB / 1297 个 WebView2 缓存文件）—— 开发版壳下次启动自动重建。
- `desktop\build` 里 9 张 `shot-*.png` / `evidence-*.png`（约 3.4 MB）—— 证据已写进文档。
- `_bak_13.7.10_222642`、`_bak_13.7.12_20261213-225708`。

**没动什么**：`data\`（业务数据）、`public\`、`runtime\node.exe`（83 MB，服务运行时）、`_tools\git`（110 MB，系统 PATH 里没有 git）、`tools\platform-tools`（adb）、`dist-exe\payload`（含 83 MB runtime 副本，打包必需）、当前版安装包 `FuyaoHotSetup-v13712-shell.exe`。

**顺手**：`.git` 里 5 个陈旧 lock（12:xx 遗留）清掉，`git reflog expire --all` 成功；但 `git gc --prune=now` 仍报 `failed to run reflog`（exit 128），`git prune-packed` 也没回收 —— `.git` 停在 126.3 MB。仓库本身完好：`git log` 正常指向 `2bb5f32`，`git status` 仍 42 个未提交改动，没被打断。

**结果**：项目 **652.0 MB → 407.5 MB** / 2515 文件。

---

## 2026-12-13 · 发版 13.7.12：托盘唤起不重载（首个带此修复的正式包）

**背景**：13.7.11 的安装包里，从托盘点开还是整页 Reload。本轮把壳改成 `Visible` 挂起 + 尺寸 nudge（见下一节），只在本机生效，需要补一版让安装包也带上。

**做了什么**：
- 版本号五处同源：`public\version.js` / `public\sw.js` / `AndroidManifest`（130712）/ 6 个 html 兜底串 → **13.7.12 / 130712**，`check-version.ps1` 退出码 0。
- `notes` 改成「桌面端：从托盘点开不再重载整页，瞬间恢复原画面」。
- 出 APK：`_sync-assets.ps1` → `android\build-local.ps1`，13 秒出包，aapt 核到 `versionCode='130712' versionName='13.7.12'` label「聚焦」。
- 建 Release `v13.7.12`（id **480518647**，draft=false，make_latest=`true` 必须是**字符串**，布尔会 422）。
- `publish.ps1` 打包 EXE、同步本机、改线上页、传 EXE；APK 单独 curl 上传。

**两个过程问题（已修）**：
1. `publish.ps1` 的 exeSize 正则会写出 **「约 33.8 MB MB」**（`exeSize` 本身已带单位，旧正则只吃数字不吞 `MB`）。改成 `(<span>大小 <b id="exeSize">)[^<]*(</b></span>)` 整段重写，并补上 apkSize 的同步。线上 `docs/download/index.html` 已回写干净（「约 33.8 MB」/「约 2 MB」）。
2. `sync-app.ps1` 在壳运行时会直接 throw，`publish.ps1` 第 2 步因此失败（后面 4/5 步照常跑完）。补跑 `pwsh -File scripts\sync-app.ps1 -Restart` 解决。

**结果**：
- Release `v13.7.12` Latest：`FuyaoHotLocal.apk` **2,138,283 B** / `38088cf4a1ab8cdb15d6fd1f1b970f5c97fa70beaf53e3620beaaa9465a0b8f8`；`FuyaoHotSetupCN.exe` **35,434,496 B** / `da03ea5d0a24ec4a8fca063a59b4f5d142bd3c983cd03b62099f3a76f355fed2`，两个 digest 与本机逐字一致。
- 线上 `docs/download/version.js` → 13.7.12，apkSha/exeSha/apkSize/exeSize 全部同步。
- 本机安装目录：壳 301,056 B、`public\version.js` 13.7.12；`POST /api/restart` 后 `/api/status` 报 13.7.12，记录 1103 条 / 覆盖 1057 整点。
- 备份目录 `_bak_13.7.12_20261213-225708`（9 个文件），保留一轮后清。

---

## 2026-12-13 · 托盘唤起不再重载页面（Visible 挂起 + 尺寸 nudge）

**问题**：从托盘点开「聚焦」会重载整页——闪一下白、等接口、`reload=1`。原因是窗口 `SW_HIDE` 时 WebView2 的合成面是被动丢掉的，之前没有可靠的重绘入口，只能整页 Reload 兜底。

**改法**：
- `HideToTray()`：`SW_HIDE` 之前先 `_web.Visible = false` —— 让 WebView2 **主动**挂起合成面，而不是被窗口隐藏搞丢。
- `ShowFromTray()`：`SW_SHOW` 后 `BeginInvoke` 里先 `_web.Visible = true`，再做一次宽度 `±1` 的 `SetBounds` nudge，逼控件真实下发一次 `SetBounds` 让合成面重建。
- 删掉 `core.Reload()`，日志改成 `reload=0`。

**验证**：
- 两轮「× → 溢出面板点图标」：`show: vis=True` → `shown: client=1618x893 web=1618x893 reload=0`，唤起 **20~25ms**（原来重载 100~500ms）。
- `CapturePreviewAsync` 两张截图 236,963 B / 236,954 B，画面完整：左侧记录列表 12-13~12-03、右侧榜单明细 20 行。
- 正常模式重启后 exe 301,056 B，无 debug 截图残留。

**留下什么**：这版只同步到本机安装目录（`E:\AppStoreDownload\聚焦`），**未打进 13.7.11 安装包**；要不要补发 13.7.12 待定。

---

## 2026-12-13 · 文档全量整理：去过期、去矛盾、补索引

**问题**（梳理 5 份根 md + 7 份分册后确认）：
1. `AGENTS.md` 版本行停在 13.7.9，文档地图的「约 xx 行」全部对不上实际。
2. `HANDOFF-CURRENT.md` 被 `AGENTS.md` §5、`90-context.md` §3 两处写成「已归档」，实际它是每轮更新的活文档——文档互相打架。
3. `20-release.md` 写「MCP 不能建 Release / 传资产，只能走网页」，与实测的 REST API 能力直接矛盾（本轮发 13.7.10/13.7.11 都是 API 建 Release + 传两个资产）。
4. `README.md` 停在 13.7.9、1091 条、`%LOCALAPPDATA%\FuyaoHot`、`Fuyao247Server` 计划任务 + `supervisor.ps1` 守护、网页发版——全是过期或已废弃的链路。
5. `50-changelog.md` 索引只覆盖 14 条，实际 25 个章节；「空壳窗口修复」被追加在文件末尾（最新在上却排最后）；13.7.4 排在 13.7.3 之后。
6. `10-arch.md` 两处写「线上 version.js 用 MCP 改」。

**改法**：
- **AGENTS.md**：版本 → 13.7.11 / 130711；文档地图行数改真实值；§5 历史文档表把 `HANDOFF-CURRENT.md` 标成「当前接力（活的，每轮更新）」、`HANDOFF.md` 降为指针页；§3 收尾新增第 4 步「刷新接力」。
- **README.md**：版本 13.7.11 / 130711；数据规模 1102 条 / 1056 整点；开机自启改 `HKCU Run` + 壳拉起；桌面端补托盘在 `^` 面板、安装到 `%LOCALAPPDATA%\聚焦`；24 小时运行表删掉 `Fuyao247Server`/`supervisor` 神话，改「重启自愈」；构建发布改 `build-setup.ps1` + `publish.ps1`；排查表加「重启后 8790 不通」「托盘找不到」两条。
- **20-release.md**：前置条件改「Release 可用 REST API 建」；§4 重写为 API 流程（建 Release / 传 APK / 传 EXE 三条 curl），网页流程降为兜底；示例版本号更新到 13.7.11 / 130711。
- **10-arch.md**：两处 MCP 描述改 `publish.ps1` REST API；版本规则示例改 13.7.11 ↔ 130711。
- **90-context.md**：`HANDOFF-CURRENT.md` 从「已缩成指针」改为「活文档，接手整读 28 行」。
- **HANDOFF.md**：重写为纯入口指针表（8 行去哪查），不再复制正文。
- **30-pitfalls #30**：解法条目纠正 HANDOFF-CURRENT 的定位，并补一句本轮二次清理范围。
- **50-changelog.md**：索引补全到 25 条（按日期分组）；空壳章节从末尾移到「发布链路重做」之前；13.7.4 移到 13.7.3 之前；文件头补「怎么定位某一轮」的一句。

**验证**：`Select-String '^## '` 25 个章节顺序正确（13.7.11 → 托盘交还 → 空壳 → 发布链路 → … → 更早轮次）；全文 48,948 B / 449 行，无内容丢失；`check-version.ps1` 仍返回 0。

**留下什么**：文档体系现在一句话能说清——`AGENTS.md` 是入口，`HANDOFF-CURRENT.md` 是活状态，`.agents\` 六分册各管一件事，`archive\` 只考古。

---

## 2026-12-13 · 发版 13.7.11：托盘位置交还系统 + 重启自愈

**背景**：13.7.10 已发布（Release 480495821），发版过程中发现 `/api/restart` 会让服务永久消失——它只退出、指望 supervisor 拉起，而 `Fuyao247Guard` 早在治理旧服务时被禁用。点一次「重启服务」8790 就没了。因此补发 13.7.11。

**改法**：
- `server.js` 的 `/api/restart`：退出前 `spawn(process.execPath, [__filename], { detached, stdio:'ignore', windowsHide, env + FUYAO_RESTART_DELAY: '2500' })`，新进程先 sleep 2.5s 再走单实例探测，避免被判成重复实例
- `server.js` 启动尾：读 `FUYAO_RESTART_DELAY`，有值就先等再 `probeExisting()`
- `scripts\publish.ps1`：第 4 步补上 `apkSha` / `apkSize` 回写（此前只同步 exe，线上 APK 指纹会停在上一版）
- 版本号全链路 13.7.11 / 130711：version.js、sw.js、AndroidManifest、install.ps1、install-app.ps1、6 个 html + pages 重建

**验证**：
- 自愈两次实测：`pid 2932 → 42220`、`pid 42220 → 4324`，两次都 `listen=True` 且 `/api/status` 正常返回
- `node --check server.js` 通过
- Release `v13.7.11`（id 480501695）：`FuyaoHotLocal.apk` 2,138,283 B / `cd1aac5a…`、`FuyaoHotSetupCN.exe` 35,434,496 B / `a10c0df5…`，digest 与本机逐字一致
- 线上 `docs/download/version.js` 返回 13.7.11，apk/exe 的 SHA 与大小全对
- 本机 `/api/status` 报 13.7.11、1102 条、23:00 下次
- 桌面壳启动 `navigation completed 965ms ok=True`

**留下什么**：13.7.10 的 Release 保留（历史留痕），Latest 已指向 13.7.11；`_bak_13.7.10_*` / `_bak_13.7.11_*` 为改版本号前备份，可留一轮。

---

## 2026-12-13 · 托盘图标位置交还系统（撤销强制固定）

**问题**：早前为了让图标"看得见"，壳每次启动写 `HKCU\Control Panel\NotifyIconSettings\<key>\IsPromoted=1`，把「聚焦」钉死在任务栏常驻区。用户希望它像微信、QQ 那样收进 `^` 溢出面板。

**改法**：
- `FuyaoHotDesktop.cs`：`InitTray()` 里删掉 `EnsureTrayPromoted()` 立即调用 + 2.5s 补写 Timer；函数本身保留为手动工具并加注释（写完仍需重启 explorer 生效）
- `scripts\install-app.ps1`：第 6 步不再写 `IsPromoted`、不再重启 explorer，改为「注册后位置交给系统托盘设置」；用户可在「设置 → 个性化 → 任务栏 → 其他系统托盘图标」自行调整
- 现有两条注册表条目（安装版 `18069327076151919216` / 开发版 `17744830050607436672`）已置 `IsPromoted=0`

**验证**（重启 explorer 后）：
- 任务栏常驻区只剩微信 / QQ / DeepSeek Harness 等，无「聚焦」
- UIAutomation 枚举 `TopLevelWindowForOverflowXamlIsland` 面板，11 个按钮里第一个 `name=[聚焦] id=NotifyItemIcon`
- 收托盘后 `0xF054C [聚焦] H`；点击面板里的图标 → `IsWindowVisible=True`，run.log `show: vis=True min=False` / `client=1618x893 web=1618x893 reload=1`
- 全屏截图 `desktop\build\shot-overflow-restore.png`（2,395,500 B）页面完整渲染，榜单 20 行都在

**留下什么**：图标位置从此完全由用户在系统设置里控制，安装脚本不再干预；需要临时钉回任务栏时手动调 `EnsureTrayPromoted()`。

---

---
## 2026-12-13 · 桌面壳：点 × 收托盘后残留空白窗口

- **现象**：点标题栏 × 收进托盘后，屏幕上留着一个只有底色 `#F7DED0`、标题「聚焦」的空壳窗口，任务栏无按钮；从托盘唤起后窗口也是空白粉色。
- **根因（三层叠加，逐层实测）**：
  1. `HideToTray()` 原写法是 `Hide(); ShowInTaskbar = false;` —— WinForms 的 `ShowInTaskbar` setter 会 `RecreateHandle()` 销毁重建窗口句柄，WebView2 子窗口挂在这个句柄上：初始化中的直接抛 `COMException 0x80004004 (E_ABORT)`（日志实证 14:45:26 `webview2 init failed`），已初始化的丢渲染面。
  2. 隐藏状态下改扩展样式 + `SetWindowPos(SWP_FRAMECHANGED)` 会触发一次 0 尺寸布局，WebView2 子窗口被压成 0×0（`Chrome_WidgetWin_0 rect=471,299,471,299`），窗口还被系统判成最小化（`-32000`）。
  3. 即使尺寸正常，WinForms `Form.Hide()/Form.Show()` 之后控件不会把 Bounds 下发给 WebView2 原生子窗口，恢复后子窗口 1618×964 但合成面是空的 —— 只剩窗体底色。
- **改法**：
  - 全程走 Win32：`ShowWindow(Handle, SW_HIDE / SW_SHOW)`，不再碰 `ShowInTaskbar`，也不再改扩展样式（隐藏后任务栏按钮本来就自动消失）。
  - `--min` 开机自启改成「首次导航完成后再收托盘」，另加 6 秒兜底 —— 之前 `OnShown` 立刻隐藏正是打断 WebView2 初始化的元凶。
  - `EnsureCoreWebView2Async` 失败重试一次（E_ABORT 自愈）。
  - 唤起后 `CoreWebView2.Reload()` 兜底重建合成面：本地服务 100~500ms，用户看到的是「打开即刷新数据」。
  - 托盘改**左键单击打开**（`MouseClick` + Left），对齐 fly-island 等 Tauri 应用与 Windows 惯例；原来只绑双击，容易以为点不动。
- **验证**：
  - dev 版两轮「启动 → × → 唤起 → × → 唤起」：`client=2560x1494 web=2560x1494`，窗口 `state=Maximized` 保持；`CapturePreviewAsync` 抓到完整页面（左侧记录列表 12-13~11-20、右侧榜单明细 20 行全在），无空白。
  - 安装版：`点×后 vis=False`（无残留），二次启动唤起 `show: vis=True min=False state=Normal`、`client=1618x893 web=1618x893 reload=1`，页面正常。
  - run.log 全程无 `E_ABORT`。
- **坑**：
  1. `Invoke-CimMethod Win32_Process.Create` 启动的 GUI 程序，第一个窗口会被系统以最小化（-32000）方式创建 —— 用它测窗口状态会得到假阳性，必须用 `explorer.exe <exe>` 启动。
  2. PowerShell 进程调 `SetForegroundWindow` 抢不到前台（前台锁定策略），全屏截图截不到目标窗口；验证窗口内容要改用 `CoreWebView2.CapturePreviewAsync` 直接抓 WebView2 自身渲染结果。
  3. `CapturePreviewAsync` 第二个参数是 `Stream` 不是文件路径，要自己开 `FileStream`。
  4. csc 4.0 不允许在 `catch` 块里 `await`（CS1985），`await` 要挪到 catch 外面。
  5. `.NET Process.MainWindowHandle` 对隐藏/最小化的窗体会返回 0 或滞后值，不能作为唯一判据。

## 2026-12-13 · 发布链路重做：安装器正式化 + 下载页跟随版本

**问题**：安装包只是个"绿色解压器"——装到 `%LOCALAPPDATA%\FuyaoHot`，无快捷方式、无卸载项、无自启；下载页大小写死"约 32 MB"、静态版本号停在 v13.7.2，Release 资产还是旧壳（33.46 MB / `6334ecb…`）。

**改法**：
- `dist-exe\install.cmd` 重写：GBK，只做引导，调 `install.ps1`。
- 新增 `dist-exe\install.ps1`（UTF-8 BOM）：解 payload 到 `%LOCALAPPDATA%\聚焦`，保留 `data\config.json`；写 HKCU 卸载项（DisplayName/DisplayVersion/EstimatedSize/UninstallString）+ App Paths + Run 自启；建桌面/开始菜单快捷方式；启动壳。卸载脚本随包安装。
- `setup.sed` 文件清单 2 个 → 4 个：`install.cmd` / `install.ps1` / `uninstall.ps1` / `payload.zip`（GBK 读写，只动 `[Strings]` 与 `[SourceFiles0]`）。
- `dist-exe\build-setup.ps1` 重写：6 步（壳 → public/lib/runtime/server.js → payload.zip → sed → iexpress → 回写版本），打包后自动算 SHA256/大小并回写 `public\version.js` 的 `exeSha` / `exeSize` / `date`。
- `public\version.js` 新增 `exeSize` / `apkSize`。
- `public\download.html`：大小改 `id="exeSize"` / `id="apkSize"`，JS 从 version.js 读，不再硬编码。
- 新增 `scripts\publish.ps1`：一键发版——打包 → 同步本机 → 用凭据管理器里的 GitHub token 更新线上 `docs/download/version.js` + `index.html` → 上传 Release 资产（临时名上传 → 删旧 → 改名 → 校验 size/digest）。参数 `-SkipBuild` / `-SkipSync` / `-SkipPage` / `-SkipRelease`。
- 线上：`docs/download/version.js` 与 `index.html` 同步到 13.7.9 / 33.8 MB / `c8a892cb…`；Release `v13.7.9` 的 exe 资产替换为 35,434,496 B（旧 `6334ecb…` 已删）。

**验证**：
- 解包新 exe（找 `MSCF` 切 CAB → `expand -F:*`）：4 个文件齐全，`payload.zip` SHA256 包内外一致（`9AA58FDD…`），`install.ps1` 前 3 字节 `239,187,191`。
- Release API：`FuyaoHotSetupCN.exe` size=35,434,496、digest=`sha256:c8a892cbe56102134bf41cf97f3f94ca40b125ebdec0f77232d8560d005627dd`，与本机逐字一致。
- 线上 `version.js` 返回 `13.7.9 / exeSha c8a892… / exeSize 33.8 MB`；`index.html` 三处 `v13.7.9`、大小"约 33.8 MB"、SHA 已换。
- 本机 `127.0.0.1:8790/download.html` 含 `id="exeSize"` / `id="apkSize"`，`version.js` 同值。

**追加修复（"下载页还是旧版本"的真因）**：`var V = window.FuyaoVersion || {}` 写在 IIFE 顶部，在 `version.js` 动态加载**之前**执行，V 永远是空对象。版本号靠第二个 `verAutoPatch` 脚本兜底能改，**日期和大小永远停在静态旧值**。改成在 `setVersion()` 内部实时读 `window.FuyaoVersion`。本地 `download.html` 与线上 `docs/download/index.html` 同步修复（线上 commit `fea4d85`）。实测本机与线上渲染：`2026-12-13 / v13.7.9 / 约 33.8 MB`。

**留下**：`build-setup.ps1` 回写发生在打包之后，所以**包内** `version.js` 的 `exeSha` 仍是上一版值（不影响安装与线上校验，下次打包自动带上）。

---

## 2026-12-13 · 点 × 恢复为收进托盘

- `HideToTray` 从「最小化到任务栏」改回 `Hide()` + `ShowInTaskbar = false`：窗口从任务栏消失，只留托盘图标，进程继续在后台跑。
- 第一次收托盘弹一次气泡「图标在任务栏右下角」，用 `_trayTipShown` 控制只弹一遍。
- 托盘悬浮文案从「聚焦 · 24h 热榜复盘」收短为「聚焦」，任务栏不再挤。
- **验证**：启动（句柄 47973876 / 标题「聚焦」）→ 发 `WM_CLOSE`（日志 `close intercepted` + `hidden to tray`，句柄归 0、进程存活）→ 再启动一次 exe（`activate signal received` / `second instance: opened=True` / `wake tick -> ShowFromTray`，句柄 48104948、标题「聚焦」）。

---

## 2026-12-13 · 托盘图标终于可见 · IsPromoted 是关键

- **真相**：`Shell_NotifyIcon` 其实**注册成功了**——`HKCU\Control Panel\NotifyIconSettings` 里早有 `FuyaoHot.exe` 条目，`IconSnapshot` 存了 5349 字节图标快照。`NIM_ADD` 返回 FALSE/ACCESS_DENIED 是个假信号（注册表已写入）。真正的问题是 Windows 11 把新图标默认归到「隐藏的图标」，而**这台机器的溢出面板只显示 7–8 个常用项，我们的排在后面看不见**。
- **解法**：给该条目的 `IsPromoted` 写 `DWord 1`，重启 explorer → 图标直接从溢出区挪到**任务栏常驻**（`^` 左边、输入法指示器前）。
- **自动化**：壳新增 `EnsureTrayPromoted()` —— 按 `ExecutablePath` 反查自己那条注册表项，`IsPromoted != 1` 就写 1；`InitTray` 后立即查一次、2.5 秒后再补一次（explorer 落盘有延迟）。日志实测输出 `tray already promoted -> 18069327076151919216`。
- **安装脚本**：`install-app.ps1` 加第 6 步 —— 启动一次让程序自己注册，再重启 explorer 让图标立刻落到任务栏。
- **修正之前的错误结论**：不是 UIPI、不是 .NET 4.0 与 .NET 8 的差异、不是图标无效。前两次判断都作废。

---

## 2026-12-13 · 正式安装 · E:\AppStoreDownload\聚焦 + 图标重建

- **图标空白的真因**：`public\favicon.ico` 里 3 张图（16/32/48）解出来是全透明的，Windows 拿到就是一块灰方块——窗口标题栏、任务栏、桌面快捷方式全是灰的。用 `icon-512.png` 重建成 10 个尺寸（16/20/24/32/40/48/64/96/128/256，263KB），`/win32icon` 重新编译后 exe 从 40,960 B 涨到 295,936 B，任务栏显示正常的头像图标。
- **托盘为什么其他应用能**：不是权限（实测令牌 Medium，`S-1-16-8192`），也不是图标（换成有效图标后依旧 `NIM_ADD` 返回 ACCESS_DENIED）。同一份 `NotifyIcon` 代码在 `pwsh`（.NET 8）里能出图标，用 `csc`（.NET Framework 4.0）编的最小程序——带窗体、不带窗体、控制台子系统三种全部失败。差异在运行时版本，要彻底解决得用 .NET 8 重写壳（+150MB），不值。维持「最小化到任务栏」。
- **正式安装**：`scripts\install-app.ps1` 把 `server.js` / `lib` / `public` / `runtime` / `data` / 壳 5 文件复制到 **`E:\AppStoreDownload\聚焦`**，122.2 MB，1091 条记录与源一致。**data 是复制不是移动，原目录 `E:\AI\DeepSeek\fuyao247` 一个字节没动**。
- **注册表**（全部 HKCU，不弹 UAC）：`Uninstall\FuyaoHot`（显示名/版本/图标/安装位置/卸载命令/预估体积/NoModify/NoRepair）、`App Paths\FuyaoHot.exe`（Win+R 可直接启动）、`Run\FuyaoHot`（`--min` 静默自启）。
- **快捷方式**：开始菜单 `聚焦.lnk` + 桌面 `聚焦.lnk`，图标指向 exe 第 0 号资源。
- **实例切换**：`server.js` 有防重复抓取——检测到 8790 已有实例就自己退出，所以新目录起不来。`scripts\switch-to-installed.ps1` 提权执行：停旧 node（PID 25976）→ 禁用 `Fuyao247Guard` → 停守护 pwsh → 启动安装版。实测 11:57:09 服务恢复，`/api/status` 返回 13.7.9 / 8790 / 1091 条。
- **卸载**：`uninstall.ps1` 随安装落地，交互模式问是否删 data，`-Quiet` 模式只删程序、data 一定保留。

---


- **根因**：`Shell_NotifyIcon(NIM_ADD)` 在本机直接返回 `FALSE`，`GetLastError=5 (ACCESS_DENIED)`。用最小 WinForms 程序复现三种形态（带 Form / 不带 Form / 控制台子系统），全部失败；`whoami /groups` 实测当前令牌是 **Medium**（`S-1-16-8192`），此前把 8192 误判成 High、按 UIPI 方向排查，结论作废。同一时刻用 `pwsh -STA` 跑同样的 `NotifyIcon` 却能出图标，说明是 exe 层面的差异，非权限。
- **取舍**：托盘这条路在本机走不通，改为**点 × 最小化到任务栏**。图标始终可见可点，不会出现「程序在跑但找不到」。`NotifyIcon` + 右键菜单代码保留，系统哪天放行就自动生效。
- **配套**：exe 加 `AssemblyTitle/Description=聚焦`；`Main` 里设 `SetCurrentProcessExplicitAppUserModelID("FuyaoHot.Desktop")`；托盘图标改为从 exe 内嵌 favicon 提取（`Icon.ExtractAssociatedIcon`），提取失败退回 `SystemIcons.Application`。
- **守护**：`supervisor.ps1` 新增 `Ensure-Desktop`，每 60 秒确认壳在跑并拉起；用户主动「退出聚焦」会写 `userdata\no-autostart.flag`，守护读到就不拉，手动启动时自动清除。
- **验证**：`FuyaoHot.exe` 40,960 B 编译无警告；启动后 `CloseMainWindow()` → 日志 `close intercepted (reason=TaskManagerClosing)` + `minimized to taskbar`，进程存活；UIAutomation 读到任务栏按钮 `FuyaoHot - 1 个运行窗口`。
- **遗留**：安装包 `FuyaoHotSetup-v1378-shell.exe` 已用新壳重打；托盘图标仍不可用，属系统级限制，非本程序缺陷。

---

## 2026-12-13 · 工作区清理 · 定时数据全部保留

- **清理范围**：删除 25 个一次性目录（`_shot_*`、`_bak_*`、`_removed`、`_pages_*`、`.buildtmp`、`logs`、`share-site`、`share-site-v2`、`dist`），以及根目录 225 个 `_probe/_shot/_verify/_test/_diag/_patch` 脚本与截图。
- **旧产物**：删 `dist-exe` 17 个旧安装包/备份/校验目录，只保留最新 `FuyaoHotSetup-v1379.exe`；删安卓旧 APK、`legacy`、`android\assets\www` 遗留副本；`dist-exe\payload` 按当前源码重建为 60 个文件 / 88.2MB，保证 EXE 还能继续打。
- **data 清理**：只删 62 个截图/一次性样本（`*.png`、`_check*`、`_plan*`、`lhb-sample*`、板块缓存），**记录目录一条没动**：records 1091、limit 145、minute 172、lhb 251、concepts 263、auto-review 2；最新记录仍是 `2026-12-13_11-00.json`。
- **保留**：`data\config.json`、笔记库/快照、`runtime`、`_tools`、`tools\platform-tools`、`desktop\build` 的 WebView2 依赖、`ios` 源码、历史文档与归档。
- **结果**：项目总占用约 **1.21GB → 530MB**，释放约 **680MB**；服务仍为 13.7.9，`/api/status` 记录数 1091、覆盖 100%。
- **未动**：`desktop\build\userdata`（30.8MB，桌面壳正在使用），以及工作区里非本轮源码改动。
- **提交**：`ad69cab`（280 个文件：274 删除 + 6 文档）。

---

## 2026-12-13 · 文档体系 v2 · 全量记录文件收敛

- **入口重写**：`AGENTS.md` 更新到 13.7.9，明确四端、五处版本、GitHub-only 安装包、每轮收尾四步；文档地图按真实行数重排。
- **对外 README**：从 v9.8.8.8 的旧说明（165KB APK、局域网 IP、旧脚本）整体重写到当前 13.7.9：四端、九个页面、K 线图例、桌面壳、构建发布、排查与安全；删掉所有局域网安装包分发描述。
- **接力包归档**：`HANDOFF.md`（187KB / v9.8.8.8）与 `HANDOFF-CURRENT.md`（59KB / 12-07）全文复制到 `.agents\archive\`，根目录改成 1 页指针；`HANDOFF-CURRENT.md` 重写为 13.7.9 现状 + 下一步。
- **规则/架构/发版**：`00-rules.md` 增加「只提交本轮文件」「文档单一事实源」；`10-arch.md` 修正目录与九页路由、版本唯一真源；`20-release.md` 按 13.7.9 实际链路重写（build-pages → sync-assets → APK → payload/iexpress → Edge 发 Release → MCP 改 version.js），删掉旧的 share-site 分发与一次性 workflow。
- **踩坑库**：修正 #16（MCP 现已可用）、新增 #30 文档漂移 / #31 Pages 缓存 / #32 build-setup 占位符 / #33 服务版本要重启；顶部加分类索引。
- **前端契约**：补充 13.7.9 的手机榜单规则、K 线两层图例、长按菜单、`cdp-eval` 验收命令。
- **验证**：`scripts\check-version.ps1` 退出码 0（13.7.9 / 13079 全一致）；关键路径逐个 `Test-Path` 通过；`POST /api/restart` 后 `/api/status` 返回 13.7.9。
- **提交**：`4e41142`（13.7.9 代码）/ `994a3d0`（文档体系 v2）。
- **脱敏**：清掉旧文档与归档里的具体局域网 IP、分享码，统一写成 `<IP>` / `<电脑IP>` / `<已脱敏>`；安装包入口仍只指向 GitHub。

---

## 2026-12-13 · 桌面壳 · 系统托盘（点 × 不退出）

- **托盘常驻**：`NotifyIcon` + 右键菜单（打开主界面 / 在浏览器中打开 / 重新加载页面 / 退出聚焦），双击图标恢复窗口；首次收缩弹一次气泡说明
- **点 ×、Alt+F4、外部 WM_CLOSE 一律只收进托盘**，进程不退出，服务与 WebView2 继续跑
  - 坑 1：外部发 `WM_CLOSE` 时 WinForms 给的 `CloseReason` 是 **TaskManagerClosing**（不是 UserClosing），按 UserClosing 判断会漏 → 改成只排除 `WindowsShutDown`
  - 坑 2：在 `FormClosing` 处理器里直接 `Hide()`，窗体会在关闭流程中被判成已关闭，`Application.Run` 跟着返回、整个进程退出 → 改成先 `e.Cancel=true`，再 `BeginInvoke` 隐藏
- **唤醒通道改命名事件**：窗口隐藏后句柄失效，`PostMessage(WM_SHOW)` 打不动（实测返回成功但窗口不响应），改用 `Local\FuyaoHot.Activate` 事件 + 后台线程 `WaitOne` + UI 线程 WinForms Timer 轮询标志
  - 实测：点 × 后 `MainWindowHandle=0`、进程存活；再点一次图标 → 句柄重建（1444312 → 1575384）、窗口可见、进程数仍为 1
- **日志不再被第二实例清空**：`File.WriteAllText(LogPath,"")` 从 `Main` 开头移到拿到单实例锁之后
- **打包**：`FuyaoHotSetup-v1378-shell.exe` 重新生成 **34.47 MB**（壳 38,400 B）

---

## 2026-12-13 · 桌面壳落地 · 开机自启 + 装进安装包 + 一键重建

- **开机自启**：启动文件夹 `聚焦.lnk` → `desktop\build\FuyaoHot.exe --min`
  - 壳新增 `--min`（`HasArg` + 构造里设 `WindowState.Minimized`）：开机只收进任务栏，不抢焦点、不打断手上的活
  - 实测 `IsIconic=True`；点任务栏还原，或在已开窗口时再点图标 → 单实例激活原窗口（不会开第二个）
- **装进安装包**：`dist-exe\payload\` 加入 `FuyaoHot.exe` + 3 个 WebView2 dll + `FuyaoHot.exe.config`
  - `install.cmd`：**有壳就 `start FuyaoHot.exe`**（壳自己拉服务、等端口就绪），没有壳才退回「起 node + 开浏览器」，老安装包不受影响
  - `DEST` 改为 `if not defined DEST`，可指定目标目录 —— 便于装到临时目录做验证、也便于迁移
  - 实测：`DEST=临时目录` + `FUYAO_NO_LAUNCH=1` 解压出 **88.2 MB**，`FuyaoHot.exe / config / Core.dll / WinForms.dll / WebView2Loader.dll / server.js / runtime\node.exe / public\dashboard.html` 八项齐全
- **新增 `dist-exe\build-setup.ps1`**：一条命令重建安装包（壳进 payload → 备份并重打 zip → 生成 sed → iexpress 出 exe），换版本只加 `-Name`
- **产物**：`FuyaoHotSetup-v1378-shell.exe` **34.46 MB**（原 v1378 是 33.19 MB，多出的 1.27 MB 就是壳）；`payload.zip` 34.74 MB，旧包留 `payload.zip.bak`；v1378 原版未覆盖
- **验证**：`--min` 启动 `IsIconic=True`、窗口标题「聚焦」；正常启动窗口可见；服务 13.7.8 / 记录 1090 条

---

## 2026-12-13 · 13.7.9 · 长按不弹菜单 + K 线图例归位 + 榜单按内容排布

- **安卓长按**：`MainActivity` 去掉 `web.setOnLongClickListener(showMenu)`，改为 `setLongClickable(false)` + 关闭触感反馈；菜单只保留右下角「⋯」。看 K 线、滑列表时长按不再弹「刷新页面 / 立即抓取 / 同步 / 关于」。
- **K 线图例归位**：`shared-kline.js` 在 `.fk-chart` 内新增 `#fkMaOv` / `#fkVmaOv` 两个绝对定位层；日 K 的均线（MA5…MA233，含 BOLL 标签）画在主图左上角，量均画在成交量副图左上角（`top=volTop+3`）；`updateHoverReadouts` 改为在整张卡片内找 `[data-ma]/[data-vma]`，光标读数照旧跟随。底部只留「涨停/炸板/跌停/跌停翘板」，MACD/KDJ 不再重复（副图标题已有）。分时模式沿用原底部「价格/均价」图例，两个新层在 `.fk-min` 下隐藏。
- **榜单列宽**：手机端不再输出 `<colgroup>`（`renderTable` 按 `narrow` 条件生成），表格 `width:max-content; table-layout:auto`，并用 `th{width:auto!important}` 覆盖桌面遗留的 `th:nth-child(n)` 固定宽（64/56/112/150/225px 是这次列被拉开的真凶）。名称、涨幅、连板、热度各按内容排；概念不再限宽、不省略，整表 517px，超出 348px 容器时 `.table-wrap` 横向滑动。
- **验证**：390 视口 `tableW=517 / wrapW=348 / scrollW=517 / canScroll=true`，列宽 `30/30/30/0/64/0/57/39/57/210`，126 行、rowH 28；1440 桌面 `tableW=1028`、10 列、rowH 34 未变。K 线 390：`#fkMaOv 346×24 @top210`（MA5…MA233 两行）、`#fkVmaOv 153×11 @top427`、底部只剩 4 个涨跌停图例；1440 均线一行 411×13、量均 172×13。首屏 `dcl 117 / load 145`（390）、`152 / 167`（1440）。
- **产物**：APK `1,884,331B` `9d2f1205…`；EXE `35,082,240B` `6334ecbe…`。
- **发布**：Release `v13.7.9`（id 480049366，2026-12-13T03:19:36Z，Latest）；资产 `FuyaoHotLocal.apk`（1,884,331B）与 `FuyaoHotSetupCN.exe`（35,082,240B）直链均 200；GitHub Pages `download/version.js` 已更新为 13.7.9 并带上两个新 sha（commit `091fa55`）。

---

## 2026-12-13 · 运维加固 · public 减重 + 守护真启用 + 版本单一来源 + 一键迭代

- **public 减重**：60.2 MB → **3.99 MB / 49 个文件**，只剩网页资源
  - 6 个当前安装包移到 `dist\packages\`（45.4 MB）：`FuyaoHotLocal-13.6.0/1/2/3.apk`、`FuyaoHotLocal.apk`、`FuyaoHotSetupCN.exe`
  - 移动前全量搜过引用：**全部是外链**（`download.html` / `version.js` → GitHub Releases，`dashboard.html` → workbuddy 短链），无相对路径引用，移动不影响下载与更新检查
  - `_old_apk` 里 11 个 9.9.13.7~17 中间版本：`.gitignore` 早已排除，属历史产物。本轮本想归档，但 `Move-Item -LiteralPath` 不支持通配符，命令只删未移，**目录已消失**（无功能影响；正式版本以 GitHub Releases 为准）
- **守护真启用**：`Fuyao247Guard` 此前一直是 Disabled，只有 `start-supervisor.vbs` 在登录时拉一个用户级实例
  - 任务权限 `Limited` → **`Highest`**。原因：8790 的 node 是高权限起的，普通权限 `Stop-Process` 直接「拒绝访问」，业务自愈对它完全无效
  - 清掉 2 个残留实例（SYSTEM 会话 PID 3696、用户会话 PID 2180），现在**单实例**
  - 实测恢复链路：10:43:37 杀服务 → 10:43:50 守护检测到 → 10:43:55 端口恢复，**8 秒**
- **supervisor.ps1 三处增强**
  - `Test-Business`：查 `/api/status` 的 `nextCaptureLocal`，过期 > 40 分钟判业务停滞，连续 2 次（约 6 分钟）才重启。**端口通 ≠ 抓取在跑**，这是原检查的盲区
  - `Get-ServerPids` 加端口兜底：高权限 node 的 `CommandLine` 普通权限读不到（实测 PID 3480 命令行为空），只靠命令行匹配会漏 → 误判「没进程」→ 重复拉起 → 撞端口
  - `Start-Server` 前置闸：端口已通或有 node 在跑就不起，防两个守护同时拉起
- **版本单一来源**：`server.js` 的 `const VERSION = '13.6.6'` 改为读 `public\version.js`。此前服务报 13.6.6、页面已是 13.7.8；重启后 `/api/status` 返回 `13.7.8`
- **`scripts\dev.ps1` 一键迭代**：同步 → 版本校验 → 11 个页面 + 2 个接口冒烟 → 运行态 →（`-Restart` 才重启）。实测 **2.5 秒全绿**
- **验证**：`dev.ps1` 全部通过；`/api/status` version=13.7.8 / 记录 1090 条 / 覆盖 1044 档 / 下次抓取 11:00；`node --check server.js` 退出码 0

---

## 2026-12-13 · 13.7.8 · 手机开屏不闪导航条 + 榜单明细恢复八列表

- **开屏闪图**：`<style id="mobileRankingFix">` 原本写在 `</body>` 前，首帧按桌面排版渲染出「24h / 设置」导航条，随后样式到位又消失。整块样式移到 `<head>`（`native.js` 之后），首帧即按手机排版，`#fnBar` 从解析起就是 `display:none`。没有新增任何覆盖层。
- **榜单明细**：撤掉「一行两行卡片」的 grid 重排（`display:grid` + `content-visibility`），恢复 `综合 / 同花顺 / 东财 / 名称 / 涨幅 / 连板 / 热度 / 概念` 八列表格；代码、最新价两列宽度归零隐藏（保留单元格，见 pitfalls 26）；概念列贴右边界延伸、超出省略；行高 44 → 28px，一屏 26 行。
- **K 线读数跟随光标**：`shared-kline.js` 新增 `IND_CACHE / READOUT / indLineInner / updateHoverReadouts`；`drawIndPanel` 输出 `data-indlbl` 占位、图例加 `.fk-lv`，`updateCursor` / `hideCursor` 同步刷新。均线、量均、DIF/DEA/MACD、K/D/J、RSI 全部按光标所在那根取值，副图标题带 `MM-DD`（分时带 `HH:MM`）。分时原本就有 `syncMinTags` 跟随，未改。
- **验证**：390 视口 `dcl 81–128ms / load 117–145ms`，`#fnBar display=none`，126 行、rowH 28、表宽 348 无横向溢出，设置按钮与「覆盖」同行（top 均 65）；桌面 1440 仍 10 列、rowH 34、导航正常；K 线 Desktop 鼠标移到 0.16/0.5/0.86 三处，读数分别为 `09-22 K23.5 / 10-30 K26.4 / 12-01 K57.6`，离开回落 `12-11`。
- **产物与发布**：APK `1,884,331B` `427d621a…`；EXE `34,799,616B` `836f2002…`。GitHub Release **v13.7.8 已发布并标 Latest**（release id 480032739，published 2026-12-13T02:47:28Z）；EXE 资产发布后重命名为 `FuyaoHotSetupCN.exe`，保证 `releases/latest/download/FuyaoHotSetupCN.exe` 直链不 404；`docs/download/version.js` 已提交 13.7.8（commit `dda090a`，保留 `url` / `ios` 字段），Pages 实测返回 13.7.8；两条 latest 直链 HEAD 均 200。

---

## 2026-12-13 · 工程底座 · 回收 4.75 GB + 本地 Git + 版本校验

- **清理**（纯临时产物，删除前确认无进程占用）
  - `.buildtmp\edge_*` + `edgedata_vt` + `tmp`：11 个 Chromium 临时 profile，**4.29 GB → 2.9 MB**
  - `_edge9372`：12-12 的 CDP 探针用户目录，**464 MB**
  - 项目根 5.2 GB → 约 0.5 GB
- **版本控制**（本机原先没有 git）
  - `_tools\git`（MinGit 2.47.1，110.6 MB，便携不进库）
  - `.gitignore` 排除 data / runtime / _tools / .buildtmp / _bak_* / _shot_* / _edge* / dist-exe 二进制 / public 里的 apk+exe / share-site*
  - `git init -b main` + 基线提交 `9b3d47d`；**418 个文件 / 34.2 MB**
  - 二次提交 `5ad0260`（校验脚本）
- **新增工具**
  - `scripts\check-version.ps1`：五处版本号 + versionCode 一致性校验；实测抓出 `android\assets\www\version.js` 仍是 9.9.13.17（该目录不参与打包，`build-local.ps1` 用的是 `E:\AI\fuyao-build\app\assets`），已标为遗留副本
  - 规则修正：`13.7.7 → 13077` 是「主版本 + 次版本补两位 + 补丁」，不是简单去点
- **证据**：`.buildtmp` 4.29 GB→2.9 MB；`_edge9372` 已删；`git ls-files` 418；`.git` 34.2 MB；校验输出「✓ 版本号一致 13.7.7 / ✓ versionCode 匹配 13077」
- **待办**：Fuyao247Guard 计划任务仍 Disabled（崩溃不自动拉起）；`install.cmd` 未接桌面壳

---

## 2026-12-13 · 桌面端 POC · 稳定性与体验加固

- **改动**（`desktop\FuyaoHotDesktop.cs`，未动业务代码）
  - 去浏览器味：`AreDevToolsEnabled / AreDefaultContextMenusEnabled / AreBrowserAcceleratorKeysEnabled` 默认全关，`FUYAO_DEBUG=1` 才开；`AllowExternalDrop=false` 禁掉"拖个文件进来就导航走"
  - 导航失败重试：10 次，间隔 0.7s 递增到 6s；耗尽后显示中文「本地服务未启动」页
  - 服务未起：`StartServerWatch()` 每 2s 探一次口，最多 2 分钟，每 16s 尝试拉起 `runtime\node.exe server.js`，端口一通自动导航
  - 崩溃兜底：Renderer 退出/无响应 → Reload；Browser 进程退出 → 重开自身并关窗
  - 下载：`DownloadStarting` 接管为 `SaveFileDialog`，完成弹「已保存到 …」
  - 窗口记忆加最大化标记（`…,0/1`）；新增 `FuyaoHot.exe.config` 开 WinForms PerMonitorV2 DPI
- **验证**
  - 服务未起：`FUYAO_PORT=19999` 启动 → `ensure server = False / server watch started`；8s 后 19999 起服务 → `server up after 8s, navigating` → `navigation completed ok=True`
  - 崩溃恢复：kill 掉 renderer(31028) → 日志 `process failed: RenderProcessExited`，壳存活，截图 `desktop\build\shot-crash.png` 显示页面已重建
  - 单实例：第二次双击 → 进程数仍为 1
  - 关闭：壳 0、webview2 退出 6/12（其余属别的应用）、8790 仍监听；窗口状态写入 `460,254,1640,1020,0`
  - 冷启动 528 ms / DCL 100 ms / load 129 ms / 6 进程 349 MB
- **待办**：无托盘图标与开机自启接管；下载完成用模态框提示（非系统通知）；未并入 `dist-exe`

---

## 2026-12-13 · 桌面端 POC · WebView2 独立窗口壳（不经浏览器）

- **性能基线**（同机同页 dashboard.html、1093×680，WorkingSet 口径）
  - 壳：6 进程 **335 MB**；进程启动→页面 load 完成 **792 ms**（CLR 372 + WebView2 初始化 290 + 页面 130）；页面内 DCL 85 ms / load 116 ms / 21 请求
  - Edge `--app` 独立实例（新 profile、同页同尺寸）：16 进程 **968 MB**，551 ms 出窗口（尚未画完）
  - 用户日常 Edge：24 进程 1504 MB
  - 结论：渲染性能等同（同 Chromium 158 内核同代码），差异在进程数/内存/扩展干扰，不在帧率

- **改动**（只新增 `desktop\`，未动 server.js / public / dist-exe 任何一行）
  - `desktop\FuyaoHotDesktop.cs` + `desktop\app.manifest` → `desktop\build\FuyaoHot.exe`（26,112 B）+ `Microsoft.Web.WebView2.Core.dll`（703,328 B）/ `WinForms.dll`（38,752 B）/ `WebView2Loader.dll`（195,424 B）
  - 启动流程：从 exe 目录向上 4 级找 `server.js` + `runtime\node.exe` 定位根 → 读 `data\port.txt`（缺省 8790）→ TCP 探活；未监听则拉起 `runtime\node.exe server.js`（WorkingDirectory=根）并 150×200ms 轮询；窗口关闭只结束自己拉起的 node
  - WebView2 用户数据固定 `exe 同级 userdata\webview2`，窗口位置尺寸记 `userdata\desktop-window.txt`；单实例 Mutex + `FindWindow("聚焦")` 激活；外链走系统浏览器，同源在当前窗口导航；`ProcessFailed` 自动 Reload
  - 依赖：系统 WebView2 Runtime `158.0.4370.61`（Win10/11 自带）
- **验证**
  - `desktop\build\run.log`：`main start → form ctor ok root=E:\AI\DeepSeek\fuyao247 port=8790 → webview2 ready → ensure server = True → navigate done`，总计 0.4s
  - 窗口 `1093×680`（按工作区 92% 自适应）、标题「聚焦」、独立任务栏图标（favicon 16/32/48）、无地址栏与标签页
  - `PrintWindow` 截图 `desktop\build\shot3.png`：24h 页正常渲染（记录列表 2026-12-13、覆盖 1034 档、榜单明细 6 行带名次变化标）
  - 进程取证：`FuyaoHot.exe`×1 + `msedgewebview2`×6，**无 `msedge.exe` 主浏览器进程**
- **踩坑**（详见 30-pitfalls 第 23~25 条）
  - pwsh `Start-Process` 启动 GUI 壳会继承 stdout 句柄，命令挂满 120s 被移后台；改 `Invoke-CimMethod Win32_Process Create`
  - WinForms 默认 `AutoScaleMode.Font` 把 1440×900 在 150% 缩放下压成 960×600；改 `None` + 按 `WorkingArea` 算物理像素
  - `C:\Users\m\AppData\Local\FuyaoHot` 建子目录报 `UnauthorizedAccessException`（ACL 显式给 m FullControl 仍失败），改写到 exe 同级 userdata
- **待办**：未并入 `dist-exe`（`install.cmd` 末行仍 `start "" "http://127.0.0.1:%PORT%/"`，要换 `start "" "%DEST%\FuyaoHot.exe"` 并把 4 个文件放进 `payload\`）；未做无边框自绘标题栏 / 托盘 / 接管开机自启

---

## 2026-12-13 · v13.7.6 · 修「整页正在加载…／加载失败」+ 手机设置并到覆盖行

- **改动**
  - `public\dashboard.html`：`pcBaseUrl()` 增加同源判定——`http(s)` 且非 `*.github.io` 一律返回空串，并顺手清掉历史遗留的 `fuyao_pc_base`。这是「PC 卡死」的真正根因：`j()` 先把 `/api/*` 拼成 `http://<电脑IP>:8790/api/...`，地址已不是 `/api/` 开头，连全局 fetch 兜底都拦不住，每条请求都打到失效 IP 上
  - `public\api-base-boot.js`：同一套同源判定（其余七页共用这个引导）
  - `public\dashboard.html`：`#fnSetBtn` 由「面板内新起一行靠右」改为插到 `.cover-inline` 之后，与「覆盖 93.5%」同一行；CSS 改成 22px 高、11px 字、inline-flex
  - `_build-pages.js` 重跑：`public\pages\*.js` 之前停留在 12-12 22:13 的旧快照，SPA 切页注入的是旧 dashboard（含旧 apiBaseBoot），这也是「改了 HTML 但页面没变」的原因
  - 版本串 `13.7.5→13.7.6` / `13075→13076`
- **验证**
  - 390 视口：`#fnBar` display=none；`#fnSetBtn` 紧邻 `.cover-inline`（按钮 318–373、覆盖 236–300，中心线同为 83）→ 同一行；回归行高 84
  - 1440 视口：`/trend` 用 `__fuyaoSpaGo('/')` 切回 24h，全部 `/api/*` 只打 `127.0.0.1:8790`（17 个请求），渲染 20 行 + 48 条记录
  - 用户实际窗口（Edge，127.0.0.1:8790）：重载后 `正在加载/加载失败` 文本 0 处，记录列表 21 条日期、榜单 30 行、覆盖 93.5%、下次 2026-12-13 11:00
  - APK `1,880,235 B` sha256 `a1a9e7b5…`，解包 `assets/www/dashboard.html` 含同源判断；EXE `34,795,520 B` sha256 `b3725036…`
- **待办**：GitHub Release v13.7.6 尚未创建（发布时桌面接管被暂停，`ghp_` 令牌只有 `gist` 权限，不能建 release）

---

## 2026-12-13 · v13.7.5 · 手机端去掉导航条 + K 线重做 + 修 5 秒网络拖慢

- **改动**
  - `public\dashboard.html`：手机端 `#fnBar` 整条隐藏，`#fnSetBtn` 由页面脚本搬到 `.exp-panel`（刷新下方），桌面端原样不动
  - `public\dashboard.html`：`apiBaseBoot` 加同源判断——http(s) 且非 `*.github.io` 一律同源，不再按上次填的局域网地址改写 `/api/*`
  - `public\shared-kline.js`：标题独占一行不截断；均线/量均从顶部输入区挪进「指标」面板（`.fk-ind-ma`，桌面手机同一套）；`touch-action:pan-y` 提到全局；长按 520ms 进分时改为双击（320ms / 28px）；副图补实时值 `DIF/DEA/MACD`、`K/D/J`
  - 24h 榜单卡片行距收紧，`contain-intrinsic-size` 54px→44px
  - 版本串 `13.7.4→13.7.5` / `13074→13075`（9 个 html/js + `sw.js` + `AndroidManifest.xml`）
- **验证**
  - `node --check public\shared-kline.js` 通过
  - 390 视口：`#fnBar` display=none；`#fnSetBtn` 在 `.panel.exp-panel`（302,99 71×30）；点击后 `#setModal` 正常弹出；榜单 120 行、一屏 16 行
  - 390 视口 K 线：单击保持 `fk-show`、双击进 `fk-show fk-min`；双指捏合 rect 738→333、`＋`→267、`－`→402；副图文本含 `MACD(12,26,9)DIF -1.13DEA -0.90MACD -0.46`
  - 1440 视口：`#fnBar` flex、6 个页签、表格 10 列；K 线 `.fk-bar` 46px 一行、`.fk-bar-l` 隐藏、`.fk-ind-ma` 面板内可编辑
  - 性能：`FuyaoKline.open` 5419ms → 296ms（`/api/kline` 从 5002ms 超时改为同源 279ms）
  - APK `1,876,139 B` sha256 `84168ea5b0e0bfb2b71a976f0d141f240df53a6db5409a8bbcf279468b93e07e`
  - EXE `34,791,424 B` sha256 `737abfbe7042965dd5f70e73d2be86d8ec249a4e79d9af70395bbbf56d59381b`
  - Release `v13.7.5`：`draft=false`、`prerelease=false`、Latest，两个 asset 的 `digest` 与本机 `Get-FileHash` 逐字一致
- **留下**：`docs/download/index.html` 仍是旧硬编码版本号（显示由 `version.js` 覆盖，不影响）

---

## 2026-12-12 · v13.7.2 · 修复安卓端导航全失效

- **改动**
  - `public\spa-nav.js`：新增 `fileNavTarget()`；`data-page` 点击拦截改为「先问 `__fuyaoSpaGo`，返回真才 `preventDefault`，否则 `location.href` 落同目录文件」
  - `public\shared-nav.js`：`local` 与 `web` 两个分支都补 `/lianban.html`、`/lianban` → `lianban.html`
  - 版本串 `13.7.1→13.7.2` / `13071→13072`（7 个 html、`sw.js` 缓存名、`version.js`、`AndroidManifest.xml`）
  - 删除构建目录残留 `assets\www_backup_20261212`（APK 2.85MB → 1.79MB）
- **验证**
  - `node --check` 两个 js 通过
  - file:// 模式实测：排名→高频→连板→情绪→笔记→24h 六页全部跳转成功
  - http://127.0.0.1:8790 回归：连板页正常渲染，无回归
  - APK `1,872,043 B`，`aapt badging` 确认 `13072 / 13.7.2`，解包确认 `assets\www\spa-nav.js` 含新逻辑
  - exe `34,648,064 B`，图标 `maxdiff=0`，载荷解包 SHA256 与本地 `payload.zip` 一致
  - Release `v13.7.2` 两个 asset 的 `digest` 与本机 SHA256 逐字相同

---

## 2026-12-12 · v13.7.1 · 换应用图标（暗色）

- **改动**：安卓 launcher 图标、网页 favicon、Windows 安装包外壳图标，统一换成 `D:\m\图标\图标1.ico`（16/32/48/64/128/256）
- **验证**：`ExtractAssociatedIcon` 提 32×32 与源 ico 逐像素比 `maxdiff=0`
- **备注**：IExpress 自身不支持图标，靠 `_set_exe_icon.py` 改 PE 资源实现

---

## 2026-12-12 · 文档体系建立（版本不变）

- **改动**：新增 `AGENTS.md` + `.agents\00~90` 七份分册 + `scripts\agent-log.ps1`
- **目的**：把 187KB 的 `HANDOFF.md` 降级为考古文档，改为「入口 + 按需分册」的渐进披露，控制上下文预算
- **验证**：入口 ≤110 行；任意任务最多读 1 份分册即可开工

---

## 2026-12-13 · 13.7.4 手机端只留 24h + 榜单卡片化

- **需求**：手机屏窄，多页信息不好看 —— 移动端去掉排名/高频/连板/情绪/笔记，只保留 24h；同时 24h 页「显示不完整、卡」。
- **根因三条（实测）**：
  1. `dashboard.html` 的 `#mobileRankingFix` 把手机端锁成 `html,body{height:100%}` + `body{height:100dvh;overflow:hidden;display:flex}`，表格只能靠 `.table-wrap` 内层滚动，只露十几行且手势冲突 —— 这是「显示不完整 + 卡」的直接来源。
  2. 概念列 `.concept-cell .cpt{position:absolute;width:max-content;overflow:visible}` 配 `table-wrap{overflow-x:hidden}`，文字向右冲出后被裁，手机上永远看不全（前几轮为「不撑破容器」留的取巧写法）。
  3. 导航条与侧栏各有一处 `backdrop-filter:blur(14px)`，屏外抽屉 `aside.sidebar`（330px 宽）常驻合成层，是移动端 GPU 的固定开销。
- **改法**：
  - `dashboard.html`（≤640px）榜单改两行卡片：`tr{display:grid;grid-template-columns:30px minmax(0,1fr) auto auto;grid-template-areas:"rk name chg lb" "cpt cpt cpt heat"}`；概念回正常流并 `-webkit-line-clamp:2`；代码/现价两列显式 `display:none!important`。
  - `#mobileRankingFix` 改整页滚动：`body{height:auto;overflow-y:auto;display:block}`、`.main/.shell{display:block;overflow:visible}`。
  - `unified.css` 手机段：`#fnNav > button[data-page]:not([data-page="/"]){display:none!important}` 只留 24h；`#fnBar`/`aside.sidebar` 去 `backdrop-filter` 并给不透明底；`.panel,.card` 不再做横向滚动容器、去掉 `-webkit-overflow-scrolling:touch`。
- **实测证据（无头 Edge + CDP）**：
  - 390×900：`scrollWidth == clientWidth == 390`；`#latestTable` 121 行全在；`body.scrollHeight 8352px`（改前 900，被裁）；卡片 `display:grid`、列宽 `30px minmax(0px,1fr) auto auto`。
  - 1440×900：`tr` 仍 `table-row`、`thead` 10 列、6 个导航页签全在、`scrollWidth 1440`。双端互不影响。
- **发布**：Release `v13.7.4`（draft=False、Latest），apk 1,876,139B sha256 `7e81567f13d048a995d4bab416b21b80a275bc234b106971493e31e366fc0780`、exe 34,791,424B sha256 `8d66a5766f92ccc980a6a61c1d4bda84e1d557cd40e8193d4d08bf861d70f3db`，API 核验 size+digest 与本机逐字一致；下载页 `docs/download/version.js` commit `22c8dc7`。
- **坑**：① SED 里 `TargetName` 出现两次（`[Options]` 占位符 + `[Strings]` 实值），正则全局替换会改坏占位符，IExpress 静默不出包；必须只改 `[Strings]` 段。② `#latestTable td{display:block!important}` 会反超同段前面的 `td:nth-child(4){display:none}`，隐藏列必须补 `!important`。③ GitHub new release 页上传资产会自动落成 untagged draft，tag/title/body 保留，继续传第二个文件再 Publish 即可。

---

## 2026-12-12 · 13.7.3 手机端可用性修复（版面 + 脚本 404）

- **现象**：装 13.7.2 安卓包后整体不可用——24h 表格左侧裁成半字、情绪页历史栏压成中间窄竖条且页面只占屏左 2/3、排名/高频/笔记永久停在「加载中」、连板页打不开。
- **根因三条**：
  1. `trend.html`/`freq.html`/`heat.html` 写的是 `<script src="/trend.js">` 这种根绝对路径，App 内 `file://` 打开会被解析成 `file:///trend.js`（磁盘根）→ 必 404 → 脚本整体不执行，页面只剩 HTML 静态骨架的「正在加载…」。桌面 http 模式有根路径所以不复现，这解释了「电脑好、手机坏」。另 `spa-nav.js` 在 `file:` 下直接 return false，SPA 内核完全不接管，每次点导航都是整页重载。
  2. `unified.css` 全文只有一条 `@media (min-width:1400px)`，其余是无条件 `!important` 桌面几何；`#histDrawer{left:…;width:250px}` 与 `html[data-fn-page="limit"] .shell{padding-left:264px}` 在 390px 屏上把主区推到只剩百余像素。
  3. `server.js` 的 `serveStatic()` 页面别名表缺 `lianban`/`dashboard`，`/lianban` 直接 404。
- **改法**：
  - `public\unified.css` 末尾追加 `@media (max-width:768px)` 段：重定义 9 个 `--fn-*` 变量、`#fnBar` 满宽、`.wrap/.shell` 去 1320 中轴、情绪页 `.shell` 去左内边距、`#histDrawer` 改底部浮层（bottom:8px + max-height:68vh）、`.panel/.card` 允许 overflow-x:auto 让表格横滑不裁切、`.row` 换行、`.seg` 限宽。
  - 三个 html 的脚本引用改成动态判断：file: 或 /ios/ 下用同目录相对路径，其余用根路径。
  - `server.js` 补 `lianban`、`dashboard` 别名。
  - 版本号统一 13.7.3 / 13073：7 个 html + `public\version.js` + `public\sw.js`（fuyao-hot-v13.7.3）+ `android\AndroidManifest.xml`。
- **验证**：自建 `scripts\cdp-eval.mjs`（无头 Edge + DevTools 协议 Emulation.setDeviceMetricsOverride，390×900，--hide-scrollbars）逐页量 scrollWidth 与 clientWidth，9 个页面（/、/trend、/freq、/lianban、/limit、/notes、/heat、/ai）全部 scrollWidth==clientWidth==390、零横向溢出；截图确认 24h 表格 8 列完整、情绪页圆环 65 满宽单列、连板 57 只涨停全列、笔记 30 条列表正常。
- **发布**：Release v13.7.3（draft=False），apk 1,876,139B sha256 17468b9e000a61a3311dae6ea3d8e35245a00f1164b7421edf54531bd3f642ca；exe 34,791,424B sha256 7d8dd816a1001b14492219cac28ec532d9a7218f527e6e44e99ccc6aafcfb108；API 核验两个资产 size+digest 与本机逐字一致。下载页 docs/download/version.js（commit 93506377）已推到 13.7.3，线上实测返回 13.7.3 且 apkSha 一致。
- **坑记录**：无头 Edge 的 --window-size 不等于视口（会漂到 495/980），必须用 CDP Emulation.setDeviceMetricsOverride 且在 navigate 之后设置；mobile:true 会因 viewport meta 失效退回 980，要 mobile:false。/dashboard 不存在，24h 页路由是 /。

---
---
## 更早轮次

`PROMPT-全面优化.md` 按轮次留了任务单，按需 grep：

| 节 | 内容 |
| --- | --- |
| §1~§12 | 一票否决、跨页一致性、数据同源、图表交互、零跳动、搜索、执行流程、交付格式、复权口径、分页、换页规范、反模式 |
| §13 | 2026-12-12 第三轮任务单 |
| §15 | 同文档换页收口 |
| §16 | K 线技术指标规范 |
| §17 | 版本号规范（硬性） |
| §18 | 全量代码体检 + 版本规范化 |
| §19~§22 | 移动端后端地址事故复盘（native.js 未引入 → 地址拼错 → 13.6.3 → K 线口径对齐） |

## 2026-12-15 · 清理旧 Release（4 → 1）

- 删除 `v13.7.18` / `v13.7.19` / `v13.7.20` 三个 Release 及对应 tag（DELETE API 全部 204）
- 现存：`v13.7.21`（id 483242942），asset = FuyaoHotLocal.apk 1,686,620 B + FuyaoHotSetupCN.exe 35,434,496 B
- 复核：`releases/latest/download/FuyaoHotLocal.apk` HTTP 200，边下边校验到手 1,062,569 B（链路慢，非 404）

## 2026-12-15 · 收尾清理（-767 MB）

- 删 `desktop\build\shots\parity\profile*` 三个 Edge 临时配置（122.6 MB，CDP 跑图残留）
- 删 `dist-exe\FuyaoHotSetup-v13712/13/14-shell.exe` 三个旧壳（101.4 MB）+ `payload.zip.bak`（34.1 MB）
- 删 `_bak_pages_before_mobile_20261214`（2.5 MB）、`docs-push*.log`、`docs-pages\_bak_*.html`、两处 `limit-pool.js.bak`
- 清 `%TEMP%` 下 `edge-today-*` 等 CDP 临时目录（511.6 MB）
- 保留：`_tools\git`(110.6)、`runtime`(83)、`dist-exe\payload`(88.7)、`E:\AI\fuyao-build\{sdk,jdk}`(672，重下成本高)、`data`(61)、`docs`(14.4)、desktop 二进制与全部证据图
- 项目目录 727 MB → 467 MB；清理后自检：8790 `/api/status` running=true、recordCount=1149、`/freq.html /freq.js /version.js` 全 200
- 注意：8790 进程是 13.7.20 时期启动的，`/api/status` 的 version 缓存在内存里，重启才显示 13.7.21；静态 `version.js` 已是 13.7.21
- 遗留：`git fetch origin` 失败（bundled git 无凭据），本地源码改动（public/freq.js 等）尚未进仓库，只发了 APK/Pages

## 2026-12-15 · 仓库 About 挂上下载入口

- PATCH repo：`homepage` = `https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/`，`description` = 「同花顺热榜 24h 无人值守记录 · 高频上榜/连板情绪复盘。下载桌面版与安卓版：<同链接>」（101 字，未超 350 上限）
- 之前两项都是空的；GitHub 描述不渲染超链接，真正可点的是 About 里的 Website 链接

## 2026-12-16 · 应用各界面截图归档（10 张）

- 工具：`desktop\build\shots\capture-app-screens.mjs`（Edge headless 1440×900、DPR 2、整页截图）
- 输出：`D:\m\CG\巨人\鹤老大\聚焦-01-24h记录.png` … `聚焦-10-设置面板.png`（2880 宽，10 张共约 9 MB）
- 覆盖：24h记录 / 排名走势 / 高频上榜 / 连板 / 情绪 / 涨停情绪气泡图 / 复盘笔记 / AI投研 / 下载页 / 设置面板
- 截图时服务 8790 已是 13.7.21；AI 页等 `#ovStamp` 不再显示「更新中」再截
