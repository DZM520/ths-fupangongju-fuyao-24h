# 一键重建 Windows 安装包 + 回写版本信息
#   pwsh -File dist-exe\build-setup.ps1
#   pwsh -File dist-exe\build-setup.ps1 -Name FuyaoHotSetup-v1380.exe
#   pwsh -File dist-exe\build-setup.ps1 -NoVersionWrite     # 只打包，不改 version.js
#
# 做的事：
#   1 壳产物 → payload
#   2 public / lib / runtime / server.js → payload
#   3 重打 payload.zip
#   4 生成 sed（TargetName 指向本次产物）
#   5 iexpress 打包
#   6 算 SHA256 + 大小 → 回写 public\version.js（exeSha / exeSize / date）
param(
    [string]$Name = '',
    [switch]$NoVersionWrite,
    [switch]$SkipShell
)

$ErrorActionPreference = 'Stop'
$P = 'E:\AI\FuyaoHot\fuyao247'
$d = Join-Path $P 'dist-exe'
$payload = Join-Path $d 'payload'
if (-not (Test-Path -LiteralPath $payload)) { New-Item -ItemType Directory -Path $payload -Force | Out-Null }
$shell = Join-Path $P 'desktop\build'

# 版本号以 public\version.js 为唯一来源
$vjsPath = Join-Path $P 'public\version.js'
$vjs = Get-Content -LiteralPath $vjsPath -Raw -Encoding UTF8
$ver = if ($vjs -match "version\s*:\s*'([0-9.]+)'") { $Matches[1] } else { throw 'version.js 里读不到 version' }
if (-not $Name) { $Name = ('FuyaoHotSetup-v' + ($ver -replace '\.', '') + '-shell.exe') }
$target = Join-Path $d $Name
Write-Host ('== 版本 ' + $ver + ' → ' + $Name)

# 1/6 壳产物
if (-not $SkipShell) {
    Write-Host '== 1/6 壳产物 → payload'
    $files = @('FuyaoHot.exe', 'FuyaoHot.exe.config', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll')
    foreach ($f in $files) {
        $src = Join-Path $shell $f
        if (-not (Test-Path -LiteralPath $src)) { throw ('缺少 ' + $src + '，先跑 desktop\build.ps1') }
        Copy-Item -LiteralPath $src -Destination $payload -Force
    }
    Write-Host ('   + ' + $files.Count + ' 个文件')
} else {
    Write-Host '== 1/6 跳过壳（-SkipShell）'
}

# 2/6 前端与后端
Write-Host '== 2/6 同步 public / lib / runtime / server.js'
& robocopy (Join-Path $P 'public') (Join-Path $payload 'public') /MIR /XF *.apk *.exe *.zip /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw '同步 public 失败' }
& robocopy (Join-Path $P 'lib') (Join-Path $payload 'lib') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw '同步 lib 失败' }
& robocopy (Join-Path $P 'runtime') (Join-Path $payload 'runtime') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw '同步 runtime 失败' }
Copy-Item -LiteralPath (Join-Path $P 'server.js') -Destination (Join-Path $payload 'server.js') -Force
Copy-Item -LiteralPath (Join-Path $P 'supervisor.ps1') -Destination (Join-Path $payload 'supervisor.ps1') -Force
Write-Host '   + public / lib / runtime / server.js / supervisor.ps1'

# 3/6 载荷压缩
Write-Host '== 3/6 重打 payload.zip'
$zip = Join-Path $d 'payload.zip'
if (Test-Path -LiteralPath $zip) { Copy-Item -LiteralPath $zip -Destination ($zip + '.bak') -Force }
$py = Join-Path $P 'scripts\_zip_payload.py'
$usedPy = $false
if (Test-Path -LiteralPath $py) {
    $pyExe = Get-Command python -ErrorAction SilentlyContinue
    if ($pyExe) {
        $before = if (Test-Path -LiteralPath $zip) { (Get-Item $zip).LastWriteTime } else { [datetime]::MinValue }
        & python $py | Out-Null
        if ((Test-Path -LiteralPath $zip) -and (Get-Item $zip).LastWriteTime -gt $before) { $usedPy = $true }
    }
}
if (-not $usedPy) {
    if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
    Compress-Archive -Path (Join-Path $payload '*') -DestinationPath $zip -CompressionLevel Optimal -Force
}
Write-Host ('   payload.zip = ' + [math]::Round((Get-Item $zip).Length / 1MB, 2) + ' MB')

# 4/6 sed
Write-Host '== 4/6 生成 sed'
$enc = [Text.Encoding]::GetEncoding(936)
$sed = [IO.File]::ReadAllText((Join-Path $d 'setup.sed'), $enc)
# setup.sed 必须保持 GBK 可读中文；被存成 UTF-8/替换字符时 IExpress 安装确认弹窗会显示“锟斤拷”
if ($sed.IndexOf([char]0xFFFD) -ge 0 -or $sed -match '锟斤拷' -or $sed -notmatch '(?m)^InstallPrompt=[^\r\n]+' -or $sed -notmatch '(?m)^FriendlyName=[^\r\n]+') {
    throw 'setup.sed 编码损坏：必须是 GBK 且 InstallPrompt/FriendlyName 中文可读（检测到替换字符或锟斤拷）；请从 git 恢复 dist-exe\setup.sed 后重试'
}
$sed = $sed -replace '(?m)^TargetName=E:.*$', ('TargetName=' + $target)
$sourceDir = $d.TrimEnd('\') + '\'
$sed = $sed -replace '(?m)^SourceFiles0=.*$', ('SourceFiles0=' + $sourceDir)
$sedPath = Join-Path $d 'setup-build.sed'
[IO.File]::WriteAllText($sedPath, $sed, $enc)
Write-Host ('   ' + $sedPath)

# 5/6 iexpress
Write-Host '== 5/6 iexpress 打包'
if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force }
$ie = Join-Path $env:WINDIR 'System32\iexpress.exe'
Start-Process -FilePath $ie -ArgumentList '/N', '/Q', $sedPath -Wait
$deadline = (Get-Date).AddSeconds(120)
while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $target) {
        $s1 = (Get-Item $target).Length
        Start-Sleep -Seconds 2
        if ((Get-Item $target).Length -eq $s1) { break }
    }
    Start-Sleep -Seconds 1
}
if (-not (Test-Path -LiteralPath $target)) { throw 'iexpress 未生成产物' }
$sizeMb = [math]::Round((Get-Item $target).Length / 1MB, 1)
Write-Host ('   生成 ' + $target + '  ' + $sizeMb + ' MB')

# 5.5/6 给安装包写入应用图标（IExpress 默认图标 → public\favicon.ico）
$iconPy = Join-Path $P '_set_exe_icon.py'
$icoFile = Join-Path $P 'public\favicon.ico'
if ((Test-Path -LiteralPath $iconPy) -and (Test-Path -LiteralPath $icoFile)) {
    $pyCmd = $null
    $pyLaunch = 'C:\Users\m\AppData\Local\Programs\Python\Launcher\py.exe'
    if (Test-Path -LiteralPath $pyLaunch) { $pyCmd = $pyLaunch }
    else { $g = Get-Command python -ErrorAction SilentlyContinue; if ($g) { $pyCmd = $g.Source } }
    if ($pyCmd) {
        & $pyCmd $iconPy $target $icoFile
        if ($LASTEXITCODE -ne 0) { throw '写入安装包图标失败' }
    } else {
        Write-Host '   [跳过] 未找到 Python，安装包保持默认图标'
    }
}

# 6/6 回写版本信息
$sha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLower()
if (-not $NoVersionWrite) {
    Write-Host '== 6/6 回写 version.js'
    $today = Get-Date -Format 'yyyy-MM-dd'
    $vjs = $vjs -replace "exeSha:\s*'[^']*'", ("exeSha: '" + $sha + "'")
    $vjs = $vjs -replace "exeSize:\s*'[^']*'", ("exeSize: '" + $sizeMb + " MB'")
    $vjs = $vjs -replace "date:\s*'[^']*'", ("date: '" + $today + "'")
    Set-Content -LiteralPath $vjsPath -Value $vjs -Encoding UTF8 -NoNewline
    Write-Host ('   exeSha  = ' + $sha)
    Write-Host ('   exeSize = ' + $sizeMb + ' MB')
    Write-Host ('   date    = ' + $today)
    # 补进 payload，供下次打包使用（不影响本次 exe 的 SHA）
    Copy-Item -LiteralPath $vjsPath -Destination (Join-Path $payload 'public\version.js') -Force
}

Write-Host ''
Write-Host '完成。发布清单：'
Write-Host ('   安装包  ' + $target)
Write-Host ('   大小    ' + $sizeMb + ' MB')
Write-Host ('   SHA256  ' + $sha)
