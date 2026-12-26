<div align="center">
  <img src="docs/download/icon-512.png" width="112" alt="聚焦应用图标">
  <h1>聚焦 · A 股短线复盘工作台</h1>
  <p>整点抓取同花顺热榜与东财连板，本机落盘，多端同源。</p>
  <p>
    <a href="https://huuohuo.github.io/fuyao-hot/download/"><img alt="下载页" src="https://img.shields.io/badge/下载页-GitHub%20Pages-e8384f?style=flat-square"></a>
    <a href="https://huuohuo.github.io/fuyao-hot/manual/"><img alt="使用说明" src="https://img.shields.io/badge/使用说明-看这一份-e99043?style=flat-square"></a>
    <a href="https://github.com/huuohuo/fuyao-hot/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/huuohuo/fuyao-hot?style=flat-square&label=最新版本"></a>
    <img alt="Windows" src="https://img.shields.io/badge/Windows-10%20%2F%2011%2064位-0078d4?style=flat-square">
    <img alt="Android" src="https://img.shields.io/badge/Android-6.0%2B-3ddc84?style=flat-square">
  </p>
</div>

---

## 这是什么

**聚焦**是一个跑在本机的 A 股短线复盘工具：每个整点自动抓取同花顺热榜与东财连板数据并落盘，提供 **24h 榜单、排名走势、高频、连板、情绪、历史热榜、笔记和个股 K 线**。同一套前端供 PC 网页、Windows 桌面壳、安卓 App 和网页静态版使用，数据默认只存在自己的设备里。

## 界面预览

![高频页面预览](docs/download/preview.jpg)

## 下载安装

| 端 | 安装包 | 适用 | 说明 |
| --- | --- | --- | --- |
| Windows | [FuyaoHotSetupCN.exe](https://github.com/huuohuo/fuyao-hot/releases/latest/download/FuyaoHotSetupCN.exe) | Windows 10 / 11 64 位 | 一键安装，自带运行环境；WebView2 桌面壳 + 托盘常驻，内含 Node 服务 |
| 安卓 | [FuyaoHotLocal.apk](https://github.com/huuohuo/fuyao-hot/releases/latest/download/FuyaoHotLocal.apk) | Android 6.0 及以上 | 本地独立版：自己抓、自己存、自己定时，内置 24h 与高频页 |

- **下载页**：<https://huuohuo.github.io/fuyao-hot/download/> —— 最新版本号、安装包大小、更新说明和 SHA-256，支持在浏览器里校验本地安装包。
- **使用说明**：<https://huuohuo.github.io/fuyao-hot/manual/> —— 安装前准备、Windows / 安卓安装步骤、首次配置、页面与 K 线、数据备份同步和常见问题；安装后也可在应用内「设置 → 关于与更新 → 使用说明」离线查看。
- **全部版本**：<https://github.com/huuohuo/fuyao-hot/releases>
- 安装包未签名：Windows 若提示「已保护你的电脑」，点「更多信息」→「仍要运行」；安卓允许「未知来源」安装即可。
- 包内为纯净副本，不含 API Key 与历史记录。

## 快速开始

1. 安装并打开 App（Windows 桌面端会自动打开 <http://127.0.0.1:8790/>）。
2. 首次使用在设置里填扶摇 API Key（`sk-fuyao-...`）：到 <https://fuyao.aicubes.cn/> 注册登录 → 控制台复制 Key → 粘贴到 App 点「保存并校验」。Key 只写本机 `data\config.json`，页面只显示掩码。
3. 点「立即抓取一次」验证链路；之后每个整点自动抓取。
4. 电脑端和手机端可在同 Wi-Fi / USB 下互传记录，只补缺失、不覆盖已有。

> 数据来源：扶摇 API（同花顺金融数据接口，免费）。首次填写 Key 后即可拉取热榜、连板、指数与 K 线数据。

## 功能与页面

| 页面 | 路由 | 能看什么 |
| --- | --- | --- |
| 24h | `/` | 运行状态、覆盖率、左侧记录列表、榜单明细、导出 Excel |
| 排名 | `/trend` | 名次走势，前 20/30、12~72 档，点列回看当时榜单 |
| 高频 | `/freq` | 高频上榜股，单屏表格 |
| 连板 | `/lianban.html` | 连板梯队、封单、板型、晋级率 |
| 情绪 | `/limit` | 情绪温度、周期定位、炸板/跌停、题材主线 |
| 历史 | `/history.html` | 近 1 年每日热榜 TOP30，点行看当日 K 线 |
| 笔记 | `/notes.html` | 本地笔记：新建、查看、编辑、复制全文、删除（存本机 `data\notes-local.json`） |

其他能力：

- **每日收盘复盘长图**：一键生成，横向紧凑分栏。
- **存储看板与历史分时归档**：近 60 交易日保留 1 分钟明细，更早自动并月压缩；数据体检缓存、盘前缺档口径、备份一键恢复（预览 → 恢复前快照 → 合并覆盖）。
- **自定义保留天数**、设置页 CSV 分时导入。
- **云同步**：把本机数据同步到云端 / 与电脑端同步。
- **系统公告与历史公告**：启动时推送最新公告；设置 → 关于与更新 → 历史公告可回看；字号 10–22px 可调。

## K 线

- 点榜单任意一行打开个股日 K；数据走 `/api/kline?code=000001.SZ&days=0`，服务端带 Key，前端不碰 Key。
- 默认 PC 近 4 个月、手机近 2 个月，支持拖动、滚轮/双指缩放，1 年 / 半年 / 3 月 / 1 月 / 全部。
- 均线最多 6 根（默认 5/10/20/30），量均最多 3 根（默认 5/10）；配置存浏览器本地。
- 指标读数跟随光标：指到哪天（哪分钟）显示哪天的 MA、量均、DIF/DEA/MACD、K/D/J。
- 涨跌停按代码前缀取 10% / 20% / 30% 限制，用前一日收盘算封板价。

## 各端说明

| 端 | 入口 | 说明 |
| --- | --- | --- |
| PC 网页 | <http://127.0.0.1:8790/> | Node 常驻服务，零 npm 依赖 |
| Windows | `FuyaoHotSetupCN.exe` | WebView2 桌面壳 + 托盘常驻；安装到 `%LOCALAPPDATA%\聚焦`，写 HKCU 卸载项、App Paths、开机自启与快捷方式，保留已有配置和记录 |
| 安卓 App | `FuyaoHotLocal.apk` | 本地独立版，数据存 App 私有目录，卸载才会清空；右下角「⋯」是菜单入口 |
| 网页静态版 | <https://huuohuo.github.io/fuyao-hot/> | GitHub Pages 在线查看 24h / 排名 / 高频 / 情绪，数据来自仓库公开快照 |

安卓端与电脑端差异：安卓端内置 24h 与高频页，导出 CSV（不是多工作表 xlsx），不含排名 / 连板 / 情绪 / 历史 / 笔记等电脑端页面；覆盖率从安装当天起算。

## 数据、备份与接口

- 热榜快照：`data\records\*.json`，文件名即记录 ID（如 `2026-12-13_11-00`）。
- 连板快照：`data\limit\*.json`。
- 配置：`data\config.json`（含 API Key，**不要提交、不要外传**）。
- 笔记：`/api/notes/*` 读写本机笔记目录；手机端可连 USB 或同 Wi-Fi 与电脑互传记录。
- 导出：`/api/export.xlsx`（全部）或 `?days=N`（最近 N 天）。

常用接口：

| 接口 | 用途 |
| --- | --- |
| `GET /api/status` | 服务状态、版本、下次抓取、覆盖率 |
| `GET /api/records` | 记录列表 |
| `GET /api/market` | 三大指数 + 成交额 + 涨跌家数（15 秒缓存） |
| `GET /api/kline` / `GET /api/minute` | 日 K / 分时 |
| `GET /api/limit` | 连板情绪快照 |
| `GET /api/hot-history?date=YYYY-MM-DD` | 历史热榜单日 TOP30（仅近 1 年） |
| `POST /api/restart` | 唯一重启方式，轮询等恢复 |
| `GET /api/health` | 守护探针，返回 `ok` |

## 24 小时运行

- 电源策略：交流电下不睡眠、不休眠（屏幕可关）。
- Windows 登录后桌面壳静默启动并拉起服务（`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`，`FuyaoHot.exe --min`），不需要管理员权限。
- 重启自愈：`POST /api/restart` 退出前先派生新进程。
- 关机 / 断电期间的空档补不回来（接口只给实时榜）；开机后当前整点会补抓一次。
- 版本号以 `public\version.js` 为唯一真源；更新检查使用固定清单 `https://fuyao-hot-update.github.io/version.js` 与本仓库 GitHub Release，公告走固定地址 `https://fuyao-hot-update.github.io/notice.js`。
- 仓库内置 GitHub Actions 抓取工作流（`.github\workflows\capture.yml`），用于云端抓取并更新 `docs\` 公开数据。

## 内存与功耗

- **内存（Windows 实测）**：桌面壳 + Node 服务 + WebView2 整棵进程树，托盘后台常驻约 1 小时后工作集合计约 **850 MB**（私有内存约 1.0 GB）。其中 WebView2 渲染进程约 416 MB、Node 服务约 85 MB、桌面壳约 48 MB；打开页面、加载历史记录和长时间运行会有波动。
- **CPU**：同一状态 20 秒采样平均约占整机 CPU **1.3%**（i7-13700HX / 24 线程口径，约 0.3 个逻辑核），主要来自 WebView2；整点抓取和手动刷新时短时上升。
- **功耗**：采样期间 GPU 利用率为 0，没有持续图形计算；整点抓取时短时占用上升，其余时间按 30 秒（状态）与 5 分钟（榜单）定时刷新。桌面端未接外置功率计，不标具体瓦数；需要 24 小时在线，建议插电并允许关屏不休眠。

## 本地构建与发布

```powershell
# 1) 改完 public/*.html 后重建 SPA 页面快照（切页读取 pages/*.js）
node _build-pages.js

# 2) 重建 iOS / 网页静态站与 GitHub Pages（docs/）
python ios\build-ios.py
python scripts\build-pages.py

# 3) 安卓安装包
_sync-assets.ps1
android\build-local.ps1

# 4) Windows 安装包（壳 → payload → zip → sed → iexpress → 回写 version.js）
pwsh -File dist-exe\build-setup.ps1

# 5) 发版收尾：更新线上版本清单 + 同步本机 + 上传 GitHub Release 安装包
pwsh -File scripts\publish.ps1
```

- `scripts\publish.ps1` 使用 Windows 凭据管理器里的 `git:https://github.com` token，更新线上 `docs/download/version.js`、下载页与图标，并把 APK / EXE 上传到对应 tag 的 GitHub Release。
- 安装包资产固定名：`FuyaoHotLocal.apk` / `FuyaoHotSetupCN.exe`，保证 `releases/latest/download/<资产名>` 直链可用。
- 单独重传 APK：`pwsh -File scripts\upload-apk.ps1`。
- 线上页面由 GitHub Pages 从仓库 `docs/` 目录发布；`public\download.html` 是下载页唯一源，`scripts\build-pages.py` 的 `build_download()` 生成 `docs\download\` 静态副本。
- 更细的架构、前端、发版规则与踩坑记录见 `.agents\`（入口 `AGENTS.md`）。

## 目录结构

```text
fuyao247\
├─ server.js              零依赖 HTTP 服务 + 整点调度 + 导出
├─ public\                PC / 安卓共用前端（unified.css、shared-kline.js、pages\*.js）
├─ android\               安卓工程 + build-local.ps1
├─ desktop\               WebView2 桌面壳
├─ dist-exe\              IExpress 安装包工程
├─ ios\ + share-site\     iOS / 网页静态站构建与产物
├─ docs\                  GitHub Pages 静态站（含 download\ 下载页）
├─ data\                  records / limit / config.json / 日志（不提交密钥）
└─ scripts\               发版、同步、检查与维护脚本
```

## 安全与声明

- 服务默认只监听 `127.0.0.1`；如需手机同 Wi-Fi 访问，可在 `data\config.json` 将 `host` 改为 `0.0.0.0`（或使用 USB 反向映射）。接口没有登录鉴权，公用网络不要开放 `0.0.0.0`，或加一层带密码的反向代理。
- API Key 只存在 `data\config.json`，接口响应只返回掩码。
- 安装包通过 GitHub Release 云端直链分发（下载页核对版本号与 SHA-256）；不要从非官方第三方来源安装。
- 本项目仅供学习研究，不构成投资建议。