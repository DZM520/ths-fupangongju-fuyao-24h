# 30 · 踩坑库（现象 → 根因 → 解法 → 证据）

> 遇到报错、奇怪现象、想抄近路时读这一份。
> **每轮踩到新坑必须追加一条**，格式照抄下面。

**分类索引**：发布/上传 #2 #4 #7 #8 #9 #15 #17 #31 · 前端/手机 #1 #6 #19 #20 #21 #22 #26 #27 #28 #29 · 桌面壳 #23 #24 #25 · 构建/脚本 #5 #10 #11 #12 #13 #14 #32 · 工具/仓库 #3 #16 #18 · 文档/运行态 #30 #33。

---

## 1. 安卓 App 点导航全无反应，只剩 24h 页

- **现象**：APK 里点排名/连板/情绪/笔记都停着不动，只能看首页。
- **根因**：两处叠加。① `spa-nav.js` 在捕获阶段先 `preventDefault() + stopPropagation()`，再调 `window.__fuyaoSpaGo(p)`，而该函数在 `file:` 协议下一开始就 `return false`，返回值被忽略 → 点击被吃掉却没有跳转。② `shared-nav.js` 路由表缺 `/lianban.html` 映射，即使不拦也会跳成 `file:///lianban.html` → 404。
- **解法**：拦截改成「先问 SPA，返回真才拦，否则 `location.href = fileNavTarget(p)`」；`shared-nav.js` 的 local / web 两个分支都补连板映射。
- **证据**：file:// 下依次点六个页面，地址栏与标题均变化；http:// 模式回归正常。

---

## 2. GitHub 上传附件必报 `Something went really wrong`

- **现象**：Release 附件传不上去，1.78MB 的 APK、8KB 的 ico 全部失败，报 "we can't process that file"。
- **根因**：**Edge 的「猫抓」扩展 hook 了 fetch/XHR**，破坏 GitHub 上传组件。服务端没故障（`githubstatus.com` 全绿），网络也通（`uploads.github.com` 的 POST 返回 401 而非超时）。
- **解法**：上传前到 `edge://extensions` 关掉猫抓，传完再打开。
- **证据**：关闭后同一文件一次成功；`curl -X POST` 到 `uploads.github.com/...` 返回 401（说明端点可达）。

---

## 3. `raw.githubusercontent.com` 无法解析

- **现象**：`curl` 返回 `exit code 6`（无法解析主机）。
- **解法**：改走 `https://api.github.com/repos/<owner>/<repo>/contents/<path>`，拿 `content` 字段做 base64 解码。
- **备注**：`github.com`、`api.github.com`、`objects.githubusercontent.com` 都正常，只有 raw 域名被污染。

---

## 4. 大文件下载用 curl 偶发超时

- **现象**：`code=000`，21 秒超时；同一个 URL 前一次可能成功。
- **根因**：GitHub 下载节点对本网络的间歇性抖动，与文件本身无关。
- **解法**：**不要据此判断资源损坏**。用 Release API 的 `assets[].digest`（`sha256:...`）与本机哈希比对，一致即视为完好。
- **反例**：曾因超时误判"exe 传坏了"，实际 digest 完全正确。

---

## 5. CodeMirror 里粘贴大文件会把文档写坏

- **现象**：在 GitHub 网页编辑器里 `Ctrl+A` + 粘贴 11KB 的 HTML，提交后整篇变成一行 URL / 内容残缺。
- **根因**：CodeMirror 虚拟化只渲染可视行，全选粘贴会丢内容。
- **解法**：**≤2KB 的小文件**可以整篇替换（`version.js` 就这么改的，成功）；**大文件一律不手粘**，改用一次性 GitHub Actions + `sed` 在 runner 上改。
- **兜底**：改错就点 `Cancel changes`，不要提交。

---

## 6. 改了 `version.js`，下载页体积还是旧的

- **现象**：版本号、SHA 都更新了，页面上「约 2.7 MB」没变。
- **根因**：`setVersion()` 只覆盖 `.ver` 版本号、`apkSha`、`exeSha`，**不覆盖体积文案**。
- **解法**：`docs\download\index.html` 里的「约 x MB」要单独改。

---

## 7. 改了线上文件但页面没变

- **根因**：GitHub Pages 有 CDN 缓存（约 1 分钟）。
- **解法**：请求时加 `?t=<随机数>`；或直接查 `api.github.com/contents` 确认仓库里已经是新内容。

---

## 8. IExpress 打包"命令成功但文件不存在"

- **根因**：`iexpress.exe` 是**异步**的，进程退出前不出文件。
- **解法**：启动后轮询目标文件是否存在 / 进程是否退出，别用返回值判断。

---

## 9. `setup.sed` 改完打不出包

- **根因**：文件编码。SED 必须 **GBK** 读写。
- **解法**：用 GBK 读、GBK 写；写完确认 `TargetName` 与文件名一致。

---

## 10. exe 外壳图标改不了

- **现象**：IExpress 的 SED 里没有图标字段，打出来永远是默认图标。
- **解法**：打完包后用 `_set_exe_icon.py` 直接改 PE 资源（ctypes 调 `BeginUpdateResourceW / UpdateResourceW / EndUpdateResourceW`，写 `RT_ICON(3)` + `RT_GROUP_ICON(14)`，先清旧组）。
- **验证**：`Icon::ExtractAssociatedIcon` 提 32×32 与源 ico 逐像素比，`maxdiff=0`。

---

## 11. `ExtractAssociatedIcon` 第一次返回 null

- **根因**：文件句柄没释放（刚写完图标）。
- **解法**：等 1 秒重试，第二次正常。**不要误判为"图标没写进去"**。

---

## 12. 怎么确认 exe 里的载荷没被包装损坏

1. 在 exe 二进制里找 `MSCF` 魔数，拿到偏移；
2. 从该偏移切出 CAB；
3. `expand.exe -F:* <cab> <目录>`；
4. 解出的 `payload.zip` 做 SHA256，与本地 `payload.zip` 比对，必须逐字相同。

---

## 13. PowerShell 5.1 跑构建脚本失败

- **根因**：中文脚本在 5.1 下编码解析出错。
- **解法**：一律用 `pwsh`（7.x）。当前机器 7.6.4。

---

## 14. `Select-String` 正则里写 `\"` 报 "not a valid regular expression"

- **根因**：PowerShell 双引号字符串里 `\"` 会被吃掉转义，正则收到裸 `\`。
- **解法**：pattern 一律用**单引号**包裹，例如 `Select-String -Pattern 'class="ver"|id="apkSha"'`。

---

## 15. GitHub 上传按钮点了没反应

- **根因**：第一次点击只让按钮获得焦点。
- **解法**：连点两次，第二次才弹系统「打开」对话框；对话框是独立窗口，需要重新绑定后再 `setValue` 文件名 + 点「打开」。

---

## 16. `execute_defer_tool` 调 MCP 报 `Tool "" was not found`（已解决）

- **现象**：`tool_search` 能找到 `mcp__github_oauth__*`，但 `execute_defer_tool` 无论传什么名字都报空工具名。
- **当时解法**：放弃 MCP 写操作，改走浏览器网页操作。
- **现状（2026-12-13 起）**：MCP 已恢复，可正常读写仓库；`get_file_contents` 取 blob SHA → `create_or_update_file` 提交，13.7.8/13.7.9 的 `docs/download/version.js` 都是这样改的。
- **注意**：MCP 仍**没有**创建 Release / 上传资产的工具，发版仍走 Edge 网页；写文件前必须先取当前 blob SHA，否则 409。

---

## 17. 用 GITHUB_TOKEN 推的 commit 不会再触发 workflow

- **说明**：这是 GitHub 的防递归机制，不是 bug。
- 但**会触发 Pages 重建**，所以下载页内容仍会自动上线。

---

## 18. GitHub 网页删文件后目录没刷新

- 删除后会回到上级目录并提示 `File successfully deleted.`，若仍看到文件，`F5` 一次即可。

---

## 19. 手机端只预载 1 个页面 —— 不是 bug

- `spa-nav.js` 里 `var mobile = Math.min(screen.width, screen.height) < 700; if (mobile) keys = keys.slice(0,1);`
- 这是移动端性能优化（只预载首页），**不要"修"它**。

---

## 20. 桌面开 K 线卡 5 秒，页面偶发「网络不可用 / 加载失败」

- **现象**：`http://127.0.0.1:8790` 上点开 K 线要等约 5 秒；记录列表、榜单偶发加载失败；接口本身（curl）却是几十毫秒。
- **根因**：`dashboard.html` 的 `apiBaseBoot` 会把 `/api/*` 改写到「电脑服务地址」（`localStorage.fuyao_pc_base`）。桌面用 `127.0.0.1` 打开时也被改写成上次填的局域网 IP（如 `<电脑IP>:8790`），该地址在本机不通 → 每个请求先等 5 秒超时才回退同源。
- **解法**：`base()` 里加同源判断——`http(s)` 且 host 不是 `*.github.io` 一律返回 `''`（同源）；只有 `file://`（APK）和 GitHub Pages 才读配置。
- **证据**：CDP 资源时序 `/api/kline` 从 `5002ms` 降到 `279ms`，`FuyaoKline.open` 5419ms → 296ms。
- **排查入口**：`performance.getEntriesByType('resource')` 过滤 `api/kline`，看 `name` 的 host 是不是 `127.0.0.1`。

---

## 21. 改了 HTML 但页面没变 —— `public/pages/*.js` 是预打包快照

- **现象**：`dashboard.html` 已改好，`http://127.0.0.1:8790/` 首屏也正常；但从别的页签 SPA 切回 24h 又是旧版面，接口还打局域网 IP。
- **根因**：`spa-nav.js` 的 `loadTemplate()` 先查 `window.__FUYAO_PAGES[key]`，没有才去拉 `pages/<key>.js`。`public/pages/*.js` 是 `node _build-pages.js` 生成的整页 HTML 字符串快照，只改 `public/*.html` 不重跑它，SPA 注入的永远是旧版。
- **解法**：**改完任何 `public/*.html` 都要 `node _build-pages.js`**，再同步打包。
- **证据**：`pages/dashboard.js` 时间戳停在 12-12 22:13，内容里 `mobileRankingFix` 还是 `#fnBar{flex:0 0 auto}`。

---

## 22. `j()` 会把 `/api/*` 拼成绝对地址，绕过全局 fetch 兜底

- **现象**：全局 `fetch` 已经加了同源短路，页面照样「加载失败」，接口请求出现在 `<电脑IP>:8790` 上。
- **根因**：`dashboard.html` 的 `j()` 先用 `pcBaseUrl()` 拼成 `http://<旧电脑IP>:8790/api/...` 再交给 fetch。URL 不以 `/api/` 开头，全局兜底的 `/^\/api\//` 判断失配，兜底形同不存在。
- **解法**：`pcBaseUrl()` 也加同源判定；**两处都要改，只改一处等于没改**。
- **证据**：改后主文档所有接口只打 `127.0.0.1:8790`，记录列表 21 条、榜单 30 行。

---

## 23. pwsh 启动 GUI 程序，命令挂满 120 秒且进程"启动即消失"

- **现象**：`Start-Process -PassThru` 或 `[Diagnostics.Process]::Start()` 拉起 `FuyaoHot.exe` 后，命令不返回，120s 被 harness 移到后台；后台任务清理时把子进程一起杀掉，回头查只看到 exe 不在、`msedgewebview2` 残留。
- **根因**：GUI 子进程继承了 pwsh 的 stdout 句柄，上层读管道等 EOF，子进程不退出就永远等不到；不是程序崩溃。
- **解法**：`Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine='"…\FuyaoHot.exe"'; CurrentDirectory='…'}`，由 WMI 服务创建，完全脱离调用者句柄。
- **证据**：同一条命令 8 秒内返回 `ReturnValue=0 ProcessId=13772`，`run.log` 出现完整启动链。
- **⚠️ 补充（2026-12-13）**：CIM 创建的是「后台身份」进程，它弹出的第一个窗口会被系统以**最小化**方式创建（`rect=-32000,-32000`，`IsIconic=true`），拿它测窗口显隐会得到假阳性。要测正常启动行为，用 `& explorer.exe <exe>` 或直接双击快捷方式。

---

## 24. WinForms 设了 1440×900，实测窗口只有 960×600

- **现象**：构造函数 `Size = new Size(1440, 900)`，`GetWindowRect` 返回 960×600。
- **根因**：Form 默认 `AutoScaleMode.Font`，系统 150% 缩放时按 DPI 因子再缩一次（1440/1.5=960、900/1.5=600）。
- **解法**：`AutoScaleMode = AutoScaleMode.None`，尺寸直接按 `Screen.PrimaryScreen.WorkingArea` 物理像素 ×0.92 算（上限 1640×1020）；网页内容由 `devicePixelRatio` 自行缩放。
- **证据**：改后窗口 1093×680，占工作区 92%，24h 页排版与浏览器一致。

---

## 25. `%LOCALAPPDATA%\FuyaoHot` 下建子目录被拒（ACL 看着是全权限）

- **现象**：壳里 `Directory.CreateDirectory("C:\Users\m\AppData\Local\FuyaoHot\WebView2")` 抛 `UnauthorizedAccessException`；同一路径在 pwsh 里 `New-Item` 却成功，`Get-Acl` 显示 `DESKTOP-BT57G47\m` 为 FullControl 且继承。
- **根因**：未定位（疑与 WMI 创建进程的令牌/目录重解析有关），不再耗时追。
- **解法**：用户数据统一放 **exe 同级 `userdata\`**，用 `.probe` 写文件验证可写；失败才退回 `%LOCALAPPDATA%\FuyaoHotDesktop`。
- **证据**：改后 `userdata\webview2` 正常生成，WebView2 初始化 0.3s 完成。

---

## 26. 表格隐藏两列用 `display:none`，其余列宽整体错位

- **现象**：手机榜单恢复八列表格后，「名称」和「连板」两列宽度变成 0，涨幅/热度挤在一起，表头只剩「综 同 东 名称 涨…」。
- **根因**：`<colgroup>` 有 10 个 `<col>`，`display:none` 把第 4、6 个单元格从行里摘掉了，行内只剩 8 个格子，浏览器按顺序套前 8 个 col 的宽度 → 名称吃到第 4 列（0 宽）、涨幅吃到第 5 列（24%）。
- **解法**：保留单元格（`display:table-cell`），`width:0;padding:0;border:0;font-size:0;visibility:hidden`，让格子在但不可见。
- **证据**：改前 th 宽度 `[28,28,28,0,0,0,84,0,49,31]`；改后 `[28,28,28,0,84,0,49,31,42,59]`，与 colgroup 完全对齐。

---

## 27. 手机样式写在 body 末尾，开屏先闪一下桌面导航条

- **现象**：手机冷启动先出现「24h / 设置」白色导航条，随后消失、内容才出来。
- **根因**：`<style id="mobileRankingFix">` 放在 `</body>` 前，HTML 解析到正文时样式还没生效，首帧按桌面排版画了 `#fnBar`。
- **解法**：整块样式移到 `<head>`（`native.js` 之后），并且不加任何遮罩层；`#fnBar{display:none}` 随首帧生效。
- **证据**：390 视口首帧 `#fnBar` computed display=none；`dcl 81ms / load 117ms`，不再有多余重排。

---

## 28. 桌面遗留的 `th:nth-child(n){width:…}` 会把手机端 auto 布局重新钉死

- **现象**：手机榜单改成 `table-layout:auto` + 去掉 colgroup 后，列宽仍是 `64/56/112/150/225`，名称与涨幅被拉开、概念只剩 210px。
- **根因**：基础样式里有 `th:nth-child(1){width:64px} … th:nth-child(9){width:225px}`，auto 布局也会把 th 的显式宽度当列宽；`colgroup` 不是唯一来源。
- **解法**：手机媒体查询里补 `#latestTable th{width:auto!important}`、`#latestTable td{width:auto!important}`，再按内容排；概念列 `overflow:visible`，整表 `width:max-content`，由 `.table-wrap` 横向滚动。
- **证据**：改前列宽 `[64,56,112,0,86,0,62,150,225,210]`；改后 `[30,30,30,0,64,0,57,39,57,210]`，tableW 517、可横向滑 169px。

---

## 29. K 线图例放进图里，位置要按 `volTop` 现算，不能写死 top

- **现象**：量均图例如果固定在某个 `top`，缩放/加减副图后会和成交量副图错位。
- **根因**：成交量副图顶部 `volTop = padT + priceH + gapY`，随窗口高度、副图条数变化。
- **解法**：`draw()` 里把 `dom.vmaOv.style.top` 设为 `volTop + 3`；均线图例固定在主图 `top:5px`。光标读数用 `dom.card.querySelectorAll('[data-ma]/[data-vma]')`，不再依赖底部 `#fkLegend`。
- **证据**：390 视口量均层 top=427，与成交量副图顶边重合；1440 top=436 同样贴合。

---

## 30. 文档漂移：README / HANDOFF 还停在 v9.x，和现状差 4 个大版本

- **现象**：`README.md` 写的是 v9.8.8.8、165KB APK、局域网 IP 分享；`HANDOFF.md` 187KB，最新只到 9.9.13.x；新会话按旧文档找脚本会全部落空。
- **根因**：发版只更新代码和 changelog，没有维护对外 README/接力包；历史文档只增不删。
- **解法（2026-12-13 已执行）**：README 重写到当前版本（13.7.11）；`HANDOFF.md` 根目录只留指针，全文进 `.agents\archive\`；`HANDOFF-CURRENT.md` 保留为**活文档**（每轮更新「现状 / 下一步」），不再当归档；`AGENTS.md` 标「唯一入口」，冲突时以 `.agents\` 为准。
- **规则**：每次发版后检查 README 的版本号、APK 体积、构建命令；历史记录只留指针，不复制正文。本轮（13.7.11 后）又清了一遍：AGENTS 版本行、文档地图行数、90-context 里的 HANDOFF 说明、20-release 的「不能建 Release」旧结论。

---

## 31. GitHub Pages 的 `version.js` 提交后仍返回旧版本

- **现象**：MCP 提交成功，`raw`/本地都看到新内容，Pages URL 还是旧版本和旧 SHA。
- **根因**：Pages 构建 + CDN 缓存，`Cache-Control: max-age=600`；`Last-Modified` 没变就说明构建还没完成。
- **解法**：加 `?t=时间戳` 请求；隔 1~3 分钟再查 `Last-Modified` 和文件内容；不要在构建完成前判定发布失败。
- **证据**：13.7.9 提交后约 2 分钟 `Last-Modified` 从 03:01 变为 03:22，内容才变 13.7.9。

---

## 32. `dist-exe\build-setup.ps1` 一键包会误替换 `TargetName` 占位符

- **现象**：用一键脚本重打，IExpress 返回成功但不出 exe，或产物比手工包大约 1MB。
- **根因**：脚本把 SED 里两处 `TargetName` 都替换了，`[Options]` 的 `%TargetName%` 占位符被写实，IExpress 解析失败；且 Compress-Archive 压缩率不如 zipfile。
- **解法**：正式包按 `20-release.md` 第 3 节手工四步；一键脚本只用于本地冒烟，用完检查 `[Options]` 占位符是否还在。
- **证据**：13.7.9 手工包 35,082,240B；一键包 36,139,008B 且 SED 占位符被改。

---

## 33. 服务版本号改了但 `/api/status` 还是旧的

- **现象**：`public/version.js` 已是 13.7.9，页面也显示 13.7.9，`/api/status` 仍返回 13.7.8。
- **根因**：`server.js` 在进程启动时读取 `version.js`，改文件不会热更新。
- **解法**：`POST /api/restart`，轮询 `/api/status` 直到版本变新；不要同时起第二个实例（会撞端口）。
- **证据**：13.7.9 发布后服务未重启时 status=13.7.8；重启后读 `version.js` 即 13.7.9。

---

## 34. 点 × 收托盘后屏幕上留一个只有底色的空壳窗口

- **现象**：标题栏点 × 后窗口进托盘，屏幕上却留着一个「聚焦」空窗，内容全空、只剩底色 `#F7DED0`；从托盘唤起后内容也是空白粉色。日志里有 `webview2 init failed: COMException 0x80004004 (E_ABORT)`。
- **根因（三层，缺一不可）**：
  1. `HideToTray()` 里 `Hide(); ShowInTaskbar = false;` —— `ShowInTaskbar` 的 setter 会 `RecreateHandle()`（销毁并重建窗口句柄），WebView2 子窗口挂在这个句柄上：初始化中的抛 `E_ABORT`，已初始化的丢渲染面。
  2. 隐藏状态下改扩展样式 + `SetWindowPos(SWP_FRAMECHANGED)` 触发 0 尺寸布局，`Chrome_WidgetWin_0` 被压成 `0x0`，窗口还被系统判成最小化（`-32000`）。
  3. 即使子窗口尺寸正常，WinForms `Form.Hide()/Form.Show()` 之后控件不会把 Bounds 下发给 WebView2 原生子窗口 —— 恢复后 1618×964 但合成面是空的，只剩窗体底色。
- **解法**：
  - 隐藏/显示全程走 Win32 `ShowWindow(Handle, SW_HIDE / SW_SHOW)`，不碰 `ShowInTaskbar`、不改扩展样式（隐藏后任务栏按钮本来就自动消失）。
  - `--min` 开机自启改成「首次导航完成后再收托盘」+ 6 秒兜底，别在 `OnShown` 立刻隐藏（那正是打断 WebView2 初始化的元凶）。
  - `EnsureCoreWebView2Async` 失败重试一次（E_ABORT 自愈）。
  - 唤起后 `CoreWebView2.Reload()` 兜底重建合成面：本地服务 100~500ms，用户看到「打开即刷新数据」。
    **（2026-12-13 已优化，这条作废）** 更轻的做法：隐藏前 `_web.Visible = false`、唤起时 `_web.Visible = true` 再做一次宽度 ±1 的 `SetBounds` nudge，WebView2 会自己重建合成面，**完全不用重载**。实测 `reload=0`、唤起 20~25ms、`CapturePreviewAsync` 画面完整（记录列表 + 榜单 20 行）。
- **证据**：dev 版两轮「× → 唤起」`client=2560x1494 web=2560x1494`，`CapturePreviewAsync` 抓到完整页面（记录列表 + 榜单明细 20 行）；安装版 `点×后 vis=False`、唤起 `client=1618x893 web=1618x893 reload=1`；run.log 无 `E_ABORT`。

---

## 35. 想看桌面壳到底有没有内容，截屏靠不住

- **现象**：窗口 `IsWindowVisible=true`、`GetWindowRect` 正常，但全屏截图里根本没有它；`SetForegroundWindow` 从脚本调用也不生效。
- **根因**：① 前台锁定策略：非前台进程调 `SetForegroundWindow` 会被系统忽略；② `Process.MainWindowHandle` 对隐藏/最小化窗体会返回 0 或滞后值，容易测到另一个窗口。
- **解法**：用 `CoreWebView2.CapturePreviewAsync(Png, FileStream)` 直接抓 WebView2 自己的渲染输出 —— 页面内容在不在它说了算，跟窗口层级无关。第二个参数必须是 `Stream`，不能传路径。
- **证据**：同一时刻全屏截图空白，`CapturePreviewAsync` 抓到完整榜单页（637KB），据此判定「页面已恢复，只是合成面没上屏」。

---

## 36. 点「重启服务」之后 8790 再也不通

- **现象**：看板里点「重启服务」，返回 `{"ok":true,"restarting":true}`，之后所有请求 `ECONNREFUSED`，服务从此消失。
- **根因**：`/api/restart` 只做 `server.close(() => process.exit(0))`，注释写着「交给 supervisor 拉起」。但 `Fuyao247Guard` 计划任务和启动文件夹里的 `Fuyao247.vbs` 在治理旧服务时已被禁用/改名，**根本没有 supervisor**。
- **解法**：退出前先 `spawn(process.execPath, [__filename], { detached:true, stdio:'ignore', windowsHide:true, env:{...process.env, FUYAO_RESTART_DELAY:'2500'} })` 并 `unref()`；新进程启动时读 `FUYAO_RESTART_DELAY` 先 sleep 再走单实例探测，否则会被 `probeExisting()` 判成重复实例直接退出。
- **证据**：`pid 2932 → 42220`、`pid 42220 → 4324` 两次重启后 `listen=True`，`/api/status` 正常返回，版本随之更新到 13.7.11。

---

## 37. publish.ps1 会让下载页写出「约 33.8 MB MB」

- **现象**：发版后 `docs/download/index.html` 里体积变成 `约 33.8 MB MB`，`apkSize` 还停在上一版。
- **根因**：`version.js` 里的 `exeSize` 值本身就带单位（`33.8 MB`），旧正则 `[0-9.]+( MB</b></span>)` 只吃数字、把 ` MB` 留在原位，替换进去就多了一个单位；而且脚本从头到尾没同步 `apkSize`。
- **解法**：改成整段重写 —— `(<span>大小 <b id="exeSize">)[^<]*(</b></span>)` → `约 ` + `exeSize`，apkSize 同法补上。改完要 PUT 一次 `docs/download/index.html` 再等 Pages 构建（约 1~2 分钟）。
- **教训**：`version.js` 的大小字段是「带单位的展示值」，不是纯数字；任何往页面里塞它的地方都得当整段字符串处理。

## 38. publish.ps1 第 2 步会因「聚焦正在运行」直接失败

- **现象**：一键发布跑到「2/5 同步到本机安装目录」时抛 `聚焦正在运行，先退出它，或者加 -Restart`，但 3/5、4/5、5/5 照常跑完 —— 结果线上已发布、本机没更新，看起来「发了但没生效」。
- **根因**：`sync-app.ps1` 默认拒绝覆盖正在运行的安装目录，`publish.ps1` 没给它传 `-Restart`。
- **解法**：看到这个报错不要重跑整条发布，补一条 `pwsh -File scripts\sync-app.ps1 -Restart` 即可（会停壳、覆盖、再拉起）。核对安装目录的 `public\version.js` 与 `FuyaoHot.exe` 时间戳确认。
- **证据**：13.7.12 发布时就是这个情况，补跑后安装目录版本号与壳同时到位。

## 39. GitHub 资产上传只能用 uploads.github.com

- **现象**：`Invoke-RestMethod` POST 到 `https://api.github.com/repos/.../releases/<id>/assets?name=x.apk` 返回 `{"message":"Not Found"}`；改用 curl 又挂在 `schannel: server closed abruptly (missing close_notify)`，exit 56。
- **根因**：上传资产的地址必须走 `uploads.github.com`，`api.github.com` 只给元数据。curl 的 schannel 后端对二进制大文件偶发 TLS 收尾异常。
- **解法**：`$url = "https://uploads.github.com/repos/$Owner/$Repo/releases/$relId/assets?name=$tmpName"`，用 `Invoke-RestMethod -InFile` 上传，curl 仅作兜底。
- **证据**：13.7.13 的 APK 换域名后一次通过，`size=2138283`、`digest=sha256:a37dc6b2…` 与本地一致。

## 40. 手机 App 的页面打包在 APK 里，不是拉服务端 public

- **现象**：服务端 `public\dashboard.html` 改完、重启、PC 上验证通过，手机上仍是旧版。
- **根因**：`MainActivity` 里 `web.loadUrl("file:///android_asset/www/dashboard.html")`，HTML 在 APK 内，只有 `/api/*` 打到用户配置的电脑地址。
- **解法**：前端改动要上手机，必须 `robocopy public → E:\AI\fuyao-build\app\assets\www`（排除 `*.apk` `*.bak2`）→ `android\build-local.ps1` 重打 → 传 Release。
- **证据**：13.7.13 解包核到 `assets/www/dashboard.html` 227,174 B、含 `curStreakDay`／`th-s`；没重打时 assets 里还是 225,499 B 的旧文件。

## 41. renderTable 的长短表头被「渲染那一刻的宽度」锁死

- **现象**：同一台手机上，历史档表头是「同花顺／股票名称／连板数」，最近一档是「同花／名称／连板」，列宽差十几像素。
- **根因**：`const narrow = matchMedia('(max-width:640px)').matches` 在 `renderTable()` 调用时求值，之后窗口变窄、webview 首次测量延迟都不会重算；`th()` 直接把 `narrow` 拼进文案。
- **解法**：`th()` 同时输出 `.th-l` 和 `.th-s` 两个 span，由 `@media (max-width:640px){ .th-l{display:none} .th-s{display:inline} }` 切换；窄屏 colgroup 本来就是 `display:none`，不受影响。
- **证据**：390 宽下 12-12 与 11-20 两档 `headWidths` 完全一致（30/30/30/64/57/39/57/210），表头都是短的那套。

## 42. 历史档的连板会被「晚到的实时池」覆盖

- **现象**：翻 11-20 档，显示的是 12-11 的涨停池（`600797 浙大网新 2板`），而那天真实池里没有这只票。
- **根因**：页面加载时 `loadLatest()` 走 `loadStreakForDay(今天)` → `POST /api/limit/capture` 实时抓（1~2 秒）；而 `?rec=` 的 `previewRecord()` 走 `/api/limit/day`（100 ms）先回来。实时池晚到后无条件 `limitStreak = map`，把历史档的 28 条盖成 57 条。
- **解法**：`loadLimitStreak()` 写之前判 `curStreakDay` 是否仍是今天（`!curStreakDay || curStreakDay === todayStr()`）；`loadStreakForDay()` 换天时先清空并记 `curStreakDay`。
- **证据**：修前 11-20 档 `streakKeys=57`；修后 `28`，`600797` 回到「—」，`东方海洋／荣联科技／冰山冷热／好当家` 正确显示首板。

## 43. 手机 App 的接口不在 server.js，而在 APK 里的 native.js

- **现象**：电脑端 `/api/limit/day` 已做好，390 宽 CDP 也验证历史档有值；手机上的历史档连板、概念仍然整列「—」。
- **根因**：`dashboard.html` 的 `j()` 在 `window.Native` 存在时把所有 `/api/*` 交给 `public\native.js` 应答。原生桥只实现 `/api/limit`（`series` 恒为空数组）、`/api/limit/snapshot`（只能命中本地唯一一份快照）、`/api/records`、`/api/kline`、`/api/limit/capture`，**没有 `/api/limit/day`**，请求落到兜底，`map` 为空 → 整列「—」。
- **解法**：`native.js` 补 `/api/limit/day`，`buildLimitDay(snap, day)` 把 `snapshot.limitUp` 摊平成 `code → {streak, reason, name, statLabel, firstSealAt, breakCount}`，`from` 取 `snapshot.tradeDate`，字段与电脑端接口完全一致，前端不用分叉。
- **证据**：13.7.14 APK 解包核到 `assets/www/native.js` 21,012 B、含 `path === '/api/limit/day'` 与 `function buildLimitDay`；拿 `data\limit\2026-12-11_15-05.json` 跑该函数得 `count=57 / from=2026-12-11 / 600797 → streak 2 + DeepSeek拟IPO+智算云服务+华为昇腾`。

## 44. 改版本号只改源码 manifest，APK 的 versionName 不会变

- **现象**：13.7.14 的 APK 装到手机上，「关于」里还写 v13.7.13，用户直接说「还是 13 的包」。
- **根因**：`android\build-local.ps1` 用的是 `E:\AI\fuyao-build\app\AndroidManifest.xml`，不是源码 `android\AndroidManifest.xml`。只改源码那份、直接跑 build，`aapt dump badging` 出来还是 `versionCode=130713 / versionName=13.7.13`，`Assets/www` 却是新的 —— 包内两套版本号打架。
- **解法**：每次改版本号后必须先把 `android\AndroidManifest.xml`、`android\src`、`android\res` robocopy 到 `E:\AI\fuyao-build\app`，再跑 `build-local.ps1`；打完用 `aapt dump badging` 核 `versionName` 和 `versionCode`，不能只看 `/api/status` 或包内 `version.js`。
- **证据**：13.7.14 第一次打包 `aapt` 显示 `13.7.13/130713`；同步 manifest 重打后为 `13.7.14/130714`，sha `7eb1125b…`；从 `releases/latest/download/FuyaoHotLocal.apk` 实拉一份，sha 与 badging 完全一致。

## 45. 东财 `sc` 是 `SH600797` 前缀式，别按 `1.600797` 解析

- **现象**：手机端东财榜只有 ~75 个名次，比电脑端少一轮（电脑端有 `emExtra` 25 条凑满 100）。
- **根因**：`Capture.java` 的 `applyEmRank` 只做「东财名次匹配同花顺热榜”，没进热榜的直接丢弃，没产出 `emExtra`；前端 `buildUnionRows()` 的两榜并集因此只有 100 行而不是 125 行。
- **坑中坑**：东财接口 `data[].sc` 实际返回 **`SH600797` / `SZ002432` / `BJ8xxxxx`**（字母前缀式），不是 `1.600797` 的数字位。按 `sc.charAt(0) === '1'` 判沪市会把所有股票判成深市，`thscode` 全错、腾讯行情补价全部落空。
- **解法**：`applyEmRank` 改为返回 `JSONArray extras`（只在东财榜、未命中热榜的股票），`sc.substring(2)` 取 ticker，`sc.substring(0,2).toUpperCase()` 判 `.SH/.SZ/.BJ`；再用 `https://qt.gtimg.cn/q=sh600797,sz002432` 一次批量补名称/现价/涨幅（**GBK 编码**，字段 `[1]=名称 [3]=现价 [32]=涨跌幅`），前端并集逻辑不用改。
- **证据**：13.7.15 dex 含 `qt.gtimg.cn` 与 `emExtra`；用 `data\records\2026-12-14_08-00.json` 真数据跑等价逻辑：东财 100 条、热榜命中 75、extras 25、合计 100；腾讯行情补出 `002271 东方雨虹 10.25 +1.69%`，与电脑端记录完全一致；390 宽渲染 `total=125`，东财列排到 100。

## 46. `Origin: null` 会让服务端所有 POST 写接口直接 403

- **现象**：手机上点「记录管理 → 删除」，确认框弹了、接口没报错，但记录一条都没少；同样的操作在电脑浏览器上正常。
- **根因**：`server.js:2399 sameOriginOk()` 用 `new URL(origin)` 解析来源，豆包/微信等内嵌 WebView 发出请求时 `Origin` 是字符串 `null`，`new URL('null')` 抛异常 → 返回 false → `403 非法来源`。受影响的是全部 14 个写接口（删除、抓取、设置、重启…），不只是删除。
- **解法**：`sameOriginOk()` 里 `origin === 'null'` 直接放行，另加 `Sec-Fetch-Site` 兜底（`same-origin` / `same-site` / `none` 放行，`cross-site` 仍拦），避免真的放宽跨站。
- **证据**：改前 `curl -H "Origin: null"` → `403 非法来源`；改后同一请求 → `200 {"ok":true,"deleted":0,"missing":1,"bad":0}`，`POST /api/restart` 也恢复，`/api/status` 回来 `version=13.7.15 records=1093`。

## 47. iOS 单文件版删记录只删 IndexedDB，云同步一跑就写回

- **现象**：iOS 版删掉记录，刷新或等几秒又出现了，用户看到的就是「删除用不了」。
- **根因**：`ios/web-native.js` 的 `/api/records/delete` 只 `dbDel(id)`，没有墓碑。iOS 的数据是「本地抓 + 云端补」两头来，`cloudSync`（`CLOUD_MAX_NEW=120`）和打开页面自动补抓都会把同一档重新 `dbPut`。
- **解法**：加 `DEL_KEY = 'fuyao.del'` 墓碑表 —— `delMap()/delMark(ids)/isDeleted(id)`，`dbPut(rec)` 开头 `if (isDeleted(rec.id)) return;` 拦住所有写入路径，删除分支收集成功删掉的 id 后 `delMark(ids2)`；另挂 `window.__fuyaoDelInfo = {count, clear, ids}` 便于线上排查。
- **证据**：重构建后 `share-site/ios/index.html` 592,866 B 含 `'fuyao.del'`/`isDeleted`；线上 `https://dzm520.github.io/.../ios/index.html` 550,178 B 三项均在，`var VERSION = '13.7.15'`。

## 48. 源码里硬编码 GitHub PAT 会被 push protection 拦，而且 APK 会把它打包公开

- **现象**：上传 iOS 页面到 `docs/ios/` 时报 `Repository rule violations found / Secret detected in content`，`token_type: GITHUB_PERSONAL_ACCESS_TOKEN`，但 `Invoke-RestMethod` 只回一个干巴巴的 409 看不见原因。
- **根因**：`public/` 下 14 个文件（`ai/dashboard/freq/heat/limit/tool` 六个 HTML、`pages/*.js` 六个、`shared-sync.js`）里都写着 `FuyaoSync.DEFAULT = { token: 'ghp_…', gist: '…', on: true }` —— 云同步的预置 token。`public/` 会被 `robocopy` 进 APK 的 `assets/www`，于是 13.7.15 的 APK/EXE 都是带 token 公开下载的。
- **解法**：14 处全部改成 `token: ''`（用户自己的 token 仍从 localStorage 读，功能不变），重打 APK/EXE 覆盖 Release；`scripts/publish-ios.ps1` 上传时用 `New-Object System.Text.UTF8Encoding($false)` 写请求体（`[Text.Encoding]::UTF8` 会带 BOM，GitHub 回 `Problems parsing JSON`），并用 `curl.exe --data-binary` 而不是 `Invoke-RestMethod`（后者吞掉错误正文）。
- **证据**：`public` 下已无 `ghp_`；新 APK `a4d17053…` 解包核 `assets/www` 无 token；新 EXE `ba8d0a07…`；线上 `download/version.js`、`ios/index.html` 均无 token。**已泄漏的旧包必须吊销该 PAT。**

## 49. 同花顺涨停池用 `limit_up_type` 当连板高度，是错的

`data.10jqka.com.cn/dataapi/limit_up/limit_up_pool` 返回的 `data.info[]` 里有两组容易看错的字段：

- `high_days` —— **连板高度**，值是「首板 / 2板 / 3板 / 4天2板」这类
- `limit_up_type` —— **板型**，值是「换手板 / 一字板 / T字板」

早期代码把 `limit_up_type` 映射成 `boardType` 列，结果整张榜单的「连板」显示的是「换手板」，跟真正的连板数毫无关系。现在的映射：

```js
boardType: String(it.high_days || '').trim(),   // 连板高度 → board 列
boardShape: String(it.limit_up_type || '').trim(), // 板型（暂未落列）
reason: String(it.reason_type || '').trim(),    // 概念
```

## 50. `URLSearchParams` 把逗号编码成 `%2C`，同花顺会静默返回空

涨停池的 `field=199112,10,9001,...` 用 `new URLSearchParams(obj).toString()` 拼出来，逗号会变成 `%2C`。同花顺服务端把这种值当非法参数，**返回 `status_code:0` 但 `data.info: []`** —— 不报错、不抛异常，只是「0 只」，最难查。

必须还原：

```js
const url = `${THS_POOL_URL}?${qs.toString().replace(/%2C/g, ',')}`;
```

排查时用 `FUYAO_DEBUG=1` 打印 `info` 条数，能一下看出是「真 0 只」还是「参数被拒」。

## 51. GitHub Git Trees API 单次塞 1094 个条目 → `Server Error`

用 Git Data API 批量推文件时，`POST /git/trees` 一次带 1094 个条目（外加 `base_tree`）会被直接拒：

```json
{"message":"Server Error"}
```

不是 422、不给具体原因。可行的做法：

- 并行 `POST /git/blobs`（20 并发左右，再高会撞 **secondary rate limit**：`You have exceeded a secondary rate limit`）
- `POST /git/trees` 每批 250 条，用上一批的 `sha` 当 `base_tree` 链式提交
- 或者干脆走 **Contents API 单文件 PUT**，只推少数几个关键文件

**更省事的正解**：把一大批文件打成一个 zip 提交上去（1 次 PUT），在 workflow 里 `unzip` 再 `git add -A`，让 Actions 自己完成那次巨型 commit。

## 52. `capture` 判定「本小时已抓过」会 skipped，后处理整段不跑

`capture.mjs` 主流程是：

```js
const r = await capture();
if (!DRY_RUN && !r.skipped) {
  pruneOld(); rebuildIndex(); writeBump(); writeRecordFeed(); writeDayWorkbook();
}
```

只要本小时已经有同 id 记录，`capture()` 返回 `skipped: true`，**`writeRecordFeed()` 也不会执行** —— 于是「改了输出格式但历史档没重建」这种情况会一直存在，而 workflow 日志里每一步都是 success，看不出来。

修法：单独写 `scripts/rebuild-feed.mjs`（只 `import { writeRecordFeed }` 然后调用），在 workflow 里无条件跑一步。`writeRecordFeed` 内部有「内容没变就不重写」的判断，重复跑不会产生空 diff。

## 53. `public\` 里混进安装包，会被打进 APK 的 assets

某次把 `FuyaoHotLocal.apk`（1.88 MB）误留在 `public\`，robocopy 到 `assets\www` 后打出来的 APK 从 2.13 MB 涨到 4.02 MB —— 相当于安装包里又装了一个自己。

打包前扫一下：

```powershell
Get-ChildItem public -Recurse -File | Where-Object { $_.Extension -in '.apk','.exe','.zip','.log','.md','.ps1' }
```

## 54. GitHub Contents API 列目录最多只返回 1000 项

`GET /contents/docs/records` 在文件数上千时，返回数组会被截到 **1000**。看到 1000 别以为只推了 1000 个 —— 要确认具体某档在不在，直接按文件名取单条：

```
GET /contents/docs/records/2026-12-11_23-00.json
```

## 55. 安卓删记录只删文件，整点补抓 / 云同步 / 局域网同步都会写回

安卓端写记录只有三个入口，全部走 `Store.write(id, json)`：

- `Capture.java:199`（整点抓取）
- `CloudSync.java:197`（GitHub Gist 云同步）
- `Sync.java:55`（局域网 PC 同步）

`deleteRecords()` 以前只 `f.delete()`，下一轮任意一个入口碰上同一个 id 就复活。现在加了墓碑：

- 墓碑文件 `filesDir/fuyao-del.json`（JSON 数组）
- `Store.write()` 首行 `if (isDeleted(id)) return false;`
- `deleteRecords()` 删除后 `store.delMark(okIds)`（文件本就不存在的 id 也记墓碑）
- 新增 `Native.listDeleted()` / `Native.clearDeleted(idsJson)` 便于排查与撤销

iOS 端对应的机制是 `localStorage['fuyao.del']` + `dbPut()` 拦截，两边语义保持一致。
## 56. 改高频页列宽改 freq.html 没用 —— 真正生效的 CSS 在 shared-nav.js 的 !important 注入里

`public/freq.html` 里 `.freq-row` 有两套 `grid-template-columns`（L157 桌面 7 列、L198 `@media(max-width:700px)` 7 列），但手机端实际生效的是 `public/shared-nav.js:276` 注入的第三条：

```
@media(max-width:700px){.freq-row{grid-template-columns:22px 108px minmax(110px,1fr) 58px 72px!important;...}}
```

这条 5 列固定宽合计 370px + gap + padding > 390 容器（实际 `rowW=349.7` / `rowScrollW=393`），导致右侧「同花顺」被裁、东财列被 `display:none` 直接藏掉。

排查方法：`getComputedStyle(row).gridTemplateColumns` 返回的是**解析后的像素值**（不是声明值），看不出是谁写的。要看来源必须遍历 `document.styleSheets`：

```js
for (const ss of document.styleSheets) { let rs; try { rs = ss.cssRules } catch(e){ continue } /* 递归 @media 里的 cssRules */ }
```

`shared-nav.js` 这类「全局注入 CSS」的改动优先级高于任何 html 内联样式，改列宽/间距/字号一律先 Grep `shared-nav.js`。

## 57. 批量改仓库文件别用 Contents API 逐个 PUT —— 一次 Git Data API commit 才稳

**现象**：一轮改 10+ 个文件，用 `PUT /contents/xxx` 逐个提交，会生成 10+ 个 commit。GitHub Pages 对每次 push 都排一次构建，连续推会在队列里出现多轮 `errored`（`Page build failed.`）中间态，最后还要等几分钟才轮到一次 `built`。

**还有更硬的问题**：`PATCH /git/refs/heads/main` 写入前若远端 main 已被别人（这里是 `docs/records` 的定时同步脚本）推进，返回：

```json
{"message":"Update is not a fast forward","status":"422"}
```

**做法**：

1. 每个文件 `POST /git/blobs` 换 sha；
2. 一次 `POST /git/trees`，`base_tree` 取**当下**的 `git/trees/main`，条目里删文件写 `sha: null`，改文件写新 blob sha；
3. `POST /git/commits`（parents 取**当下**的 `git/ref/heads/main`）；
4. `PATCH /git/refs/heads/main`，`force: false`。

第 2~4 步之间仍有 race，所以整段包 `for($try=1;$try -le 3)` 重试，每次重取 `git/trees/main` 与 `git/ref/heads/main`。别用 `force: true` 抹掉别人的提交。

**副作用提醒**：删目录（如 `docs/ios/`）在 Contents API 里做不到（它只能删单文件），必须走 tree 里的 `sha: null` 才能一次删掉整目录 8 个文件。
## 58. 裁 APK 内的页面不是一次性动作 —— `robocopy /MIR` 每次会把它们复制回来

**现象**：13.7.20 要让安卓包只保留 24h，做法是打包前把 `assets\www` 里的 `trend.html` / `freq.html` / `lianban.html` / `limit.html` / `notes.html` 和 `pages\` 删掉。但 `build-local.ps1` 并不自己同步 assets（它直接吃 `E:\AI\fuyao-build\app\assets` 已有内容），同步是我在打包前手动 `robocopy /MIR public → assets\www` 做的 —— **下一次打包只要重跑同步，那 5 个页面就又回来了**。

**必须成套做的事**：

1. 同步：`robocopy public assets\www /MIR`
2. **立刻裁剪**（同一段脚本里，别分两步）：
   ```powershell
   $drop = @('trend.html','freq.html','lianban.html','limit.html','notes.html','trend.js','freq.js','limit-web.js')
   foreach($x in $drop){ Remove-Item (Join-Path $www $x) -Force -ErrorAction SilentlyContinue }
   Remove-Item (Join-Path $www 'pages') -Recurse -Force -ErrorAction SilentlyContinue
   ```
3. 再 `build-local.ps1`

只做导航过滤（`shared-nav.js` 的 `file:` 分支）不会掉页面，只是按钮不显示 —— **页面文件仍在包里，等于没裁**。包体核验要同时查两样：`assets/www/*.html` 列表 + `assets/www/pages/` 是否为空。

**顺带**：核验脚本里别写「先 `Remove-Item` 再 `Get-Item` 取大小」，后者必然报 `Cannot find path`，看着像失败其实删成功。
## 59. Git Data API 的 `base_tree` 一旦为空，新提交会把仓库删掉

**现象**：一次 Pages 发布后，`GET /git/trees/HEAD?recursive=1` 只剩 19 个条目，`data/` 1167 个文件、`.github/workflows/`、`android/` 全部消失。

**根因**：发布脚本第一步 `GET /git/trees/main?recursive=1` 被 TLS 中断，`$tree0` 变成 `$null`；脚本没停，`POST /git/trees {base_tree: null, tree: [...18 个文件]}` 生成的 tree **只含这 18 个条目**，提交上去等于删库。`$ErrorActionPreference='Stop'` 对 `Invoke-RestMethod` 的 IO 异常没有兜住（`powershell -File` 下直接抛给控制台但脚本继续）。

**修法（已落到 `scripts/publish-pages-mobile-desktop.ps1`）**：
1. GET 带 6 次重试，拿不到 `tree.sha` 就抛错；
2. `base_tree` 条目数 < 2000 直接停止（仓库实际 2419）；
3. 建完 tree **回读** `?recursive=1`，blob 数不得少于旧 tree；
4. 提交后回读，`Compare-Object` 删除数必须为 0。

**恢复**：`PATCH /git/refs/heads/main {sha: <上一次好提交>, force: true}`，3 分钟内可完全恢复；**不要**用 revert 再叠一个 commit，因为坏 tree 里已经没有那些文件。

## 60. 改 viewport 的正则别「先替换再删除」

**现象**：手机打开改过的页面，`innerWidth` 还是 980、`@media(max-width:980px)` 命中，看起来像完全没改。

**根因**：`re.sub(..., DESKTOP_VP, count=1)` 插入的 `<meta name="viewport" content="width=1280">` 本身也匹配「所有 viewport」那条正则，紧接着的 `re.sub(pattern, '', ...)` 把它一起删了 → 页面一个 viewport 都没有，Chrome 退回 980 默认布局宽度。

**修法**：先把所有 viewport 删干净，再在 `<meta charset>` 之后插一份固定的；顺序不能反。

**顺带**：无头 Edge 用 `Emulation.setDeviceMetricsOverride{mobile:true}` 时，只有页面带 `width=1280` 这种固定 viewport 才会出现 `innerWidth=1280 + visualViewport.scale≈0.30`；没有 viewport meta 就是 980。

### 60 · 下载页更新脚本复制后，替换目标必须同步改
`release-13.7.x-pages.ps1` 系列是逐版复制改的，里面的 `$t.Replace('v13.7.19',...)` 和旧 SHA 不会自动跟着变。版本号从 13.7.20 升到 13.7.21 时，若只改 `$NEW`/`$APK_SHA`，替换会全部落空 → commit 建了、ref 也更新了，内容其实没变（自检只看「长度变了没」会漏掉）。
**做法**：改完先 `Select-String` 看旧版本串/旧 SHA 还在不在，自检行改成 `$t.Contains('v'+$NEW)`，别用取反的旧正则。

### 61 · 安卓打包只认 fuyao-build 里的 AndroidManifest
仓库 `android\AndroidManifest.xml` 只是副本，`E:\AI\fuyao-build\app\AndroidManifest.xml` 才进编译。只改仓库那份，打出来的包 versionName 还是上一版。**两处都改**，打完必须 `aapt dump badging` 复核 versionCode/versionName。

### 62 · GitHub Pages 的 HTML 有 CDN 缓存
push 完 `docs/*.html` 立刻 curl 还是旧内容（本次约 1–2 分钟）。别急着判定「没推上去」——先用 git blob API 确认 blob 内容，再带 `?cb=` 参数复测。
