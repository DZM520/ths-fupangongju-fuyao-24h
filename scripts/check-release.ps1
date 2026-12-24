# check-release.ps1 — 发布防漏检查：本地版本、GitHub Release、下载页、固定更新清单
# 用法：
#   pwsh -File scripts\check-release.ps1                 # 立即检查一次（线上 Pages 未生效时最多等 30 秒）
#   pwsh -File scripts\check-release.ps1 -WaitSeconds 240 # 发布脚本自动调用，等 Pages 生效最多 240 秒
#   pwsh -File scripts\check-release.ps1 -LocalOnly       # 只查本地，不联网
param(
    [int]$WaitSeconds = 30,
    [switch]$LocalOnly,
    [string]$FixedUrl = 'https://fuyao-hot-update.github.io/version.js'
)

$ErrorActionPreference = 'Stop'
$P = Split-Path $PSScriptRoot -Parent
$Owner = 'DZM520'
$Repo = 'ths-fupangongju-fuyao-24h'
$DownloadBase = 'https://dzm520.github.io/' + $Repo + '/download/'
$ApiBase = 'https://api.github.com/repos/' + $Owner + '/' + $Repo
$script:failures = New-Object System.Collections.ArrayList

function Pass([string]$msg) { Write-Host ('  [PASS] ' + $msg) }
function Fail([string]$msg) { Write-Host ('  [FAIL] ' + $msg); [void]$script:failures.Add($msg) }
function Warn([string]$msg) { Write-Host ('  [WARN] ' + $msg) }

function Get-Text([string]$url) {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 25
    return [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
}

function Get-TextRetry([string]$url, [int]$tries = 3) {
    $last = $null
    for ($i = 1; $i -le $tries; $i++) {
        try { return Get-Text $url } catch {
            $last = $_
            if ($i -lt $tries) { Start-Sleep -Seconds (2 * $i) }
        }
    }
    throw $last
}

function Get-Field([string]$text, [string]$pattern) {
    $m = [regex]::Match($text, $pattern)
    if ($m.Success) { return $m.Groups[1].Value }
    return ''
}

function Norm-Text([string]$s) {
    return (($s -replace "`r`n", "`n") -replace "`r", "`n").Trim()
}

function Get-StoredToken() {
    try {
        $sig = @'
using System;
using System.Runtime.InteropServices;
public class ReleaseCheckCred {
  [DllImport("advapi32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern bool CredRead(string target, int type, int reservedFlag, out IntPtr credentialPtr);
  [DllImport("advapi32.dll", SetLastError=true)]
  public static extern bool CredFree(IntPtr cred);
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  public struct CREDENTIAL {
    public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public int CredentialBlobSize; public IntPtr CredentialBlob;
    public int Persist; public int AttributeCount; public IntPtr Attributes;
    public string TargetAlias; public string UserName;
  }
  public static string GetPassword(string target) {
    IntPtr p;
    if (!CredRead(target, 1, 0, out p)) return null;
    CREDENTIAL c = (CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));
    string pw = Marshal.PtrToStringUni(c.CredentialBlob, c.CredentialBlobSize / 2);
    CredFree(p);
    return pw;
  }
}
'@
        if (-not ('ReleaseCheckCred' -as [type])) { Add-Type -TypeDefinition $sig -ErrorAction SilentlyContinue }
        return [ReleaseCheckCred]::GetPassword('git:https://github.com')
    } catch { return '' }
}

# ---------- 1. 本地清单与版本一致性 ----------
Write-Host '== 1/4 本地版本与更新日志'
$vjsPath = Join-Path $P 'public\version.js'
if (-not (Test-Path -LiteralPath $vjsPath)) {
    Fail ('找不到 ' + $vjsPath)
    exit 1
}
$vjsText = [IO.File]::ReadAllText($vjsPath, [Text.Encoding]::UTF8)
$ver = Get-Field $vjsText "version\s*:\s*'([0-9.]+)'"
if (-not $ver) {
    Fail 'public\version.js 读不到 version'
    exit 1
}

$cv = & pwsh -NoProfile -File (Join-Path $P 'scripts\check-version.ps1') 2>&1
if ($LASTEXITCODE -ne 0) {
    Fail '本地版本号不一致（check-version.ps1 未通过）'
    $cv | ForEach-Object { Write-Host ('    ' + $_) }
} else {
    Pass ('本地版本号五处同源：v' + $ver)
}

$apk = Get-Field $vjsText "apk\s*:\s*'([^']*)'"
$exe = Get-Field $vjsText "exe\s*:\s*'([^']*)'"
$url = Get-Field $vjsText "url\s*:\s*'([^']*)'"
$apkSha = Get-Field $vjsText "apkSha\s*:\s*'([^']*)'"
$exeSha = Get-Field $vjsText "exeSha\s*:\s*'([^']*)'"
if ($apkSha -notmatch '^[0-9a-f]{64}$') { Fail 'public\version.js 的 apkSha 缺失或格式不对' } else { Pass 'apkSha 已写入' }
if ($exeSha -notmatch '^[0-9a-f]{64}$') { Fail 'public\version.js 的 exeSha 缺失或格式不对' } else { Pass 'exeSha 已写入' }

$localChangesM = [regex]::Match($vjsText, "(?s)changes\s*:\s*\[.*?\]")
if (-not $localChangesM.Success -or $localChangesM.Value -notmatch "'[^']+'") {
    Fail 'public\version.js 缺少 changes 更新日志'
} else {
    Pass 'public\version.js 含 changes 更新日志'
}

$localDocsVer = Join-Path $P 'docs\download\version.js'
if (-not (Test-Path -LiteralPath $localDocsVer)) {
    Fail '缺少 docs\download\version.js'
} else {
    $dv = [IO.File]::ReadAllText($localDocsVer, [Text.Encoding]::UTF8)
    if ((Get-Field $dv "version\s*:\s*'([0-9.]+)'") -eq $ver -and $dv -match 'changes\s*:\s*\[') {
        Pass ('docs\download\version.js 与当前版本 v' + $ver + ' 一致')
    } else {
        Fail 'docs\download\version.js 版本或 changes 未同步'
    }
}

$localDlHtml = Join-Path $P 'docs\download\index.html'
$pubDlHtml = Join-Path $P 'public\download.html'
if ((Test-Path -LiteralPath $pubDlHtml) -and ([IO.File]::ReadAllText($pubDlHtml, [Text.Encoding]::UTF8) -match 'id="changelogCard"')) {
    if (-not (Test-Path -LiteralPath $localDlHtml) -or ([IO.File]::ReadAllText($localDlHtml, [Text.Encoding]::UTF8) -notmatch 'id="changelogCard"')) {
        Fail 'docs\download\index.html 缺少更新日志卡片（public\download.html 已改但 docs 未同步）'
    } else {
        Pass 'docs\download\index.html 含更新日志卡片'
    }
}

if ($LocalOnly) {
    Write-Host ''
    if ($script:failures.Count -gt 0) {
        Write-Host ('✗ 本地发布检查未通过（' + $script:failures.Count + ' 项失败）')
        exit 1
    }
    Write-Host ('✓ 本地发布检查通过（v' + $ver + '）')
    exit 0
}

# ---------- 2. GitHub Release ----------
Write-Host ''
Write-Host '== 2/4 GitHub Release'
$tok = Get-StoredToken
$headers = @{ 'User-Agent' = 'fuyao-release-check'; 'Accept' = 'application/vnd.github+json' }
if ($tok) { $headers['Authorization'] = 'Bearer ' + $tok }

$rel = $null
try {
    for ($i = 1; $i -le 3; $i++) {
        try { $rel = Invoke-RestMethod -Uri ($ApiBase + '/releases/latest') -Headers $headers -TimeoutSec 30; break }
        catch { if ($i -eq 3) { throw }; Start-Sleep -Seconds (2 * $i) }
    }
} catch {
    Fail ('读取最新 Release 失败：' + $_.Exception.Message)
}
if ($rel) {
    $tag = 'v' + $ver
    if ($rel.tag_name -ne $tag) {
        Fail ('最新 Release 是 ' + $rel.tag_name + '，当前版本应为 ' + $tag + '（漏发版或未设为 latest）')
    } else {
        Pass ('最新 Release 为 ' + $tag)
    }
    if ($rel.draft -or $rel.prerelease) {
        Fail '最新 Release 是 draft 或 prerelease'
    } else {
        Pass 'Release 已正式发布'
    }
    $assetMap = @{}
    foreach ($a in @($rel.assets)) { if ($a -and $a.name) { $assetMap[$a.name] = $a } }
    $assetPairs = @(
        @{ name = 'FuyaoHotLocal.apk'; sha = $apkSha },
        @{ name = 'FuyaoHotSetupCN.exe'; sha = $exeSha }
    )
    foreach ($ap in $assetPairs) {
        $a = $assetMap[$ap.name]
        if (-not $a) { Fail ('Release 缺少安装包：' + $ap.name); continue }
        if ($a.digest) {
            $dig = ($a.digest -replace '^sha256:', '').ToLower()
            if ($ap.sha -and $dig -ne $ap.sha) {
                Fail ($ap.name + ' 云端 SHA256 与 public\version.js 不一致')
            } else {
                Pass ($ap.name + ' size=' + $a.size + ' B，SHA256 一致')
            }
        } else {
            Warn ($ap.name + ' 云端没有 digest，跳过 SHA256 校验（size=' + $a.size + ' B）')
        }
    }
}

# ---------- 3. 线上下载页 + 固定更新清单（轮询等待 Pages 生效） ----------
Write-Host ''
Write-Host '== 3/4 下载页与固定更新清单'
$localNorm = Norm-Text $vjsText
$localChanges = if ($localChangesM.Success) { Norm-Text $localChangesM.Value } else { '' }
$pubHasChangelog = (Test-Path -LiteralPath $pubDlHtml) -and ([IO.File]::ReadAllText($pubDlHtml, [Text.Encoding]::UTF8) -match 'id="changelogCard"')

function Test-OnlineOnce {
    $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $r = @{ mainOk = $true; mainErrs = @(); pageOk = $true; pageErrs = @(); fixedOk = $true; fixedErrs = @() }

    # 3a) 主仓下载页 version.js
    try {
        $mt = Get-TextRetry ($DownloadBase + 'version.js?t=' + $stamp) 2
        $mv = Get-Field $mt "version\s*:\s*'([0-9.]+)'"
        if ($mv -ne $ver) { $r.mainOk = $false; $r.mainErrs += ('主仓下载页 version.js 返回 ' + $(if ($mv) { $mv } else { '空' }) + '，应为 ' + $ver) }
        if ($apk -and ((Get-Field $mt "apk\s*:\s*'([^']*)'") -ne $apk)) { $r.mainOk = $false; $r.mainErrs += '主仓下载页 version.js 的 apk 地址与本地不一致' }
        if ($exe -and ((Get-Field $mt "exe\s*:\s*'([^']*)'") -ne $exe)) { $r.mainOk = $false; $r.mainErrs += '主仓下载页 version.js 的 exe 地址与本地不一致' }
        if ($url -and ((Get-Field $mt "url\s*:\s*'([^']*)'") -ne $url)) { $r.mainOk = $false; $r.mainErrs += '主仓下载页 version.js 的 url 与本地不一致' }
        if ($localChanges) {
            $mc = [regex]::Match($mt, "(?s)changes\s*:\s*\[.*?\]")
            if (-not $mc.Success -or (Norm-Text $mc.Value) -ne $localChanges) { $r.mainOk = $false; $r.mainErrs += '主仓下载页 version.js 的 changes 与本地不一致' }
        }
    } catch {
        $r.mainOk = $false; $r.mainErrs += ('主仓下载页 version.js 读取失败：' + $_.Exception.Message)
    }

    # 3b) 主仓下载页 HTML（更新日志卡片 + 静态版本号）
    try {
        $ht = Get-TextRetry ($DownloadBase + '?t=' + $stamp) 2
        if ($pubHasChangelog -and $ht -notmatch 'id="changelogCard"') { $r.pageOk = $false; $r.pageErrs += '主仓下载页 HTML 缺少更新日志卡片（docs/download/index.html 未推送）' }
        if ($ht -notmatch ('v' + [regex]::Escape($ver))) { $r.pageOk = $false; $r.pageErrs += ('主仓下载页 HTML 静态版本号未到 v' + $ver) }
    } catch {
        $r.pageOk = $false; $r.pageErrs += ('主仓下载页 HTML 读取失败：' + $_.Exception.Message)
    }

    # 3c) 固定组织仓库 version.js（漏改它 = 客户端检测不到新版）
    try {
        $ft = Get-TextRetry ($FixedUrl + '?t=' + $stamp) 2
        $fv = Get-Field $ft "version\s*:\s*'([0-9.]+)'"
        if ((Norm-Text $ft) -ne $localNorm) {
            $r.fixedOk = $false
            $r.fixedErrs += ('固定更新清单 version.js 与本地不一致（线上 ' + $(if ($fv) { $fv } else { '无法解析' }) + '，应为 ' + $ver + '；漏改 fuyao-hot-update.github.io/version.js）')
        }
    } catch {
        $r.fixedOk = $false; $r.fixedErrs += ('固定更新清单读取失败：' + $_.Exception.Message)
    }
    return $r
}

$state = $null
$wait = [Math]::Max(0, $WaitSeconds)
$deadline = (Get-Date).AddSeconds($wait)
$attempt = 0
while ($true) {
    $attempt++
    $state = Test-OnlineOnce
    $allOk = $state.mainOk -and $state.pageOk -and $state.fixedOk
    if ($allOk -or (Get-Date) -ge $deadline) { break }
    if ($attempt -eq 1) { Write-Host ('  线上尚未生效，最多等待 ' + $wait + ' 秒…') }
    Start-Sleep -Seconds 5
}

if ($state.mainOk) { Pass '主仓下载页 version.js 为当前版本且字段/更新日志一致' } else { $state.mainErrs | ForEach-Object { Fail $_ } }
if ($state.pageOk) { Pass '主仓下载页 HTML 含更新日志卡片且静态版本号正确' } else { $state.pageErrs | ForEach-Object { Fail $_ } }
if ($state.fixedOk) { Pass ('固定更新清单 version.js 与本地逐字一致（v' + $ver + '）') } else { $state.fixedErrs | ForEach-Object { Fail $_ } }

# ---------- 4. 本机服务（可选） ----------
Write-Host ''
Write-Host '== 4/4 本机服务（可选）'
try {
    $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $lt = Get-TextRetry ('http://127.0.0.1:8790/version.js?t=' + $stamp) 1
    $lv = Get-Field $lt "version\s*:\s*'([0-9.]+)'"
    if ($lv -eq $ver) { Pass ('本机 8790 version.js 为 v' + $ver) }
    else { Warn ('本机 8790 version.js 为 ' + $(if ($lv) { $lv } else { '空' }) + '，不是 v' + $ver + '（可运行 scripts\sync-app.ps1 -Restart）') }
} catch {
    Warn '本机 8790 不可用，跳过（不影响发版检查）'
}

Write-Host ''
if ($script:failures.Count -gt 0) {
    Write-Host ('✗ 发布检查未通过（' + $script:failures.Count + ' 项失败）：')
    $script:failures | ForEach-Object { Write-Host ('  - ' + $_) }
    exit 1
}
Write-Host ('✓ 发布检查全部通过（v' + $ver + '）')
exit 0