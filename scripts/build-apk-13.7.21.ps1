# 13.7.21 打安卓包：同步 public → assets\www，立刻裁剪到只剩 24h，再编译
$ErrorActionPreference = 'Stop'
$SRC = 'E:\AI\DeepSeek\fuyao247\public'
$DST = 'E:\AI\fuyao-build\app\assets\www'

Write-Host '[sync] robocopy /MIR'
& robocopy $SRC $DST /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy 失败 $LASTEXITCODE" }

Write-Host '[prune] 删除安卓不用的页面与脚本'
$drop = @('trend.html', 'freq.html', 'lianban.html', 'limit.html', 'notes.html',
          'trend.js', 'freq.js', 'limit-web.js')
foreach ($f in $drop) {
  $p = Join-Path $DST $f
  if (Test-Path $p) { Remove-Item $p -Force; Write-Host "  - $f" }
}
foreach ($d in @('pages')) {
  $p = Join-Path $DST $d
  if (Test-Path $p) { Remove-Item $p -Recurse -Force; Write-Host "  - $d/" }
}

Write-Host '[verify] 包内残留'
$html = (Get-ChildItem $DST -Filter *.html | Select-Object -ExpandProperty Name) -join ', '
Write-Host "  html: $html"
foreach ($f in $drop) { if (Test-Path (Join-Path $DST $f)) { throw "残留：$f" } }
if (Test-Path (Join-Path $DST 'pages')) { throw '残留：pages/' }
Write-Host "  大小: $([math]::Round((Get-ChildItem $DST -Recurse -File | Measure-Object Length -Sum).Sum/1MB,2)) MB"

Write-Host '[build] build-local.ps1'
& pwsh -NoProfile -File 'E:\AI\DeepSeek\fuyao247\android\build-local.ps1'