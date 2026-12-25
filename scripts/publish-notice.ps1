# publish-notice.ps1 — 把 docs\notice.js 推送到固定公告清单并校验线上生效
# 用法：
#   pwsh -File scripts\publish-notice.ps1             # 校验本地清单 → 推到固定仓库 notice.js → 等 Pages 生效并逐字比对
#   pwsh -File scripts\publish-notice.ps1 -DryRun     # 只校验本地清单，不推送
#   pwsh -File scripts\publish-notice.ps1 -VerifyOnly # 只校验线上是否已与本地一致
param(
    [switch]$DryRun,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$P = Split-Path $PSScriptRoot -Parent
$src = Join-Path $P 'docs\notice.js'
$nodeCandidates = @((Join-Path $P 'runtime\node.exe'), 'node')
$node = $null
foreach ($c in $nodeCandidates) {
    try { & $c --version > $null 2>&1; if ($LASTEXITCODE -eq 0) { $node = $c; break } } catch {}
}
if (-not $node) { throw '找不到可用的 node（runtime\node.exe 或 PATH 里的 node）' }
$Owner = 'fuyao-hot-update'
$Repo = 'fuyao-hot-update.github.io'
$remotePath = 'notice.js'
$liveUrl = 'https://fuyao-hot-update.github.io/notice.js'
$api = "https://api.github.com/repos/$Owner/$Repo"

if (-not (Test-Path -LiteralPath $src)) { throw "找不到公告清单源：$src" }
$text = [IO.File]::ReadAllText($src, [Text.Encoding]::UTF8)

function Sha256Text([string]$s) {
    $norm = $s -replace "`r`n", "`n"
    $sha = [Security.Cryptography.SHA256]::Create()
    $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($norm))
    return ([BitConverter]::ToString($bytes) -replace '-', '').ToLower()
}
function Get-LiveText([string]$url) {
    $u = $url + '?t=' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $r = Invoke-WebRequest -Uri $u -TimeoutSec 20 -UseBasicParsing
    return [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
}
function Wait-LiveMatch([string]$expectedSha, [int]$seconds) {
    $t0 = Get-Date
    while ($true) {
        $elapsed = [int]((Get-Date) - $t0).TotalSeconds
        try {
            $live = Get-LiveText $liveUrl
            $liveSha = Sha256Text $live
            if ($liveSha -eq $expectedSha) { return @{ ok = $true; elapsed = $elapsed; sha = $liveSha } }
        } catch {}
        if ($elapsed -ge $seconds) { return @{ ok = $false; elapsed = $elapsed } }
        Start-Sleep -Seconds 5
    }
}

# ---------- 1) 校验清单（node 沙箱加载，结构不对直接失败） ----------
Write-Host '=== 1/3 校验本地清单 docs\notice.js'
$checkJs = @'
const fs = require('fs'), vm = require('vm');
const file = process.env.NOTICE_SRC;
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { timeout: 1000 });
const feed = ctx.window.FuyaoNotices;
if (!feed || typeof feed !== 'object') throw new Error('清单没有设置 window.FuyaoNotices');
if (!Array.isArray(feed.items)) throw new Error('items 必须是数组');
const seen = new Set();
let activeCount = 0;
feed.items.forEach((it, i) => {
  if (!it || typeof it !== 'object') throw new Error('第 ' + (i + 1) + ' 条不是对象');
  const id = String(it.id == null ? '' : it.id).trim();
  const title = String(it.title == null ? '' : it.title).trim();
  if (!id) throw new Error('第 ' + (i + 1) + ' 条缺少 id');
  if (!title) throw new Error('第 ' + (i + 1) + ' 条缺少 title');
  if (seen.has(id)) throw new Error('id 重复：' + id);
  seen.add(id);
  if (it.body == null) throw new Error(id + ' 缺少 body');
  if (it.active !== false) activeCount++;
  console.log('  [' + (i + 1) + '] ' + id + ' | ' + (it.date || '-') + ' | ' + (it.active === false ? '[已下架] ' : '') + title);
});
console.log('清单有效：共 ' + feed.items.length + ' 条（生效 ' + activeCount + ' 条，updated=' + (feed.updated || '-') + '）');
'@
$oldSrcEnv = $env:NOTICE_SRC
$env:NOTICE_SRC = $src
try {
    $checkOut = & $node -e $checkJs 2>&1
    $checkCode = $LASTEXITCODE
} finally {
    $env:NOTICE_SRC = $oldSrcEnv
}
$checkOut | ForEach-Object { Write-Host $_ }
if ($checkCode -ne 0) { throw '公告清单校验失败' }

$localSha = Sha256Text $text
Write-Host ('本地清单 SHA256：' + $localSha)

if ($DryRun) {
    Write-Host 'DryRun：不推送，结束。'
    exit 0
}

# ---------- 2) 推送（Contents API，凭据取自 Windows 凭据管理器，不落盘不打印） ----------
if (-not $VerifyOnly) {
    Write-Host ''
    Write-Host '=== 2/3 推送到固定仓库'
    $sig = @'
using System;
using System.Runtime.InteropServices;
public class NoticeCredReader {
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
    if (-not ('NoticeCredReader' -as [type])) { Add-Type -TypeDefinition $sig -ErrorAction SilentlyContinue }
    $tok = [NoticeCredReader]::GetPassword('git:https://github.com')
    if (-not $tok) { throw '凭据管理器里没有 git:https://github.com，无法推送公告' }
    $headers = @{ Authorization = ('token ' + $tok); 'User-Agent' = 'fuyao-notice'; Accept = 'application/vnd.github+json' }

    $pushed = $false
    for ($try = 1; $try -le 5 -and -not $pushed; $try++) {
        try {
            $curSha = $null
            try {
                $cur = Invoke-RestMethod -Uri ($api + '/contents/' + $remotePath + '?ref=main') -Headers $headers -TimeoutSec 40
                if ($cur -and $cur.sha) { $curSha = $cur.sha }
            } catch {
                $code = $null
                try { $code = [int]$_.Exception.Response.StatusCode } catch {}
                if ($code -ne 404) { throw }
            }
            $latestTitle = ''
            if ($text -match "title\s*:\s*'([^']+)'") { $latestTitle = $Matches[1] }
            $bodyObj = @{
                message = ('notice: 更新系统公告清单（最新：' + $latestTitle + '）')
                content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($text))
                branch  = 'main'
            }
            if ($curSha) { $bodyObj.sha = $curSha }
            $json = $bodyObj | ConvertTo-Json -Compress
            $r = Invoke-RestMethod -Uri ($api + '/contents/' + $remotePath) -Method Put -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($json)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 90
            Write-Host ('  已提交：commit=' + $r.commit.sha + ' path=' + $r.content.path)
            $pushed = $true
        } catch {
            Write-Host ('  第 ' + $try + ' 次推送失败：' + $_.Exception.Message)
            if ($try -eq 5) { throw }
            Start-Sleep -Seconds (2 * $try)
        }
    }
}

# ---------- 3) 等 Pages 生效并与本地逐字比对 ----------
Write-Host ''
Write-Host '=== 3/3 校验线上清单（GitHub Pages 生效约 1~3 分钟）'
$res = Wait-LiveMatch $localSha 240
if ($res.ok) {
    Write-Host ('✓ 线上已生效：' + $liveUrl + '（' + $res.elapsed + ' 秒，SHA256 与本地一致 ' + $res.sha + '）')
    exit 0
}
Write-Host ('✗ 等待 ' + $res.elapsed + ' 秒后线上仍与本地不一致：' + $liveUrl)
exit 1