# 前端契约（版式 / 零跳动 / 移动端 / K 线 / 数据口径）

> 改任何页面样式、导航、图表前必读。目标：让「改一处、全站一致」真的成立。

## 1. 唯一控制源：`public\unified.css`

所有页面 `<head>` 都引入它。**改版式只改这里的变量，不在页面里写魔法数字。**

| 变量 | 当前值 | 控制什么 |
| --- | --- | --- |
| `--fn-font` | `KaiTi, 楷体, serif` | 全站字体 |
| `--fn-fs` | `16px` | 正文 |
| `--fn-fs-table` | `12px` | 表格 |
| `--fn-fs-h2` | `11px` | 区块标题 |
| `--fn-gap` | `14px` | 区块间距 / 导航到内容 / 左栏到主区 |
| `--fn-pad` | `14px` | 面板内边距 |
| `--fn-td-pad` | `6px 8px` | 表格单元格 |
| `--fn-left-w` | `250px` | 左栏宽 |
| `--fn-x` | `56px` | 内容左起点（宽屏左右留白） |
| `--fn-top-left` | `84px` | 左栏顶 |
| `--fn-top-main` | `90px` | 主区首块顶 |

改任意一项后，必须逐页截图对比：导航条位置、首块起始 y、表格行高、页面总高。

## 2. 几何基准（24h 页实测）

- 导航条：`[x=56, y=16, w=1320, h=54]`
- 左栏：`x=56, y=84, w=250`
- 主区首块：`y=90`
- 跨页同位置：情绪页左栏 `#histDrawer` 的 `left/top/width/bottom` 全走上面变量，与 24h 左栏同坐标。

## 3. 零跳动 / 零闪烁硬要求

| 要求 | 做法 | 反例 |
| --- | --- | --- |
| 切页不重排 | 内容区常驻容器，只切 `visibility` / `hidden` | 每次切页重新 `innerHTML` |
| 不重新加载 | 首屏拉一次数据，切回复用缓存 | 每次切换都 `fetch`（已被用户否决） |
| 字体不跳 | CSS 定死 | JS 动态改 `font-size` 做适配 |
| 无过渡动画 | 不加 `transition` / `animation` 做切页 | fade / slide / scale |
| 滚动条不抖 | `html { overflow-y: scroll }` 常驻 | 内容少时滚动条消失致横移 |
| 图表占位 | 先给固定高宽容器再填内容 | 加载完撑开页面 |

判断标准：录屏或连续截图对比切换前后，**导航条矩形与首块 y 完全不动**。

## 4. 导航与路由

- 顶部导航的宽度、间距、左右留白、高度：除非用户点名，一律不动。
- 路由表在 `public\shared-nav.js`，拦截与预载在 `public\spa-nav.js`。
- 新增页面三件事：`shared-nav.js` 的 `local` 分支加映射 → `web` 分支加映射 → 导航项加 `data-page="/xxx"` 并在 `spa-nav.js` 的 `fileNavTarget` 登记；再跑 `node _build-pages.js` 并更新 `scripts\check-repo.ps1` 的关键文件清单。
- 移动端必须逐页真机点一遍，不能只看代码。

## 5. 数据口径与展示单位

- **三件事**：同一屏、同一时点、同一口径；数字照实计算，缺失写「缺失」，不编造。
- K 线：日 K 默认前复权（`fqt=1`）；不复权数据必须标 `adjust:none`；成交额单位「万/亿」；分时与榜单不复权。
- **分时 0 轴是昨收**，不是当日首笔；`pre` 缺失判脏重取；用 trends2 前一交易日收盘，不靠 `kline/get`。
- **分时 09:30 开盘锚点**：通达信 / 新浪 1、5 分钟线首根是 09:31 / 09:35 收盘分钟，前端 `withOpenAnchor(d)` 在首点 `m>0` 且 `o>0` 时补一个 `m:0` 点（`p/o/h/l` 与 `avg` 均为开盘价，`v/amt` 为 0）；`scripts\import-minute.py` 新导入数据也自带同款锚点。否则价格线从首分钟收盘价起画、均价从首分钟均价起画，开盘瞬间看起来在均价线下方。
- **分时纵轴**：0.00% 永远在正中，上下半幅相等；11 档刻度（10 等分）；半幅 = 全天最大单边偏离，不加余量。
- 涨停/跌停按代码前缀取 10% / 20% / 30% 限制，用前一日收盘算封板价。
- 封单金额统一「**xx 亿元**」，两位小数；涨跌幅带 `%`、两位小数；日期 `YYYY-MM-DD` + 周几（历史列表单列纵向）。
- 同花顺涨停池：`high_days` 是连板高度，`limit_up_type` 是板型，别混。

## 6. 移动端（WebView）与 Pages

- 资源走 `file:///android_asset/www/...`，短路由由 `shared-nav.js` 映射成 `xxx.html`。
- **13.7.20 起 APK 只剩 24h 一页**；web/http 与电脑端有 7 页（24h / 排名 / 高频 / 连板 / 情绪 / 笔记 / 历史）。手机高频页是 `dashboard.html` 内的 `#mfPage` 视图（`public\mobile-freq.js`，复用 24h body 主题背景与 Android `/api/records/range`），不单独打包 `freq.html`。手机操作栏顺序为 覆盖 → 高频 → 设置，`shared-nav.js` 手机端 `slice(0,1)` 只预载首页，是性能设计，不要改。
- 安全区：底部留 `env(safe-area-inset-bottom)`。
- 长按不弹菜单（13.7.9 起），菜单只从右下角「⋯」打开。
- 手机榜单（≤640px）：`table-layout:auto`，不输出 `<colgroup>`；保留单元格但 `width:0;visibility:hidden` 隐藏列（不要 `display:none`，会错位）；概念列不限宽，整表横向滑动。
- 手机样式写在 `<head>`，不要放 `</body>` 前，否则冷启动闪桌面导航条。
- 表头长短切换用 `.th-l` / `.th-s` + 媒体查询，不在渲染时按当时宽度写死。
- **GitHub Pages 静态站**：手机端不要响应式——`scripts\build-pages.py` 把 viewport 统一 `width=1280`，手机整体缩放拿到电脑版；`docs/*.html` 的 `width=1280` 是故意的，不要「修」回去。`docs\` 根只有 5 页（index/trend/freq/limit/lianban）+ `download\`，无 `heat.html`；`history.html` 依赖电脑端 `/api/hot-history`，不进 Pages。

## 7. K 线契约（`public\shared-kline.js`）

- 指标默认：MA 5/10/20/30（最多 6 条）、量 MA 5/10、MACD 12/26/9、KDJ 9/3/3、RSI 6/12/24、BOLL 20/2。
- **副图最多 2 条**：开第 3 条自动关最早那条并同步取消勾选。面板默认收起，展开状态不持久化。
- 参数 `change` 即生效；配置存 `localStorage['fuyao_kline_ma']`，跨股、跨页、跨重启保留。`loadCfg` 后重建面板。
- 指标用全量数据算，只画可视区间（`slice(start, start+len)`），否则左缘出预热空白。
- KDJ/RSI 值域锚定 0~100（J 留 −20~120 余量）；BOLL 上轨并入主图值域。
- 副图函数返回字符串由调用方拼接；`buildDom` 必须校验缓存节点仍在文档中（SPA 换页会清空 body）。
- 配色：MACD DIF `#4fc3f7` / DEA `#ffd54f`；KDJ K `#4a90e2` / D `#ffd54f` / J `#ba68c8`；RSI 6/12/24 → `#4fc3f7` / `#ffd54f` / `#ba68c8`；BOLL `#4db6ac`。
- 图例位置：均线图例 `#fkMaOv` 固定主图左上；量均 `#fkVmaOv` 的 `top` 按 `volTop + 3` 现算；底部只留「涨停 / 炸板 / 跌停 / 跌停翘板」。
- 副图必须标数值且不能压图形（顶部留白：量柱 `volH-13`、MACD `subH/2-13`、成交对比 `subH-20`）。数值随光标走，只改 `<text>` 不重画 SVG。
- 分时副图：MACD + 昨日成交对比，可勾选，状态存 `fuyao_kline_minind`；MACD 不标末值。
- 弹窗配色：`palette()` 的 light 判断看 `body.classList.contains('on-light') || isLightColor(panel)`，浅色时 `panel:'#ffffff'`。
- **K 线弹窗跨页统一**：桌面端 `#fkModal` 宽 `min(1320px,100%)`、padding 12、图表高 `clamp(380px,62vh,640px)`。常驻页弹窗 z-index 100200 直接盖住导航条；iframe 页的 `open()`/`close()` 通过 `setHostLayer` 向父窗口发 `{fnKlineLayer:true/false}`，`spa-nav.js` 仅给当前 `.fn-frame.fn-on` 加/移除 `fn-kline-top`（`z-index:100001!important`）让 iframe 弹窗遮罩盖住父导航条。**禁止**改父文档 `body` 类或 `visibility:hidden` 隐藏 `#fnBar`：那会触发父文档重排/重建导航毛玻璃层，导致打开 K 线卡顿、导航条凭空消失；桌面和手机端弹窗界面保持一致（手机仍全屏）。
- 名次切换跟随列表排序：`dashboard.html` 的 `renderTable` 把排序后的 `view` 提升为 `dashViewRows`，`openKline` 改用它。
- **历史档定位（`opt.date`）**：`FuyaoKline.open(code, name, { date: 'YYYY-MM-DD' })` 进日 K 并滚到目标日最右端（`pinKey = date.replace(/\D/g,'')`）。优先精确匹配 `dayKeyOf(t)`，当日无 K（周末/节假日/未出）回退到之前最近的交易日，写入 `st.pinned` / `st.pinDate`；绘制时在 `st.pinned` 位置画淡橙竖带（`rect[fill-opacity="0.10"]`），定位虚线（`line[stroke-dasharray="3 3"]`）只在目标 K 线最高~最低之外上下两段绘制（断开处留 3px 空隙），目标 K 线影线用 2px 圆头、实体最小高 2.2px，避免虚线与影线叠在一起发糊；无 hover 时默认读数显示 `st.pinned`，`hideCursor()` 离开后也回到它。入口契约：24h 页从 `activeRecId` 取前 10 位（最新档不传）；趋势页取 `times[pick].id` 前 10 位；历史热榜传 `state.date`；连板情绪页必须用 `state.snap.tradeDate`（`renderSnapshot(snap)` 时存 `state.snap = snap`），不要读整包 `/api/limit` 的 `state.data.tradeDate`。
- **加载态 / 超时 / 重试**：`fetchT(url, opt, ms)` 统一 12s 超时（`AbortController`），`/api/kline` 超时或失败抛中文原因；`.fk-empty` 错误态为 `.fk-err`（提示 + `.fk-retry` 按钮），点击按 `st.code` + `st.pinDate` + `st.mode` 重开。`open()` 开始时必须清 `dom.meta`/`dom.legend`/`dom.stat`/`dom.maOv`/`dom.vmaOv`，别让上一只的读数残留；`hideCursor()`/`hideMinCursor()` 在 `items`/`min` 为空时必须早退，否则 `pointerleave` 会把「加载中…」清空。
- **进分时的交互**：鼠标单击图面不再切分时；电脑端双击某根日 K（`dblclick`）才看当天分时，手机端仍双击（`lastTap` 只在 260ms 内干净轻点抬起时写入，滑动后不会被误判）。`/api/kline` 服务端 60s 内存缓存（只缓存成功且非空，上限 200 条），首选源超时 12s + 不复权 8s，都失败继续走东财前复权 → 新浪不复权兜底，全空才返回错误。

## 8. 改版式的标准动作

1. 只改 `unified.css` 变量或规则；页面内联能用变量就不用内联。
2. 改 `public\*.html` 后 `node _build-pages.js`。
3. 跑 `http://127.0.0.1:8790` 逐页对比（至少 24h / 情绪 / 连板 / 高频），手机 390、桌面 1440 两档都看。
4. 用 `node scripts\cdp-eval.mjs <url> @<探针.js> 390 844 2200 <截图>` 量 `scrollWidth/clientWidth`、列宽、首屏时间，别只看截图；截图放 `%TEMP%\fuyao-shots\`，不在项目根新建 `_shot_*`。
5. 改到位后 `_sync-assets.ps1` 让安卓也拿到新样式，并跑 `pwsh -File scripts\check-all.ps1`。

## 9. 时间选择器与记录列表

- **全站唯一时间弹窗**：`public\shared-nav.js` 的 `initDatePicker()`（`.fuyao-dp`），接管 `input[type=date]` 与 `input[type=datetime-local]`。
  - `date`：历史页原体验不变（点日期即回填 `YYYY-MM-DD` 并关闭，带今天/清空/关闭）。
  - `datetime-local`：同一日历弹窗 + 时分下拉（`.dp-time`）+ 确定；点日期只改草稿，点确定才回填 `YYYY-MM-DDTHH:mm` 并派发 `change` / `input`，取消不写值。
  - 同一时刻只有一个弹窗：点另一个输入框旧弹窗关闭并锚到新输入框；页面滚动 / resize 时重定位。`.fuyao-dp` 是 `position:fixed`，坐标直接用 `getBoundingClientRect()`（视口坐标），**禁止叠加 `window.scrollY`**。
- **时间段成对输入**：`shared-nav.js` 的 `initRangePicker()`（`.fuyao-drp`）按 `xxxFrom` / `xxxTo` 同类型成对识别（现接管 `rangeFrom/rangeTo`、`statFrom/statTo`），`initDatePicker` 里用 `rangePairOf()` 跳过它们。
  - 点任一框弹双月日历：先点开始日期、再点结束日期，第二下立即回填两框并生效（派发 `to` 的 `change` + 点击同前缀 `xxxApply` 按钮），无确定按钮、无需切换输入框；重开回显已选区间，hover 预览。
  - `datetime-local` 对保留起止 时:分 下拉（默认 00:00 / 23:59），改时分即时生效；先点结束再点更早日期自动对调，同一天自动保证结束晚于开始；`<560px` 视口自动切单月。
  - 程序触发的 `xxxApply.click()` 会冒泡到 document 捕获处理器，必须用 `applying` 标志跳过，否则弹窗被当成「点了外面」关掉。
- **输入框外观**：桌面端（≥701px）在 `unified.css` 用 `html[data-fn-page] input[type=date\|datetime-local]` 统一为历史页 `#dateInput` 同款（34px / 9px 圆角 / 13px / 600）；移动端保留各页紧凑尺寸。
- **记录列表单开手风琴**：`dashboard.html` 的 `#recList`（`openDays`）与 `limit.html` 的 `#treeDays`（`state.openDays`）打开新的一天自动收起其它天；筛选强制展开（`filterOn`）与 limit 展开后自动切当日默认快照的行为保留。
- **全站区块拖拽尺寸（鼠标，取代百分比滑块）**：`public\block-drag.js` 为唯一实现，由 `shared-nav.js` 在主题脚本前同步注入；`SEL` 覆盖 `.panel,.card,.ov-box,.idx-card,.qcell,.stat-cell,.mini-list,.kline-wrap,.sidebar` 的顶层可见块（有区块设置宿主 `#setBlocks/#stBlocks/#stPanel` 的页面才启用，笔记页惰性）。
  - 桌面端（≥981px）每个可见块挂右下角手柄 + 右缘/下缘命中带：拖右缘改宽、拖下缘改高、拖右下角同时改宽高；双击手柄复位单块。≤980px 手机不挂手柄、不应用任何宽高（抽屉/响应式布局保持原样）。
  - 布局联动：多列 grid 行（情绪 `.cols`、连板 `.ladder-grid`）拖动时按列重写父级 `grid-template-columns`（同一行只保留被拖列的宽度，拖兄弟时清旧列宽）；24h `.sidebar` 写 `.shell` 的 `--bk-side-w` 改网格左列宽（配合 dashboard ≥981px 媒体规则），主区自动让位；`margin:auto` 居中的 `.exp-panel` 改宽写 `margin-left:0` 固定左缘；flex 列子项改高写 `flex:0 0 auto`；内容溢出时自动补 `overflow:auto`。宽高/左缘以 inline `!important` 写入（`style.setProperty(..., 'important')`），压过 `unified.css` 的 `html[data-fn-page="freq"] .panel{width:auto!important}` 等页面级 `!important`，复位用 `removeProperty` 整体清除。
  - 持久化：`localStorage['fuyao_dash_theme'].blockBoxes[blockKey] = {w,h}`（px CSS 尺寸，不使用 `%` 与 `style.zoom`）；旧 `blockSizes` 不再生效，应用时清掉残留 `zoom` / `--bk-side-w`；整页重置同时清 `blockSizes` 与 `blockBoxes` 兼容旧数据。
  - 设置面板「区块大小」由 `FuyaoBlockResize.renderControls` 渲染：拖拽提示 + 已调尺寸/单块复位清单 + `#stBlockReset`，不再有百分比滑块；手柄层 z-index 26/27/28 低于 sticky 导航（30），滚动时不压住导航条。
  - `block-drag.js` 已加入 `scripts\check-repo.ps1` 必含清单及 `scripts\build-pages.py` / `scripts\publish-pages-mobile-desktop.ps1` 的发布资源表。

## 10. 24h 连板/概念取数时点规则

- **接口**：`GET /api/limit/day?id=<记录id>`（如 `?id=2026-12-11_05-00`）；旧 `?date=YYYY-MM-DD` 仅兼容，前端禁止再用。
- **服务端口径**（`server.js` 的 `buildLimitDayForRecord`）：
  - **第一优先：时点快照**。每次 `captureOnce`（整点/重试/补抓/手动）写完记录后，同刻抓一份完整连板快照（`limitPool.fetchSnapshot`，含涨停池/炸板池/跌停池/昨日池/情绪/天梯/晋级率/溢价/题材/行业）gzip 存到 `data\limit-hourly\<记录id>.json.gz`（15 秒超时，失败不影响热榜）；查询命中时直接返回 `exact:true`，盘前档只认 `tradeDate < 记录日期`，否则回退旧口径。
  - **兜底（旧记录无时点快照时）**：盘前档（记录时间 <09:30）：取记录日期之前最近一份收盘涨停池（如 12-11 05:00 → `2026-12-10_15-05`），再按该档行情涨跌幅校验补漏/删错；`mode='preopen'`。
  - 非盘前档：取 ≤ 记录日期最近快照；若快照就是当天收盘池，则按该档行情逐行过滤（该档未涨停的删掉），涨停但池里缺的票用前一交易日 `streak+1` 推断，返回 `inferred:true`、`statLabel/reason` 留空；`mode='intraday'|'close'`。
  - **校验范围**：`rows` 与 `emExtra`（东财独有股票）合并后逐行校验，不能只看 `rows`，否则东财独有涨停票会漏标（如 12-05 周末档 000545/001255/688709）。
  - 涨停判定：`limitPctForQuote`（300/301/688/689=20%，4/8/92=30%，ST=5%，其余 10%），涨跌幅阈值普通 ±0.45、30cm ±0.8；排除 `N/C` 开头新股。
- **可复算审计**：`node scripts\audit-limit-day.mjs http://127.0.0.1:8790 --since=2026-11-13_00-00` 遍历记录逐档核对 `missingLimitRows / notLimitMapped / exactCount`，退出码 0 才算通过；2026-12-17 实测 852 档 missing=0、notLimitMapped=0、exact=1（22:43 手动档）。
- **前端**（`public\dashboard.html`）：`loadStreakForDay(recOrDay)` 传完整记录 id；缓存键是记录 id（`streakDayCache[key]={map,from,mode}`）；`__fnDashCache` 保存 `id`，SPA 缓存命中时按该 id 调 `loadStreakForDay` 恢复连板列；晚到结果只在 `curStreakDay === key` 时落地；`.lb-none` 的 title 区分 loading / unavailable / none / 该时点未涨停。
- **安卓端**（`public\native.js`）：只缓存最新涨停池，命中当天盘中/收盘档才返回；否则 `mode:'unavailable'` 空表，不冒充历史数据。
- **验证探针**：`probe-streak-verify.js`（1440 全流程 + SPA 缓存回切）、`probe-streak-mobile.js`（390/360）；证据截图 `%TEMP%\fuyao-shots\final-streak-1211-0500-1440.png`。
- **云端回看**：GitHub Actions `capture-limit.mjs` 给每条热榜记录同 id 写 `data/limit-hourly/<id>.json.gz` 并维护 `data/limit-hourly-index.json`；`server.js` 的 `importCloudLimitHourly()` 通过 `cloudFetchBuffer + zlib.gunzipSync` 拉回本机缺的档（单次上限 600 条、本机该小时已有则跳过），`POST /api/cloud/sync` 末尾顺带执行；`dashboard.html` 的云端同步结果会追加「时点连板快照云 N 条，本机已有 X 条，新增 Y 条」。

## 11. 背景与壁纸（13.7.23 推倒重做）

- **唯一引擎**：`public\theme-bg.js`（全局 `window.FuyaoBg`）全站唯一管 `localStorage['fuyao_dash_theme']` 的背景字段（`bgType/pureColor/gradient/imageDataUrl/opacity`），保留字体、区块尺寸等其它键。
  - 四类型：`default`（暖橙渐变）/ `pure` / `gradient` / `image`；`bgType=image` 但没有 `imageDataUrl` 时 `effectiveType()` 回退 `default`，不落深底。
  - `opacity` 是「遮罩浓度」：`0.7` = 70% 黑色遮罩 `rgba(0,0,0,.7)` 叠在壁纸前；UI 滑块与旧标签口径一致。
  - 渲染：写 `html` 变量 `--fg-bg` / `--fg-bg-image` + 属性 `html[data-fg-bg]`，唯一注入样式 `#fgBgCss`（body 背景 `!important`，`body::before` 透明）；同步 `body.on-light` / `bg-default` / `bg-image`。页面禁止再写 `themeBoot` / `bootBodyBg` 或 body 背景 `!important`。
  - 明暗：`html[data-fg-light="1"]` 的浅色卡片页（history / lianban / limit / notes）永远走浅色文字体系；深色页（dashboard / freq / trend）在 image 模式按遮罩后有效亮度切 `on-light`，freq/trend 壁纸下给 `.panel` 半透明深色遮罩。**禁止用 `data-fn-page` 判断明暗**（SPA 切 iframe 会把主文档的 `data-fn-page` 改成子页名）。
  - 同步与持久化：`set(patch,{live})` 写回并派发 `fuyao-bg-change`；监听 `storage` 跨 iframe 实时同步；`pagehide` 只在有未保存改动（dirty）时 flush，防止旧内存覆盖其它标签页写入。
  - 壁纸上传：`saveWallpaperFile(file, cb)` 多档压缩（1920 q.82 → 1024 q.45，上限约 2.3M 字符）+ 配额检测，成功/移除均给明确提示。
- **统一设置 UI**：`FuyaoBg.mount(容器)`（样式 `#fgBgUiCss`）生成「默认 / 纯色 / 渐变 / 壁纸」四类型按钮、色板 + 自定义取色、壁纸预览/点击或拖拽上传/遮罩浓度滑块/移除壁纸。24h 面板挂 `#dashBgMount`，其余页的 `shared-theme-ui.js` 注入 `#stBgMount`；`shared-theme-ui.js` 不再写背景，只同步字体/文字变量/区块设置，明暗问 `FuyaoBg.isLight()`。
- **SPA iframe**：`spa-nav.js` 的 `KEEP_STYLE_IDS` 含 `fgBgCss/fgBgUiCss`；`applyPage` 开头写 `data-fn-page`，末尾调用 `FuyaoBg.apply()`；子页 iframe 各自加载 `theme-bg.js`，靠 `storage` + `fuyao-bg-change` 同步。内嵌 iframe 打开设置抽屉时 `#stPanel` 下移 82px（`margin-top:82px;height:calc(100% - 82px)`），避免被主文档导航条遮住。
- **接入清单**：7 个公开页 `<head>` 紧跟 `<head>` 引 `<script src="theme-bg.js"></script>`，浅色卡片页 `<html>` 带 `data-fg-light="1"`；新增页面照做。`theme-bg.js` 已加入 `scripts\check-repo.ps1` 必含清单，并检查 `public\*.html` 不回归 `themeBoot/bootBodyBg`。- 使用说明：`public/manual.html` 是唯一源（自带 CSS/JS、响应式 + 打印样式 + localStorage 清单）；改完跑 `python scripts\\\\build-pages.py` 生成 `docs/manual/`，下载页/README/App 设置/安装器入口不要另写一套正文，`check-repo.ps1` 第 25 节会校验。
