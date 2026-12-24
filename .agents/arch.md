# 架构与文件地图

> 找文件、找接口、找端口、定位代码时读这一份。**不要靠记忆猜路径。**

## 1. 根目录（只列会碰的）

```
E:\AI\FuyaoHot\fuyao247\
├─ AGENTS.md              ← 唯一入口
├─ .agents\               ← 本套文档
├─ server.js              ← 唯一后端，Node 内置模块，无 npm 依赖
├─ runtime\node.exe       ← 自带运行时
├─ public\                ← PC 网页 + 安卓 assets 源
│  ├─ dashboard.html      ← 24h 首页 / 全站布局基准
│  ├─ trend|freq|limit|notes|lianban|history.html
│  ├─ unified.css         ← 版式唯一控制源
│  ├─ shared-kline.js     ← 三端共用 K 线
│  ├─ shared-nav.js / spa-nav.js
│  ├─ shared-sync.js      ← 全站同步脚本（各页外链引入，唯一真源）
│  ├─ shared-notice.js    ← 全站系统公告弹窗（拉固定源 notice.js，详见 release.md §9）
│  ├─ native.js           ← 安卓原生桥
│  ├─ pages\*.js          ← _build-pages.js 生成的 SPA 快照
│  └─ version.js          ← 版本唯一真源
├─ android\               ← 安卓工程 + build-local.ps1
├─ desktop\               ← WebView2 桌面壳（FuyaoHotDesktop.cs）
├─ dist-exe\              ← Windows 安装包工程（setup.sed / payload\）
├─ data\                  ← records\ / limit\ / config.json / 日志
├─ lib\                   ← market.js、limit-pool.js 等抓取与业务
├─ scripts\               ← check-all.ps1 / check-version.ps1 / agent-log.ps1 / publish.ps1 …
└─ ios\                   ← iOS 单文件版（线上已下线，仅留构建源）
```

构建产物不在项目里：APK 在 `E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk`；EXE 在 `dist-exe\FuyaoHotSetupCN.exe`。

## 2. 页面 ↔ 路由 ↔ 文件

| 页面 | 路由 | 文件 | 备注 |
| --- | --- | --- | --- |
| 24h 记录 | `/` | `public\dashboard.html` | **全站布局基准页** |
| 排名 | `/trend` | `public\trend.html` | |
| 高频 | `/freq` | `public\freq.html` | 单屏、行高统一 |
| 连板 | `/lianban.html` | `public\lianban.html` | 封单统一「亿元」 |
| 情绪 | `/limit` | `public\limit.html` | 左侧历史回看，单列纵向 |
| 笔记 | `/notes.html` | `public\notes.html` | 本机笔记读写 |
| 历史 | `/history` | `public\history.html` | 近 1 年每日热榜 TOP30；点行看当日 K 线 |

导航只有七项：24h / 排名 / 高频 / 连板 / 情绪 / 笔记 / 历史。原隐藏页 `heat` / `ai` / `tool` 已删除（2026-12-17）。

## 3. 前端关键文件

| 文件 | 职责 | 注意 |
| --- | --- | --- |
| `public\unified.css` | 字体 / 间距 / 列宽 / 手机变量的唯一控制源 | 页面里不写魔法数字 |
| `public\shared-nav.js` | 路由表：短路由 → html | `local`（file://）与 `web` 两套分支都要加映射 |
| `public\spa-nav.js` | 预载、拦截 `data-page`、决定 SPA 接管还是整页跳 | 先问 `__fuyaoSpaGo(p)`，返回真才 `preventDefault` |
| `public\pages\*.js` | 整页 HTML 快照，SPA 切页读它 | 改完任何 `public\*.html` 必须重跑 `node _build-pages.js` |
| `public\shared-kline.js` | 日 K / 分时 / 指标 / 光标读数 | 图例层按 `volTop` 定位，不能写死 top |
| `public\native.js` | 安卓 `file://` 下的 `/api/*` 本地后端 | 主界面必须引入；`window.Native` 存在时绝不拼电脑地址 |

## 4. 后端接口（常用）

| 接口 | 方法 | 用途 |
| --- | --- | --- |
| `/`、`/trend` 等 | GET | 静态页 |
| `/version.js` | GET | 版本清单（前端检查更新读它） |
| `/api/status` | GET | 服务状态 / 版本 / 下次抓取 / 覆盖率 |
| `/api/records` | GET | 记录列表 |
| `/api/market` | GET | 三大指数 + 成交额 + 涨跌家数，15 秒缓存 |
| `/api/kline` / `/api/minute` | GET | 日 K / 分时（服务端带 Key） |
| `/api/limit` | GET | 连板情绪快照 |
| `/api/limit/day?id=YYYY-MM-DD_HH-MM` | GET | 某一档记录对应的连板池（优先时点快照 `exact:true`，否则收盘池过滤/推断；旧 `?date=` 兼容） |
| `/api/hot-history?date=YYYY-MM-DD` | GET | 历史热榜 TOP30（近 1 年自然日；过去日期缓存，今天不缓存） |
| `/api/notes/*` | GET/POST | 笔记列表 / 读取 / 保存 / 删除 |
| `/api/sync/ids` + `/api/sync` | GET/POST | 手机 ↔ 电脑记录并集同步 |
| `/api/restart` | POST | **唯一重启方式**，之后轮询 `/api/status` 等恢复 |
| `/api/health` | GET | 守护探针，纯文本 `ok` |

端口固定 **8790**；`host` 由 `data\config.json` 决定（当前 `0.0.0.0`，供手机同 Wi-Fi 访问）。临时调试用 `FUYAO_PORT=18792` 起实例，别碰正式服务。

## 5. 版本号唯一真源

**`public\version.js` 是唯一真源**，`server.js` 的 `/api/status` 也读它。以下跟随：

1. `public\sw.js` 的缓存名 `fuyao-hot-v13.x.y`
2. `android\AndroidManifest.xml` 的 `versionCode` / `versionName`
3. 页面版本串（`_build-pages.js` / 构建脚本刷新）
4. 安卓实际编译用 `E:\AI\FuyaoHot\fuyao-build\app\AndroidManifest.xml`（同步脚本会带过去）
5. 线上 `docs\download\version.js`（由 `scripts\publish.ps1` 同步）

规则：`13.7.11` ↔ `130711`（`主*10000+次*100+修订`）。跑 `scripts\check-version.ps1`（`check-all.ps1` 已含）校验。

## 6. 数据流与三端关系

定时抓取 → `data\records\*.json` / `data\limit\*.json`（每日 15:05 收盘，本地 149 份） / `data\limit-hourly\*.json.gz`（与每小时记录同 id 的时点连板快照，保留 400 天）→ 页面 fetch → 渲染。**云端 GitHub Actions**（`.github\workflows\capture.yml`）：每小时 `capture.mjs` 落 `data/records` 后，紧跟 `capture-limit.mjs` 给同一记录 id 写 `data/limit-hourly/<id>.json.gz` 并维护 `data/limit-hourly-index.json`（涨停/炸板/跌停/昨日池/情绪/天梯/晋级率/溢价/题材/行业全量）；15:00~16:00 另写 `data/limit` 收盘快照。本机 `limitCloudImport()` 按索引补齐云端时点快照与收盘快照（`POST /api/cloud/limit-sync` 与 `/api/cloud/sync` 尾部都会调用），本机该小时已有快照则跳过。**没有数据库**，没有 npm 依赖。

```
public\  ──同步──>  E:\AI\FuyaoHot\fuyao-build\app\assets\www  ──build-local.ps1──> APK
   │
   ├──同步──>  dist-exe\payload\public  ──iexpress──> EXE
   │
   └──直接由 server.js 托管 ──> PC 网页
```

安卓与 PC 共用同一套 HTML/CSS/JS；差异在 `native.js` 桥接、导出 CSV、APK 只保留 24h 一页（无 `/history.html`、`freq.html` 等电脑端独立页）。手机高频榜是 `dashboard.html` 内嵌 `#mfPage`（`public\mobile-freq.js`），不另起页面。桌面壳只负责开窗和拉起服务，页面仍是 `public\` 这一套。

## 7. 定位代码与上下文纪律

- **三步法**：`Grep -n "<函数名|class名|中文文案>"` 拿行号 → `Read offset=<行号-15> limit=60` → 改完 `node --check`，别回头整读。
- **预算**：开局 ≤ 500 行；每处片段 ≤ 80 行；命令输出只取关键行（`Select-String` / `Select-Object -First N`）；截图每轮 ≤ 3 张。
- **禁止整读**：`server.js`（~170KB）、`public\dashboard.html`（~225KB）、`public\shared-kline.js`（~140KB）、`public\limit.html`（~172KB）、`50-changelog.md`（只看顶部索引 + grep）。
- **上下文快满**：停手 → 已确认事实写进 `50-changelog.md` / `HANDOFF-CURRENT.md` → 只回答「结论 + 下一步」。
- **没落盘 = 下一轮重做**：改了哪些文件、怎么验证的、新坑、版本变更、现状变化。