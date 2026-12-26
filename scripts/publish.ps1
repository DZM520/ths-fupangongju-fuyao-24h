# 一键发版收尾：打包 → 回写版本 → 同步本机 → 更新线上版本清单 → 上传 GitHub Release 安装包
#   pwsh -File scripts\publish.ps1
#   pwsh -File scripts\publish.ps1 -SkipBuild        # 用现成安装包
#   pwsh -File scripts\publish.ps1 -SkipSync         # 不动本机安装目录
# 按约定：云端 GitHub Release 保留 APK/EXE 安装包，下载页直链 releases/latest/download。云端 GitHub Release 保留安装包。
#
# 需要：Windows 凭据管理器里已存 git:https://github.com（存 huuohuo 的 PAT/OAuth token）
param(
    [string]$Name = '',
    [switch]$SkipBuild,
    [switch]$SkipSync,
    [switch]$SkipRelease,
    [switch]$SkipPage
)

$ErrorActionPreference = 'Stop'
$P = 'E:\AI\FuyaoHot\fuyao247'
$d = Join-Path $P 'dist-exe'
$vjsPath = Join-Path $P 'public\version.js'
$Owner = 'huuohuo'
$Repo = 'fuyao-hot'
$api = ('https://api.github.com/repos/' + $Owner + '/' + $Repo)

function Step([string]$m) { Write-Host ''; Write-Host ('=== ' + $m) }
function Put-WithRetry([string]$url, [hashtable]$h, [string]$json) {
    for ($i = 1; $i -le 5; $i++) {
        try {
            return Invoke-RestMethod -Uri $url -Method Put -Headers $h -Body $json -ContentType 'application/json' -TimeoutSec 90
        } catch {
            Write-Host ("  第 $i 次写入失败：" + $_.Exception.Message)
            if ($i -eq 5) { throw }
            Start-Sleep -Seconds (2 * $i)
        }
    }
}

# ---------- 1. 打包 ----------
if (-not $SkipBuild) {
    Step '1/5 打包安装包'
    $args = @('-NoProfile', '-File', (Join-Path $d 'build-setup.ps1'))
    if ($Name) { $args += @('-Name', $Name) }
    & pwsh @args
    if ($LASTEXITCODE -ne 0) { throw '打包失败' }
} else {
    Step '1/5 跳过打包'
}

# ---------- 读版本信息 ----------
$vjs = Get-Content -LiteralPath $vjsPath -Raw -Encoding UTF8
$ver = if ($vjs -match "version\s*:\s*'([0-9.]+)'") { $Matches[1] } else { throw '读不到版本号' }
$exeSha = if ($vjs -match "exeSha:\s*'([0-9a-f]+)'") { $Matches[1] } else { '' }
$exeSize = if ($vjs -match "exeSize:\s*'([^']+)'") { $Matches[1] } else { '' }
$apkSha = if ($vjs -match "apkSha:\s*'([0-9a-f]+)'") { $Matches[1] } else { '' }
$apkSize = if ($vjs -match "apkSize:\s*'([^']+)'") { $Matches[1] } else { '' }
$notesTxt = if ($vjs -match "notes\s*:\s*'([^']*)'") { $Matches[1] } else { '' }
$changeItems = @()
if ($vjs -match "(?s)changes\s*:\s*\[(.*?)\]") {
    foreach ($cm in [regex]::Matches($Matches[1], "'([^']*)'")) { $changeItems += $cm.Groups[1].Value }
}
if (-not $Name) { $Name = ('FuyaoHotSetup-v' + ($ver -replace '\.', '') + '-shell.exe') }
$exePath = Join-Path $d $Name
if (-not (Test-Path -LiteralPath $exePath)) { throw ('找不到安装包 ' + $exePath) }
if (-not $exeSha) { $exeSha = (Get-FileHash -LiteralPath $exePath -Algorithm SHA256).Hash.ToLower() }
if (-not $exeSize) { $exeSize = ([math]::Round((Get-Item $exePath).Length / 1MB, 1).ToString() + ' MB') }
Write-Host ('版本 ' + $ver + ' / ' + $exeSize + ' / ' + $exeSha)

# ---------- 2. 同步本机安装目录 ----------
if (-not $SkipSync) {
    Step '2/5 同步到本机安装目录'
    & pwsh -NoProfile -File (Join-Path $P 'scripts\sync-app.ps1') -Restart
} else {
    Step '2/5 跳过本机同步'
}

# ---------- 3. 读 GitHub token ----------
Step '3/5 读取 GitHub 凭据'
$sig = @'
using System;
using System.Runtime.InteropServices;
public class CredReader2 {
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
    string pw = Marshal.PtrToStringUni(c.CredentialBlob, c.CredentialBlobSize/2);
    CredFree(p);
    return pw;
  }
}
'@
Add-Type -TypeDefinition $sig -ErrorAction SilentlyContinue
$tok = [CredReader2]::GetPassword('git:https://github.com')
if (-not $tok) { throw '凭据管理器里没有 git:https://github.com，无法自动发布' }
$headers = @{ Authorization = ('token ' + $tok); 'User-Agent' = 'fuyao-publish' }
Write-Host 'token 已读取'

# ---------- 4. 更新线上 docs/download/version.js + index.html ----------
if (-not $SkipPage) {
    Step '4/5 更新线上文件（GitHub Pages）'
    $api = ('https://api.github.com/repos/' + $Owner + '/' + $Repo)

    # 4a) version.js
    $vj = Invoke-RestMethod ($api + '/contents/docs/download/version.js?ref=main') -Headers $headers -TimeoutSec 30
    $oldText = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($vj.content -replace '\s', '')))
    $newText = $oldText
    $newText = $newText -replace "version:\s*'[^']*'", ("version: '" + $ver + "'")
    $newText = $newText -replace "date:\s*'[^']*'", ("date: '" + (Get-Date -Format 'yyyy-MM-dd') + "'")
    $newText = $newText -replace "exeSha:\s*'[^']*'", ("exeSha: '" + $exeSha + "'")
    if ($apkSha) { $newText = $newText -replace "apkSha:\s*'[0-9a-f]+'", ("apkSha: '" + $apkSha + "'") }
    if ($apkSize) { $newText = $newText -replace "apkSize:\s*'[^']*'", ("apkSize: '" + $apkSize + "'") }
    # notes 必须跟着本机 public\version.js 走，否则线上永远停在上一版的说明文字
    $notesTxt = ''
    if ($vjs -match "notes\s*:\s*'([^']*)'") { $notesTxt = $Matches[1] }
    if ($notesTxt) { $newText = $newText -replace "notes:\s*'[^']*'", ("notes: '" + $notesTxt + "'") }
    # 更新日志（changes 数组）也跟随本机清单；旧线上文件没有该字段时插到 notes 后面
    $changeBlock = ''
    if ($vjs -match "(?s)changes\s*:\s*\[.*?\]") {
        $changeBlock = $Matches[0]
        if ($newText -match "(?s)changes\s*:\s*\[.*?\]") {
            $newText = [regex]::Replace($newText, "(?s)changes\s*:\s*\[.*?\]", [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $changeBlock })
        } elseif ($newText -match "(notes:\s*'[^']*',?)") {
            $newText = [regex]::Replace($newText, "(notes:\s*'[^']*',?)", [System.Text.RegularExpressions.MatchEvaluator]{ param($m) ($m.Value.TrimEnd(',') + ",`n  " + $changeBlock + ',') })
        }
    }
    $dlBase = 'https://github.com/' + $Owner + '/' + $Repo + '/releases/latest/download/'
    $newText = $newText -replace "apk:\s*'[^']*'", ("apk: '" + $dlBase + "FuyaoHotLocal.apk'")
    $newText = $newText -replace "exe:\s*'[^']*'", ("exe: '" + $dlBase + "FuyaoHotSetupCN.exe'")
    $newText = $newText -replace "url:\s*'[^']*'", ("url: 'https://" + $Owner + ".github.io/" + $Repo + "/download/'")
    if ($newText -match "exeSize:") {
        $newText = $newText -replace "exeSize:\s*'[^']*'", ("exeSize: '" + $exeSize + "'")
    } else {
        $newText = $newText -replace "(exeSha:\s*'[^']*')", ("`$1,`n  exeSize: '" + $exeSize + "'")
    }
    if ($newText -eq $oldText) {
        Write-Host ('   version.js 已是 ' + $ver + '，无需改动')
    } else {
        $body = @{
            message = ('chore(download): 版本清单更新到 ' + $ver)
            content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($newText))
            sha = $vj.sha
            branch = 'main'
        } | ConvertTo-Json -Compress
        Put-WithRetry ($api + '/contents/docs/download/version.js') $headers $body | Out-Null
        Write-Host ('   version.js → ' + $ver + ' / ' + $exeSize)
    }

    # 4b) index.html 里的静态版本号与大小（失败不阻塞，线上 JS 会覆盖版本号）
    try {
        $ix = Invoke-RestMethod ($api + '/contents/docs/download/index.html?ref=main') -Headers $headers -TimeoutSec 30
        $ih = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($ix.content -replace '\s', '')))
        $ih2 = $ih -replace 'v1[0-9]+\.[0-9]+\.[0-9]+', ('v' + $ver)
        $ih2 = $ih2 -replace '(\./icon-512\.png)(\?v=[0-9.]+)?', ('$1?v=' + $ver)
        $ih2 = $ih2 -replace '(<link rel="icon")[^>]*>', ('<link rel="icon" type="image/png" href="./icon-512.png?v=' + $ver + '">')
        if ($ih2 -notmatch 'rel="apple-touch-icon"') {
            $ih2 = $ih2 -replace '(<link rel="icon"[^>]*>)', ("`$1`n<link rel=`"apple-touch-icon`" href=`"./icon-512.png?v=" + $ver + "`">")
        }
        $ih2 = $ih2 -replace '(<span>大小 <b id=\"exeSize\">)[^<]*(</b></span>)', ('${1}约 ' + $exeSize + '${2}')
        if ($apkSize) {
            $ih2 = $ih2 -replace '(<span>大小 <b id=\"apkSize\">)[^<]*(</b></span>)', ('${1}约 ' + $apkSize + '${2}')
        }
        $ih2 = $ih2 -replace ('id="exeSha"[^>]*>[0-9a-f]{64}'), ('id="exeSha" style="word-break:break-all">' + $exeSha)
        if ($ih2 -ne $ih) {
            $body2 = @{
                message = ('chore(download): 下载页静态值同步到 ' + $ver)
                content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($ih2))
                sha = $ix.sha
                branch = 'main'
            } | ConvertTo-Json -Compress
            Put-WithRetry ($api + '/contents/docs/download/index.html') $headers $body2 | Out-Null
            Write-Host '   index.html 已同步'
        } else {
            Write-Host '   index.html 无需改动'
        }
    } catch {
        Write-Host ('   index.html 同步跳过：' + $_.Exception.Message)
    }

    # 4c) 下载页与站点图标（favicon/icon-192/icon-512/apple-touch）：之前只推 version/index，图标一直停在旧版
    $iconFiles = @(
        @{ local = 'docs\download\favicon.ico'; remote = 'docs/download/favicon.ico'; msg = 'chore(download): 同步下载页图标 favicon' },
        @{ local = 'docs\download\icon-192.png'; remote = 'docs/download/icon-192.png'; msg = 'chore(download): 同步下载页图标 192' },
        @{ local = 'docs\download\icon-512.png'; remote = 'docs/download/icon-512.png'; msg = 'chore(download): 同步下载页图标 512' },
        @{ local = 'docs\favicon.ico'; remote = 'docs/favicon.ico'; msg = 'chore(site): 同步站点图标 favicon' },
        @{ local = 'docs\icon-192.png'; remote = 'docs/icon-192.png'; msg = 'chore(site): 同步站点图标 192' },
        @{ local = 'docs\icon-512.png'; remote = 'docs/icon-512.png'; msg = 'chore(site): 同步站点图标 512' },
        @{ local = 'docs\apple-touch-icon.png'; remote = 'docs/apple-touch-icon.png'; msg = 'chore(site): 同步站点图标 apple-touch' }
    )
    foreach ($it in $iconFiles) {
        $lp = Join-Path $P $it.local
        if (-not (Test-Path -LiteralPath $lp)) { continue }
        $newB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($lp))
        $done = $false
        for ($try = 1; $try -le 5 -and -not $done; $try++) {
            $cur = $null
            try {
                $cur = Invoke-RestMethod ($api + '/contents/' + $it.remote + '?ref=main') -Headers $headers -TimeoutSec 30
            } catch {
                Write-Host ("   读取远端失败（第 $try 次）：" + $it.remote + ' ' + $_.Exception.Message)
                Start-Sleep -Seconds (2 * $try)
                continue
            }
            if ($cur -and (($cur.content -replace '\s', '') -eq $newB64)) {
                Write-Host ('   图标已是最新：' + $it.remote)
                $done = $true
                break
            }
            $bodyIcon = @{
                message = $it.msg
                content = $newB64
                branch = 'main'
            }
            if ($cur -and $cur.sha) { $bodyIcon.sha = $cur.sha }
            try {
                Invoke-RestMethod ($api + '/contents/' + $it.remote) -Method Put -Headers $headers -Body ($bodyIcon | ConvertTo-Json -Compress) -ContentType 'application/json' -TimeoutSec 90 | Out-Null
                Write-Host ('   图标已更新：' + $it.remote)
                $done = $true
            } catch {
                Write-Host ("   写入失败（第 $try 次）：" + $it.remote + ' ' + $_.Exception.Message)
                Start-Sleep -Seconds (2 * $try)
            }
        }
        if (-not $done) { throw ('图标同步失败：' + $it.remote) }
    }

    # 4d) 固定更新清单（组织仓库根 version.js）：更新检查不依赖个人用户名，漏改这里客户端永远检测不到新版
    $fixedOwner = 'fuyao-hot-update'
    $fixedRepo = 'fuyao-hot-update.github.io'
    $fixedApi = 'https://api.github.com/repos/' + $fixedOwner + '/' + $fixedRepo
    $fixedText = [IO.File]::ReadAllText($vjsPath, [Text.Encoding]::UTF8)
    $fixedB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($fixedText))
    $fCur = $null
    try {
        $fCur = Invoke-RestMethod ($fixedApi + '/contents/version.js?ref=main') -Headers $headers -TimeoutSec 30
    } catch {
        $code = $null
        try { $code = [int]$_.Exception.Response.StatusCode } catch {}
        if ($code -ne 404) { throw ('读取固定更新清单失败：' + $_.Exception.Message) }
    }
    if ($fCur -and (($fCur.content -replace '\s', '') -eq $fixedB64)) {
        Write-Host ('   固定更新清单已是 ' + $ver + '，无需改动')
    } else {
        $fb = @{
            message = ('chore(release): 固定更新清单同步到 ' + $ver)
            content = $fixedB64
            branch = 'main'
        }
        if ($fCur -and $fCur.sha) { $fb.sha = $fCur.sha }
        Put-WithRetry ($fixedApi + '/contents/version.js') $headers ($fb | ConvertTo-Json -Compress) | Out-Null
        Write-Host ('   固定更新清单 → ' + $ver)
    }
} else {
    Step '4/5 跳过线上文件'
}

# ---------- 5. 上传 GitHub Release 安装包（APK + EXE，云端直链下载） ----------
$tag = 'v' + $ver
if ($SkipRelease) {
    Step '5/5 跳过 GitHub Release 上传'
} else {
    Step '5/5 上传 GitHub Release 安装包'
    $relLines = @('聚焦 v' + $ver + ' 更新内容：', '')
    if ($notesTxt) { $relLines += ('> ' + $notesTxt); $relLines += '' }
    if ($changeItems.Count -gt 0) {
        foreach ($ci in $changeItems) { $relLines += ('- ' + $ci) }
        $relLines += ''
    }
    $relLines += '安装包：'
    $relLines += '- 安卓：`FuyaoHotLocal.apk`'
    $relLines += '- Windows：`FuyaoHotSetupCN.exe`'
    $relLines += ''
    $relLines += ('下载页：https://huuohuo.github.io/' + $Repo + '/download/')
    $relDoc = ($relLines -join "`n")
    $apkPath = 'E:\AI\FuyaoHot\fuyao-build\app\out\FuyaoHotLocal.apk'
    if (-not (Test-Path -LiteralPath $apkPath)) { throw ('找不到本地 APK：' + $apkPath) }
    $rel = $null
    try {
        $rel = Invoke-RestMethod ($api + '/releases/tags/' + $tag) -Headers $headers -TimeoutSec 30
    } catch {
        $relBody = @{
            tag_name = $tag
            target_commitish = 'main'
            name = $tag
            body = $relDoc
            draft = $false
            prerelease = $false
            make_latest = 'true'
        } | ConvertTo-Json -Compress
        $rel = Invoke-RestMethod -Method Post -Uri ($api + '/releases') -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($relBody)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 60
        Write-Host ('   已创建 Release ' + $tag)
    }
    if ($rel -and (($rel.body -replace "`r", '') -ne $relDoc)) {
        try {
            $patchBody = @{ body = $relDoc } | ConvertTo-Json -Compress
            $rel = Invoke-RestMethod -Method Patch -Uri ($api + '/releases/' + $rel.id) -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($patchBody)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 60
            Write-Host '   Release 更新日志已写入'
        } catch {
            Write-Host ('   Release 更新日志写入失败：' + $_.Exception.Message)
        }
    }
    foreach ($a in @($rel.assets)) {
        if ($a -and ($a.name -eq 'FuyaoHotLocal.apk' -or $a.name -eq 'FuyaoHotSetupCN.exe')) {
            Invoke-RestMethod -Method Delete -Uri ($api + '/releases/assets/' + $a.id) -Headers $headers -TimeoutSec 30 | Out-Null
        }
    }
    $uploads = @(
        @{ path = $apkPath; name = 'FuyaoHotLocal.apk'; type = 'application/vnd.android.package-archive' },
        @{ path = $exePath; name = 'FuyaoHotSetupCN.exe'; type = 'application/octet-stream' }
    )
    foreach ($u in $uploads) {
        $fi = Get-Item -LiteralPath $u.path
        $sha = (Get-FileHash -LiteralPath $u.path -Algorithm SHA256).Hash.ToLower()
        $url = ('https://uploads.github.com/repos/' + $Owner + '/' + $Repo + '/releases/' + $rel.id + '/assets?name=' + $u.name)
        $resp = & curl.exe -sS -X POST -H ('Authorization: token ' + $tok) -H 'User-Agent: fuyao-publish' -H 'Accept: application/vnd.github+json' -H ('Content-Type: ' + $u.type) --data-binary ('@' + $u.path) $url | ConvertFrom-Json
        if ($LASTEXITCODE -ne 0 -or -not $resp.id) { throw ('上传失败：' + $u.name + ' ' + $resp.message) }
        if ([int64]$resp.size -ne $fi.Length) { throw ('上传大小不一致：' + $u.name + ' 本地 ' + $fi.Length + ' / 云端 ' + $resp.size) }
        Write-Host ('   ' + $u.name + ' → ' + $fi.Length + ' B / ' + $sha)
    }
    Write-Host ('   Release：https://github.com/' + $Owner + '/' + $Repo + '/releases/tag/' + $tag)
}

Write-Host ''
Write-Host '发版完成（GitHub Release 云端下载）。验证三点：'
Write-Host ('   1) Release ' + $tag + ' 含 FuyaoHotLocal.apk / FuyaoHotSetupCN.exe，size 与本地一致')
Write-Host ('   2) https://huuohuo.github.io/' + $Repo + '/download/version.js 返回 ' + $ver)
Write-Host ('   3) http://127.0.0.1:8790/version.js 返回 ' + $ver)

if (-not $SkipPage -and -not $SkipRelease) {
    Step '发布检查（防漏）'
    & pwsh -NoProfile -File (Join-Path $P 'scripts\check-release.ps1') -WaitSeconds 240
    if ($LASTEXITCODE -ne 0) {
        throw '发布检查未通过，请按上方 FAIL 项补齐后再通知用户'
    }
} else {
    Write-Host '已跳过发布检查（-SkipPage 或 -SkipRelease）。'
}
