# 13.7.21 版本号统一（public 六个 html 兜底 + sw 缓存 + version.js + AndroidManifest）
$ErrorActionPreference = 'Stop'
$Root = 'E:\AI\DeepSeek\fuyao247'
$OLD = '13.7.20'; $NEW = '13.7.21'; $CODE = '130721'

foreach ($f in @('ai.html', 'dashboard.html', 'freq.html', 'heat.html', 'limit.html', 'trend.html')) {
  $fp = Join-Path (Join-Path $Root 'public') $f
  $t = [IO.File]::ReadAllText($fp, [Text.Encoding]::UTF8)
  $n = $t.Replace("'$OLD'", "'$NEW'")
  if ($n -ne $t) { [IO.File]::WriteAllText($fp, $n, (New-Object Text.UTF8Encoding($false))); "  $f 已更新" }
  else { "  $f 无变化" }
}

$swPath = Join-Path (Join-Path $Root 'public') 'sw.js'
$t = [IO.File]::ReadAllText($swPath, [Text.Encoding]::UTF8)
$t = $t -replace "fuyao-hot-v[0-9.]+(-r\d+)?", "fuyao-hot-v$NEW"
[IO.File]::WriteAllText($swPath, $t, (New-Object Text.UTF8Encoding($false)))
"  sw.js → " + ((Select-String -Path $swPath -Pattern 'const CACHE').Line.Trim())

$mfPath = Join-Path (Join-Path $Root 'android') 'AndroidManifest.xml'
$t = [IO.File]::ReadAllText($mfPath, [Text.Encoding]::UTF8)
$t = $t.Replace("versionName=`"$OLD`"", "versionName=`"$NEW`"")
$t = $t.Replace("versionCode=`"130720`"", "versionCode=`"$CODE`"")
[IO.File]::WriteAllText($mfPath, $t, (New-Object Text.UTF8Encoding($false)))
Select-String -Path $mfPath -Pattern 'versionName|versionCode' | ForEach-Object { "  " + $_.Line.Trim() }