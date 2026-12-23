# check-repo.ps1 — 仓库卫生与硬规则静态检查（不依赖版本号变更）
# 用法：pwsh -File scripts\check-repo.ps1
$ErrorActionPreference = 'Stop'
$P = Split-Path $PSScriptRoot -Parent
$script:fail = 0
$script:pass = 0

function Section([string]$t) { Write-Output ""; Write-Output "== $t ==" }
function Pass([string]$m) { $script:pass++; Write-Output "  [PASS] $m" }
function Fail([string]$m) { $script:fail++; Write-Output "  [FAIL] $m" }
function Skip([string]$m) { Write-Output "  [SKIP] $m" }

Section '1. public\ 不得混入安装包 / 文档 / 脚本'
$bad = @(Get-ChildItem -LiteralPath "$P\public" -Recurse -File | Where-Object { $_.Extension -in '.apk', '.exe', '.zip', '.log', '.md', '.ps1' })
if ($bad.Count) {
    Fail ('混入：' + (($bad | ForEach-Object { $_.FullName.Substring($P.Length + 1) }) -join ', '))
} else {
    Pass 'public 无 .apk / .exe / .zip / .log / .md / .ps1'
}

Section '2. public\ 不得出现 GitHub 令牌'
$hits = @(Get-ChildItem -LiteralPath "$P\public" -Recurse -File |
    Where-Object { $_.Extension -in '.html', '.js', '.css', '.json', '.txt' } |
    Select-String -Pattern 'ghp_[A-Za-z0-9]{10,}')
if ($hits.Count) {
    Fail ('令牌出现于：' + (($hits | ForEach-Object { "$($_.Filename):$($_.LineNumber)" } | Select-Object -Unique) -join ', '))
} else {
    Pass 'public 无 ghp_ 令牌'
}

Section '3. 页面内联脚本不得顶层 const / let（SPA 换页重跑会冲突）'
$hits = @(Get-ChildItem -LiteralPath "$P\public" -File -Filter *.html | Select-String -Pattern '^(const|let)\s+[A-Za-z_$]')
if ($hits.Count) {
    Fail ('出现于：' + (($hits | ForEach-Object { "$($_.Filename):$($_.LineNumber)" } | Select-Object -Unique) -join ', '))
} else {
    Pass 'public\*.html 无顶层 const / let'
}

Section '4. server.js 不得硬编码版本号（版本只认 public\version.js）'
$hits = @(Select-String -LiteralPath "$P\server.js" -Pattern 'const\s+VERSION\s*=\s*[''"]\d')
if ($hits.Count) {
    Fail ('server.js 第 ' + (($hits | ForEach-Object { $_.LineNumber }) -join ', ') + ' 行硬编码 VERSION')
} else {
    Pass 'server.js 未硬编码 VERSION'
}

Section '5. 关键前端文件齐全'
$required = @('unified.css', 'version.js', 'shared-nav.js', 'spa-nav.js', 'native.js', 'shared-sync.js', 'block-drag.js', 'theme-bg.js', 'shared-theme-ui.js', 'freq-seq.js', 'dashboard.html', 'manual.html', 'trend.html', 'freq.html', 'lianban.html', 'limit.html', 'notes.html', 'history.html')
$missing = @($required | Where-Object { -not (Test-Path -LiteralPath (Join-Path "$P\public" $_)) })
if ($missing.Count) { Fail ('缺少：' + ($missing -join ', ')) } else { Pass ("关键文件齐全：" + $required.Count + " 个") }

$legacyTheme = @(Get-ChildItem "$P\public\*.html" | Select-String -Pattern 'bootBodyBg|id="themeBoot"')
if ($legacyTheme.Count) { Fail ('旧背景补丁 themeBoot 回归：' + (($legacyTheme | ForEach-Object { $_.Filename }) -join ', ')) } else { Pass '旧 themeBoot / bootBodyBg 未回归（背景由 theme-bg.js 单源接管）' }

Section '6. 安卓构建目录 manifest 与仓库一致'
$repoManifest = "$P\android\AndroidManifest.xml"
$buildManifest = 'E:\AI\FuyaoHot\fuyao-build\app\AndroidManifest.xml'
if (Test-Path -LiteralPath $buildManifest) {
    $getVal = {
        param($file, $pattern)
        $m = Select-String -LiteralPath $file -Pattern $pattern | Select-Object -First 1
        if ($m) { $m.Matches[0].Groups[1].Value } else { $null }
    }
    $rv = & $getVal $repoManifest 'versionName="([\d.]+)"'
    $rc = & $getVal $repoManifest 'versionCode="(\d+)"'
    $bv = & $getVal $buildManifest 'versionName="([\d.]+)"'
    $bc = & $getVal $buildManifest 'versionCode="(\d+)"'
    if ($rv -and $bv -and $rv -eq $bv -and $rc -eq $bc) {
        Pass "两处 manifest 一致：$rv / $rc"
    } else {
        Fail "仓库 $rv(+$rc) ≠ 构建目录 $bv(+$bc)"
    }
} else {
    Skip '未找到 E:\AI\FuyaoHot\fuyao-build\app\AndroidManifest.xml，跳过'
}

Section '7. 现行文档不得写令牌 / 局域网 IP'
$docFiles = @("$P\AGENTS.md", "$P\HANDOFF.md", "$P\HANDOFF-CURRENT.md") + @(Get-ChildItem -LiteralPath "$P\.agents" -Filter *.md | Where-Object { $_.Name -ne '50-changelog.md' } | ForEach-Object { $_.FullName })
$hits = @(Select-String -Path $docFiles -Pattern 'ghp_[A-Za-z0-9]{6,}', '\b192\.168\.\d+\.\d+\b')
if ($hits.Count) {
    Fail ('出现于：' + (($hits | ForEach-Object { "$($_.Filename):$($_.LineNumber)" } | Select-Object -Unique) -join ', '))
} else {
    Pass '现行文档无 ghp_ 令牌 / 192.168.x.x'
}

Section '8. 已删页面 / 死文件不得回归'
$forbidden = @('heat.html', 'heat.js', 'ai.html', 'bridge.js', 'limit-web.js', 'tool', 'vendor', 'pages\heat.js', 'pages\ai.js')
$present = @($forbidden | Where-Object { Test-Path -LiteralPath (Join-Path "$P\public" $_) })
if ($present.Count) {
    Fail ('已删文件回归：' + ($present -join ', '))
} else {
    Pass 'heat / ai / tool / vendor / bridge / limit-web 均不存在'
}

Section '9. shared-sync.js 外链单源（不得再内联旧副本）'
$syncPages = @('dashboard.html', 'trend.html', 'freq.html', 'limit.html')
$badSync = @()
foreach ($f in $syncPages) {
    $c = Get-Content -LiteralPath (Join-Path "$P\public" $f) -Raw
    if (-not $c.Contains('<script src="shared-sync.js"></script>')) { $badSync += "$f(缺外链)" }
    if ($c.Contains('fuyao-sync v1')) { $badSync += "$f(仍有内联副本)" }
}
if ($badSync.Count) {
    Fail ($badSync -join ', ')
} else {
    Pass 'dashboard / trend / freq / limit 均外链 shared-sync.js'
}

Section '10. SPA 页面快照与七页一致'
$snapKeys = @('dashboard', 'trend', 'freq', 'limit', 'lianban', 'notes', 'history')
$snapMissing = @($snapKeys | Where-Object { -not (Test-Path -LiteralPath (Join-Path "$P\public\pages" "$_.js")) })
$snapExtra = @(Get-ChildItem -LiteralPath "$P\public\pages" -Filter *.js | Where-Object { $_.BaseName -notin $snapKeys } | ForEach-Object { $_.Name })
if ($snapMissing.Count -or $snapExtra.Count) {
    Fail ("缺快照：$($snapMissing -join ', ')；多余快照：$($snapExtra -join ', ')")
} else {
    Pass 'public\pages 恰好 7 个快照（含 history.js）'
}

Section '11. 历史热榜接口与路由存在'
$srv = Get-Content -LiteralPath "$P\server.js" -Raw
$need = @("'/api/hot-history'", 'hot-stock-list-history', "rel = 'history.html'")
$lack = @($need | Where-Object { -not $srv.Contains($_) })
if ($lack.Count) {
    Fail ('server.js 缺少：' + ($lack -join ', '))
} else {
    Pass 'server.js 含 /api/hot-history 与 /history 路由'
}

Section '12. 目标日 K 线影线不被定位虚线压住（13.7.38 起）'
$kl = Get-Content -LiteralPath "$P\public\shared-kline.js" -Raw
$needPin = @('var pinLine = function (ya, yb)', 'pinLine(padT, pinTopY - 3)', 'pinLine(pinBotY + 3, H - padB)', '(isPinCandle ? 2 : 1)', 'isPinCandle ? 2.2 : 1.6')
$lackPin = @($needPin | Where-Object { -not $kl.Contains($_) })
if ($lackPin.Count) {
    Fail ('shared-kline.js 缺少定位影线避让/加粗逻辑：' + ($lackPin -join ' | '))
} else {
    Pass 'shared-kline.js 定位虚线避开目标 K 线且影线加粗（2px）'
}

Write-Output ""
Section '13. 分时 09:30 开盘锚点与 K 线弹窗跨页统一（13.7.38 起，13.7.39 改为 iframe 层级覆盖）'
$needAnchor = @('function withOpenAnchor(d)', 'st.min = withOpenAnchor(j)', 'm: 0, p: open, o: open, h: open, l: open, v: 0, avg: open, amt: 0')
$lackAnchor = @($needAnchor | Where-Object { -not $kl.Contains($_) })
if ($lackAnchor.Count) {
    Fail ('shared-kline.js 缺少分时 09:30 开盘锚点逻辑：' + ($lackAnchor -join ' | '))
} else {
    Pass 'shared-kline.js 分时主图补齐 09:30 开盘锚点'
}
$im = Get-Content -LiteralPath "$P\scripts\import-minute.py" -Raw
if ($im -notmatch 'm["'']?\s*:\s*0') {
    # 允许脚本里字典键写法不同，至少确认锚点函数存在
    if ($im -notmatch '09:30|anchor') { Fail 'import-minute.py 未带 09:30 开盘锚点逻辑' } else { Pass 'import-minute.py 带 09:30 开盘锚点逻辑' }
} else {
    Pass 'import-minute.py 带 09:30 开盘锚点逻辑'
}
$spa = Get-Content -LiteralPath "$P\public\spa-nav.js" -Raw
$needModal = @('.fn-frame.fn-on.fn-kline-top{z-index:100001!important}', 'd.fnKlineLayer !== undefined')
$lackModal = @($needModal | Where-Object { -not $spa.Contains($_) })
$badModal = $spa.Contains('fn-kline-open') -or $kl.Contains('body.fk-open #fnBar') -or $kl.Contains('notifyHostNav')
$needSide = @('class="fk-side"', 'id="fkSideList"', 'function renderSide', 'function sparkSvgHtml', 'function sideRowHtml')
$lackSide = @($needSide | Where-Object { -not $kl.Contains($_) })
$freqJs = Get-Content -LiteralPath "$P\public\freq.js" -Raw
if ($lackSide.Count -or $kl -notmatch 'width:min\(1440px,86vw\)' -or $kl -match 'width:min\(1680px,100%\)' -or $kl -notmatch 'height:min\(800px,78vh\)' -or $lackModal.Count -or $kl -notmatch 'setHostLayer\(true\)' -or $badModal) {
    Fail 'K 线弹窗跨页统一/浮动尺寸逻辑缺失，或回归了隐藏父导航/改父 body 类的旧做法/占满全屏'
} elseif ($freqJs -notmatch 'function freqPickDateKey' -or $freqJs -notmatch 'openKlineForTrend\([^)]*freqPickDateKey') {
    Fail '高频页 K 线入口未把所选历史日期传给 FuyaoKline.open'
} else {
    Pass 'K 线弹窗跨页统一：iframe 抬高覆盖导航（不改父文档、不隐藏导航）、桌面按 1440px/86vw×78vh 留边浮动不占满屏并带左侧分时预览；高频页历史日期透传'
}

Write-Output ""
Section '14. 高频页可滚动、搜索浅色适配与缺失涨停池历史回补'
$ucss = Get-Content -LiteralPath "$P\public\unified.css" -Raw
$freqJsChk = Get-Content -LiteralPath "$P\public\freq.js" -Raw
$freqSeqJs = Get-Content -LiteralPath "$P\public\freq-seq.js" -Raw
$ss = Get-Content -LiteralPath "$P\public\stock-search.js" -Raw
$srvChk = Get-Content -LiteralPath "$P\server.js" -Raw
$lpChk = Get-Content -LiteralPath "$P\lib\limit-pool.js" -Raw
$bad = @()
if ($ucss -notmatch 'html\[data-fn-page="freq"\] \.wrap\{[^}]*flex:1 1 auto !important') { $bad += 'unified.css 高频 .wrap 未撑满剩余高度' }
if ($ucss -match 'html\[data-fn-page="freq"\] \.wrap,\s*\r?\n\s*html\[data-fn-page="notes"\] \.wrap') { $bad += 'unified.css 又把 freq 和 notes 的 flex:0 0 auto 合并回去了' }
if (-not $freqSeqJs.Contains("st.wheelMode === 'always' || e.shiftKey") -or -not $freqJsChk.Contains("FreqSeq.bind(box, 'shift')")) { $bad += 'freq 页名次序列滚轮未仅在 Shift/横向 deltaX 时拦截' }
if ($ss -notmatch "classList\.contains\('on-light'\)") { $bad += 'stock-search.js 未用 body.on-light 判定浅色页' }
if ($srvChk -notmatch 'getLimitFallbackForDay' -or $srvChk -notmatch 'fetchThsHistoryPool' -or $lpChk -notmatch 'async function fetchThsHistoryPool') { $bad += '缺失涨停池历史回补链路（同花顺历史池→连板）' }
if ($bad.Count) { $bad | ForEach-Object { Fail $_ } } else {
    Pass '高频 .wrap 高度链路独立、滚轮仅 Shift 横向、搜索下拉跟 body.on-light、缺失交易日走同花顺历史池回补'
}

Write-Output ""
Section '15. 无日期 K 线侧栏热度哨兵与连板审计口径（13.7.39 审计轮起）'
$bad15 = @()
if ($kl -notmatch "st\.sideQuoteKey = st\.pinDate \? normDateKey\(st\.pinDate\) : 'latest'") { $bad15 += 'shared-kline.js 无日期 open 的 sideQuoteKey 未用 latest 哨兵（会撞空串早退）' }
if ($kl -notmatch "var quoteDk = st\.pinDate \? normDateKey\(st\.pinDate\) : 'latest'") { $bad15 += 'shared-kline.js 无日期 quoteDk 未用 latest 哨兵' }
$auditChk = Get-Content -LiteralPath "$P\scripts\audit-limit-day.mjs" -Raw
if ($auditChk -notmatch 'function isExactLimitUpQuote' -or $auditChk -match 'if \(isLimitUpQuote\(r\)\) \{' -or $auditChk -match 'if \(hasExactFile && !day\.exact\) out\.exactBad = true') { $bad15 += 'audit-limit-day.mjs 退回涨跌幅容差或未识别盘前拒用当天快照' }
if ($auditChk -notmatch 'intentionalPreopen') { $bad15 += 'audit-limit-day.mjs 缺少盘前拒用快照的识别' }
if ($bad15.Count) { $bad15 | ForEach-Object { Fail $_ } } else {
    Pass 'K 线无日期侧栏用 latest 哨兵拉最新热度；连板审计按真实涨停价与盘前规则判定'
}

Write-Output ""
Section '16. 常驻 iframe 静态资源版本戳（13.7.39 滚动残留修复轮起）'
$bad16 = @()
if ($srvChk -notmatch 'function uiStamp\(\)' -or $srvChk -notmatch "'/api/ui-stamp'") { $bad16 += 'server.js 缺少 uiStamp() 或 /api/ui-stamp 路由' }
if ($spa -notmatch 'function refreshUiStamp\(\)' -or $spa -notmatch 'function reloadFrame\(rec, key\)' -or $spa -notmatch 'rec\.loadedStamp !== UI_STAMP') { $bad16 += 'spa-nav.js 缺少版本戳 poll/过期 iframe 重载逻辑' }
if ($spa -notmatch 'residentStale') { $bad16 += 'spa-nav.js 常驻父页过期后切回未触发整页载入新版' }
if ($spa -notmatch "x\.open\('GET', '/api/ui-stamp', true\)") { $bad16 += 'spa-nav.js 未请求 /api/ui-stamp' }
if ($bad16.Count) { $bad16 | ForEach-Object { Fail $_ } } else {
    Pass '常驻 iframe 会按静态资源版本戳在后台重载过期页，不再停留在部署前旧 CSS/JS'
}

Write-Output ""
Section '17. K 线弹窗热度破折号与卡顿回归（13.7.39 性能修复轮起）'
$bad17 = @()
if ($kl -notmatch '/_\(\\d\{1,2\}\)\[-:\]\?\(\\d\{2\}\)/') { $bad17 += 'shared-kline.js 缺少快照时分正则（YYYY-MM-DD_HH-MM）' }
if ($kl -match "slice\(11,\s*16\)\.replace\(':',\s*''\)") { $bad17 += 'shared-kline.js 回归了把 15-00 解析成 NaN 的旧时分截取' }
if ($kl -notmatch 'function heatLabel\(heat\)' -or $kl -notmatch '热度 未上榜') { $bad17 += 'shared-kline.js 缺少「热度 未上榜」文案' }
if ($kl -notmatch 'if \(!st\.sideReady\) return;' -or $kl -notmatch 'st\.sideReady = false' -or $kl -notmatch 'st\.sideReady = true') { $bad17 += 'shared-kline.js 缺少等日 K 交易日落定后再拉侧栏的 sideReady 门控' }
if ($kl -notmatch 'var minDk = st\.pinDate \|\| pinKey \|\| latestDayKey\(\);' -or $kl -notmatch 'loadMinute\(minDk\)' -or $kl -notmatch 'var warmKey = minDk;') { $bad17 += 'shared-kline.js 主图分时/预取未使用解析后的交易日 minDk' }
if ($kl -notmatch 'list\.push\(\{ code: c, name: row\.name \|\| c \}\);') { $bad17 += 'fetchRankList 名次列表又带上最新快照价格/热度（会把历史日侧栏带偏）' }
if ($kl -notmatch 'var VIEW_GEOM = null;' -or $kl -notmatch 'requestAnimationFrame\(flushMove\)' -or $kl -notmatch 'Date\.now\(\) - st\.quoteAt < qttl') { $bad17 += 'shared-kline.js 缺少 hover 几何缓存/pointermove rAF 合并/侧栏行情 TTL' }
if ($kl -match 'backdrop-filter:\s*blur\(4px\)') { $bad17 += 'shared-kline.js 弹窗遮罩回归了大窗高开销 backdrop-filter' }
if ($bad17.Count) { $bad17 | ForEach-Object { Fail $_ } } else {
    Pass 'K 线弹窗侧栏按 15:00 快照/历史日取热度、不再显示破折号，分时只拉真实交易日，hover 几何缓存+rAF 合并、遮罩无 blur'
}

Write-Output ""
Section '18. 名次序列 GPU transform 横向浏览（13.7.39 推倒重做轮起）'
$bad18 = @()
$trendJs = Get-Content -LiteralPath "$P\public\trend.js" -Raw
$freqHtml = Get-Content -LiteralPath "$P\public\freq.html" -Raw
$trendHtml = Get-Content -LiteralPath "$P\public\trend.html" -Raw
foreach ($pair in @(@('freq.js', $freqJs), @('trend.js', $trendJs))) {
    $name = $pair[0]; $src = $pair[1]
    $mode = if ($name -eq 'freq.js') { "FreqSeq.bind(box, 'shift')" } else { "FreqSeq.bind(box, 'always')" }
    if (-not $src.Contains($mode)) { $bad18 += "$name 未绑定 FreqSeq 助手：$mode" }
    if (-not $src.Contains('<span class="freq-seq-in">')) { $bad18 += "$name rankSeq 未输出 .freq-seq-in 平移层" }
    foreach ($old in @('_seqX', 'applySeqX', 'seqDrag', '_dragJustMoved', '_syncScroll', '_seqSyncRaf')) {
        if ($src.Contains($old)) { $bad18 += "$name 残留旧滚动同步逻辑：$old" }
    }
}
foreach ($need in @('translate3d(', 'freq-seq-dragging', 'setPointerCapture', "st.wheelMode === 'always' || e.shiftKey", 'Math.abs(dx) < 4', 'requestAnimationFrame')) {
    if (-not $freqSeqJs.Contains($need)) { $bad18 += "freq-seq.js 缺少：$need" }
}
if ($freqSeqJs.Contains('scrollLeft')) { $bad18 += 'freq-seq.js 又退回写 scrollLeft（会触发滚动同步/重绘）' }
foreach ($pair in @(@('freq.html', $freqHtml), @('trend.html', $trendHtml))) {
    $name = $pair[0]; $src = $pair[1]
    if (-not $src.Contains('cursor:grab;user-select:none;-webkit-user-select:none') -or -not $src.Contains('.freq-list.freq-seq-dragging .freq-seq{cursor:grabbing}')) { $bad18 += "$name 缺少名次序列抓取光标/拖动中光标样式" }
    if (-not $src.Contains('.freq-seq-in{display:flex;') -or -not $src.Contains('will-change:transform;transform:translate3d(0,0,0)')) { $bad18 += "$name 缺少 .freq-seq-in GPU 平移层样式" }
    if ($src.Contains('.freq-seq::-webkit-scrollbar') -or $src -match '\.freq-seq\{[^}]*overflow-x:auto') { $bad18 += "$name 回归了名次序列原生横向滚动条样式" }
    if (-not $src.Contains('"freq-seq.js"')) { $bad18 += "$name 未加载 freq-seq.js" }
}
if ($freqJs -notmatch "FreqSeq\.bind\(box, 'shift'\)" -or $freqSeqJs -notmatch "st\.wheelMode === 'always' \|\| e\.shiftKey") { $bad18 += 'freq 普通滚轮未被横向滚动劫持（应仅 Shift+滚轮或横向 deltaX）' }
if ($bad18.Count) { $bad18 | ForEach-Object { Fail $_ } } else {
    Pass '高频/趋势页名次序列走共享 freq-seq.js（单偏移 + translate3d，不写 scrollLeft/无 scroll 回声），鼠标/触摸拖动与滚轮全行同步、不误触行聚焦；freq 仅 Shift/横向触控板转横向'
}

Write-Output ""
Section '19. 区间记录单请求与连板预览缓存（13.7.39 加载优化轮起）'
$bad19 = @()
$trendJsChk = Get-Content -LiteralPath "$P\public\trend.js" -Raw
if ($srvChk -notmatch "'/api/records/range'") { $bad19 += 'server.js 缺少 /api/records/range 区间记录路由' }
if ($srvChk -notmatch 'function sendJsonMaybeGzip\(' -or $srvChk -notmatch 'sendJsonMaybeGzip\(req, res, 200') { $bad19 += 'server.js 区间记录响应未走大 JSON gzip 发送' }
if ($srvChk -notmatch 'function captureLimitPreview\(' -or $srvChk -notmatch 'limitPreviewInflight' -or $srvChk -notmatch "body\.reason === 'preview' && !body\.force") { $bad19 += 'server.js 缺少连板预览 3 分钟缓存/并发复用/手动刷新直通' }
if ($srvChk -notmatch 'const recordReadCache = new Map\(\)' -or $srvChk -notmatch 'recordReadCache\.get\(id\)') { $bad19 += 'server.js 缺少按 mtime+size 失效的记录读取缓存' }
if ($freqJsChk -notmatch "'/api/records/range\?limit='" -or $freqJsChk -notmatch 'function compactSeries\(') { $bad19 += 'freq.js 未走 /api/records/range 单请求与 compactSeries' }
if ($freqJsChk -match 'fetchLimitBoards|boardMark\(' -or $freqJsChk -match "/api/limit/capture") { $bad19 += 'freq.js 又残留无用的连板实时抓取/死标签逻辑' }
if ($trendJsChk -notmatch "'/api/records/range\?limit='" -or $trendJsChk -notmatch 'function compactSeries\(') { $bad19 += 'trend.js 未走 /api/records/range 单请求与 compactSeries' }
if ($trendJsChk -match 'Promise\.all\(\[buildLocal\(\), fetchLimitBoards\(\)\]\)' -or $trendJsChk -notmatch 'render\(\); // 先出图，不等实时连板预览' -or $trendJsChk -notmatch 'if \(nextSig !== prevSig') { $bad19 += 'trend.js 又用连板实时抓取阻塞首图，或缺少标签到达后的增量重绘' }
foreach ($pair in @(@('freq.js', $freqJsChk), @('trend.js', $trendJsChk))) {
    if ($pair[1] -notmatch 'function buildLocalLegacy\(lo, hi\)' -or $pair[1] -notmatch 'return buildLocalLegacy\(lo, hi\)') { $bad19 += "$($pair[0]) 缺少旧接口回退路径（Android 本地桥/旧服务兼容）" }
    if ($pair[1] -notmatch 'if \(lo != null && isFinite\(lo\)\)') { $bad19 += "$($pair[0]) 区间参数把 null 当 0 发送（会查出空区间）" }
}
if ($bad19.Count) { $bad19 | ForEach-Object { Fail $_ } } else {
    Pass '高频/排名页单请求拉区间精简行并保留旧接口回退；freq 删除无用连板抓取阻塞；trend 先出图后补标签；服务端预览缓存+并发复用+记录缓存+gzip'
}

Write-Output ""
Section '20. K 线侧栏收起/展开后图表按新宽度重画（13.7.39 侧栏错位修复起）'
$bad20 = @()
if ($kl -notmatch 'function relayoutChart\(\)') { $bad20 += 'shared-kline.js 缺少 relayoutChart 统一重画函数' }
if ($kl -notmatch 'if \(!phone\) relayoutChart\(\);') { $bad20 += 'setSideVisible 切换侧栏后未触发图表重画（收起留白/展开错位会回归）' }
if ($kl -notmatch 'new ResizeObserver\(function \(\) \{ relayoutChart\(\); \}\)' -or $kl -notmatch '\.observe\(dom\.chart\)') { $bad20 += 'shared-kline.js 缺少对 #fkChart 的 ResizeObserver 兜底重画' }
if ($kl -notmatch 'box\.w === LAST_CHART_BOX\.w && box\.h === LAST_CHART_BOX\.h' -or $kl -notmatch 'LAST_CHART_BOX = \{ w: W, h: H \};') { $bad20 += 'shared-kline.js 缺少按上次绘制尺寸去重（会重复重画或漏画）' }
if ($bad20.Count) { $bad20 | ForEach-Object { Fail $_ } } else {
    Pass 'K 线侧栏收起/展开及任意容器宽度变化后按新尺寸重画 SVG（日K/分时、ResizeObserver 兜底、尺寸去重）'
}

Write-Output ""
Section '21. K 线 GPU 平移拖动（13.7.39 推倒重做轮起）'
$bad21 = @()
if ($kl -notmatch 'var PAN_BUF = 40;' -or $kl -notmatch 'var PAN_YLOOK = 12;' -or $kl -notmatch 'var PAN_META = null;') { $bad21 += 'shared-kline.js 缺少左右缓冲/纵轴预读常量' }
if ($kl -notmatch 'function clearChartGraphics\(\)' -or $kl -notmatch "querySelectorAll\('svg, \.fk-pan'\)") { $bad21 += 'shared-kline.js 缺少同时清理固定层 SVG 与平移层的 clearChartGraphics' }
if ($kl -notmatch 'function buildIndLayers\(' -or $kl -match 'function drawIndPanel\(') { $bad21 += 'shared-kline.js 副图未拆分为固定层+平移层（旧 drawIndPanel 应已删除）' }
if ($kl -match 'var drag = null' -or $kl -match 'function pan\(bars\)' -or $kl -match 'bars = dx / drag\.barW' -or $kl -match 'Math\.round\(drag\.start0 - bars\)') { $bad21 += 'shared-kline.js 残留旧的整根跳格 drag/pan 逻辑' }
if ($kl -match "stage\.addEventListener\('touch(start|move|end|cancel)'") { $bad21 += 'shared-kline.js 又绑回 touch* 事件处理拖动（应统一 Pointer Events，避免 draw() 替换 SVG 后丢事件）' }
foreach ($need in @('function applyPanTransform(dx)', 'function flushPan()', 'function finishPan(d)', 'requestAnimationFrame(flushPan)', "dom.panIn.style.transform = 'translate3d('", 'class="fk-pan-in"', 'will-change:transform;transform:translate3d(0,0,0)', 'function endTouchPointer(e, canceled)')) {
    if (-not $kl.Contains($need)) { $bad21 += "shared-kline.js 缺少 GPU 平移/触摸 Pointer 逻辑：$need" }
}
if ($kl -notmatch 'panNeedRebuffer\(want, d\.len\)' -or $kl -notmatch 'fitRange: \[Math\.floor\(want\) - PAN_YLOOK') { $bad21 += 'shared-kline.js 缺少缓冲越界/纵轴越界时的无缝重排' }
if ($kl -notmatch 'var panW = renderLen \* barW;' -or $kl -notmatch 'clipW = c\.panW' -or $kl -notmatch 'width="'' \+ panW\.toFixed\(2\)') { $bad21 += 'shared-kline.js 平移层裁剪未按整条 panW 纵向分面板（按 innerW 裁会把右侧缓冲裁空）' }
if ($kl -notmatch 'Math\.ceil\(renderStart / tickStep\) \* tickStep' -or $kl -notmatch 'text-anchor="middle" fill="'' \+ pal\.dim') { $bad21 += 'shared-kline.js 日期刻度未按全局根号对齐/居中（重排时日期会跳）' }
if ($bad21.Count) { $bad21 | ForEach-Object { Fail $_ } } else {
    Pass 'K 线左右拖动走 GPU translate3d（两侧 40 根缓冲+纵轴 12 根预读、无整根重画），触摸统一 Pointer Events，裁剪/日期刻度在重排时保持连续'
}

Write-Output ""
Section '22. 云端同步提示按去重后小时点判全覆盖（12-22 同步文案修复起）'
$bad22 = @()
$dashChk = Get-Content -LiteralPath "$P\public\dashboard.html" -Raw
$dashPageChk = Get-Content -LiteralPath "$P\public\pages\dashboard.js" -Raw
if ($dashChk -notmatch 'const uniqueTotal = Math\.max\(0, total - dedup\);') { $bad22 += 'dashboard.html 缺少去重后小时点 uniqueTotal 计算' }
if ($dashChk -notmatch 'covered >= uniqueTotal') { $bad22 += 'dashboard.html 全覆盖判定又用原始 cloudTotal 当分母（同小时已有会被误报未同步）' }
if ($dashChk -notmatch 'hourlySkippedByHour') { $bad22 += 'dashboard.html 同步提示未展示 hourlySkippedByHour（会看起来少条）' }
if ($dashChk -match '个小时未同步') { $bad22 += 'dashboard.html 回归“个小时未同步”误导文案' }
if ($dashPageChk -notmatch 'hourlySkippedByHour' -or $dashPageChk -match '个小时未同步') { $bad22 += 'public/pages/dashboard.js 快照未重建（需 node _build-pages.js）' }
if ($bad22.Count) { $bad22 | ForEach-Object { Fail $_ } } else {
    Pass '云端同步提示按去重后小时点判全覆盖，明确展示同小时已有和时点快照同小时跳过，不再误报未同步'
}

Write-Output ""
Section '23. 安装包走 GitHub Release 云端直链（下载页 + 发版脚本）'
$bad23 = @()
$pubScriptChk = Get-Content -LiteralPath "$P\scripts\publish.ps1" -Raw
$upScriptChk = Get-Content -LiteralPath "$P\scripts\upload-apk.ps1" -Raw
if ($pubScriptChk -notmatch 'uploads\.github\.com') { $bad23 += 'publish.ps1 缺少 GitHub Release 资产上传步骤' }
if ($pubScriptChk -notmatch 'releases/latest/download') { $bad23 += 'publish.ps1 未把版本清单的 apk/exe 直链写为 releases/latest/download' }
if ($pubScriptChk -notmatch '云端 GitHub Release 保留安装包') { $bad23 += 'publish.ps1 缺少“云端 GitHub Release 保留安装包”说明' }
if ($pubScriptChk -match '不留安装包|上传网盘') { $bad23 += 'publish.ps1 仍残留旧的“不留安装包/上传网盘”规则' }
if ($upScriptChk -notmatch 'uploads\.github\.com') { $bad23 += 'upload-apk.ps1 缺少 Release 资产上传接口' }
if ($upScriptChk -match '不留安装包|未上传') { $bad23 += 'upload-apk.ps1 仍残留未上传说明' }
foreach ($docRel in @('AGENTS.md', 'README.md', '.agents\release.md')) {
    $dtxt = Get-Content -LiteralPath (Join-Path $P $docRel) -Raw
    if ($dtxt -notmatch 'GitHub Release') { $bad23 += ($docRel + ' 缺少 GitHub Release 下载规则') }
    if ($dtxt -match '云端 GitHub Release 不保留|云端 GitHub Release 不留|上传网盘分发') { $bad23 += ($docRel + ' 仍残留“云端不留安装包/网盘分发”旧规则') }
}
if ((Get-Content -LiteralPath "$P\AGENTS.md" -Raw) -notmatch 'GitHub Release 保留 APK/EXE 安装包|安装包走 GitHub Release 云端直链') { $bad23 += 'AGENTS.md 缺少“安装包走 GitHub Release 云端直链”硬规则' }
foreach ($pg in @('public\download.html', 'docs\download\index.html')) {
    $ptxt = Get-Content -LiteralPath (Join-Path $P $pg) -Raw
    if ($ptxt -notmatch 'releases/latest/download/FuyaoHotLocal\.apk') { $bad23 += "$pg 缺少 APK GitHub Release 直链" }
    if ($ptxt -notmatch 'releases/latest/download/FuyaoHotSetupCN\.exe') { $bad23 += "$pg 缺少 EXE GitHub Release 直链" }
    if ($ptxt -match '网盘分发|联系发布者获取安装包') { $bad23 += "$pg 仍残留网盘分发提示" }
}
foreach ($vg in @('public\version.js', 'docs\download\version.js')) {
    $vtxt = Get-Content -LiteralPath (Join-Path $P $vg) -Raw
    if ($vtxt -notmatch "apk:\s*'https://github\.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal\.apk'") { $bad23 += "$vg 的 apk 字段未指向 GitHub Release 直链" }
    if ($vtxt -notmatch "exe:\s*'https://github\.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN\.exe'") { $bad23 += "$vg 的 exe 字段未指向 GitHub Release 直链" }
}
if ($bad23.Count) { $bad23 | ForEach-Object { Fail $_ } } else {
    Pass '安装包走 GitHub Release 云端直链：发版脚本上传资产、文档规则已改、下载页与 version.js 均有 latest/download 直链'
}

Section '24. Windows 安装包脚本编码（IExpress 弹窗文案不乱码）'
$bad24 = @()
$gbk24 = [Text.Encoding]::GetEncoding(936)
$sedBytes24 = [IO.File]::ReadAllBytes("$P\dist-exe\setup.sed")
$sedTxt24 = $gbk24.GetString($sedBytes24)
if ($sedBytes24.Length -ge 3 -and $sedBytes24[0] -eq 0xEF -and $sedBytes24[1] -eq 0xBB -and $sedBytes24[2] -eq 0xBF) { $bad24 += 'setup.sed 被存成 UTF-8 BOM（IExpress 需 GBK）' }
if ($sedTxt24.IndexOf([char]0xFFFD) -ge 0 -or $sedTxt24 -match '锟斤拷') { $bad24 += 'setup.sed 含替换字符/锟斤拷（安装确认弹窗会乱码）' }
if ($sedTxt24 -notmatch '(?m)^InstallPrompt=即将安装「聚焦」到本机，是否继续？\r?$') { $bad24 += 'setup.sed InstallPrompt 缺失或乱码' }
if ($sedTxt24 -notmatch '(?m)^FriendlyName=聚焦\r?$') { $bad24 += 'setup.sed FriendlyName 缺失或乱码' }
$cmdTxt24 = $gbk24.GetString([IO.File]::ReadAllBytes("$P\dist-exe\install.cmd"))
if ($cmdTxt24 -notmatch '(?m)^chcp 936' -or $cmdTxt24 -notmatch '(?m)^title 聚焦 安装程序\r?$' -or $cmdTxt24 -notmatch '正在安装「聚焦」') { $bad24 += 'install.cmd 必须 GBK 且含 chcp 936 / 可读中文标题与提示' }
foreach ($psRel24 in @('dist-exe\install.ps1', 'dist-exe\uninstall.ps1')) {
    $psBytes24 = [IO.File]::ReadAllBytes((Join-Path $P $psRel24))
    if ($psBytes24.Length -lt 3 -or $psBytes24[0] -ne 0xEF -or $psBytes24[1] -ne 0xBB -or $psBytes24[2] -ne 0xBF) { $bad24 += "$psRel24 缺少 UTF-8 BOM（中文会被误读）" }
    $psTxt24 = [Text.Encoding]::UTF8.GetString($psBytes24)
    if ($psTxt24.IndexOf([char]0xFFFD) -ge 0) { $bad24 += "$psRel24 含替换字符" }
}
if ($bad24.Count) { $bad24 | ForEach-Object { Fail $_ } } else {
    Pass 'Windows 安装包文本编码正确：setup.sed/install.cmd 为 GBK 中文可读，install.ps1/uninstall.ps1 带 UTF-8 BOM'
}

Section '25. 使用说明单源三入口（下载页 / README / App 设置 + Pages）'
$bad25 = @()
$manualPath = "$P\public\manual.html"
if (-not (Test-Path -LiteralPath $manualPath)) {
    $bad25 += '缺少 public\manual.html'
} else {
    $mh = Get-Content -LiteralPath $manualPath -Raw -Encoding UTF8
    foreach ($id in @('before', 'install', 'first-run', 'pages', 'platforms', 'kline', 'settings', 'data', 'faq', 'appendix')) {
        if ($mh -notmatch ('id="' + [regex]::Escape($id) + '"')) { $bad25 += ('manual.html 缺少章节 #' + $id) }
    }
    if ($mh -notmatch 'src="version\.js"') { $bad25 += 'manual.html 未引用 version.js' }
    if ($mh -notmatch 'PC 版和手机端有什么不同' -or $mh -notmatch '完整七页' -or $mh -notmatch '导航只有 24h 首页') { $bad25 += 'manual.html 缺少 PC 版与手机端差异说明' }
    if ($mh -notmatch 'notes-local\.json') { $bad25 += 'manual.html 未写清全新安装笔记页本地模式（notes-local.json）' }
    if ($mh -match '笔记页[^<]{0,40}可插入图片') { $bad25 += 'manual.html 仍在描述本地笔记可插图' }
}
$dl25 = Get-Content -LiteralPath "$P\public\download.html" -Raw -Encoding UTF8
if ($dl25 -notmatch 'href="\.\./manual/"') { $bad25 += '下载页缺少 ../manual/ 使用说明入口' }
$dash25 = Get-Content -LiteralPath "$P\public\dashboard.html" -Raw -Encoding UTF8
if ($dash25 -notmatch '使用说明' -or $dash25 -notmatch "location\.href='manual\.html'") { $bad25 += 'dashboard.html 设置缺少使用说明入口' }
$shs25 = Get-Content -LiteralPath "$P\public\shared-settings.js" -Raw -Encoding UTF8
if ($shs25 -notmatch '使用说明' -or $shs25 -notmatch 'manual\.html') { $bad25 += 'shared-settings.js 设置缺少使用说明入口' }
$rd25 = Get-Content -LiteralPath "$P\README.md" -Raw -Encoding UTF8
if ($rd25 -notmatch '/manual/') { $bad25 += 'README 缺少使用说明链接' }
$srv25 = Get-Content -LiteralPath "$P\server.js" -Raw -Encoding UTF8
if ($srv25 -notmatch "rel === 'manual'") { $bad25 += 'server.js 缺少 /manual/ 路由' }
$dm25 = "$P\docs\manual\index.html"
if (-not (Test-Path -LiteralPath $dm25)) {
    $bad25 += '缺少 docs\manual\index.html（先跑 build-pages.py）'
} elseif ((Get-FileHash -LiteralPath $manualPath -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $dm25 -Algorithm SHA256).Hash) {
    $bad25 += 'docs\manual\index.html 与 public\manual.html 不一致（先跑 build-pages.py）'
}
$dd25 = "$P\docs\download\index.html"
if (-not (Test-Path -LiteralPath $dd25) -or (Get-Content -LiteralPath $dd25 -Raw -Encoding UTF8) -notmatch 'href="\.\./manual/"') {
    $bad25 += 'docs\download\index.html 缺少 ../manual/ 入口（先跑 build-pages.py）'
}
if ($bad25.Count) { $bad25 | ForEach-Object { Fail $_ } } else {
    Pass '使用说明单源：public/manual.html → docs/manual/，下载页 / README / App 设置入口齐全，PC/手机端差异与笔记说明准确'
}

Write-Output ""
Section '26. 全站字号只缩文字不缩外框 + 区块拖拽可缩小/不跳变（12-23 修复起）'
$notesChk = Get-Content -LiteralPath "$P\public\notes.html" -Raw
$themeChk = Get-Content -LiteralPath "$P\public\shared-theme-ui.js" -Raw
$bdChk = Get-Content -LiteralPath "$P\public\block-drag.js" -Raw
$bad26 = @()
$zoomFiles = @("$P\public\shared-theme-ui.js", "$P\public\shared-settings.js") + @(Get-ChildItem -LiteralPath "$P\public" -Filter *.html | ForEach-Object { $_.FullName }) + @(Get-ChildItem -LiteralPath "$P\public\pages" -Filter *.js | ForEach-Object { $_.FullName })
foreach ($zf in $zoomFiles) {
    $rawZ = Get-Content -LiteralPath $zf -Raw
    if ($rawZ -match 'style\.zoom\s*=\s*(String\(|fs\b|t\.fontSize)') { $bad26 += ((Split-Path $zf -Leaf) + ' 仍把字号写成 body.style.zoom（会撑大外框导致整页错位）') }
}
if ($themeChk -notmatch 'function applyFontScale\(fs\)' -or $themeChk -notmatch 'window\.FuyaoApplyFontScale\s*=\s*applyFontScale') { $bad26 += 'shared-theme-ui.js 缺少统一的 font-size 重写入口 applyFontScale' }
if ($themeChk -notmatch 'html\.fn-font-scaling') { $bad26 += 'shared-theme-ui.js 切换字号未禁用过渡（导航条高度未到位时拖拽会锁错高度）' }
if ($bdChk -notmatch 'MIN_ROW_PX\s*=\s*40') { $bad26 += 'block-drag.js 横向分割线最小行高不是 40px（操作区无法缩小）' }
if ($bdChk -notmatch 'MIN_COL_PX\s*=\s*160') { $bad26 += 'block-drag.js 纵向分割线最小列宽不是 160px（侧栏无法缩小）' }
if ($bdChk -notmatch 'data-fn-split-pane') { $bad26 += 'block-drag.js 缺少行 pane 标记，小比例存档重扫后会丢失分组' }
if ($bdChk -notmatch 'lastFontSize' -or $bdChk -notmatch 'releaseRowLocks\(\)') { $bad26 += 'block-drag.js 字号变化时未释放行高度锁（保存比例 + 大字号会溢出外框）' }
if ($notesChk -notmatch '\.panel-head\{[^}]*flex-wrap:wrap') { $bad26 += 'notes.html 列表头部未允许换行（本地/离线标签会压住新建按钮）' }
if ($notesChk -notmatch '\.ph-actions\{[^}]*justify-content:flex-end') { $bad26 += 'notes.html 头部按钮区未右对齐，换行后会贴左' }
if ($bad26.Count) { $bad26 | ForEach-Object { Fail $_ } } else {
    Pass '全站字号走 font-size 重写（无 body zoom）+ 切换瞬间禁过渡；区块拖拽可缩小、存档比例在字号变化/重载后不溢出'
}

Write-Output ""
Write-Output ("check-repo：通过 $script:pass 项，失败 $script:fail 项")
if ($script:fail -gt 0) { exit 1 } else { exit 0 }
